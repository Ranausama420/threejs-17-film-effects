---
name: threejs-film-effects
description: Turn a three.js scene (for example a Blender scene exported as glTF) into a cinematic, real-looking shot in the browser by adding 17 film effects one step at a time, each in its own file, with an on/off key, a headless before/after screenshot, a self-critique and a performance check. Use when the user wants a three.js / WebGL scene to look more real, cinematic or film-like, or asks for "the 17 effects" in three.js.
---

# three.js film effects: 17 steps, one at a time

Built and tested on a night "castle in the jungle" scene exported from Blender as `castle.glb`
(1823 meshes), three.js 0.188 + Vite, on a laptop with Intel UHD integrated graphics and no
graphics card, driven by Claude Code in VS Code. The same 17 effects were first done in Blender
(see the `blender-film-effects` skill); this is the browser version.

## Project layout this skill expects

- `src/main.js` loads the scene, sets up the renderer, the camera move and the post-processing chain.
- One file per effect: `src/stepNN_<name>.js`, exporting one function that adds the effect and
  returns a setter, e.g. `export function addHaze(scene, ...) { ...; return (on) => {...} }`.
- A switch registry in `main.js`:
  ```js
  // URL: ?fx=all (default), ?fx=none, or ?fx=1,2,3  |  Keys: 1-9,0 = steps 1-10, Shift+1..7 = steps 11-17
  const fxHandlers = [];
  function onFX(step, apply) { fxHandlers.push([step, apply]); apply(FX[step]); }
  ```
  Every step is wrapped in `onFX(N, on => { ... })`, marked with `// STEP N: <name>`.
- `?frame=60` freezes the camera on one frame and sets `window.__done = true` when that frame is
  drawn, so a headless browser can take a picture.
- `compare.html?step=N`: two iframes, left with steps 1..N-1, right with 1..N (step 17: all off vs all on).
- `tools/shot.mjs` (puppeteer-core + the installed Chrome): `npm run shot -- N` saves
  `screenshots/stepNN_compare.png`. Keep `npm run dev` running.
- `threejs_log.md`: one table row per step.

## How every step runs (the loop)

For each step, in order, and never two steps at once:

1. **New file for the effect**, wired in with `onFX(N, ...)`. Don't touch other steps' files except to fix a bug.
2. **Keep everything switchable**: an effect that replaces something (old fireflies, old fog, the
   single bloom) hides the old version when on and shows it again when off.
3. **Light enough for an Intel iGPU**: no big textures (one shared 256 px noise texture is reused by
   steps 1, 4 and 7), no per-frame loops over thousands of objects, instancing for anything repeated,
   blur passes at half or quarter resolution.
4. **Picture**: `npm run shot -- N`, open the compare image and look at it.
5. **Measure, don't guess**: mean brightness, a crop's colour, the fps at 1600x900 and at 400x225.
6. **Self-critique**: 3 short points on what changed and what still looks fake, then **fix one thing**
   and take the picture again.
7. **Log row** in `threejs_log.md`: date | step | what was added | values | what you fixed.

## The 17 steps (what worked, with the values)

| # | Effect | How in three.js | Key values | The fix it needed |
|---|---|---|---|---|
| 1 | Stone detail (instead of displacement) | World-space (triplanar) blocks + mortar + per-block colour + bump via `onBeforeCompile`; cracked rock with moss on top; grass/earth ground | block 0.85x0.42, mortar 0.028, bump 1.0 | Black cartoon mortar → lighter and grainy (tone 0.22 → 0.42), uneven edges |
| 2 | Scattering | 4 `InstancedMesh` (short/tall grass, fern, glowing mushroom), random turn/size/tilt/colour, wind in the vertex shader, path/stairs/bridge kept clear | 4200/1300/420/45, wind 0.05 | Grass black in tree shadow → cool moonlight through the blade tips |
| 3 | Leaf cards + translucency | One `InstancedMesh` of alpha-cut sprig cards (5 leaves per card) over the tree crowns, light through the leaf when the moon is behind, flutter | 28000 cards, 1 draw call | Daytime green → cooler night colour |
| 4 | Weathering | Chipped edges, dirt near the ground, rain streaks, mossy roof, rust on gold (reuses step 1 noise) | edge 0.95, dirt 0.88, streak 0.50 | Invisible at night → all values raised |
| 5 | Real glass | Instanced panes + 3D frames/bars/sills; fresnel sky reflection, wavy old glass, dust at the bottom, amber room glow | through 0.52, reflect 1.0, dust 0.55 | Windows went pale → more light through + amber; gate got an iron grille |
| — | Speed | Merge static meshes into one per material (`mergeStatic.js`), shadow map drawn once | 1823 → 27 meshes, ~1800 → 54 draw calls, fps ~2x | — |
| 6 | Soft shadows | One cool moon key light, PCF soft shadows, camera fitted to the castle, leaves/grass cast shadows, ambient x0.45 | map 2048, softness 5, raised 41°, swung 30° | Real moon angle left the castle in forest shadow → light raised and swung |
| 7 | Clouds | Clouds, moon halo and twinkling stars in the sky shader, silver near the moon, slow drift | cover 0.50, drift 0.010/0.004 | Flat grey smear → darker centres + silver edge |
| 8 | Haze | Replace the fog formula (no extra pass): cool distance haze, lighter towards the moon, warm glow near lights, patchy ground mist | density 0.022, max 0.55, mist 0.055 | Even grey sheet → thinner, broken into patches |
| 9 | Depth of field | Own pass reusing the render's depth, focus follows the gate, half-res blur, round bokeh | near 1.5%, far 0.32% of height, 32 samples | Dotted-flower bokeh → 4 smoothing samples |
| 10 | 3-layer bloom | Tight / medium / very wide layers at 1/4 to 1/64 size, brightest channel decides so coloured lamps keep colour | 0.20 / 0.25 / 0.38 | Wide moon glow missing → medium/wide raised |
| 11 | Halation | Red-orange fringe on the brightest warm lights only; moon masked by its screen position; purple lamps squeezed after bloom | threshold 2.2, strength 0.50 | Purple lamps looked like stickers → lilac core, purple rim |
| 12 | Lens flare | Moon only: short soft streak + 4 ghosts on the line through the centre; fades when towers/trees cover the moon | streak 0.80, length 0.055 | Laser-line streak → shorter and softer, soft ghost borders |
| 13 | Radial blur + vignette | One pass at the very end; masks keep the castle and the moon sharp | blur 0.012, vignette 0.13 | Fireflies became warp-speed streaks → half strength, moved after colour management |
| 14 | Fireflies | 70 in one draw call (64 low, 6 big near the lens), own twinkle and drift, never in front of the castle face | size 0.05, brightness 11 | Muddy lens discs → paler and softer; bug: 16 wreath lights were hidden too |
| 15 | Film grade | Cool blue-violet shadows, golden highlights only where light is already warm, multiplied (not lifted) shadows | lift 0.93/0.95/1.17, gain 1.06/0.95/0.83 | Lemon-yellow gate → less green in highlights |
| 16 | Film grain | Last pass, new pattern every frame, grain size scales with resolution, weaker in highlights and black | strength 0.0105 (<1%) | Invisible even at 5x → 0.0085 → 0.0105 |
| 17 | Final clip | `?record=1`: 125 exact frames at 25 fps (not real time), encoded by the browser's own H.264 encoder (no ffmpeg needed); Shift+7 = all effects off/on | 1920x1080, 0.76 s/frame on the iGPU | Recorder stopped after 3 min → time limit removed |

## Lessons learned the hard way

- **Blender lights are ~683x too strong in three.js** after glTF export (W vs candela): divide by 683
  or the picture is white. Blender's noise textures don't export: rebuild them in shaders (step 1).
- **Procedural Blender materials arrive grey**: set the base colours by material name.
- **three.js bloom is much stronger than Blender's Glare**: start at strength 0.06, radius 0.2, threshold 1.
- **Draw calls are the real budget on an iGPU**, not triangles: merge static meshes, use one
  `InstancedMesh` per repeated object, and redraw the shadow map only when something changes.
- **Order of passes matters**: render → DOF → bloom → halation → flare → OutputPass (AgX tone map + sRGB)
  → contrast/saturation → grade → lens edges (radial blur + vignette) → grain. Grade, vignette and grain
  go after the tone mapping, or they shift the colours; grain is always last.
- **Every effect replaces, never stacks**: hide the object or pass it replaces, or old and new fight.
- **Always compare at the same frame** (`?frame=60`) and the same camera, or the before/after lies.

## Prompts

`references/prompts.md` has the 17 copy-paste prompts used for Claude Code, one per step.
`references/step_log.md` is the real log of the run.
