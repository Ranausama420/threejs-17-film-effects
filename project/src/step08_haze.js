// STEP 8: Haze - cool air between the camera and far objects, moonlit side, warm glow at the castle, low ground mist.
// Replaces the formula of three.js's own fog, so all normal materials get it without an extra full-screen pass.
// The sky (own shader) and the moon are not touched. Must run before the first frame is drawn.
import * as THREE from 'three';

export const HAZE = {
  color: [0.070, 0.084, 0.130],     // cool blue-grey
  start: 20,                        // no haze closer than this (world units from the camera)
  density: 0.022,
  max: 0.55,                        // far objects never disappear completely
  castle: 0.30,                     // only this much of the haze on the castle itself
  castleRadius: [9, 19],            // full protection inside, none outside
  moonSide: [0.105, 0.115, 0.160],  // extra light in the haze towards the moon
  warm: [0.040, 0.021, 0.007],      // glow in the air around the castle lights
  warmAt: [0, 3, 4.5],
  mist: 0.055,                      // thin mist on the ground
  mistHeight: 0.9,
  mistColor: [0.095, 0.115, 0.160],
};
const f = (n) => Number(n).toFixed(4);
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;

export function addHaze(scene, root, mixer) {
  root.updateMatrixWorld(true);
  const moon = root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3());

  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHazeView;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vHazeView = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;      // fogNear = on/off, fogFar = time
  varying vec3 vHazeView;
  vec3 addHaze(vec3 col){
    float d = length(vHazeView);
    vec3 dir = (vec4(vHazeView / d, 0.0) * viewMatrix).xyz;                // view direction in the world
    vec3 P = cameraPosition + dir * d;

    // 1. distance haze, less on the castle
    float far_ = 1.0 - exp(-max(d - ${f(HAZE.start)}, 0.0) * ${f(HAZE.density)});
    float keep = mix(${f(HAZE.castle)}, 1.0, smoothstep(${f(HAZE.castleRadius[0])}, ${f(HAZE.castleRadius[1])}, length(P.xz)));
    float a = far_ * ${f(HAZE.max)} * keep;
    float ang = acos(clamp(dot(dir, normalize(${v3(moon.toArray())} - cameraPosition)), -1.0, 1.0));
    vec3 air = fogColor + ${v3(HAZE.moonSide)} * exp(-ang * 4.0);

    // 2. thin mist: how long the view ray travels through the layer above the ground
    float top = ${f(-3 + HAZE.mistHeight)};
    float path = min(max(top - P.y, 0.0) / max(-dir.y, 0.04), 12.0);
    vec2 q = P.xz * 0.21 + vec2(fogFar * 0.05, fogFar * 0.02);
    float patches = 0.5 + 0.3 * sin(q.x * 1.7 + 1.3 * sin(q.y * 1.1)) + 0.25 * sin(q.y * 2.3 + 1.7 * sin(q.x * 0.9 + 2.0));
    patches = smoothstep(0.15, 1.0, patches);                              // clear gaps between the patches
    float m = (1.0 - exp(-path * ${f(HAZE.mist)})) * patches * mix(0.5, 1.0, keep);

    vec3 c = mix(col, air, a);
    c = mix(c, ${v3(HAZE.mistColor)}, m);

    // 3. warm light in the air near the castle lamps (exact integral of 1/r2 along the view ray)
    vec3 toL = ${v3(HAZE.warmAt)} - cameraPosition;
    float t0 = dot(toL, dir), h = sqrt(max(dot(toL, toL) - t0 * t0, 0.0) + 1.5);
    float glow = (atan((d - t0) / h) + atan(t0 / h)) / h * exp(-h * 0.22);
    c += ${v3(HAZE.warm)} * max(glow, 0.0);
    return mix(col, c, fogNear);
  }
#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = addHaze(gl_FragColor.rgb);\n#endif';

  scene.fog = new THREE.Fog(new THREE.Color().setRGB(...HAZE.color, THREE.LinearSRGBColorSpace), 1, 0);
  // the moon and the old clouds belong to the sky
  root.traverse((o) => { if (o.isMesh && (o.name === 'Moon' || o.material.name === 'Cloud')) o.material.fog = false; });
  scene.onBeforeRender = () => { scene.fog.far = mixer.time; };
  return (on) => { scene.fog.near = on ? 1 : 0; };
}
