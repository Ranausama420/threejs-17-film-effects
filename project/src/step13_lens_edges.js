// STEP 13: Radial blur + vignette - the picture gets softer and a little darker towards the corners.
// One pass, last in the chain (after the colours are final). The castle and the moon are protected by masks that follow them on the screen.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const EDGES = {
  blur: 0.012,             // length of the blur in the corners (part of the distance to the centre)
  start: 0.50, end: 1.05,  // where the blur starts and is full (0 = centre, 1 = corner)
  vignette: 0.13,          // corners 13% darker (runs after the colour management, so this is what you see)
  vignetteStart: 0.35,
  castle: { at: [0, 4.5, 0], size: [8.0, 8.5] },     // protected area around the castle (world units)
  moonRadius: 2.2,
};
const TAPS = 10;
const f = (n) => Number(n).toFixed(4);

class LensEdgesPass extends Pass {
  constructor(camera, moon) {
    super();
    this.camera = camera; this.moon = moon; this.castle = new THREE.Vector3(...EDGES.castle.at); this.p = new THREE.Vector3();
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { t: { value: null }, aspect: { value: 1.78 }, castle: { value: new THREE.Vector4() }, moon: { value: new THREE.Vector4() } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform float aspect; uniform vec4 castle, moon; varying vec2 vUv;      // xy = place, zw = size on the screen
        void main(){
          vec2 c = vUv - 0.5;
          float r = length(c * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);                  // 0 = centre, 1 = corner
          float keepCastle = smoothstep(0.85, 1.35, length((vUv - castle.xy) / castle.zw));
          float keepMoon = smoothstep(1.3, 2.6, length((vUv - moon.xy) / moon.zw));
          float amount = smoothstep(${f(EDGES.start)}, ${f(EDGES.end)}, r) * keepCastle * keepMoon * ${f(EDGES.blur)};
          vec4 col = textureLod(t, vUv, 0.0);
          if (amount > 0.0008) {
            // samples on a line towards the centre; the small random shift hides the single steps
            float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            vec3 s = vec3(0.0);
            for (int i = 0; i < ${TAPS}; i++) s += textureLod(t, vUv - c * amount * ((float(i) + n) / ${f(TAPS)} * 2.0 - 1.0), 0.0).rgb;
            col.rgb = s / ${f(TAPS)};
          }
          col.rgb *= 1.0 - ${f(EDGES.vignette)} * smoothstep(${f(EDGES.vignetteStart)}, 1.0, r);
          gl_FragColor = col; }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  // place and size of an object on the screen (0..1)
  onScreen(world, w, h, out) {
    const cam = this.camera, p = this.p.copy(world).applyMatrix4(cam.matrixWorldInverse), depth = -p.z, e = cam.projectionMatrix.elements;
    if (depth <= 0) return out.set(-9, -9, 0.01, 0.01);
    p.applyMatrix4(cam.projectionMatrix);
    return out.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, (w * e[0]) / depth / 2, (h * e[5]) / depth / 2);
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    this.onScreen(this.castle, ...EDGES.castle.size, u.castle.value);
    this.onScreen(this.moon, EDGES.moonRadius, EDGES.moonRadius, u.moon.value);
    u.aspect.value = this.camera.aspect; u.t.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

export function createLensEdges(camera, root) {
  root.updateMatrixWorld(true);
  const pass = new LensEdgesPass(camera, root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3()));
  return { set: (on) => { pass.enabled = on; }, attach: (composer) => composer.addPass(pass) };
}
