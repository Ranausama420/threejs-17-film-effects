// STEP 3: Leaf cards + translucency - small leaf sprigs over the tree and bush crowns.
// One InstancedMesh (= one draw call). Placement runs once at start-up; flutter and light are in the shader.
import * as THREE from 'three';

export const LEAVES = {
  count: 28000,          // number of cards; each card shows a sprig of 5 leaves
  size: 0.0165,          // card size per unit of camera distance (far trees get bigger cards)
  minSize: 0.34, maxSize: 0.85,
  tilt: 0.65,            // how far a card leans away from the crown surface (radians)
  innerDark: 0.45,       // the solid ball under the leaves gets this much of its colour
  through: 2.6,          // light through the leaf when the moon is right behind it
  fill: 0.22,            // soft moonlight on every leaf
  night: 0.5,            // 0 = daytime green, 1 = colourless blue-grey night leaves
  flutter: 0.02,         // wind (world units)
};

let seed = 4711;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

// 128 px sprig, drawn once.  G = leaf shape (alphaMap reads green), R = light/dark inside the leaf
function sprigTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(150,0,0)'; g.fillRect(0, 0, 128, 128);
  const leaf = (x, y, a, len, w, shade) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${shade},255,0)`;
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(w, -len * 0.25, w * 0.9, -len * 0.7, 0, -len);
    g.bezierCurveTo(-w * 0.9, -len * 0.7, -w, -len * 0.25, 0, 0); g.fill();
    g.strokeStyle = `rgb(${Math.round(shade * 0.55)},255,0)`; g.lineWidth = 2.5;    // middle vein
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.85); g.stroke();
    g.restore();
  };
  leaf(62, 100, -1.45, 58, 19, 165); leaf(66, 100, 1.4, 58, 19, 185);
  leaf(62, 82, -0.8, 62, 20, 215); leaf(66, 82, 0.75, 62, 20, 195); leaf(64, 74, 0.02, 70, 21, 245);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 2;
  return t;
}

// Finds spots on the crowns that the DemoCam really sees (not hidden inside or behind another crown)
function placeLeaves(crowns, camera, mixer, duration) {
  const keep = mixer.time, views = [];
  for (const k of [0, 0.5, 0.999]) {
    mixer.setTime(k * duration); camera.updateMatrixWorld(true);
    views.push({ p: camera.getWorldPosition(new THREE.Vector3()),
      m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) });
  }
  mixer.setTime(keep); camera.updateMatrixWorld(true);

  // more cards on crowns that look big on the screen
  let sum = 0;
  for (const c of crowns) {
    c.dist = Math.min(...views.map((v) => v.p.distanceTo(c.p)));
    sum += c.weight = (c.s.x * c.s.y + c.s.y * c.s.z + c.s.x * c.s.z) / (c.dist * c.dist);
  }
  const q = new THREE.Vector3();
  const hides = (o, a, p) => {              // is crown o between the camera a and the leaf p?
    const ax = (a.x - o.p.x) / o.s.x, ay = (a.y - o.p.y) / o.s.y, az = (a.z - o.p.z) / o.s.z;
    const dx = (p.x - o.p.x) / o.s.x - ax, dy = (p.y - o.p.y) / o.s.y - ay, dz = (p.z - o.p.z) / o.s.z - az;
    const A = dx * dx + dy * dy + dz * dz, B = ax * dx + ay * dy + az * dz, C = ax * ax + ay * ay + az * az - 0.8;
    const D = B * B - A * C;
    if (D <= 0) return false;
    const t = (-B - Math.sqrt(D)) / A;
    return t > 0 && t < 0.985;
  };
  const visible = (p, n) => views.some((v) => {
    if (n.x * (v.p.x - p.x) + n.y * (v.p.y - p.y) + n.z * (v.p.z - p.z) < -0.25 * v.p.distanceTo(p)) return false;
    q.copy(p).applyMatrix4(v.m);
    return Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.08 && q.z < 1 && !crowns.some((o) => hides(o, v.p, p));
  });

  const spots = [];
  for (let tries = 0; spots.length < LEAVES.count && tries < LEAVES.count * 14; tries++) {
    let r = rnd() * sum, c = crowns[0];
    for (const k of crowns) { c = k; if ((r -= k.weight) <= 0) break; }
    const y = range(-0.75, 1), a = rnd() * Math.PI * 2, h = Math.sqrt(1 - y * y), lift = range(0.93, 1.07);
    const u = new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h);
    const p = u.clone().multiply(c.s).multiplyScalar(lift).add(c.p);
    if (p.y < -2.95) continue;                                   // below the ground
    const n = u.divide(c.s).normalize();
    if (visible(p, n)) spots.push({ p, n, c, lift });
  }
  return spots;
}

function leafMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ name: 'LeafCards', side: THREE.DoubleSide, alphaMap: sprigTexture(), alphaTest: 0.4 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float s3Time; varying vec3 vS3Pos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 c = instanceMatrix[3].xyz; float t = s3Time * 1.256637;      // whole waves in 5 s: clean loop
          float s = sin(t * 2.0 - c.x * 0.35 - c.z * 0.2) + 0.6 * sin(t * 6.0 + c.x * 2.1 + c.y * 3.3);
          transformed.z += s * ${LEAVES.flutter.toFixed(4)} / length(instanceMatrix[0].xyz) * (uv.y + 0.3);
          vS3Pos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 s3Moon; uniform float s3Through; uniform float s3Fill; varying vec3 vS3Pos;')
      .replace('#include <alphamap_fragment>', `vec4 s3Tex = texture2D(alphaMap, vAlphaMapUv);
        diffuseColor.a *= s3Tex.g; diffuseColor.rgb *= 0.35 + 0.9 * s3Tex.r;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 day = diffuseColor.rgb;
          // at night the eye loses colour: pull the leaves towards a cool blue-green
          diffuseColor.rgb = mix(day, dot(day, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.72, 1.0, 1.12), ${LEAVES.night.toFixed(3)});
          vec3 toMoon = normalize(s3Moon - vS3Pos), look = normalize(vS3Pos - cameraPosition);
          float behind = pow(max(dot(look, toMoon), 0.0), 10.0);             // moon behind the leaf, seen from the camera
          vec3 N = inverseTransformDirection(normal, viewMatrix);
          float open = smoothstep(-0.5, 0.8, N.y);                           // lower leaves sit in the shade of the crown
          vec3 lit = diffuseColor.rgb * vec3(0.62, 0.85, 1.0) * s3Fill;
          vec3 thru = day * vec3(1.25, 1.15, 0.55) * s3Through * behind;   // light through a leaf turns yellow-green
          totalEmissiveRadiance += (lit + thru) * (0.15 + 0.85 * open); }`);
  };
  mat.customProgramCacheKey = () => 'step3-leaf';
  return mat;
}

export function addLeafCards(scene, root, camera, mixer, duration) {
  root.updateMatrixWorld(true);
  // crowns = the round "Icosphere" meshes with a Leaf material (palm leaves and vines keep their own shape)
  const crowns = [], inner = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !/^Leaf2?$/.test(o.material.name) || !o.name.startsWith('Icosphere')) return;
    crowns.push({ p: o.getWorldPosition(new THREE.Vector3()), s: o.getWorldScale(new THREE.Vector3()), color: o.material.color.clone() });
    if (!inner.has(o.material)) {
      const m = o.material.clone();
      inner.set(o.material, { m, full: m.color.clone() });
    }
    o.material = inner.get(o.material).m;   // own copy, so only the crowns get darker
  });

  const moon = root.getObjectByName('Moon');
  const uniforms = {
    s3Time: { value: 0 }, s3Through: { value: LEAVES.through }, s3Fill: { value: LEAVES.fill },
    s3Moon: { value: moon ? moon.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-18, 22, -40) },
  };
  const spots = placeLeaves(crowns, camera, mixer, duration);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.15, 0), leafMaterial(uniforms), spots.length);
  const o = new THREE.Object3D(), col = new THREE.Color(), z = new THREE.Vector3(0, 0, 1);
  const spin = new THREE.Quaternion(), lean = new THREE.Quaternion(), e = new THREE.Euler();
  spots.forEach(({ p, n, c, lift }, i) => {
    o.position.copy(p);
    lean.setFromEuler(e.set(range(-1, 1) * LEAVES.tilt, range(-1, 1) * LEAVES.tilt, 0));
    o.quaternion.setFromUnitVectors(z, n).multiply(spin.setFromAxisAngle(z, rnd() * Math.PI * 2)).multiply(lean);
    o.scale.setScalar(THREE.MathUtils.clamp(c.dist * LEAVES.size, LEAVES.minSize, LEAVES.maxSize) * range(0.7, 1.25));
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    const light = range(0.75, 1.35) * (0.6 + (lift - 0.93) * 4.3);          // leaves deeper in the crown are darker
    mesh.setColorAt(i, col.copy(c.color).multiplyScalar(light).lerp(new THREE.Color(0.10, 0.13, 0.03), rnd() * 0.3));
  });
  mesh.name = 'Step3_LeafCards';
  mesh.castShadow = false; mesh.receiveShadow = true;    // the crowns already cast the shadow
  mesh.onBeforeRender = () => { uniforms.s3Time.value = mixer.time; };
  scene.add(mesh);

  const set = (on) => {
    mesh.visible = on;
    inner.forEach(({ m, full }) => m.color.copy(full).multiplyScalar(on ? LEAVES.innerDark : 1));
  };
  set.count = spots.length;
  return set;
}
