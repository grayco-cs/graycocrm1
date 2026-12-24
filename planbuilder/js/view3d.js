// PlanBuilder 3D view: builds a Three.js scene from the project (walls with real openings,
// floors, doors, windows, placed products, roofs) and lets you orbit, walk and pick.
// Plan (x, y) maps to 3D (x, z); height is 3D y. 1 unit = 1 foot.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { surfaceKind, surfaceSpec, surfaceCanvas } from './surfaces.js';
import { wallLength, wallPieces, wallHeight, wallOpenings, pointInPoly, roofTriangles, bbox, lerp, projectOnSeg, polyArea, centroid, ridgeAxis as ridgeAxisOf, insetPoly } from './geom.js';
import { findProduct } from './catalog.js';
import { FLOOR_DEPTH, wallsAtPoint } from './model.js';
import { StudioScene } from './studio3d.js';
import { buildFixture, fixtureKind, porcelain, roundedBox, sweepRoundedBoxes } from './fixtures3d.js';
import { buildRoomFix, mergeGroup, tileMat as roomTile } from './roomfix3d.js';   // patch ROOMDESIGN
import { paintOn } from './accent.js';   // patch ROOMDESIGN: one wall in its own color
import { outdoorMat, buildOutdoor, buildOutdoorOpening, finishOutdoor, doorGround } from './outdoor3d.js';
import { garagesOf, stepsOf, garageDrop, slabBoxes, lowerHeads } from './outdoor-core.js';   // patch OUTDOOR
import { opensUp } from './room-core.js';
import { buildStorefront, buildSite, buildRTUs, contactShadow, floorAO, noisyBall } from './dress3d.js';
import { frontOf } from './dress.js';
import { applyLayers } from './layers.js';
import { LOOK } from './look.js';
import { FINISHES } from './roomparts.js';

// How much the device can draw: 'high' (desktop GPU) or 'low' (phones, tablets, software rendering).
// localStorage pb.quality = 'high' / 'low' overrides.
function detectQuality(renderer) {
  try { const q = localStorage.getItem('pb.quality'); if (q === 'high' || q === 'low') return q; } catch (e) { /* storage blocked */ }
  let gpu = '';
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { /* ignore */ }
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  if (/SwiftShader|llvmpipe|Software|Mali-4|Adreno \(TM\) [345]\d\d|PowerVR SGX/i.test(gpu)) return 'low';
  if (mobile || (navigator.hardwareConcurrency || 8) <= 4) return 'low';
  return 'high';
}

function shade(hex, k) {
  const n = parseInt(String(hex).replace('#', ''), 16); if (!isFinite(n)) return hex;
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}

// A box with softly rounded edges (radius clamped to fit), so nothing in the model looks blocky.
function RB(w, h, d, r = 0.07) {
  const m = Math.min(w, h, d) / 2 - 0.002;
  const rr = Math.max(0.001, Math.min(r, m));
  return rr < 0.012 ? new THREE.BoxGeometry(w, h, d) : roundedBox(w, h, d, 3, rr);   // shared per size (fixtures3d.js)
}

export class View3D {
  constructor(container, app) {
    this.el = container; this.app = app;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.debug.checkShaderErrors = false;   // pbfix: no blocking read-back of every shader's log (it made the first 3D / Studio draw wait for each compile)
    this.quality = detectQuality(this.renderer);
    this.fullRatio = Math.min(this.quality === 'low' ? 1.5 : 2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.fullRatio);
    this.renderer.shadowMap.enabled = true;
    // Shadows are redrawn only when the model changes, not when the camera moves.
    this.renderer.shadowMap.autoUpdate = false; this._shadowDirty = true;
    this.renderer.shadowMap.type = this.quality === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    try { this._aoWanted = this.quality === 'high' && localStorage.getItem('pb.ao') !== '0'; } catch (e) { this._aoWanted = this.quality === 'high'; }
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    // soft image-based light (reflections on glass, counters, metal) from a studio room
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.55;
    this._sky();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 5000);
    this.camera.position.set(60, 50, 80);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('change', () => this._cameraMoved());
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.texCache = new Map();
    this.matCache = new Map();
    let present = false; try { present = localStorage.getItem('pb.present') === '1'; } catch (e) { /* storage blocked */ }
    this.opts = { showRoof: true, upTo: -1, cutaway: false, ceilings: false, phaseView: 'after', highlightNew: false, damage: false, holo: false, spin: false, studio: false, present };
    this._lights();
    this._ground();
    this._applyLook();
    this.ray = new THREE.Raycaster();
    this.renderer.domElement.addEventListener('pointerdown', e => this._pDown(e));
    this.renderer.domElement.addEventListener('pointermove', e => this._pMove(e));
    this.renderer.domElement.addEventListener('pointerup', e => this._pUp(e));
    this.renderer.domElement.addEventListener('dblclick', e => { if (this.walk || this._anim) return; const h = this._hits(e)[0]; if (h) this.focusOn(h.object.userData.pick); });
    this.roomLight = new THREE.PointLight(0xffe6c2, 0, 45, 1.4); this.roomLight.castShadow = false; this.scene.add(this.roomLight);
    this.walk = null;
    this._keys = new Set();
    window.addEventListener('keydown', e => { if (this.walk && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) this._keys.add(e.code); });
    window.addEventListener('keyup', e => this._keys.delete(e.code));
    this.resize();
    const loop = () => { requestAnimationFrame(loop); if (!this.visible) return; if (this.walk) this._walkStep(); if (this.controls.enabled) this.controls.update(); };
    loop();
  }

  // Gradient sky dome and distance haze.
  _sky() {
    const geo = new THREE.SphereGeometry(2400, 32, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#5d8fd6') }, mid: { value: new THREE.Color('#cfe0f2') }, bottom: { value: new THREE.Color('#e9eef2') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : mix(mid, bottom, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }',
    });
    this.sky = new THREE.Mesh(geo, this.skyMat); this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog('#d9e4ee', 260, 1400);
  }
  _lights() {
    this.hemi = new THREE.HemisphereLight(0xeaf2ff, 0x5b6450, 0.85); this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff3e2, 2.6);
    sun.position.set(-80, 140, 60);
    sun.castShadow = true;
    const sm = this.quality === 'low' ? 1024 : 2048;
    sun.shadow.mapSize.set(sm, sm); sun.shadow.radius = 3;
    const sc = sun.shadow.camera; sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 500;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
    this.sun = sun; this.scene.add(sun); this.scene.add(sun.target);
  }
  _ground() {
    const gt = new THREE.CanvasTexture(surfaceCanvas('grass', '#5f7d45', 'ground'));
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(2000 / 6, 2000 / 6); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
    /* patch PBSIMPLE: a round lawn that fades into the sky (it was a square whose corner stood out against it) */
    const gg = new THREE.RingGeometry(0.01, 1000, 48, 12), gp = gg.attributes.position, gu = gg.attributes.uv, gc = new Float32Array(gp.count * 4);
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), d = Math.hypot(x, y); gu.setXY(i, x / 2000 + 0.5, y / 2000 + 0.5); gc.set([1, 1, 1, 1 - Math.min(1, Math.max(0, (d - 160) / 760))], i * 4); }
    gg.setAttribute('color', new THREE.BufferAttribute(gc, 4));
    const g = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: '#ffffff', map: gt, roughness: 1, vertexColors: true, transparent: true, fog: false })); g.renderOrder = -1;
    g.rotation.x = -Math.PI / 2; g.position.y = -FLOOR_DEPTH - 0.02; g.receiveShadow = true; g.userData.ground = true;
    this.ground = g; this.scene.add(g);
    const grid = new THREE.GridHelper(600, 120, 0x39e1ff, 0x1d5f8f); grid.position.y = -FLOOR_DEPTH - 0.01; grid.material.transparent = true; grid.material.opacity = 0.0;
    this.grid = grid; this.scene.add(grid);
    // the editing stage: dark floor with a fine blueprint grid
    const dg = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.95, metalness: 0 })); dg.renderOrder = -1;
    /* patch PBSIMPLE: the everyday 3D: a plain green ground and the sky. No grass picture, no shadows on it, no street or trees: those doubled the time to open. They are in the pictures and behind "Yard and street" */
    this._groundDark = dg.material; this._groundPlain = new THREE.MeshBasicMaterial({ color: '#93b068', vertexColors: true, transparent: true, fog: false, toneMapped: false });
    dg.rotation.x = -Math.PI / 2; dg.position.y = -FLOOR_DEPTH - 0.02; dg.receiveShadow = true; dg.userData.ground = true;
    this.darkGround = dg; this.scene.add(dg);
    const eg = new THREE.GridHelper(400, 80, 0x19e6c1, 0x3a4652); eg.position.y = -FLOOR_DEPTH - 0.012; eg.material.transparent = true; eg.material.opacity = 0.55; eg.material.depthWrite = false;
    this.editGrid = eg; this.scene.add(eg);
  }

  // ---- looks: dark stage while editing, sky / lawn / haze for presenting ----
  // Present is used by the Present button, customer view, Turntable, Walk, and pictures (renditions, print, PNG).
  get realLook() { return !!(this.opts.present || this.opts.spin || this.walk || (this.app && this.app.customer) || this._presentShot); }
  setPresent(on, quiet) {
    this.opts.present = !!on;
    try { localStorage.setItem('pb.present', on ? '1' : '0'); } catch (e) { /* storage blocked */ }
    if (!quiet) this.rebuild();
  }
  _applyLook() {
    const studio = this.opts.studio, holo = this.opts.holo, real = this.realLook;
    const sky = !holo && (studio ? real && this.studio && this.studio.st.finished : real);
    const plain = !sky && !holo && !studio, out = sky || plain;
    this.sky.visible = out || holo;
    this.ground.visible = sky;
    this.darkGround.material = plain ? this._groundPlain : this._groundDark; this.darkGround.visible = plain;   // Studio's Finished look turns it on (studio3d)
    this.editGrid.visible = false;
    this.scene.background = out || holo ? null : new THREE.Color('#0b0d10');
    this.scene.fog.color.set(out ? '#d9e4ee' : holo ? '#06101f' : '#0b0d10');
    this.scene.fog.near = out ? 260 : 400; this.scene.fog.far = out ? 1400 : 1600;
    this.hemi.color.set(out ? 0xe4eefc : 0xe6ecf5); this.hemi.groundColor.set(out ? 0x4f5a44 : 0x3a3f46); this.hemi.intensity = out ? 0.62 : 0.85;
    this.sun.intensity = out ? 2.15 : 2.2; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = out ? 0.95 : 1.0;
    this.scene.environmentIntensity = studio ? 0.75 : out ? 0.55 : 0.7;
    return sky;
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const was = [Math.round(r.width * 4), Math.round(r.height * 4), this.renderer.getPixelRatio(), this.camera.uuid].join(); if (was === this._sized) return; this._sized = was;   /* patch PBSIMPLE: the same size: nothing to draw again */
    this.renderer.setSize(r.width, r.height, false);
    this.renderer.domElement.style.width = r.width + 'px'; this.renderer.domElement.style.height = r.height + 'px';
    if (this.camera.isOrthographicCamera) { const h = this.camera.userData.h || 40, a = r.width / r.height; Object.assign(this.camera, { left: -h * a, right: h * a, top: h, bottom: -h }); }
    else this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setSize(r.width, r.height); }
    if (this._aoComposer) this._aoComposer.setSize(r.width, r.height);
    this.render();
  }
  /* patch PBSIMPLE: several changes, one picture. Opening the 3D drew the whole house 8 times one after another */
  hold() { this._hold = (this._hold || 0) + 1; }
  /* The first 3D of a plan makes hundreds of shapes and pictures (cabinet fronts, tile, stone). They are kept and shared, so make them
     here one at a time with the page free in between; putting the house together after that takes a moment. */
  async _slices(jobs, ms = 40) { let t = performance.now(); for (const j of jobs) { try { j(); } catch (e) { /* the build itself says so */ } if (performance.now() - t > ms) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); } } }
  async warm() {
    const P = this.app.project; if (!P || this.opts.holo || this.opts.studio) return; const s = P.settings || {}, g = new THREE.Group(), seen = new Set(), jobs = [];
    const mat = (id, span, o) => { const k = id + '|' + (o && o.side || 0); if (id && !seen.has(k)) { seen.add(k); jobs.push(() => this.productMat(id, '#cccccc', span, o)); } };
    mat(s.exteriorFinishId, 4); (P.roofs || []).forEach(r => mat(r.materialId, 3, { side: THREE.DoubleSide })); if ((P.roofs || []).length) mat(s.exteriorFinishId, 4, { side: THREE.DoubleSide });
    P.levels.forEach(L => { L.rooms.forEach(r => mat(r.floorId, 2)); L.walls.forEach(w => mat(w.finishOut, 4)); L.items.forEach(it => jobs.push(() => this.buildItem(it, g, L))); });
    await this._slices(jobs); this._odL = this._odG = null;   /* the lamps are counted again by the real build */
  }
  /* the first time, the graphics card has to prepare every material. Let it do that beside the page, not with the page standing still */
  async ready(ms = 20000) { const tx = new Set(); this.root.traverse(o => { if (o.isMesh && o.visible) [].concat(o.material).forEach(m => { if (m && m.map && m.map.image) tx.add(m.map); }); }); if (this.renderer.initTexture) await this._slices([...tx].map(t => () => this.renderer.initTexture(t)));
    if (!this.renderer.compileAsync) return; this.scene.updateMatrixWorld(true); const all = this.scene.children, done = (() => { this.scene.children = all.filter(o => o.visible); try { return this.renderer.compileAsync(this.scene, this.camera); } finally { this.scene.children = all; } })();   /* only what is in the view, not the grass or the grids kept for later */
    try { await Promise.race([done, new Promise(r => setTimeout(r, ms))]); } catch (e) { /* then the first drawing does it */ } }
  release(draw = true) { this._hold = Math.max(0, (this._hold || 0) - 1); if (this._hold || !this._held) return; this._held = false; if (draw) this.render(); }
  render(cameraOnly) {
    if (!cameraOnly) this._shadowDirty = true;
    if (this._hold) { this._held = true; return; }
    if (this._camRaf) { cancelAnimationFrame(this._camRaf); this._camRaf = 0; }
    this.renderer.shadowMap.needsUpdate = this._shadowDirty; this._shadowDirty = false;
    if (this.opts.holo && this.composer) this.composer.render();
    else if (this._aoReady()) { this._aoPass.camera = this.camera; this._aoComposer.passes[0].camera = this.camera; this._aoComposer.render(); }
    else this.renderer.render(this.scene, this.camera);
    if (this._aoWanted && !this._aoComposer) this._aoSetup();
  }
  // Ambient occlusion (soft contact shading in corners, under counters, where walls meet floors): desktops only, and
  // only while the camera is still (orbiting draws without it, then it comes back sharp). Off on phones, tablets and
  // software rendering ('low' quality), in Holo, Studio, Walk, while building, and while a layer is see-through (AO
  // would shade what is behind the glassy pieces). localStorage pb.ao = '0' turns it off.
  _aoReady() {
    return !!this._aoComposer && !this._lowRes && !this.opts.holo && !this.opts.studio && !this.walk && !this._anim && !this._seeThrough && this.camera.isPerspectiveCamera;
  }
  async _aoSetup() {
    if (this._aoLoading) return; this._aoLoading = true;
    try {
      const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/GTAOPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
      const r = this.el.getBoundingClientRect();
      const c = new EffectComposer(this.renderer); c.setPixelRatio(this.renderer.getPixelRatio()); c.setSize(Math.max(2, r.width), Math.max(2, r.height));
      c.addPass(new RenderPass(this.scene, this.camera));
      const ao = new GTAOPass(this.scene, this.camera, Math.max(2, r.width), Math.max(2, r.height));
      ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });   // feet: a hand's reach into corners
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
      c.addPass(ao); c.addPass(new OutputPass());
      this._aoComposer = c; this._aoPass = ao;
      this.render(true);
    } catch (e) { console.warn('ambient occlusion off', e); this._aoWanted = false; }
  }
  // Orbit / zoom / pan: one draw per screen frame, at a lower resolution while moving, sharp again when it stops.
  _cameraMoved() {
    if (this._hold) { this._held = true; return; }
    clearTimeout(this._sharpT); this._sharpT = setTimeout(() => this._sharpen(), 220);
    if (this.fullRatio > 1 && !this._lowRes) { this._lowRes = true; this._setRatio(1); this.render(true); return; }   // resizing clears the canvas, so draw now
    if (this._camRaf) return;
    this._camRaf = requestAnimationFrame(() => { this._camRaf = 0; if (this.visible) this.render(true); });
  }
  _sharpen() { clearTimeout(this._sharpT); if (!this._lowRes) return; this._lowRes = false; this._setRatio(this.fullRatio); if (this.visible) this.render(true); }
  _setRatio(r) {
    this.renderer.setPixelRatio(r);
    if (this.composer) { const s = this.el.getBoundingClientRect(); this.composer.setPixelRatio(r); this.composer.setSize(s.width, s.height); }
    if (this._aoComposer) { const s = this.el.getBoundingClientRect(); this._aoComposer.setPixelRatio(r); this._aoComposer.setSize(s.width, s.height); }
  }
  // Glow for the Holo view (loaded the first time it is used).
  async _bloom() {
    if (this.composer) return;
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    const r = this.el.getBoundingClientRect();
    const c = new EffectComposer(this.renderer); c.setSize(r.width, r.height);
    c.addPass(new RenderPass(this.scene, this.camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(r.width, r.height), 0.9, 0.55, 0.05));
    c.addPass(new OutputPass());
    this.composer = c;
  }
  // Holo: a glowing wireframe-and-glass look on a dark blueprint background.
  async setHolo(on) {
    this.opts.holo = !!on;
    if (on) await this._bloom();
    this.skyMat.uniforms.top.value.set(on ? '#03060f' : '#5d8fd6'); this.skyMat.uniforms.mid.value.set(on ? '#081a33' : '#cfe0f2'); this.skyMat.uniforms.bottom.value.set(on ? '#050b18' : '#e9eef2');
    this.grid.material.opacity = on ? 0.35 : 0;
    this.rebuild();
  }
  _holoize() {
    const fill = this._holoFill || (this._holoFill = new THREE.MeshBasicMaterial({ color: '#0f3a6b', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    const line = this._holoLine || (this._holoLine = new THREE.LineBasicMaterial({ color: '#46e3ff', transparent: true, opacity: 0.85 }));
    const accent = this._holoAccent || (this._holoAccent = new THREE.LineBasicMaterial({ color: '#ffb547', transparent: true, opacity: 0.95 }));
    const meshes = []; this.root.traverse(o => { if (o.isMesh) meshes.push(o); });
    meshes.forEach(o => {
      const pk = o.userData.pick || {};
      o.material = fill; o.castShadow = false;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 30), pk.kind === 'item' || pk.kind === 'opening' ? accent : line);
      e.userData.pick = o.userData.pick; e.raycast = () => {};
      o.add(e);
    });
  }
  // Studio: dark stage, no sky or grass, systems drawn by StudioScene.
  setStudio(on) {
    this.opts.studio = !!on;
    if (!this.studio) this.studio = new StudioScene(this);
    if (on && this.opts.holo) { this.opts.holo = false; }
    this.grid.material.opacity = 0;
    if (!on) { this.renderer.clippingPlanes = []; if (this.ortho) this.setOrtho(false); }
    this.rebuild();
  }
  // Flat (orthographic) camera, for measured-looking views.
  setOrtho(on) {
    const persp = this.persp || (this.persp = this.camera);
    const t = this.controls.target, cur = this.camera;
    if (on) {
      const o = this.orthoCam || (this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 5000));
      const d = cur.position.distanceTo(t), hh = d * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
      o.userData.h = hh; o.position.copy(cur.position); o.quaternion.copy(cur.quaternion); o.zoom = 1;
      this.camera = o; this.ortho = true;
    } else {
      if (!this.ortho) return;
      persp.position.copy(cur.position); persp.quaternion.copy(cur.quaternion);
      const hh = cur.userData.h / (cur.zoom || 1), d = hh / Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
      persp.position.copy(t).add(cur.position.clone().sub(t).normalize().multiplyScalar(d));
      this.camera = persp; this.ortho = false;
    }
    this.controls.object = this.camera; this.controls.update();
    this.resize();
  }

  // Slowly turn the model like a showroom turntable.
  setSpin(on) { this.opts.spin = !!on; this.controls.autoRotate = !!on; this.controls.autoRotateSpeed = 0.7; this.rebuild(); }

  // ---------- materials ----------
  tex(product) {
    if (!product || !product.texture) return null;
    let t = this.texCache.get(product.texture);
    if (!t) {
      t = new THREE.TextureLoader().load(product.texture, () => this.render());
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      this.texCache.set(product.texture, t);
    }
    return t;
  }
  mat(color, opts = {}) {
    const key = color + JSON.stringify(opts);
    let m = this.matCache.get(key);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.85, metalness: opts.metalness ?? 0, transparent: !!opts.opacity, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide }); this.matCache.set(key, m); }
    return m;
  }
  productMat(productId, fallback, repeatFt = 2, opts = {}) {
    const p = findProduct(this.app.catalog, productId);
    const color = p ? p.color : fallback;
    const om = outdoorMat(p, opts); if (om) return om;   /* patch OUTDOOR: stamped concrete, flagstone, tongue-and-groove … */
    const t = this.tex(p);
    if (t) {
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: opts.side ?? THREE.FrontSide });
      m.userData.repeatFt = p.textureSize || repeatFt;
      return m;
    }
    if (p && p.tw && p.category !== 'countertop') { const m = roomTile(p); m.userData.repeatFt = 1; if (opts.side) m.side = opts.side; return m; }   /* patch ROOMDESIGN: tile and plank floors at their true size */
    // a real-looking surface drawn in the product's color
    const kind = surfaceKind(p);
    if (!p || kind === 'plain') return this.mat(color, { ...opts, roughness: opts.roughness ?? 0.88 });
    const key = 'surf|' + p.id + '|' + color + '|' + (opts.side || 0);
    let m = this.matCache.get(key);
    if (!m) {
      const spec = surfaceSpec(kind);
      const tx = new THREE.CanvasTexture(surfaceCanvas(kind, color, p.id, p.color2 || ''));
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const Ctor = kind === 'stoneSlab' || kind === 'water' || kind === 'travertine' ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      m = new Ctor({ map: tx, roughness: spec.roughness, metalness: spec.metal, side: opts.side ?? THREE.FrontSide });
      if (kind === 'stoneSlab') { m.clearcoat = 1; m.clearcoatRoughness = 0.12; }
      if (kind === 'water') { m.clearcoat = 1; m.clearcoatRoughness = 0.02; m.envMapIntensity = 1.4; }
      m.userData.repeatFt = spec.span;
      this.matCache.set(key, m);
    }
    return m;
  }

  // ---------- build ----------
  rebuild() {
    const P = this.app.project; if (!P) return;
    if (this._anim) this.stopBuild();
    this.root.traverse(o => { if (o.geometry && !o.geometry.userData.keepGeo) o.geometry.dispose(); });   // shared tree / shrub shapes are kept
    sweepRoundedBoxes();   // rounded boxes the last build did not use
    this.root.clear(); this._sysLayer = null;
    const real = this._applyLook();
    this._com = /^commercial/.test(P.type);
    if (this.opts.studio) {   // Studio: the construction systems instead of the finished house
      const A = this.app.studioAnalysis && this.app.studioAnalysis();
      if (A) this.studio.build(A);
      this._fitShadowsToModel();
      this.render(); return;
    }
    const upTo = this.opts.upTo < 0 ? P.levels.length - 1 : Math.min(this.opts.upTo, P.levels.length - 1);
    const archOff = !!(P.planLayers && P.planLayers.on && P.planLayers.on.A === false);   // plan-set layer "Architectural" off
    P.levels.forEach((level, li) => {
      if (li > upTo || archOff) return;
      const g = new THREE.Group(); g.position.y = level.elevation; g.userData.levelId = level.id;
      this._stage = li * 10;
      this.buildLevel(this.viewLevel(level), g, li === upTo && this.opts.cutaway);
      this._afterLevel(level, g);
      this.root.add(g);
    });
    if (this.opts.showRoof && !this.opts.cutaway) {
      P.roofs.forEach(sec => {
        const li = P.levels.findIndex(l => l.id === sec.levelId); if (li < 0 || li > upTo) return;
        if (!this.showPhase(sec)) return;
        this.buildRoof(sec, P.levels[li]);
      });
    }
    // exterior: storefront pieces (commercial), rooftop units, contact shadow, and the site when presenting
    if (!this.opts.holo) {
      const L0 = P.levels[0], g0 = this.root.children.find(c => c.userData.levelId === L0.id);
      if (g0 && this.opts.phaseView !== 'before') {
        const n0 = g0.children.length;
        const SF = buildStorefront(this, P, L0, g0);
        g0.children.slice(n0).forEach(c => { if (!c.userData.L3 && !c.userData.pick) c.userData.L3 = 'walls'; });
        if (this._com && this.opts.showRoof && !this.opts.cutaway) {
          const flat = P.roofs.find(r => r.style === 'flat' && r.levelId === L0.id);
          const bx = flat ? { x: flat.x, y: flat.y, w: flat.w, h: flat.d } : SF && SF.parapetOwn ? SF.F.box : null;
          if (bx && flat) { const rtu = buildRTUs(this, bx, L0.elevation + L0.height + 0.8); rtu.userData.L3 = 'mep'; this.root.add(rtu); }
        }
      }
      const pts0 = []; L0.walls.forEach(w => pts0.push(w.a, w.b));
      if (pts0.length) this.root.add(contactShadow(bbox(pts0), -FLOOR_DEPTH + 0.012));
      if (real && this.opts.phaseView !== 'before' && !(/^(kitchen|bath)$/.test(P.roomKind || '') && !P.roofs.length)) {   /* patch PBSIMPLE: a street and trees belong to a house, not to one room */ const site = buildSite(this, P); if (site) { site.userData.L3 = 'site'; this.root.add(site); } }
    }
    if (this.app.water3d && !this.opts.holo) this.app.water3d(this);   // water / fire damage marking and the drying log
    if (this.app.attic3d && !this.opts.holo) this.app.attic3d(this);   // patch ATTICPLAN: an attic plan (attic3d.js)
    finishOutdoor(this, P);   // patch OUTDOOR: sky, lawn, pools, evening light
    if (this.app.planLayers3D && !this.opts.holo) { const lg = this.app.planLayers3D(); if (lg) this.root.add(lg); }   // plan-set layers (planset.js)
    if (this.opts.highlightNew || this.opts.damage) this._markRoofs();
    if (this.opts.holo) this._holoize();
    try { applyLayers(this); } catch (e) { console.warn(e); }   // layers: show / hide / see-through / X-ray (layers.js)
    try { if (this.app.tradeFilter3d) this.app.tradeFilter3d(this); } catch (e) { console.warn(e); }   // patch PBTRADES: trades on / off (pbtrades.js)
    this._fitShadowsToModel();
    if (this._sel) this.setSelection(this._sel, true);
    if (this.walk) this._walkPrep();
    this.render();
  }

  // Layers changed (layers.js): show / hide / fade the pieces in place, no rebuild.
  layersChanged() { if (this.opts.studio) return; applyLayers(this); try { if (this.app.tradeFilter3d) this.app.tradeFilter3d(this); } catch (e) { console.warn(e); } this.render(); }

  // ---- phases: Before = existing + what gets torn out; After = existing + new work ----
  showPhase(o) {
    const p = (o && o.phase) || 'new', v = this.opts.phaseView;
    return v === 'before' ? p !== 'new' : v === 'after' ? p !== 'demo' : true;
  }
  viewLevel(level) {
    const f = a => a.filter(o => this.showPhase(o));
    const walls = f(level.walls), ids = new Set(walls.map(w => w.id));
    return { ...level, walls, rooms: f(level.rooms), items: f(level.items), openings: f(level.openings).filter(o => ids.has(o.wallId)) };
  }
  // grey out existing work (to show what is new) and mark damage
  _afterLevel(level, g) {
    const phase = new Map(), damaged = new Set();
    ['walls', 'rooms', 'items', 'openings'].forEach(k => level[k].forEach(o => phase.set(o.id, o.phase || 'new')));
    level.rooms.forEach(r => { if (r.damaged) damaged.add(r.id); });
    const grey = this.mat('#c9c9c6'), red = this.mat('#e0453a', { opacity: 0.45, side: THREE.DoubleSide });
    g.traverse(o => {
      const pk = o.userData.pick; if (!pk || !o.isMesh) return;
      if (this.opts.highlightNew && phase.get(pk.id) === 'existing') o.material = Array.isArray(o.material) ? o.material.map(() => grey) : grey;
      if (this.opts.damage && pk.kind === 'room' && damaged.has(pk.id) && o.geometry.type === 'ShapeGeometry') {
        const ov = new THREE.Mesh(o.geometry, red); ov.position.copy(o.position); ov.position.y += 0.04; ov.renderOrder = 2; o.parent.add(ov);
      }
    });
  }
  _markRoofs() {
    const P = this.app.project, grey = this.mat('#c9c9c6', { side: THREE.DoubleSide }), red = this.mat('#d9443a', { side: THREE.DoubleSide, roughness: 0.8 });
    this.root.children.forEach(grp => {
      const pk = grp.userData.pick; if (!pk || pk.kind !== 'roof') return;
      const r = P.roofs.find(x => x.id === pk.id); if (!r) return;
      const m = this.opts.damage && r.damaged ? red : this.opts.highlightNew && r.phase === 'existing' ? grey : null;
      if (m) grp.traverse(o => { if (o.isMesh) o.material = m; });
    });
  }

  /* patch ROOMDESIGN: open one cabinet to see inside (again = shut). Only that piece is drawn again. */
  openItem(id, on) {
    const lv = this.app.project.levels.find(l => l.items.some(i => i.id === id)), it = lv && lv.items.find(i => i.id === id); const was = this.openId || '', next = it && opensUp(it, findProduct(this.app.catalog, it.productId)) && (on || (on !== false && was !== id)) ? id : ''; if (next === was) return false; this.openId = next;
    [was, next].filter(Boolean).forEach(q => { const l = this.app.project.levels.find(x => x.items.some(i => i.id === q)), i = l && l.items.find(x => x.id === q); let g = null; this.root.traverse(o => { if (!g && o.isGroup && o.userData.pick && o.userData.pick.id === q && o.userData.pick.kind === 'item') g = o; }); if (!g || !i) return; const pa = g.parent, n0 = pa.children.length; this.buildItem(i, pa, l); pa.children.slice(n0).forEach(c => { if (g.userData.L3) c.userData.L3 = g.userData.L3; c.visible = g.visible; }); g.traverse(o => { if (o.geometry && !o.geometry.userData.keepGeo) o.geometry.dispose(); }); pa.remove(g); });
    if (this._sel) this.setSelection(this._sel, true); if (this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true; this.render(); return !!next;
  }

  // ---- selection highlight ----
  setSelection(sel, again) {
    if (this.opts.studio) { this._sel = sel; return; }
    if (this._hl) this._hl.forEach(([o, m]) => { o.material = m; });
    this._hl = []; this._sel = sel;
    if (sel && sel.id !== (this.openId || '-')) {   /* an open cabinet keeps its true colors */
      this.root.traverse(o => {
        if (!o.isMesh || !o.userData.pick || o.userData.pick.id !== sel.id) return;
        const tint = m => { const c = m.clone(); if (c.emissive) { c.emissive.set('#3d7cff'); c.emissiveIntensity = 0.45; } return c; };
        this._hl.push([o, o.material]);
        o.material = Array.isArray(o.material) ? o.material.map(tint) : tint(o.material);
      });
    }
    if (!again) this.render();
  }

  outsideSign(w, level) {
    // +1 when the wall's left normal (plan) points outside, -1 when inside
    const L = wallLength(w) || 1, n = { x: (w.b.y - w.a.y) / L * -1, y: (w.b.x - w.a.x) / L };   // n = (-dy, dx) = right/inside for clockwise
    const m = lerp(w.a, w.b, 0.5), off = (w.thickness || 0.5) / 2 + 0.6;
    const p1 = { x: m.x + n.x * off, y: m.y + n.y * off }, p2 = { x: m.x - n.x * off, y: m.y - n.y * off };
    const in1 = level.rooms.some(r => pointInPoly(p1, r.points)), in2 = level.rooms.some(r => pointInPoly(p2, r.points));
    if (in1 !== in2) return in1 ? 1 : -1;
    const pts = []; level.walls.forEach(x => pts.push(x.a, x.b));
    const b = bbox(pts), c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    return ((c.x - m.x) * n.x + (c.y - m.y) * n.y) >= 0 ? 1 : -1;
  }
  roomAt(p, level) { return level.rooms.find(r => pointInPoly(p, r.points)) || null; }

  buildLevel(level, g, cut) {
    const P = this.app.project, s = P.settings;
    const tag = (o, step, kind) => { o.userData.build = { stage: (this._stage || 0) + step, kind }; return o; };
    const gar = this._gar = this.opts.holo || this.opts.studio ? null : garagesOf(P, level); this._steps = this.opts.holo || this.opts.studio ? [] : stepsOf(P, level);   // patch OUTDOOR2: a garage slab is lower
    // subfloor / slab under the walls and inside rooms (not under yards, patios and drives)
    const pts = []; level.walls.forEach(w => pts.push(w.a, w.b)); level.rooms.filter(r => !r.outdoor).forEach(r => pts.push(...r.points));
    if (pts.length) {
      const b = bbox(pts), pad = 0.35;
      slabBoxes({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, gar).forEach(q => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(q.w, FLOOR_DEPTH, q.h), this.mat('#b9b5ab'));
        slab.position.set(q.x + q.w / 2, -FLOOR_DEPTH / 2, q.y + q.h / 2); slab.receiveShadow = true; slab.castShadow = true;
        slab.userData.L3 = 'found'; slab.userData.xshell = true;
        g.add(tag(slab, 0, 'grow'));
      });
    }
    // floors
    level.rooms.forEach(r => {
      const shape = new THREE.Shape(r.points.map(p => new THREE.Vector2(p.x, -p.y)));
      // an outside area (yard, deck) leaves holes for the smaller areas drawn inside it (patio, pool, bed)
      if (r.outdoor) level.rooms.forEach(o => { if (o !== r && o.outdoor && polyArea(o.points) < polyArea(r.points) && o.points.every(q => pointInPoly(q, r.points))) shape.holes.push(new THREE.Path(o.points.map(q => new THREE.Vector2(q.x, -q.y)))); });
      const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
      const fl = r.floorLay ? findProduct(this.app.catalog, r.floorId) : null, m = fl && fl.tw ? roomTile(fl, r.floorLay) : this.productMat(r.floorId, '#cccccc', 2); if (fl && fl.tw) m.userData.repeatFt = 1;   /* patch ROOMDESIGN: how a tile floor is laid */
      if (m.map) this._uvPlanar(geo, m.userData.repeatFt || 2);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true;
      // outside areas sit on the ground (first level only); rooms sit on the slab
      mesh.position.y = r.outdoor ? (level.elevation > 0 ? 0.02 : -FLOOR_DEPTH + 0.03 + (/deck/i.test(r.name) ? 0.5 : 0)) : 0.02 - (gar && gar.rooms.includes(r) ? gar.drop : 0);
      mesh.userData.pick = { kind: 'room', id: r.id, levelId: level.id };
      if (r.outdoor) mesh.userData.L3 = 'site';
      g.add(tag(mesh, r.outdoor ? 0 : 1, 'rise'));
      if (r.outdoor) { const n0 = g.children.length; this._outdoorExtras(r, mesh, g, level); g.children.slice(n0).forEach(c => { c.userData.L3 = 'site'; }); }
      else { const fa = floorAO(r.points, 0.035); fa.userData.fao = 1; const low = gar && gar.rooms.includes(r); if (low) fa.position.y -= gar.drop; g.add(fa); if (r.baseboard !== false && !this.opts.holo && !low) this._baseboards(r, level, g, cut); }
      if (this.opts.ceilings && !cut && !r.outdoor) {
        const cg = geo.clone(); const cm = new THREE.Mesh(cg, this.productMat(r.ceilingId || s.ceilingFinishId, '#fafafa', 2, { side: THREE.BackSide }));
        cm.position.y = (r.height || level.height) - 0.01; g.add(cm);
        this._ceilingLights(r, (r.height || level.height) - 0.02, g);
      }
    });
    // walls
    const cutH = cut ? Math.min(4, level.height) : null;
    level.walls.forEach(w => {
      const H = wallHeight(w, level), L = wallLength(w);
      if (L < 0.05) return;
      const ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
      const dir = { x: Math.cos(ang), y: Math.sin(ang) };
      const t = w.thickness || 0.5;
      // colors of each face: +z (local) side = plan right of a->b
      const right = { x: -dir.y, y: dir.x };
      const m = lerp(w.a, w.b, 0.5);
      const side = (sg) => ({ x: m.x + right.x * sg * (t / 2 + 0.5), y: m.y + right.y * sg * (t / 2 + 0.5) });
      let matR, matL;
      const roomColor = (pt) => { const r = this.roomAt(pt, level), id = paintOn(r, w); return id ? this.productMat(id, '#f1efe9') : this.mat('#efede7'); };
      if (w.exterior) {
        const sg = this.outsideSign(w, level);   // +1: right side (local +z) is inside
        const outM = this.productMat(w.finishOut || s.exteriorFinishId, '#d9d4c5', 4);
        const inM = roomColor(side(sg));
        matR = sg > 0 ? inM : outM; matL = sg > 0 ? outM : inM;
      } else { matR = roomColor(side(1)); matL = roomColor(side(-1)); }
      const edgeM = this.mat('#d8d4cc');
      const mats = [edgeM, edgeM, edgeM, edgeM, matR, matL];
      const pieces = lowerHeads(gar, w, level, wallPieces(w, level.openings, H), H);
      pieces.forEach(pc => {
        let z0 = pc.z0, z1 = pc.z1;
        if (cutH != null) { if (z0 >= cutH) return; z1 = Math.min(z1, cutH); }
        const len = pc.u1 - pc.u0, h = z1 - z0; if (len < 0.01 || h < 0.01) return;
        // extend full-height end pieces by half the thickness so corners close
        let u0 = pc.u0, u1 = pc.u1;
        if (u0 < 0.001) u0 -= t / 2; if (u1 > L - 0.001) u1 += t / 2;
        const geo = new THREE.BoxGeometry(u1 - u0, h, t);
        if (matR.map || matL.map) this._uvBox(geo, u1 - u0, h, (matR.userData.repeatFt || 4));
        const mesh = new THREE.Mesh(geo, mats);
        const cu = (u0 + u1) / 2;
        mesh.position.set(w.a.x + dir.x * cu, z0 + h / 2, w.a.y + dir.y * cu);
        mesh.rotation.y = -ang;
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.userData.pick = { kind: 'wall', id: w.id, levelId: level.id };
        g.add(tag(mesh, 2, 'grow'));
      });
      // door and window bodies
      wallOpenings(w, level.openings).forEach(sp => this.buildOpening(sp, w, ang, dir, t, H, g, level, cutH));
    });
    // placed products
    level.items.forEach(it => this.buildItem(it, g, level));
    // what is left untagged in a level (floor shading, baseboards, ceilings and their lights) is a finish
    g.children.forEach(c => { if (!c.userData.L3 && !c.userData.pick) c.userData.L3 = 'finish'; });
  }
  _tag(o, step, kind) { o.userData.build = { stage: (this._stage || 0) + step, kind }; return o; }

  buildOpening(sp, w, ang, dir, t, H, g, level, cutH) {
    const o = sp.o, p = findProduct(this.app.catalog, o.productId);
    const width = sp.u1 - sp.u0, sill = o.sill || 0, top = Math.min(H, sill + o.height), h = top - sill;
    if (cutH != null && sill >= cutH) return;
    const cu = (sp.u0 + sp.u1) / 2;
    const grp = new THREE.Group();
    grp.position.set(w.a.x + dir.x * cu, sill + h / 2, w.a.y + dir.y * cu);
    grp.rotation.y = -ang;
    grp.userData.pick = { kind: 'opening', id: o.id, levelId: level.id };
    const color = p ? p.color : '#ffffff';
    if (w.exterior && this._com && (o.type === 'window' || o.type === 'slider' || /storefront|sf-/.test(o.productId || '') || (p && p.category === 'commercial'))) { this._storefront(sp, w, ang, dir, t, h, sill, grp, o, p); g.add(this._tag(grp, 3, 'pop')); return; }
    const frameM = this.mat(o.type === 'window' || o.type === 'slider' ? '#f4f4f4' : '#efefea');
    const fr = 0.15;
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.userData.pick = grp.userData.pick; grp.add(mesh); return mesh; };
    // frame
    add(new THREE.BoxGeometry(width, fr, t + 0.05), frameM, 0, h / 2 - fr / 2, 0);
    if (sill > 0) add(new THREE.BoxGeometry(width + 0.2, fr, t + 0.25), frameM, 0, -h / 2 + fr / 2, 0);
    add(new THREE.BoxGeometry(fr, h, t + 0.05), frameM, -width / 2 + fr / 2, 0, 0);
    add(new THREE.BoxGeometry(fr, h, t + 0.05), frameM, width / 2 - fr / 2, 0, 0);
    const glass = this._glass || (this._glass = new THREE.MeshPhysicalMaterial({ color: '#bfe3ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }));
    // casing trim on both faces (and a sill outside windows)
    if (o.type !== 'garage' && !this.opts.holo) {
      const cw = 0.29, ct = 0.06, trimM = this.mat('#f6f5f1', { roughness: 0.5 });
      [1, -1].forEach(sd => {
        const z = sd * (t / 2 + ct / 2);
        add(new THREE.BoxGeometry(width + cw * 2, cw, ct), trimM, 0, h / 2 + cw / 2, z);
        add(new THREE.BoxGeometry(cw, h + (sill > 0 ? cw : 0), ct), trimM, -width / 2 - cw / 2, sill > 0 ? cw / 2 * 0 : 0, z);
        add(new THREE.BoxGeometry(cw, h + (sill > 0 ? cw : 0), ct), trimM, width / 2 + cw / 2, 0, z);
        if (sill > 0) add(new THREE.BoxGeometry(width + cw * 2.4, 0.09, ct + 0.18), trimM, 0, -h / 2 - 0.05, z + sd * 0.06);
      });
    }
    doorGround(this, grp, o, w, level, width, t, g);   // patch OUTDOOR2: a garage door comes down to its apron, other outside doors get a step
    if (!this.opts.holo && buildOutdoorOpening(this, grp, p, o, width, h, t)) { /* patch OUTDOOR: garage, entry and patio doors */ }
    else if (o.type === 'window') {
      add(new THREE.BoxGeometry(width - fr * 2, h - fr * 2, 0.04), glass, 0, 0, 0);
      add(new THREE.BoxGeometry(width - fr * 2, 0.12, 0.16), frameM, 0, 0, 0.02);   // meeting rail
      [-1, 1].forEach(sd => add(new THREE.BoxGeometry(width - fr * 2, 0.08, 0.1), frameM, 0, sd * (h / 2 - fr - 0.04), 0.04));
    } else if (o.type === 'slider') {
      add(new THREE.BoxGeometry(width - fr * 2, h - fr, 0.04), glass, 0, -fr / 2, 0);
      add(new THREE.BoxGeometry(0.1, h - fr, 0.1), frameM, 0, -fr / 2, 0);
    } else if (o.type === 'door') {
      const leafM = this.mat(color, { roughness: 0.45 }), lw = width - fr * 2, lh = h - fr;
      const leaf = add(new THREE.BoxGeometry(lw, lh, 0.15), leafM, 0, -fr / 2, 0);
      // raised panels on both faces (6-panel / 2-panel look), from the product name
      const panels = /6.?p|six/i.test((p && p.name) || o.productId || '') ? [[0.24, 0.17], [0.24, 0.5], [0.24, 0.83]] : /ext|entry|steel/i.test(o.productId || '') ? [[0.24, 0.35], [0.24, 0.78]] : [];
      panels.forEach(([pw, py]) => [-1, 1].forEach(sx => [1, -1].forEach(sz => { const pn = new THREE.Mesh(RB(lw * pw * 1.3, lh * (py === 0.5 ? 0.18 : 0.26), 0.04, 0.02), leafM); pn.position.set(sx * lw * 0.22, -lh / 2 + lh * py, sz * 0.085); pn.castShadow = true; pn.userData.pick = grp.userData.pick; leaf.add(pn); })));
      // open slightly so the space reads
      const hingeX = (o.hinge === 'right' ? 1 : -1) * (width / 2 - fr);
      const pivot = new THREE.Group(); pivot.position.set(hingeX, 0, 0); grp.add(pivot);
      grp.remove(leaf); leaf.position.set(-hingeX, -fr / 2, 0); pivot.add(leaf);
      pivot.rotation.y = -(o.flip ? -1 : 1) * (o.hinge === 'right' ? -1 : 1) * (w.exterior ? 0 : 0.35);   // same side as the swing arc on the plan; the front door is closed (patch PBSIMPLE)
      const fin = k => { const f = FINISHES.find(x => x[0] === k) || FINISHES[1]; return this.mat(f[3], { metalness: f[0] === 'white' ? 0 : f[0] === 'black' ? 0.35 : 0.9, roughness: f[4] }); }, hw = o.mhdl ? fin(o.mhdl) : this.mat('#b9b5ad', { metalness: 0.9, roughness: 0.3 });   /* patch ROOMDESIGN: the handle and the hinges in the finish that was picked */
      if (o.mhng) [-1, 0, 1].forEach(q => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 12), fin(o.mhng)); m.position.set(0, q * (h / 2 - 0.75), (o.flip ? -1 : 1) * 0.1); m.userData.pick = grp.userData.pick; m.userData.pt = 'hng'; pivot.add(m); });
      [1, -1].forEach(sz => {
        const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16), hw); rose.rotation.x = Math.PI / 2; rose.position.set(-hingeX * 1.8, -0.55, sz * 0.1); rose.userData.pt = 'hdl'; rose.userData.pick = grp.userData.pick; pivot.add(rose);
        const lever = new THREE.Mesh(RB(0.42, 0.06, 0.06, 0.025), hw); lever.position.set(-hingeX * 1.8 + Math.sign(hingeX || 1) * 0.17, -0.55, sz * 0.16); lever.userData.pt = 'hdl'; lever.userData.pick = grp.userData.pick; pivot.add(lever);
      });
    } else if (o.type === 'garage') {
      const panel = add(new THREE.BoxGeometry(width - fr * 2, h - fr, 0.2), this.mat(color, { roughness: 0.5 }), 0, -fr / 2, 0);
      void panel;
      for (let i = 1; i < 4; i++) add(new THREE.BoxGeometry(width - fr * 2, 0.05, 0.24), this.mat('#c9c7c0'), 0, -h / 2 + (h * i) / 4, 0);
    }
    g.add(this._tag(grp, 3, 'pop'));
  }

  // Commercial storefront: black aluminum frame, vertical mullions, a transom bar on tall units, tinted
  // reflective glass you can see the lit rooms through; doors get glass leaves with a long pull.
  _storefront(sp, w, ang, dir, t, h, sill, grp, o, p) {
    const width = sp.u1 - sp.u0, fr = 0.2, depth = Math.min(0.55, t + 0.05);
    const blk = this.mat('#1b1d20', { metalness: 0.55, roughness: 0.38 });
    const glass = this._sfGlass || (this._sfGlass = new THREE.MeshPhysicalMaterial({ color: '#a9c2cf', roughness: 0.03, metalness: 0.05, transparent: true, opacity: 0.32, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }));
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = m !== glass; mesh.userData.pick = grp.userData.pick; grp.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(width, fr, depth), blk, 0, h / 2 - fr / 2, 0);
    add(new THREE.BoxGeometry(width, fr, depth), blk, 0, -h / 2 + fr / 2, 0);
    add(new THREE.BoxGeometry(fr, h, depth), blk, -width / 2 + fr / 2, 0, 0);
    add(new THREE.BoxGeometry(fr, h, depth), blk, width / 2 - fr / 2, 0, 0);
    const door = o.type === 'door' || o.type === 'slider';
    if (door) {
      const leaves = width > 5 ? 2 : 1, lw = (width - fr * 2) / leaves, lh = h - fr - 0.02;
      for (let i = 0; i < leaves; i++) {
        const cx = -width / 2 + fr + lw * (i + 0.5);
        add(new THREE.BoxGeometry(lw - 0.04, lh - 0.04, 0.04), glass, cx, -fr / 2, 0);
        [[0, lh / 2 - 0.2, lw, 0.33], [0, -lh / 2 + 0.45, lw, 0.85]].forEach(([x, y, ww, hh]) => add(new THREE.BoxGeometry(ww - 0.04, hh, 0.18), blk, cx + x, -fr / 2 + y, 0));
        [-1, 1].forEach(sd => add(new THREE.BoxGeometry(0.3, lh, 0.18), blk, cx + sd * (lw / 2 - 0.17), -fr / 2, 0));
        const px = cx + (leaves === 2 ? (i ? -1 : 1) * (lw / 2 - 0.5) : lw / 2 - 0.55);
        [1, -1].forEach(sz => add(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 10), this.mat('#c9ccd0', { metalness: 0.95, roughness: 0.2 }), px, -fr / 2 + 0.1, sz * 0.24));
      }
      if (h > 8) add(new THREE.BoxGeometry(width, 0.22, depth), blk, 0, h / 2 - 1.1, 0);
      return;
    }
    add(new THREE.BoxGeometry(width - fr * 2, h - fr * 2, 0.04), glass, 0, 0, 0);
    const n = Math.max(1, Math.round(width / 4.5));
    for (let i = 1; i < n; i++) add(new THREE.BoxGeometry(0.16, h - fr * 2, depth - 0.05), blk, -width / 2 + width * i / n, 0, 0);
    if (sill + h > 8.5) add(new THREE.BoxGeometry(width - fr * 2, 0.18, depth - 0.05), blk, 0, h / 2 - Math.max(1.2, sill + h - 7.6), 0);
  }

  buildItem(it, g, level) {
    const p = findProduct(this.app.catalog, it.productId);
    const color = it.color || (p ? p.color : '#999999');
    const type = p ? (p.objType || 'box') : 'box';
    const grp = new THREE.Group();
    grp.position.set(it.x, it.elev || 0, it.y);
    grp.rotation.y = -it.rot * Math.PI / 180;
    grp.userData.pick = { kind: 'item', id: it.id, levelId: level.id };
    const m = it.color ? this.mat(it.color, { roughness: 0.7 }) : this.productMat(it.productId, color, 2, { roughness: 0.6 });
    const add = (geo, mat, x, y, z) => { const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.pick = grp.userData.pick; grp.add(mesh); return mesh; };
    const W = it.w, D = it.d, H = it.h;
    const fk = this.opts.holo ? null : fixtureKind(p, type);
    // is there a wall right behind this local point of the item? (tile surrounds only go where there is a wall)
    const near = (lx, lz) => { const a = -it.rot * Math.PI / 180, wx = it.x + lx * Math.cos(a) + lz * Math.sin(a), wz = it.y - lx * Math.sin(a) + lz * Math.cos(a); return level.walls.some(w => projectOnSeg({ x: wx, y: wz }, w.a, w.b).d < (w.thickness || 0.5) / 2 + 0.7); };
    if (!this.opts.holo && it.od && buildOutdoor(this, grp, it, level)) { /* patch OUTDOOR: roofs, outdoor kitchens, fireplaces, yard, furniture */ }
    else if (!this.opts.holo && p && (it.look || p.rk) && buildRoomFix(this, grp, add, it, p, level)) { mergeGroup(grp); }   /* patch ROOMDESIGN: kitchen and bath pieces */
    else if (fk && buildFixture(fk, add, it, p, m, this.counterMat(it, level), level, near)) { /* detailed piece */ }
    else if (type === 'base') {
      add(RB(W, H - 0.15, D - 0.1), m, 0, (H - 0.15) / 2, 0.05);
      add(RB(W + 0.05, 0.15, D + 0.05, 0.04), this.counterMat(), 0, H - 0.075, 0);
      add(RB(W - 0.1, 0.35, 0.02), this.mat('#222'), 0, 0.2, D / 2 - 0.04);  // toe kick shadow
    } else if (type === 'upper') {
      add(RB(W, H, D), m, 0, H / 2, 0);
    } else if (type === 'cyl') {
      add(new THREE.CylinderGeometry(Math.min(W, D) / 2, Math.min(W, D) / 2, H, 24), m, 0, H / 2, 0);
    } else if (type === 'toilet') {
      add(RB(W * 0.95, H * 0.55, D * 0.25), m, 0, H * 0.72, -D * 0.37);
      const bowl = add(new THREE.CylinderGeometry(W * 0.36, W * 0.26, H * 0.55, 20), m, 0, H * 0.275, D * 0.1); bowl.scale.z = 1.35;
    } else if (type === 'tub') {
      add(RB(W, H, D, 0.3), m, 0, H / 2, 0);
      add(RB(W - 0.4, 0.05, D - 0.4), this.mat('#cfe3ee', { roughness: 0.2 }), 0, H + 0.01, 0);
    } else if (type === 'sofa') {
      add(RB(W, H * 0.42, D, 0.22), m, 0, H * 0.21 + 0.25, 0);                     // seat base
      add(RB(W, H * 0.6, D * 0.25, 0.2), m, 0, H * 0.5 + 0.25, -D * 0.375);     // back
      [-1, 1].forEach(sx => add(RB(0.55, H * 0.55, D, 0.25), m, sx * (W / 2 - 0.275), H * 0.27 + 0.25, 0));
      const cush = this.mat(it.color ? shade(it.color, 1.12) : '#d8d4cc', { roughness: 0.9 });
      const n = Math.max(2, Math.round(W / 2.6));
      for (let i = 0; i < n; i++) add(RB((W - 1.2) / n - 0.08, 0.35, D * 0.62, 0.16), cush, -W / 2 + 0.6 + ((W - 1.2) * (i + 0.5)) / n, H * 0.42 + 0.42, D * 0.08);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 6), this.mat('#2a2522'), sx * (W / 2 - 0.3), 0.125, sz * (D / 2 - 0.3))));
    } else if (type === 'chair') {
      add(RB(W * 0.9, 0.25, D * 0.85, 0.1), m, 0, H * 0.45, D * 0.05);
      add(RB(W * 0.9, H * 0.5, 0.18), m, 0, H * 0.72, -D * 0.4);
      const leg = this.mat('#2a2522');
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(RB(0.12, H * 0.45, 0.12), leg, sx * W * 0.38, H * 0.225, sz * D * 0.36)));
    } else if (type === 'stool') {
      add(new THREE.CylinderGeometry(W * 0.4, W * 0.4, 0.2, 18), m, 0, H - 0.1, 0);
      add(new THREE.CylinderGeometry(0.08, 0.12, H - 0.2, 8), this.mat('#2a2a2a', { metalness: 0.6 }), 0, (H - 0.2) / 2, 0);
    } else if (type === 'table') {
      const round = p && p.round;
      add(round ? new THREE.CylinderGeometry(W / 2, W / 2, 0.15, 32) : RB(W, 0.15, D), m, 0, H - 0.075, 0);
      if (round) add(new THREE.CylinderGeometry(0.2, 0.5, H - 0.15, 12), m, 0, (H - 0.15) / 2, 0);
      else [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(RB(0.2, H - 0.15, 0.2), m, sx * (W / 2 - 0.3), (H - 0.15) / 2, sz * (D / 2 - 0.3))));
    } else if (type === 'bed') {
      add(RB(W, 1.1, D), this.mat(it.color ? shade(it.color, 0.6) : '#6e5440'), 0, 0.55, 0);             // frame
      add(RB(W - 0.2, 0.75, D - 0.4, 0.3), this.mat('#f4f2ee', { roughness: 0.95 }), 0, 1.45, 0.1);            // mattress
      add(RB(W - 0.1, 0.3, D * 0.62, 0.14), m, 0, 1.9, D * 0.18);                                              // duvet
      add(RB(W + 0.2, 3.8, 0.35), this.mat(it.color ? shade(it.color, 0.55) : '#5a4636'), 0, 1.9, -D / 2);   // headboard
      const pw = W > 4 ? 2 : 1;
      for (let i = 0; i < pw; i++) add(RB((W - 0.8) / pw - 0.15, 0.45, 1.1, 0.2), this.mat('#ffffff', { roughness: 1 }), -W / 2 + 0.4 + ((W - 0.8) * (i + 0.5)) / pw, 2.05, -D / 2 + 1);
    } else if (type === 'rug') {
      const r = add(RB(W, 0.03, D), this.mat(color, { roughness: 1 }), 0, 0.035, 0); r.castShadow = false;
      add(RB(W - 0.8, 0.032, D - 0.8), this.mat(shade(color, 0.82), { roughness: 1 }), 0, 0.037, 0).castShadow = false;
    } else if (type === 'lamp') {
      const glow = new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffd9a0', emissiveIntensity: 1.2, roughness: 0.8 });
      add(new THREE.CylinderGeometry(0.06, 0.06, H * 0.8, 8), this.mat('#2a2a2a', { metalness: 0.5 }), 0, H * 0.4, 0);
      add(new THREE.CylinderGeometry(W * 0.3, W * 0.42, H * 0.28, 20, 1, true), glow, 0, H * 0.84, 0);
      add(new THREE.CylinderGeometry(W * 0.3, W * 0.3, 0.06, 16), this.mat('#2a2a2a'), 0, 0.03, 0);
    } else if (type === 'pendant') {
      const glow = new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffd9a0', emissiveIntensity: 1.4 });
      const ceil = (level.height || 9) - (it.elev || 6.5);
      add(new THREE.CylinderGeometry(0.02, 0.02, Math.max(0.2, ceil), 4), this.mat('#222'), 0, H + Math.max(0.2, ceil) / 2, 0);
      add(new THREE.ConeGeometry(W / 2, H * 0.7, 20, 1, true), this.mat(color, { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }), 0, H * 0.65, 0);
      add(new THREE.SphereGeometry(Math.min(W, H) * 0.18, 12, 8), glow, 0, H * 0.35, 0);
    } else if (type === 'art' || type === 'mirror') {
      add(RB(W, H, 0.08), this.mat(type === 'mirror' ? '#2a2a2a' : '#1d1d1d'), 0, H / 2, -D / 2 + 0.04);
      const face = type === 'mirror' ? this.mat('#cfdbe2', { metalness: 0.9, roughness: 0.05 }) : new THREE.MeshStandardMaterial({ map: this.artTexture(it.id, it.color || color), roughness: 0.9 });
      add(new THREE.PlaneGeometry(W - 0.25, H - 0.25), face, 0, H / 2, -D / 2 + 0.085);
    } else if (type === 'tv') {
      add(RB(W, H, 0.12), this.mat('#0d0d0d', { roughness: 0.3 }), 0, H / 2, -D / 2 + 0.06);
      add(new THREE.PlaneGeometry(W - 0.12, H - 0.12), new THREE.MeshStandardMaterial({ color: '#16222e', emissive: '#1b3550', emissiveIntensity: 0.6, roughness: 0.2 }), 0, H / 2, -D / 2 + 0.125);
    } else if (type === 'shelf') {
      add(RB(W, H, 0.1), m, 0, H / 2, -D / 2 + 0.05);
      [-1, 1].forEach(sx => add(RB(0.1, H, D), m, sx * (W / 2 - 0.05), H / 2, 0));
      for (let i = 0; i <= 5; i++) add(RB(W, 0.08, D), m, 0, (H * i) / 5 + 0.04, 0);
      const books = ['#8c3a2f', '#2f4a6a', '#c9a46e', '#3a5a3a', '#6b4a7a', '#d8cbb3'];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) add(RB(W / 8, H / 5 * 0.7, D * 0.7), this.mat(books[(i * 3 + j) % books.length]), -W / 2 + 0.3 + (W - 0.6) * (j + 0.5) / 7, (H * i) / 5 + 0.08 + H / 5 * 0.35, 0);
    } else if (type === 'plant') {
      add(new THREE.CylinderGeometry(W * 0.3, W * 0.22, H * 0.25, 16), this.mat('#d8cbb3'), 0, H * 0.125, 0);
      const leaf = this.mat(color, { roughness: 1 });
      [[0, 0.62, 0, 0.42], [0.15, 0.78, 0.1, 0.32], [-0.15, 0.82, -0.08, 0.3]].forEach(([x, y, z, r]) => { const b = add(new THREE.IcosahedronGeometry(1, 1), leaf, x * W, y * H, z * W); b.scale.set(W * r, H * r * 0.7, W * r); });
    } else if (type === 'panel') {          // backsplash, tile wall, fireplace surround: width × height, thin
      add(RB(W, H, Math.max(0.04, D)), m, 0, H / 2, 0);
    } else if (type === 'tree') {
      const trunkH = H * 0.35;
      add(new THREE.CylinderGeometry(Math.max(0.15, W * 0.04), Math.max(0.2, W * 0.06), trunkH, 10), this.mat('#6b4a32'), 0, trunkH / 2, 0);
      // a soft crown of a few lumpy blobs
      const leaf = this.mat(color, { roughness: 0.95 }), leaf2 = this.mat(shade(color, 0.82), { roughness: 0.95 }), ch = (H - trunkH) / 2;
      [[0, 0, 0, 1, leaf], [0.28, -0.25, 0.12, 0.66, leaf2], [-0.25, -0.2, -0.14, 0.7, leaf2], [0.06, 0.35, -0.1, 0.6, leaf]].forEach(([x, y, z, k, mm], i) => {
        const b = add(this._ball(i ? 1 : 2, i), mm, x * W / 2, trunkH + ch + y * ch, z * D / 2); b.scale.set(W / 2 * k, ch * k, D / 2 * k);
      });
    } else if (type === 'shrub') {
      const leaf = this.mat(color, { roughness: 0.95 });
      if (p && p.flowers) { add(this._ball(1, 9), this.mat('#4a6b3a', { roughness: 1 }), 0, H * 0.35, 0).scale.set(W / 2, H * 0.38, D / 2); for (let i = 0; i < 7; i++) { const a = i * 2.4; add(this._ball(1, i), leaf, Math.cos(a) * W * 0.28, H * 0.62, Math.sin(a) * D * 0.28).scale.setScalar(Math.min(W, H) * 0.14); } }
      else [[0, 0, 0.5], [0.24, -0.06, 0.36], [-0.22, -0.05, 0.38]].forEach(([x, z, r], i) => { add(this._ball(1, i + 3), leaf, x * W, H * 0.45, z * D).scale.set(W * r, H * 0.55 * r * 2, D * r); });
    } else if (type === 'fence') {           // fences, railings, edging, retaining walls: a run W long
      const posts = Math.max(2, Math.round(W / 8) + 1);
      add(RB(W, H * 0.9, Math.max(0.06, D * 0.4)), m, 0, H * 0.45 + 0.05, 0);
      if (H > 1.5) for (let i = 0; i < posts; i++) add(RB(0.33, H, 0.33), m, -W / 2 + (W * i) / (posts - 1), H / 2, 0);
    } else if (type === 'pergola') {
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => add(RB(0.5, H, 0.5), m, sx * (W / 2 - 0.5), H / 2, sz * (D / 2 - 0.5)));
      for (let i = 0; i < 9; i++) add(RB(0.17, 0.6, D + 1), m, -W / 2 + (W * i) / 8, H + 0.3, 0);
      [-1, 1].forEach(sx => add(RB(0.3, 0.8, D + 1.5), m, sx * (W / 2 - 0.5), H - 0.4, 0));
    } else if (type === 'shower') {
      add(RB(W, 0.3, D), this.mat('#ffffff'), 0, 0.15, 0);
      add(RB(W, H, 0.04), this.mat('#bfe0ef', { opacity: 0.3, side: THREE.DoubleSide }), 0, H / 2, D / 2);
    } else {
      add(RB(W, H, D), m, 0, H / 2, 0);
    }
    if (p && ['landscape', 'hardscape', 'outdoor'].includes(p.category) && level.elevation === 0) grp.position.y -= this._onSlab(it, level) ? garageDrop(this._gar, it) : FLOOR_DEPTH; else if (this._gar) grp.position.y -= garageDrop(this._gar, it);
    g.add(this._tag(grp, 4, type === 'tree' || type === 'shrub' ? 'pop' : 'drop'));
  }
  // Is a placed item inside a (non-outdoor) room, i.e. standing on the slab rather than the ground?
  _ball(detail, seed) { const k = detail + '|' + (seed % 4); this._balls = this._balls || {}; const g = this._balls[k] || (this._balls[k] = noisyBall(detail, 0.15, seed % 4 + 1)); g.userData.keepGeo = true; return g; }
  _onSlab(it, level) { return level.rooms.some(r => !r.outdoor && pointInPoly({ x: it.x, y: it.y }, r.points)); }

  buildRoof(sec, level) {
    const P = this.app.project, s = P.settings;
    const base = level.elevation + level.height;
    const grp = new THREE.Group(); grp.userData.pick = { kind: 'roof', id: sec.id, levelId: level.id };
    grp.userData.build = { stage: 1000, kind: 'lower' };
    const roofM = this.productMat(sec.materialId, '#4a4a4a', 3, { side: THREE.DoubleSide, roughness: 0.9 });
    const sideM = this.productMat(s.exteriorFinishId, '#d9d4c5', 4, { side: THREE.DoubleSide });
    if (sec.style === 'flat') {
      const o = sec.overhang || 0, t = 0.8;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(sec.w + 2 * o, t, sec.d + 2 * o), this.productMat(sec.materialId, '#e5e5e5', 3));
      deck.position.set(sec.x + sec.w / 2, base + t / 2, sec.y + sec.d / 2); deck.castShadow = true; deck.receiveShadow = true; deck.userData.pick = grp.userData.pick; grp.add(deck);
      const ph = sec.parapet || 0;
      if (ph > 0) {
        const pt = 0.5, cap = this.mat('#b8bcc0');
        [[sec.w + pt, ph, pt, sec.x + sec.w / 2, sec.y], [sec.w + pt, ph, pt, sec.x + sec.w / 2, sec.y + sec.d], [pt, ph, sec.d + pt, sec.x, sec.y + sec.d / 2], [pt, ph, sec.d + pt, sec.x + sec.w, sec.y + sec.d / 2]].forEach(([a, b, c, x, z]) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), [sideM, sideM, cap, cap, sideM, sideM]); m.position.set(x, base + t + b / 2 - t, z); m.castShadow = true; m.userData.pick = grp.userData.pick; grp.add(m);
        });
      }
    } else {
      const { faces, gables } = roofTriangles(sec, base);
      /* patch PBSIMPLE: the outer half of the wall under it came through the shingles as a white line. The rafters sit on the plate: the roof is lifted by what the slope loses over half a wall, and the gable wall goes up with it */
      const half = Math.max(0.25, ...level.walls.filter(w => w.exterior).map(w => (w.thickness || 0.5) / 2)), lift = sec.style === 'gable' || sec.style === 'hip' || sec.style === 'shed' ? Math.max(0, +sec.pitch || 0) / 12 * half + 0.03 : 0, up = p => ({ ...p, z: p.z + lift });
      if (lift) { const low = p => Math.abs(p.z - base) < 1e-6, strip = []; gables.forEach(T => T.forEach((a, i) => { const b = T[(i + 1) % 3]; if (low(a) && low(b)) strip.push([a, b, up(b)], [a, up(b), up(a)]); })); [faces, gables].forEach(L => L.forEach((T, i) => { L[i] = T.map(up); })); gables.push(...strip); }
      const mk = (tris, m) => {
        const pos = []; tris.forEach(tri => tri.forEach(p => pos.push(p.x, p.z, p.y)));
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
        if (m.map) this._uvRoof(geo, m.userData.repeatFt || 3, ridgeAxisOf(sec));
        const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.pick = grp.userData.pick; return mesh;
      };
      grp.add(mk(faces, roofM));
      if (gables.length) grp.add(mk(gables, sideM));
    }
    this.root.add(grp);
  }

  // ---------- build animation ----------
  // Rebuilds the model and plays it going up: slab, floors, walls rising in a sweep, doors and windows
  // popping in, products dropping into place, then the roof settling on, while the camera circles slowly.
  playBuild(opts = {}) {
    this.rebuild();
    const items = [];
    this.root.traverse(o => { if (o.userData.build) items.push(o); });
    if (!items.length) return;
    const world = new THREE.Vector3();
    items.forEach(o => {
      o.getWorldPosition(world);
      o.userData.anim = { pos: o.position.clone(), scale: o.scale.clone(), key: world.x + world.z, h: (o.geometry && o.geometry.parameters && o.geometry.parameters.height) || 1 };
    });
    const speed = opts.speed || 1;
    const stages = [...new Set(items.map(o => o.userData.build.stage))].sort((a, b) => a - b);
    const plan = { kind: {}, start: new Map(), dur: new Map() };
    let t = 0.15;
    stages.forEach(st => {
      const list = items.filter(o => o.userData.build.stage === st).sort((a, b) => a.userData.anim.key - b.userData.anim.key);
      const kind = list[0].userData.build.kind;
      const base = { grow: 0.75, rise: 0.6, pop: 0.45, drop: 0.7, lower: 1.3 }[kind] || 0.6;
      const spread = kind === 'grow' && st % 10 === 2 ? 2.4 : kind === 'pop' ? 1.1 : kind === 'drop' ? 1.4 : kind === 'rise' ? 0.6 : 0;
      const stagger = list.length > 1 ? Math.min(0.09, spread / (list.length - 1)) : 0;
      list.forEach((o, i) => { plan.start.set(o, (t + i * stagger) / speed); plan.dur.set(o, base / speed); });
      t += base + stagger * Math.max(0, list.length - 1) - (kind === 'lower' ? 0 : 0.2);
    });
    const total = (t + 0.2) / speed;
    // camera: orbit about 70° around the model while it builds
    const target = this.controls.target.clone();
    const off = this.camera.position.clone().sub(target);
    const r0 = Math.hypot(off.x, off.z), a0 = Math.atan2(off.z, off.x), y0 = off.y;
    const sweep = opts.sweep ?? (70 * Math.PI / 180);
    const ease = x => 1 - Math.pow(1 - x, 3);
    const back = x => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
    const inout = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const apply = (o, p) => {
      const a = o.userData.anim, k = o.userData.build.kind;
      if (p <= 0) { o.visible = false; return; }
      o.visible = !o.userData._lhide;   // a layer turned off stays off
      if (k === 'grow') { const e = Math.max(0.001, ease(p)); o.scale.y = a.scale.y * e; o.position.y = a.pos.y - a.h / 2 + (a.h * e) / 2; }
      else if (k === 'rise') { o.position.y = a.pos.y - 0.8 * (1 - ease(p)); }
      else if (k === 'pop') { const e = Math.max(0.001, back(p)); o.scale.set(a.scale.x * e, a.scale.y * e, a.scale.z * e); }
      else if (k === 'drop') { o.position.y = a.pos.y + 7 * (1 - back(p)); }
      else if (k === 'lower') { o.position.y = a.pos.y + 14 * (1 - ease(p)); }
    };
    items.forEach(o => apply(o, 0));
    this.controls.enabled = false;
    const t0 = performance.now();
    const anim = { items, done: false };
    this._anim = anim;
    const frame = now => {
      if (anim.done) return;
      const el = (now - t0) / 1000;
      items.forEach(o => apply(o, Math.min(1, (el - plan.start.get(o)) / plan.dur.get(o))));
      const c = inout(Math.min(1, el / total)), ang = a0 + sweep * c;
      this.camera.position.set(target.x + Math.cos(ang) * r0, target.y + y0, target.z + Math.sin(ang) * r0);
      this.camera.lookAt(target);
      this.render();
      if (el >= total) { this.stopBuild(); if (opts.onDone) opts.onDone(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // a click on the 3D view skips to the finished model
    this._skip = () => this.stopBuild();
    this.renderer.domElement.addEventListener('pointerdown', this._skip, { once: true });
  }
  stopBuild() {
    const anim = this._anim; if (!anim) return;
    anim.done = true; this._anim = null;
    anim.items.forEach(o => { const a = o.userData.anim; if (!a) return; o.visible = !o.userData._lhide; o.position.copy(a.pos); o.scale.copy(a.scale); });
    if (this._skip) this.renderer.domElement.removeEventListener('pointerdown', this._skip);
    this.controls.enabled = !this.walk;
    this.controls.update();
    this.render();
  }
  get building() { return !!this._anim; }
  get flying() { return !!this._flying; }

  // Countertop: a countertop product placed over the cabinet wins, else a polished quartz.
  counterMat(it, level) {
    if (it && level) {
      const top = level.items.find(x => x !== it && /^ctr-/.test(x.productId) && Math.abs(x.x - it.x) < Math.max(1, it.w / 2) && Math.abs(x.y - it.y) < Math.max(1, it.d / 2));
      if (top) { const pm = this.productMat(top.productId, '#ebe8e2', 6); if (pm) return pm; }
    }
    return this._counter || (this._counter = new THREE.MeshPhysicalMaterial({ color: '#ebe8e2', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }));
  }

  // ---------- realism helpers ----------
  // Baseboard along a room's edges, broken at doors.
  _baseboards(r, level, g, cut) {
    void cut;
    const m = this.mat('#f6f5f1', { roughness: 0.45 }), pts = r.points;
    const doors = [];
    level.openings.forEach(o => { if ((o.sill || 0) > 0.25) return; const w = level.walls.find(x => x.id === o.wallId); if (!w) return; doors.push({ c: { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }, half: o.width / 2 + 0.3, reach: (w.thickness || 0.5) / 2 + 0.4 }); });
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.4) continue;
      const d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -d.y * sg, y: d.x * sg };
      // walls are centered on the room line: sit the baseboard on the wall face
      const wall = level.walls.find(w => projectOnSeg(lerp(a, b, 0.5), w.a, w.b).d < 0.05);
      const inset = wall ? (wall.thickness || 0.5) / 2 + 0.03 : 0.03;
      const cuts = doors.filter(dd => projectOnSeg(dd.c, a, b).d < dd.reach).map(dd => { const u = (dd.c.x - a.x) * d.x + (dd.c.y - a.y) * d.y; return [u - dd.half, u + dd.half]; }).sort((x, y) => x[0] - y[0]);
      let u = inset; const runs = [];
      cuts.forEach(([c0, c1]) => { if (c0 > u + 0.1) runs.push([u, c0]); u = Math.max(u, c1); });
      if (L - inset > u + 0.1) runs.push([u, L - inset]);
      runs.forEach(([u0, u1]) => {
        const bb = new THREE.Mesh(new THREE.BoxGeometry(u1 - u0, 0.36, 0.05), m);
        const c = (u0 + u1) / 2; bb.position.set(a.x + d.x * c + n.x * inset, 0.2, a.y + d.y * c + n.y * inset); bb.rotation.y = -Math.atan2(d.y, d.x); bb.raycast = () => {}; bb.userData.base = 1;
        g.add(bb);
      });
    }
  }
  // Recessed lights (or 2×4 troffers in commercial rooms) on the ceiling.
  _ceilingLights(r, y, g) {
    const b = bbox(r.points), com = this._com, sx = com ? 8 : 6, sy = com ? 8 : 6;
    const m = this._canM || (this._canM = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff1d6', emissiveIntensity: 1.1, side: THREE.DoubleSide }));
    for (let x = b.x + sx / 2; x < b.x + b.w; x += sx) for (let z = b.y + sy / 2; z < b.y + b.h; z += sy) {
      if (!pointInPoly({ x, y: z }, r.points)) continue;
      const l = new THREE.Mesh(com ? new THREE.BoxGeometry(2, 0.04, 4) : new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), m);
      l.position.set(x, y, z); l.raycast = () => {}; g.add(l);
    }
  }
  // Outside areas: a border course around the edge, and pools (coping, waterline tile, water).
  _outdoorExtras(r, mesh, g, level) {
    const P = this.app.project, p = findProduct(this.app.catalog, r.floorId);
    const y = mesh.position.y, shapeOf = pts => new THREE.Shape(pts.map(q => new THREE.Vector2(q.x, -q.y)));
    const ring = (outer, inner, m, h, yy) => {
      const sh = shapeOf(outer); sh.holes.push(new THREE.Path(inner.map(q => new THREE.Vector2(q.x, -q.y))));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); if (m.map) this._uvPlanar(geo, m.userData.repeatFt || 4);
      const rm = new THREE.Mesh(geo, m); rm.position.y = yy; rm.receiveShadow = true; rm.castShadow = h > 0.1; rm.userData.pick = mesh.userData.pick; g.add(rm); return rm;
    };
    if (p && p.pool) {
      const cop = findProduct(this.app.catalog, r.copingId || 'od-pool-coping-travertine');
      const cm = this.productMat(cop ? cop.id : '', '#e2d4b8', 4), cw = 1.1;
      ring(insetPoly(r.points, -cw), r.points, cop && cop.id === 'od-pool-coping-travertine' ? this.productMat('hs-travertine-french-ivory', '#e2d4b8', 8) : cm, 0.22, y - 0.03);
      const tile = this.mat(findProduct(this.app.catalog, r.poolTileId || 'od-pool-tile') ? findProduct(this.app.catalog, r.poolTileId || 'od-pool-tile').color : '#2f6f8f', { roughness: 0.2 });
      ring(r.points, insetPoly(r.points, 0.45), tile, 0.02, y - 0.005);
      mesh.position.y = y - 0.01;
      return;
    }
    const bp = r.borderId && findProduct(this.app.catalog, r.borderId), bw = +r.borderWidth || 0;
    if (bp && bw > 0) ring(r.points, insetPoly(r.points, bw), this.productMat(bp.id, bp.color, 4), 0.02, y + 0.005);
    void P; void level;
  }
  // Abstract art for wall pieces, different for each item, in the style's accent color.
  artTexture(seed, accent) {
    const key = 'art|' + seed + '|' + accent;
    if (this.texCache.has(key)) return this.texCache.get(key);
    let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
    const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#f3efe6'; x.fillRect(0, 0, 256, 192);
    const cols = [accent, shade(accent, 1.35), shade(accent, 0.6), '#d9b56a', '#2b2b2b', '#c96f3a'];
    for (let i = 0; i < 7; i++) {
      x.globalAlpha = 0.55 + rnd() * 0.4; x.fillStyle = cols[Math.floor(rnd() * cols.length)];
      if (rnd() < 0.5) { x.beginPath(); x.arc(rnd() * 256, rnd() * 192, 15 + rnd() * 60, 0, 7); x.fill(); }
      else x.fillRect(rnd() * 200, rnd() * 150, 30 + rnd() * 120, 10 + rnd() * 70);
    }
    x.globalAlpha = 1; x.strokeStyle = '#2b2b2b'; x.lineWidth = 3; x.beginPath(); x.moveTo(rnd() * 256, rnd() * 192); for (let i = 0; i < 4; i++) x.quadraticCurveTo(rnd() * 256, rnd() * 192, rnd() * 256, rnd() * 192); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.texCache.set(key, t);
    return t;
  }

  // Roof surfaces: courses run along the eaves (parallel to the ridge), measured up the slope.
  _uvRoof(geo, repeatFt, axis) {
    const pos = geo.attributes.position, uv = [];
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); uv.push((axis === 'x' ? x : z) / repeatFt, ((axis === 'x' ? z : x) * 0.95 + y * 0.31) / repeatFt); }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  _uvPlanar(geo, repeatFt, useXZ) {
    const pos = geo.attributes.position, uv = [];
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); uv.push(x / repeatFt, (useXZ ? z + y : z) / repeatFt); }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  _uvBox(geo, len, h, repeatFt) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / repeatFt, uv.getY(i) * h / repeatFt);
  }

  // ---------- camera ----------
  // Glide the camera to a new view (eased), instead of jumping.
  flyTo(pos, target, ms = 900) {
    if (!this.visible || ms <= 0) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.render(); return; }
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone(), start = performance.now();
    const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const id = (this._fly = {});
    const step = now => {
      if (this._fly !== id) return;
      const k = ease(Math.min(1, (now - start) / ms));
      this.camera.position.lerpVectors(p0, pos, k); this.controls.target.lerpVectors(t0, target, k);
      this.controls.update(); this.render();
      if (k < 1) requestAnimationFrame(step); else this._flying = false;
    };
    this._flying = true;
    requestAnimationFrame(step);
  }
  // Shadow camera sized to the model (sharper shadows on small models, nothing cut off on big ones).
  _fitShadowsToModel() {
    const box = new THREE.Box3();
    this.root.children.forEach(o => { if (!o.userData.site) box.expandByObject(o); });
    if (box.isEmpty()) return;
    this._fitShadows(box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()));
  }
  _fitShadows(c, size) {
    const r = Math.max(size.x, size.z) * 0.62 + 18, sc = this.sun.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.far = r * 5; sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = Math.max(0.03, r / 1500);
    this.sun.position.set(c.x - r * 0.8, c.y + r * 1.4, c.z + r * 0.6); this.sun.target.position.copy(c); this.sun.target.updateMatrixWorld();
  }
  _modelBox() {
    const box = new THREE.Box3();
    if (this.opts.studio && this.studio && this.studio.groups.length) this.studio.groups.forEach(g => box.expandByObject(g));
    else { this.root.updateMatrixWorld(true); this.root.children.forEach(o => { if (!o.userData.site && !o.userData.contact) box.expandByObject(o); }); }   /* patch PBSIMPLE: the house, not its street and trees */
    return box;
  }
  fit(smooth) {
    const box = this._modelBox();
    if (box.isEmpty()) { this.camera.position.set(40, 40, 60); this.controls.target.set(0, 0, 0); this.render(); return; }
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    this._fitShadows(c, size);
    /* patch PBSIMPLE: the front corner of the house, from a little above a person's head; a room without a roof from higher up, to look in, but low enough to see (and tap) the backsplash under the wall cabinets */
    const roof = !this.opts.studio && this.opts.showRoof && !this.opts.cutaway && ((this.app.project || {}).roofs || []).length > 0, up = roof ? 0.3 : 0.56, [ox, oz] = this._toFront(0.62, 1.0);
    const dir = new THREE.Vector3(ox, up, oz).normalize(), aspect = this.camera.aspect || 1;
    this.flyTo(c.clone().addScaledVector(dir, this._fitDistance(box, c, dir, aspect < 1 ? 0.9 : 0.68, 0.72)), c, smooth ? 900 : 0); if (!smooth) this._clearTrees();
  }
  /* a tree between the camera and the house stays out of the picture */
  _clearTrees(all) {
    const trees = []; this.root.traverse(o => { if (o.userData.tree) trees.push(o); }); if (!trees.length) return; if (all) { trees.forEach(o => { o.visible = true; }); return; }
    const box = this._modelBox(); if (box.isEmpty()) return; const cam = this.camera; cam.updateMatrixWorld(true); const q = new THREE.Vector3(), c = box.getCenter(new THREE.Vector3()), far = cam.position.distanceTo(c); let x0 = 9, x1 = -9;
    for (let k = 0; k < 8; k++) { q.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); }
    trees.forEach(o => { o.getWorldPosition(q); const near = cam.position.distanceTo(q) < far, behind = q.clone().applyMatrix4(cam.matrixWorldInverse).z > 0; q.project(cam); o.visible = !near || behind || q.x < x0 - 0.12 || q.x > x1 + 0.12; });
  }
  /* how far back the camera stands so the box takes this share of the picture's width (and no more than that of its height) */
  _fitDistance(box, c, dir, wide, tall) {
    const cam = new THREE.PerspectiveCamera(this.camera.fov || 50, this.camera.aspect || 1, 0.1, 5000), q = new THREE.Vector3(), R = box.getSize(new THREE.Vector3()).length() / 2;
    let a = R * 0.6 + 2, b = R * 12 + 20;
    for (let i = 0; i < 24; i++) {
      const d = (a + b) / 2; cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(true); let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = false;
      for (let k = 0; k < 8; k++) { q.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse); if (q.z > -0.5) { behind = true; break; } q.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      if (behind || (x1 - x0) / 2 > wide || (y1 - y0) / 2 > tall || Math.max(x1, -x0) > 0.96) a = d; else b = d;
    }
    return b;
  }
  // Double-click a piece: the camera glides in to frame it.
  focusOn(pick) {
    const box = new THREE.Box3(); let found = false;
    this.root.traverse(o => { if (o.isMesh && o.userData.pick && o.userData.pick.id === pick.id) { box.expandByObject(o); found = true; } });
    if (!found) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z) * 1.6 + 6;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.flyTo(c.clone().add(dir.multiplyScalar(r)), c, 800);
  }
  setPreset(name) {
    const box = this._modelBox(); if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.z) * 1.1 + 10;
    const pos = { front: [0, size.y * 0.3, r], back: [0, size.y * 0.3, -r], left: [-r, size.y * 0.3, 0], right: [r, size.y * 0.3, 0], top: [0.01, r * 1.4, 0.01], iso: [r * 0.7, r * 0.7, r * 0.9] }[name] || [r, r, r];
    if (name !== 'top') { const [ox, oz] = this._toFront(pos[0], pos[2]); pos[0] = ox; pos[2] = oz; }
    this.flyTo(new THREE.Vector3(c.x + pos[0], c.y + pos[1], c.z + pos[2]), c, this._shot ? 0 : 900);
  }

  // Camera offsets are written for a front facing +z (plan south); turn them to face the real front (the entry wall).
  _toFront(x, z) {
    let F = null; try { F = this.app.project && frontOf(this.app.project, this.app.catalog); } catch (e) { F = null; }
    if (!F) return [x, z];
    const n = F.n; return [x * n.y + z * n.x, -x * n.x + z * n.y];
  }

  // ---------- pointer: click to select, drag the selected piece to move it, walk-mode look / glide ----------
  _ndc(e) { const r = this.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
  _hits(e) { this.ray.setFromCamera(this._ndc(e), this.camera); const shown = o => { for (let p = o; p && p !== this.root; p = p.parent) if (!p.visible) return false; return true; }; return this.ray.intersectObjects(this.root.children, true).filter(h => h.object.userData.pick && shown(h.object)); }
  _floorPoint(e, y) { this.ray.setFromCamera(this._ndc(e), this.camera); const p = new THREE.Vector3(); return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null; }
  _pDown(e) {
    this._down = { x: e.clientX, y: e.clientY };
    if (this._anim || this.walk || this.opts.studio) return;
    const sel = this.app.selection;
    if (!sel || !['item', 'opening', 'wall'].includes(sel.kind)) return;
    // the selected piece can be grabbed even when the roof or a wall is in front of it
    const h = this._hits(e).find(x => x.object.userData.pick.id === sel.id);
    if (!h) return;
    const level = this.app.level, y = level.elevation;
    const p0 = this._floorPoint(e, y); if (!p0) return;
    const d = { kind: sel.kind, id: sel.id, p0, y, active: false };
    if (sel.kind === 'item') { const it = level.items.find(x => x.id === sel.id); if (!it) return; d.obj = it; d.x0 = it.x; d.y0 = it.y; this.root.traverse(o => { if (!d.grp && o.isGroup && o.userData.pick && o.userData.pick.id === sel.id) d.grp = o; }); }
    else if (sel.kind === 'opening') { const o = level.openings.find(x => x.id === sel.id); if (!o) return; d.obj = o; d.wall = level.walls.find(w => w.id === o.wallId); if (!d.wall) return; }
    else { const w = level.walls.find(x => x.id === sel.id); if (!w) return; d.obj = w; d.a0 = { ...w.a }; d.b0 = { ...w.b }; d.ja = wallsAtPoint(level, w.a).filter(([x]) => x !== w); d.jb = wallsAtPoint(level, w.b).filter(([x]) => x !== w); }
    this._drag = d; this.controls.enabled = false;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }
  _pMove(e) {
    const d = this._drag;
    if (!d) { if (this.opts.studio && this.app.studioHover) this.app.studioHover(e); return; }
    if (!d.active && Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y) < 4) return;
    d.active = true;
    const p = this._floorPoint(e, d.y); if (!p) return;
    const snap = v => e.altKey ? v : Math.round(v * 4) / 4;
    const dx = p.x - d.p0.x, dz = p.z - d.p0.z;
    if (d.kind === 'item') {
      d.obj.x = snap(d.x0 + dx); d.obj.y = snap(d.y0 + dz);
      if (d.grp) { d.grp.position.x = d.obj.x; d.grp.position.z = d.obj.y; this.render(); }
    } else if (d.kind === 'opening') {
      const w = d.wall, L = wallLength(w), pr = projectOnSeg({ x: p.x, y: p.z }, w.a, w.b), half = d.obj.width / 2;
      d.obj.t = Math.max(half + 0.05, Math.min(L - half - 0.05, snap(pr.t * L))) / L;
      this._liveRebuild();
    } else {
      const w = d.obj, L = Math.hypot(d.b0.x - d.a0.x, d.b0.y - d.a0.y) || 1, n = { x: -(d.b0.y - d.a0.y) / L, y: (d.b0.x - d.a0.x) / L };
      const k = snap(dx * n.x + dz * n.y);
      w.a = { x: d.a0.x + n.x * k, y: d.a0.y + n.y * k }; w.b = { x: d.b0.x + n.x * k, y: d.b0.y + n.y * k };
      d.ja.forEach(([x, end]) => { x[end] = { ...w.a }; }); d.jb.forEach(([x, end]) => { x[end] = { ...w.b }; });
      this._liveRebuild();
    }
    this.app.plan.drawSoon();
  }
  _liveRebuild() { if (this._lrT) return; this._lrT = setTimeout(() => { this._lrT = null; this.rebuild(); }, 70); }
  _pUp(e) {
    const d = this._drag; this._drag = null;
    if (d) { this.controls.enabled = !this.walk; if (d.active) { if (d.kind === 'item' && this.app.rooms && this.app.rooms.moved3D) this.app.rooms.moved3D(d, d.obj.x - d.x0, d.obj.y - d.y0); this.app.commit('Moved in 3D'); return; } }
    if (!this._down || Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y) >= 4) return;
    if (this._anim) return;
    if (this.walk) {   // click a floor to glide there
      const h = this._hits(e).find(x => x.object.userData.pick.kind === 'room');
      if (h) this.walk.glide = { x: h.point.x, z: h.point.z };
      return;
    }
    if (this.opts.studio) { if (this.app.studioClick) this.app.studioClick(e); return; }
    this.pick(e);
  }

  // ---------- walk-through ----------
  // Eye at 5'5". W/S or ↑/↓ walk, A/D step sideways, ←/→ turn, drag to look, click a floor to glide there.
  // Walls stop you; doors and openings let you through. Each room you enter lights up and shows its card.
  toggleWalk(on, wopts = {}) {   /* + PBEASY: wopts { roomId: start in this room, path: [{x,y}] walked by itself (a recorded walk-through), onPathDone } */
    if (on && !this.walk) {
      const L = this.app.level;
      const rooms = L.rooms.filter(r => !r.outdoor && this.showPhase(r)).sort((a, b) => polyArea(b.points) - polyArea(a.points));
      const start = (wopts.roomId && rooms.find(r => r.id === wopts.roomId)) || rooms[0];
      const c = wopts.path && wopts.path.length ? wopts.path[0] : start ? centroid(start.points) : { x: 0, y: 0 };
      const ceil = (start && start.height) || L.height || 9;   /* eye at 5'5" — under a low ceiling, 1 ft below it */
      this.walk = { yaw: 0, pitch: -0.05, eye: L.elevation + Math.min(5.4, Math.max(3, ceil - 1)), vx: 0, vz: 0, roomId: null, glide: null, path: wopts.path && wopts.path.length > 1 ? wopts.path.map(p => ({ x: p.x, y: p.y })) : null, pathI: 1, onPathDone: wopts.onPathDone || null };
      if (this.walk.path) { const p1 = this.walk.path[1]; this.walk.yaw = Math.atan2(-(p1.x - c.x), -(p1.y - c.y)); }
      this.hemi.intensity = 1.0;
      this._ceilBefore = this.opts.ceilings; this.opts.ceilings = true;
      this.camera.position.set(c.x, this.walk.eye, c.y);
      this.controls.enabled = false;
      const el = this.renderer.domElement;
      this._look = e => { const q = this._lk; this._lk = { x: e.clientX, y: e.clientY }; if (e.buttons !== 1 || this._drag || !q) return; const s = (this.lookDir || 1) * 0.004; this.walk.yaw -= (e.clientX - q.x) * s; this.walk.pitch = Math.max(-1.2, Math.min(1.2, this.walk.pitch - (e.clientY - q.y) * s)); };   /* patch ROOMDESIGN: from where the finger is (movementX is empty on some phones) */
      this._lk = null; this._lkDown = e => { this._lk = { x: e.clientX, y: e.clientY }; }; el.addEventListener('pointerdown', this._lkDown);
      el.addEventListener('pointermove', this._look);
      this.hold(); try { this.rebuild(); this.app.onWalk && this.app.onWalk(true); this._walkStep(); } finally { this.release(); }   /* one drawing */
    } else if (!on && this.walk) {
      this.renderer.domElement.removeEventListener('pointermove', this._look); this.renderer.domElement.removeEventListener('pointerdown', this._lkDown);
      this.walk = null; this.opts.ceilings = this._ceilBefore; this.roomLight.intensity = 0;
      this.controls.enabled = true; this.hold(); try { this.rebuild(); this.fit(); } finally { this.release(); }
      this.app.onWalk && this.app.onWalk(false);
    }
  }
  _walkPrep() {
    const L = this.viewLevel(this.app.level);
    this._solid = [];
    L.walls.forEach(w => {
      const H = wallHeight(w, L), len = wallLength(w); if (len < 0.05) return;
      const d = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len };
      wallPieces(w, L.openings, H).forEach(pc => { if (pc.z0 < 1 && pc.z1 > 2) this._solid.push({ a: { x: w.a.x + d.x * pc.u0, y: w.a.y + d.y * pc.u0 }, b: { x: w.a.x + d.x * pc.u1, y: w.a.y + d.y * pc.u1 }, r: (w.thickness || 0.5) / 2 + 0.85 }); });
    });
  }
  _blocked(x, z) { return (this._solid || []).some(s => projectOnSeg({ x, y: z }, s.a, s.b).d < s.r); }
  _walkStep() {
    const w = this.walk, k = this._keys, cam = this.camera;
    /* patch PBSIMPLE: steps run out and the room light comes up by time, not by drawings: a slow computer drew on for 25 seconds after he stood still. f = 1 at 60 a second */
    const nowT = performance.now(), f = Math.min(60, Math.max(0, (nowT - (w.stepT || nowT - 16.7)) / 16.7)), ease = q => 1 - Math.pow(1 - q, f); w.stepT = nowT;
    const run = k.has('ShiftLeft') || k.has('ShiftRight') ? 2.2 : 1;
    const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const str = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const turn = (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyE') ? 1 : 0);
    w.yaw += turn * 0.035;
    let tx = (-Math.sin(w.yaw) * fwd + Math.cos(w.yaw) * str) * 0.22 * run, tz = (-Math.cos(w.yaw) * fwd - Math.sin(w.yaw) * str) * 0.22 * run;
    if (w.path) {   /* + PBEASY: a recorded walk-through follows its path (through walls too: it is the person's path), ~3.5 ft/s */
      const tgt = w.path[w.pathI], gx = tgt.x - cam.position.x, gz = tgt.y - cam.position.z, gd = Math.hypot(gx, gz);
      const want = Math.atan2(-gx, -gz); let da = want - w.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; w.yaw += da * 0.12;
      const now = performance.now(), dt = Math.min(0.1, Math.max(0.005, (now - (w.lastT || now - 16)) / 1000)); w.lastT = now;
      const sp = Math.min(3.5 * dt, gd); if (gd > 1e-3) { cam.position.x += gx / gd * sp; cam.position.z += gz / gd * sp; }
      if (gd < 0.08) { w.pathI++; if (w.pathI >= w.path.length) { const f = w.onPathDone; w.path = null; if (f) setTimeout(f, 0); } }
      cam.position.y = w.eye; cam.rotation.set(w.pitch, w.yaw, 0, 'YXZ'); this.render(true); return;
    }
    if (w.glide) {
      const gx = w.glide.x - cam.position.x, gz = w.glide.z - cam.position.z, gd = Math.hypot(gx, gz);
      if (gd < 0.3 || fwd || str) w.glide = null;
      else { const sp = Math.min(0.32, gd * 0.08 + 0.05); tx = gx / gd * sp; tz = gz / gd * sp; const want = Math.atan2(-gx, -gz); let da = want - w.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; w.yaw += da * 0.08; }
    }
    w.vx += (tx - w.vx) * ease(0.25); w.vz += (tz - w.vz) * ease(0.25);   // ease in and out
    const x = cam.position.x, z = cam.position.z;
    if (!this._blocked(x + w.vx, z + w.vz)) { cam.position.x += w.vx; cam.position.z += w.vz; }
    else if (!this._blocked(x + w.vx, z)) { cam.position.x += w.vx; w.vz = 0; }
    else if (!this._blocked(x, z + w.vz)) { cam.position.z += w.vz; w.vx = 0; }
    else { w.vx = w.vz = 0; if (w.glide) w.glide = null; }
    cam.position.y = w.eye;
    cam.rotation.set(w.pitch, w.yaw, 0, 'YXZ');
    // which room am I in?
    const L = this.app.level, here = { x: cam.position.x, y: cam.position.z };
    const room = L.rooms.filter(r => this.showPhase(r)).sort((a, b) => (a.outdoor ? 1 : 0) - (b.outdoor ? 1 : 0) || polyArea(a.points) - polyArea(b.points)).find(r => pointInPoly(here, r.points)) || null;
    const id = room ? room.id : null;
    if (id !== w.roomId) {
      w.roomId = id;
      if (room && !room.outdoor) { const c = centroid(room.points); this.roomLight.position.set(c.x, L.elevation + (room.height || L.height) - 1.2, c.y); this._lightTo = 38; }
      else this._lightTo = 0;
      this.app.onEnterRoom && this.app.onEnterRoom(room);
    }
    if (this._lightTo != null) { const d = this._lightTo - this.roomLight.intensity; this.roomLight.intensity = Math.abs(d) < 0.2 ? this._lightTo : this.roomLight.intensity + d * ease(0.1); }
    /* patch PBSIMPLE: standing still draws nothing (it drew everything with its shadows 60 times a second, and on a slow computer Back could not get in) */
    const at = [cam.position.x, cam.position.y, cam.position.z, w.yaw, w.pitch, this.roomLight.intensity], was = w.drawn; if (was && at.every((v, i) => Math.abs(v - was[i]) < 0.0005)) return;
    w.drawn = at; this.render(true);
  }

  pick(e) {
    if (LOOK) { if (this.app.customer) { const q = this._hits(e)[0], k = q && q.object.userData.pick; if (k && k.kind === 'item') this.openItem(k.id); } return; }   // patch PHONELIGHT: view only (a cabinet opens at a tap)
    const h = this._hits(e)[0];
    if (h) this.app.pickFrom3D(h.object.userData.pt ? { ...h.object.userData.pick, part: h.object.userData.pt } : h.object.userData.pick); else this.app.select(null);
  }

  // Pictures (renditions, print, PNG export) use the realistic look.
  _withPresent(fn) {
    const need = !this.realLook && !this.opts.studio && !this.opts.holo;
    if (need) { this._presentShot = true; this.rebuild(); }
    try { return fn(); } finally { if (need) { this._presentShot = false; this.rebuild(); } }
  }
  /* a picture is drawn at once, also while the view itself waits */
  _now(fn) { const h = this._hold; this._hold = 0; try { return fn(); } finally { this._hold = h; if (h) this._held = true; } }
  screenshot() { return this._now(() => this._withPresent(() => { this._sharpen(); this.render(); return this.renderer.domElement.toDataURL('image/png'); })); }
  shots(names) { return this._now(() => this._withPresent(() => { this._shot = true; const out = names.map(n => { this.hold(); try { this.setPreset(n); this._sharpen(); this._clearTrees(); } finally { this.release(false); } this.render(); return this.renderer.domElement.toDataURL('image/png'); }); this._shot = false; this._clearTrees(true); return out; })); }

  async exportGLB() {
    const { exportCleanGLB } = await import('./glbio.js'); return exportCleanGLB(this.root);   /* + PBSHELL: no userData (prices, notes) in a .glb */
  }
}

