// STEP 9: Depth of field - focused on the castle gate, soft round bokeh in front, slightly soft forest behind.
// Uses the depth of the normal render (the scene is NOT drawn twice) and blurs at half resolution.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const DOF = {
  focus: [0, 1.6, 4.0],     // the castle gate (world position); the focus follows it while the camera moves
  near: 0.015,              // biggest blur radius in front of the focus (part of the picture height)
  far: 0.0032,              // biggest blur radius behind it: small, so moon, clouds and stars stay nice
  nearSharp: 0.14,          // sharp zone in front of the gate (0.14 = until 12% closer than the gate)
  farSharp: 0.36,           // sharp zone behind it: covers the whole castle
  nearGain: 1.9, farGain: 3.0,   // how quickly the blur grows outside the sharp zone
};
const TAPS = 32;

const vertexShader = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const COC = /* glsl */`
  uniform sampler2D tDepth; uniform vec2 clip; uniform float focus; uniform vec4 lens; uniform float farMax;
  // signed blur size: -1 = closest and softest, 0 = sharp, +farMax = far away
  float coc(vec2 uv){
    float z = clip.x * clip.y / (clip.y - (clip.y - clip.x) * texture2D(tDepth, uv).x);
    return z < focus ? -clamp((focus / z - 1.0 - lens.x) * lens.z, 0.0, 1.0)
                     : clamp((1.0 - focus / z - lens.y) * lens.w, 0.0, 1.0) * farMax; }`;
const options = { depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader };

class DepthOfFieldPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.point = new THREE.Vector3(...DOF.focus);
    this.p = new THREE.Vector3();
    const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.half = target(); this.blur = target();
    this.lens = {
      tDepth: { value: null }, clip: { value: new THREE.Vector2() }, focus: { value: 20 }, farMax: { value: DOF.far / DOF.near },
      lens: { value: new THREE.Vector4(DOF.nearSharp, DOF.farSharp, DOF.nearGain, DOF.farGain) },
    };
    // 1. half size picture, blur size in alpha
    this.down = new THREE.ShaderMaterial({ ...options, uniforms: { ...this.lens, tColor: { value: null }, texel: { value: new THREE.Vector2() } },
      fragmentShader: /* glsl */`uniform sampler2D tColor; uniform vec2 texel; varying vec2 vUv; ${COC}
        void main(){
          vec2 o = texel * 0.5;
          float a = coc(vUv + vec2(-o.x, -o.y)), b = coc(vUv + vec2(o.x, -o.y)), c = coc(vUv + vec2(-o.x, o.y)), d = coc(vUv + o);
          gl_FragColor = vec4(min(texture2D(tColor, vUv).rgb, vec3(14.0)), min(min(a, b), min(c, d))); }` });
    // 2. round bokeh: every sample spreads over its own blur circle
    const taps = Array.from({ length: TAPS }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.399963;
      return `t(vec2(${(Math.cos(a) * r).toFixed(4)}, ${(Math.sin(a) * r).toFixed(4)}), ${r.toFixed(4)});`;
    }).join('\n');
    this.gather = new THREE.ShaderMaterial({ ...options, uniforms: { tHalf: { value: null }, radius: { value: new THREE.Vector2() }, soft: { value: 0.1 } },
      fragmentShader: /* glsl */`uniform sampler2D tHalf; uniform vec2 radius; uniform float soft; varying vec2 vUv;
        vec4 mid; vec3 sum; float total, front;
        void t(vec2 o, float r){
          vec4 s = texture2D(tHalf, vUv + o * radius);
          float size = abs(s.a);
          if (s.a > mid.a) size = min(size, abs(mid.a));                 // things behind do not bleed over sharper things in front
          float w = smoothstep(r - soft, r + soft, size);
          sum += s.rgb * w; total += w;
          front += w * step(s.a, -0.02);
        }
        void main(){
          mid = texture2D(tHalf, vUv); sum = mid.rgb * 0.5; total = 0.5; front = 0.0;
          ${taps}
          // alpha: how much of the soft picture is used here (also around the edges of soft foreground objects)
          float own = smoothstep(0.03, 0.16, abs(mid.a));
          gl_FragColor = vec4(sum / total, max(own, clamp(front / ${(TAPS * 0.5).toFixed(1)}, 0.0, 1.0))); }` });
    // 3. put sharp and soft together
    this.mixer = new THREE.ShaderMaterial({ ...options, uniforms: { tColor: { value: null }, tBlur: { value: null }, texel: { value: new THREE.Vector2() } },
      fragmentShader: /* glsl */`uniform sampler2D tColor, tBlur; uniform vec2 texel; varying vec2 vUv;
        void main(){
          // 4 smooth samples close the gaps between the blur samples: bokeh discs become even
          vec4 b = 0.25 * (texture2D(tBlur, vUv + texel * vec2(-0.9, -0.4)) + texture2D(tBlur, vUv + texel * vec2(0.4, -0.9))
                         + texture2D(tBlur, vUv + texel * vec2(0.9, 0.4)) + texture2D(tBlur, vUv + texel * vec2(-0.4, 0.9)));
          vec4 s = texture2D(tColor, vUv);
          gl_FragColor = vec4(mix(s.rgb, b.rgb, b.a), s.a); }` });
    this.quad = new FullScreenQuad(this.down);
  }
  setSize(w, h) {
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    this.half.setSize(hw, hh); this.blur.setSize(hw, hh);
    this.down.uniforms.texel.value.set(1 / w, 1 / h);
    this.mixer.uniforms.texel.value.set(1 / hw, 1 / hh);
    this.gather.uniforms.radius.value.set((DOF.near * h) / w, DOF.near);
    this.gather.uniforms.soft.value = Math.max(0.08, 0.7 / (DOF.near * hh));     // about one pixel
  }
  draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }
  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera;
    this.lens.tDepth.value = readBuffer.depthTexture;
    this.lens.clip.value.set(cam.near, cam.far);
    this.lens.focus.value = -this.p.copy(this.point).applyMatrix4(cam.matrixWorldInverse).z;   // focus pull: follows the gate
    this.down.uniforms.tColor.value = this.mixer.uniforms.tColor.value = readBuffer.texture;
    this.gather.uniforms.tHalf.value = this.half.texture;
    this.mixer.uniforms.tBlur.value = this.blur.texture;
    this.draw(renderer, this.down, this.half);
    this.draw(renderer, this.gather, this.blur);
    this.draw(renderer, this.mixer, this.renderToScreen ? null : writeBuffer);
  }
  dispose() { [this.half, this.blur, this.down, this.gather, this.mixer, this.quad].forEach((o) => o.dispose()); }
}

export function createDepthOfField(camera) {
  const pass = new DepthOfFieldPass(camera);
  return {
    set: (on) => { pass.enabled = on; },
    // call right after the RenderPass was added: the render targets also store depth from now on
    attach(composer) {
      for (const rt of [composer.renderTarget1, composer.renderTarget2]) rt.depthTexture ??= new THREE.DepthTexture(rt.width, rt.height);
      composer.addPass(pass);
    },
  };
}
