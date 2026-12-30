// STEP 10: 3-layer bloom - tight glow (string lights, windows), medium glow (lanterns), very wide soft glow (moon).
// Small lights only show in the tight layer, big ones like the moon also fill the wide one, as in a real lens.
// All blurring happens at 1/4 down to 1/64 size, so it is cheaper than the single bloom it replaces.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const BLOOM = {
  threshold: 1.0,        // only light sources glow, not lit walls
  limit: 9,              // very bright lamps are capped (colour is kept)
  tight: 0.20,
  medium: 0.25,
  wide: 0.38,
  colour: 1.25,          // 1 = as is, higher = more colourful glow
};

const vertexShader = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const shader = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const TENT = /* glsl */`
  vec3 tent(sampler2D t, vec2 uv, vec2 px){          // soft 3x3 filter: smooth when a small picture is made bigger
    vec4 o = px.xyxy * vec4(-1.0, -1.0, 1.0, 1.0);
    vec3 s = texture2D(t, uv).rgb * 4.0;
    s += (texture2D(t, uv + vec2(o.x, 0.0)).rgb + texture2D(t, uv + vec2(o.z, 0.0)).rgb + texture2D(t, uv + vec2(0.0, o.y)).rgb + texture2D(t, uv + vec2(0.0, o.w)).rgb) * 2.0;
    s += texture2D(t, uv + o.xy).rgb + texture2D(t, uv + o.zy).rgb + texture2D(t, uv + o.xw).rgb + texture2D(t, uv + o.zw).rgb;
    return s / 16.0; }`;

class LayeredBloomPass extends Pass {
  constructor() {
    super();
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.down = Array.from({ length: 6 }, rt);        // 1/2, 1/4, 1/8, 1/16, 1/32, 1/64
    this.up32 = rt(); this.up16 = rt(); this.up8 = rt();
    const tex = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
    // keep only the light sources; brightest channel decides, so red and purple lamps count as much as white ones
    this.bright = shader({ t: tex(), px: v2() }, /* glsl */`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      vec3 pick(vec2 o){ vec3 c = max(texture2D(t, vUv + o * px).rgb, 0.0); float m = max(max(c.r, c.g), c.b);
        c *= max(m - ${BLOOM.threshold.toFixed(3)}, 0.0) / max(m, 1e-3);
        return c * min(1.0, ${BLOOM.limit.toFixed(3)} / max(m, 1e-3)); }
      void main(){ gl_FragColor = vec4(0.25 * (pick(vec2(-0.5)) + pick(vec2(0.5, -0.5)) + pick(vec2(-0.5, 0.5)) + pick(vec2(0.5))), 1.0); }`);
    this.shrink = shader({ t: tex(), px: v2() }, /* glsl */`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){ vec3 s = texture2D(t, vUv).rgb * 0.5;
        s += 0.125 * (texture2D(t, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vUv + px).rgb);
        gl_FragColor = vec4(s, 1.0); }`);
    this.grow = shader({ small: tex(), px: v2(), same: tex(), a: { value: 1 }, b: { value: 0 } }, /* glsl */`uniform sampler2D small, same; uniform vec2 px; uniform float a, b; varying vec2 vUv; ${TENT}
      void main(){ gl_FragColor = vec4(tent(small, vUv, px) * a + texture2D(same, vUv).rgb * b, 1.0); }`);
    this.mixer = shader({ t: tex(), tight: tex(), soft: tex(), pxT: v2(), pxS: v2() }, /* glsl */`uniform sampler2D t, tight, soft; uniform vec2 pxT, pxS; varying vec2 vUv; ${TENT}
      void main(){ vec4 c = texture2D(t, vUv);
        vec3 g = tent(tight, vUv, pxT) * ${BLOOM.tight.toFixed(4)} + tent(soft, vUv, pxS);
        g = max(mix(vec3(dot(g, vec3(0.2126, 0.7152, 0.0722))), g, ${BLOOM.colour.toFixed(3)}), 0.0);
        gl_FragColor = vec4(c.rgb + g, c.a); }`);
    this.quad = new FullScreenQuad(this.bright);
  }
  setSize(w, h) {
    const size = (rt, k) => rt.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    this.down.forEach((rt, i) => size(rt, 2 ** (i + 1)));
    size(this.up32, 32); size(this.up16, 16); size(this.up8, 8);
    this.full = new THREE.Vector2(1 / w, 1 / h);
  }
  draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }
  render(renderer, writeBuffer, readBuffer) {
    const d = this.down, px = (rt, v) => v.set(1 / rt.width, 1 / rt.height);
    this.bright.uniforms.t.value = readBuffer.texture; this.bright.uniforms.px.value.copy(this.full).multiplyScalar(1);
    this.draw(renderer, this.bright, d[0]);
    for (let i = 1; i < 6; i++) {
      this.shrink.uniforms.t.value = d[i - 1].texture; px(d[i - 1], this.shrink.uniforms.px.value);
      this.draw(renderer, this.shrink, d[i]);
    }
    const grow = (small, same, a, b, to) => {
      const u = this.grow.uniforms;
      u.small.value = small.texture; u.same.value = same.texture; u.a.value = a; u.b.value = b; px(small, u.px.value);
      this.draw(renderer, this.grow, to);
    };
    grow(d[5], d[4], 0.75, 0.25, this.up32);                          // wide layer
    grow(this.up32, d[3], BLOOM.wide, BLOOM.medium * 0.6, this.up16); // + medium layer
    grow(this.up16, d[2], 1, BLOOM.medium * 0.4, this.up8);
    const m = this.mixer.uniforms;
    m.t.value = readBuffer.texture; m.tight.value = d[1].texture; m.soft.value = this.up8.texture;
    px(d[1], m.pxT.value); px(this.up8, m.pxS.value);
    this.draw(renderer, this.mixer, this.renderToScreen ? null : writeBuffer);
  }
  dispose() { [...this.down, this.up32, this.up16, this.up8, this.bright, this.shrink, this.grow, this.mixer, this.quad].forEach((o) => o.dispose()); }
}

export function createLayeredBloom() {
  const pass = new LayeredBloomPass();
  let single = null, state = true;
  const set = (on) => { state = on; pass.enabled = on; if (single) single.enabled = !on; };   // either the old bloom or the new one
  return { set, attach(composer, oldBloom) { single = oldBloom; composer.addPass(pass); set(state); } };
}
