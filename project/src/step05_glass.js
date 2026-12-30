// STEP 5: Real glass - thin old panes and dark frames in front of the glowing windows.
// 4 draw calls in total (arched + rectangular window, each with frame + glass), all instanced.
import * as THREE from 'three';

export const GLASS = {
  through: 0.52,         // how much of the glow comes through the middle of a pane
  roomEdge: 0.45,        // how much darker the glow gets towards the frame (0 = not at all)
  amber: 1.0,            // warm tint of the old glass, strongest in the middle of the window
  reflect: 1.0,          // reflection of the night sky
  dust: 0.55,            // dust on the glass, mostly at the bottom
  frame: 0.042,          // frame width (world units, tower windows)
  bar: 0.026,            // thin bars between the panes
  gateFrame: 0.10, gateBar: 0.042,     // iron grille of the castle gate
  frameColor: [0.030, 0.022, 0.017],
};

// window outline; grow > 0 makes it bigger.  arch: straight sides with a half round top
function outline(path, w, h, arch, grow) {
  const x = w + grow, b = -h - grow;
  path.moveTo(-x, b); path.lineTo(x, b);
  if (arch) { path.lineTo(x, h); path.absarc(0, h, x, 0, Math.PI, false); }
  else { path.lineTo(x, h + grow); path.lineTo(-x, h + grow); }
  path.closePath();
  return path;
}
const box = (x0, x1, y0, y1) => {
  const s = new THREE.Shape();
  s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
  return s;
};
function frameGeometry(w, h, arch, width, bar, cols, rows, depth) {
  const ring = outline(new THREE.Shape(), w, h, arch, width * 0.75);
  ring.holes.push(outline(new THREE.Path(), w, h, arch, -width * 0.25));
  const shapes = [ring];
  const b = bar / 2, top = arch ? h + w : h;
  for (let i = 1; i < cols; i++) { const x = -w + (2 * w * i) / cols; shapes.push(box(x - b, x + b, -h, top)); }
  for (let i = 1; i < rows; i++) { const y = -h + ((arch ? 2 * h + w * 0.4 : 2 * h) * i) / rows; shapes.push(box(-w, w, y - b, y + b)); }
  shapes.push(box(-w - width * 1.3, w + width * 1.3, -h - width * 1.6, -h - width * 0.5));      // window sill
  return new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 8 });
}

function glassMaterial(noise, w, h, arch) {
  return new THREE.ShaderMaterial({
    name: 'WindowGlass', transparent: true, depthWrite: false,
    // result = light added by the pane + glow behind it * (1 - alpha)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { noise: { value: noise }, half_: { value: new THREE.Vector2(w, h) }, look: { value: new THREE.Vector4(GLASS.through, GLASS.roomEdge, GLASS.reflect, GLASS.dust) } },
    defines: arch ? { ARCH: '' } : {},
    vertexShader: /* glsl */`
      varying vec2 vP; varying vec3 vW, vN; varying float vId;
      void main(){
        vP = position.xy;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
        vId = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 78.23, 37.72))) * 4375.5);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D noise; uniform vec2 half_; uniform vec4 look;
      varying vec2 vP; varying vec3 vW, vN; varying float vId;
      void main(){
        vec4 n = texture2D(noise, vP * 0.55 + vId * 7.0), fine = texture2D(noise, vP * 2.3 + vId * 3.0);
        // distance to the frame -> the glow is weaker near the walls of the room
        float d = min(half_.x - abs(vP.x), vP.y + half_.y);
        #ifdef ARCH
          if (vP.y > half_.y) d = half_.x - length(vP - vec2(0.0, half_.y));
          float top = half_.y + half_.x;
        #else
          d = min(d, half_.y - vP.y); float top = half_.y;
        #endif
        float up = clamp((vP.y + half_.y) / (top + half_.y), 0.0, 1.0);          // 0 = bottom, 1 = top
        float middle = smoothstep(0.0, half_.x * 0.9, d);
        float through = look.x * mix(1.0 - look.y, 1.0, middle) * (0.80 + 0.40 * vId) * (0.85 + 0.30 * n.r);

        // dust: a thin film everywhere, thick in the bottom corners
        float dust = look.w * clamp((0.15 + 0.95 * pow(1.0 - up, 2.5) + 0.25 * (1.0 - middle)) * (0.45 + 0.9 * fine.g), 0.0, 1.0);
        through *= 1.0 - 0.6 * dust;
        vec3 add = vec3(0.115, 0.078, 0.046) * dust;                                // dust catches the warm light

        add += vec3(1.00, 0.34, 0.02) * ${GLASS.amber.toFixed(3)} * mix(0.25, 1.0, middle) * (0.75 + 0.5 * vId) * (1.0 - 0.4 * dust);

        // reflection of the night sky; old glass is a little wavy
        vec3 V = normalize(vW - cameraPosition);
        vec3 N = normalize(vN + vec3(n.g - 0.5, n.r - 0.5, 0.0) * 0.16);
        float F = 0.06 + 0.94 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        vec3 R = reflect(V, N);
        vec3 sky = mix(vec3(0.048, 0.032, 0.096), vec3(0.176, 0.096, 0.304), clamp((R.y - 0.05) / 0.6, 0.0, 1.0));
        float sheen = smoothstep(0.10, 0.0, abs(fract((vP.x + vP.y * 0.55) / (half_.x * 4.0) + vId) - 0.5) - 0.07) * (0.4 + 0.6 * up);
        add += look.z * (sky * F * 6.0 + vec3(0.16, 0.15, 0.30) * sheen * (1.0 - 0.7 * dust));
        gl_FragColor = vec4(add, 1.0 - through);
      }`,
  });
}

export function addWindowGlass(scene, root, noise) {
  root.updateMatrixWorld(true);
  const arched = [], flat = [], all = [];
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  root.traverse((o) => {
    // the castle windows are flat glowing boxes; the gate and the lanterns on the path are not windows
    if (!o.isMesh || o.material.name !== 'WindowGlow' || !o.name.startsWith('Cube')) return;
    o.matrixWorld.decompose(p, q, s);
    if (s.z < 0.08) all.push({ p: p.clone(), q: q.clone(), s: s.clone() });
  });
  // the castle gate: an iron grille instead of a blank glowing rectangle
  const gate = [], gateMesh = root.getObjectByName('Gate');
  if (gateMesh) { gateMesh.matrixWorld.decompose(p, q, s); gate.push({ p: p.clone(), q: q.clone(), s: s.clone() }); }
  const big = all.filter((w) => w.s.x > 0.3);
  for (const w of all) {
    if (big.includes(w)) { flat.push(w); continue; }
    // small windows hidden behind the big hall window need no glass
    if (big.some((b) => Math.abs(w.p.x - b.p.x) < b.s.x && Math.abs(w.p.y - b.p.y) < b.s.y && Math.abs(w.p.z - b.p.z) < 0.1)) continue;
    arched.push(w);
  }

  const group = new THREE.Group(); group.name = 'Step5_Glass';
  const frameMat = new THREE.MeshLambertMaterial({ name: 'WindowFrame', color: new THREE.Color().setRGB(...GLASS.frameColor, THREE.LinearSRGBColorSpace) });
  const o = new THREE.Object3D(), out = new THREE.Vector3();
  const build = (list, w, h, arch, width, bar, cols, rows) => {
    if (!list.length) return;
    const frames = new THREE.InstancedMesh(frameGeometry(w, h, arch, width, bar, cols, rows, 0.045), frameMat, list.length);
    const pane = new THREE.ShapeGeometry(outline(new THREE.Shape(), w, h, arch, 0), 8);
    const panes = new THREE.InstancedMesh(pane, glassMaterial(noise, w, h, arch), list.length);
    list.forEach((win, i) => {
      out.set(0, 0, 1).applyQuaternion(win.q);
      o.quaternion.copy(win.q); o.scale.set(win.s.x / w, win.s.y / h, 1);
      o.position.copy(win.p).addScaledVector(out, win.s.z + 0.015); o.updateMatrix(); panes.setMatrixAt(i, o.matrix);
      o.position.copy(win.p).addScaledVector(out, win.s.z + 0.002); o.updateMatrix(); frames.setMatrixAt(i, o.matrix);
    });
    group.add(frames, panes);
  };
  build(arched, 0.12, 0.25, true, GLASS.frame, GLASS.bar, 2, 3);
  build(flat, 0.5, 0.9, false, GLASS.frame * 1.7, GLASS.bar * 1.5, 4, 4);
  build(gate, 0.6, 0.7, false, GLASS.gateFrame, GLASS.gateBar, 7, 6);
  scene.add(group);
  const set = (on) => { group.visible = on; };
  set.count = arched.length + flat.length;
  return set;
}
