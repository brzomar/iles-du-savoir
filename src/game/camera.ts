import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Vec3 } from './physics';

/** Caméra à la troisième personne ; `yaw` à 0 regarde vers l'avant du parcours (-Z). */
export class FollowCamera {
  yaw = 0;
  pitch = 0.42;
  private at: Vec3 = { x: 0, y: 0, z: 0 };

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * 0.005;
    this.pitch = Math.min(1.1, Math.max(0.12, this.pitch + dy * 0.004));
  }

  snap(p: Vec3): void { this.at = { ...p }; this.yaw = 0; this.pitch = 0.42; }

  /** Se tourne vers le grand décor d'arrivée et s'abaisse pour le montrer en entier. */
  admire(dt: number): void {
    const k = 1 - Math.exp(-2.5 * dt);
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)) * (1 - k);
    this.pitch += (0.1 - this.pitch) * k;
  }

  update(cam: PerspectiveCamera, p: Vec3, dt: number): void {
    const k = 1 - Math.exp(-12 * dt);
    this.at.x += (p.x - this.at.x) * k;
    this.at.z += (p.z - this.at.z) * k;
    this.at.y += (p.y - this.at.y) * (1 - Math.exp(-5 * dt));
    const dist = cam.aspect < 1 ? 10 : 8.5;
    const flat = Math.cos(this.pitch) * dist;
    cam.position.set(this.at.x + Math.sin(this.yaw) * flat, this.at.y + 1.4 + Math.sin(this.pitch) * dist, this.at.z + Math.cos(this.yaw) * flat);
    cam.lookAt(this.at.x, this.at.y + 1.4, this.at.z);
  }
}

/** À partir de ce rapport largeur/hauteur, la carte s'affiche à l'horizontale. */
export const MAP_WIDE = 0.8;

/** Vue aérienne du voyage : prend le relais de la caméra du héros, avec un fondu entre les deux. */
export class MapCamera {
  open = false;
  /** 0 : caméra du héros, 1 : carte. */
  blend = 0;
  private pose = new PerspectiveCamera();
  private pos = new Vector3();
  private rot = new Quaternion();

  /**
   * Écran large : le voyage se lit dans le sens de la langue. Écran haut : du bas vers le haut.
   * La distance augmente jusqu'à ce que tous les repères tiennent à l'écran.
   */
  private frame(cam: PerspectiveCamera, marks: Vec3[], rtl: boolean): void {
    const { pose } = this;
    pose.fov = cam.fov;
    pose.aspect = cam.aspect;
    pose.far = 900;
    pose.updateProjectionMatrix();
    const wide = cam.aspect >= MAP_WIDE;
    const first = marks[0], last = marks[marks.length - 1];
    const mid = new Vector3(0, 2, (first.z + last.z) / 2);
    const pitch = wide ? 0.8 : 1.02;
    const dir = wide ? new Vector3((rtl ? -1 : 1) * Math.cos(pitch), Math.sin(pitch), 0) : new Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const v = new Vector3();
    for (let d = 100; d <= 420; d += 6) {
      pose.position.copy(mid).addScaledVector(dir, d);
      pose.lookAt(mid);
      pose.updateMatrixWorld();
      const fits = marks.every((m) => {
        v.set(m.x, m.y, m.z).project(pose);
        return Math.abs(v.x) < 0.91 && v.y < 0.66 && v.y > -0.78;
      });
      if (fits) break;
    }
  }

  /** À appeler après la caméra du héros. */
  update(cam: PerspectiveCamera, marks: Vec3[], rtl: boolean, dt: number, instant: boolean): void {
    this.blend = instant ? Number(this.open) : Math.min(1, Math.max(0, this.blend + (this.open ? dt : -dt) / 0.9));
    if (this.blend === 0) return;
    this.frame(cam, marks, rtl);
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    this.pos.copy(cam.position).lerp(this.pose.position, k);
    this.rot.copy(cam.quaternion).slerp(this.pose.quaternion, k);
    cam.position.copy(this.pos);
    cam.quaternion.copy(this.rot);
  }
}
