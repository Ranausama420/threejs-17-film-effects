// STEP 6: Soft shadows - one clear moonlight (key light) with soft shadows, less flat ambient light.
// Only this ONE light casts shadows. The shadow map is drawn once, not in every frame (see main.js, merge block).
import * as THREE from 'three';

export const SHADOWS = {
  color: [0.60, 0.76, 1.0],     // cool blue-white
  intensity: 4.5,
  // film cheat: same side as the moon, but higher (41 instead of 20 degrees) and further left,
  // otherwise the forest blocks all the light and no shadow shapes are visible
  raise: 41, swing: 30,         // degrees
  mapSize: 2048,
  softness: 5,                  // blur radius in shadow map pixels
  ambient: 0.45,                // flat sky light: this much of the normal value
  lampRange: 45,                // the unshadowed lamp next to the moon only reaches clouds and far trees
  // the castle area that gets shadows (world units)
  area: new THREE.Box3(new THREE.Vector3(-20, -3, -20), new THREE.Vector3(20, 12, 17)),
};

export function addSoftShadows(scene, root, ambient, renderer) {
  root.updateMatrixWorld(true);
  const moon = root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3());
  let oldSun = null, moonLamp = null, best = Infinity;
  const p = new THREE.Vector3();
  root.traverse((o) => {
    if (o.isDirectionalLight) oldSun = o;
    if (o.isPointLight && o.getWorldPosition(p).distanceTo(moon) < Math.min(best, 6)) { best = p.distanceTo(moon); moonLamp = o; }
  });

  // key light: comes from the side of the moon you see in the sky
  const key = new THREE.DirectionalLight(new THREE.Color().setRGB(...SHADOWS.color, THREE.LinearSRGBColorSpace), SHADOWS.intensity);
  key.name = 'Step6_MoonKey';
  const centre = SHADOWS.area.getCenter(new THREE.Vector3());
  const toMoon = moon.clone().sub(centre), rad = THREE.MathUtils.degToRad;
  const around = Math.atan2(toMoon.x, toMoon.z) + rad(SHADOWS.swing), up = rad(SHADOWS.raise);
  const dir = new THREE.Vector3(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up));
  key.position.copy(centre).addScaledVector(dir, 60);
  key.target.position.copy(centre);
  scene.add(key, key.target);

  // fit the shadow camera tightly around the castle area
  const cam = key.shadow.camera;
  const view = new THREE.Matrix4().lookAt(key.position, centre, cam.up).setPosition(key.position).invert();
  const fit = new THREE.Box3(), { min, max } = SHADOWS.area;
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) fit.expandByPoint(p.set(x, y, z).applyMatrix4(view));
  cam.left = fit.min.x; cam.right = fit.max.x; cam.bottom = fit.min.y; cam.top = fit.max.y;
  cam.near = Math.max(1, -fit.max.z - 32);            // 32 units towards the moon: trees behind the castle cast shadows too
  cam.far = -fit.min.z + 1;
  cam.updateProjectionMatrix();
  key.castShadow = true;
  key.shadow.mapSize.set(SHADOWS.mapSize, SHADOWS.mapSize);
  key.shadow.radius = SHADOWS.softness;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;

  const plants = [];
  scene.traverse((o) => { if (o.isInstancedMesh && (o.name === 'Step3_LeafCards' || /^Scatter_(short|tall|fern)$/.test(o.name))) plants.push(o); });
  const normal = { ambient: ambient.intensity, range: moonLamp ? moonLamp.distance : 0 };

  return (on) => {
    key.visible = on;
    if (oldSun) oldSun.visible = !on;                 // always exactly one sun: no shader rebuild when switching
    if (moonLamp) moonLamp.distance = on ? SHADOWS.lampRange : normal.range;
    ambient.intensity = normal.ambient * (on ? SHADOWS.ambient : 1);
    plants.forEach((m) => { m.castShadow = on; });
    renderer.shadowMap.needsUpdate = true;
  };
}
