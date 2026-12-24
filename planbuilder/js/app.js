// PlanBuilder app: ties the plan editor, 3D view, catalog, estimate and saving together.

import { LOOK, lookSay } from './look.js';   // patch PHONELIGHT
import { Plan2D } from './plan2d.js';
import { fmtFtIn, parseFtIn, wallLength, wallDir, roofMeasure, bbox } from './geom.js';
import { floorGuess, newLevel, restack, normalize, fromTemplate, TEMPLATES, PROJECT_TYPES, isRestoration, isCommercial, typeName, buildingKind, splitWall, wallsForRoom, autoRoof, markExterior, uid, swingDoorsIntoRooms, PHASES, setDrawPhase, getDrawPhase, addRoom, addItem, addOpening } from './model.js';
import { dressSettings, siteToDrawing, frontOf } from './dress.js';
import { smoothPoly, kidneyPts } from './geom.js';
import { STYLES, styleById, applyStyle, autoFurnish, roomType } from './styles.js';
import { normCode, parseEstimateText } from './pricebook.js';
import { DEFAULT_CATALOG, CATEGORIES, UNITS, KINDS, findProduct, categoryName, CSV_COLUMNS, toCSV, catalogFromCSV, EXTERIOR_CATS, OUTDOOR_CATS } from './catalog.js';
import { computeTakeoff, estimateCSV, lineItemsCSV, roomStats, defaultsMap, excludesPlaceholders, WALLS_OLD, NOT_PROVEN, waits, waitNames, noSizesOut, sheetsOpen, bareName, paperQty, provenTotal } from './takeoff.js';
import { isPlaceholder } from './crm.js';
import { priceBookFromCSV } from './pricebook.js';
import * as store from './store.js';
import { installStudio } from './studio.js';
import { installImport, IMPORT_EXT } from './importui.js';
import { applyStandards, mergeStandards, defaultStandards, SLOTS, sourceOf, SOURCE_TAG, missingProducts, pickedFloor } from './standards.js';
import { attachRefs, refPanel, exportFiles, importFiles } from './refmodel.js';
import { installCmd } from './cmdline.js';
import { installCRM } from './crmui.js';
import { installEB } from './ebsync.js';
import { installPlanSet } from './planset.js';
import { requireSignIn, signOut, signedInEmail, gateNeeded } from './auth.js';
import { installWater } from './waterui.js';
import { ask, tell } from './ask.js';
import { FEATURES } from './features.js';
import { installLayersUI } from './layersui.js';
import { installEasy } from './pbeasy.js';   // patch PBEASY: start page, setup questions, photo → remodel, pop out 3D, walk-through
import { installRoomUI } from './roomui.js';
import { installOutdoorUI } from './outdoorui.js';   // patch OUTDOOR
import { installAttic3D } from './attic3d.js';
import { installAtticUI } from './atticui.js';   // patch ATTICPLAN: attic build-outs from a few questions
import { installDesignPage } from './designpage-ui.js';   // patch ATTICPLAN: the customer's design page of any plan
import { installFrame } from './pbframe.js';
import { installSend } from './pbsend.js';
import { installHasJob } from './hasjob.js';   // patch PLANHASJOB: every plan has its job
import { installTrades } from './pbtrades.js';   // patch PBTRADES: all trades → Estimate Builder drafts, trades + choices in 3D
// owner 12/7: water / fire damage (mitigation) is hidden until it is good (features.js); the code stays
const mitOn = t => FEATURES.mitigation && isRestoration(t);
const MIT_TEMPLATES = ['waterdmg', 'waterdry'];
const jobTypes = cur => PROJECT_TYPES.filter(([id]) => FEATURES.mitigation || !isRestoration(id) || id === cur);
const damageOn = () => FEATURES.mitigation;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const money = v => (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = v => '$' + Math.round(v).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) ? n : d; };

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(k => { if (k == null || k === false) return; el.append(k.nodeType ? k : document.createTextNode(String(k))); });
  return el;
}

const app = {
  project: null, level: null, catalog: [], selection: null, tool: 'select', view: 'plan',
  activeProduct: null, wallExterior: false, autoWalls: true, showDims: true, showRoofs: true,
  undo: [], redo: [], lastSaved: null, view3d: null, plan: null, takeoff: null,

  // ---------- startup ----------
  async init() {
    if (LOOK) { document.body.classList.add('pb-look'); lookSay('Opening the 3D…'); }   // patch PHONELIGHT: js/look.js
    this.catalog = store.loadCatalog();
    const last = store.lastProjectId();
    const p = last && store.loadProject(last);
    this.plan = new Plan2D($('#plan'), this);
    this.bindUI();
    installStudio(this);
    installImport(this);
    installCmd(this);
    document.body.classList.toggle('mit-off', !FEATURES.mitigation);   // owner 12/7: mitigation hidden (features.js)
    installWater(this);   // water / fire damage: marking, moisture map, drying log, repairs, imports, customer drying view
    if (LOOK) { this.customer = true; document.body.classList.add('customer'); } else try { this.setCustomer(localStorage.getItem('pb.customer') === '1', true); } catch (e) { /* storage blocked */ }
    try { this.setTheme(localStorage.getItem('pb.theme') || 'dark', true); } catch (e) { this.setTheme('dark', true); }
    if (p) this.open(p); else this.open(fromTemplate('ranch', this.catalog), false);   // the sample is kept only once you change it
    this.renderPicker();
    installCRM(this);   // reads the CRM's prices (on the CRM's own site) and keeps linked products in step
    installEB(this);    // patch PBEST: the plan's estimate in the CRM's Estimate Builder, plans in the CRM's cloud
    installPlanSet(this);   // plan sets: sheets, layers, questions (after installEB: it wraps the estimate panel)
    installLayersUI(this);   // ▤ Layers (show / hide, opacity, X-ray) and 💲 Pricing by layer (layersui.js)
    if (!LOOK) { try { installDesignPage(this); installAtticUI(this); } catch (e) { console.warn('ATTICPLAN', e); } } else installAttic3D(this);   // patch ATTICPLAN
    if (!LOOK) { try { installRoomUI(this); } catch (e) { console.warn('ROOMDESIGN', e); } }   // patch ROOMDESIGN (roomui.js)
    if (!LOOK) { try { installOutdoorUI(this); } catch (e) { console.warn('OUTDOOR', e); } }   // patch OUTDOOR (outdoorui.js)
    try { installEasy(this); } catch (e) { console.warn('PBEASY', e); }   // patch PBEASY (pbeasy.js)
    try { installTrades(this); } catch (e) { console.warn('PBTRADES', e); }   // patch PBTRADES (pbtrades.js)
    if (!LOOK) { try { installHasJob(this); } catch (e) { console.warn('PLANHASJOB', e); } }   // patch PLANHASJOB (hasjob.js: it looks after every save)
    if (!LOOK) { try { installSend(this); installFrame(this); } catch (e) { console.warn('PBSIMPLE', e); } }   // patch PBSIMPLE: one way to send, the main buttons and More (last: it moves the buttons made above)
    if (gateNeeded()) { $('#btn-signout').hidden = false; $('#signout-who').textContent = signedInEmail(); }
    setTimeout(() => this.cleanupCheck(), 1500);
    if (!p && !(this.easy && document.getElementById('pbe-start'))) { if (this.frame && this.frame.note) this.frame.note('This is a sample plan.', 'Start my own', () => { const b = document.getElementById('btn-pbe-start'); if (b) b.click(); }); else this.toast('This is a sample plan.'); }
  },

  // A plan made by an import ("in a new plan") while the open plan is tied to a CRM job stays tied to that job: the
  // person is working on that job (PlanBuilder opened from it). An empty tied plan (nothing drawn yet: the one opened
  // from the job) is filled in place, so the job keeps one plan. Without this the import made an untied plan, its
  // estimate never reached the job, and reopening the job showed the empty plan.
  carryTie(p) {
    if (this.jobSoon && p) { this.tieLate = p.id; (this.tieAll = this.tieAll || []).push(p.id); return p; }   /* patch PLANLATE: PlanBuilder was opened from a job that is still being looked up (ebsync.js): this new plan gets that job, never the job of the plan that happens to be showing */
    const C = this.project, J = C && C.crmJob;
    if (!J || !J.pid || !p) return p;
    p.crmJob = { ...J };
    if (!p.client && C.client) p.client = C.client;
    if (!p.address && C.address) p.address = C.address;
    const empty = C.levels.every(L => !L.walls.length && !L.rooms.length && !L.openings.length && !L.items.length) && !(C.extraLines || []).length && !(C.roofs || []).length;
    if (empty) { p.id = C.id; p.name = C.name || p.name; if (C.cloudAt) p.cloudAt = C.cloudAt; if (C.ebEstId) p.ebEstId = C.ebEstId; if (C.created) p.created = C.created; }
    return p;
  },
  newPlanLabel() { const J = this.project && this.project.crmJob; return J && J.pid ? `In a new plan for ${J.name || J.pid}` : 'In a new job'; },

  open(p, isNew = false) {
    this.project = normalize(p);
    this.level = this.project.levels[0];
    this.selection = null; this.undo = []; this.redo = [];
    this.lastSaved = JSON.stringify(this.project);
    if (isNew) store.saveProject(this.project);
    store.markOpened(this.project.id);
    $('#prj-name').value = this.project.name;
    this.refresh(true);
    requestAnimationFrame(() => { this.plan.resize(); this.plan.fit(); if (this.view3d) { if (this.view3d.visible) { const v = this.view3d; v.hold(); try { v.rebuild(); v.fit(); } finally { v.release(); } } else this._fitted3d = false; } });   // a hidden 3D is built (and fitted) when it opens
  },

  // ---------- change tracking ----------
  takeSnapshot() { /* the state before a change is always this.lastSaved */ },
  dropSnapshot() { },
  // Build standards on what was just drawn: new rooms and doors / windows get the standard materials.
  // A door or window placed with a product picked on the left keeps it; placed products keep theirs.
  autoStandards() {
    const P = this.project; let any = false;
    P.levels.forEach(l => {
      l.items.forEach(it => { if (!it.std) it.std = {}; });
      l.openings.forEach(o => { if (!o.std) { any = true; if (o.productId && !['dr-int-6p', 'wn-sh-3050'].includes(o.productId)) o.std = {}; } });
      l.rooms.forEach(r => { if (!r.std) any = true; });
    });
    if (any) applyStandards(P, this.catalog, this.standards(), { only: 'new', settings: false });
  },
  standards() { return mergeStandards(store.pref('standards', null)); },
  commit(label) {
    if (LOOK) return;
    try { this.autoStandards(); } catch (e) { console.warn(e); }
    try { if (this.syncWater) this.syncWater(); } catch (e) { console.warn(e); }
    const now = JSON.stringify(this.project);
    if (now === this.lastSaved) return;
    this.project.dirty = true;
    this.undo.push(this.lastSaved); if (this.undo.length > 150) this.undo.shift();
    this.redo = [];
    this.lastSaved = now;
    this.save();
    this.refresh(true);
    if (label) this.status(label + ' ✓');
  },
  doUndo() {
    if (this.plan.chain) this.plan.cancel();
    if (!this.undo.length) return this.toast('Nothing to undo.');
    this.redo.push(this.lastSaved); this.lastSaved = this.undo.pop();
    this.restore(this.lastSaved);
  },
  doRedo() {
    if (!this.redo.length) return this.toast('Nothing to redo.');
    this.undo.push(this.lastSaved); this.lastSaved = this.redo.pop();
    this.restore(this.lastSaved);
  },
  restore(json) {
    const lvId = this.level && this.level.id;
    const keepLayers = this.project && this.project.settings ? this.project.settings.layers3d : undefined;   // the layer view is not undone
    const keepLog = this.project && this.project.missLog;
    this.project = normalize(JSON.parse(json)); if (keepLog) this.project.missLog = keepLog;   // who went on with lines missing: never undone (patch WALLSTOP2)
    if (keepLayers) this.project.settings.layers3d = keepLayers; else delete this.project.settings.layers3d;
    this.lastSaved = JSON.stringify(this.project);
    this.level = this.project.levels.find(l => l.id === lvId) || this.project.levels[0];
    if (this.selection && !this.findSel(this.selection)) this.selection = null;
    $('#prj-name').value = this.project.name;
    this.save(); this.refresh(true);
  },
  // Saved into this browser once the edits stop for a moment (store.SAVE_IDLE), not on every edit.
  save() {
    store.saveProjectSoon(this.project, ok => { $('#save-state').textContent = ok ? 'Saved ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '⚠ Not saved (browser storage full)'; });
  },

  refresh(full = true, fast = false) {
    if (fast) { this.plan.drawSoon(); if (this.view === '3d' || this.view === 'split' || this.view === 'studio') this.schedule3D(); return; }
    this.plan.draw();
    this.takeoff = this.takeoffNow();
    $('#totals').textContent = ((this.takeoff.wallsNotSure || []).length || (this.customer && this.takeoff.held.length) ? (this.customer ? '' : 'Walls not sure: needs measuring') : `${Math.round(this.takeoff.summary.floorArea).toLocaleString()} SF${this.takeoff.summary.roofSquares >= 0.05 ? ` · ${this.takeoff.summary.roofSquares.toFixed(1)} SQ roof` : ''}`) + (this.customer || this.noMoney || !this.totalWord() ? '' : ` · ${this.totalWord()}`);
    this.renderLevels();
    this.renderProps();
    this.updateUndo();
    if (this.view === '3d' || this.view === 'split' || this.view === 'studio') this.schedule3D();
    if (this.view === 'estimate') this.renderEstimate();
  },
  schedule3D() {
    clearTimeout(this._t3);
    this._t3 = setTimeout(() => { const v = this.view3d; if (!v) return; v.hold(); try { v.rebuild(); } finally { v.release(v.visible); }   /* patch PBSIMPLE: a change is drawn once, and not at all while the 3D is not on the screen */ if (this.view === 'studio') this.renderStudio(); }, 120);
  },
  /* no price yet is not a price of zero (patch PBSIMPLE): the total, or "price needed", or nothing */
  totalWord(f = money0) { const t = this.takeoff; return t.totals.grand > 0 ? f(t.totals.grand) : (t.lines || []).length ? 'price needed' : ''; },
  updateUndo() { $('#btn-undo').disabled = !this.undo.length; $('#btn-redo').disabled = !this.redo.length; },

  status(msg) { $('#status').textContent = msg || this.toolHint(); },
  toast(msg, ms = 3500, action) {
    const t = $('#toast'); t.innerHTML = ''; t.append(h('span', {}, msg));
    if (action) t.append(h('button', { onclick: () => { t.hidden = true; action.run(); } }, action.label), h('button', { class: 'tx', title: 'Close', onclick: () => { t.hidden = true; } }, '×'));
    t.hidden = false; clearTimeout(this._toast); this._toast = setTimeout(() => { t.hidden = true; }, action ? Math.max(ms, 9000) : ms);
  },
  // After printing or exporting: if the job is sent off, save it and take it out of the browser.
  offerSent() {
    setTimeout(() => $('#modal').hidden && this.toast('Sent this job off?', 10000, { label: '✅ Done – save & remove', run: () => this.saveAndClose() }), 800);
  },
  /* patch WALLSTOP2: before a customer's page, a print or a bid scope leaves, the staff member hears which lines are not measured. Always on the
     staff screen: in a meeting the customer looks at the customer view, so there it is never asked and not a word is said.
     how: 'open' (the customer view) | 'print' (from the staff screen: goes on, the paper says it) | 'send' (a bid scope). true = go on. */
  async missingOk(t, how) {
    if (LOOK) return true;
    const w = waitNames(t), P = this.project, key = P.id + '|' + w.n + '|' + w.names.join(); if (!w.n) return true;
    if (this.customer) { if (this._missOk === key) return true; this.toast('Please do this from the staff view.'); return false; }
    if (how === 'print') return true;   /* patch PBSIMPLE: the paper itself leaves those sizes blank and says so on every page: nothing to ask */
    const none = !t.groups.some(g => g.lines.some(l => !waits(l)));
    let y;
    if (none) y = !(await ask(`Nothing is measured yet, so this ${how === 'send' ? 'scope' : 'page'} would be empty.`, { ok: 'Measure now', cancel: 'Close' })) ? null : false;
    else y = await ask(`${w.n} line${w.n === 1 ? ' is' : 's are'} not measured yet and ${w.n === 1 ? 'is' : 'are'} missing here: ${w.names.join(', ')}`, { ok: how === 'open' ? 'Open anyway' : 'Send anyway', cancel: 'Measure now', danger: true });
    if (y === null) return false;
    if (!y) { await this.setView('estimate'); const e = $('[data-walls]'); if (e) e.scrollIntoView({ block: 'center' }); return false; }
    if (how === 'open') this._missOk = key;
    P.missLog = (P.missLog || []).concat({ at: new Date().toISOString(), by: this.who ? this.who() : '', how: how === 'open' ? 'opened the customer view' : 'sent the bid scope', n: w.n, names: w.names }).slice(-40);   // staff only: also kept on the job's estimate (ebsync.js)
    this.lastSaved = JSON.stringify(P); P.dirty = true; this.save();
    return true;
  },
  // Offered after a save / print / export: take this job out of the browser.
  offerRemove(msg) {
    const id = this.project.id, name = this.project.name;
    this.toast(msg, 9000, { label: 'Remove from this browser', run: () => this.removeJob(id, name) });
  },
  async removeJob(id, name) {
    const e = store.listProjects().find(x => x.id === id);
    const safe = e && e.savedAt && !e.dirty;
    if (!safe) {
      if (!(await ask(`"${name}" has changes that are not saved to your computer.\n\nSave it to your computer first, then take it out of this browser?`, { ok: 'Save, then remove', cancel: 'Keep it' }))) return;
      if (this.project.id !== id) { const p = store.loadProject(id); if (p) this.open(p); }
      if (!(await this.saveToComputer(true))) return;
    }
    store.deleteProject(id);
    if (this.project.id === id) this.open(fromTemplate('blank', this.catalog), false);
    this.toast(`"${name}" is out of this browser. 📂 Open it from your computer any time.`);
  },

  // ---------- selection ----------
  select(sel) { this.selection = sel; this.renderProps(); this.plan.draw(); if (this.view3d) this.view3d.setSelection(sel); },
  findSel(sel) {
    if (!sel) return null;
    if (sel.kind === 'roof') return this.project.roofs.find(r => r.id === sel.id) || null;
    if (/^wd-/.test(sel.kind)) return this.waterFind ? this.waterFind(sel) : null;
    const L = this.level;
    const list = { wall: L.walls, opening: L.openings, room: L.rooms, item: L.items }[sel.kind];
    return list ? list.find(x => x.id === sel.id) || null : null;
  },
  pickFrom3D(pk) {
    const lv = this.project.levels.find(l => l.id === pk.levelId);
    if (lv && lv !== this.level) { this.level = lv; this.refresh(true); }
    this.setTool('select');
    this.select({ kind: pk.kind, id: pk.id });
  },
  nextRoomName() { return 'Room ' + (this.level.rooms.length + 1); },
  roofDefaults() { const last = this.project.roofs[this.project.roofs.length - 1]; return last ? { style: last.style, pitch: last.pitch, overhang: last.overhang, materialId: last.materialId } : { style: 'gable', pitch: 6, overhang: 1 }; },
  splitWallAt(w, t) { splitWall(this.level, w, t); this.commit('Split wall'); },
  focusProp(name) { const el = $(`#props [data-prop="${name}"]`); if (el) { el.focus(); el.select && el.select(); } },

  // ---------- tools ----------
  setTool(t) {
    if (this.plan.chain || this.plan.poly) this.plan.finishTool();
    this.tool = t;
    $$('.tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
    if (this.cmdPrompt) this.cmdPrompt();
    if ((t === 'opening' && (!this.activeProduct || this.activeProduct.kind !== 'opening')) ) { this.activeProduct = this.catalog.find(p => p.kind === 'opening') || null; $('#pick-cat').value = 'door'; this.renderPicker(); }
    if ((t === 'item' && (!this.activeProduct || this.activeProduct.kind !== 'object'))) { this.activeProduct = this.catalog.find(p => p.kind === 'object') || null; $('#pick-cat').value = 'cabinet'; this.renderPicker(); }
    this.plan.cv.style.cursor = t === 'select' ? 'default' : 'crosshair';
    this.status();
    this.plan.draw();
  },
  toolHint() {
    return {
      select: 'Click to select · drag to move · drag a wall end to stretch · double-click a wall to split it · Delete removes · Space+drag or right-drag pans · wheel zooms',
      wall: 'Click to start, click each corner. Type a length + Enter for exact walls. Shift = any angle, Alt = no snap. Double-click / Esc to finish.',
      room: 'Drag a rectangle for a room. Its walls are made too (turn off "Rooms make their walls" to skip).',
      roompoly: 'Click each corner of the room, then click the first corner (or double-click) to close it.',
      opening: `Click a wall to place: ${this.activeProduct ? this.activeProduct.name : 'pick a door or window on the left'}.`,
      item: `Click to place: ${this.activeProduct ? this.activeProduct.name : 'pick a product on the left'} · Q / E rotate 90°.`,
      roof: 'Drag a rectangle over the walls it covers (wall line to wall line; the overhang is added). Set style and pitch on the right.',
      measure: 'Click two points to measure.',
      ucal: 'Set scale: click both ends of something you know the length of on the picture.',
      umove: 'Drag the picture to line it up with your drawing. Press V when done.',
    }[this.tool] || '';
  },

  // Clicking a product in the picker
  useProduct(p) {
    this.activeProduct = p;
    const sel = this.selection, obj = this.findSel(sel);
    if (p.kind === 'opening') {
      if (obj && sel.kind === 'opening' && this.tool === 'select') { Object.assign(obj, { productId: p.id, type: p.openingType || obj.type, width: p.w || obj.width, height: p.h || obj.height, sill: p.sill ?? obj.sill }); this.commit('Changed to ' + p.name); }
      else this.setTool('opening');
    } else if (p.kind === 'object') {
      if (obj && sel.kind === 'item' && this.tool === 'select') { obj.productId = p.id; this.commit('Changed to ' + p.name); }
      else this.setTool('item');
    } else if (p.kind === 'floor') {
      if (obj && sel.kind === 'room') {
        if (p.ceiling) obj.ceilingId = p.id;
        else { obj.floorId = p.id; pickedFloor(obj); if (OUTDOOR_CATS.includes(p.category)) obj.outdoor = true; }
        this.commit(`${p.ceiling ? 'Ceiling' : (obj.outdoor ? 'Surface' : 'Floor')}: ${p.name}`);
      } else this.toast(OUTDOOR_CATS.includes(p.category) ? 'Draw the yard, bed, patio or drive with the Room or Shape tool, then click this to cover it.' : 'Select a room first, then click a floor to apply it.');
    } else if (p.kind === 'wall') {
      if (obj && sel.kind === 'room') {
        if (p.category === 'paint' && /ceiling/i.test(p.name)) obj.ceilingId = p.id; else obj.wallFinishId = p.id;
        this.commit('Walls: ' + p.name);
      } else if (obj && sel.kind === 'wall') {
        if (obj.exterior && EXTERIOR_CATS.includes(p.category)) obj.finishOut = p.id; else obj.finishIn = p.id;
        this.commit('Wall finish: ' + p.name);
      } else if (EXTERIOR_CATS.includes(p.category)) { this.project.settings.exteriorFinishId = p.id; this.commit('All outside walls: ' + p.name); }
      else this.toast('Select a room or a wall first, then click a finish to apply it.');
    } else if (p.kind === 'roof') {
      if (p.roofPart) { this.toast('Roof accessories are set in the Estimate tab (Roof accessories).'); }
      else if (obj && sel.kind === 'roof') { obj.materialId = p.id; this.commit('Roof: ' + p.name); }
      else if (this.project.roofs.length) { this.project.roofs.forEach(r => { r.materialId = p.id; }); this.commit('All roofs: ' + p.name); }
      else this.toast('Draw a roof first (⌂ Roof tool, or select the level and use "Auto roof").');
    } else if (p.kind === 'labor') {
      this.project.extraLines.push({ id: uid('xl'), productId: p.id, qty: 1, note: '' });
      this.commit('Added to estimate: ' + p.name);
    }
    this.renderPicker();
  },

  // ---------- UI binding ----------
  bindUI() {
    $$('.tools button').forEach(b => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    $$('.views button').forEach(b => b.addEventListener('click', () => this.setView(b.dataset.view)));
    $('#opt-ext').addEventListener('change', e => { this.wallExterior = e.target.checked; });
    $('#opt-autowalls').addEventListener('change', e => { this.autoWalls = e.target.checked; });
    $('#opt-dims').addEventListener('change', e => { this.showDims = e.target.checked; this.plan.draw(); });
    $('#opt-roofs').addEventListener('change', e => { this.showRoofs = e.target.checked; this.plan.draw(); });
    $('#plan-fit').addEventListener('click', () => this.plan.fit());
    $('#plan-zin').addEventListener('click', () => this.plan.zoomAt(this.plan.w / 2, this.plan.h / 2, 1.25));
    $('#plan-zout').addEventListener('click', () => this.plan.zoomAt(this.plan.w / 2, this.plan.h / 2, 0.8));
    $('#btn-make3d').addEventListener('click', () => this.make3D());
    $('#btn-theme').addEventListener('click', () => { const light = document.documentElement.dataset.theme !== 'light'; this.setTheme(light ? 'light' : 'dark'); });
    $('#btn-import').addEventListener('click', () => this.showImport());
    // drop a plan file anywhere on the drawing to import it
    $('#plan-pane').addEventListener('dragover', e => { if ([...(e.dataTransfer.items || [])].some(it => it.kind === 'file')) e.preventDefault(); });
    $('#plan-pane').addEventListener('drop', e => { const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])]; if (fs.some(f => IMPORT_EXT.test(f.name))) { e.preventDefault(); this.showImport(fs); } });
    $('#view-pane').addEventListener('dragover', e => { if ([...(e.dataTransfer.items || [])].some(it => it.kind === 'file')) e.preventDefault(); });
    $('#view-pane').addEventListener('drop', e => { const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])]; if (fs.some(f => IMPORT_EXT.test(f.name))) { e.preventDefault(); this.showImport(fs); } });
    $('#v-holo').addEventListener('click', async e => { const v = this.ensure3D(); const on = !v.opts.holo; e.currentTarget.classList.toggle('on', on); await v.setHolo(on); });
    $('#v-spin').addEventListener('click', e => { const v = this.ensure3D(); const on = !v.opts.spin; e.currentTarget.classList.toggle('on', on); v.setSpin(on); });
    $('#v-present').addEventListener('click', e => { const v = this.ensure3D(); if (!v.setPresent) return; const on = !v.opts.present; e.currentTarget.classList.toggle('on', on); v.setPresent(on); });
    try { $('#v-present').classList.toggle('on', localStorage.getItem('pb.present') === '1'); } catch (e) { /* storage blocked */ }
    $$('#phase-seg button').forEach(b => b.addEventListener('click', () => this.setPhase(b.dataset.phase)));
    $('#btn-rend').addEventListener('click', () => this.showRenditions());
    $('#btn-customer').addEventListener('click', async () => { if (this.customer || await this.missingOk(this.takeoffNow(), 'open')) this.setCustomer(!this.customer); });
    $('#v-phase').addEventListener('change', e => { const v = this.ensure3D(); v.opts.phaseView = e.target.value; v.rebuild(); });
    $('#v-new').addEventListener('change', e => { const v = this.ensure3D(); v.opts.highlightNew = e.target.checked; v.rebuild(); });
    $('#v-dmg').addEventListener('change', e => { const v = this.ensure3D(); v.opts.damage = e.target.checked; v.rebuild(); });
    $$('#walk-pad button').forEach(b => {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (this.view3d) this.view3d._keys.add(k); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => { if (this.view3d) this.view3d._keys.delete(k); }));
    });
    $('#v-build').addEventListener('click', () => this.make3D());
    $('#btn-undo').addEventListener('click', () => this.doUndo());
    $('#btn-redo').addEventListener('click', () => this.doRedo());
    $('#prj-name').addEventListener('change', e => { this.project.name = e.target.value.trim() || 'Untitled plan'; this.commit('Renamed'); });
    $('#btn-projects').addEventListener('click', () => this.showProjects());
    $('#btn-file').addEventListener('click', e => { e.stopPropagation(); $('#menu-file').hidden = !$('#menu-file').hidden; $('#menu-export').hidden = true; });
    document.addEventListener('click', () => { $('#menu-file').hidden = true; });
    $$('#menu-file button').forEach(b => b.addEventListener('click', () => { $('#menu-file').hidden = true; ({ save: () => this.saveToComputer(), close: () => this.saveAndClose(), open: () => this.openFromComputer(), projects: () => this.showProjects(), signout: () => { this.save && this.save(); signOut(); } })[b.dataset.file](); }));
    $('#btn-catalog').addEventListener('click', () => this.showCatalog());
    $('#btn-export').addEventListener('click', e => { e.stopPropagation(); $('#menu-export').hidden = !$('#menu-export').hidden; });
    document.addEventListener('click', () => { $('#menu-export').hidden = true; });
    $$('#menu-export button').forEach(b => b.addEventListener('click', () => this.exportAs(b.dataset.exp)));
    $('#modal-x').addEventListener('click', () => this.closeModal());
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') this.closeModal(); });
    $('#pick-cat').innerHTML = '<option value="">All products</option>' + CATEGORIES.filter(c => c[0] !== 'structure').map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('');
    $('#pick-cat').addEventListener('change', () => this.renderPicker());
    $('#pick-q').addEventListener('input', () => this.renderPicker());
    $('#pick-brand').addEventListener('change', () => this.renderPicker());
    const len = $('#len');
    len.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const ft = parseFtIn(len.value); if (this.plan.applyLength(ft)) { len.value = ''; } else this.toast('Type a length like 12, 12.5, 12\' 6" or 12-6. Click the first corner first.'); e.preventDefault(); }
      if (e.key === 'Escape') { len.value = ''; len.blur(); this.plan.finishTool(); }
    });
    // 3D options
    $('#v-roof').addEventListener('change', e => { this.ensure3D().opts.showRoof = e.target.checked; this.view3d.rebuild(); });
    $('#v-cut').addEventListener('change', e => { this.ensure3D().opts.cutaway = e.target.checked; this.view3d.rebuild(); });
    $('#v-ceil').addEventListener('change', e => { this.ensure3D().opts.ceilings = e.target.checked; this.view3d.rebuild(); });
    $('#v-level').addEventListener('change', e => { this.ensure3D().opts.upTo = +e.target.value; this.view3d.rebuild(); });
    $('#v-preset').addEventListener('change', e => { if (e.target.value) this.ensure3D().setPreset(e.target.value); e.target.value = ''; });
    $('#v-walk').addEventListener('click', e => { const v = this.ensure3D(); const on = !v.walk; v.toggleWalk(on); e.target.classList.toggle('on', on); this.status(on ? 'Walking: W A S D or arrows to move (Shift = faster), drag to look around.' : ''); });
    window.addEventListener('resize', () => { if (this.view3d) this.view3d.resize(); });
    window.addEventListener('keydown', e => this.onKey(e));
    window.addEventListener('beforeprint', () => { if (!this._printing) this.buildPrint(); });
  },

  onKey(e) {
    const tag = e.target.tagName;
    const typing = /TEXTAREA|SELECT/.test(tag) || (tag === 'INPUT' && !/checkbox|radio|button|color/.test(e.target.type));
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? this.doRedo() : this.doUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); this.doRedo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !typing) { e.preventDefault(); this.duplicateSel(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveToComputer(); return; }
    if (typing) return;
    if (this.view3d && this.view3d.walk) return;
    if ((this.tool === 'wall' && this.plan.chain) || (this.tool === 'roompoly' && this.plan.poly)) {
      if (/^[0-9.@]$/.test(e.key)) { const c = $('#cmd'); c.focus(); c.value = ''; return; }
    }
    if (e.key === ' ' && this.view !== '3d' && this.view !== 'studio' && $('#modal').hidden) { e.preventDefault(); $('#cmd').focus(); return; }
    if (e.key === 'F8') { e.preventDefault(); this.cadToggle('ortho'); return; }
    if (e.key === 'F3') { e.preventDefault(); this.cadToggle('osnap'); return; }
    if (e.key === 'F9') { e.preventDefault(); this.cadToggle('grid'); return; }
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { if (!$('#modal').hidden) return this.closeModal(); if (this.plan.chain || this.plan.poly || this.plan.measure) this.plan.finishTool(); else { this.setTool('select'); this.select(null); } return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (this.plan.deleteSelection()) e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const map = { v: 'select', w: 'wall', r: 'room', p: 'roompoly', d: 'opening', i: 'item', f: 'roof', m: 'measure' };
    if (map[k]) { this.setTool(map[k]); return; }
    if (k === 'q' || k === 'e') {
      const dlt = k === 'q' ? -90 : 90;
      if (this.tool === 'item') { this.plan.placeRot = (this.plan.placeRot + dlt + 360) % 360; this.plan.draw(); }
      else if (this.selection && this.selection.kind === 'item') { const it = this.findSel(this.selection); it.rot = (it.rot + dlt + 360) % 360; this.commit('Rotate'); }
    }
  },

  duplicateSel() {
    const s = this.selection, o = this.findSel(s); if (!o) return;
    if (s.kind === 'item') { const c = { ...o, id: uid('it'), x: o.x + 1, y: o.y + 1 }; this.level.items.push(c); this.select({ kind: 'item', id: c.id }); this.commit('Duplicate'); }
    else if (s.kind === 'room') { const c = { ...o, id: uid('rm'), name: o.name + ' copy', points: o.points.map(p => ({ x: p.x + 2, y: p.y + 2 })) }; this.level.rooms.push(c); this.select({ kind: 'room', id: c.id }); this.commit('Duplicate'); }
    else if (s.kind === 'roof') { const c = { ...o, id: uid('rf'), x: o.x + 2, y: o.y + 2 }; this.project.roofs.push(c); this.select({ kind: 'roof', id: c.id }); this.commit('Duplicate'); }
  },

  // ---------- views ----------
  async load3D() {
    if (this.view3d) return this.view3d;
    try {
      const { View3D } = await import('./view3d.js');
      this.view3d = new View3D($('#view-pane'), this);
      attachRefs(this, this.view3d);
      return this.view3d;
    } catch (e) {
      console.error(e);
      $('#view-pane').innerHTML = '<p style="padding:30px">The 3D view could not start on this device (WebGL is off or unavailable). The plan and estimate still work.</p>';
      return null;
    }
  },
  async setView(v) {
    this.view = v;
    $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    const stage = $('#stage');
    stage.classList.toggle('split', v === 'split');
    $('#plan-pane').hidden = !(v === 'plan' || v === 'split');
    $('#view-pane').hidden = !(v === '3d' || v === 'split' || v === 'studio');
    $('#est-pane').hidden = v !== 'estimate';
    const full = v === 'estimate' || v === 'studio';
    $('.left').style.display = full ? 'none' : '';
    $('.right').style.display = full ? 'none' : '';
    stage.classList.toggle('studio', v === 'studio');
    this.plan.resize();
    if (v !== 'studio' && this.closeStudio) this.closeStudio();
    if (v === '3d' || v === 'split' || v === 'studio') {
      const first = !this.view3d || !this.view3d.shown;
      const v3 = await this.load3D();
      if (v3) {
        v3.shown = true; v3.visible = true; let wait = null; v3.hold(); try {   /* patch PBSIMPLE: one drawing for all of this */
        if (first && v !== 'studio') { wait = Object.assign(document.createElement('div'), { className: 'v3-wait', textContent: 'Getting the 3D ready…' }); wait.setAttribute('role', 'status'); $('#view-pane').append(wait); await new Promise(r => setTimeout(r, 30)); await v3.warm(); if (this.view !== v) return; }
        v3.resize();
        if (v === 'studio') { if (v3.walk) { v3.toggleWalk(false); this.onWalk(false); } this.openStudio(); }
        else { v3.rebuild(); if (first || !this._fitted3d) { v3.fit(); this._fitted3d = true; } this.renderLevelSelect(); } if (wait) await v3.ready(); } finally { if (wait) wait.remove(); v3.release(v3.visible); }
      }
    } else if (this.view3d) this.view3d.visible = false;
    if (v === 'estimate') this.renderEstimate();
  },
  // ---------- work phase being drawn ----------
  setPhase(p) {
    setDrawPhase(p);
    $$('#phase-seg button').forEach(b => b.classList.toggle('on', b.dataset.phase === getDrawPhase()));
    this.status({ existing: 'Drawing EXISTING: what is there today (not priced).', new: 'Drawing NEW work (priced).', demo: 'Drawing DEMOLITION: what gets torn out (priced as demo).' }[getDrawPhase()]);
  },

  // ---------- walk-through card ----------
  onWalk(on) {
    $('#walk-pad').hidden = !on; $('#walk-hud').hidden = true;
    if (!on) { $('#v-walk').classList.remove('on'); this.status(''); }
  },
  onEnterRoom(r) {
    const hud = $('#walk-hud');
    if (!r) { hud.classList.add('fade'); return; }
    const f = id => (findProduct(this.catalog, id) || {}).name || '';
    const st = styleById(r.style || '');
    hud.innerHTML = '';
    hud.append(...[h('h4', {}, r.name), st ? h('div', { class: 'hud-row' }, st.name + ' style') : null,
      r.floorId ? h('div', { class: 'hud-row' }, (r.outdoor ? 'Surface: ' : 'Floor: ') + f(r.floorId)) : null,
      r.wallFinishId && !r.outdoor ? h('div', { class: 'hud-row' }, 'Walls: ' + f(r.wallFinishId)) : null,
      damageOn() && r.damaged ? h('div', { class: 'hud-dmg' }, '⚠ Damage: ' + (r.damage || 'marked damaged')) : null,
      (r.photos || []).length ? h('div', { class: 'hud-ph' }, ...r.photos.slice(0, 4).map(src => h('img', { src, alt: '', onclick: () => this.viewPhoto(src) }))) : null].filter(Boolean));
    hud.hidden = false; hud.classList.add('fade'); requestAnimationFrame(() => hud.classList.remove('fade'));
  },

  setTheme(t, quiet) {
    if (t === 'light') document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('pb.theme', t); } catch (e) { /* ignore */ }
    if (!quiet && this.plan) this.plan.draw();
  },
  // ---------- customer view: no prices anywhere ----------
  setCustomer(on, quiet) {
    if (!on && this.customer && !quiet) { ask('Leave customer view and show prices again?', { ok: 'Show prices' }).then(y => { if (y) this.setCustomer(false, 'asked'); }); return; }
    if (quiet === 'asked') quiet = false;
    this.customer = !!on;
    document.body.classList.toggle('customer', this.customer);
    $('#btn-customer').classList.toggle('on', this.customer);
    $('#btn-customer').textContent = this.customer ? '👁 Customer view: ON' : '👁 Customer view';
    $('.views [data-view="estimate"]').textContent = this.customer ? 'Scope' : 'Estimate';
    try { localStorage.setItem('pb.customer', this.customer ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.view3d && this.view3d.visible && !quiet) this.view3d.rebuild();
    if (this.project) this.refresh(true);
  },

  // ---------- renditions: saved versions of the house ----------
  async showRenditions() {
    const P = this.project;
    const body = h('div', {});
    const snap = () => { const c = JSON.parse(JSON.stringify(P)); delete c.renditions; return { levels: c.levels, roofs: c.roofs, settings: c.settings, style: c.style, extraLines: c.extraLines }; };
    const thumb = async () => { try { const v = await this.load3D(); if (!v) return ''; const hidden = $('#view-pane').hidden; if (hidden) { $('#view-pane').hidden = false; v.visible = true; v.resize(); } v.rebuild(); v.fit(); const url = await shrinkImage(v.screenshot(), 480); if (hidden) { $('#view-pane').hidden = true; v.visible = false; this.plan.resize(); } return url; } catch (e) { return ''; } };
    const draw = () => {
      body.innerHTML = '';
      body.append(h('h2', {}, 'Renditions'));
      body.append(h('p', { class: 'hint', style: 'margin:0 0 10px;font-size:13px' }, 'Save versions of this house (styles, colors, materials, furniture, the addition) and switch between them to compare with the customer.'));
      const name = h('input', { placeholder: 'Name, e.g. Option A – white farmhouse', style: 'min-width:280px' });
      body.append(h('div', { class: 'row' }, name, h('button', { class: 'btn primary', onclick: async () => {
        const r = { id: uid('rd'), name: name.value.trim() || `Rendition ${P.renditions.length + 1}`, created: new Date().toISOString(), thumb: await thumb(), snapshot: snap() };
        P.renditions.push(r); this.commit('Saved rendition: ' + r.name); draw();
      } }, '💾 Save current as a rendition')));
      const grid = h('div', { class: 'rend-grid' });
      if (!P.renditions.some(r => !r.archived)) grid.append(h('p', { class: 'hint' }, 'No renditions yet.'));
      P.renditions.filter(r => !r.archived).forEach(r => grid.append(h('div', { class: 'card' }, r.thumb ? h('img', { src: r.thumb, alt: r.name }) : h('img', { alt: '' }), h('h4', {}, r.name), h('p', {}, new Date(r.created).toLocaleString()),
        h('div', { class: 'row' },
          h('button', { class: 'btn small primary', onclick: async () => { if (!(await ask(`Show "${r.name}"? The current design is replaced (save it as a rendition first to keep it). ↶ Undo brings it back.`, { ok: 'Show it' }))) return; Object.assign(P, JSON.parse(JSON.stringify(r.snapshot))); this.level = P.levels[0]; this.closeModal(); this.commit('Showing: ' + r.name); if (this.view3d && !$('#view-pane').hidden) this.view3d.rebuild(); } }, 'Show'),
          h('button', { class: 'btn small', onclick: async () => { r.snapshot = snap(); r.thumb = await thumb(); r.created = new Date().toISOString(); this.commit('Updated: ' + r.name); draw(); } }, 'Update'),
          h('button', { class: 'btn small', title: 'Archive: hidden from this list, kept with the job', onclick: () => { r.archived = new Date().toISOString(); this.commit('Archived rendition'); draw(); } }, 'Archive')))));
      const arch = P.renditions.filter(r => r.archived);
      if (arch.length) body.append(h('details', { class: 'rend-arch' }, h('summary', {}, `Archived renditions (${arch.length})`), ...arch.map(r => h('div', { class: 'row' }, h('span', {}, r.name), h('button', { class: 'btn small', onclick: () => { delete r.archived; this.commit('Restored rendition'); draw(); } }, 'Restore')))));
      body.append(grid);
    };
    draw(); this.modal(body);
  },

  // ---------- enter an Xactimate (or any) estimate: lines + remembered prices ----------
  enterEstimate(roomId) {
    const P = this.project;
    const rooms = []; P.levels.forEach(l => l.rooms.forEach(r => rooms.push([r.id, `${l.name}: ${r.name}`])));
    const roomSel = select([['', 'No room (whole job)'], ...rooms], roomId || '', () => {});
    const paste = h('textarea', { class: 'paste-box', placeholder: 'Paste lines from your Xactimate estimate (Excel or PDF text), one per line, e.g.\nRFG 300S  R&R Laminated comp. shingle roofing  25.33 SQ  285.40\nDRY 1/2  Drywall 1/2"  412 SF 2.36\nor type them in the table below.' });
    const remember = h('input', { type: 'checkbox', checked: true });
    const rows = [];
    const tb = h('tbody');
    const addRow = (r = {}) => {
      const f = { code: h('input', { value: r.code || '', placeholder: 'CAT SEL', style: 'width:90px;text-transform:uppercase' }), name: h('input', { value: r.name || '', placeholder: 'Description', style: 'min-width:240px' }), act: select([['', '—'], ['R&R', 'R&R'], ['Replace', 'Replace'], ['Remove', 'Remove'], ['Detach & reset', 'D&R']], r.act || '', () => {}), qty: h('input', { type: 'number', step: '0.01', value: r.qty ?? '', style: 'width:80px' }), unit: h('input', { value: r.unit || 'EA', style: 'width:52px;text-transform:uppercase' }), price: h('input', { type: 'number', step: '0.01', value: r.price ?? '', style: 'width:90px', class: 'price-only' }) };
      // a known code fills in its description, unit and last price
      f.code.addEventListener('change', () => { const e = learnedPrice(f.code.value); if (e) { if (!f.name.value) f.name.value = e.desc; if (!f.unit.value || f.unit.value === 'EA') f.unit.value = e.unit || f.unit.value; if (!f.price.value) f.price.value = e.replace; } });
      rows.push(f);
      tb.append(h('tr', {}, h('td', {}, f.code), h('td', {}, f.name), h('td', {}, f.act), h('td', {}, f.qty), h('td', {}, f.unit), h('td', { class: 'price-only' }, f.price)));
    };
    const body = h('div', {},
      h('h2', {}, '✍ Enter an estimate'),
      h('p', { class: 'hint', style: 'margin:0 0 8px;font-size:13px' }, 'Type or paste the lines of your Xactimate estimate. They go on this job (tied to a room so the model shows where the damage is and what will be done), and their prices are remembered for your next estimates. Customers never see prices.'),
      field('Room', roomSel), paste,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { parseEstimateText(paste.value).forEach(addRow); paste.value = ''; } }, '↓ Read pasted lines'), h('button', { class: 'btn', onclick: () => addRow() }, '+ Blank line')),
      h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, ['Code', 'Description', 'Activity', 'Qty', 'Unit'].map(x => h('th', {}, x)), h('th', { class: 'price-only' }, 'Unit price'))), tb),
      h('label', { class: 'row price-only', style: 'align-items:center;gap:6px' }, remember, 'Remember these prices (GrayCo price memory)'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => {
        const good = rows.map(f => ({ code: normCode(f.code.value), name: f.name.value.trim(), act: f.act.value, qty: num(f.qty.value), unit: f.unit.value.trim().toUpperCase() || 'EA', price: f.price.value === '' ? null : num(f.price.value) })).filter(x => x.name || x.code);
        if (!good.length) { this.toast('Add at least one line.'); return; }
        good.forEach(x => P.extraLines.push({ id: uid('xl'), code: x.code, name: (x.act ? x.act + ' ' : '') + (x.name || x.code), unit: x.unit, qty: x.qty, price: x.price ?? (learnedPrice(x.code) || {}).replace ?? 0, labor: 0, category: 'other', roomId: roomSel.value || '', note: 'Entered estimate' }));
        if (remember.checked) rememberPrices(good.filter(x => x.code && x.price != null));
        if (roomSel.value && damageOn()) P.levels.forEach(l => l.rooms.forEach(r => { if (r.id === roomSel.value) r.damaged = true; }));
        this._book = null; this.closeModal(); this.commit(`${good.length} estimate line${good.length > 1 ? 's' : ''} added`);
      } }, 'Add to this job')));
    addRow();
    this.modal(body);
  },

  // 🏗 Make 3D: open the 3D view and watch the model build itself.
  async make3D() {
    if (this.view === 'studio') { const b = $('#st-play'); if (b) b.click(); return; }
    if (this.view !== '3d' && this.view !== 'split') await this.setView('3d');
    const v = this.view3d; if (!v) return;
    if (v.walk) { v.toggleWalk(false); $('#v-walk').classList.remove('on'); }
    v.rebuild(); v.fit();
    this.status('Building… click the 3D view to skip to the finished model.');
    v.playBuild({ onDone: () => this.status('') });
  },
  renderLevelSelect() {
    const s = $('#v-level'); const cur = this.view3d ? this.view3d.opts.upTo : -1;
    s.innerHTML = '<option value="-1">All levels</option>' + this.project.levels.map((l, i) => `<option value="${i}">Up to ${esc(l.name)}</option>`).join('');
    s.value = String(cur);
  },

  // ---------- levels bar ----------
  renderLevels() {
    const bar = $('#levels'); bar.innerHTML = '';
    this.project.levels.forEach(l => {
      bar.append(h('button', { class: l === this.level ? 'on' : '', onclick: () => { this.level = l; this.selection = null; this.plan.cancel(); this.refresh(true); }, ondblclick: () => this.select(null) }, l.name));
    });
    bar.append(h('button', { title: 'Add a level above', onclick: () => this.addLevel() }, '＋ Level'));
    const lv = this.takeoff && this.takeoff.summary.levels.find(x => x.id === this.level.id);
    if (lv) bar.append(h('span', { class: 'lv-meta' }, h('span', { class: 'lv-hi' }, this.level.name + ': '), (this.takeoff.wallsNotSure || []).some(x => x.id === this.level.id) || (this.customer && this.takeoff.held.some(x => x.id === this.level.id)) ? (this.customer ? '' : 'walls not sure, needs measuring') : `${Math.round(lv.floorArea).toLocaleString()} SF`, h('span', { class: 'lv-hi' }, (this.customer && noSizesOut(this.level) ? '' : ` · walls ${fmtFtIn(this.level.height)} high`) + ` · ${this.level.walls.length} walls`), ` · ${this.level.rooms.length} rooms`));
    if (this.view3d) this.renderLevelSelect();
  },
  addLevel() {
    const below = this.project.levels[this.project.levels.length - 1];
    this.modal(h('div', {},
      h('h2', {}, 'Add a level'),
      h('div', { class: 'grid-cards' },
        h('div', { class: 'card' }, h('h4', {}, 'Copy the outside walls'), h('p', {}, `Starts the new floor with the outside walls of ${below.name}.`), h('button', { class: 'btn primary', onclick: () => this._addLevel(true) }, 'Add with outside walls')),
        h('div', { class: 'card' }, h('h4', {}, 'Empty level'), h('p', {}, 'A blank floor above. Good for a bonus room or a partial second story.'), h('button', { class: 'btn', onclick: () => this._addLevel(false) }, 'Add empty level')),
      )));
  },
  _addLevel(copyExt) {
    const below = this.project.levels[this.project.levels.length - 1];
    const n = this.project.levels.length;
    const L = newLevel(n === 1 ? 'Second floor' : n === 2 ? 'Third floor' : `Level ${n + 1}`, 8);
    if (copyExt) below.walls.filter(w => w.exterior).forEach(w => L.walls.push({ ...w, id: uid('w'), a: { ...w.a }, b: { ...w.b } }));
    this.project.levels.push(L); restack(this.project);
    // roofs on the level below move up to the new top level when they covered the whole footprint
    this.level = L; this.closeModal(); this.commit('Add level');
  },

  // ---------- product picker ----------
  renderPicker() {
    const cat = $('#pick-cat').value, q = $('#pick-q').value.trim().toLowerCase(), brand = $('#pick-brand').value;
    const brands = [...new Set(this.catalog.filter(p => !cat || p.category === cat).map(p => p.brand).filter(Boolean))].sort();
    const bs = $('#pick-brand'); const keep = brands.includes(brand) ? brand : '';
    bs.innerHTML = '<option value="">All brands</option>' + brands.map(b => `<option>${esc(b)}</option>`).join(''); bs.value = keep;
    const list = $('#pick-list'); list.innerHTML = '';
    const items = this.catalog.filter(p => !p.archived && !p.style && (!cat || p.category === cat) && (!keep || p.brand === keep) && (!q || q.split(/\s+/).every(w => productText(p).includes(w))));
    if (!items.length) list.append(h('p', { class: 'hint' }, 'No products. Add some in More, Catalog and prices.'));
    items.forEach(p => {
      list.append(h('div', { class: 'pcard' + (this.activeProduct && this.activeProduct.id === p.id ? ' on' : ''), title: p.notes || p.name, onclick: () => this.useProduct(p) },
        swatch(p), h('div', {}, h('div', { class: 'nm' }, p.name), (p.brand || p.colorName || p.finish || p.material) ? h('div', { class: 'pr' }, [p.brand && !p.name.includes(p.brand) ? p.brand : '', p.colorName && !p.name.includes(p.colorName) ? p.colorName : '', p.material && !p.name.includes(p.material) ? p.material : '', p.finish].filter(Boolean).join(' · ')) : null, h('div', { class: 'pr' }, h('span', { class: 'price-only' }, this.pickPrice(p)), (p.w ? ` · ${fmtFtIn(p.w)}${p.d ? ' × ' + fmtFtIn(p.d) : ''}${p.h ? ' × ' + fmtFtIn(p.h) : ''}` : '')))));
    // (in customer view the price part is hidden by CSS)
    });
  },

  // The price shown on a product card: a starting (placeholder) price nobody entered is not a price — "price needed".
  pickPrice(p) {
    const D = defaultsMap(), noPh = !this.project || excludesPlaceholders(this.project);
    const pm = noPh && isPlaceholder(p, 'price', D), pl = noPh && isPlaceholder(p, 'labor', D);
    const v = (pm ? 0 : +p.price || 0) + (pl ? 0 : +p.labor || 0);
    if (!(v > 0)) return 'price needed';
    return `${money(v)} / ${p.unit}` + (pm || pl ? ` + ${pm ? 'material' : 'labor'} price needed` : '');
  },

  // ---------- properties panel ----------
  renderProps() {
    const el = $('#props'); el.innerHTML = '';
    const sel = this.selection, obj = this.findSel(sel);
    if (!obj) return this.renderProjectProps(el);
    if (/^wd-/.test(sel.kind)) return this.renderWaterProps(el, sel, obj);
    const P = this.project, s = P.settings;
    const set = (fn, label) => () => { fn(); this.commit(label || 'Changed'); };
    if (sel.kind === 'wall') {
      const w = obj, L = wallLength(w);
      el.append(h('h3', {}, w.exterior ? 'Outside wall' : 'Inside wall'), h('div', { class: 'sub' }, `${fmtFtIn(L)} long · ${Math.round(L * (w.height || this.level.height))} SF per side`));
      el.append(lengthField('Length', L, v => { if (v > 0.1) { const d = wallDir(w); w.b = { x: w.a.x + d.x * v, y: w.a.y + d.y * v }; this.commit('Wall length'); } }, 'length'));
      el.append(field('Thickness (in)', h('input', { type: 'number', step: '0.5', min: '2', value: +(w.thickness * 12).toFixed(2), onchange: e => { w.thickness = Math.max(2, num(e.target.value, 4.5)) / 12; this.commit('Wall thickness'); } })));
      el.append(lengthField('Height', w.height || 0, v => { w.height = v > 0 ? v : 0; this.commit('Wall height'); }, '', `Blank = level height (${fmtFtIn(this.level.height)})`));
      el.append(field('Outside wall', h('input', { type: 'checkbox', checked: w.exterior, onchange: e => { w.exterior = e.target.checked; w.thickness = w.exterior ? s.extThick : s.intThick; this.commit('Wall type'); } })));
      if (w.exterior) el.append(field('Outside finish', productSelect(this.catalog, p => p.kind === 'wall' && EXTERIOR_CATS.includes(p.category), w.finishOut, v => { w.finishOut = v; this.commit('Outside finish'); }, `Project default`)));
      el.append(field('Inside face', productSelect(this.catalog, p => p.kind === 'wall' && p.category === 'drywall', w.finishIn, v => { w.finishIn = v; this.commit('Inside finish'); }, 'Project drywall')));
      el.append(h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => this.splitWallAt(w, 0.5) }, 'Split in half'),
        h('button', { class: 'btn small', onclick: () => { const a = w.a; w.a = w.b; w.b = a; this.level.openings.forEach(o => { if (o.wallId === w.id) o.t = 1 - o.t; }); this.commit('Flip wall'); } }, 'Flip direction'),
        h('button', { class: 'btn small danger', onclick: () => this.plan.deleteSelection() }, 'Delete')));
    } else if (sel.kind === 'opening') {
      const o = obj, w = this.level.walls.find(x => x.id === o.wallId), L = w ? wallLength(w) : 0;
      el.append(h('h3', {}, { door: 'Door', window: 'Window', slider: 'Sliding door', garage: 'Garage door', opening: 'Opening' }[o.type] || 'Opening'), h('div', { class: 'sub' }, `${fmtFtIn(o.width)} × ${fmtFtIn(o.height)}` + (o.sill ? ` · sill ${fmtFtIn(o.sill)}` : '')));
      const oSrc = sourceOf(o, 'product', o.productId);
      if (oSrc) el.append(h('div', { class: 'src-tags' }, h('span', { class: 'src-tag ' + oSrc, title: oSrc === 'plan' ? 'Read from the plans (schedule, notes or the IFC)' : oSrc === 'std' ? 'The build standard' : 'Picked by hand' }, 'Product: ' + SOURCE_TAG[oSrc])));
      el.append(field('Product', productSelect(this.catalog, p => p.kind === 'opening', o.productId, v => { const p = findProduct(this.catalog, v); o.productId = v; if (p) Object.assign(o, { type: p.openingType || o.type, width: p.w || o.width, height: p.h || o.height, sill: p.sill ?? o.sill }); this.commit('Product'); }, 'None (not priced)')));
      el.append(field('Type', select([['door', 'Door'], ['window', 'Window'], ['slider', 'Sliding door'], ['garage', 'Garage door'], ['opening', 'Cased opening']], o.type, v => { o.type = v; this.commit('Type'); })));
      el.append(lengthField('Width', o.width, v => { if (v > 0.5 && v < L) { o.width = v; this.commit('Width'); } }));
      el.append(lengthField('Height', o.height, v => { if (v > 0.5) { o.height = v; this.commit('Height'); } }));
      el.append(lengthField('Sill height', o.sill || 0, v => { o.sill = Math.max(0, v || 0); this.commit('Sill'); }));
      if (w) el.append(lengthField('From wall start', o.t * L - o.width / 2, v => { const c = Math.max(o.width / 2, Math.min(L - o.width / 2, v + o.width / 2)); o.t = c / L; this.commit('Position'); }, '', 'Edge of the opening from the start of the wall'));
      if (o.type === 'door') el.append(h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: set(() => { o.hinge = o.hinge === 'right' ? 'left' : 'right'; }, 'Hinge side') }, '⇆ Hinge side'),
        h('button', { class: 'btn small', onclick: set(() => { o.flip = !o.flip; }, 'Swing') }, '⇅ Swing in / out')));
      el.append(h('div', { class: 'row' }, h('button', { class: 'btn small danger', onclick: () => this.plan.deleteSelection() }, 'Delete')));
    } else if (sel.kind === 'room') {
      const r = obj, st = roomStats(r, this.level);
      el.append(h('h3', {}, r.name), h('div', { class: 'sub' }, `${Math.round(st.area)} SF floor · ${fmtFtIn(st.perim)} around`));
      el.append(field('Name', h('input', { 'data-prop': 'name', value: r.name, onchange: e => { r.name = e.target.value || 'Room'; this.commit('Room name'); } })));
      el.append(field('Outside area', h('input', { type: 'checkbox', title: 'Yard, bed, patio, drive or deck: priced by its surface only (no walls, ceiling or trim)', checked: !!r.outdoor, onchange: e => { r.outdoor = e.target.checked; this.commit(r.outdoor ? 'Outside area' : 'Inside room'); } })));
      if (r.outdoor) {
        el.append(field('Surface', productSelect(this.catalog, p => p.kind === 'floor' && !p.ceiling, r.floorId, v => { r.floorId = v; this.commit('Surface'); }, 'None')));
        el.append(field('Under it', productSelect(this.catalog, p => p.kind === 'floor' && (p.category === 'landscape' || p.category === 'hardscape'), r.underId || '', v => { r.underId = v; this.commit('Under layer'); }, 'Nothing')));
        const fp = findProduct(this.catalog, r.floorId);
        if (fp && fp.pool) {
          el.append(field('Coping', productSelect(this.catalog, p => p.poolPart === 'coping', r.copingId || 'od-pool-coping-travertine', v => { r.copingId = v; this.commit('Coping'); })));
          el.append(field('Waterline tile', productSelect(this.catalog, p => p.poolPart === 'tile', r.poolTileId || 'od-pool-tile', v => { r.poolTileId = v; this.commit('Waterline tile'); })));
          el.append(field('Spa', h('input', { type: 'checkbox', checked: !!r.spa, onchange: e => { r.spa = e.target.checked; this.commit(r.spa ? 'Spa added' : 'Spa removed'); } })));
          el.append(field('Depth', select([['3-6', "3′ to 6′"], ['3-8', "3′ to 8′ (diving)"], ['4', "4′ flat"]], r.poolDepth || '3-6', v => { r.poolDepth = v; this.commit('Pool depth'); })));
        } else {
          el.append(field('Border', productSelect(this.catalog, p => p.kind === 'floor' && (p.border || p.category === 'hardscape'), r.borderId || '', v => { r.borderId = v; if (v && !(r.borderWidth > 0)) r.borderWidth = 1; this.commit('Border'); }, 'None')));
          if (r.borderId) el.append(lengthField('Border width', r.borderWidth || 1, v => { r.borderWidth = Math.max(0, v || 0); this.commit('Border width'); }));
        }
        el.append(h('div', { class: 'row' },
          h('button', { class: 'btn small', id: 'area-smooth', title: 'Rounds the corners into curves (beds, pools, walks)', onclick: () => { r.points = smoothPoly(r.points); this.commit('Curved edges'); } }, '◠ Smooth curves'),
          h('button', { class: 'btn small', title: 'Turns this area into a kidney shape that fits its size (for a pool)', onclick: () => { r.points = kidneyPts(bbox(r.points)); this.commit('Kidney shape'); } }, '⬭ Kidney shape')));
      } else {
        const tags = [['floor', 'Floor', r.floorId], ['wall', 'Walls', r.wallFinishId], ['ceiling', 'Ceiling', r.ceilingId], ['base', 'Base', r.baseboardId]].map(([k, n, v]) => [n, sourceOf(r, k, v)]).filter(x => x[1]);
        if (tags.length) el.append(h('div', { class: 'src-tags' }, ...tags.map(([n, sv]) => h('span', { class: 'src-tag ' + sv, title: sv === 'plan' ? 'Read from the plans' : sv === 'std' ? 'The build standard' : 'Picked by hand' }, `${n}: ${SOURCE_TAG[sv]}`))));
        el.append(field('Floor', productSelect(this.catalog, p => p.kind === 'floor' && !p.ceiling, r.floorId, v => { r.floorId = v; pickedFloor(r); this.commit('Floor'); }, 'None')));
        if (floorGuess(r)) el.append(h('div', { class: 'warn', 'data-floorguess': '1' }, 'Nobody picked this floor. It is only a look, not counted.'), r.floorId ? h('button', { class: 'btn small', 'data-floorok': '1', onclick: () => { pickedFloor(r); this.commit('Floor picked'); this.renderProps(); } }, 'This floor is right') : '');   // patch NOFLOOR
        el.append(field('Walls', productSelect(this.catalog, p => p.kind === 'wall' && !['drywall', 'trim', 'siding', 'masonry'].includes(p.category), r.wallFinishId, v => { r.wallFinishId = v; this.commit('Wall finish'); }, 'None')));
        el.append(field('Ceiling', productSelect(this.catalog, p => (p.kind === 'wall' && p.category === 'paint') || p.ceiling, r.ceilingId, v => { r.ceilingId = v; this.commit('Ceiling'); }, 'Project default')));
        el.append(lengthField('Ceiling height', r.height || 0, v => { r.height = v > 0 ? v : 0; this.commit('Ceiling height'); }, '', `Blank = level height (${fmtFtIn(this.level.height)})`));
        el.append(field('Baseboard', h('input', { type: 'checkbox', checked: r.baseboard !== false, onchange: e => { r.baseboard = e.target.checked; this.commit('Baseboard'); } })));
        if (r.baseboard !== false) el.append(field('Base', productSelect(this.catalog, p => p.kind === 'wall' && (p.category === 'trim' || /base/i.test(p.name)), r.baseboardId || '', v => { r.baseboardId = v; this.commit('Base'); }, 'Project default')));
      }
      if (r.points.length === 4) {
        const b = bbox(r.points);
        el.append(lengthField('Width (E–W)', b.w, v => { if (v > 0.5) { r.points = r.points.map(p => ({ x: b.x + (p.x - b.x) * v / b.w, y: p.y })); this.commit('Room size'); } }));
        el.append(lengthField('Depth (N–S)', b.h, v => { if (v > 0.5) { r.points = r.points.map(p => ({ x: p.x, y: b.y + (p.y - b.y) * v / b.h })); this.commit('Room size'); } }));
      }
      if (r.outdoor) el.append(h('div', { class: 'kv' }, h('span', {}, 'Area'), h('b', {}, Math.round(st.area) + ' SF'), h('span', {}, 'Edge'), h('b', {}, fmtFtIn(st.perim))));
      else el.append(h('div', { class: 'kv' },
        h('span', {}, 'Floor area'), h('b', {}, Math.round(st.area) + ' SF'),
        h('span', {}, 'Wall area (less openings)'), h('b', {}, Math.round(st.wallArea) + ' SF'),
        h('span', {}, 'Ceiling area'), h('b', {}, Math.round(st.area) + ' SF'),
        h('span', {}, 'Baseboard'), h('b', {}, fmtFtIn(st.baseLF)),
        h('span', {}, 'Doors / windows on its walls'), h('b', {}, String(st.openings))));
      el.append(field('Notes', h('textarea', { rows: 2, value: r.notes || '', placeholder: 'Notes', onchange: e => { r.notes = e.target.value; this.commit('Notes'); } }), true));
      el.append(h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => { const n = wallsForRoom(this.level, r.points, s, false).length; this.commit(n ? `${n} walls added` : 'Walls already there'); } }, 'Make its walls'),
        h('button', { class: 'btn small', onclick: () => this.duplicateSel() }, 'Duplicate'),
        h('button', { class: 'btn small danger', onclick: () => this.plan.deleteSelection() }, 'Delete')));
    } else if (sel.kind === 'item') {
      const it = obj, p = findProduct(this.catalog, it.productId);
      el.append(h('h3', {}, it.label || (p ? p.name : 'Item')), h('div', { class: 'sub price-only' }, p ? `${money(+p.price + +p.labor)} / ${p.unit}` + (p.unit === 'LF' ? ` × ${fmtFtIn(it.w)} = ${money((+p.price + +p.labor) * it.w)}` : '') : 'Not in the catalog'));
      el.append(field('Product', productSelect(this.catalog, x => x.kind === 'object', it.productId, v => { it.productId = v; this.commit('Product'); })));
      el.append(field('Label', h('input', { value: it.label || '', placeholder: 'Optional', onchange: e => { it.label = e.target.value; this.commit('Label'); } })));
      el.append(lengthField('Width', it.w, v => { if (v > 0.05) { it.w = v; this.commit('Size'); } }));
      el.append(lengthField('Depth', it.d, v => { if (v > 0.05) { it.d = v; this.commit('Size'); } }));
      el.append(lengthField('Height', it.h, v => { if (v > 0.05) { it.h = v; this.commit('Size'); } }));
      el.append(lengthField('Off the floor', it.elev || 0, v => { it.elev = Math.max(0, v || 0); this.commit('Height off floor'); }));
      el.append(field('Rotation °', h('input', { type: 'number', step: '15', value: it.rot, onchange: e => { it.rot = ((num(e.target.value) % 360) + 360) % 360; this.commit('Rotate'); } })));
      el.append(h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: set(() => { it.rot = (it.rot + 90) % 360; }, 'Rotate') }, '↻ 90°'),
        h('button', { class: 'btn small', onclick: () => this.duplicateSel() }, 'Duplicate (Ctrl+D)'),
        h('button', { class: 'btn small danger', onclick: () => this.plan.deleteSelection() }, 'Delete')));
    } else if (sel.kind === 'roof') {
      const r = obj, m = roofMeasure(r);
      el.append(h('h3', {}, 'Roof'), h('div', { class: 'sub' }, `${m.squares.toFixed(2)} squares (${Math.round(m.area)} SF) before waste`));
      el.append(field('Style', select([['gable', 'Gable'], ['hip', 'Hip'], ['shed', 'Shed'], ['flat', 'Flat / low slope']], r.style, v => { r.style = v; if (v === 'flat') { r.pitch = 0; } else if (!r.pitch) r.pitch = 6; this.commit('Roof style'); })));
      if (r.style !== 'flat') el.append(field('Pitch (x/12)', h('input', { type: 'number', step: '0.5', min: '0', max: '24', value: r.pitch, onchange: e => { r.pitch = Math.max(0, Math.min(24, num(e.target.value, 6))); this.commit('Pitch'); } })));
      if (r.style !== 'flat') el.append(field('Ridge runs', select([['auto', 'Along the long side'], ['x', 'East – west'], ['y', 'North – south']], r.ridge, v => { r.ridge = v; this.commit('Ridge'); })));
      el.append(lengthField('Overhang', r.overhang, v => { r.overhang = Math.max(0, v || 0); this.commit('Overhang'); }));
      if (r.style === 'flat') el.append(lengthField('Parapet', r.parapet || 0, v => { r.parapet = Math.max(0, v || 0); this.commit('Parapet'); }));
      el.append(field('Covering', productSelect(this.catalog, p => p.kind === 'roof' && !p.roofPart, r.materialId, v => { r.materialId = v; this.commit('Roof covering'); })));
      el.append(field('Layers to tear off', h('input', { type: 'number', min: '0', max: '4', step: '1', value: r.layers ?? 1, onchange: e => { r.layers = Math.max(0, Math.min(4, Math.round(num(e.target.value, 1)))); this.commit('Layers'); } })));
      el.append(field('Sits on', select(this.project.levels.map(l => [l.id, l.name]), r.levelId, v => { r.levelId = v; this.commit('Roof level'); })));
      el.append(lengthField('Width (E–W)', r.w, v => { if (v > 1) { r.w = v; this.commit('Roof size'); } }));
      el.append(lengthField('Depth (N–S)', r.d, v => { if (v > 1) { r.d = v; this.commit('Roof size'); } }));
      el.append(h('div', { class: 'kv' },
        h('span', {}, 'Squares'), h('b', {}, m.squares.toFixed(2)),
        h('span', {}, 'Pitch factor'), h('b', {}, m.factor.toFixed(3)),
        h('span', {}, 'Ridge'), h('b', {}, fmtFtIn(m.ridge)),
        h('span', {}, 'Hips'), h('b', {}, fmtFtIn(m.hips)),
        h('span', {}, 'Eaves'), h('b', {}, fmtFtIn(m.eaves)),
        h('span', {}, 'Rakes'), h('b', {}, fmtFtIn(m.rakes)),
        h('span', {}, 'Ridge height above walls'), h('b', {}, fmtFtIn(m.rise))));
      if (damageOn()) el.append(field('Damaged', h('input', { type: 'checkbox', checked: !!r.damaged, onchange: e => { r.damaged = e.target.checked; this.commit(r.damaged ? 'Marked damaged' : 'Not damaged'); } })));
      el.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => this.duplicateSel() }, 'Duplicate'), h('button', { class: 'btn small danger', onclick: () => this.plan.deleteSelection() }, 'Delete')));
    }
    // every drawn thing has a work phase
    el.append(h('hr', { class: 'sep' }), field('Work phase', select(PHASES, obj.phase || 'new', v => { obj.phase = v; this.commit(PHASES.find(x => x[0] === v)[1]); }), false));
    if (sel.kind === 'item' && sel.kind) el.append(h('p', { class: 'hint', style: 'margin:4px 0' }, 'In 3D: click it, then drag to move it. Q / E turn it.'));
    if (sel.kind === 'room') this.renderRoomExtras(el, obj);
  },

  // Room: style, furnish, damage & repair, photos.
  renderRoomExtras(el, r) {
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Style & furniture'));
    el.append(field('Room style', select([['', 'Choose…'], ...STYLES.map(x => [x.id, x.name])], r.style || '', v => { if (!v) return; const done = applyStyle(this.project, v, { kind: 'room', roomId: r.id }, this.catalog); this.commit(`${styleById(v).name}: ${done.join(', ') || 'no change'}`); })));
    el.append(h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => { const n = autoFurnish(this.level, [r], r.style || this.project.style || 'farmhouse', this.catalog); this.commit(n ? `Furnished: ${n} pieces` : 'Room too small to furnish'); } }, '🛋 Furnish this room'),
      h('button', { class: 'btn small', onclick: () => { const before = this.level.items.length; this.level.items = this.level.items.filter(it => !(it.auto && it.roomId === r.id)); this.commit(`${before - this.level.items.length} pieces removed`); } }, 'Clear furniture')));
    if (damageOn()) {
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Damage & repair'));
    el.append(field('Damaged', h('input', { type: 'checkbox', checked: !!r.damaged, onchange: e => { r.damaged = e.target.checked; this.commit(r.damaged ? 'Marked damaged' : 'Not damaged'); } })));
    if (r.damaged) el.append(field('What happened', h('textarea', { rows: 2, value: r.damage || '', placeholder: 'e.g. Water from the dishwasher: floor cupped, drywall wet to 2\'', onchange: e => { r.damage = e.target.value; this.commit('Damage notes'); } }), true));
    const lines = this.project.extraLines.filter(x => x.roomId === r.id);
    if (this.renderWaterRoom && mitOn(this.project.type)) this.renderWaterRoom(el, r);
    else if (lines.length) el.append(h('div', { class: 'kv repair' }, ...lines.flatMap(x => [h('span', {}, (x.code ? x.code + ' ' : '') + (x.name || (findProduct(this.catalog, x.productId) || {}).name || 'Line')), h('b', {}, `${x.qty} ${x.unit || ''}`)])));
    el.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => this.enterEstimate(r.id) }, lines.length ? '✍ Add repair lines' : '✍ Add what we will do (repair lines)')));
    }
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Photos'));
    const ph = h('div', { class: 'photos' });
    (r.photos || []).forEach((src, i) => ph.append(h('div', { class: 'ph' }, h('img', { src, alt: r.name + ' photo', onclick: () => this.viewPhoto(src) }), h('button', { class: 'ph-x', title: 'Remove', onclick: () => { r.photos.splice(i, 1); this.commit('Photo removed'); } }, '×'))));
    ph.append(h('button', { class: 'btn small', onclick: async () => { const f = await store.pickFile('image/*'); if (!f) return; (r.photos = r.photos || []).push(await shrinkImage(await store.readDataURL(f), 900)); this.commit('Photo added'); } }, '📷 Add photo'));
    el.append(ph);
  },
  viewPhoto(src) { this.modal(h('div', {}, h('img', { src, style: 'width:100%;border-radius:8px' }))); },

  // Exterior look: the site around the building, and the storefront pieces of a commercial front.
  renderExteriorProps(el) {
    const P = this.project, s = P.settings, D = dressSettings(P), com = /^commercial/.test(P.type);
    const setD = (k, v, label) => { s.dress = { ...(s.dress || {}), [k]: v }; this.commit(label); this.renderProps(); };
    const chk = (label, k, title) => field(label, h('input', { type: 'checkbox', 'data-dress': k, title: title || '', checked: !!D[k], onchange: e => setD(k, e.target.checked, label + (e.target.checked ? ' on' : ' off')) }));
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Exterior look'));
    el.append(chk('Site dressing', 'site', 'Lawn, driveway or sidewalk, walks, beds, shrubs and trees around the building, drawn in the Present look (not priced)'));
    if (D.site) el.append(h('div', { class: 'row' }, h('button', { class: 'btn small', id: 'dress-editable', title: 'Turns the site into outside areas and plants you can select, change and delete. Then it is priced like anything you draw.', onclick: () => { const n = siteToDrawing(P, this.catalog, addRoom, addItem); this.commit(n ? `Site made editable: ${n} areas and plants (now priced)` : 'Nothing to convert'); this.renderProps(); } }, '✎ Make the site editable')));
    if (com) {
      el.append(chk('Building sign', 'sign'));
      if (D.sign) el.append(field('Sign text', h('input', { id: 'dress-sign', value: s.dress && s.dress.signText || '', placeholder: (P.client || P.name || '').toUpperCase(), onchange: e => setD('signText', e.target.value.trim(), 'Sign text') })));
      el.append(chk('Entry canopy', 'canopy'));
      if (D.canopy) el.append(field('Canopy finish', productSelect(this.catalog, p => /^ext-canopy-/.test(p.id), D.canopyId, v => setD('canopyId', v, 'Canopy finish'))));
      el.append(chk('Metal fin screen', 'fins'));
      if (D.fins) el.append(field('Fin finish', productSelect(this.catalog, p => /^ext-fin-/.test(p.id), D.finId, v => setD('finId', v, 'Fin finish'))));
      el.append(chk('Accent panels', 'accent'));
      if (D.accent) el.append(field('Panel', productSelect(this.catalog, p => p.pattern === 'fcpanel' || (p.kind === 'wall' && EXTERIOR_CATS.includes(p.category)), D.accentId, v => setD('accentId', v, 'Accent panels'))));
      el.append(lengthField('Parapet', D.parapet, v => setD('parapet', Math.max(0, v || 0), 'Parapet height'), '', 'Parapet above the walls when no flat roof draws one (0 = none)'));
      el.append(field('Parapet cap', productSelect(this.catalog, p => /^ext-cap-/.test(p.id), D.capId, v => setD('capId', v, 'Parapet cap'))));
      el.append(h('p', { class: 'hint price-only', style: 'margin:4px 0' }, 'Canopy, sign, fins, accent panels and parapet are priced in Studio (Envelope) at the Unit rates.'));
      el.append(h('div', { class: 'row' }, h('button', { class: 'btn small', id: 'dress-glaze', title: 'Adds storefront glazing to the open stretches of the front wall (priced as storefront windows)', onclick: () => { const n = this.fillStorefront(); this.commit(n ? `${n} storefront windows added to the front` : 'No room for more storefront on the front wall'); } }, '▦ Fill the front with storefront')));
    }
  },
  // Storefront glazing units along the solid stretches of the front wall.
  fillStorefront() {
    const P = this.project, F = frontOf(P, this.catalog); if (!F) return 0;
    const prod = findProduct(this.catalog, 'wn-storefront'); if (!prod) return 0;
    const H = F.H, ht = Math.min(H - 1, Math.max(7, H - 2)); let n = 0;
    const keep = getDrawPhase(); setDrawPhase(F.phase === 'existing' ? 'existing' : 'new');
    const D = dressSettings(P), keep1 = (D.fins || D.accent) ? F.solid.reduce((m, s2) => (!m || s2[1] - s2[0] > m[1] - m[0] ? s2 : m), null) : null;   // the longest stretch stays solid for the fins / panels
    F.solid.forEach(sp => {
      const [a, b] = sp; if (sp === keep1) return;
      const len = b - a - 2; if (len < 4) return;
      const k = Math.max(1, Math.round(len / 10)), wd = len / k;
      for (let i = 0; i < k; i++) { const c = a + 1 + wd * (i + 0.5), o = addOpening(F.level, F.wall, c / F.len, prod); o.width = Math.max(3, wd - 0.5); o.height = ht; o.sill = 0.5; n++; }
    });
    setDrawPhase(keep);
    return n;
  },

  renderProjectProps(el) {
    const P = this.project, L = this.level, s = P.settings;
    const t = this.takeoff;
    el.append(h('h3', {}, 'Project'), h('div', { class: 'sub' }, 'Nothing selected. Click something on the plan to edit it.'));
    el.append(field('Type', select(jobTypes(P.type), P.type, v => { const was = buildingKind(P.type); P.type = v; this.commit('Project type: ' + typeName(v)); this.renderProps(); if (buildingKind(v) !== was) this.toast(`Now a ${buildingKind(v)} job: ${isCommercial(v) ? 'steel structure in Studio, commercial standards' : 'wood framing and trusses in Studio, house standards'}.`, 6000, { label: 'Apply standards to this plan', run: () => this.applyStandardsToPlan() }); })));
    const txt = (label, key, ph) => field(label, h('input', { value: P[key] || '', placeholder: ph || '', onchange: e => { P[key] = e.target.value; this.commit(label); } }));
    el.append(txt('Client', 'client'), txt('Address', 'address'));
    if (mitOn(P.type)) el.append(h('div', { class: 'resto' }, h('b', {}, P.type === 'fire' ? '🔥 Fire damage' : '💧 Water damage'), ' — mark damaged rooms (select a room → Damaged), enter the Xactimate estimate, price from your Xactimate price list.',
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => this.enterEstimate('') }, '✍ Enter Xactimate estimate'), h('button', { class: 'btn small', onclick: () => this.showPriceLists() }, '📥 Xactimate price list'),
        h('button', { class: 'btn small', onclick: async () => { await this.setView('3d'); const c = $('#v-dmg'); if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event('change')); } } }, '🟥 Show damage in 3D'),
        P.settings.estimateLayout !== 'room' ? h('button', { class: 'btn small', onclick: () => { P.settings.estimateLayout = 'room'; this.commit('Estimate room by room'); } }, 'Estimate room by room') : null)));
    if (mitOn(P.type) && this.renderWaterPanel) this.renderWaterPanel(el);
    if (mitOn(P.type) || (FEATURES.mitigation && P.claimNo)) el.append(txt('Claim #', 'claimNo'), txt('Carrier', 'carrier'), txt('Adjuster', 'adjuster'), field('Date of loss', h('input', { type: 'date', value: P.dateOfLoss || '', onchange: e => { P.dateOfLoss = e.target.value; this.commit('Date of loss'); } })));
    el.append(field('Notes', h('textarea', { rows: 2, value: P.notes || '', onchange: e => { P.notes = e.target.value; this.commit('Notes'); } }), true));
    el.append(h('div', { class: 'cover' }, P.cover ? h('img', { src: P.cover, alt: 'House photo', onclick: () => this.viewPhoto(P.cover) }) : null,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: async () => { const f = await store.pickFile('image/*'); if (!f) return; P.cover = await shrinkImage(await store.readDataURL(f), 1200); this.commit('House photo'); } }, P.cover ? '📷 Change house photo' : '📷 Add a photo of the house'), P.cover ? h('button', { class: 'btn small', onclick: () => { delete P.cover; this.commit('Photo removed'); } }, 'Remove') : null)));
    el.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => this.showStandards() }, '📐 Build standards…'), h('button', { class: 'btn small', title: 'Put the build standards on every room, door and window (what came from the plans stays)', onclick: () => this.applyStandardsToPlan() }, 'Apply standards to this plan')));
    const refs = refPanel(this, h); if (refs) el.append(refs);
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Style'));
    const cards = h('div', { class: 'style-cards' });
    STYLES.forEach(st => cards.append(h('button', { class: 'style-card' + (P.style === st.id ? ' on' : ''), title: st.desc, onclick: () => { this._style = st.id; this.renderProps(); } },
      h('span', { class: 'sw' }, ...[st.pal.sofa, st.pal.wood, st.pal.accent, st.pal.rug].map(c => { const d = h('i'); d.style.background = c; return d; })), st.name)));
    el.append(cards);
    const pickSt = styleById(this._style || P.style || '');
    if (pickSt) {
      el.append(h('p', { class: 'hint', style: 'margin:6px 0' }, h('b', {}, pickSt.name + ': '), pickSt.desc));
      el.append(h('div', { class: 'row' },
        h('button', { class: 'btn small primary', onclick: () => { const d = applyStyle(P, pickSt.id, { kind: 'all' }, this.catalog); this.commit(`${pickSt.name} – whole house: ${d.join(', ')}`); } }, 'Apply to whole house'),
        h('button', { class: 'btn small', title: 'Only what is marked New / remodel (an addition)', onclick: () => { const d = applyStyle(P, pickSt.id, { kind: 'new' }, this.catalog); this.commit(d.length ? `${pickSt.name} – new work: ${d.join(', ')}` : 'Nothing is marked New / remodel'); } }, 'Apply to new work only'),
        h('button', { class: 'btn small', onclick: () => { let n = 0; P.levels.forEach(l => { n += autoFurnish(l, l.rooms, pickSt.id, this.catalog); }); this.commit(`Furnished every room: ${n} pieces`); } }, '🛋 Furnish all rooms')));
    } else el.append(h('p', { class: 'hint', style: 'margin:6px 0' }, 'Pick a style, then apply it to the whole house or just the addition. It sets siding / brick, the roof (style, pitch, material), windows, doors, trim, paint, floors by room, cabinets and counters, and frames a roof if there is none.'));
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'This level'));
    el.append(field('Name', h('input', { value: L.name, onchange: e => { L.name = e.target.value || 'Level'; this.commit('Level name'); } })));
    el.append(lengthField('Wall height', L.height, v => { if (v > 2) { L.height = v; restack(P); this.commit('Wall height'); } }));
    el.append(h('div', { class: 'row' },
      h('button', { class: 'btn small', title: 'Marks the walls around the outside of the plan as outside walls', onclick: () => { const n = markExterior(L, s); this.commit(n ? `${n} walls marked outside` : 'No change'); } }, 'Find outside walls'),
      h('button', { class: 'btn small', title: 'For drawing an existing house first: marks everything on this level Existing (not priced). Then draw the addition as New.', onclick: async () => { if (!(await ask('Mark everything on this level as Existing (not priced)?', { ok: 'Mark existing' }))) return; ['walls', 'rooms', 'openings', 'items'].forEach(k => L[k].forEach(o => { o.phase = 'existing'; })); P.roofs.filter(r => r.levelId === L.id).forEach(r => { r.phase = 'existing'; }); this.setPhase('new'); this.commit('This level is Existing; now drawing New work'); } }, 'All of this level is existing'),
      h('button', { class: 'btn small', title: 'Turns every door so it swings into its room, not into a hall', onclick: () => { const n = swingDoorsIntoRooms(L); this.commit(n ? `${n} doors turned to swing into their rooms` : 'Every door already swings into its room'); } }, 'Doors swing into rooms'),
      h('button', { class: 'btn small', onclick: () => { const r = autoRoof(P, L, this.roofDefaults()); if (r) { this.select({ kind: 'roof', id: r.id }); this.commit('Auto roof'); } else this.toast('Draw the walls first.'); } }, '⌂ Auto roof'),
      P.levels.length > 1 ? h('button', { class: 'btn small danger', onclick: async () => { if (!(await ask(`Delete ${L.name} and everything drawn on it? (↶ Undo brings it back.)`, { ok: 'Delete level', danger: true }))) return; P.roofs = P.roofs.filter(r => r.levelId !== L.id); P.levels = P.levels.filter(x => x !== L); restack(P); this.level = P.levels[0]; this.commit('Delete level'); } }, 'Delete level') : null));
    // a picture to trace over
    const u = L.underlay;
    el.append(h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: async () => { const f = await store.pickFile('image/*'); if (!f) return; const src = await shrinkImage(await store.readDataURL(f), 2000); L.underlay = { src, x: 0, y: 0, scale: 0.05, opacity: 0.5 }; this.commit('Picture added: now click Set scale'); this.plan.fit(); } }, u ? '🖼 Change trace picture' : '🖼 Trace over a picture / scan'),
      u ? h('button', { class: 'btn small', onclick: () => { this.setTool('ucal'); this.status('Set scale: click one end of a wall or dimension you know on the picture.'); } }, '📏 Set scale') : null,
      u ? h('button', { class: 'btn small', onclick: () => { this.setTool('umove'); this.status('Drag the picture to line it up. Press V when done.'); } }, '✥ Move picture') : null));
    if (u) el.append(field('Picture', h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: u.hidden ? 0 : (u.opacity ?? 0.5), oninput: e => { u.opacity = +e.target.value; u.hidden = u.opacity === 0; this.plan.draw(); }, onchange: () => this.commit('Picture opacity') })),
      h('div', { class: 'row' }, h('button', { class: 'btn small danger', onclick: () => { delete L.underlay; this.commit('Picture removed'); } }, 'Remove picture')));
    this.renderExteriorProps(el);
    el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Defaults'));
    el.append(field('Outside walls', productSelect(this.catalog, p => p.kind === 'wall' && EXTERIOR_CATS.includes(p.category), s.exteriorFinishId, v => { s.exteriorFinishId = v; this.commit('Outside finish'); }, 'None')));
    el.append(field('Drywall', productSelect(this.catalog, p => p.kind === 'wall' && p.category === 'drywall', s.drywallId, v => { s.drywallId = v; this.commit('Drywall'); }, 'Not included')));
    el.append(field('Ceilings', productSelect(this.catalog, p => (p.kind === 'wall' && p.category === 'paint') || p.ceiling, s.ceilingFinishId, v => { s.ceilingFinishId = v; this.commit('Ceilings'); }, 'Not included')));
    el.append(field('Baseboard', productSelect(this.catalog, p => p.category === 'trim', s.baseboardId, v => { s.baseboardId = v; this.commit('Baseboard'); }, 'Not included')));
    el.append(field('Outside wall (in)', h('input', { type: 'number', step: '0.5', value: +(s.extThick * 12).toFixed(2), onchange: e => { s.extThick = Math.max(2, num(e.target.value, 6)) / 12; this.commit('Thickness'); } })));
    el.append(field('Inside wall (in)', h('input', { type: 'number', step: '0.5', value: +(s.intThick * 12).toFixed(2), onchange: e => { s.intThick = Math.max(2, num(e.target.value, 4.5)) / 12; this.commit('Thickness'); } })));
    el.append(field('Snap', select([['0.0833333', '1"'], ['0.25', '3"'], ['0.5', '6"'], ['1', "1'"], ['0', 'Off']], String(s.snap), v => { s.snap = +v; this.commit('Snap'); })));
    if (t) {
      el.append(h('hr', { class: 'sep' }), h('h3', {}, 'Totals'));
      el.append(h('div', { class: 'kv' },
        h('span', {}, 'Floor area (all levels)'), h('b', {}, Math.round(t.summary.floorArea).toLocaleString() + ' SF'),
        h('span', {}, 'Outside walls'), h('b', {}, fmtFtIn(t.summary.extWallLF)),
        h('span', {}, 'Inside walls'), h('b', {}, fmtFtIn(t.summary.intWallLF)),
        h('span', {}, 'Roof'), h('b', {}, t.summary.roofSquares.toFixed(2) + ' SQ'),
        h('span', {}, 'Doors & windows'), h('b', {}, String(t.summary.openings)),
        h('span', {}, 'Estimate'), h('b', {}, this.totalWord(money) || '—')));
      el.append(h('button', { class: 'btn primary', onclick: () => this.setView('estimate') }, 'Open the estimate →'));
    }
  },

  // ---------- pricing ----------
  activeBook() {
    const id = this.project.settings.pricing;
    if (!id || id === 'catalog') return null;
    if (!this._book || this._book.id !== id) this._book = { id, book: store.getBook(id) };   // read once, not on every change
    return this._book.book;
  },
  takeoffNow() { return computeTakeoff(this.project, this.catalog, { book: this.activeBook() }); },
  showPriceLists() {
    const body = h('div', {});
    const draw = () => {
      const books = store.listBooks();
      body.innerHTML = '';
      body.append(h('h2', {}, 'Price lists'));
      body.append(h('p', { class: 'hint', style: 'margin:0 0 12px;font-size:13px' }, 'Price an estimate from your own catalog prices, or from a price list you import: your Xactimate price list for the area and month, or a supplier list. PlanBuilder does not include Xactimate prices (they are licensed by Verisk): in Xactimate, export the price list report to Excel, save it as CSV, and import it here. Products link to a line through their Xactimate code in 📦 Catalog (category + selector, e.g. the code you key in Xactimate).'));
      const name = h('input', { placeholder: 'Name, e.g. Xactimate TNME – Nov 2026', style: 'min-width:300px' });
      body.append(h('div', { class: 'row' }, name, h('button', { class: 'btn primary', onclick: async () => {
        const f = await store.pickFile('.csv,text/csv'); if (!f) return;
        const r = priceBookFromCSV(await store.readText(f));
        if (!r.count) { tell('No price lines were found.\n\n' + r.errors.slice(0, 10).join('\n')); return; }
        const b = { id: uid('pl'), name: name.value.trim() || f.name.replace(/\.csv$/i, ''), kind: 'xactimate', imported: new Date().toISOString(), count: r.count, hasMaterial: r.hasMaterial, items: r.items };
        const all = store.listBooks(); all.push(b); this._book = null;
        if (!store.saveBooks(all)) { tell('The price list is too big for this browser\'s storage. Remove an old list, or import only the categories you use.'); return; }
        tell(`Imported ${r.count} price lines.` + (r.errors.length ? `\n\n${r.errors.length} rows skipped, e.g.:\n` + r.errors.slice(0, 8).join('\n') : ''));
        draw();
      } }, '⤒ Import price list (CSV)')));
      body.append(h('p', { class: 'hint', style: 'margin:4px 0 12px' }, 'Columns are found by their names: Code (or Category + Selector), Description, Unit, Remove, Replace (or Price / Unit price), and optionally Material and Labor.'));
      const tbl = h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, ['Name', 'Lines', 'Imported', 'Material column', 'Used by this project', ''].map(x => h('th', {}, x)))));
      const tb = h('tbody');
      tb.append(h('tr', {}, h('td', {}, h('b', {}, 'Your catalog prices')), h('td', {}, String(this.catalog.length)), h('td', {}, '—'), h('td', {}, 'yes'), h('td', {}, this.project.settings.pricing === 'catalog' ? '✓' : h('button', { class: 'btn small', onclick: () => { this.project.settings.pricing = 'catalog'; this.commit('Prices: your catalog'); draw(); } }, 'Use')), h('td')));
      books.forEach(b => tb.append(h('tr', {}, h('td', {}, h('b', {}, b.name)), h('td', {}, String(b.count)), h('td', {}, new Date(b.imported).toLocaleDateString()), h('td', {}, b.hasMaterial ? 'yes' : 'no (no tax on its lines)'),
        h('td', {}, this.project.settings.pricing === b.id ? '✓' : h('button', { class: 'btn small', onclick: () => { this.project.settings.pricing = b.id; this.commit('Prices: ' + b.name); draw(); } }, 'Use')),
        h('td', {}, h('button', { class: 'btn small danger', onclick: async () => { if (!(await ask(`Take the price list "${b.name}" out of this browser? Import its file again to bring it back.`, { ok: 'Remove', danger: true }))) return; store.saveBooks(store.listBooks().filter(x => x.id !== b.id)); this._book = null; if (this.project.settings.pricing === b.id) { this.project.settings.pricing = 'catalog'; this.commit('Prices: your catalog'); } draw(); } }, '×')))));
      tbl.append(tb); body.append(tbl);
      const coded = this.catalog.filter(p => p.xmCode).length;
      body.append(h('p', { class: 'hint', style: 'margin:12px 0 0' }, `${coded} of ${this.catalog.length} catalog products have an Xactimate code. Products without one keep your price on a price-list estimate and are flagged.`));
    };
    draw(); this.modal(body);
  },

  // ---------- estimate ----------
  /* a person checked the walls of these floors: name and date are kept on the floor (patch WALLSTOP + WALLSTOP2) */
  okWalls(ids, why) {
    this.project.levels.filter(L => ids.includes(L.id)).forEach(L => { L.wallsRead = Object.assign({ sheet: L.planSrc && L.planSrc.sheet || '', why: [] }, L.wallsRead, { ok: { at: new Date().toISOString(), by: this.who ? this.who() : '' } }); if (L.wallsRead.sure == null) L.wallsRead.sure = true; });
    this.commit(why);
  },
  /* patch TICKKEEP: and the doors and windows, counted by a person */
  okOpens(ids) {
    this.project.levels.filter(L => ids.includes(L.id)).forEach(L => { const v = { at: new Date().toISOString(), by: this.who ? this.who() : '' }; if (L.wallsRead && L.wallsRead.ok) L.wallsRead.ok.opens = v; else L.opensOk = v; });   // patch MATONLY: a level with doors and no walls has nothing else to check
    this.commit('Doors and windows counted');
  },
  renderEstimate() {
    if (this.customer || this.noMoney) return this.renderScope();
    const pane = $('#est-pane'); const P = this.project, s = P.settings;
    const t = this.takeoff = this.takeoffNow();
    const pct = (label, key) => h('label', {}, label, h('input', { type: 'number', step: '0.25', value: s[key], onchange: e => { s[key] = num(e.target.value); this.commit(label); } }));
    const acc = s.roofAccessories;
    const accSel = (label, key, part) => h('label', {}, label, productSelect(this.catalog, p => p.roofPart === part, acc[key], v => { acc[key] = v; this.commit(label); }, 'Off'));
    const wrap = h('div', { class: 'est' });
    wrap.append(h('div', { class: 'est-head' },
      h('div', {}, h('h2', {}, P.name), h('div', { class: 'sub', style: 'color:var(--muted)' }, [P.client, P.address, P.claimNo ? 'Claim ' + P.claimNo : '', P.carrier].filter(Boolean).join(' · ') || 'Add client / address / claim on the Plan screen (nothing selected).')),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => this.exportAs('csv') }, '⤓ Spreadsheet'), h('button', { class: 'btn', onclick: () => this.exportAs('lines') }, '⤓ Line items (Xactimate-ready)'), h('button', { class: 'btn', onclick: () => this.enterEstimate('') }, '✍ Enter Xactimate estimate'), h('button', { class: 'btn primary', onclick: () => this.exportAs('print') }, '🖨 Print / PDF'))));
    const books = store.listBooks();
    const priceSel = select([['catalog', 'Your catalog prices'], ...books.map(b => [b.id, b.name])], s.pricing || 'catalog', v => { s.pricing = v; this.commit('Prices from ' + (v === 'catalog' ? 'your catalog' : (books.find(b => b.id === v) || {}).name)); });
    wrap.append(h('div', { class: 'est-set', style: 'margin-bottom:8px' },
      h('label', {}, 'Prices from', priceSel),
      t.book ? h('label', {}, 'Activity', select([['rr', 'Remove & replace (R&R)'], ['replace', 'Replace only'], ['remove', 'Remove only']], s.xmActivity || 'rr', v => { s.xmActivity = v; this.commit('Activity'); })) : null,
      h('label', {}, 'Layout', select([['category', 'By trade'], ['room', 'Room by room']], s.estimateLayout || 'category', v => { s.estimateLayout = v; this.commit('Layout'); })),
      h('label', {}, '\u00a0', h('button', { class: 'btn', onclick: () => this.showPriceLists() }, '📥 Price lists…'))));
    wrap.append(h('div', { class: 'est-set' }, pct('Tax % (material)', 'taxRate'), pct('Overhead %', 'overheadPct'), pct('Profit %', 'profitPct'), pct('Floor waste %', 'floorWaste'), pct('Wall waste %', 'wallWaste'), pct('Roof waste %', 'roofWaste')));
    wrap.append(h('div', { class: 'est-set', style: 'margin-top:8px' }, accSel('Tear-off', 'tearoff', 'tearoff'), accSel('Ridge cap', 'ridgecap', 'ridgecap'), accSel('Drip edge', 'drip', 'drip'), accSel('Starter', 'starter', 'starter'), accSel('Ice & water', 'ice', 'ice'), accSel('Gutters', 'gutter', 'gutter')));
    const sm = t.summary, nsw = (t.wallsNotSure || []).length > 0;   // patch WALLSTOP
    wrap.append(h('div', { class: 'summary' },
      h('div', {}, h('b', {}, nsw ? 'Needs measuring' : Math.round(sm.floorArea).toLocaleString() + ' SF'), h('span', {}, 'Floor area')),
      h('div', {}, h('b', {}, nsw ? '—' : sm.roofSquares.toFixed(2)), h('span', {}, 'Roof squares (before waste)')),
      h('div', {}, h('b', {}, nsw ? '—' : fmtFtIn(sm.extWallLF)), h('span', {}, 'Outside walls')),
      h('div', {}, h('b', {}, nsw ? '—' : String(sm.openings)), h('span', {}, 'Doors & windows')),
      h('div', {}, h('b', {}, this.totalWord() || '—'), h('span', {}, 'Total'))));
    if ((P.missLog || []).length) wrap.append(h('div', { class: 'sub', 'data-misslog': '1', style: 'color:var(--muted);margin-top:8px' }, 'Staff note: ' + P.missLog.slice(-3).reverse().map(x => `${x.by || 'Someone'} ${x.how} on ${new Date(x.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} with ${x.n} line${x.n === 1 ? '' : 's'} not measured: ${(x.names || []).join(', ')}`).join('. ') + '.'));   // patch WALLSTOP2
    // patch WALLSTOP: a floor whose walls were not read for sure (no wall amounts), or one read before that check
    const okWalls = (L, why) => this.okWalls([L.id], why);
    const hd = t.held.filter(x => !(t.wallsNotSure || []).concat(t.wallsUnchecked || []).some(y => y.id === x.id));   // patch WALLSTOP2
    if (hd.length) wrap.append(h('div', { class: 'warn', 'data-walls': 'held' }, h('b', {}, '⚠ ' + NOT_PROVEN + '.'), ` The computer read the walls from ${[...new Set(hd.map(x => x.sheet || x.name))].join(', ')}. These amounts go to no estimate, bid scope or customer until a person checked them. `,
      h('button', { class: 'btn small', onclick: () => this.okWalls(hd.map(x => x.id), 'Walls checked against the sheet') }, '✓ I checked the walls against the sheet')));
    if (t.opens.length) wrap.append(h('div', { class: 'warn', 'data-opens': 'held' }, h('b', {}, '⚠ Doors and windows: count them before you use this.'), ` The computer read them from ${[...new Set(t.opens.map(x => x.sheet || x.name))].join(', ')}. They go to no estimate or bid scope until a person counted them. `,
      h('button', { class: 'btn small', onclick: () => this.okOpens(t.opens.map(x => x.id)) }, '✓ I counted the doors and windows')));   // patch TICKKEEP
    (t.wallsNotSure || []).forEach(x => { const L = P.levels.find(l => l.id === x.id); wrap.append(h('div', { class: 'warn', 'data-walls': 'notsure' }, h('b', {}, `⚠ Needs measuring: the walls on ${x.sheet || x.name} could not be read for sure.`), ` No amount that comes from these walls or their outline is given for ${x.name}: drywall, paint, base, framing, insulation, siding, floors, ceilings, slab, roof, doors and windows.`,
      x.why.length ? h('ul', {}, ...x.why.map(w => h('li', {}, w))) : null, h('button', { class: 'btn small', onclick: () => okWalls(L, 'Walls checked by hand') }, '✓ I fixed and measured the walls'))); });
    if ((t.wallsUnchecked || []).length) wrap.append(h('div', { class: 'warn', 'data-walls': 'old' }, h('b', {}, '⚠ ' + WALLS_OLD), ` The walls came from ${[...new Set(t.wallsUnchecked.map(x => x.sheet || x.name))].join(', ')}, read by the old reader. `,
      h('button', { class: 'btn small', onclick: () => t.wallsUnchecked.forEach(x => okWalls(P.levels.find(l => l.id === x.id), 'Walls checked by hand')) }, '✓ I measured the walls')));
    t.warnings.filter(w => !/^⚑/.test(w)).forEach(w => wrap.append(h('div', { class: 'warn' }, '⚠ ' + w)));
    if ((t.needsPrice || []).length) wrap.append(h('div', { class: 'warn needs-price' }, h('b', {}, `⚑ Labor price needed: ${t.needsPrice.length} item${t.needsPrice.length > 1 ? 's' : ''}`), ' — no labor (or price) entered yet, so they count $0 here. Enter them in 📦 Catalog.',
      h('ul', {}, ...t.needsPrice.map(n => h('li', {}, n.name, n.fromPlans ? h('span', { class: 'src-tag plan' }, 'from plans') : null, ` (${[n.price ? 'price' : '', n.labor ? 'labor' : ''].filter(Boolean).join(' + ')} needed)`))),
      h('button', { class: 'btn small', onclick: () => this.showCatalog() }, '📦 Open the catalog')));
    if (this.ebPanel) wrap.append(this.ebPanel(t));   // patch PBEST: the job, its Estimate Builder estimate, placeholder prices
    const tbl = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Item'), h('th', { class: 'n' }, 'Qty'), h('th', {}, 'Unit'), h('th', { class: 'n' }, t.book ? 'Unit price' : 'Material'), h('th', { class: 'n' }, t.book ? '' : 'Labor'), h('th', { class: 'n' }, 'Total'), h('th', {}, ''))));
    const tb = h('tbody');
    t.groups.forEach(g => {
      tb.append(h('tr', { class: 'grp' }, h('td', { colspan: 6 }, g.name), h('td', { class: 'n' }, money(g.total)), h('td')));
      g.lines.forEach(l => {
        const x = l.extraId ? P.extraLines.find(e => e.id === l.extraId) : null;
        const qtyCell = x ? h('input', { type: 'number', step: '0.01', value: x.qty, onchange: e => { x.qty = num(e.target.value); this.commit('Quantity'); } }) : l.measure ? h('b', { style: 'color:#a3269a' }, 'Needs measuring') : l.qty.toLocaleString('en-US', { maximumFractionDigits: 2 });
        tb.append(h('tr', {},
          h('td', { class: 'code' }, l.code || '', l.priced === 'own' ? h('div', { class: 'src', title: 'Priced from your catalog: no code, or the code is not in the price list' }, '⚑ own price') : null),
          h('td', {}, l.name, h('div', { class: 'src' }, (t.byRoom ? '' : l.source) + (l.waste ? `${t.byRoom ? '' : ' · '}+${l.waste}% waste` : '')), this.lineTags ? this.lineTags(l) : null),
          h('td', { class: 'n' }, qtyCell), h('td', {}, l.unit),
          t.book && l.priced === 'list' ? h('td', { class: 'n' }, money(l.price) + '/' + l.unit) : h('td', { class: 'n' }, money(l.material), h('div', { class: 'src' }, money(l.price) + '/' + l.unit)),
          t.book && l.priced === 'list' ? h('td') : h('td', { class: 'n' }, money(l.laborTotal), h('div', { class: 'src' }, money(l.labor) + '/' + l.unit)),
          h('td', { class: 'n' }, h('b', {}, money(l.total))),
          h('td', {}, x ? h('button', { class: 'btn small danger', title: 'Remove line', onclick: () => { P.extraLines = P.extraLines.filter(e => e !== x); this.commit('Removed line'); } }, '×') : '')));
      });
    });
    tbl.append(tb); wrap.append(tbl);
    // add a line
    const addSel = productSelect(this.catalog, () => true, '', () => {}, 'Add a line from the catalog…');
    const qty = h('input', { type: 'number', step: '0.01', value: '1', style: 'width:90px' });
    wrap.append(h('div', { class: 'row', style: 'margin-top:10px;align-items:center' }, addSel, qty,
      h('button', { class: 'btn', onclick: () => { if (!addSel.value) return; P.extraLines.push({ id: uid('xl'), productId: addSel.value, qty: num(qty.value, 1), note: '' }); this.commit('Line added'); } }, '+ Add line'),
      h('button', { class: 'btn', onclick: () => this.customLine() }, '+ Custom line')));
    const T = t.totals;
    wrap.append(h('div', { class: 'tot' },
      t.book ? h('div', {}, h('span', {}, 'Line items'), h('span', {}, money(T.material + T.labor))) : h('div', {}, h('span', {}, 'Material'), h('span', {}, money(T.material))),
      t.book ? null : h('div', {}, h('span', {}, 'Labor'), h('span', {}, money(T.labor))),
      h('div', {}, h('span', {}, `Tax ${s.taxRate}% on material`), h('span', {}, money(T.tax))),
      h('div', {}, h('span', {}, 'Subtotal'), h('span', {}, money(T.subtotal))),
      h('div', {}, h('span', {}, `Overhead ${s.overheadPct}%`), h('span', {}, money(T.overhead))),
      h('div', {}, h('span', {}, `Profit ${s.profitPct}%`), h('span', {}, money(T.profit))),
      h('div', { class: 'grand' }, h('span', {}, 'Total'), h('span', {}, money(T.grand)))));
    wrap.append(h('p', { class: 'hint', style: 'margin:14px 0' }, `Quantities come from the drawing: floors from room areas, walls from wall lengths × heights less doors and windows, roofs from the roof sections with pitch and overhang. Prices come from ${t.pricedFrom === 'Your catalog prices' ? '📦 Catalog' : '“' + t.pricedFrom + '” (lines without a code there use your catalog price, marked ⚑)'}. Check every number before sending.`));
    pane.innerHTML = ''; pane.append(wrap);
  },
  // Customer view of the estimate: what will be done, room by room, with no prices.
  renderScope() {
    const pane = $('#est-pane'), P = this.project;
    const keep = P.settings.estimateLayout; P.settings.estimateLayout = 'room';
    const t = this.takeoffNow(); P.settings.estimateLayout = keep;
    const wrap = h('div', { class: 'est' }, h('div', { class: 'est-head' }, h('div', {}, h('h2', {}, P.name), h('div', { class: 'sub', style: 'color:var(--muted)' }, 'Scope of work')), h('button', { class: 'btn primary', onclick: () => this.exportAs('print') }, '🖨 Print / PDF')));
    if (P.cover) wrap.append(h('img', { src: P.cover, alt: 'House', style: 'width:100%;max-height:320px;object-fit:cover;border-radius:10px;margin:6px 0' }));
    const damaged = []; if (damageOn()) P.levels.forEach(l => l.rooms.forEach(r => { if (r.damaged) damaged.push([l, r]); }));
    if (damaged.length) { wrap.append(h('h3', { class: 'scope-room' }, 'Damage found')); damaged.forEach(([l, r]) => wrap.append(h('div', { class: 'warn' }, h('b', {}, `${l.name}: ${r.name}. `), r.damage || 'Marked damaged.'))); }
    const tbl = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'What we will do'), h('th', { class: 'n' }, 'Quantity'), h('th', {}, 'Unit'))));
    const tb = h('tbody');
    forCustomer(t.groups).forEach(g => { tb.append(h('tr', { class: 'grp' }, h('td', { colspan: 3 }, g.name))); g.lines.forEach(l => tb.append(h('tr', {}, h('td', {}, l.name), h('td', { class: 'n' }, l.qty.toLocaleString('en-US', { maximumFractionDigits: 2 })), h('td', {}, l.unit)))); });
    tbl.append(tb); wrap.append(tbl);
    pane.innerHTML = ''; pane.append(wrap);
  },
  customLine() {
    const f = { name: h('input', { placeholder: 'Description' }), unit: select(UNITS.map(u => [u, u]), 'EA', () => {}), qty: h('input', { type: 'number', value: '1', step: '0.01' }), price: h('input', { type: 'number', value: '0', step: '0.01' }), labor: h('input', { type: 'number', value: '0', step: '0.01' }), category: select(CATEGORIES, 'other', () => {}) };
    this.modal(h('div', {}, h('h2', {}, 'Custom estimate line'),
      field('Description', f.name), field('Category', f.category), field('Unit', f.unit), field('Quantity', f.qty), field('Material / unit', f.price), field('Labor / unit', f.labor),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { if (!f.name.value.trim()) return; this.project.extraLines.push({ id: uid('xl'), name: f.name.value.trim(), unit: f.unit.value, qty: num(f.qty.value), price: num(f.price.value), labor: num(f.labor.value), category: f.category.value, note: 'Added by hand' }); this.closeModal(); this.commit('Line added'); } }, 'Add line'))));
  },

  // ---------- modal ----------
  modal(content) { const b = $('#modal-body'); b.innerHTML = ''; b.append(content); $('#modal').hidden = false; if ($('#toast button')) $('#toast').hidden = true; },
  closeModal() { $('#modal').hidden = true; $('#modal-body').innerHTML = ''; },

  // ---------- jobs on the computer ----------
  // The job file holds everything: drawing, renditions, photos, damage, estimate lines, and a copy of any
  // product it uses that is not in the starting catalog (so it opens the same on a clean browser).
  jobFile(refFiles) {
    const P = this.project;
    P.version = (P.version || 0) + 1; P.savedAt = new Date().toISOString();
    const used = new Set();
    const note = id => { if (id) used.add(id); };
    P.levels.forEach(l => { l.rooms.forEach(r => { note(r.floorId); note(r.wallFinishId); note(r.ceilingId); note(r.underId); }); l.walls.forEach(w => { note(w.finishIn); note(w.finishOut); }); l.openings.forEach(o => note(o.productId)); l.items.forEach(i => note(i.productId)); });
    P.roofs.forEach(r => note(r.materialId)); P.extraLines.forEach(x => note(x.productId));
    const st = P.settings; [st.exteriorFinishId, st.drywallId, st.ceilingFinishId, st.baseboardId, ...Object.values(st.roofAccessories || {})].forEach(note);
    const defaults = new Map(DEFAULT_CATALOG.map(p => [p.id, JSON.stringify(p)]));
    const products = this.catalog.filter(p => used.has(p.id) && defaults.get(p.id) !== JSON.stringify(p));   // custom or edited ones
    const base = (P.name || 'job').replace(/[\\/:*?"<>|]+/g, '').trim() || 'job';
    const name = `${base} - v${P.version} - ${new Date().toISOString().slice(0, 10)}.planbuilder.json`;
    return { name, text: JSON.stringify({ planbuilder: 1, ...P, products, ...(refFiles && Object.keys(refFiles).length ? { refFiles } : {}) }) };
  },
  async saveToComputer(quiet) {
    let refFiles = null; try { refFiles = await exportFiles(this.project); } catch (e) { console.warn(e); }
    const f = this.jobFile(refFiles);
    const ok = await store.saveFile(f.name, f.text);
    if (!ok) { this.project.version--; return false; }
    this.project.dirty = false;
    this.lastSaved = JSON.stringify(this.project);
    this.save();
    if (!quiet) this.offerRemove(`Saved to your computer: ${f.name}`);
    return true;
  },
  async saveAndClose() {
    if (!(await this.saveToComputer(true))) return;
    const name = this.project.name;
    store.deleteProject(this.project.id);
    this.open(fromTemplate('blank', this.catalog), false);
    this.toast(`"${name}" is saved to your computer and out of this browser. 📂 Open it any time.`, 6000);
  },

  // ---------- clean-up: once a week, offer to take finished jobs out of the browser ----------
  cleanupCheck(force) {
    const last = store.pref('lastCleanup', 0);
    if (!force && Date.now() - last < 7 * 86400000) return;
    store.setPref('lastCleanup', Date.now());
    const jobs = store.staleJobs().filter(j => j.id !== this.project.id);
    let auto = 0;
    if (store.pref('autoClean', true)) jobs.filter(j => j.auto).forEach(j => { store.deleteProject(j.id); auto++; });
    const ask = jobs.filter(j => j.ask && !(j.auto && store.pref('autoClean', true)));
    if (auto) this.toast(`Cleaned up ${auto} job${auto > 1 ? 's' : ''} not opened in 3 months (already saved to your computer).`, 6000);
    if (!ask.length) { if (force && !auto) this.toast('Nothing to clean up.'); return; }
    const boxes = ask.map(j => ({ j, cb: h('input', { type: 'checkbox', checked: !!(j.savedAt && !j.dirty) }) }));
    const ago = d => { const n = Math.round((Date.now() - Date.parse(d)) / 86400000); return n < 1 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
    this.modal(h('div', {},
      h('h2', {}, 'Clean up finished jobs?'),
      h('p', { class: 'hint', style: 'font-size:13px;margin:0 0 10px' }, 'These jobs look finished. Tick the ones to take out of this browser. Ones not saved to your computer are saved first (you pick where), so nothing is lost.'),
      h('table', { class: 'cat-table' }, h('tbody', {}, ...boxes.map(({ j, cb }) => h('tr', {}, h('td', {}, cb), h('td', {}, h('b', {}, j.name), h('div', { class: 'hint', style: 'margin:0' }, [j.client, j.address].filter(Boolean).join(' · '))),
        h('td', {}, 'Opened ' + ago(j.opened || j.updated)),
        h('td', {}, j.savedAt ? h('span', { class: 'job-state ' + (j.dirty ? 'warn' : 'ok') }, `Saved to computer v${j.version || '?'} ${ago(j.savedAt)}` + (j.dirty ? ', changed since' : '')) : h('span', { class: 'job-state warn' }, 'Not saved to computer')))))),
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('button', { class: 'btn primary', onclick: async () => {
          const picked = boxes.filter(b => b.cb.checked).map(b => b.j);
          const cur = this.project;
          for (const j of picked) {
            if (!(j.savedAt && !j.dirty)) { const p = store.loadProject(j.id); if (!p) continue; this.open(p); if (!(await this.saveToComputer(true))) continue; }
            store.deleteProject(j.id);
          }
          const back = store.loadProject(cur.id); this.open(back || fromTemplate('blank', this.catalog), false);
          this.closeModal(); this.toast(`${picked.length} job${picked.length === 1 ? '' : 's'} taken out of this browser.`);
        } }, 'Remove ticked jobs'),
        h('button', { class: 'btn', onclick: () => this.closeModal() }, 'Keep them for now'))));
  },
  async openFromComputer() {
    const f = await store.pickFile('.json,application/json'); if (!f) return;
    let data;
    try { data = JSON.parse(await store.readText(f)); if (!data.levels) throw new Error('not a plan'); }
    catch (e) { tell('That file is not a PlanBuilder job.'); return; }
    // products the job brought with it that this browser does not have (or has with other prices)
    const incoming = Array.isArray(data.products) ? data.products : [];
    let added = 0, differ = 0;
    incoming.forEach(p => { const i = this.catalog.findIndex(x => x.id === p.id); if (i < 0) { this.catalog.push(p); added++; } else if (JSON.stringify(this.catalog[i]) !== JSON.stringify(p)) differ++; });
    if (differ && await ask(`${differ} product${differ > 1 ? 's' : ''} in this job ha${differ > 1 ? 've' : 's'} different prices or colors than your catalog.`, { ok: "Use the job's versions (updates my catalog)", cancel: 'Keep my catalog' })) incoming.forEach(p => { const i = this.catalog.findIndex(x => x.id === p.id); if (i >= 0) this.catalog[i] = p; });
    if (added || differ) store.saveCatalog(this.catalog);
    delete data.products; delete data.planbuilder;
    if (data.refFiles) { try { await importFiles(data.refFiles); } catch (e) { console.warn(e); } delete data.refFiles; }
    const p = normalize(data);
    p.dirty = false;   // it matches the file it came from
    this.open(p, true); this.closeModal(); this.renderPicker();
    this.toast(`Opened ${p.name}${p.version ? ' (v' + p.version + ')' : ''}. Save again to keep a new version.`);
  },

  // ---------- projects ----------
  showProjects() {
    const list = store.listProjects();
    const body = h('div', {});
    body.append(h('h2', {}, 'Projects'));
    if (this.hasJob) body.append(this.hasJob.box());   // patch PLANHASJOB
    body.append(h('h4', {}, 'Start a new one'));
    body.append(h('div', { class: 'import-card' }, h('h4', {}, '📐 Start from a plan you have'), h('p', {}, 'Picture, scan, PDF, AutoCAD DXF or IFC (Revit, ArchiCAD …): the walls, doors, windows and rooms are drawn for you and built in 3D. SketchUp and other 3D models show as a reference.'), h('button', { class: 'btn primary small', onclick: () => this.showImport() }, 'Import a plan')));
    const typeSel = select([['', 'Job type: from the template'], ...jobTypes('')], '', () => {});
    typeSel.id = 'new-type';
    body.append(h('div', { class: 'row new-type' }, h('label', {}, 'Kind of job ', typeSel), h('span', { class: 'hint' }, 'Residential types get wood framing, trusses and the house standards; commercial ones steel and the commercial standards' + (FEATURES.mitigation ? '; water and fire damage get the damage and Xactimate tools.' : '.'))));
    body.append(h('div', { class: 'grid-cards' }, TEMPLATES.filter(t => FEATURES.mitigation || !MIT_TEMPLATES.includes(t.id)).map(t => h('div', { class: 'card' }, h('h4', {}, t.name), h('p', {}, t.desc), h('button', { class: 'btn primary small', onclick: () => {
      const p = fromTemplate(t.id, this.catalog); if (this.jobSoon) { this.tieLate = p.id; (this.tieAll = this.tieAll || []).push(p.id); }   /* patch PLANLATE */
      if (typeSel.value) p.type = typeSel.value;
      if (t.id === 'blank') applyStandards(p, this.catalog, this.standards(), { only: 'all' });
      this.open(p, true); this.closeModal(); this.toast(`New project: ${p.name} (${typeName(p.type)})`);
    } }, 'Start')))));
    body.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => {
      const f = await store.pickFile('.json,application/json'); if (!f) return;
      try { const p = normalize(JSON.parse(await store.readText(f))); if (!p.levels) throw new Error('not a plan'); if ([...store.listProjects(), ...store.listProjects({ archived: true })].some(x => x.id === p.id) && !(await ask('A project with this id is already saved here. Replace it?', { ok: 'Replace it', cancel: 'Keep both' }))) p.id = uid('prj'); this.open(p, true); this.closeModal(); this.toast('Imported ' + p.name); }
      catch (e) { tell('That file is not a PlanBuilder project.'); }
    } }, '⤒ Import a project file'), h('button', { class: 'btn primary', onclick: () => this.openFromComputer() }, '📂 Open a job from computer')));
    const use = store.storageUse(), cap = 5 * 1024 * 1024, mb = n => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' MB';
    const bar = h('div', { class: 'bar' }, (() => { const i = h('i'); i.style.width = Math.min(100, (use.jobs + use.other) / cap * 100).toFixed(1) + '%'; return i; })());
    body.append(h('div', { class: 'storage' }, h('span', {}, `This browser holds ${mb(use.jobs)} of jobs + ${mb(use.other)} of catalog / price lists (about 5 MB fits).`), bar,
      h('button', { class: 'btn small danger', onclick: async () => { if (!(await ask('Take every job that is saved to your computer (and not changed since) out of this browser? Jobs not saved to the computer stay here. Your catalog, price lists and price memory stay.', { ok: 'Take them out' }))) return; const r = store.clearAllJobs(); if (!store.loadProject(this.project.id)) this.open(fromTemplate('blank', this.catalog), false); this.closeModal(); this.toast(`${r.out} job${r.out === 1 ? '' : 's'} taken out of this browser (saved on your computer).` + (r.kept ? ` ${r.kept} not saved to the computer stay${r.kept === 1 ? 's' : ''} here.` : '')); } }, '🧹 Clear saved jobs from this browser')));
    body.append(h('label', { class: 'row', style: 'align-items:center;gap:6px;font-size:12.5px' }, h('input', { type: 'checkbox', checked: store.pref('autoClean', true), onchange: e => store.setPref('autoClean', e.target.checked) }), 'Once a week, take out jobs not opened in 3 months that are already saved to my computer', h('button', { class: 'btn small', onclick: () => { this.closeModal(); this.cleanupCheck(true); } }, 'Clean up now')));
    body.append(h('h4', { style: 'margin-top:18px' }, `Jobs in this browser (${list.length})`));
    const tbl = h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Client / address'), h('th', {}, 'Claim'), h('th', {}, 'Updated'), h('th', {}, ''))));
    const tb = h('tbody');
    list.forEach(x => tb.append(h('tr', {},
      h('td', {}, h('b', {}, x.name), x.id === this.project.id ? ' (open)' : ''), h('td', {}, [x.client, x.address].filter(Boolean).join(' · ')), h('td', {}, x.claimNo || ''), h('td', {}, new Date(x.updated).toLocaleString(), h('div', { class: 'job-state ' + (x.savedAt && !x.dirty ? 'ok' : 'warn') }, x.savedAt ? `💾 v${x.version || '?'} on computer` + (x.dirty ? ' – changed since' : '') : 'Not saved to computer')),
      h('td', { style: 'white-space:nowrap' },
        h('button', { class: 'btn small', onclick: () => { const p = store.loadProject(x.id); if (p) { this.open(p); this.closeModal(); } } }, 'Open'), ' ',
        h('button', { class: 'btn small', onclick: () => { const p = store.loadProject(x.id); if (!p) return; p.id = uid('prj'); p.name += ' (copy)'; delete p.ebEstId; delete p.cloudAt; /* patch PLANJOB: it gets its own estimate */ store.saveProject(p); this.showProjects(); } }, 'Copy'), ' ',
        h('button', { class: 'btn small', title: 'Archive: hidden from this list, kept in this browser; Restore brings it back', onclick: () => { store.archiveProject(x.id); if (x.id === this.project.id) this.open(fromTemplate('blank', this.catalog), false); this.showProjects(); this.toast(`"${x.name}" archived.`, 6000, { label: 'Restore', run: () => { store.archiveProject(x.id, false); this.showProjects(); } }); } }, 'Archive')))));
    tbl.append(tb); body.append(tbl);
    const arch = store.listProjects({ archived: true });
    if (arch.length) body.append(h('details', { class: 'prj-arch' }, h('summary', {}, `Archived jobs (${arch.length})`), h('table', { class: 'cat-table' }, h('tbody', {}, arch.map(x => h('tr', {}, h('td', {}, h('b', {}, x.name)), h('td', {}, x.archivedAt ? 'archived ' + new Date(x.archivedAt).toLocaleDateString() : ''), h('td', {}, h('button', { class: 'btn small', onclick: () => { store.archiveProject(x.id, false); const p = store.loadProject(x.id); if (p) { this.open(p); this.closeModal(); } } }, 'Restore & open'))))))));
    if (this.ebPlansBox) body.append(this.ebPlansBox());   // patch PBEST: plans saved in the CRM (other computers, the team)
    body.append(h('p', { class: 'hint', style: 'margin:12px 0 0' }, 'Jobs are kept in this browser only while you work on them. 💾 Save to computer keeps a file (a new version each time); Save & close job, or Clear all jobs, takes them out of the browser. 📂 Open a job from computer brings one back.'));
    this.modal(body);
  },

  // ---------- build standards: the default material of every piece, by building kind ----------
  showStandards(tab) {
    const cur = this.standards(), kind = tab || buildingKind(this.project.type);
    const body = h('div', { class: 'stds' });
    body.append(h('h2', {}, '📐 Build standards'), h('p', { class: 'hint', style: 'margin:0 0 10px;font-size:13px' }, 'What every new or imported room, wall, door and window gets unless the plans say otherwise (schedules and notes on the plans always win). Pick any catalog product; prices and looks come from the catalog. Kept in this browser with your catalog.'));
    body.append(h('div', { class: 'tabs' }, ...[['residential', 'Residential'], ['commercial', 'Commercial']].map(([k, n]) => h('button', { class: 'btn small' + (k === kind ? ' primary' : ''), 'data-tab': k, onclick: () => this.showStandards(k) }, n))));
    const tbl = h('table', { class: 'cat-table' }, h('tbody', {}, ...SLOTS.map(([slot, label, fit]) => h('tr', {}, h('td', {}, label),
      h('td', {}, (() => { const sel = productSelect(this.catalog, fit, cur[kind][slot] || '', v => { const all = this.standards(); all[kind][slot] = v; store.setPref('standards', all); }, 'None'); sel.dataset.slot = slot; return sel; })())))));
    body.append(tbl);
    if (kind === 'commercial') body.append(h('label', { class: 'row', style: 'gap:6px;align-items:center;margin-top:6px' }, 'Ceiling grid height (ft) ', h('input', { type: 'number', step: '0.5', value: String(cur.ceilingHeight.commercial || 0), style: 'width:70px', onchange: e => { const all = this.standards(); all.ceilingHeight.commercial = Math.max(0, num(e.target.value, 9)); store.setPref('standards', all); } })));
    const miss = missingProducts(cur, this.catalog);
    if (miss.length) body.append(h('div', { class: 'warn' }, `⚠ ${miss.length} standard${miss.length > 1 ? 's point' : ' points'} at a product that is not in the catalog: ${miss.map(m => m.id).join(', ')}.`));
    body.append(h('div', { class: 'row', style: 'margin-top:12px' },
      h('button', { class: 'btn primary', onclick: () => { this.closeModal(); this.applyStandardsToPlan(); } }, 'Apply standards to this plan'),
      h('button', { class: 'btn', onclick: async () => { if (!(await ask('Put every standard back to the GrayCo defaults?', { ok: 'Back to defaults' }))) return; store.setPref('standards', defaultStandards()); this.showStandards(kind); } }, 'Back to GrayCo defaults'),
      h('button', { class: 'btn', onclick: () => this.closeModal() }, 'Done')));
    this.modal(body);
  },
  applyStandardsToPlan() {
    const n = applyStandards(this.project, this.catalog, this.standards(), { only: 'all', said: true });
    this.commit(`Build standards applied: ${n.std} from the standards, ${n.plan} kept from the plans`);
    this.toast(`Standards applied (${buildingKind(this.project.type)}): ${n.std} set from the standards · ${n.plan} kept from the plans.`, 6000);
  },

  // ---------- catalog editor ----------
  showCatalog() {
    const body = h('div', {});
    const draw = () => {
      body.innerHTML = '';
      body.append(h('h2', {}, `Catalog (${this.catalog.length} products)`));
      body.append(h('p', { class: 'hint', style: 'margin:0 0 10px' }, 'Your products, brands, colors and prices. ⧉ copies a product as a new color or option. Screen colors are approximate: check real samples. Changes save right away and update every estimate. Price = material per unit, Labor = labor per unit. Sizes are in feet (w × d × h); doors and windows use w × h and a sill height. Add a picture to use it as the 3D texture (floors, siding, roofs, counters).'));
      const filter = h('input', { type: 'search', placeholder: 'Filter', oninput: () => { shown = 40; drawRows(); } });
      const catF = h('select', { onchange: () => { shown = 40; drawRows(); } }, h('option', { value: '' }, 'All categories'), CATEGORIES.map(([id, n]) => h('option', { value: id }, n)), h('option', { value: 'archived' }, 'Archived products'));
      body.append(h('div', { class: 'row' }, filter, catF,
        h('button', { class: 'btn', onclick: () => this.showStandards() }, '📐 Build standards'),
        h('button', { class: 'btn primary', onclick: () => { const p = { id: uid('p'), category: catF.value && catF.value !== 'archived' ? catF.value : 'other', kind: 'object', name: 'New product', brand: '', colorName: '', finish: '', material: '', unit: 'EA', price: 0, labor: 0, color: '#b0b0b0', w: 2, d: 2, h: 3, sku: '', vendor: '', notes: '' }; this.catalog.unshift(p); this.saveCat(); filter.value = ''; drawRows(); } }, '+ Add product'),
        h('button', { class: 'btn', onclick: async () => {
          const f = await store.pickFile('.csv,text/csv'); if (!f) return;
          const { products, errors } = catalogFromCSV(await store.readText(f));
          let added = 0, updated = 0;
          products.forEach(p => { const i = this.catalog.findIndex(x => x.id === p.id); if (i >= 0) { this.catalog[i] = { ...this.catalog[i], ...p }; updated++; } else { this.catalog.push(p); added++; } });
          this.saveCat(); drawRows();
          tell(`Imported: ${added} new, ${updated} updated.` + (errors.length ? '\n\n' + errors.slice(0, 15).join('\n') : ''));
        } }, '⤒ Import CSV'),
        h('button', { class: 'btn', onclick: () => store.download('planbuilder-catalog.csv', toCSV(this.catalog, CSV_COLUMNS), 'text/csv') }, '⤓ Export CSV'),
        h('button', { class: 'btn', id: 'cat-crm', title: 'Use the prices in the GrayCo CRM (Rate Book, Products, Labor Rates)', onclick: () => this.showCRM() }, '🔗 CRM prices'),
        h('button', { class: 'btn danger', onclick: async () => { if (!(await ask('Put the catalog back to the starting products? Your catalog as it is now is downloaded as a CSV and archived in this browser first.', { ok: 'Reset the catalog', danger: true }))) return; store.download('planbuilder-catalog-before-reset.csv', toCSV(this.catalog, CSV_COLUMNS), 'text/csv'); store.archiveCatalog(this.catalog); this.catalog = store.resetCatalog(); this.saveCat(); drawRows(); } }, 'Reset')));
      const tbl = h('table', { class: 'cat-table' });
      tbl.append(h('thead', {}, h('tr', {}, ['', 'Name', 'Brand / color name', 'Finish / material', 'Xactimate code', 'Category', 'Kind', 'Unit', 'Price', 'Labor', 'W', 'D', 'H', 'Sill / elev', 'SKU / vendor', ''].map(x => h('th', {}, x)))));
      const tb = h('tbody'); tbl.append(tb); body.append(tbl);
      body.append(h('datalist', { id: 'pb-brands' }, [...new Set(this.catalog.map(p => p.brand).filter(Boolean))].sort().map(b => h('option', { value: b }))));
      let shown = 40;
      const drawRows = () => {
        tb.innerHTML = '';
        const q = filter.value.trim().toLowerCase();
        const list = this.catalog.filter(p => (catF.value === 'archived' ? !!p.archived : !p.archived && (!catF.value || p.category === catF.value)) && (!q || q.split(/\s+/).every(w => productText(p).includes(w))));
        // a row is ~20 inputs and selects: 150 rows at once froze the page for 2-3 s, so they come 40 at a time
        const MAX = Math.min(list.length, shown);
        if (list.length > MAX) tb.append(h('tr', {}, h('td', { colspan: 16, class: 'hint' }, `Showing ${MAX} of ${list.length}. Type in Filter or pick a category to narrow it, or `, h('button', { class: 'btn small', id: 'cat-more', onclick: () => { shown += 80; drawRows(); } }, 'show 80 more'))));
        list.slice(0, MAX).forEach(p => {
          const upd = (k, v) => { p[k] = v; if ((k === 'price' || k === 'labor') && this.onPriceTyped) this.onPriceTyped(p, k); this.saveCat(); };   // patch PBEST: a typed price is the person's own (and goes to the Estimate Builder when linked)
          const n = (k, w = 60) => { const lk = p.crm && p.crm[{ price: 'mat', labor: 'lab' }[k]]; const ph = !lk && this.phTag ? this.phTag(p, k) : ''; return h('td', { class: 'num' + (lk ? ' crm-linked' : '') + (ph ? ' ph' : '') }, h('input', { type: 'number', step: '0.01', style: `width:${w}px`, value: p[k] ?? '', title: lk ? 'Linked to the Estimate Builder: this price is the Estimate Builder\'s (typing here changes it there too)' : (ph || null), onchange: e => upd(k, e.target.value === '' ? undefined : num(e.target.value)) }), ph ? h('div', { class: 'pb-tag ph' }, 'placeholder') : null); };
          const imgBtn = h('button', { class: 'btn small', title: 'Picture / texture', onclick: async () => {
            const f = await store.pickFile('image/*'); if (!f) return;
            p.texture = await shrinkImage(await store.readDataURL(f), 256); this.saveCat(); drawRows();
          } }, p.texture ? '🖼✓' : '🖼');
          tb.append(h('tr', {},
            h('td', { style: 'white-space:nowrap' }, h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#b0b0b0', onchange: e => upd('color', e.target.value) }), ' ', imgBtn, p.texture ? h('button', { class: 'btn small', title: 'Remove picture', onclick: () => { delete p.texture; this.saveCat(); drawRows(); } }, '×') : ''),
            h('td', {}, h('input', { value: p.name, style: 'min-width:200px', onchange: e => upd('name', e.target.value) })),
            h('td', {}, h('input', { value: p.brand || '', placeholder: 'Brand', list: 'pb-brands', style: 'width:110px', onchange: e => upd('brand', e.target.value.trim()) }), h('input', { value: p.colorName || '', placeholder: 'Color name / #', style: 'width:110px', onchange: e => upd('colorName', e.target.value.trim()) })),
            h('td', {}, h('input', { value: p.finish || '', placeholder: 'Finish / sheen', style: 'width:100px', onchange: e => upd('finish', e.target.value.trim()) }), h('input', { value: p.material || '', placeholder: 'Species / material', style: 'width:100px', onchange: e => upd('material', e.target.value.trim()) })),
            h('td', {}, h('input', { value: p.xmCode || '', placeholder: 'e.g. CAT SEL', title: 'The Xactimate category + selector (or any price-list code) this product is priced at', style: 'width:90px;text-transform:uppercase', onchange: e => upd('xmCode', e.target.value.trim().toUpperCase()) })),
            h('td', {}, select(CATEGORIES, p.category, v => upd('category', v))),
            h('td', {}, select(KINDS.map(k => [k, k]), p.kind, v => upd('kind', v))),
            h('td', {}, select(UNITS.map(u => [u, u]), p.unit, v => upd('unit', v))),
            n('price', 75), n('labor', 75), n('w', 52), n('d', 52), n('h', 52),
            h('td', { class: 'num' }, h('input', { type: 'number', step: '0.01', style: 'width:52px', value: p.kind === 'opening' ? (p.sill ?? '') : (p.elev ?? ''), onchange: e => upd(p.kind === 'opening' ? 'sill' : 'elev', e.target.value === '' ? undefined : num(e.target.value)) })),
            h('td', {}, h('input', { value: p.sku || '', placeholder: 'SKU', style: 'width:80px', onchange: e => upd('sku', e.target.value) }), h('input', { value: p.vendor || '', placeholder: 'Vendor', style: 'width:90px', onchange: e => upd('vendor', e.target.value) })),
            h('td', { style: 'white-space:nowrap' }, h('button', { class: 'btn small', title: 'Copy as a new color / option', onclick: () => { const c = { ...p, id: uid('p'), name: p.name + ' (new color)', colorName: '' }; delete c.texture; this.catalog.splice(this.catalog.indexOf(p) + 1, 0, c); this.saveCat(); drawRows(); } }, '⧉'), ' ', h('button', { class: 'btn small danger', title: 'Archive this product (kept for the plans that use it)', onclick: () => { p.archived = new Date().toISOString(); this.saveCat(); drawRows(); this.renderPicker(); this.toast(`"${p.name}" archived: off the product list, kept for the plans that use it.`, 6000, { label: 'Restore', run: () => { delete p.archived; this.saveCat(); drawRows(); this.renderPicker(); } }); } }, '×'))));
        });
      };
      drawRows();
    };
    draw();
    this.modal(body);
  },
  saveCat() {
    if (!store.saveCatalog(this.catalog)) this.toast('⚠ The catalog could not be saved: browser storage is full (pictures take the most room).');
    this.renderPicker();
    if (this.view3d) { this.view3d.matCache.clear(); }
    this.refresh(true);
  },

  // ---------- export / print ----------
  async exportAs(kind) {
    $('#menu-export').hidden = true;
    const P = this.project, base = (P.name || 'plan').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'plan';
    if (kind === 'json') { await this.saveToComputer(); return; }
    else if (kind === 'csv') { store.download(base + '-estimate.csv', estimateCSV(P, this.takeoffNow()), 'text/csv'); this.offerSent(); }
    else if (kind === 'lines') store.download(base + '-line-items.csv', lineItemsCSV(P, this.takeoffNow()), 'text/csv');
    else if (kind === 'planpng') { const a = document.createElement('a'); a.href = await brandStamp(this.plan.snapshot(1600, 1100, 'file')); if (noSizesOut(this.level)) this.toast('The sizes are left off: the walls are not checked against the sheet yet.'); a.download = base + '-' + this.level.name.replace(/\s+/g, '-') + '.png'; a.click(); }
    else if (kind === 'png' || kind === 'glb') {
      const v = await this.load3D(); if (!v) return;
      const wasHidden = $('#view-pane').hidden;
      if (wasHidden) await this.setView('split');
      v.rebuild(); if (!this._fitted3d) { v.fit(); this._fitted3d = true; }
      if (kind === 'png') { const a = document.createElement('a'); a.href = await brandStamp(v.screenshot()); a.download = base + '-3d.png'; a.click(); }
      else { const blob = await v.exportGLB(); store.download(base + '.glb', blob); }
    } else if (kind === 'print') {
      if (this.hasJob && !this.hasJob.need('print the plan set')) return;   // patch PLANHASJOB
      if (!(await this.missingOk(this.takeoffNow(), 'print'))) return;   // patch WALLSTOP2
      this._printing = true;
      await this.buildPrint(true);
      setTimeout(() => { window.print(); this._printing = false; this.offerSent(); }, 300);
    }
  },
  async buildPrint(with3D) {
    const P = this.project, t = this.takeoffNow(), s = P.settings;
    const out = $('#print'); out.innerHTML = '';
    /* patch PBSIMPLE: sizes of a floor nobody checked are blank on paper, by the Print button and by Ctrl+P. Ours names the sheet on every page; a customer's copy says nothing */
    const open = sheetsOpen(P), waitNote = () => open.length && !this.customer ? h('div', { class: 'print-wait' }, `Sizes not checked: sheet ${open.join(', ')}`) : null;
    const phead = (title) => h('div', { class: 'print-head' }, h('div', {}, h('h1', {}, title || P.name), h('div', { style: 'color:#555' }, [P.address, P.client].filter(Boolean).join(' · '))), waitNote(), h('img', { class: 'print-logo', src: 'img/grayco-logo-navy.png', alt: 'GrayCo Construction Services' }));
    const pfoot = () => h('div', { class: 'print-foot' }, `GrayCo Construction Services · Prepared ${new Date().toLocaleDateString()} with GrayCo PlanBuilder 3D · Drawings are for estimating; verify all dimensions in the field.`);
    const head = h('div', {}, phead(), h('div', { class: 'meta' },
      ...[['Client', P.client], ['Address', P.address], ['Claim #', P.claimNo], ['Carrier', P.carrier], ['Adjuster', P.adjuster], ['Date of loss', P.dateOfLoss], ['Prepared', new Date().toLocaleDateString()], ['Floor area', open.length ? '' : Math.round(t.summary.floorArea).toLocaleString() + ' SF']].filter(x => x[1]).map(([k, v]) => h('div', {}, h('b', {}, k + ': '), String(v)))));
    // one page per level
    const curLevel = this.level;
    this.project.levels.forEach((L, i) => {
      this.level = L;
      const img = this.plan.snapshot(1600, 1150, 'paper');
      out.append(h('div', { class: 'pg' }, i === 0 ? head : phead(), h('h2', {}, `${L.name} plan`), h('img', { src: img, alt: L.name + ' plan' }),
        roomTable(L, t), pfoot()));
    });
    this.level = curLevel; this.plan.draw();
    if (with3D) {
      const v = await this.load3D();
      if (v) {
        const hidden = $('#view-pane').hidden;
        if (hidden) { $('#view-pane').hidden = false; v.visible = true; v.resize(); }
        v.rebuild(); v.fit();
        const shots = [];
        shots.push(...v.shots(['iso', 'front', 'back']));
        v.fit();
        if (hidden) { $('#view-pane').hidden = true; v.visible = false; this.plan.resize(); }
        out.append(h('div', { class: 'pg' }, phead(), h('h2', {}, '3D views'), ...shots.map(src => h('img', { src, style: 'margin-bottom:8px;max-height:3in;object-fit:contain' })), pfoot()));
      }
    }
    // photos and damage
    const photoRooms = []; P.levels.forEach(l => l.rooms.forEach(r => { if ((r.photos || []).length || (damageOn() && r.damaged)) photoRooms.push([l, r]); }));
    if (P.cover || photoRooms.length) out.append(h('div', { class: 'pg' }, phead(), h('h2', {}, 'Photos & damage'),
      P.cover ? h('img', { src: P.cover, style: 'max-height:3in;object-fit:contain;margin-bottom:8px' }) : null,
      ...photoRooms.map(([l, r]) => h('div', { style: 'margin:8px 0;page-break-inside:avoid' }, h('b', {}, `${l.name}: ${noSizesOut(l) ? bareName(r.name) : r.name}`), damageOn() && r.damaged ? h('div', { style: 'color:#b03020' }, 'Damage: ' + (r.damage || 'marked damaged')) : null,
        h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:4px' }, ...(r.photos || []).map(src => h('img', { src, style: 'aspect-ratio:4/3;object-fit:cover' }))))), pfoot()));
    if (this.customer || this.noMoney) {   // customer copy: scope of work, no prices
      const keep = s.estimateLayout; s.estimateLayout = 'room'; const sc = this.takeoffNow(); s.estimateLayout = keep;
      const st = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'What we will do'), h('th', { class: 'n' }, 'Qty'), h('th', {}, 'Unit'))), h('tbody', {}, ...forCustomer(sc.groups).flatMap(g => [h('tr', {}, h('td', { colspan: 3 }, h('b', {}, g.name))), ...g.lines.map(l => h('tr', {}, h('td', {}, l.name), h('td', { class: 'n' }, l.measure ? '—' : l.qty.toLocaleString('en-US', { maximumFractionDigits: 2 })), h('td', {}, l.unit)))])));
      out.append(h('div', {}, phead(), h('h2', {}, 'Scope of work'), st, pfoot()));
      return;
    }
    // estimate
    const tbl = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Item'), h('th', { class: 'n' }, 'Qty'), h('th', {}, 'Unit'), h('th', { class: 'n' }, 'Unit price'), h('th', { class: 'n' }, 'Total'))));
    const tb = h('tbody');
    t.groups.forEach(g => { tb.append(h('tr', {}, h('td', { colspan: 5 }, h('b', {}, g.name)), h('td', { class: 'n' }, h('b', {}, g.lines.some(waits) ? '' : money(g.total))))); g.lines.forEach(l => tb.append(h('tr', {}, h('td', {}, l.code || ''), h('td', {}, l.name + (l.held ? ' (not checked)' : l.measure ? ' (not measured yet)' : '')), h('td', { class: 'n' }, paperQty(l)), h('td', {}, l.unit), h('td', { class: 'n' }, money(l.price + l.labor)), h('td', { class: 'n' }, waits(l) ? '' : money(l.total))))); });
    tbl.append(tb);
    const T = t.totals;
    const tot = h('table', { style: 'width:50%;margin:10px 0 0 auto' }, h('tbody', {}, ...(t.lines.some(l => l.held) ? [['Total without the lines not checked', provenTotal(t, s)]] : [...(t.book ? [['Line items', T.material + T.labor]] : [['Material', T.material], ['Labor', T.labor]]), [`Tax ${s.taxRate}%`, T.tax], ['Subtotal', T.subtotal], [`Overhead ${s.overheadPct}%`, T.overhead], [`Profit ${s.profitPct}%`, T.profit], ['Total', T.grand]]).map(([k, v]) => h('tr', {}, h('td', {}, k === 'Total' ? h('b', {}, k) : k), h('td', { class: 'n' }, k === 'Total' ? h('b', {}, money(v)) : money(v))))));
    out.append(h('div', {}, phead(), h('h2', {}, 'Estimate'), h('div', { style: 'color:#555;margin-bottom:4px' }, 'Prices from: ' + t.pricedFrom), tbl, tot, P.notes ? h('p', {}, h('b', {}, 'Notes: '), P.notes) : null, pfoot()));
  },
};

// ---------- small UI helpers ----------
function field(label, input, full) { return h('label', { class: 'f' + (full ? ' full' : '') }, h('span', {}, label), input); }
function lengthField(label, ft, onSet, prop, title) {
  const inp = h('input', { value: ft > 0 ? fmtFtIn(ft) : '', placeholder: ft > 0 ? '' : '—', title: title || 'Feet and inches: 12\' 6", 12-6, 12.5', 'data-prop': prop || null });
  inp.addEventListener('change', () => { const v = inp.value.trim() === '' ? 0 : parseFtIn(inp.value); if (isNaN(v)) { inp.value = fmtFtIn(ft); app.toast('Type a length like 12\' 6", 12-6 or 12.5'); return; } onSet(v); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  return field(label, inp);
}
function select(opts, value, onChange) {
  const s = h('select', { onchange: e => onChange(e.target.value) }, opts.map(([v, n]) => h('option', { value: v }, n)));
  s.value = value == null ? '' : String(value);
  return s;
}
function productSelect(catalog, filter, value, onChange, emptyLabel) {
  const opts = catalog.filter(p => (!p.archived || p.id === value) && filter(p));
  const s = h('select', { onchange: e => onChange(e.target.value) });
  if (emptyLabel) s.append(h('option', { value: '' }, emptyLabel));
  const byCat = {};
  opts.forEach(p => { (byCat[p.category] = byCat[p.category] || []).push(p); });
  Object.entries(byCat).forEach(([c, list]) => s.append(h('optgroup', { label: categoryName(c) }, list.map(p => h('option', { value: p.id }, `${p.name} — ${app.pickPrice(p).replace(' / ', '/')}`)))));
  if (value && !opts.some(p => p.id === value)) s.append(h('option', { value }, `(missing: ${value})`));
  s.value = value || '';
  return s;
}
// ---- GrayCo price memory: every priced line you enter is remembered by its code (latest price wins) ----
const LEARNED_ID = 'pl-learned';
app.learnedPrice = code => learnedPrice(code);
app.rememberPrices = lines => rememberPrices(lines);
function learnedBook() { return store.getBook(LEARNED_ID); }
function learnedPrice(code) { const b = learnedBook(); return b ? b.items[normCode(code)] || null : null; }
function rememberPrices(lines) {
  if (!lines.length) return;
  const all = store.listBooks();
  let b = all.find(x => x.id === LEARNED_ID);
  if (!b) { b = { id: LEARNED_ID, name: 'GrayCo price memory (from entered estimates)', kind: 'learned', imported: new Date().toISOString(), count: 0, hasMaterial: false, items: {} }; all.unshift(b); }
  lines.forEach(x => { b.items[x.code] = { code: x.code, desc: x.name, unit: x.unit, replace: x.price, remove: 0, material: null, labor: null, updated: new Date().toISOString() }; });
  b.count = Object.keys(b.items).length; b.imported = new Date().toISOString();
  store.saveBooks(all);
}
function productText(p) { return [p.name, p.brand, p.colorName, p.finish, p.material, p.sku, p.vendor, categoryName(p.category)].filter(Boolean).join(' ').toLowerCase(); }
function swatch(p) {
  const d = h('div', { class: 'swatch' });
  d.style.background = p.color || '#ccc';
  if (p.texture) d.style.backgroundImage = `url(${p.texture})`;
  return d;
}
/* patch WALLSTOP: a line that waits for measuring is ours to finish — a customer never sees it, nor a word about it */
export const forCustomer = groups => groups.map(g => Object.assign({}, g, { lines: g.lines.filter(l => !waits(l)) })).filter(g => g.lines.length);
function roomTable(L, t) {
  if (noSizesOut(L)) return null;
  const lv = t.summary.levels.find(x => x.id === L.id); if (!lv || !lv.rooms.length) return null;
  return h('table', { style: 'margin-top:8px' }, h('thead', {}, h('tr', {}, h('th', {}, 'Room'), h('th', { class: 'n' }, 'Floor SF'), h('th', { class: 'n' }, 'Wall SF'), h('th', { class: 'n' }, 'Perimeter'), h('th', { class: 'n' }, 'Ceiling ht'), h('th', {}, 'Floor'))),
    h('tbody', {}, lv.rooms.map(r => { const room = L.rooms.find(x => x.id === r.id); const fp = findProduct(app.catalog, room && room.floorId); return h('tr', {}, h('td', {}, r.name), h('td', { class: 'n' }, Math.round(r.area)), h('td', { class: 'n' }, Math.round(r.wallArea)), h('td', { class: 'n' }, fmtFtIn(r.perim)), h('td', { class: 'n' }, fmtFtIn(r.height)), h('td', {}, fp ? fp.name : '')); }),
      h('tr', {}, h('td', {}, h('b', {}, 'Total')), h('td', { class: 'n' }, h('b', {}, Math.round(lv.floorArea))), h('td'), h('td'), h('td'), h('td'))));
}
// Puts the GrayCo logo in the bottom-right corner of an exported picture.
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function brandStamp(dataUrl) {
  try {
    const [img, logo] = await Promise.all([loadImg(dataUrl), loadImg('img/grayco-logo-navy.png')]);
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const lh = Math.round(Math.min(img.height * 0.11, 150)), lw = Math.round(logo.width * lh / logo.height), pad = Math.round(lh * 0.25);
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(c.width - lw - pad * 2, c.height - lh - pad * 2, lw + pad * 2, lh + pad * 2);
    x.drawImage(logo, c.width - lw - pad, c.height - lh - pad, lw, lh);
    return c.toDataURL('image/png');
  } catch (e) { return dataUrl; }
}
function shrinkImage(dataUrl, max) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.82)); };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}

// ensure3D is used by the 3D option boxes, which only show once the view exists
app.ensure3D = function () { return this.view3d || { opts: {}, rebuild() {}, setPreset() {}, toggleWalk() {}, setHolo() {}, setSpin() {} }; };

window.PlanBuilder = app;   // handy for debugging and the smoke test
requireSignIn().then(() => app.init());   // the GrayCo CRM sign-in comes first on the live site

