// STEP 15: Film grade - cool blue-violet shadows, warm golden highlights, slightly softer contrast, calmer shadow colours.
// Works on the finished picture (0..1). Pure black stays black, so the shadows never turn milky.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const GRADE = {
  lift: [0.93, 0.95, 1.17],        // shadows: multiplied, not added (this is what keeps black black)
  gamma: [1.00, 1.00, 1.00],       // middle tones (above 1 = brighter)
  gain: [1.06, 0.95, 0.83],        // highlights: golden (less green, or they turn lemon yellow), only where the light is already warm
  softness: 0.45,                  // softer contrast (0 = off)
  pivot: 0.42,                     // tones below get a bit brighter, tones above a bit darker
  shadowSaturation: 0.52,
  saturation: 1.04,
};
const v3 = (a) => `vec3(${a.map((n) => Number(n).toFixed(4)).join(', ')})`, f = (n) => Number(n).toFixed(4);

export function createFilmGrade() {
  const pass = new ShaderPass({
    name: 'FilmGrade',
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; varying vec2 vUv;
      const vec3 L = vec3(0.2126, 0.7152, 0.0722);
      void main(){
        vec4 src = texture2D(tDiffuse, vUv); vec3 c = clamp(src.rgb, 0.0, 1.0);
        float l = dot(c, L);
        // softer contrast on the brightness only: 0 stays 0 and 1 stays 1, colours keep their hue
        float soft = l + ${f(GRADE.softness)} * l * (1.0 - l) * (${f(GRADE.pivot)} - l);
        c *= soft / max(l, 1e-4); l = soft;
        // calmer colours in the shadows
        float dark = 1.0 - smoothstep(0.04, 0.42, l), bright = smoothstep(0.38, 0.85, l);
        c = mix(vec3(l), c, mix(${f(GRADE.saturation)}, ${f(GRADE.shadowSaturation)}, dark));
        // lift / gamma / gain, each only in its own range
        c *= mix(vec3(1.0), ${v3(GRADE.lift)}, dark);
        c = pow(max(c, 0.0), 1.0 / ${v3(GRADE.gamma)});
        float warm = smoothstep(0.02, 0.16, src.r - src.b);                 // the moon and the clouds stay cool
        c *= mix(vec3(1.0), ${v3(GRADE.gain)}, bright * warm);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), src.a);
      }`,
  });
  return { set: (on) => { pass.enabled = on; }, attach: (composer) => composer.addPass(pass) };
}
