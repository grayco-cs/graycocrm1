/* The live view: renderer, light, camera (orbit + walk), picking, cross-fades, quality levels. */
const Engine = (function () {
  const V3 = THREE.Vector3, BUILD = { kitchen: (B, S) => Kitchen.build(B, S), bath: (B, S) => Bath.build(B, S), outdoor: (B, S) => Outdoor.build(B, S) };
  let renderer, scene, camera, composer, gtao, bloom, canvas, Q = 'mid', post = false, ok = false;
  let group = null, B = null, meshes = [], space = null, sel = null, fades = [], overlays = [], mirrors = [], glows = [], plights = [], rects = [];
  let sun, down, hemi, env = {}, eve = 0, dirty = true, W = 2, H = 2, tween = null, last = 0, frames = 0, slow = 0, pr = 1, alive = true, veilEl = null, visible = true;
  const cam = { pos: new V3(0, 1.6, 6), tgt: new V3(0, 1.1, 0), mode: 'orbit' }, keys = {}, ray = new THREE.Raycaster(), listeners = {};
  const emit = (n, a) => (listeners[n] || []).forEach((f) => f(a));
  function detect() {
    let p = null; try { p = new URLSearchParams(location.search).get('q'); } catch (e) { /* */ }
    const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'), r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const sw = /swiftshader|llvmpipe|software/i.test(r), mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820), mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    if (p) return p; if (sw) return 'low'; if (mobile) return (mem >= 6 || cores >= 6) ? 'mid' : 'low'; return (cores >= 8 && mem >= 8) ? 'high' : 'mid';
  }
  function loadHDR(name) { return new Promise((res) => { new GCV.HDRLoader().load('assets/hdr/' + name + '.hdr', (t) => { t.mapping = THREE.EquirectangularReflectionMapping; res(t); }, undefined, () => res(null)); }); }
  function sunAzimuth(t) {
    try { const d = t.image.data, w = t.image.width, h = t.image.height, f = d instanceof Float32Array ? (i) => d[i] : (i) => THREE.DataUtils.fromHalfFloat(d[i]); let best = -1, bx = 0; for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, l = f(i) + f(i + 1) + f(i + 2); if (l > best) { best = l; bx = x; } } return (bx / w) * Math.PI * 2; } catch (e) { return 0; }
  }
  async function init(cv) {
    canvas = cv; Q = detect(); if (!Q) return false;
    post = Q === 'high'; Tex.hi = Q === 'high'; Tex.aniso = Q === 'low' ? 2 : 8;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !post, powerPreference: 'high-performance', preserveDrawingBuffer: false, alpha: false }); } catch (e) { return false; }
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    scene = new THREE.Scene(); scene.background = new THREE.Color(0xdfe5ea); camera = new THREE.PerspectiveCamera(42, 1, 0.08, 120);
    hemi = new THREE.HemisphereLight(0xffffff, 0xb89a78, 0.25); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0dc, 3); sun.castShadow = true; const sm = Q === 'high' ? 4096 : Q === 'mid' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5; sun.shadow.blurSamples = 16; scene.add(sun, sun.target);
    down = new THREE.DirectionalLight(0xffd9ae, 0); down.castShadow = true; down.shadow.mapSize.set(sm / 2, sm / 2); down.shadow.bias = -0.0005; down.shadow.normalBias = 0.03; down.shadow.radius = 14; down.shadow.blurSamples = 20; scene.add(down, down.target);
    if (Q !== 'low') GCV.RectAreaLightUniformsLib.init();
    if (post) { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new GCV.EffectComposer(renderer, rt); composer.addPass(new GCV.RenderPass(scene, camera));
      gtao = new GCV.GTAOPass(scene, camera, 4, 4); gtao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 1, scale: 1.5, samples: 24, screenSpaceRadius: false }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); gtao.blendIntensity = 1;
      const ro = gtao._renderOverride.bind(gtao); gtao._renderOverride = function () { const hid = []; scene.traverse((o) => { if ((o.isMesh || o.isSprite) && o.visible && (o.userData.noAO || o.isSprite || (o.material && (o.material.transparent || o.material.userData.special === '#glass' || o.material.userData.special === '#frost' || o.material.userData.special === '#reeded')))) { o.visible = false; hid.push(o); } }); ro.apply(null, arguments); hid.forEach((o) => { o.visible = true; }); };
      if (/ao=1/.test(location.search)) gtao.output = 5; composer.addPass(gtao); bloom = new GCV.UnrealBloomPass(new THREE.Vector2(4, 4), 0.12, 0.5, 0.92); composer.addPass(bloom); composer.addPass(new GCV.OutputPass()); }
    const pm = new THREE.PMREMGenerator(renderer), [a, b, c, d] = await Promise.all([loadHDR('lythwood_room'), loadHDR('residential_garden'), loadHDR('kloofendal_48d_partly_cloudy_puresky'), loadHDR('qwantani_dusk_2_puresky'), Props.load()]);
    const P = (t) => t ? pm.fromEquirectangular(t).texture : null;
    env = { room: P(a), garden: b, sky: c, skyE: P(c), dusk: d, duskE: P(d), skyAz: c ? sunAzimuth(c) : 0, gardenAz: b ? sunAzimuth(b) : 0 }; if (a) a.dispose(); pm.dispose();
    Mat.onload = () => { dirty = true; if (renderer) renderer.shadowMap.needsUpdate = true; };
    bind(); ok = true; resize(); requestAnimationFrame(loop); return true;
  }
  function resize() {
    if (!renderer) return; const r = canvas.parentElement.getBoundingClientRect(); W = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height));
    const dpr = window.devicePixelRatio || 1; pr = Q === 'high' ? Math.min(dpr, 2) : Q === 'mid' ? Math.min(dpr, 1.6) : Math.min(dpr, 1.1); if (slow > 1) pr = Math.max(0.75, pr * 0.75);
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false); if (composer) { composer.setPixelRatio(pr); composer.setSize(W, H); }
    camera.aspect = W / H; camera.fov = cam.mode === 'walk' ? 68 : (W < H ? 58 : 37); camera.updateProjectionMatrix(); dirty = true;
  }
  function resolve(name) { if (name[0] === '@') return Mat.get(Cat.slot(space, sel, name.slice(1))); if (name[0] === '#') return Kit.sp(name); return Mat.get(name); }
  function clear() {
    if (!group) return; fades.forEach((f) => f.kill()); fades = []; overlays.forEach((o) => o.kill()); overlays = [];
    meshes.forEach((o) => { if (o.geometry) o.geometry.dispose(); });
    mirrors.forEach((m) => { if (m.getRenderTarget) m.getRenderTarget().dispose(); }); scene.remove(group); plights.forEach((l) => scene.remove(l)); rects.forEach((l) => scene.remove(l)); group = null; meshes = []; mirrors = []; glows = []; plights = []; rects = [];
  }
  function mirrorGeo(m) {
    if (m.shape === 'round') return new THREE.CircleGeometry(m.w / 2, 64); const s = new THREE.Shape(), w = m.w / 2, h = m.h / 2;
    if (m.shape === 'arch') { s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h - w); s.absarc(0, h - w, w, 0, Math.PI, false); s.lineTo(-w, -h); }
    else if (m.shape === 'pill') { s.moveTo(-w, -h + w); s.absarc(0, -h + w, w, Math.PI, 0, false); s.lineTo(w, h - w); s.absarc(0, h - w, w, 0, Math.PI, false); s.lineTo(-w, -h + w); }
    else { const r = 0.012; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); }
    return new THREE.ShapeGeometry(s, 32);
  }
  function build(sp, s) {
    clear(); space = sp; sel = s; B = new Kit.Builder(); BUILD[sp](B, s); group = new THREE.Group(); meshes = B.finish(group, resolve);
    for (const p of (B.props || [])) { const o = Props.inst(p.id); o.applyMatrix4(p.m); group.add(o); }
    for (const m of B.mirrors) { const g = mirrorGeo(m); let o; if (Q === 'low') o = new THREE.Mesh(g, Kit.sp('#mirror')); else { const res = Q === 'high' ? 1024 : 512; o = new GCV.Reflector(g, { textureWidth: res, textureHeight: res, clipBias: 0.003, color: 0xc9cdcd, multisample: 4 }); o.userData.noAO = true; } o.position.copy(m.pos); o.quaternion.copy(m.quat); o.userData.part = 'mirror'; group.add(o); meshes.push(o); mirrors.push(o); }
    for (const g of B.glows) { const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: Kit.aoTex().glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp2.position.copy(g.pos); sp2.scale.setScalar(g.s); sp2.userData.k = g.k; group.add(sp2); glows.push(sp2); }
    const ls = B.lights.slice().sort((a, b) => b.power - a.power).slice(0, Q === 'low' ? 3 : 7); for (const l of ls) { const p = new THREE.PointLight(l.color, 0, l.dist, 2); p.position.copy(l.pos); p.userData.power = l.power; scene.add(p); plights.push(p); }
    if (Q !== 'low') for (const w of (B.wins || [])) { const r = new THREE.RectAreaLight(0xeaf2ff, 5, w.w, w.h); r.position.copy(w.pos); r.lookAt(w.dir); scene.add(r); rects.push(r); }
    for (const m of meshes) if (m.userData.mat === '#ao' || m.userData.mat === '#aolin') m.visible = true;
    if (B.size) for (const m of meshes) if (m.geometry && !m.isReflector) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); if (m.geometry.boundingBox.min.y > B.size[2] - 0.012) m.castShadow = false; }
    scene.add(group); group.updateMatrixWorld(true); rig(); dirty = true;
  }
  function rig() {
    if (!B) return; const t = eve, out = space === 'outdoor', sz = B.size || [6, 6, 3], k = (a, b) => a + (b - a) * t;
    const from = B.sun ? B.sun.from : new V3(-6, 9, 5), to = B.sun ? B.sun.to : new V3(0, 0, 0);
    sun.position.copy(from); sun.target.position.copy(to); const r = Math.max(sz[0], sz[1]) * (out ? 1.25 : 0.85), sc = sun.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.5; sc.far = from.distanceTo(to) + r * 2.2; sc.updateProjectionMatrix();
    sun.intensity = (out ? 3.6 : 4.2) * Math.pow(1 - t, 1.6); sun.color.set(t > 0.3 ? 0xffc890 : 0xfff0dc); sun.castShadow = t < 0.7;
    if (out) { down.position.set(to.x * 0.2 + 0.4, sz[2] + 6, to.z * 0.2 + 0.6); down.target.position.set(0, 0, 0); } else { down.position.set(0.03, sz[2] - 0.02, 0.05); down.target.position.set(0, 0, 0); } const dc = down.shadow.camera; dc.left = -r; dc.right = r; dc.top = r; dc.bottom = -r; dc.near = out ? 0.5 : 0.01; dc.far = sz[2] + 9; dc.updateProjectionMatrix(); down.intensity = out ? 0.5 * t : k(0.22, 0.3); down.color.set(t > 0.4 ? 0xffd9ae : 0xfff6ea); down.castShadow = Q !== 'low' ? !out || t > 0.5 : t > 0.5;
    hemi.intensity = k(out ? 0.35 : 0.32, 0.05); hemi.color.set(t > 0.5 ? 0x6f7fa0 : 0xffffff);
    const dayBg = out ? env.sky : env.garden, night = t > 0.5; scene.background = (night ? env.dusk : dayBg) || new THREE.Color(night ? 0x1c2430 : 0xdfe5ea); scene.backgroundIntensity = night ? k(1.3, 0.35) : out ? k(1.1, 0.5) : k(2.4, 0.6); scene.backgroundBlurriness = out ? 0 : 0.035;
    scene.environment = out ? (night ? env.duskE : env.skyE) : env.room; scene.environmentIntensity = out ? (night ? 0.55 : 0.8) : k(0.5, 0.2);
    const az = Math.atan2(from.x - to.x, from.z - to.z), rot = out ? az - env.skyAz + Math.PI / 2 : az - env.gardenAz + Math.PI / 2; scene.backgroundRotation.set(0, night ? 1 : rot, 0); scene.environmentRotation.set(0, out ? (night ? 1 : rot) : 0.6, 0);
    rects.forEach((l) => { l.intensity = k(out ? 0 : 3.2, 0.5); l.color.set(night ? 0x6f86b8 : 0xeaf2ff); });
    plights.forEach((l) => { l.intensity = l.userData.power * 1.6 * t; });
    Kit.sp('#bulb').emissiveIntensity = k(0.35, 2.4); Kit.sp('#opal').emissiveIntensity = k(0.12, 1.3); Kit.sp('#wash').opacity = t * 0.22; glows.forEach((g) => { g.material.opacity = t * 0.16 * g.userData.k; });
    renderer.toneMappingExposure = k(out ? 0.95 : 0.8, 0.86); if (bloom) bloom.strength = k(0.08, 0.16);
    (B.fxEve || []).forEach((f) => f(t)); renderer.shadowMap.needsUpdate = true; dirty = true;
  }
  function homePose() {
    const v = B.views.find((x) => x.id === 'room'), sz = B.size, portrait = W < H; const pos = v.pos.clone(), tgt = v.tgt.clone();
    if (space !== 'outdoor') { const hf = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), need = (sz[0] * (portrait ? 0.34 : 0.56)) / Math.tan(hf / 2); pos.set(portrait ? 0 : sz[0] * 0.27, portrait ? 1.5 : 1.37, sz[1] / 2 + Math.min(7.5, Math.max(1.6, need - sz[1] * 0.42))); tgt.set(portrait ? 0 : -sz[0] * 0.1, portrait ? 0.95 : 1.12, -sz[1] / 2 + 0.6); }
    else if (portrait) pos.sub(tgt).multiplyScalar(1.25).add(tgt);
    return { pos, tgt };
  }
  function setPose(p, t) { cam.pos.copy(p); cam.tgt.copy(t); dirty = true; }
  function glide(p, t, ms, done) { if (REDUCED || !ms) { setPose(p, t); if (done) done(); return; } tween = { p0: cam.pos.clone(), t0: cam.tgt.clone(), p1: p.clone(), t1: t.clone(), s: performance.now(), ms, done }; dirty = true; }
  function goView(id) { const v = id === 'room' ? homePose() : B.views.find((x) => x.id === id); if (!v) return; if (cam.mode === 'walk') { const p = free(v.pos.clone()); p.y = 1.6; glide(p, v.tgt, 1100); } else glide(v.pos, v.tgt, 1100); }
  function partBox(part) { const b = new THREE.Box3(); let any = false; for (const m of meshes) if (m.userData.part === part) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); any = true; } return any ? b : null; }
  function focus(part) {
    const b = partBox(part); if (!b || cam.mode === 'walk') return; const c = b.getCenter(new V3()), s = b.getSize(new V3()), big = Math.max(s.x, s.y, s.z), h = homePose();
    if (big > Math.max(B.size[0], B.size[1]) * 0.8) { glide(h.pos, h.tgt, 800); return; }
    const dir = h.pos.clone().sub(h.tgt).normalize(), dist = Math.min(h.pos.distanceTo(h.tgt), Math.max(2.4, big * 2.1 + 1.4)), side = new V3(c.x * 0.35, 0.25, 0); c.y = Math.max(0.7, Math.min(c.y, 1.7));
    const p = c.clone().add(dir.multiplyScalar(dist)).add(side); p.y = Math.max(1.2, p.y); glide(p, c, 900);
  }
  function free(p) {
    const bd = B.bounds || [-50, 50, -50, 50]; p.x = clamp(p.x, bd[0], bd[1]); p.z = clamp(p.z, bd[2], bd[3]); const m = 0.28;
    for (const k of B.blocks) if (p.x > k[0] - m && p.x < k[1] + m && p.z > k[2] - m && p.z < k[3] + m) { const dl = p.x - (k[0] - m), dr = (k[1] + m) - p.x, db = p.z - (k[2] - m), df = (k[3] + m) - p.z, mn = Math.min(dl, dr, db, df); if (mn === dl) p.x = k[0] - m; else if (mn === dr) p.x = k[1] + m; else if (mn === db) p.z = k[2] - m; else p.z = k[3] + m; }
    p.x = clamp(p.x, bd[0], bd[1]); p.z = clamp(p.z, bd[2], bd[3]); return p;
  }
  function setMode(m) {
    if (m === cam.mode) return; cam.mode = m; resize();
    if (m === 'walk') { const st = free(new V3(0, 1.6, (B.bounds ? B.bounds[3] : 2) - 0.2)); st.y = 1.6; glide(st, new V3(0, 1.25, B.bounds ? B.bounds[2] : -2), 1000); }
    else { const h = homePose(); glide(h.pos, h.tgt, 1000); } emit('mode', m);
  }
  function walkTo(pt) { const p = cam.pos.clone(), d = new V3(pt.x - p.x, 0, pt.z - p.z), n = Math.ceil(d.length() / 0.1); let q = p.clone(); for (let i = 1; i <= n; i++) { const c = p.clone().addScaledVector(d, i / n), f = free(c.clone()); if (f.distanceTo(c) > 0.02) { q = f; break; } q = c; } q.y = 1.6; const fwd = cam.tgt.clone().sub(cam.pos); glide(q, q.clone().add(fwd), Math.min(1600, 350 + p.distanceTo(q) * 380)); }
  function bind() {
    let moved = 0, pinch = 0; const pts = new Map();
    const xy = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* */ } pts.set(e.pointerId, xy(e)); moved = 0; tween = null; if (pts.size === 2) { const a = [...pts.values()]; pinch = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } emit('touch'); });
    canvas.addEventListener('pointermove', (e) => {
      const p = xy(e); if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') emit('hover', pick(p[0], p[1])); return; } const o = pts.get(e.pointerId), dx = p[0] - o[0], dy = p[1] - o[1]; pts.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch) dolly(pinch / d); pinch = d; return; }
      if (moved < 4) return;
      if (cam.mode === 'walk') { const s = new THREE.Spherical().setFromVector3(cam.tgt.clone().sub(cam.pos)); s.theta += dx * 0.0045; s.phi = clamp(s.phi + dy * 0.0035, 0.5, 2.5); cam.tgt.copy(cam.pos).add(new V3().setFromSpherical(s)); }
      else { const s = new THREE.Spherical().setFromVector3(cam.pos.clone().sub(cam.tgt)); s.theta -= dx * 0.005; s.phi = clamp(s.phi - dy * 0.004, 0.25, space === 'outdoor' ? 1.52 : 1.62); cam.pos.copy(cam.tgt).add(new V3().setFromSpherical(s)); }
      dirty = true;
    });
    canvas.addEventListener('pointerup', (e) => { const had = pts.has(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (!had || moved > 8 || pts.size) return; const p = xy(e), hit = pick(p[0], p[1], true); if (cam.mode === 'walk' && hit && hit.part === 'floor' && hit.point) { walkTo(hit.point); return; } emit('pick', hit ? hit.part : null); });
    canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); });
    canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !canvas.closest('.is-designing')) return; e.preventDefault(); dolly(e.deltaY > 0 ? 1.08 : 0.926); }, { passive: false });
    canvas.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; if (/^(arrow|[wasd]$)/i.test(e.key)) { e.preventDefault(); dirty = true; } });
    canvas.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; }); canvas.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    window.addEventListener('resize', resize); if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); alive = false; emit('lost'); });
  }
  function dolly(f) { tween = null; if (cam.mode === 'walk') { const fwd = cam.tgt.clone().sub(cam.pos).setY(0).normalize(), p = free(cam.pos.clone().addScaledVector(fwd, (1 - f) * 4)); p.y = 1.6; const d = p.clone().sub(cam.pos); cam.pos.add(d); cam.tgt.add(d); } else { const off = cam.pos.clone().sub(cam.tgt), l = clamp(off.length() * f, 0.9, space === 'outdoor' ? 26 : 13); cam.pos.copy(cam.tgt).add(off.setLength(l)); } dirty = true; }
  function keyMove(dt) {
    const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), turn = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0); if (!f && !r && !turn) return false; tween = null;
    if (cam.mode === 'walk') { const fwd = cam.tgt.clone().sub(cam.pos), flat = fwd.clone().setY(0).normalize(), right = new V3(-flat.z, 0, flat.x), p = free(cam.pos.clone().addScaledVector(flat, f * dt * 1.7).addScaledVector(right, r * dt * 1.4)); p.y = 1.6; if (turn) fwd.applyAxisAngle(new V3(0, 1, 0), -turn * dt * 1.5); cam.pos.copy(p); cam.tgt.copy(p).add(fwd); }
    else { const s = new THREE.Spherical().setFromVector3(cam.pos.clone().sub(cam.tgt)); s.theta += (turn + r) * dt * 0.9; s.radius = clamp(s.radius * (1 - f * dt * 0.8), 0.9, 26); cam.pos.copy(cam.tgt).add(new V3().setFromSpherical(s)); }
    return true;
  }
  function pick(x, y, full) {
    if (!group) return null; ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), camera); const hits = ray.intersectObjects(meshes, false);
    for (const h of hits) { if (!h.object.visible) continue; const p = h.object.userData.part; if (p) return full ? { part: p, point: h.point } : p; const mt = h.object.userData.mat || ''; if (mt === '#ao' || mt === '#aolin' || mt === '#wash' || mt === '#winglass') continue; return null; } return null;
  }
  function fadeFrom(mesh, old, ms) {
    const m = old.clone(); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; const c = new THREE.Mesh(mesh.geometry, m); c.renderOrder = 4; c.userData.noAO = true; group.add(c);
    const f = { s: performance.now(), step(now) { const t = clamp((now - f.s) / ms, 0, 1); m.opacity = 1 - easeOut(t); return t >= 1; }, kill() { if (c.parent) c.parent.remove(c); m.dispose(); } }; fades.push(f);
  }
  let applySeq = 0;
  async function apply(s, quick) {
    sel = s; const seq = ++applySeq, todo = []; for (const m of meshes) { const n = m.userData.mat; if (!n || n[0] !== '@') continue; const nm = resolve(n); if (nm !== m.material) todo.push([m, nm]); }
    if (!todo.length) return; await Promise.race([Mat.ready(), new Promise((r) => setTimeout(r, 2500))]); if (seq !== applySeq) return;
    for (const [m, nm] of todo) { if (m.material === nm || !m.parent) continue; if (!REDUCED && !quick) fadeFrom(m, m.material, 420); m.material = nm; } renderer.shadowMap.needsUpdate = true; dirty = true;
  }
  function veil() { if (!veilEl || !renderer || REDUCED) return; try { draw(); veilEl.src = canvas.toDataURL('image/jpeg', 0.82); veilEl.style.transition = 'none'; veilEl.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { veilEl.style.transition = 'opacity .45s ease'; veilEl.style.opacity = '0'; })); } catch (e) { /* */ } }
  function show(sp, s, o) { o = o || {}; const keep = o.keep && sp === space && group; if (group && !o.noveil) veil(); build(sp, s); if (!keep) { cam.mode = 'orbit'; resize(); const h = homePose(); setPose(h.pos, h.tgt); emit('mode', 'orbit'); } else if (cam.mode === 'walk') { const p = free(cam.pos.clone()); p.y = 1.6; const d = p.clone().sub(cam.pos); cam.pos.add(d); cam.tgt.add(d); } dirty = true; emit('built', { note: B.note, views: B.views }); }
  function flash(part, strong) {
    overlays.forEach((o) => o.kill()); overlays = []; if (!part || !group) { dirty = true; return; }
    const mat = new THREE.MeshBasicMaterial({ color: 0xee5f1c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), list = [];
    for (const m of meshes) if (m.userData.part === part && !m.isReflector && m.userData.mat !== '#glass') { const c = new THREE.Mesh(m.geometry, mat); c.renderOrder = 6; c.userData.noAO = true; group.add(c); list.push(c); }
    const o = { s: performance.now(), strong, step(now) { const t = (now - o.s) / 900; mat.opacity = strong ? 0.26 * Math.sin(Math.min(1, t) * Math.PI) : 0.07; return strong && t >= 1; }, kill() { list.forEach((c) => c.parent && c.parent.remove(c)); mat.dispose(); } }; overlays.push(o); dirty = true;
  }
  function anchor(part) { const b = partBox(part); if (!b) return null; const c = b.getCenter(new V3()); c.project(camera); return { x: (c.x * 0.5 + 0.5) * W, y: (-c.y * 0.5 + 0.5) * H, behind: c.z > 1 }; }
  function aim() { // keep verticals straight: a level camera with the lens shifted, like an architecture photo
    camera.position.copy(cam.pos); const dx = cam.tgt.x - cam.pos.x, dz = cam.tgt.z - cam.pos.z, pitch = Math.atan2(cam.tgt.y - cam.pos.y, Math.hypot(dx, dz));
    if (cam.mode === 'orbit' && Math.abs(pitch) < 0.3 && space !== 'outdoor') { camera.lookAt(cam.tgt.x, cam.pos.y, cam.tgt.z); const sh = -Math.tan(pitch) / Math.tan(camera.fov * Math.PI / 360) * H / 2; camera.setViewOffset(W, H, 0, sh, W, H); }
    else { if (camera.view) camera.clearViewOffset(); camera.lookAt(cam.tgt); } camera.updateMatrixWorld();
  }
  function draw() { aim(); if (composer) composer.render(); else renderer.render(scene, camera); }
  function loop(now) {
    requestAnimationFrame(loop); if (!alive || !ok || tracing) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (tween) { const t = clamp((now - tween.s) / tween.ms, 0, 1), e = easeIO(t); cam.pos.lerpVectors(tween.p0, tween.p1, e); cam.tgt.lerpVectors(tween.t0, tween.t1, e); dirty = true; if (t >= 1) { const d = tween.done; tween = null; if (d) d(); emit('settled'); } }
    if (keyMove(dt)) dirty = true;
    if (fades.length) { fades = fades.filter((f) => { const d = f.step(now); if (d) f.kill(); return !d; }); dirty = true; }
    if (overlays.length) { overlays = overlays.filter((o) => { const d = o.step(now); if (d) o.kill(); return !d; }); if (overlays.some((o) => o.strong)) dirty = true; }
    if (B && B.fx && B.fx.length && !document.hidden && visible) { for (const f of B.fx) f(now / 1000); dirty = true; }
    if (!dirty || !group || !visible) return; dirty = false; const t0 = performance.now(); draw(); const ms = performance.now() - t0;
    frames++; if (ms > 55) slow += 0.02; if (frames % 120 === 0 && slow > 1 && pr > 0.8) resize();
  }
  /* ---------- photo quality: progressive path tracing of the same scene ---------- */
  let pt = null, tracing = false, traceStop = false;
  const soft = new Map();
  function softSky(t, max) { // the same capture with the sun disc capped, so the traced picture has no fireflies (the sun itself is a light)
    if (!t) return t; if (soft.has(t)) return soft.get(t); const d = t.image.data, half = !(d instanceof Float32Array), o = new Float32Array(d.length);
    for (let i = 0; i < d.length; i += 4) { let r = half ? THREE.DataUtils.fromHalfFloat(d[i]) : d[i], g = half ? THREE.DataUtils.fromHalfFloat(d[i + 1]) : d[i + 1], b = half ? THREE.DataUtils.fromHalfFloat(d[i + 2]) : d[i + 2]; const m = Math.max(r, g, b); if (m > max) { const k = max / m; r *= k; g *= k; b *= k; } o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 1; }
    const n = new THREE.DataTexture(o, t.image.width, t.image.height, THREE.RGBAFormat, THREE.FloatType); n.mapping = THREE.EquirectangularReflectionMapping; n.minFilter = n.magFilter = THREE.LinearFilter; n.wrapS = THREE.RepeatWrapping; n.needsUpdate = true; soft.set(t, n); return n;
  }
  async function trace(samples, onStep) {
    if (tracing || !group) return null; tracing = true; traceStop = false; const undo = [];
    const hide = (o) => { if (o.visible) { o.visible = false; undo.push(() => { o.visible = true; }); } };
    for (const m of meshes) { const mt = m.userData.mat || ''; if (mt === '#ao' || mt === '#aolin' || mt === '#wash' || mt === '#winglass') hide(m); }
    glows.forEach(hide); fades.forEach((f) => f.kill()); fades = []; overlays.forEach((o) => o.kill()); overlays = [];
    for (const m of mirrors) if (m.isReflector) { hide(m); const c = new THREE.Mesh(m.geometry, Kit.sp('#mirror')); c.position.copy(m.position); c.quaternion.copy(m.quaternion); group.add(c); undo.push(() => group.remove(c)); }
    const out = space === 'outdoor', night = eve > 0.5, keep = { env: scene.environment, ei: scene.environmentIntensity, bg: scene.background, bi: scene.backgroundIntensity, bb: scene.backgroundBlurriness, ex: renderer.toneMappingExposure, dn: down.intensity, hm: hemi.intensity, sn: sun.intensity, er: scene.environmentRotation.y, rl: rects.map((r) => r.intensity), pl: plights.map((p) => p.intensity) };
    const sky = softSky(night ? env.dusk : out ? env.sky : env.garden, out ? 30 : 6); scene.environment = sky; scene.background = sky; scene.environmentRotation.y = scene.backgroundRotation.y; scene.backgroundBlurriness = 0;
    scene.environmentIntensity = out ? (night ? 0.6 : 1) : (night ? 0.3 : 0.5); scene.backgroundIntensity = out ? 1 : (night ? 0.5 : 1.6); down.intensity = 0; hemi.intensity = 0; sun.intensity = out ? keep.sn : keep.sn * 1.3;
    rects.forEach((r) => { r.intensity = night ? 0.25 : 3.2; }); plights.forEach((p) => { p.intensity = p.userData.power * 22 * eve; }); renderer.toneMappingExposure = night ? 1.3 : 0.85; const QS = location.search; if (/noEm/.test(QS)) scene.traverse((o) => { if (o.material && o.material.emissive) { o.material.emissiveIntensity = 0; } }); if (/onlyW/.test(QS)) scene.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 1 }); }); if (/noR/.test(QS)) rects.forEach((r) => { r.intensity = night ? 0.25 : 3.2; }); if (/noS/.test(QS)) sun.intensity = 0; if (/noE/.test(QS)) scene.environmentIntensity = 0;
    try {
      if (!pt) { pt = new GCV.WebGLPathTracer(renderer); pt.bounces = 6; pt.filterGlossyFactor = 1; pt.renderScale = 1; pt.tiles.set(2, 2); pt.dynamicLowRes = false; pt.fadeDuration = 0; pt.renderDelay = 0; pt.minSamples = 1; pt.rasterizeScene = false; if (pt.textureSize) pt.textureSize.set(1024, 1024); try { const rt = /rand=(\d)/.exec(location.search); pt._pathTracer.material.setDefine('RANDOM_TYPE', rt ? +rt[1] : 0); } catch (e) { /* keeps its own sampler */ } }
      aim(); scene.updateMatrixWorld(true); { const bq = /b=(\d+)/.exec(location.search); if (bq) pt.bounces = +bq[1]; } pt.setScene(scene, camera);
      const total = samples || 64; let lastUi = 0;
      while (pt.samples < total && !traceStop) { pt.renderSample(); const now = performance.now(); if (now - lastUi > 400) { lastUi = now; if (onStep) onStep(pt.samples, total); await new Promise((r) => setTimeout(r, 0)); } }
    } catch (e) { console.error('trace failed: ' + (e && e.message)); traceStop = true; }
    let url = null; try { if (!traceStop) url = canvas.toDataURL('image/png'); } catch (e) { /* */ }
    undo.forEach((f) => f()); scene.environment = keep.env; scene.environmentIntensity = keep.ei; scene.background = keep.bg; scene.backgroundIntensity = keep.bi; scene.backgroundBlurriness = keep.bb; renderer.toneMappingExposure = keep.ex; down.intensity = keep.dn; hemi.intensity = keep.hm; sun.intensity = keep.sn; scene.environmentRotation.y = keep.er; rects.forEach((r, i) => { r.intensity = keep.rl[i]; }); plights.forEach((p, i) => { p.intensity = keep.pl[i]; });
    tracing = false; if (traceStop) { renderer.setRenderTarget(null); dirty = true; } return url;
  }
  /* ---------- hand the room to the offline renderer (tools/render.mjs): geometry, materials, camera and lights ---------- */
  function exportScene() {
    aim(); const root = new THREE.Group(), skip = { '#ao': 1, '#aolin': 1, '#wash': 1, '#winglass': 1 }; group.updateMatrixWorld(true);
    group.traverse((o) => { if (!o.isMesh || o.isSprite || !o.visible) return; const mt = o.userData.mat || ''; if (skip[mt]) return; let c;
      if (o.isReflector) { c = new THREE.Mesh(o.geometry, Kit.sp('#mirror')); c.name = 'mirror|#mirror'; } else { c = new THREE.Mesh(o.geometry, o.material); c.name = (o.userData.part || 'prop') + '|' + (mt || 'model'); }
      c.matrix.copy(o.matrixWorld); c.matrix.decompose(c.position, c.quaternion, c.scale); root.add(c); });
    const dir = new V3(); camera.getWorldDirection(dir); const v = camera.view, meta = { space, eve, size: B.size, cam: { pos: cam.pos.toArray(), dir: dir.toArray(), fov: camera.fov, aspect: camera.aspect, shiftY: v && v.enabled ? v.offsetY / H : 0, focus: cam.pos.distanceTo(cam.tgt) * 0.7 },
      sun: B.sun ? { from: B.sun.from.toArray(), to: B.sun.to.toArray() } : null, wins: (B.wins || []).map((w) => ({ pos: w.pos.toArray(), dir: w.dir.toArray(), w: w.w, h: w.h })), lights: B.lights.map((l) => ({ pos: l.pos.toArray(), power: l.power, color: l.color })), bgRot: scene.backgroundRotation.y };
    return new Promise((res, rej) => new GCV.GLTFExporter().parse(root, (buf) => res({ meta, blob: new Blob([buf], { type: 'model/gltf-binary' }) }), rej, { binary: true, maxTextureSize: 2048 }));
  }
  function snapshot(w, h, type) { const ow = W, oh = H; W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); if (composer) { composer.setPixelRatio(1); composer.setSize(w, h); } camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); const url = canvas.toDataURL(type || 'image/jpeg', 0.9); W = ow; H = oh; resize(); draw(); return url; }
  return { exportScene, trace, stopTrace() { traceStop = true; }, get tracing() { return tracing; }, init, show, apply, rig, flash, focus, goView, setMode, snapshot, pick, anchor, resize, dolly, draw, cam,
    setEve(t) { eve = clamp(t, 0, 1); rig(); }, get eve() { return eve; }, get quality() { return Q; }, get mode() { return cam.mode; }, get views() { return B ? B.views : []; }, get space() { return space; }, get note() { return B ? B.note : ''; },
    on(n, f) { (listeners[n] = listeners[n] || []).push(f); }, invalidate() { dirty = true; }, setVeil(el) { veilEl = el; }, setVisible(v) { visible = v; if (v) dirty = true; },
    home() { const h = homePose(); glide(h.pos, h.tgt, 900); }, stats() { const i = renderer.info; return { tris: i.render.triangles, calls: i.render.calls, tex: i.memory.textures, geo: i.memory.geometries, q: Q, pr }; }, ready: () => Mat.ready(), _s: () => ({ scene, sun, down, hemi, rects, renderer }), _dbg(x, y) { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), camera); return ray.intersectObjects(scene.children, true).slice(0, 4).map((h) => [h.object.type, h.object.userData.part, h.object.userData.mat, +h.distance.toFixed(2), h.point.toArray().map((v) => +v.toFixed(2))]); } };
})();
