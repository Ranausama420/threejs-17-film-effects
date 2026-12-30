# 17 Film Effects in three.js (with Claude Code)

**Live demo and step-by-step guide: https://ranausama420.github.io/threejs-17-film-effects/**

A night "castle in the jungle" scene, built in Blender, exported as glTF and rebuilt in three.js.
Then 17 film effects were added one at a time by Claude Code in VS Code: each effect in its own
file, with a key to switch it on and off, a headless before/after picture and a fix. It runs in
the browser on a laptop with Intel integrated graphics and no graphics card.

![All 16 effects off vs on](docs/img/step17_compare.jpg)

## What's in here

| Folder | What it is |
|---|---|
| `project/` | The Vite + three.js project. `src/main.js` plus one file per effect (`src/step01_stone.js` … `src/step16_grain.js`), `src/mergeStatic.js` (1800 → 54 draw calls), `src/step17_record.*` (MP4 recorder), `compare.html` and `tools/shot.mjs` (before/after pictures), `public/castle.glb` (the scene) |
| `skill/threejs-film-effects/` | A Claude skill: the step loop, the 17 techniques with their values, the lessons learned, and the 17 prompts (`references/prompts.md`) |
| `docs/` | The GitHub Pages site: the guide and the live demo (`docs/demo/`, a production build of `project/`) |

## The 17 steps

1 stone detail · 2 scattering · 3 leaf cards · 4 weathering · 5 real glass · (speed: merged meshes) ·
6 soft shadows · 7 clouds · 8 haze · 9 depth of field · 10 3-layer bloom · 11 halation · 12 lens flare ·
13 radial blur + vignette · 14 fireflies · 15 film grade · 16 film grain · 17 final clip

The full log with values and fixes: [`project/threejs_log.md`](project/threejs_log.md).

## Run it

```bash
cd project
npm install
npm run dev                 # http://localhost:5173
```

- Keys: `1`–`9`, `0` = steps 1–10, `Shift+1`–`Shift+6` = steps 11–16, `Shift+7` = all effects off/on.
- URL: `?fx=none`, `?fx=1,2,3`, `?frame=60` (freeze on one frame).
- `npm run shot -- 5` saves `screenshots/step05_compare.png` (needs Google Chrome; keep `npm run dev` running).
- `node src/step17_record.mjs` records the 5 s 1080p clip to `screenshots/threejs_final.mp4`.
- Rebuild the demo for GitHub Pages: `npx vite build --base=/threejs-17-film-effects/demo/ --outDir ../docs/demo --emptyOutDir`

## Use the skill

Copy `skill/threejs-film-effects/` into your Claude skills (or upload it as a skill), then ask Claude
Code for "the 17 film effects" on your own three.js scene. Paste the prompts from
`references/prompts.md` one at a time.

## See also

The same castle and the same 17 effects in Blender:
[blender-17-film-effects](https://github.com/Ranausama420/blender-17-film-effects) ·
[guide](https://ranausama420.github.io/blender-17-film-effects/)

MIT licence. Made by CodeNode AI.
