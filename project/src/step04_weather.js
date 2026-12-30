// STEP 4: Weathering - chipped edges, dirt near the ground, rain streaks, patchy roof, tarnished gold.
// Runs after step 1's shader code and reuses its noise texture (no new textures, no CPU work per frame).
import * as THREE from 'three';

export const WEATHER = {
  edge: 0.95,            // lighter chipped edges
  edgeWidth: 0.10,       // world units
  dirt: 0.88,            // green-brown dirt near the ground...
  dirtTop: 3.6,          // ...fading out at this world height (the ground is at -3)
  streak: 0.50,          // rain streaks: keep low, strong ones look like tree bark
  streakLength: 3.2,     // how far they run down from the top of a wall
  roof: 0.90,            // patchy roof colour
  rust: 0.5,             // dark, rusty spots on gold metal
};
const f = (n) => Number(n).toFixed(4);

const COMMON = /* glsl */`
  uniform sampler2D s4Noise; uniform float s4On;
  varying vec3 vS4Pos; varying vec3 vS4Loc; varying vec3 vS4Scale;
  vec4 s4Tri(vec3 p, vec3 n){ vec3 w = n * n; w /= w.x + w.y + w.z;
    return texture2D(s4Noise, p.zy) * w.x + texture2D(s4Noise, p.xz) * w.y + texture2D(s4Noise, p.xy) * w.z; }
`;

const START = /* glsl */`
  if (s4On > 0.5) {
    vec3 G = inverseTransformDirection(normalize(vNormal) * faceDirection, viewMatrix);   // flat surface normal
    vec3 col = diffuseColor.rgb;`;

const STONE = START + /* glsl */`
    vec3 W = inverseTransformDirection(normal, viewMatrix);           // normal with the step 1 bumps
    float px = max(length(dFdx(vS4Pos)), length(dFdy(vS4Pos)));
    vec4 n = s4Tri(vS4Pos * 0.31, G), big = s4Tri(vS4Pos * 0.07 + 0.2, G);
    float wall = 1.0 - smoothstep(0.3, 0.8, abs(G.y));

    // 1. chipped edges: distance to the nearest real edge of this piece of stone
    vec3 d = vS4Scale * (1.0 - abs(vS4Loc));
    #ifdef S1_ROUND
      float edge = max(d.y, 0.0) + (1.0 - wall);                      // round tower: only the rims
      vec2 r = vS4Pos.xz - vS1Axis.xy; float u = atan(r.x, r.y) * vS1Axis.z;
    #else
      float edge = max(min(d.x, d.y), min(max(d.x, d.y), d.z));       // second smallest = distance to the edge
      float u = dot(vS4Pos.xz, vec2(G.z, -G.x));
    #endif
    float ew = max(${f(WEATHER.edgeWidth)}, px) * (0.35 + 1.5 * n.a);
    float chip = (1.0 - smoothstep(ew * 0.5, ew, edge)) * smoothstep(0.30, 0.55, n.g);
    // upper edges of the single blocks (where the bump turns the surface upwards) are worn too
    chip = max(chip, wall * smoothstep(0.18, 0.5, W.y - G.y) * 0.45 * smoothstep(0.4, 0.7, n.g));
    col = mix(col, col * 1.8 + vec3(0.075, 0.070, 0.066), chip * ${f(WEATHER.edge)});

    // 2. dirt: strongest at the ground, with an uneven upper border
    float low = 1.0 - smoothstep(-3.0, ${f(WEATHER.dirtTop)}, vS4Pos.y + (big.r - 0.5) * 3.0);
    float dirt = clamp(low * (0.55 + 0.9 * n.r), 0.0, 1.0) * ${f(WEATHER.dirt)};
    col = mix(col, col * vec3(0.34, 0.60, 0.24) + vec3(0.006, 0.020, 0.003), dirt);

    // 3. rain streaks: noise stretched downwards, starting at the top of each wall
    float below = vS4Scale.y * (1.0 - vS4Loc.y);
    float s = texture2D(s4Noise, vec2(u * 0.33, vS4Pos.y * 0.018)).g * 0.65 + texture2D(s4Noise, vec2(u * 0.11 + 0.5, vS4Pos.y * 0.03)).r * 0.35;
    s = smoothstep(0.50, 0.74, s) * wall * smoothstep(0.0, 0.25, below) * (1.0 - smoothstep(0.4, ${f(WEATHER.streakLength)}, below + (n.r - 0.5)));
    col *= 1.0 - s * ${f(WEATHER.streak)} * vec3(0.92, 0.95, 1.0);

    diffuseColor.rgb = col;
    roughnessFactor = clamp(roughnessFactor + 0.08 * dirt, 0.0, 1.0);
  }`;

const ROOF = START + /* glsl */`
    vec4 big = s4Tri(vS4Pos * 0.16, G), n = s4Tri(vS4Pos * 0.55 + 0.3, G);
    float patchy = big.r * 0.65 + n.g * 0.35;
    vec3 aged = mix(col * vec3(0.45, 0.45, 0.50), col * vec3(1.75, 1.60, 1.35), smoothstep(0.30, 0.72, patchy));
    aged = mix(aged, vec3(0.055, 0.075, 0.035), smoothstep(0.58, 0.80, big.g) * 0.6);      // a little moss
    diffuseColor.rgb = mix(col, aged, ${f(WEATHER.roof)});
    roughnessFactor = mix(roughnessFactor, 0.45 + 0.5 * n.g, ${f(WEATHER.roof)});
  }`;

const GOLD = START + /* glsl */`
    vec4 n = s4Tri(vS4Pos * 0.9, G);
    float rust = smoothstep(0.45, 0.70, n.r * 0.6 + n.g * 0.4) * ${f(WEATHER.rust)};
    diffuseColor.rgb = mix(col * (0.72 + 0.28 * n.a), vec3(0.17, 0.062, 0.022), rust);
    roughnessFactor = mix(roughnessFactor, 0.9, rust);
  }`;

const KINDS = { Stone: STONE, StoneDark: STONE, Roof: ROOF, GoldMetal: GOLD };

export function addWeathering(root, noise) {
  const uniforms = { s4Noise: { value: noise }, s4On: { value: 1 } };
  const mats = new Set();
  root.traverse((o) => { if (o.isMesh && KINDS[o.material.name]) mats.add(o.material); });
  mats.forEach((m) => {
    const before = m.onBeforeCompile, oldKey = m.customProgramCacheKey();
    m.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);               // step 1 first
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vS4Pos; varying vec3 vS4Loc; varying vec3 vS4Scale;
          #ifdef MERGED
            attribute vec3 pieceLocal;
            #ifndef PIECE_SIZE
              #define PIECE_SIZE
              attribute vec3 pieceSize;
            #endif
          #endif`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vS4Pos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #ifdef MERGED
            vS4Loc = pieceLocal; vS4Scale = pieceSize;
          #else
            vS4Loc = position;
            vS4Scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + COMMON)
        .replace('#include <clearcoat_normal_fragment_begin>', KINDS[m.name] + '\n#include <clearcoat_normal_fragment_begin>');
    };
    m.customProgramCacheKey = () => `${oldKey}|step4-${m.name}`;
    m.needsUpdate = true;
  });
  return (on) => { uniforms.s4On.value = on ? 1 : 0; };
}
