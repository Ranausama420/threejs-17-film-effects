// STEP 12: Lens flare - only for the moon: a short horizontal streak and a few soft round ghosts.
// The ghosts sit on the line from the moon through the middle of the picture. One light pass, no textures.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const FLARE = {
  streak: 0.80,              // brightness of the streak
  streakLength: 0.055,       // fades out over this distance (part of the picture height)
  streakWidth: 0.0075,       // half height next to the moon; gets thinner towards the ends
  ghosts: 1.0,               // brightness of all ghosts
  // place on the line (1 = moon, 0 = middle of the picture, -1 = opposite side), radius, colour (faint!)
  list: [
    { at: 0.45, r: 0.022, c: [0.030, 0.045, 0.070] },
    { at: -0.30, r: 0.040, c: [0.016, 0.034, 0.040] },
    { at: -0.62, r: 0.018, c: [0.050, 0.036, 0.062] },
    { at: -1.05, r: 0.085, c: [0.016, 0.020, 0.040] },
  ],
};
const f = (n) => Number(n).toFixed(4);

class MoonFlarePass extends Pass {
  constructor(camera, moon) {
    super();
    this.camera = camera; this.moon = moon; this.p = new THREE.Vector3();
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { t: { value: null }, moon: { value: new THREE.Vector4(0, 0, 0.05, 1.78) } },     // x, y (0..1), radius / height, aspect
      vertexShader: /* glsl */`
        uniform sampler2D t; uniform vec4 moon; varying vec2 vUv; varying float vSeen;
        float lit(vec2 o){ vec3 c = textureLod(t, moon.xy + o * moon.z * 0.65 / vec2(moon.w, 1.0), 0.0).rgb; return smoothstep(2.0, 4.5, c.b); }
        void main(){
          vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0);
          // how much of the moon is visible? (towers and trees in front of it make the flare weaker)
          vSeen = (lit(vec2(0.0)) + lit(vec2(1.0, 0.0)) + lit(vec2(-1.0, 0.0)) + lit(vec2(0.0, 1.0)) + lit(vec2(0.0, -1.0))
            + lit(vec2(0.7)) + lit(vec2(-0.7)) + lit(vec2(0.7, -0.7)) + lit(vec2(-0.7, 0.7))) / 9.0;
          vec2 e = min(moon.xy, 1.0 - moon.xy);
          vSeen *= smoothstep(-0.02, 0.04, min(e.x, e.y));        // soft fade when the moon leaves the picture
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform vec4 moon; varying vec2 vUv; varying float vSeen;
        vec3 ghost(vec2 p, vec2 at, float r, vec3 c){
          float d = length(p - at) / r;
          return c * (1.0 - smoothstep(0.35, 1.0, d)); }        // round with a wide soft border
        void main(){
          vec4 col = texture2D(t, vUv);
          vec2 k = vec2(moon.w, 1.0), p = (vUv - 0.5) * k, m = (moon.xy - 0.5) * k, d = p - m;
          float w = ${f(FLARE.streakWidth)} * (0.35 + 0.65 * exp(-abs(d.x) * 6.0));
          vec3 add = vec3(0.62, 0.78, 1.0) * ${f(FLARE.streak)} * exp(-abs(d.x) / ${f(FLARE.streakLength)}) * exp(-d.y * d.y / (w * w))
            * smoothstep(moon.z * 0.8, moon.z * 1.3, abs(d.x));
          ${FLARE.list.map((g) => `add += ${f(FLARE.ghosts)} * ghost(p, m * ${f(g.at)}, ${f(g.r)}, vec3(${g.c.map(f).join(', ')}));`).join('\n          ')}
          gl_FragColor = vec4(col.rgb + add * vSeen, col.a); }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera, p = this.p.copy(this.moon).applyMatrix4(cam.matrixWorldInverse), depth = -p.z;
    p.applyMatrix4(cam.projectionMatrix);                          // the moon's place on the screen, new in every frame
    if (depth > 0) this.material.uniforms.moon.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, (2.2 * cam.projectionMatrix.elements[5]) / depth / 2, cam.aspect);
    else this.material.uniforms.moon.value.set(-9, -9, 0.01, cam.aspect);
    this.material.uniforms.t.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

export function createMoonFlare(camera, root) {
  root.updateMatrixWorld(true);
  const pass = new MoonFlarePass(camera, root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3()));
  return { set: (on) => { pass.enabled = on; }, attach: (composer) => composer.addPass(pass) };
}
