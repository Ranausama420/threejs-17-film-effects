// STEP 1: Displacement / stone detail
// Rebuilds Blender's noise materials inside the shader, in world space (the glTF meshes have no good UVs).
// One small tiling noise texture is made once at start-up; nothing is recalculated on the CPU per frame.
import * as THREE from 'three';

export const STONE = {
  blockH: 0.42,          // height of one stone course (world units)
  blockL: 0.85,          // average block length
  mortar: 0.028,         // half width of the mortar line
  mortarTone: 0.42,      // mortar brightness (0 = black lines, 1 = same as the stone)
  wear: 0.09,            // how uneven the worn block edges are (world units)
  blockVar: 0.38,        // brightness difference between blocks
  stoneBump: 1.0,
  rockBump: 1.3,
  groundBump: 0.8,
  mossStart: 0.45,       // how much a rock surface must face up before moss grows (0 = wall, 1 = flat)
};

// ---------- small tiling noise texture: R = soft fbm, G = second fbm, B = cracks, A = fine grain ----------
function makeNoiseTexture(size = 256) {
  let seed = 1234;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const fbm = (cells, octaves, ridged) => {
    const out = new Float32Array(size * size);
    let amp = 1;
    for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, rnd);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells, gy = (y / size) * cells;
        const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        let fx = gx - x0, fy = gy - y0;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const a = grid[y0 * cells + x0] * (1 - fx) + grid[y0 * cells + x1] * fx;
        const b = grid[y1 * cells + x0] * (1 - fx) + grid[y1 * cells + x1] * fx;
        const n = a * (1 - fy) + b * fy;
        out[y * size + x] += amp * (ridged ? Math.abs(n * 2 - 1) : n);
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const ch = [fbm(4, 5), fbm(6, 5), fbm(5, 3, true), fbm(32, 3)];
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = ch[c][i] * 255;
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;   // mipmaps: no sparkle in the distance
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const f = (n) => Number(n).toFixed(4);

const COMMON = /* glsl */`
  uniform sampler2D s1Noise; uniform float s1On;
  varying vec3 vS1Pos; varying vec3 vS1Axis;
  float s1Hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

// ---------- Stone: blocks, mortar, colour per block ----------
const STONE_FN = /* glsl */`
  // returns x: height, y: mortar amount, zw: block id.  uv.x is in blocks, uv.y in courses
  vec4 s1Blocks(vec2 uv, float wrap, float px){
    float row = floor(uv.y);
    float x = uv.x + 0.5 * mod(row, 2.0) + (wrap > 0.0 ? 0.0 : (s1Hash(vec2(row, 7.0)) - 0.5) * 0.35);
    float col = floor(x);
    // every joint is moved a little, so the blocks have different lengths
    float cA = wrap > 0.0 ? mod(col, wrap) : col, cB = wrap > 0.0 ? mod(col + 1.0, wrap) : col + 1.0;
    float jA = (s1Hash(vec2(cA, row)) - 0.5) * 0.4, jB = (s1Hash(vec2(cB, row)) - 0.5) * 0.4;
    float fx = x - col;
    float id = cA;
    float dx;
    if (fx < jA) { id = wrap > 0.0 ? mod(col - 1.0 + wrap, wrap) : col - 1.0; dx = jA - fx; }
    else if (fx > 1.0 + jB) { id = cB; dx = fx - 1.0 - jB; }
    else dx = min(fx - jA, 1.0 + jB - fx);
    float fy = fract(uv.y);
    float d = min(dx * ${f(STONE.blockL)}, min(fy, 1.0 - fy) * ${f(STONE.blockH)});   // distance to the joint, world units
    float w = ${f(STONE.mortar)};
    float mortar = (1.0 - smoothstep(w - px * 0.5, w + px * 0.7 + 0.012, d)) * min(1.0, 2.0 * w / px);
    return vec4(smoothstep(w * 0.6, w * 0.6 + 0.07, d), mortar, id, row);
  }`;

const STONE_MAIN = /* glsl */`
  if (s1On > 0.5) {
    vec3 N = inverseTransformDirection(normal, viewMatrix);
    float px = max(length(dFdx(vS1Pos)), length(dFdy(vS1Pos)));      // size of one pixel in the world
    vec3 T, B; vec2 p; float wrap = 0.0, stepX = ${f(STONE.blockL)};
    if (abs(N.y) > 0.7) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); p = vS1Pos.xz; }
    else {
      T = normalize(vec3(N.z, 0.0, -N.x)); B = vec3(0.0, 1.0, 0.0);
      #ifdef S1_ROUND
        // round tower: wrap a whole number of blocks around it
        vec2 r = vS1Pos.xz - vS1Axis.xy;
        T = normalize(vec3(r.y, 0.0, -r.x));
        float round_ = 6.28318 * vS1Axis.z;
        wrap = max(4.0, floor(round_ / ${f(STONE.blockL)} + 0.5)); stepX = round_ / wrap;
        p = vec2(atan(r.x, r.y) * vS1Axis.z, vS1Pos.y);
      #else
        p = vec2(dot(vS1Pos, T), vS1Pos.y);
      #endif
    }
    vec2 k = vec2(1.0 / stepX, 1.0 / ${f(STONE.blockH)});
    float e = max(0.012, px * 0.7);
    vec2 np = p * 0.45 + vec2(N.x, N.z) * 0.37;
    vec2 q = p + (texture2D(s1Noise, np * 1.3).rg - 0.5) * ${f(STONE.wear)};        // worn, uneven block edges
    vec4 b0 = s1Blocks(q * k, wrap, px);
    float hx = s1Blocks((q + vec2(e, 0.0)) * k, wrap, px).x, hy = s1Blocks((q + vec2(0.0, e)) * k, wrap, px).x;
    // world-space noise: 3 taps give the surface grain and its slope
    vec4 n0 = texture2D(s1Noise, np);
    float nx = texture2D(s1Noise, np + vec2(e * 0.45, 0.0)).g, ny = texture2D(s1Noise, np + vec2(0.0, e * 0.45)).g;
    vec4 big = texture2D(s1Noise, p * 0.06 + 0.31);

    float rnd = s1Hash(b0.zw + 3.7), rnd2 = s1Hash(b0.wz + 19.1);
    float tone = 1.0 + (rnd - 0.5) * 2.0 * ${f(STONE.blockVar)};
    vec3 tint = mix(vec3(0.94, 0.98, 1.08), vec3(1.10, 1.0, 0.88), rnd2);          // cooler or warmer block
    vec3 col = diffuseColor.rgb * tone * tint * (0.70 + 0.60 * n0.g) * (0.72 + 0.56 * big.r);
    col = mix(col, diffuseColor.rgb * ${f(STONE.mortarTone)} * (0.6 + 0.8 * n0.a), b0.y);     // darker, grainy mortar
    diffuseColor.rgb = col;
    roughnessFactor = clamp(roughnessFactor - 0.12 * rnd2 + 0.1 * b0.y, 0.0, 1.0);

    float fade = 1.0 / (1.0 + px * 6.0);                                             // calmer far away
    vec2 slope = vec2(hx - b0.x, hy - b0.x) / e * 0.045 + vec2(nx - n0.g, ny - n0.g) / e * 0.05;
    slope += (vec2(rnd, rnd2) - 0.5) * 0.16 * (1.0 - b0.y);                           // every block sits a little crooked
    N = normalize(N - (T * slope.x + B * slope.y) * ${f(STONE.stoneBump)} * fade);
    normal = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  }`;

// ---------- Rock: cracks, moss on top ----------
const ROCK_FN = /* glsl */`
  float s1RockH(vec2 p){ vec4 a = texture2D(s1Noise, p * 0.11), b = texture2D(s1Noise, p * 0.37 + 0.2);
    return a.r * 0.9 + b.g * 0.35 - (1.0 - smoothstep(0.0, 0.16, a.b)) * 0.30; }
  vec3 s1RockP(vec2 p, float e){ float h = s1RockH(p);
    return vec3(h, (s1RockH(p + vec2(e, 0.0)) - h) / e, (s1RockH(p + vec2(0.0, e)) - h) / e); }`;
const ROCK_MAIN = /* glsl */`
  if (s1On > 0.5) {
    vec3 N = inverseTransformDirection(normal, viewMatrix);
    float px = max(length(dFdx(vS1Pos)), length(dFdy(vS1Pos)));
    float e = max(0.03, px);
    vec3 w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;                            // triplanar blend
    vec3 X = s1RockP(vS1Pos.zy, e), Y = s1RockP(vS1Pos.xz, e), Z = s1RockP(vS1Pos.xy, e);
    float h = X.x * w.x + Y.x * w.y + Z.x * w.z;
    vec3 g = vec3(0.0, X.z, X.y) * w.x + vec3(Y.y, 0.0, Y.z) * w.y + vec3(Z.y, Z.z, 0.0) * w.z;
    vec3 N2 = normalize(N - (g - N * dot(g, N)) * 0.55 * ${f(STONE.rockBump)});
    float grain = texture2D(s1Noise, vS1Pos.xz * 0.5 + vS1Pos.y * 0.31).a;
    vec3 rock = mix(vec3(0.045, 0.043, 0.050), vec3(0.20, 0.185, 0.18), smoothstep(0.25, 1.0, h)) * (0.75 + 0.5 * grain);
    vec3 moss = mix(vec3(0.030, 0.085, 0.018), vec3(0.085, 0.17, 0.035), grain);
    float m = smoothstep(${f(STONE.mossStart)} - 0.15, ${f(STONE.mossStart)} + 0.15, N2.y * 0.6 + N.y * 0.4 + (h - 0.6) * 0.35);
    diffuseColor.rgb = mix(rock, moss, m);
    N2 = normalize(mix(N2, N, m * 0.35));                                             // moss is softer than rock
    normal = normalize((viewMatrix * vec4(N2, 0.0)).xyz);
  }`;

// ---------- Ground: grass and earth ----------
const GROUND_MAIN = /* glsl */`
  if (s1On > 0.5) {
    vec3 N = inverseTransformDirection(normal, viewMatrix);
    vec2 p = vS1Pos.xz;
    float px = max(length(dFdx(vS1Pos)), length(dFdy(vS1Pos)));
    float e = max(0.03, px * 0.5);
    vec4 big = texture2D(s1Noise, p * 0.021), mid = texture2D(s1Noise, p * 0.13 + 0.4), fine = texture2D(s1Noise, p * 0.6);
    #define S1_GH(q) (texture2D(s1Noise, (q) * 0.13 + 0.4).r * 0.9 + texture2D(s1Noise, (q) * 0.6).g * 0.22)
    float h = mid.r * 0.9 + fine.g * 0.22;
    vec2 g = vec2(S1_GH(p + vec2(e, 0.0)) - h, S1_GH(p + vec2(0.0, e)) - h) / e;
    float earth = smoothstep(0.50, 0.68, big.r * 0.6 + mid.g * 0.4 + (fine.a - 0.5) * 0.15);
    vec3 grass = mix(vec3(0.014, 0.045, 0.012), vec3(0.055, 0.125, 0.035), mid.r * 0.6 + fine.a * 0.4);
    vec3 soil = mix(vec3(0.030, 0.020, 0.013), vec3(0.085, 0.058, 0.036), fine.g);
    diffuseColor.rgb = mix(grass, soil, earth);
    vec3 N2 = normalize(N - vec3(g.x, 0.0, g.y) * ${f(STONE.groundBump)});
    normal = normalize((viewMatrix * vec4(N2, 0.0)).xyz);
  }`;

const KINDS = {
  Stone: [STONE_FN, STONE_MAIN], StoneDark: [STONE_FN, STONE_MAIN],
  Rock: [ROCK_FN, ROCK_MAIN], Ground: ['', GROUND_MAIN],
};

// true for upright cylinders (towers): their side normals point in many directions
function isRound(mesh) {
  const n = mesh.geometry.attributes.normal, m = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3(), dirs = new Set();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i).applyMatrix3(m).normalize();
    if (Math.abs(v.y) < 0.3) dirs.add(Math.round((Math.atan2(v.x, v.z) / Math.PI) * 8 + 8) % 16);
  }
  return dirs.size >= 6;
}

function patch(material, name, round, uniforms) {
  const [fn, main] = KINDS[name];
  const before = material.onBeforeCompile, oldKey = material.customProgramCacheKey();
  if (round) material.defines = { ...material.defines, S1_ROUND: '' };
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);                 // keep changes made by other steps
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vS1Pos; varying vec3 vS1Axis;
        #ifdef MERGED
          #ifndef PIECE_SIZE
            #define PIECE_SIZE
            attribute vec3 pieceSize;
          #endif
          attribute vec2 pieceCentre;      // see mergeStatic.js
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vS1Pos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #ifdef MERGED
          vS1Axis = vec3(pieceCentre, pieceSize.x);
        #else
          vS1Axis = vec3(modelMatrix[3].xz, length(modelMatrix[0].xyz));   // tower centre and radius
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + COMMON + fn)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + main);
  };
  material.customProgramCacheKey = () => `${oldKey}|step1-${name}-${round}`;
  material.needsUpdate = true;
}

// Prepares the materials once; returns a function that switches the detail on and off.
export function addStoneDetail(root) {
  const uniforms = { s1Noise: { value: makeNoiseTexture() }, s1On: { value: 1 } };
  const roundCopies = new Map(), flat = new Set();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !KINDS[o.material.name]) return;
    const mat = o.material;
    if (mat.name.startsWith('Stone') && isRound(o)) {
      if (!roundCopies.has(mat)) roundCopies.set(mat, mat.clone());
      o.material = roundCopies.get(mat);
    } else flat.add(mat);
  });
  flat.forEach((m) => patch(m, m.name, false, uniforms));
  roundCopies.forEach((m) => patch(m, m.name, true, uniforms));
  const set = (on) => { uniforms.s1On.value = on ? 1 : 0; };
  set.noise = uniforms.s1Noise.value;       // other steps can reuse the noise texture
  return set;
}
