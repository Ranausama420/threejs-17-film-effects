// STEP 2: Scattering - grass, ferns and tiny glowing mushrooms on the ground the DemoCam sees.
// One InstancedMesh (= one draw call) per plant type. Wind runs in the vertex shader, no CPU loop per frame.
import * as THREE from 'three';

export const SCATTER = {
  groundY: -3,
  area: { x: [-34, 34], z: [-32, 14] },   // where to try; only spots inside the camera view are kept
  short:    { count: 4200, size: [0.55, 1.05], tilt: 0.18 },
  tall:     { count: 1300, size: [0.75, 1.35], tilt: 0.16 },
  fern:     { count: 420,  size: [0.7, 1.35],  tilt: 0.14 },
  mushroom: { count: 45,   size: [0.8, 1.5],   tilt: 0.12 },
  moonGlow: 0.42,                         // moonlight shining through the leaves (0 = off)
  wind: 0.05,                             // sway of a plant 1 unit high (world units)
};

// ---------- plant shapes (origin at the root, vertex colours: dark root, lighter tip) ----------
let seed = 77;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

class Shape {
  pos = []; nor = []; col = []; idx = [];
  v(p, n, c) { this.pos.push(...p); this.nor.push(...n); this.col.push(c, c, c); return this.pos.length / 3 - 1; }
  // a bent, tapered blade: grows from (x,z) in direction a
  blade(x, z, a, h, w, bend, segs) {
    const dx = Math.sin(a), dz = Math.cos(a), sx = dz, sz = -dx;
    let last = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, out = bend * t * t, y = h * (t - 0.18 * bend * t * t), hw = w * (1 - t) * 0.5;
      const n = [dx * 0.3, 0.95, dz * 0.3], c = 0.35 + 0.9 * t;
      const cx = x + dx * out, cz = z + dz * out;
      const cur = i === segs ? [this.v([cx, y, cz], n, c)]
        : [this.v([cx - sx * hw, y, cz - sz * hw], n, c), this.v([cx + sx * hw, y, cz + sz * hw], n, c)];
      if (last) { this.idx.push(last[0], last[1], cur[0]); if (cur[1] !== undefined) this.idx.push(last[1], cur[1], cur[0]); }
      last = cur;
    }
  }
  // an arching frond with pairs of leaflets
  frond(a, len, pairs) {
    const dx = Math.sin(a), dz = Math.cos(a), sx = dz, sz = -dx;
    const at = (t) => [dx * len * t, len * (1.15 * t - 0.95 * t * t), dz * len * t];
    for (let i = 1; i <= pairs; i++) {
      const t = i / (pairs + 0.6), p = at(t - 0.075), q = at(t + 0.06), w = len * 0.34 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12));
      const tip = at(t + 0.12), n = [dx * 0.25, 0.95, dz * 0.25], c = 0.5 + 0.6 * t;
      for (const s of [-1, 1]) {
        this.idx.push(this.v(p, n, c * 0.8), this.v(q, n, c * 0.8),
          this.v([tip[0] + sx * w * s, tip[1] - w * 0.25, tip[2] + sz * w * s], n, c * 1.15));
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

function clump(blades, spread, h, w, bend, segs) {
  const s = new Shape();
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + range(-0.4, 0.4), r = spread * Math.sqrt(rnd());
    s.blade(Math.sin(a) * r, Math.cos(a) * r, a, range(...h), range(...w), range(...bend), segs);
  }
  return s.geometry();
}
function fern() {
  const s = new Shape();
  for (let i = 0; i < 7; i++) s.frond((i / 7) * Math.PI * 2 + range(-0.25, 0.25), range(0.55, 0.8), 6);
  return s.geometry();
}
function mushrooms() {                      // three little mushrooms; the caps glow (bright vertex colour)
  const s = new Shape();
  for (const [x, z, h, r] of [[0, 0, 0.26, 0.11], [0.17, 0.06, 0.17, 0.075], [-0.08, 0.15, 0.13, 0.06]]) {
    const ring = (y, rad, c, up) => Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2; return s.v([x + Math.sin(a) * rad, y, z + Math.cos(a) * rad], [Math.sin(a), up, Math.cos(a)], c); });
    const join = (a, b) => a.forEach((_, i) => { const j = (i + 1) % 6; s.idx.push(a[i], a[j], b[i], a[j], b[j], b[i]); });
    join(ring(0, r * 0.25, 0.12, 0), ring(h, r * 0.2, 0.25, 0));
    const low = ring(h * 0.92, r, 0.75, 0.3), mid = ring(h + r * 0.45, r * 0.7, 1, 0.8);
    join(low, mid);
    const top = s.v([x, h + r * 0.7, z], [0, 1, 0], 1);
    mid.forEach((_, i) => s.idx.push(mid[i], mid[(i + 1) % 6], top));
  }
  return s.geometry();
}

// ---------- where plants may stand ----------
function makePlacer(root, camera, mixer, duration) {
  // keep clear: everything built of stone (path, stairs, bridge, walls), the castle rock and the tree trunks
  const boxes = [], box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name, stone = name.startsWith('Stone');
    if (!stone && name !== 'Trunk' && name !== 'Pumpkin') return;
    box.setFromObject(o);
    if (!stone && box.min.y > SCATTER.groundY + 0.6) return;
    const m = stone ? 0.35 : 0.1;
    boxes.push([box.min.x - m, box.max.x + m, box.min.z - m, box.max.z + m]);
  });
  const cliff = new THREE.Box3().setFromObject(root.getObjectByName('Cliff'));
  const c = cliff.getCenter(new THREE.Vector3()), h = cliff.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const blocked = (x, z) => (Math.abs(x) < 2.9 && z > 7)                                  // path + bridge corridor
    || ((x - c.x) / (h.x + 0.1)) ** 2 + ((z - c.z) / (h.z + 0.1)) ** 2 < 1                // castle rock
    || boxes.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]);

  // the camera view at 6 moments of the shot (only the start-up code does this)
  const keep = mixer.time, views = [];
  for (let i = 0; i < 6; i++) {
    mixer.setTime((i / 5) * duration * 0.999); camera.updateMatrixWorld(true);
    views.push({ m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      p: camera.getWorldPosition(new THREE.Vector3()) });
  }
  mixer.setTime(keep); camera.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const seenFrom = (x, z) => {              // nearest distance from which the camera sees this spot (0 = never)
    let best = Infinity;
    for (const v of views) {
      p.set(x, SCATTER.groundY + 0.3, z).applyMatrix4(v.m);
      if (Math.abs(p.x) < 1.04 && Math.abs(p.y) < 1.08 && p.z < 1) best = Math.min(best, Math.hypot(x - v.p.x, z - v.p.z));
    }
    return best === Infinity ? 0 : best;
  };
  const wave = (x, z) => 0.5 + 0.25 * (Math.sin(x * 0.55 + 1.7 * Math.sin(z * 0.31)) + Math.sin(z * 0.63 + 1.3 * Math.sin(x * 0.43 + 2.0)));
  return (patch) => {                       // patch 0 = everywhere, 1 = only in groups
    for (let i = 0; i < 400; i++) {
      const x = range(...SCATTER.area.x), z = range(...SCATTER.area.z);
      if (rnd() < patch * (1 - wave(x, z) ** 2 * 1.6)) continue;
      const d = seenFrom(x, z);
      if (!d || rnd() > (22 / d) ** 1.5 || blocked(x, z)) continue;     // fewer plants far away
      return [x, z];
    }
    return null;
  };
}

// ---------- materials: cheap Lambert + wind ----------
function plantMaterial(name, uniforms, options = {}) {
  const mat = new THREE.MeshLambertMaterial({ name, vertexColors: true, side: THREE.DoubleSide, ...options });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float s2Time; uniform float s2Wind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat3 im = mat3(instanceMatrix); vec2 root = instanceMatrix[3].xz;
          float t = s2Time * 1.256637;                       // whole waves in 5 s, so the loop has no jump
          float s = sin(t * 2.0 - root.x * 0.35 - root.y * 0.2) + 0.4 * sin(t * 5.0 + root.x * 1.7 + root.y * 2.3);
          vec3 w = vec3(s, 0.0, s * 0.35) * s2Wind * position.y * position.y;
          transformed += (w * im) / dot(im[0], im[0]); }`);
    // both sides of a leaf get the same light (no black backs)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      // thin leaves let cool moonlight through, strongest at the bright tips
      .replace('#include <common>', '#include <common>\nuniform float s2Moon;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.85, 1.0) * s2Moon * smoothstep(0.02, 0.16, diffuseColor.g);`);
  };
  mat.customProgramCacheKey = () => 'step2-plant';
  return mat;
}

export function addScatter(scene, root, camera, mixer, duration) {
  const uniforms = { s2Time: { value: 0 }, s2Wind: { value: SCATTER.wind }, s2Moon: { value: SCATTER.moonGlow } };
  const place = makePlacer(root, camera, mixer, duration);
  const group = new THREE.Group(); group.name = 'Step2_Scatter';
  const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

  const glow = new THREE.MeshBasicMaterial({ name: 'GlowMushroom', vertexColors: true, color: lin(0.25, 1.9, 1.5) });
  const types = [
    ['short', clump(9, 0.24, [0.35, 0.6], [0.05, 0.08], [0.08, 0.28], 2), plantMaterial('GrassShort', uniforms), 0.35, lin(0.060, 0.150, 0.035), lin(0.120, 0.170, 0.045)],
    ['tall', clump(8, 0.14, [0.8, 1.25], [0.045, 0.07], [0.2, 0.55], 3), plantMaterial('GrassTall', uniforms), 0.95, lin(0.070, 0.140, 0.040), lin(0.190, 0.190, 0.070)],
    ['fern', fern(), plantMaterial('Fern', uniforms), 0.9, lin(0.030, 0.130, 0.035), lin(0.075, 0.170, 0.040)],
    ['mushroom', mushrooms(), glow, 1.0, lin(1, 1, 1), lin(0.55, 0.85, 1.25)],
  ];
  const o = new THREE.Object3D(), col = new THREE.Color();
  for (const [name, geo, mat, patch, colA, colB] of types) {
    const { count, size, tilt } = SCATTER[name];
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    let n = 0;
    for (let i = 0; i < count; i++) {
      const spot = place(patch);
      if (!spot) continue;
      o.position.set(spot[0], SCATTER.groundY - 0.02, spot[1]);
      o.rotation.set(range(-tilt, tilt), range(0, Math.PI * 2), range(-tilt, tilt));
      o.scale.setScalar(range(...size));
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
      mesh.setColorAt(n++, col.lerpColors(colA, colB, rnd()).multiplyScalar(name === 'mushroom' ? 1 : range(0.75, 1.25)));
    }
    mesh.count = n; mesh.name = `Scatter_${name}`;
    mesh.castShadow = false;                // tiny shadows would cost a lot and hardly show at night
    mesh.receiveShadow = name !== 'mushroom';
    mesh.onBeforeRender = () => { uniforms.s2Time.value = mixer.time; };
    group.add(mesh);
  }
  scene.add(group);
  return (on) => { group.visible = on; };
}
