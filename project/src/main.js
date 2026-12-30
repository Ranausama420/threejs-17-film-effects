// Castle in the jungle - three.js version (CodeNode AI)
// Loads the SAME scene as the first Blender video (exported from Blender as castle.glb),
// with the same DemoCam move, lights, sky and bloom.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { addStoneDetail } from './step01_stone.js';
import { addScatter } from './step02_scatter.js';
import { addLeafCards } from './step03_leaves.js';
import { addWeathering } from './step04_weather.js';
import { addWindowGlass } from './step05_glass.js';
import { addSoftShadows } from './step06_shadows.js';
import { addClouds } from './step07_clouds.js';
import { addHaze } from './step08_haze.js';
import { createDepthOfField } from './step09_dof.js';
import { createLayeredBloom } from './step10_bloom.js';
import { createHalation } from './step11_halation.js';
import { createMoonFlare } from './step12_flare.js';
import { createLensEdges } from './step13_lens_edges.js';
import { addFireflies } from './step14_fireflies.js';
import { createFilmGrade } from './step15_grade.js';
import { createFilmGrain } from './step16_grain.js';
import { startRecording } from './step17_record.js';
import { mergeStaticMeshes } from './mergeStatic.js';

// ---------- Settings (tuned to match the Blender render) ----------
const LOOK = {
  exposure: 0.7,        // overall brightness (matched to the Blender frame)
  lightScale: 1.0,      // all lamp brightness
  sunScale: 1.0,        // moonlight brightness
  ambient: 0.15,        // light coming from the purple sky
  bloomStrength: 0.06,  // Blender Glare: Bloom (three.js bloom is much stronger, so lower)
  bloomRadius: 0.2,     // glow size
  bloomThreshold: 1.0,  // Blender Glare threshold
  contrast: 1.15,       // Blender 'AgX - Punchy' look: a bit more contrast...
  saturation: 1.2,      // ...and colour
};
const params = new URLSearchParams(location.search);
for (const k of Object.keys(LOOK)) if (params.has(k)) LOOK[k] = parseFloat(params.get(k));
const FIXED_FRAME = params.has('frame') ? parseInt(params.get('frame')) : null; // for still tests

// ---------- FX switches for the 17 steps ----------
// URL: ?fx=all (default), ?fx=none, or ?fx=1,2,3   |   Keys: 1-9,0 = steps 1-10, Shift+1..7 = steps 11-17
const fxParam = params.get('fx') ?? 'all';
const FX = {};
for (let i = 1; i <= 17; i++) FX[i] = fxParam === 'all' || fxParam.split(',').map(Number).includes(i);
const fxHandlers = [];
function onFX(step, apply) { fxHandlers.push([step, apply]); apply(FX[step]); }   // each step registers here
window.FX = FX;
const fxLabel = Object.assign(document.createElement('div'), { id: 'fxLabel' });
fxLabel.style.cssText = 'position:fixed;top:16px;left:16px;padding:8px 14px;border-radius:8px;font:600 18px system-ui;' +
  'color:#ffd28a;background:rgba(10,8,25,.7);opacity:0;transition:opacity .3s;pointer-events:none';
document.body.appendChild(fxLabel);
addEventListener('keydown', (e) => {
  const d = e.code.startsWith('Digit') ? parseInt(e.code.slice(5)) : NaN;
  if (Number.isNaN(d)) return;
  const step = e.shiftKey ? 10 + d : (d === 0 ? 10 : d);
  if (step < 1 || step > 17) return;
  FX[step] = !FX[step];
  fxHandlers.filter(([s]) => s === step).forEach(([, apply]) => apply(FX[step]));
  fxLabel.textContent = `STEP ${step}: ${FX[step] ? 'ON' : 'OFF'}`;
  fxLabel.style.opacity = 1; clearTimeout(fxLabel.t); fxLabel.t = setTimeout(() => (fxLabel.style.opacity = 0), 1500);
});

// ---------- 1. Renderer: AgX colour, like Blender ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;        // Blender: View Transform AgX
renderer.toneMappingExposure = LOOK.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// ---------- 2. Sky: the same purple gradient as Blender's World ----------
// Blender: Color Ramp on height (Z). 0.45 -> dark navy, 0.80 -> purple, strength 0.8
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(500, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      low:  { value: new THREE.Color().setRGB(0.06, 0.04, 0.12, THREE.LinearSRGBColorSpace) },
      high: { value: new THREE.Color().setRGB(0.22, 0.12, 0.38, THREE.LinearSRGBColorSpace) },
      strength: { value: 0.8 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 low; uniform vec3 high; uniform float strength; varying vec3 vDir;
      void main(){ float f = clamp((vDir.y - 0.45) / 0.35, 0.0, 1.0);   // same as Blender's Color Ramp
      gl_FragColor = vec4(mix(low, high, f) * strength, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  })
);
scene.add(sky);
// the sky also lights the scene (Blender World lighting)
const ambient = new THREE.HemisphereLight(
  new THREE.Color().setRGB(0.22, 0.12, 0.38, THREE.LinearSRGBColorSpace),
  new THREE.Color().setRGB(0.06, 0.04, 0.12, THREE.LinearSRGBColorSpace), LOOK.ambient);
scene.add(ambient);

// ---------- 3. Load the castle from Blender ----------
// average colours of Blender's noise materials (from their Color Ramps, linear RGB)
const PROCEDURAL = {
  Ground:    { color: [0.035, 0.08, 0.03],   rough: 1.0 },
  Rock:      { color: [0.09, 0.13, 0.07],    rough: 1.0 },   // rock with green moss on top
  Stone:     { color: [0.32, 0.295, 0.315],  rough: 0.9 },
  StoneDark: { color: [0.16, 0.155, 0.175],  rough: 0.95 },
};
let camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 1000);
let mixer = null, composer = null, recording = false;
const FPS = 25, FRAMES = 125;              // same as the Blender shot: 125 frames at 25 fps = 5 s

new GLTFLoader().load(import.meta.env.BASE_URL + 'castle.glb', (gltf) => {
  scene.add(gltf.scene);

  gltf.scene.traverse((o) => {
    if (o.isLight) {                        // lamps and moonlight from Blender
      // the exporter turned Blender's values into physical units (x 683); turn them back
      if (o.isDirectionalLight) {           // Blender sun strength (0.6 for the moon)
        o.intensity = (o.intensity / 683) * LOOK.sunScale;
        o.castShadow = true; o.shadow.mapSize.set(2048, 2048);
      } else {                              // Blender watts / 4π  (40 W lamp -> 3.2)
        o.intensity = (o.intensity / 683) * LOOK.lightScale;
      }
    }
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      // Blender's procedural (noise) materials can't travel in glTF: give them their real Blender colours
      const fix = PROCEDURAL[o.material && o.material.name];
      if (fix) { o.material.color.setRGB(...fix.color, THREE.LinearSRGBColorSpace); o.material.roughness = fix.rough; o.material.metalness = 0; }
    }
  });

  camera = gltf.cameras[0];                 // Blender's DemoCam
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  mixer = new THREE.AnimationMixer(gltf.scene);   // DemoCam move + its target
  gltf.animations.forEach((clip) => mixer.clipAction(clip).play());

  // ---------- STEPS 1-17 go here (each one uses onFX(N, on => { ... })) ----------

  // STEP 1: Displacement / stone detail (blocks + mortar, mossy rock, grass and earth) - shader in step01_stone.js
  const setStoneDetail = addStoneDetail(gltf.scene);
  onFX(1, (on) => { setStoneDetail(on); });

  // STEP 2: Scattering (grass, ferns, glowing mushrooms, wind in the shader) - code in step02_scatter.js
  const setScatter = addScatter(scene, gltf.scene, camera, mixer, FRAMES / FPS);
  onFX(2, (on) => { setScatter(on); });

  // STEP 3: Leaf cards + translucency (leaf sprigs over the tree crowns, moonlight through the leaves) - code in step03_leaves.js
  const setLeafCards = addLeafCards(scene, gltf.scene, camera, mixer, FRAMES / FPS);
  window.LEAF_COUNT = setLeafCards.count;
  onFX(3, (on) => { setLeafCards(on); });

  // STEP 4: Weathering (chipped edges, dirt, rain streaks, patchy roof, tarnished gold) - shader in step04_weather.js
  const setWeathering = addWeathering(gltf.scene, setStoneDetail.noise);
  onFX(4, (on) => { setWeathering(on); });

  // STEP 5: Real glass (panes with sky reflection and dust, dark frames) - code in step05_glass.js
  const setWindowGlass = addWindowGlass(scene, gltf.scene, setStoneDetail.noise);
  window.WINDOW_COUNT = setWindowGlass.count;
  onFX(5, (on) => { setWindowGlass(on); });

  // STEP 6: Soft shadows (one moon key light with soft shadows, less ambient light) - code in step06_shadows.js
  const setSoftShadows = addSoftShadows(scene, gltf.scene, ambient, renderer);
  onFX(6, (on) => { setSoftShadows(on); });

  // STEP 7: Clouds (night clouds, moon halo and stars in the sky shader) - code in step07_clouds.js
  const setClouds = addClouds(sky, gltf.scene, mixer, setStoneDetail.noise);
  onFX(7, (on) => { setClouds(on); });

  // STEP 8: Haze (distance haze, moonlit side, warm glow at the castle, ground mist) - code in step08_haze.js
  const setHaze = addHaze(scene, gltf.scene, mixer);
  onFX(8, (on) => { setHaze(on); });

  // STEP 9: Depth of field (focus on the castle gate, round bokeh in the foreground) - code in step09_dof.js
  const depthOfField = createDepthOfField(camera);     // added to the composer below, right after the RenderPass
  onFX(9, (on) => { depthOfField.set(on); });

  // STEP 10: 3-layer bloom (tight, medium, wide) - code in step10_bloom.js
  const layeredBloom = createLayeredBloom();           // added to the composer below, next to the single bloom
  onFX(10, (on) => { layeredBloom.set(on); });

  // STEP 11: Halation (red-orange film fringe around bright lights, purple lamps stay purple) - code in step11_halation.js
  const halation = createHalation(camera, gltf.scene);  // added to the composer below, after the bloom
  onFX(11, (on) => { halation.set(on); });

  // STEP 12: Lens flare (moon only: short streak and soft ghosts) - code in step12_flare.js
  const moonFlare = createMoonFlare(camera, gltf.scene);  // added to the composer below, after the halation
  onFX(12, (on) => { moonFlare.set(on); });

  // STEP 13: Radial blur + vignette (soft, slightly darker corners) - code in step13_lens_edges.js
  const lensEdges = createLensEdges(camera, gltf.scene);  // added at the end of the composer below, after the colours
  onFX(13, (on) => { lensEdges.set(on); });

  // STEP 14: Fireflies (drifting, twinkling lights and a few big bokeh discs near the lens) - code in step14_fireflies.js
  const setFireflies = addFireflies(scene, gltf.scene, camera, mixer, FRAMES / FPS);
  window.FIREFLY_COUNT = `${setFireflies.count} new, ${setFireflies.hidden} old ones hidden`;
  onFX(14, (on) => { setFireflies(on); });

  // STEP 15: Film grade (cool shadows, golden highlights, softer contrast) - code in step15_grade.js
  const filmGrade = createFilmGrade();                  // added at the end of the composer below
  onFX(15, (on) => { filmGrade.set(on); });

  // STEP 16: Film grain (very fine, always the last pass) - code in step16_grain.js
  const filmGrain = createFilmGrain();                  // added as the very last pass of the composer below
  onFX(16, (on) => { filmGrain.set(on); });

  // STEP 17: Final clip (?record=1 records the shot frame by frame as MP4) - code in step17_record.js
  // Shift+7 switches ALL 16 effects off and on together: the big before/after
  const RECORD = params.has('record');
  let step17Ready = false;                              // nothing happens at start-up, only when the key is pressed
  onFX(17, (on) => {
    if (step17Ready) fxHandlers.forEach(([step, apply]) => { if (step < 17) { FX[step] = on; apply(on); } });
    step17Ready = true;
  });

  // ---------- Merge the castle meshes: KEEP THIS LAST, add new steps above it ----------
  // One mesh per material instead of ~1800. The originals stay hidden for look-ups; ?merge=0 switches it off.
  if (params.get('merge') !== '0') {
    window.MERGE = mergeStaticMeshes(gltf.scene, camera);
    // only the camera moves, so the shadow map is drawn once. If a later step moves a light or a shadow
    // caster, set renderer.shadowMap.needsUpdate = true in every frame (or remove the next line).
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    addEventListener('keydown', () => { renderer.shadowMap.needsUpdate = true; });   // a step was switched
  }

  // ---------- 4. Bloom: same as Blender's Glare node ----------
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  depthOfField.attach(composer);            // STEP 9 (before the bloom, like in a real lens)
  const singleBloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight),
    LOOK.bloomStrength, LOOK.bloomRadius, LOOK.bloomThreshold);
  composer.addPass(singleBloom);
  layeredBloom.attach(composer, singleBloom);   // STEP 10 replaces the single bloom while it is on
  halation.attach(composer);                     // STEP 11 (after the bloom)
  moonFlare.attach(composer);                    // STEP 12
  composer.addPass(new OutputPass());       // applies AgX + sRGB
  composer.addPass(new ShaderPass({         // 'Punchy' look on top, like Blender's Look setting
    uniforms: { tDiffuse: { value: null }, contrast: { value: LOOK.contrast }, saturation: { value: LOOK.saturation } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
        c = (c - 0.5) * contrast + 0.5;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
  }));
  filmGrade.attach(composer);               // STEP 15 (before the vignette and any grain)
  lensEdges.attach(composer);               // STEP 13 (on the finished colours)
  filmGrain.attach(composer);               // STEP 16: KEEP THIS LAST, nothing may come after the grain

  if (FIXED_FRAME !== null) {               // still frame for testing: ?frame=60
    mixer.setTime((FIXED_FRAME - 1) / FPS);
    composer.render();
    window.__done = true;
  } else if (RECORD) {                      // STEP 17: not in real time, one exact frame after the other
    recording = true;
    startRecording({ renderer, composer, camera, mixer, fps: FPS, frames: Math.min(parseInt(params.get('frames')) || FRAMES, FRAMES),
      show: (text) => { document.title = fxLabel.textContent = text; fxLabel.style.opacity = 1; } });
  } else {
    renderer.setAnimationLoop(animate);
  }
});

// ---------- 5. Play the 5-second shot in a loop ----------
const clock = new THREE.Clock();
function animate() {
  const t = clock.getElapsedTime() % (FRAMES / FPS);
  mixer.setTime(t);
  composer.render();
}

// ---------- 6. Keep it full-screen ----------
addEventListener('resize', () => {
  if (recording) return;                    // the clip keeps its 1920x1080
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
});
