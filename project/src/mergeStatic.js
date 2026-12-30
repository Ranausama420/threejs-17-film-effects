// Merges the ~1800 separate castle meshes into one mesh per material (far fewer draw calls, same look).
// The original meshes stay in the scene, hidden, so later steps can still look up their names and positions.
import * as THREE from 'three';

// these shaders (steps 1 and 4) need the position, size and centre of each original piece of stone
const NEEDS_PIECE = /^(Stone|StoneDark|Roof|GoldMetal)$/;

export function mergeStaticMeshes(root, camera) {
  root.updateMatrixWorld(true);
  const eye = camera.getWorldPosition(new THREE.Vector3()), at = new THREE.Vector3();
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material)) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });

  const merged = new THREE.Group(); merged.name = 'MergedCastle';
  let before = 0;
  for (const list of groups.values()) {
    before += list.length;
    const first = list[0], mat = first.material;
    if (list.length < 2 || mat.transparent || mat.map) continue;
    // nearest pieces first: hidden pixels behind them are then skipped by the GPU
    const near = new Map(list.map((o) => [o, at.setFromMatrixPosition(o.matrixWorld).distanceToSquared(eye)]));
    list.sort((a, b) => near.get(a) - near.get(b));

    let nv = 0, ni = 0;
    for (const o of list) { nv += o.geometry.attributes.position.count; ni += (o.geometry.index ?? o.geometry.attributes.position).count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    const piece = NEEDS_PIECE.test(mat.name);
    const loc = piece && new Float32Array(nv * 3), size = piece && new Float32Array(nv * 3), axis = piece && new Float32Array(nv * 2);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(), s = new THREE.Vector3();
    let iv = 0, ii = 0;
    for (const o of list) {
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, m = o.matrixWorld, e = m.elements;
      nm.getNormalMatrix(m); s.setFromMatrixScale(m);
      const flip = m.determinant() < 0, count = (g.index ?? P).count;
      for (let i = 0; i < count; i += 3) {
        const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, c = g.index ? g.index.getX(i + 2) : i + 2;
        idx[ii++] = iv + a; idx[ii++] = iv + (flip ? c : b); idx[ii++] = iv + (flip ? b : c);
      }
      for (let i = 0; i < P.count; i++, iv++) {
        v.fromBufferAttribute(P, i);
        if (piece) { v.toArray(loc, iv * 3); s.toArray(size, iv * 3); axis[iv * 2] = e[12]; axis[iv * 2 + 1] = e[14]; }
        v.applyMatrix4(m).toArray(pos, iv * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, iv * 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (piece) {
      geo.setAttribute('pieceLocal', new THREE.BufferAttribute(loc, 3));
      geo.setAttribute('pieceSize', new THREE.BufferAttribute(size, 3));
      geo.setAttribute('pieceCentre', new THREE.BufferAttribute(axis, 2));
      mat.defines = { ...mat.defines, MERGED: '' };      // steps 1 and 4 then read these instead of modelMatrix
      mat.needsUpdate = true;
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `Merged_${mat.name}`;
    mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder;
    merged.add(mesh);
    for (const o of list) { o.visible = false; o.matrixAutoUpdate = false; }
  }
  root.add(merged);
  return { before, after: before - [...groups.values()].flat().filter((o) => !o.visible).length + merged.children.length };
}
