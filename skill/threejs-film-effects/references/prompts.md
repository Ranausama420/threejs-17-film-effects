# three.js: 17 film effects, step by step (prompts for Claude Code)

Project: `project/` in this repo (castle exported from Blender as `public/castle.glb`, DemoCam, 125 frames at 25 fps).

**Before each recording:** start the dev server in the VS Code terminal with `npm run dev` and keep it running.
**Picture for each step:** Claude Code runs `npm run shot -- N`. It saves `screenshots/stepNN_compare.png` (left: step off, right: step on, frame 60).
**Live before/after in the browser:** keys `1`–`9`, `0` = steps 1–10, `Shift+1`…`Shift+7` = steps 11–17.

Paste ONE prompt at a time into Claude Code. Every prompt already includes the rules (switch key, picture, log), so just copy one whole code block.

---

## Step 1: Displacement / stone detail

```
three.js Step 1 of 17: DISPLACEMENT / STONE DETAIL.
Goal: the stone, rock and ground look flat because Blender's noise textures don't come through glTF.
1. Stone and StoneDark materials: stone blocks with darker mortar lines and per-block colour variation,
   plus bump so the light catches the edges. Use world-space (triplanar) noise in the shader via
   onBeforeCompile, because the glTF meshes have no good UVs.
2. Rock: rough cracked rock, green moss on the upward-facing surfaces.
3. Ground: dark green grass and earth variation with small bumps.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(1, on => { ... }) so the 1 key switches it on and off.
  Mark the code with a comment "// STEP 1: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 1` and open
  screenshots/step01_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 2: Scattering (grass and small plants)

```
three.js Step 2 of 17: SCATTERING.
Goal: real places are never clean; add grass, ferns and small plants on the ground near the camera path.
1. Use InstancedMesh (one draw call per plant type) with 3-4 simple plant shapes: short grass clump,
   tall grass, fern, a rare tiny glowing mushroom.
2. Random rotation, size and tilt, slight colour variation per instance.
3. Only on the ground the DemoCam actually sees; keep the path, stairs and castle base clear.
4. A gentle wind sway in the vertex shader (very small).
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(2, on => { ... }) so the 2 key switches it on and off.
  Mark the code with a comment "// STEP 2: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 2` and open
  screenshots/step02_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 3: Leaf cards and translucency

```
three.js Step 3 of 17: LEAF CARDS + TRANSLUCENCY.
Goal: the low-poly tree crowns look like solid balls; real foliage is made of many leaves light shines through.
1. Scatter small leaf cards (InstancedMesh of a leaf-shaped plane) over the tree crowns the camera sees,
   facing outward with random spin.
2. Leaf material: alpha-cut leaf shape, double-sided, and fake translucency (brighter when the moon is
   behind the leaf) in the shader.
3. Keep the total instance count reasonable for a laptop (start around 20-30k, tell me the number).
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(3, on => { ... }) so the 3 key switches it on and off.
  Mark the code with a comment "// STEP 3: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 3` and open
  screenshots/step03_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 4: Weathering

```
three.js Step 4 of 17: WEATHERING.
Goal: new-looking stone feels fake; add age.
1. Stone: lighter chipped edges (use the normal/curvature approximation in world space), darker greener dirt
   near the ground (by world height), faint vertical rain streaks from the top.
2. Roof: patchy colour variation. Gold metal: a little darkening/rust.
3. Keep it subtle (streaks especially: too strong looks like tree bark).
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(4, on => { ... }) so the 4 key switches it on and off.
  Mark the code with a comment "// STEP 4: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 4` and open
  screenshots/step04_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 5: Real glass

```
three.js Step 5 of 17: REAL GLASS.
Goal: the windows are flat glowing rectangles; real windows have glass in front of the light.
1. Add thin glass panes slightly in front of each glowing window: MeshPhysicalMaterial-style look
   (fresnel reflection of the night sky, slight dust/roughness, stronger at the bottom).
2. Dark window frames around them.
3. Keep the warm glow visible through the glass, slightly darker at the room edges.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(5, on => { ... }) so the 5 key switches it on and off.
  Mark the code with a comment "// STEP 5: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 5` and open
  screenshots/step05_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 6: Soft shadows

```
three.js Step 6 of 17: SOFT SHADOWS.
Goal: one clear key light with soft shadows makes depth.
1. Moonlight as the key light from the moon direction, cool blue-white, with soft shadows
   (PCF/VSM, tuned shadow camera that only covers the castle area so it stays sharp and cheap).
2. Lower the flat sky ambient so shadows read, but keep the sky looking the same.
3. Shadows on only 1-3 lights in total.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(6, on => { ... }) so the 6 key switches it on and off.
  Mark the code with a comment "// STEP 6: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 6` and open
  screenshots/step06_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 7: Clouds

```
three.js Step 7 of 17: CLOUDS.
Goal: the sky is a plain gradient; add broken night clouds.
1. In the sky shader: noise clouds on a cloud plane that flatten toward the horizon, silvery near the moon,
   darker purple-grey elsewhere, slowly drifting over time.
2. A soft moon halo and sparse twinkling stars in the clear parts.
3. Hide the old low-poly cloud meshes from the glTF while this step is on.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(7, on => { ... }) so the 7 key switches it on and off.
  Mark the code with a comment "// STEP 7: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 7` and open
  screenshots/step07_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 8: Haze

```
three.js Step 8 of 17: HAZE.
Goal: air between the camera and far objects; distance fades to a cool blue-grey.
1. Depth-based haze (fog that grows with distance), lighter on the moon side, faint warm glow near the
   castle lights, very thin low ground mist.
2. The castle stays readable (less haze there), the sky is not affected.
3. Subtle: brightness should only go up a little.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(8, on => { ... }) so the 8 key switches it on and off.
  Mark the code with a comment "// STEP 8: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 8` and open
  screenshots/step08_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 9: Depth of field

```
three.js Step 9 of 17: DEPTH OF FIELD.
Goal: a real lens is only sharp at one distance.
1. Bokeh depth of field (BokehPass or a custom pass) focused on the castle gate; foreground plants and
   lanterns soft with round bokeh, castle sharp.
2. Focus follows the castle during the DemoCam move.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(9, on => { ... }) so the 9 key switches it on and off.
  Mark the code with a comment "// STEP 9: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 9` and open
  screenshots/step09_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 10: Three-layer bloom

```
three.js Step 10 of 17: 3-LAYER BLOOM.
Goal: replace the single bloom with three layers like a real lens: tight, medium, wide.
1. Small tight glow on the string lights and windows, medium glow on lanterns, very wide soft glow on the moon.
2. Overall brightness about the same as before; colours stay (not white).
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(10, on => { ... }) so the 0 key switches it on and off.
  Mark the code with a comment "// STEP 10: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 10` and open
  screenshots/step10_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 11: Halation

```
three.js Step 11 of 17: HALATION.
Goal: film shows a thin red-orange fringe around the brightest lights.
1. A pass that takes only the very brightest pixels, blurs them a little, tints them red-orange and adds
   them back softly. Keep the moon cool (mask it out).
2. Make the purple lamps purple, not clipped white.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(11, on => { ... }) so the Shift+1 key switches it on and off.
  Mark the code with a comment "// STEP 11: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 11` and open
  screenshots/step11_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 12: Lens flare

```
three.js Step 12 of 17: LENS FLARE.
Goal: a subtle moon flare: short horizontal streak and a few soft round ghosts on the line from the moon
through the screen centre.
1. Compute the moon's screen position every frame so the flare follows it during the camera move.
2. Only the moon gets a flare; keep it short and faint (no sci-fi look).
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(12, on => { ... }) so the Shift+2 key switches it on and off.
  Mark the code with a comment "// STEP 12: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 12` and open
  screenshots/step12_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 13: Radial blur and vignette

```
three.js Step 13 of 17: RADIAL BLUR + VIGNETTE.
Goal: real lenses get softer and darker toward the corners.
1. Blur that grows toward the edges (castle area stays sharp, moon protected).
2. Soft vignette: corners about 13% darker.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(13, on => { ... }) so the Shift+3 key switches it on and off.
  Mark the code with a comment "// STEP 13: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 13` and open
  screenshots/step13_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 14: Fireflies

```
three.js Step 14 of 17: FIREFLIES.
Goal: replace the static gold dots with living fireflies.
1. 60-80 small glowing particles that drift slowly (smooth noise) and twinkle (each its own rhythm),
   below 3 m height, not in front of the castle face.
2. A few close to the lens become big soft bokeh (dim).
3. Hide the old firefly meshes from the glTF while this step is on.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(14, on => { ... }) so the Shift+4 key switches it on and off.
  Mark the code with a comment "// STEP 14: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 14` and open
  screenshots/step14_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 15: Film grade

```
three.js Step 15 of 17: FILM GRADE.
Goal: a cinematic colour grade: cool blue-violet shadows, warm golden highlights, slightly softer contrast,
less saturated shadows.
1. A colour-grade pass (lift/gamma/gain style) at the end, before grain.
2. Avoid the classic mistake: milky lifted shadows and everything blue.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(15, on => { ... }) so the Shift+5 key switches it on and off.
  Mark the code with a comment "// STEP 15: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 15` and open
  screenshots/step15_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 16: Film grain

```
three.js Step 16 of 17: FILM GRAIN.
Goal: hide the perfectly clean digital look. Always the LAST pass.
1. Very fine, mostly luminance grain, under 1% brightness change, a bit stronger in shadows than highlights.
2. Different pattern every frame; grain size scales with resolution.
3. Also take a 5x zoom crop of a dark area so the grain is visible in the picture.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(16, on => { ... }) so the Shift+6 key switches it on and off.
  Mark the code with a comment "// STEP 16: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 16` and open
  screenshots/step16_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```

## Step 17: Final recording

```
three.js Step 17 of 17: FINAL CLIP.
Goal: record the finished 5-second DemoCam shot with all 16 effects as an MP4.
1. Add a recording mode (?record=1): step the animation frame by frame (125 frames at 25 fps, not real time)
   and capture each frame from the canvas, so the video is smooth even if the laptop is slow.
2. Save the frames and join them into screenshots/threejs_final.mp4 at 1920x1080 (use ffmpeg if installed,
   otherwise the browser's MediaRecorder).
3. Make screenshots/step17_compare.png: all effects off vs all on.
4. Tell me how long the recording took, to compare with Blender's render time.
Rules:
- Work only in src/main.js (and new files in src/ if needed). Put the step's code inside the
  "STEPS 1-17 go here" section and wrap it in onFX(17, on => { ... }) so the Shift+7 key switches it on and off.
  Mark the code with a comment "// STEP 17: <name>".
- Keep it light enough to run smoothly on an Intel laptop GPU (no huge textures, no heavy loops per frame).
- Don't break earlier steps: with all steps on, everything still works.
- When done: make sure `npm run dev` is running, then run `npm run shot -- 17` and open
  screenshots/step17_compare.png. Look at it and tell me in 3 short points what changed and what still
  looks fake. Fix ONE thing if you can, then take the picture again.
- Add one row to threejs_log.md (create it if missing): date | step | what was added | values | what you fixed.
```
