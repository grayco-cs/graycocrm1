/* Staging pieces: small CC0 scanned models (see assets/CREDITS.md). Each falls back to a simple built shape if its file is missing. */
const Props = (function () {
  const IDS = ['wooden_bowl_02', 'food_apple_01', 'lemon', 'wooden_cutting_board', 'ceramic_vase_03', 'potted_plant_04', 'potted_plant_02', 'croissant'], lib = {};
  function load() {
    const L = new GCV.GLTFLoader(); return Promise.all(IDS.map((id) => new Promise((res) => { L.load('assets/models/' + id + '/' + id + '.gltf', (g) => { const root = g.scene; root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } }); lib[id] = { root, box }; res(); }, undefined, () => res()); })));
  }
  const has = (id) => !!lib[id];
  function inst(id) { return lib[id].root.clone(true); }
  Kit.Builder.prototype.prop = function (id, x, y, z, o) { o = o || {}; const b = lib[id].box, s = o.s || 1, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - b.min.y * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(s, s, s)); (this.props = this.props || []).push({ id, m: this.m.clone().multiply(m) }); return this; };
  const wrap = (name, fn) => { const old = Mo[name]; Mo[name] = function () { if (fn.apply(null, arguments) === false) old.apply(null, arguments); }; };
  wrap('bowl', (B, x, y, z, fruit) => { if (!fruit || !has('wooden_bowl_02')) return false; const bb = lib.wooden_bowl_02.box, s = 0.3 / Math.max(0.05, bb.max.x - bb.min.x); B.prop('wooden_bowl_02', x, y, z, { s }); const f = fruit === 'x_lemon' ? 'lemon' : 'food_apple_01'; if (fruit && has(f)) { const r = rng(4); for (let i = 0; i < 4; i++) B.prop(f, x + (r() - 0.5) * 0.12, y + 0.02 + (i > 2 ? 0.045 : 0), z + (r() - 0.5) * 0.12, { ry: r() * 6, rx: (r() - 0.5) * 1.2 }); } });
  
  wrap('vase', (B, x, y, z, s) => { if ((s || 1) < 0.9 || !has('ceramic_vase_03')) return false; const bb = lib.ceramic_vase_03.box; B.prop('ceramic_vase_03', x, y, z, { s: 0.3 / Math.max(0.05, bb.max.y - bb.min.y) }); });
  wrap('plant', (B, x, y, z, s, kind, seed) => { const id = kind === 2 ? 'potted_plant_02' : 'potted_plant_04'; if (kind === 3 || !has(id)) return false; B.prop(id, x, y, z, { ry: (seed || 0) * 1.3, s: kind === 2 ? 0.8 : 1 }); });
  wrap('boards', (B, x, y, z) => { if (!has('wooden_cutting_board')) return false; B.prop('wooden_cutting_board', x + 0.05, y, z + 0.22, { ry: 0.25 }); if (has('croissant')) B.prop('croissant', x + 0.03, y + 0.022, z + 0.22, { ry: 1.1 }); });
  return { load, has, inst, lib };
})();
