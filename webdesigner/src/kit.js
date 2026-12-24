/* Geometry kit: bevelled boxes with real-size UVs, and a builder that merges everything
   that shares a piece + material into one mesh (few draw calls, easy cross-fades). */
const Kit = (function () {
  const M4 = THREE.Matrix4, V3 = THREE.Vector3, EU = THREE.Euler, Q = THREE.Quaternion;
  function cbox(w, h, d, r, o) {
    const half = [w / 2, h / 2, d / 2]; r = Math.max(0, Math.min(r || 0, half[0] * 0.49, half[1] * 0.49, half[2] * 0.49));
    const pos = [], nor = [], uv = [], idx = [], rot = o && o.rot, uo = (o && o.uo) || 0, vo = (o && o.vo) || 0;
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (let s = -1; s <= 1; s += 2) for (let sb = -1; sb <= 1; sb += 2) for (let sc = -1; sc <= 1; sc += 2) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * half[a]; p[b] = sb * (half[b] - r); p[c] = sc * (half[c] - r); n[a] = s; pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
      let u = a === 0 ? p[2] : p[0], v = a === 1 ? p[2] : p[1]; if (rot) { const t = u; u = v; v = t; } uv.push(u + uo, v + vo); } }
    const vid = (a, s, sg) => ((a * 2 + (s > 0 ? 1 : 0)) * 4 + (sg[(a + 1) % 3] > 0 ? 2 : 0) + (sg[(a + 2) % 3] > 0 ? 1 : 0));
    function tri(i, j, k) {
      const ax = pos[j * 3] - pos[i * 3], ay = pos[j * 3 + 1] - pos[i * 3 + 1], az = pos[j * 3 + 2] - pos[i * 3 + 2], bx = pos[k * 3] - pos[i * 3], by = pos[k * 3 + 1] - pos[i * 3 + 1], bz = pos[k * 3 + 2] - pos[i * 3 + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, sx = nor[i * 3] + nor[j * 3] + nor[k * 3], sy = nor[i * 3 + 1] + nor[j * 3 + 1] + nor[k * 3 + 1], sz = nor[i * 3 + 2] + nor[j * 3 + 2] + nor[k * 3 + 2];
      if (nx * sx + ny * sy + nz * sz >= 0) idx.push(i, j, k); else idx.push(i, k, j);
    }
    for (let f = 0; f < 6; f++) { const b = f * 4; tri(b, b + 1, b + 3); tri(b, b + 3, b + 2); }
    if (r > 0) {
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { const c = 3 - a - b; for (let sa = -1; sa <= 1; sa += 2) for (let sb = -1; sb <= 1; sb += 2) {
        const sg = [0, 0, 0]; sg[a] = sa; sg[b] = sb; sg[c] = -1; const a0 = vid(a, sa, sg), b0 = vid(b, sb, sg); sg[c] = 1; const a1 = vid(a, sa, sg), b1 = vid(b, sb, sg); tri(a0, a1, b1); tri(a0, b1, b0); } }
      for (let sx = -1; sx <= 1; sx += 2) for (let sy = -1; sy <= 1; sy += 2) for (let sz = -1; sz <= 1; sz += 2) { const sg = [sx, sy, sz]; tri(vid(0, sx, sg), vid(1, sy, sg), vid(2, sz, sg)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  function suv(g, su, sv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }
  const cyl = (rt, rb, h, seg, open) => suv(new THREE.CylinderGeometry(rt, rb, h, seg || 20, 1, !!open), 6.283 * Math.max(rt, rb), h);
  const sph = (r, ws, hs) => suv(new THREE.SphereGeometry(r, ws || 18, hs || 12), 6.283 * r, 3.14 * r);
  function lathe(pts, seg) { let len = 0, rm = 0; const v = pts.map((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); rm = Math.max(rm, p[0]); return new THREE.Vector2(p[0], p[1]); }); return suv(new THREE.LatheGeometry(v, seg || 28), 6.283 * rm, len); }
  function tube(pts, r, seg, rs, closed) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2])), !!closed, 'catmullrom', 0.5); return new THREE.TubeGeometry(c, seg || 24, r, rs || 10, !!closed); }
  const torus = (R, r, arc, seg) => new THREE.TorusGeometry(R, r, 10, seg || 24, arc || 6.2832);
  function plane(w, h) { return suv(new THREE.PlaneGeometry(w, h), w, h); }
  function extrude(pts, depth, holes) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); if (holes) holes.forEach((h) => s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 }); g.translate(0, 0, -depth / 2); return g; }
  function merge(list) {
    let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let vo = 0, io = 0;
    for (const g of list) { const n = g.attributes.position.count; P.set(g.attributes.position.array, vo * 3); if (g.attributes.normal) N.set(g.attributes.normal.array, vo * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, vo * 2);
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) I[io + i] = a[i] + vo; io += a.length; } else { for (let i = 0; i < n; i++) I[io + i] = vo + i; io += n; } vo += n; g.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
  }
  let aoT = null;
  function aoTex() {
    if (aoT) return aoT; const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
    aoT = { blob: mk((x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      lin: mk((x) => { const g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      glow: mk((x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,225,180,1)'); g.addColorStop(0.25, 'rgba(255,200,140,.5)'); g.addColorStop(1, 'rgba(255,180,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      wash: mk((x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,214,160,1)'); g.addColorStop(0.5, 'rgba(255,205,150,.35)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) };
    return aoT;
  }
  const special = {};
  function sp(name) {
    if (special[name]) return special[name]; const S = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial, B = THREE.MeshBasicMaterial; let m; const hi = Tex.hi;
    switch (name) {
      case '#bulb': m = new S({ color: 0xfff1dc, emissive: 0xffd6a0, emissiveIntensity: 1, roughness: 0.4 }); break;
      case '#opal': m = new S({ color: 0xfbf7ee, emissive: 0xffe2bd, emissiveIntensity: 0.5, roughness: 0.25 }); break;
      case '#glass': m = new P({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.14, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }); if (hi) { m.transmission = 1; m.opacity = 1; m.transparent = false; m.thickness = 0.01; m.ior = 1.5; } break;
      case '#frost': m = new P({ color: 0xf4f8f8, roughness: 0.55, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }); m.normalMap = Mat.shared('frost').normalMap; m.normalScale.set(0.3, 0.3); if (hi) { m.transmission = 0.92; m.opacity = 1; m.transparent = false; m.thickness = 0.05; m.roughness = 0.62; } break;
      case '#reeded': m = new P({ color: 0xf2f8f7, roughness: 0.12, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8 }); m.normalMap = Mat.shared('reeded').normalMap; m.normalScale.set(1.2, 1.2); if (hi) { m.transmission = 0.96; m.opacity = 1; m.transparent = false; m.thickness = 0.06; m.roughness = 0.18; } break;
      case '#glassedge': m = new S({ color: 0x8fc7b5, roughness: 0.15, transparent: true, opacity: 0.75 }); break;
      case '#winglass': m = new S({ color: 0xdfeef2, roughness: 0.02, transparent: true, opacity: 0.1, envMapIntensity: 1.2, depthWrite: false }); break;
      case '#bottle': m = new S({ color: 0x2f4a36, roughness: 0.08, transparent: true, opacity: 0.8 }); break;
      case '#clearbowl': m = new S({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.22, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }); break;
      case '#mirror': m = new S({ color: 0xdfe6e8, roughness: 0.02, metalness: 1, envMapIntensity: 1.3 }); break;
      case '#tv': m = new S({ color: 0x050506, roughness: 0.06, metalness: 0.2, envMapIntensity: 1.2 }); break;
      case '#sky': m = new B({ color: 0xffffff, toneMapped: false, fog: false }); break;
      case '#ao': m = new B({ color: 0x000000, map: aoTex().blob, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }); break;
      case '#aolin': m = new B({ color: 0x000000, map: aoTex().lin, transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, side: THREE.DoubleSide }); break;
      case '#wash': m = new B({ color: 0xffffff, map: aoTex().wash, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }); break;
      default: m = new S({ color: 0xff00ff });
    }
    m.userData.special = name; special[name] = m; return m;
  }
  class Builder {
    constructor() { this.b = new Map(); this.st = [new M4()]; this.objs = []; this.blocks = []; this.views = []; this.lights = []; this.mirrors = []; this.glows = []; this.fx = []; }
    get m() { return this.st[this.st.length - 1]; }
    push(x, y, z, ry) { const m = new M4().makeRotationY(ry || 0); m.setPosition(x || 0, y || 0, z || 0); this.st.push(this.m.clone().multiply(m)); return this; }
    pop() { this.st.pop(); return this; }
    add(part, mat, g, x, y, z, rx, ry, rz, sx, sy, sz) {
      const m = new M4().compose(new V3(x || 0, y || 0, z || 0), new Q().setFromEuler(new EU(rx || 0, ry || 0, rz || 0)), new V3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
      g.applyMatrix4(this.m.clone().multiply(m)); const k = part + '|' + mat; let a = this.b.get(k); if (!a) this.b.set(k, a = []); a.push(g); return this;
    }
    box(part, mat, w, h, d, x, y, z, r, o) { return this.add(part, mat, cbox(w, h, d, r == null ? 0.003 : r, o), x, y, z, o && o.rx || 0, o && o.ry || 0, o && o.rz || 0); }
    bx(part, mat, x0, x1, y0, y1, z0, z1, r, o) { return this.box(part, mat, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r, o); }
    cyl(part, mat, r, h, x, y, z, o) { o = o || {}; return this.add(part, mat, cyl(o.rt == null ? r : o.rt, r, h, o.seg, o.open), x, y, z, o.rx, o.ry, o.rz, o.sx, 1, o.sz); }
    sph(part, mat, r, x, y, z, sx, sy, sz) { return this.add(part, mat, sph(r), x, y, z, 0, 0, 0, sx, sy, sz); }
    lathe(part, mat, pts, x, y, z, o) { o = o || {}; return this.add(part, mat, lathe(pts, o.seg), x, y, z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz); }
    tube(part, mat, pts, r, x, y, z, o) { o = o || {}; return this.add(part, mat, tube(pts, r, o.seg, o.rs, o.closed), x, y, z, 0, o.ry || 0, 0); }
    ao(x, y, z, w, d) { return this.add('_', '#ao', new THREE.PlaneGeometry(w, d), x, y + 0.004, z, -Math.PI / 2); }
    aolin(x, y, z, w, h, ry, flip) { return this.add('_', '#aolin', new THREE.PlaneGeometry(w, h), x, y, z, 0, ry || 0, flip ? Math.PI : 0); }
    wash(x, y, z, w, h, ry) { return this.add('_', '#wash', new THREE.PlaneGeometry(w, h), x, y, z, 0, ry || 0, 0); }
    block(x0, x1, z0, z1) { const a = new V3(x0, 0, z0).applyMatrix4(this.m), b = new V3(x1, 0, z1).applyMatrix4(this.m); this.blocks.push([Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)]); return this; }
    wp(x, y, z) { return new V3(x, y, z).applyMatrix4(this.m); }
    view(id, n, pos, tgt) { this.views.push({ id, n, pos: this.wp(pos[0], pos[1], pos[2]), tgt: this.wp(tgt[0], tgt[1], tgt[2]) }); return this; }
    light(x, y, z, o) { this.lights.push(Object.assign({ pos: this.wp(x, y, z), color: 0xffc78a, power: 1, dist: 5 }, o)); return this; }
    glow(x, y, z, s, k) { this.glows.push({ pos: this.wp(x, y, z), s, k: k || 1 }); return this; }
    mirror(shape, w, h, x, y, z, ry) { const q = new Q().setFromRotationMatrix(this.m).multiply(new Q().setFromEuler(new EU(0, ry || 0, 0))); this.mirrors.push({ shape, w, h, pos: this.wp(x, y, z), quat: q }); return this; }
    obj(o, part) { o.applyMatrix4(this.m); if (part) o.userData.part = part; this.objs.push(o); return this; }
    finish(group, resolve) {
      const meshes = [];
      for (const [k, list] of this.b) {
        const i = k.indexOf('|'), part = k.slice(0, i), mat = k.slice(i + 1), m = resolve(mat), mesh = new THREE.Mesh(merge(list), m);
        mesh.userData.part = part === '_' ? null : part; mesh.userData.mat = mat;
        const tr = m.transparent || mat === '#glass' || mat === '#frost' || mat === '#reeded';
        mesh.castShadow = !tr && mat !== '#sky' && mat !== '#bulb' && mat !== '#opal'; mesh.receiveShadow = !tr && mat !== '#sky';
        if (mat === '#ao' || mat === '#aolin') mesh.renderOrder = 2; if (mat === '#wash') mesh.renderOrder = 3; if (mat === '#glass' || mat === '#frost' || mat === '#reeded' || mat === '#winglass') mesh.renderOrder = 5;
        group.add(mesh); meshes.push(mesh);
      }
      for (const o of this.objs) group.add(o);
      return meshes;
    }
  }
  return { Builder, cbox, cyl, sph, lathe, tube, torus, plane, extrude, suv, merge, sp, aoTex };
})();
