// STEP 11: Halation - thin red-orange fringe around the brightest warm lights, like on film; purple lamps stay purple.
// Runs after the bloom, before the colour management. Blur at 1/4 size: 3 small passes + 1 mix.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const HALATION = {
  threshold: 2.2,                 // only the very brightest pixels
  limit: 5,                       // cap for extreme lamps
  strength: 0.50,
  size: 1.5,                      // width of the fringe (blur step in 1/4 size pixels)
  tint: [1.0, 0.20, 0.035],       // red-orange
  purple: 1.9,                    // brightness of the purple rim of the lamps (lower = more purple, darker)
  purpleCore: 0.22,               // extra light in the hot centre, so the lamp still looks switched on
  moonRadius: 2.2,
};
const f = (n) => Number(n).toFixed(4);

const vertexShader = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const shader = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

class HalationPass extends Pass {
  constructor(camera, moon) {
    super();
    this.camera = camera; this.moon = moon; this.p = new THREE.Vector3();
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = rt(); this.b = rt();
    this.moonOnScreen = { value: new THREE.Vector4() };             // xy = position, z = radius (part of the height), w = aspect
    this.bright = shader({ t: { value: null }, px: { value: new THREE.Vector2() }, moon: this.moonOnScreen }, /* glsl */`
      uniform sampler2D t; uniform vec2 px; uniform vec4 moon; varying vec2 vUv;
      float pick(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb;
        return clamp(c.r - 0.55 * c.b - ${f(HALATION.threshold)}, 0.0, ${f(HALATION.limit)}); }     // warm light only: film's red layer
      void main(){
        float v = 0.25 * (pick(vec2(-1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0)));
        float d = length((vUv - moon.xy) * vec2(moon.w, 1.0));
        gl_FragColor = vec4(v * smoothstep(moon.z * 1.3, moon.z * 1.8, d)); }`);                     // the moon stays cool
    this.blur = shader({ t: { value: null }, dir: { value: new THREE.Vector2() } }, /* glsl */`
      uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ gl_FragColor = vec4(texture2D(t, vUv).r * 0.28
        + (texture2D(t, vUv + dir).r + texture2D(t, vUv - dir).r) * 0.24
        + (texture2D(t, vUv + dir * 2.0).r + texture2D(t, vUv - dir * 2.0).r) * 0.12); }`);
    this.mixer = shader({ t: { value: null }, h: { value: null } }, /* glsl */`
      uniform sampler2D t, h; varying vec2 vUv;
      void main(){
        vec4 s = texture2D(t, vUv); vec3 c = max(s.rgb, 0.0);
        // purple lamps: squeeze the brightness but keep the hue, so they do not clip to white
        float m = max(max(c.r, c.g), max(c.b, 1e-4));
        float purple = smoothstep(0.10, 0.28, (min(c.r, c.b) - c.g) / m) * smoothstep(0.8, 1.6, m);
        float soft = 1.0 + ${f(HALATION.purple - 1)} * (1.0 - exp(-max(m - 1.0, 0.0) / ${f(HALATION.purple - 1)}));
        float core = smoothstep(4.0, 14.0, m);
        soft += core * m * ${f(HALATION.purpleCore)};
        vec3 hue = c / m; hue.g *= mix(0.45, 0.95, core);
        c = mix(c, hue * min(m, soft), purple);
        // the fringe: added around the lamps, hardly on top of their bright centres
        float glow = texture2D(h, vUv).r;
        c += vec3(${HALATION.tint.map(f).join(', ')}) * glow * ${f(HALATION.strength)} * (1.0 - 0.7 * smoothstep(1.5, 4.0, m));
        gl_FragColor = vec4(c, s.a); }`);
    this.quad = new FullScreenQuad(this.bright);
  }
  setSize(w, h) {
    const qw = Math.max(2, Math.round(w / 4)), qh = Math.max(2, Math.round(h / 4));
    this.a.setSize(qw, qh); this.b.setSize(qw, qh);
    this.bright.uniforms.px.value.set(1 / w, 1 / h);
    this.step = new THREE.Vector2(HALATION.size / qw, HALATION.size / qh);
  }
  draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }
  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera, p = this.p.copy(this.moon).applyMatrix4(cam.matrixWorldInverse), depth = -p.z;
    p.applyMatrix4(cam.projectionMatrix);
    if (depth > 0) this.moonOnScreen.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, (HALATION.moonRadius * cam.projectionMatrix.elements[5]) / depth / 2, cam.aspect);
    else this.moonOnScreen.value.set(-9, -9, 0.01, cam.aspect);
    this.bright.uniforms.t.value = this.mixer.uniforms.t.value = readBuffer.texture;
    this.draw(renderer, this.bright, this.a);
    this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.dir.value.set(this.step.x, 0);
    this.draw(renderer, this.blur, this.b);
    this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.dir.value.set(0, this.step.y);
    this.draw(renderer, this.blur, this.a);
    this.mixer.uniforms.h.value = this.a.texture;
    this.draw(renderer, this.mixer, this.renderToScreen ? null : writeBuffer);
  }
  dispose() { [this.a, this.b, this.bright, this.blur, this.mixer, this.quad].forEach((o) => o.dispose()); }
}

export function createHalation(camera, root) {
  root.updateMatrixWorld(true);
  const pass = new HalationPass(camera, root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3()));
  return { set: (on) => { pass.enabled = on; }, attach: (composer) => composer.addPass(pass) };
}
