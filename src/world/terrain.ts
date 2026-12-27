// Sol vivant (herbe, fleurs, dallage), mer et particules d'ambiance.
import * as THREE from 'three';
import { bake, blob, box, clock, mat, seeded } from './builders';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Biome, PropType } from './islands';
import type { LevelIsland } from './level';

export const windPlayer = { value: new THREE.Vector3() };

/** Matière qui ondule au vent et s'écrase sous les pas ; réservée aux InstancedMesh. */
const windMat = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true });
windMat.onBeforeCompile = (s) => {
  s.uniforms.uTime = clock;
  s.uniforms.uPlayer = windPlayer;
  s.vertexShader = 'uniform float uTime; uniform vec3 uPlayer;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 ip = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
    float gust = sin(uTime*1.6 + ip.x*.5 + ip.z*.35)*.5 + sin(uTime*3.3 + ip.z*1.3)*.18;
    transformed.x += gust * position.y * .45;
    float press = (1. - smoothstep(.15, .85, distance(ip.xz, uPlayer.xz))) * step(abs(ip.y - uPlayer.y), .6);
    transformed.y *= 1. - .7 * press;`);
};

/** Touffe de brins courbes : la base prend la couleur du sol, la pointe s'éclaircit. */
function tuftGeometry(ground: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const g0 = new THREE.Color(ground).multiplyScalar(0.9), c = new THREE.Color();
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, r = 0.03 + k * 0.014, h = 0.4 - k * 0.022, lean = 0.05 + k * 0.022, w = 0.036;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean;
    const p = [[x - w, 0, z], [x + w, 0, z], [x + dx * 0.45 - w * 0.75, h * 0.55, z + dz * 0.45], [x + dx * 0.45 + w * 0.75, h * 0.55, z + dz * 0.45], [x + dx * 1.3, h, z + dz * 1.3]];
    for (const i of [0, 1, 2, 1, 3, 2, 2, 3, 4, 2, 1, 0, 2, 3, 1, 4, 3, 2]) {
      pos.push(...p[i]);
      c.copy(g0).lerp(new THREE.Color(1.15, 1.15, 0.95), p[i][1] / h).toArray(col, col.length);
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** Petite fleur : cinq pétales blancs, teintés ensuite, autour d'un cœur jaune. */
function blossomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (r: number, x: number, y: number, z: number, c: [number, number, number]) => {
    const g = new THREE.SphereGeometry(r, 5, 3).scale(1, 0.5, 1).translate(x, y, z);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => c).flat(), 3));
    parts.push(g);
  };
  add(0.045, 0, 0.36, 0, [1.3, 0.85, 0.2]);
  for (let i = 0; i < 5; i++) add(0.055, Math.cos(i * 1.257) * 0.075, 0.34, Math.sin(i * 1.257) * 0.075, [1, 1, 1]);
  return mergeGeometries(parts);
}

const shadowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }',
  fragmentShader: 'varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(.07,.09,.2, .42 * pow(max(0., 1. - d), 1.4)); }',
});
const SHADOW: Partial<Record<PropType, number>> = { tree: 2.6, palm: 1.8, bush: 2.4, fountain: 4.8, stall: 3.8, granary: 3.6, lantern: 1, tent: 4.6, box: 1.9, well: 2.8, bench: 2, pots: 1.7, crate: 1.7, meal: 3.2, camel: 2.6, sheep: 1.7, rock: 2.4, shelf: 2.6, desk: 2, hive: 1.6 };

/** Ombres douces sous les objets : elles les ancrent au sol. */
function contactShadows(isl: LevelIsland): THREE.InstancedMesh {
  const list = [...isl.props.filter((p) => SHADOW[p.type]).map((p) => ({ ...p.pos, s: SHADOW[p.type]! })), { ...isl.npc, s: 1.3 }];
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat, list.length);
  const o = new THREE.Matrix4();
  list.forEach((p, i) => m.setMatrixAt(i, o.makeScale(p.s, 1, p.s).setPosition(p.x, p.y + 0.035, p.z)));
  return m;
}

interface Flora { grass: number; colors: number[]; flowers: number; petals: number[]; path: number }
const FLORA: Record<Biome, Flora> = {
  garden: { grass: 520, colors: [0x8fe05a, 0xb4f06a, 0x6fcf5a], flowers: 90, petals: [0xf27a8a, 0xffd166, 0xffffff, 0xb58be0], path: 0xfbe9c2 },
  court: { grass: 420, colors: [0x92e6a0, 0xb8f2a8, 0x74d494], flowers: 45, petals: [0xffffff, 0x7fb2e6], path: 0xfdf4e2 },
  souk: { grass: 70, colors: [0xe8c860, 0xcfc060], flowers: 0, petals: [], path: 0xe2b172 },
  night: { grass: 380, colors: [0x66b8d0, 0x86c8f0, 0x58a0c8], flowers: 40, petals: [0xcfc4ff, 0xffffff], path: 0xaeb8e8 },
  desert: { grass: 60, colors: [0xe8d070, 0xd8c068], flowers: 0, petals: [], path: 0xeecb90 },
  rock: { grass: 110, colors: [0x8f93c8, 0xa8a0d8, 0x7a86b8], flowers: 14, petals: [0xd8ccff, 0xffffff], path: 0xb9b4d6 },
  oasis: { grass: 300, colors: [0xa8d860, 0xc4e070, 0x88c858], flowers: 20, petals: [0xffffff, 0xffd166], path: 0xf2d9a4 },
  roses: { grass: 420, colors: [0x9ae070, 0xbcf080, 0x7ad468], flowers: 170, petals: [0xff7f9c, 0xffb3c6, 0xff5f7e, 0xffffff], path: 0xfdebd8 },
  meadow: { grass: 560, colors: [0xa4ea5c, 0xc8f56c, 0x82dc58], flowers: 150, petals: [0xffd34d, 0xffffff, 0xb58be0, 0x7fb2e6], path: 0xfaeac0 },
};

/** Habille les deux terrains d'une île, en laissant libres le chemin et les objets. */
export function decorate(isl: LevelIsland, density: number): THREE.Group {
  const f = FLORA[isl.def.biome];
  const rnd = seeded(isl.index + 40);
  const out = new THREE.Group();
  const stones = new THREE.Group();
  const busy = [...isl.props.map((p) => ({ x: p.pos.x, z: p.pos.z, r: 1.3 })), { x: isl.npc.x, z: isl.npc.z, r: 0.6 }];
  const spots = (n: number) => {
    const list: THREE.Vector3[] = [];
    for (let i = 0; i < n * 3 && list.length < n; i++) {
      const end = rnd() < 0.5;
      const x = (rnd() - 0.5) * 13.2, z = isl.z + (end ? -40 : -6) + (rnd() - 0.5) * 11.2;
      if (Math.abs(x) < 1.35 + rnd() * 0.5 || z < isl.z - 42.3 || busy.some((b) => Math.hypot(b.x - x, b.z - z) < b.r)) continue;
      list.push(new THREE.Vector3(x, end ? isl.endY : isl.y, z));
    }
    return list;
  };
  const scatter = (geo: THREE.BufferGeometry, n: number, colors: number[], size: () => number) => {
    const at = spots(Math.round(n * density));
    const m = new THREE.InstancedMesh(geo, windMat, at.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    at.forEach((p, i) => {
      o.position.copy(p);
      o.rotation.y = (rnd() - 0.5) * 1.2;
      o.scale.setScalar(size());
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHex(colors[Math.floor(rnd() * colors.length)]).multiplyScalar(0.88 + rnd() * 0.24));
    });
    m.receiveShadow = true;
    out.add(m);
  };
  scatter(tuftGeometry(isl.def.ground), f.grass * 2.4, f.colors, () => 0.55 + rnd() * 0.75);
  out.add(contactShadows(isl));
  if (f.flowers) scatter(blossomGeometry(), f.flowers, f.petals, () => 0.8 + rnd() * 0.6);

  // Chemin de dalles irrégulières.
  for (const [from, to, y] of [[-0.6, -11.6, isl.y], [-34.5, -45.6, isl.endY]]) {
    for (let z = from; z > to; z -= 0.85) for (const s of [-1, 1]) {
      const tone = new THREE.Color(f.path).multiplyScalar(0.9 + rnd() * 0.18).getHex();
      const st = box(0.95 + rnd() * 0.2, 0.05, 0.66 + rnd() * 0.12, tone, [s * 0.55 + (rnd() - 0.5) * 0.12, y + 0.005, isl.z + z]);
      st.rotation.y = (rnd() - 0.5) * 0.12;
      stones.add(st);
    }
  }
  for (const p of spots(16)) {
    const r = 0.08 + rnd() * 0.14;
    const m = new THREE.Mesh(blob(r), mat(rnd() < 0.5 ? 0xd8cbb4 : 0xbfb29e));
    m.position.set(p.x, p.y + r * 0.3, p.z);
    stones.add(m);
  }
  out.add(bake(stones));
  return out;
}

export function sea() {
  const uniforms = { uTime: clock, overview: { value: 0 }, near: { value: new THREE.Color() }, far: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(390, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, fog: false,
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime; uniform float overview; uniform vec3 near; uniform vec3 far; varying vec3 w;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3)))) * 43758.5); }
      // Distance au bord des cellules : dessine le réseau clair à la surface de l'eau.
      float cells(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = .5 + .42 * sin(uTime*.7 + 6.28 * h2(i + g)); float q = length(g + o - f); if (q < a) { b = a; a = q; } else b = min(b, q); }
        return b - a; }
      void main(){
        float dist = distance(w.xz, cameraPosition.xz);
        float d = smoothstep(30. + overview*190., 260. + overview*125., dist);
        vec2 p = w.xz * .2 + vec2(sin(w.z*.07 + uTime*.3), cos(w.x*.06 + uTime*.25)) * .35;
        p += .13 * vec2(sin(p.y*5.3 + uTime*.6), cos(p.x*4.7 - uTime*.5)) + .06 * vec2(sin(p.y*11. - uTime*.4), sin(p.x*12.));
        float e = cells(p), e2 = cells(p * .47 + 7.3);
        float detail = 1. - smoothstep(60., 210., dist);
        float depth = .5 + .5 * sin(w.x*.021 + sin(w.z*.017 + uTime*.05)*2.) * sin(w.z*.019);
        float lace = (1. - smoothstep(.0, .16, e)) * (.2 + .4 * depth) * detail * smoothstep(.12, .5, e2) + (1. - smoothstep(.0, .6, e2)) * .07;
        vec3 c = mix(near * .82, near * 1.22 + vec3(.0,.05,.04), depth) + lace * mix(near, vec3(1.), .7) * .55;
        gl_FragColor = vec4(mix(c, far, d), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  return { mesh, uniforms };
}

/** Pétales, poussière ou lucioles qui flottent autour du joueur. */
export function motes(count: number) {
  const uniforms = { uTime: clock, center: windPlayer, color: { value: new THREE.Color(0xffffff) }, size: { value: 5 }, alpha: { value: 0.7 }, night: { value: 0 }, px: { value: 1 } };
  const rnd = seeded(5);
  const pos = Float32Array.from({ length: count * 3 }, () => rnd() * 24);
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; uniform vec3 center; uniform float size; uniform float night; uniform float px; varying float k;
      void main(){
        vec3 p = position + vec3(uTime*.5, -uTime*.28*(1.-night), uTime*.12);
        p += vec3(sin(uTime*.9+position.y), sin(uTime*.7+position.x)*.6, cos(uTime*.8+position.z)) * .6;
        vec3 box = vec3(24., 10., 24.);
        vec3 c = center + vec3(0., 3., -5.);
        p = mod(p - c, box) - box*.5 + c;
        k = mix(1., .35 + .65*sin(uTime*2.5 + position.x*7.), night);
        vec4 mv = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * px * 9. / max(1., -mv.z);
      }`,
    fragmentShader: `uniform vec3 color; uniform float alpha; varying float k;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .12, d) * alpha * max(0., k); if (a < .01) discard; gl_FragColor = vec4(color, a);
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  return { points, uniforms };
}

export const MOTES: Record<Biome, { color: number; size: number; alpha: number }> = {
  garden: { color: 0xffb7c5, size: 9, alpha: 0.9 },
  court: { color: 0xffffff, size: 6, alpha: 0.7 },
  souk: { color: 0xffe2a8, size: 5, alpha: 0.55 },
  night: { color: 0xffdf7a, size: 11, alpha: 1 },
  desert: { color: 0xf3dcae, size: 5, alpha: 0.6 },
  rock: { color: 0xdfe4ff, size: 7, alpha: 0.8 },
  oasis: { color: 0xfff0b8, size: 6, alpha: 0.6 },
  roses: { color: 0xff9db5, size: 10, alpha: 0.95 },
  meadow: { color: 0xfff3b0, size: 7, alpha: 0.85 },
};
