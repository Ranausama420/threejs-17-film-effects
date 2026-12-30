// STEP 16: Film grain - very fine, mostly brightness grain. ALWAYS the last pass of the composer.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const GRAIN = {
  strength: 0.0105,        // measured on screen: about 0.9% typical brightness change in the shadows
  highlights: 0.45,        // the brightest parts get only this much of it
  colour: 0.15,            // share of coloured grain, the rest is pure brightness
  size: 1.25,              // grain size in pixels for a picture 1080 pixels high; grows with the resolution
};
const f = (n) => Number(n).toFixed(5);

export function createFilmGrain() {
  const pass = new ShaderPass({
    name: 'FilmGrain',
    uniforms: { tDiffuse: { value: null }, seed: { value: 0 }, cell: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float seed, cell; varying vec2 vUv;
      vec3 hash(vec2 p){                                         // three random numbers per grain, new in every frame
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + seed);
        q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      vec3 grains(vec2 p){                                       // soft grains, average 0
        vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
        vec4 w = vec4((1.0 - u.x) * (1.0 - u.y), u.x * (1.0 - u.y), (1.0 - u.x) * u.y, u.x * u.y);
        vec3 n = (hash(i) - 0.5) * w.x + (hash(i + vec2(1.0, 0.0)) - 0.5) * w.y + (hash(i + vec2(0.0, 1.0)) - 0.5) * w.z + (hash(i + 1.0) - 0.5) * w.w;
        return n * 3.4641 / sqrt(dot(w, w)); }                   // the same strength everywhere (typical value 1)
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = clamp(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
        vec3 n = grains(gl_FragCoord.xy / cell);
        n = mix(vec3(n.x), n, ${f(GRAIN.colour)});
        // a bit stronger in the shadows; weaker in pure black, so black is not lifted
        float amount = ${f(GRAIN.strength)} * mix(1.0, ${f(GRAIN.highlights)}, smoothstep(0.15, 0.80, l)) * (0.25 + 0.75 * smoothstep(0.0, 0.06, l));
        gl_FragColor = vec4(c.rgb + n * amount, c.a);
      }`,
  });
  let frame = 0;
  const render = pass.render.bind(pass);
  pass.render = (renderer, writeBuffer, readBuffer, ...rest) => {
    frame = (frame + 1) % 1000;
    pass.uniforms.seed.value = (frame * 0.61803399) % 1;         // a different pattern in every frame
    pass.uniforms.cell.value = Math.max(1, (GRAIN.size * readBuffer.height) / 1080);
    render(renderer, writeBuffer, readBuffer, ...rest);
  };
  return { set: (on) => { pass.enabled = on; }, attach: (composer) => composer.addPass(pass) };
}
