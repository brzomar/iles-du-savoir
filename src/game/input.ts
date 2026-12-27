import type { Move } from './player';

// Codes physiques : WASD couvre donc ZQSD sur un clavier AZERTY.
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Input {
  enabled = false;
  private down = new Set<string>();
  private jumpQueued = false;
  private touchJump = false;
  private stick = { x: 0, z: 0 };

  constructor(canvas: HTMLElement, stick: HTMLElement, jump: HTMLElement, onLook: (dx: number, dy: number) => void) {
    addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in KEYS || e.code === 'Space')) return;
      e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.jumpQueued = true;
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());

    let look: { id: number; x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (look) return;
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!look || e.pointerId !== look.id) return;
      if (this.enabled) onLook(e.clientX - look.x, e.clientY - look.y);
      look.x = e.clientX; look.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => { if (look?.id === e.pointerId) look = null; });

    const knob = stick.firstElementChild as HTMLElement;
    let stickId: number | null = null;
    const moveStick = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
      let z = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const n = Math.max(1, Math.hypot(x, z));
      x /= n; z /= n;
      this.stick = Math.hypot(x, z) < 0.15 ? { x: 0, z: 0 } : { x, z };
      knob.style.transform = `translate(${x * 34}px, ${z * 34}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
    for (const t of ['pointerup', 'pointercancel'] as const) stick.addEventListener(t, () => { stickId = null; this.stick = { x: 0, z: 0 }; knob.style.transform = ''; });

    jump.addEventListener('pointerdown', (e) => { e.preventDefault(); this.jumpQueued = this.touchJump = true; });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) jump.addEventListener(t, () => { this.touchJump = false; });
  }

  clear(): void {
    this.down.clear();
    this.jumpQueued = this.touchJump = false;
    this.stick = { x: 0, z: 0 };
  }

  /** Lit la commande du moment, orientée selon la caméra. */
  read(yaw: number): Move {
    if (!this.enabled) return { x: 0, z: 0, jump: false, held: false };
    let { x, z } = this.stick;
    for (const c of this.down) if (KEYS[c]) { x += KEYS[c][0]; z += KEYS[c][1]; }
    const n = Math.max(1, Math.hypot(x, z));
    x /= n; z /= n;
    const jump = this.jumpQueued;
    this.jumpQueued = false;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return { x: x * c + z * s, z: z * c - x * s, jump, held: this.touchJump || this.down.has('Space') };
  }
}
