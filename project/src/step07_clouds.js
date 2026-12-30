// STEP 7: Clouds - broken night clouds, moon halo and twinkling stars, all in the sky shader.
// Reuses the step 1 noise texture (about 6 texture reads per sky pixel, no loops).
import * as THREE from 'three';

export const CLOUDS = {
  scale: 0.23,           // cloud size (smaller number = bigger clouds)
  cover: 0.50,           // higher = fewer clouds
  soft: 0.23,            // softness of the cloud borders
  drift: [0.010, 0.004], // movement per second on the cloud plane
  silver: 1.5,           // brightness of the clouds near the moon
  halo: 1.0,
  stars: 1.0,
};
const f = (n) => Number(n).toFixed(4);

export function addClouds(sky, root, mixer, noise) {
  root.updateMatrixWorld(true);
  const plain = sky.material;
  const uniforms = {
    noise: { value: noise }, time: { value: 0 },
    moon: { value: root.getObjectByName('Moon').getWorldPosition(new THREE.Vector3()) },
    low: plain.uniforms.low, high: plain.uniforms.high, strength: plain.uniforms.strength,     // the same gradient as before
  };
  const cloudy = new THREE.ShaderMaterial({
    name: 'NightClouds', side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir, vWorld;
      void main(){ vDir = normalize(position); vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D noise; uniform float time; uniform vec3 moon, low, high; uniform float strength;
      varying vec3 vDir, vWorld;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float body(vec2 p){ return texture2D(noise, p).r * 0.62 + texture2D(noise, p.yx * 2.3 + 0.37).g * 0.38; }

      void main(){
        // the old sky gradient
        vec3 col = mix(low, high, clamp((vDir.y - 0.45) / 0.35, 0.0, 1.0)) * strength;

        vec3 d = normalize(vWorld - cameraPosition), m = normalize(moon - cameraPosition);
        float toMoon = max(dot(d, m), 0.0), ang = acos(min(toMoon, 1.0));

        // clouds on a flat plane high above: they get thinner and flatter towards the horizon
        float h = max(d.y, 0.0) + 0.10;
        vec2 drift = vec2(${f(CLOUDS.drift[0])}, ${f(CLOUDS.drift[1])}) * time;
        vec2 p = d.xz / h * ${f(CLOUDS.scale)} + drift + vec2(0.13, 0.41);
        float detail = texture2D(noise, p * 6.1 + drift * 2.0).g - 0.5;
        float dens = body(p) + detail * 0.22;
        float cloud = smoothstep(${f(CLOUDS.cover)}, ${f(CLOUDS.cover + CLOUDS.soft)}, dens);
        cloud *= smoothstep(0.0, 0.10, d.y);                                      // fade into the haze at the horizon
        // thinner towards the moon = moonlit side
        vec2 pm = m.xz / (m.y + 0.10) * ${f(CLOUDS.scale)} + vec2(0.13, 0.41) + drift;
        vec2 dirM = normalize(pm - p + 1e-4);
        float lit = clamp((dens - body(p + dirM * 0.035) - detail * 0.10) * 3.5 + 0.45, 0.0, 1.0);

        // stars: at most one per cell, only where the sky is clear
        vec2 s = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * 34.0;
        vec2 cell = floor(s); float r = hash(cell);
        vec2 at = 0.2 + 0.6 * vec2(hash(cell + 17.3), hash(cell + 41.7));
        float px = max(fwidth(s.y), 1e-4);
        float star = smoothstep(px * 1.5, px * 0.3, length(fract(s) - at)) * step(0.72, r);
        float twinkle = 0.65 + 0.35 * sin(6.28318 * (time * floor(1.0 + 4.0 * hash(cell + 5.1)) / 5.0 + r * 9.0));
        star *= twinkle * (0.12 + 1.1 * pow(hash(cell + 73.9), 3.0)) * smoothstep(0.08, 0.30, d.y) * smoothstep(0.10, 0.35, ang);
        col += vec3(0.80, 0.86, 1.0) * star * (1.0 - cloud) * ${f(CLOUDS.stars)};

        // moon halo: a tight glow and a wide soft one
        float halo = 0.26 * exp(-ang * 11.0) + 0.055 * exp(-ang * 3.5);
        col += vec3(0.62, 0.68, 1.0) * halo * ${f(CLOUDS.halo)};

        // cloud colour: dark purple-grey, silver close to the moon
        float near = exp(-ang * 5.5);
        vec3 dark = mix(vec3(0.020, 0.016, 0.036), vec3(0.085, 0.070, 0.135), lit);
        float edge = smoothstep(0.02, 0.25, cloud) * (1.0 - smoothstep(0.30, 0.95, cloud));   // bright silver lining
        vec3 silver = vec3(0.70, 0.74, 0.95) * (0.07 + 0.70 * lit + 0.28 * edge) * ${f(CLOUDS.silver)};
        vec3 cloudCol = mix(dark, silver, near * (0.72 + 0.28 * edge));
        col = mix(col, cloudCol, cloud * 0.92);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  // the old low-poly clouds: hidden through their material, so the merged mesh disappears as well
  const oldClouds = new Set();
  root.traverse((o) => { if (o.isMesh && o.material.name === 'Cloud') oldClouds.add(o.material); });
  sky.onBeforeRender = () => { uniforms.time.value = mixer.time; };

  return (on) => {
    sky.material = on ? cloudy : plain;
    sky.renderOrder = on ? 1 : 0;           // after the solid objects: only visible sky pixels are calculated
    oldClouds.forEach((m) => { m.visible = !on; });
  };
}
