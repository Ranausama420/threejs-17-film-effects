// STEP 14: Fireflies - 70 living lights instead of the static gold dots. One draw call; drifting and twinkling run in the shader.
// 64 fly low over the ground, 6 are very close to the lens and become big, dim bokeh discs.
import * as THREE from 'three';

export const FIREFLIES = {
  count: 64, lens: 6,
  ground: -3, minHeight: 0.35, maxHeight: 2.7,        // metres above the ground (always below 3 m)
  size: 0.05,                                         // radius (world units)
  colour: [1.0, 0.72, 0.20], brightness: 11,
  drift: 0.45,                                        // how far they wander (world units)
  lensBrightness: 0.075, lensSize: 0.042,             // radius of the big discs (part of the picture height)
  focus: [0, 1.6, 4.0],                               // same focus point as the depth of field (step 9)
};
const f = (n) => Number(n).toFixed(4);
let seed = 2024;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

// places the camera sees: not hidden behind something and never in front of the castle face
function findPlaces(root, camera, mixer, duration) {
  const keep = mixer.time, views = [], v = new THREE.Vector3();
  for (const k of [0, 0.25, 0.5, 0.75, 0.999]) {
    mixer.setTime(k * duration); camera.updateMatrixWorld(true);
    const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), face = new THREE.Box2();
    for (const x of [-6.3, 6.3]) for (const y of [0, 11]) for (const z of [-4, 4.8]) { v.set(x, y, z).applyMatrix4(m); face.expandByPoint(new THREE.Vector2(v.x, v.y)); }
    face.expandByScalar(0.05);                        // a little room for the drifting
    views.push({ m, face, p: camera.getWorldPosition(new THREE.Vector3()) });
  }
  mixer.setTime(keep); camera.updateMatrixWorld(true);

  const solid = []; root.traverse((o) => { if (o.isMesh && o.visible && !/^Light|^Cloud|^Moon/.test(o.material.name)) solid.push(o); });
  const ray = new THREE.Raycaster(), places = [], p2 = new THREE.Vector2();
  for (let tries = 0; places.length < FIREFLIES.count && tries < 1500; tries++) {
    const p = new THREE.Vector3(range(-20, 20), FIREFLIES.ground + range(FIREFLIES.minHeight, FIREFLIES.maxHeight), range(-13, 17));
    if (places.some((q) => q.distanceToSquared(p) < 1.2)) continue;
    let ok = true, seen = 0;
    for (const w of views) {
      v.copy(p).applyMatrix4(w.m);
      if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98 || v.z > 1) continue;
      if (p.z > -4 && w.face.containsPoint(p2.set(v.x, v.y))) { ok = false; break; }
      seen++;
    }
    if (!ok || seen < 2) continue;
    const w = views[places.length % 5], d = v.copy(p).sub(w.p).length();      // free line of sight in one of the views
    ray.set(w.p, v.normalize()); ray.far = d + 0.3;
    if (ray.intersectObjects(solid, false).length) continue;
    places.push(p);
  }
  return places;
}

export function addFireflies(scene, root, camera, mixer, duration) {
  root.updateMatrixWorld(true);
  const places = findPlaces(root, camera, mixer, duration);

  // the old ones: the smallest gold spheres get their own material, so only they can be hidden (also when merged)
  // (the gold lights on the wreaths have the same size: they sit next to a red bow and must stay)
  let oldMat = null, hidden = 0; const s = new THREE.Vector3(), bows = [];
  root.traverse((o) => { if (o.isMesh && o.material.name === 'Bow') bows.push(o.getWorldPosition(new THREE.Vector3())); });
  root.traverse((o) => {
    if (!o.isMesh || o.material.name !== 'LightGold' || o.getWorldScale(s).x > 0.045) return;
    o.getWorldPosition(s);
    if (bows.some((b) => b.distanceTo(s) < 0.7)) return;
    hidden++;
    oldMat ??= Object.assign(o.material.clone(), { name: 'LightGoldFirefly' });
    o.material = oldMat;
  });

  const n = places.length + FIREFLIES.lens, at = new Float32Array(n * 4), rhythm = new Float32Array(n * 4);
  places.forEach((p, i) => at.set([p.x, p.y, p.z, 0], i * 4));
  // close to the lens: x, y on the screen (-1..1), distance; only at the sides and the bottom
  [[-0.88, -0.42, 2.4], [-0.62, -0.86, 3.0], [0.90, -0.10, 2.7], [0.70, -0.80, 2.2], [-0.95, 0.16, 3.4], [0.28, -0.93, 3.3]]
    .slice(0, FIREFLIES.lens).forEach((l, i) => at.set([...l, 1], (places.length + i) * 4));
  for (let i = 0; i < n; i++) rhythm.set([rnd(), range(0.22, 0.62), range(0.75, 1.25), rnd()], i * 4);     // phase, blinks per second, size, second phase

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4));
  geo.setAttribute('rhythm', new THREE.InstancedBufferAttribute(rhythm, 4));
  geo.instanceCount = n;

  const uniforms = { time: { value: 0 }, height: { value: 900 } };
  const mat = new THREE.ShaderMaterial({
    name: 'Fireflies', uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 at, rhythm; uniform float time, height; varying vec2 vP; varying float vSoft, vLight, vLens;
      void main(){
        vP = position.xy; vLens = at.w;
        float a = rhythm.x * 6.28318, b = rhythm.w * 6.28318, t = time;
        // smooth wandering: slow waves that never line up
        vec3 w = vec3(sin(t * 0.61 + a) + 0.5 * sin(t * 1.37 + b), 0.55 * sin(t * 0.83 + b) + 0.3 * sin(t * 1.71 + a), cos(t * 0.53 + b) + 0.5 * sin(t * 1.19 + a * 1.7)) * ${f(FIREFLIES.drift / 1.5)};
        // twinkle: soft flashes, every firefly in its own rhythm
        float blink = 0.5 + 0.5 * sin(6.28318 * (t * rhythm.y + rhythm.w) + 0.8 * sin(t * 1.1 + a));
        blink = 0.12 + 0.88 * blink * blink * (3.0 - 2.0 * blink);
        vec4 mv; float r;                                                    // r = radius, part of the picture height
        if (at.w > 0.5) {                                                    // close to the lens: moves with the camera
          vec2 half_ = vec2(1.0 / projectionMatrix[0][0], 1.0 / projectionMatrix[1][1]);
          mv = vec4((at.xy + w.xy * 0.10) * half_ * at.z, -at.z, 1.0);
          r = ${f(FIREFLIES.lensSize)} * rhythm.z; vSoft = 1.0; vLight = ${f(FIREFLIES.lensBrightness)} * (0.35 + 0.65 * blink);
        } else {
          vec3 p = at.xyz + w; p.y = clamp(p.y, ${f(FIREFLIES.ground + 0.15)}, ${f(FIREFLIES.ground + 2.95)});
          mv = viewMatrix * vec4(p, 1.0);
          float z = max(-mv.z, 0.5), focus = -(viewMatrix * vec4(${FIREFLIES.focus.map(f).join(', ')}, 1.0)).z;
          float core = ${f(FIREFLIES.size)} * rhythm.z * projectionMatrix[1][1] / z * 0.5;
          float blur = clamp((focus / z - 1.14) * 1.9, 0.0, 1.0) * 0.015;      // same lens as step 9
          float smallest = 1.3 / height;
          r = max(core, smallest) + blur;
          vSoft = smoothstep(0.0, 0.006, blur);
          vLight = ${f(FIREFLIES.brightness)} * blink * (core * core + 0.25 * smallest * smallest) / (core * core + 0.25 * smallest * smallest + blur * blur * 0.55);
          r *= mix(2.2, 1.0, vSoft);                                           // room for the soft glow of sharp ones
        }
        gl_Position = projectionMatrix * mv;
        gl_Position.xy += position.xy * r * 2.0 * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.0) * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP; varying float vSoft, vLight, vLens;
      void main(){
        float d = length(vP); if (d > 1.0) discard;
        float point = exp(-d * d * 9.0) - 0.0001, disc = (1.0 - smoothstep(mix(0.80, 0.45, vLens), 1.0, d)) * (0.75 + 0.25 * d * d);
        vec3 c = mix(vec3(${FIREFLIES.colour.map(f).join(', ')}), vec3(1.0, 0.86, 0.45), (1.0 - vSoft) * exp(-d * d * 20.0));
        c = mix(c, vec3(1.0, 0.88, 0.62), vLens);                            // near the lens: pale and see-through, not brown
        gl_FragColor = vec4(c * vLight * mix(point, disc, vSoft), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Step14_Fireflies'; mesh.frustumCulled = false; mesh.renderOrder = 5;
  const size = new THREE.Vector2();
  mesh.onBeforeRender = (renderer) => { uniforms.time.value = mixer.time; uniforms.height.value = renderer.getDrawingBufferSize(size).y; };
  scene.add(mesh);

  const set = (on) => { mesh.visible = on; if (oldMat) oldMat.visible = !on; };
  set.count = n; set.hidden = hidden;
  return set;
}
