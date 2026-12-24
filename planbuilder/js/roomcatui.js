// roomcatui.js — patch ROOMDESIGN (owner 12/24): "have a catalog of different types of tubs vanities toilets cooktops granite and quartz colors
// faucets and shower trims shower glass different floor tile and wall tile" + "Appliances too all kinds". One view inside the Kitchen / Bath panel:
// sections with pictures → tap one → it goes on the piece that is picked, or on the only one there is; else it waits for a tap where it goes.
// The products and the sections are in roomcat.js; what a piece may take is decided here. No prices.
import * as R from './room-core.js';
import { pickedFloor } from './model.js';
import { SECTIONS, SPLASH } from './roomcat.js';
import { insideOf } from './roominside.js';

/* a section's looks: which tab of the panel they belong to, and what to tap when nothing fits by itself */
const LOOKS = { ext: 'the cabinets', bs: 'the counter or the vanity', tile: 'the shower or the tub', top: 'a counter or a vanity', door: 'the cabinets', fau: 'the sink', trim: 'the shower or the tub', drain: 'the shower', glass: 'the shower', floor: 'the room' };
const FACE = { inside: 'rd-in-roll', bar: 'rd-in-winelat', ext: 'rd-x-crown', bs: /subway-3-6-white$/, tub: 'rd-tub-oval', van: /w48/, wc: 'rd-wc-skirted', cook: /gas30/, top: /calacatta|white-with-gold/, fau: 'rd-fau-kspring', trim: 'rd-trim-bar', glass: 'rd-gdoor-hinged', floor: /check|star/, tile: /zellige.*green|hex/, appl: 'rd-range-classic-cream', sink: /farm/, door: /shaker-(navy|sage|green)|shaker-white/, shower: 'rd-shower-tile', mir: 'rd-mir-arch', acc: 'rd-acc-bar24', light: 'rd-pend-globe' };
const PIC = { bs: 'tile', tile: 'tile', floor: 'floor', top: 'top', door: 'door' };

export function installRoomCatalog(app, U, H) {
  const { pal, esc } = H, C = { open: false, sec: '', grp: -1, q: '', arm: null };
  const list = k => { const S = SECTIONS.find(s => s[0] === k); return S ? H.cat().filter(p => !p.archived && S[2](p)) : []; }, one = s => s[0].toUpperCase() + s.slice(1);
  const secOf = p => (SECTIONS.find(s => s[2](p)) || [])[0] || '';
  C.key = () => [C.open, C.sec, C.arm && C.arm.p.id].join('|');
  C.show = () => { C.open = true; C.sec = ''; C.q = ''; C.grp = -1; H.palette(); pal.scrollTop = 0; };
  C.off = () => { C.open = false; C.arm = null; };
  const back = () => { if (C.arm) { C.arm = null; U.mode = ''; } if (C.sec || C.q) { C.sec = ''; C.q = ''; C.grp = -1; } else C.open = false; H.palette(); pal.scrollTop = 0; };
  C.hint = () => C.arm ? (LOOKS[C.arm.sec] && !C.arm.bas ? `Tap ${LOOKS[C.arm.sec]} for ${H.short(C.arm.p)}.` : C.arm.inn ? `Tap the ${C.arm.p.on === 's' ? 'sink' : 'corner'} it goes in.` : C.arm.p.rk === 'set' ? `Tap the wall for the ${H.short(C.arm.p).toLowerCase()}.` : `Tap the drawing where it goes: ${H.short(C.arm.p)}.`) : '';
  const pic = (p, sec) => { U.look1 = { metal: H.metalNow(), hw: (((H.L().runs || [])[0] || {}).look || {}).hw }; return H.pic(p, PIC[sec] || 'model', {}); };
  function items(box, l, sec) { const N = C.all ? l.length : 90; box.innerHTML = l.slice(0, N).map(p => `<button type="button" data-cp="${esc(p.id)}" title="${esc(p.name)}" aria-pressed="${!!C.arm && C.arm.p.id === p.id}"><span class="p" style="background:${esc(p.color || '#ddd')}"></span><span class="n">${esc(H.short(p).replace(/^(Kitchen|Bath) faucet – /, (_, k) => k + ": ").replace(/^(Shower trim|Bath sink|Tub filler) – (\w)/, (_, k, c) => c.toUpperCase()))}</span></button>`).join('') + (l.length > N ? `<button type="button" data-cmore style="padding:14px 4px">${l.length - N} more</button>` : '') || '<p style="grid-column:1/-1">Nothing by that name.</p>'; box.querySelectorAll('[data-cp]').forEach((b, i) => U.lazy(b.querySelector('.p'), () => pic(l[i], sec || secOf(l[i])))); }
  const grid = () => { const box = pal.querySelector('[data-cgrid]'); if (!box) return; const S = SECTIONS.find(s => s[0] === C.sec); if (C.q) { const seen = new Set(), l = H.find(S ? list(C.sec) : SECTIONS.flatMap(s => list(s[0])).filter(p => !seen.has(p.id) && seen.add(p.id)), C.q); return items(box, l, C.sec); } if (!S) return; const g = S[3] && S[3][C.grp]; items(box, g ? list(C.sec).filter(g[1]) : list(C.sec), C.sec); };
  C.paint = () => {
    const S = SECTIONS.find(s => s[0] === C.sec), it = H.sel(), r = H.runOf(it); C.all = false;
    pal.innerHTML = `<button type="button" class="rd-k" data-cback>‹ ${S || C.q ? 'All sections' : 'Back'}</button><h4 style="margin-top:0;font-size:15px">${S ? esc(S[1]) : 'Catalog'}</h4>` + (C.arm ? `<p class="rd-w" role="status">${esc(C.hint())}</p>` : '') + `<div class="rd-find one"><input type="search" data-cq placeholder="${S ? 'Search in ' + esc(S[1].toLowerCase()) : 'Search the whole catalog'}" aria-label="Search the catalog" value="${esc(C.q)}"></div>`
      + (S ? (S[3] ? `<div class="rd-seg" role="group" aria-label="Kinds">${[['All']].concat(S[3]).map(([n], i) => `<button type="button" data-cg="${i - 1}" aria-pressed="${C.grp === i - 1}">${esc(n)}</button>`).join('')}</div>` : '')
        + (C.sec === 'bs' && H.small() && it && fits(it, 'bs') ? `<h4>How high</h4><div class="rd-seg" role="group">${SPLASH.filter(q => r || q[0] !== 'range').map(([v, t]) => `<button type="button" data-ch="${v}" aria-pressed="${(r ? R.splashKind(r) : (it.look || {}).bs || 'no') === v}">${esc(t)}</button>`).join('')}</div><button type="button" class="rd-b w" data-ch="slab" style="margin-bottom:8px">Slab to match the counter</button>` : '') : '')
      + `<div class="rd-sw" data-cgrid${S || C.q ? '' : ' hidden'}></div>` + (S || C.q ? '' : `<div class="rd-sw rd-cs" data-csecs>${SECTIONS.map(([k, t]) => `<button type="button" data-csec="${k}"><span class="p"></span><span class="n"><b style="font-size:12px">${esc(t)}</b><br>${list(k).length}</span></button>`).join('')}</div>`);
    if (!S && !C.q) pal.querySelectorAll('[data-csec]').forEach(b => { const k = b.dataset.csec, l = list(k), f = FACE[k], p = l.find(q => f instanceof RegExp ? f.test(q.id) : q.id === f) || l[0]; if (p) U.lazy(b.querySelector('.p'), () => pic(p, k)); }); grid();
  };
  pal.addEventListener('input', e => { if (e.target.dataset.cq == null) return; C.q = e.target.value; const S = !!C.sec, had = pal.querySelector('[data-csecs]'); if (!S) { const g = pal.querySelector('[data-cgrid]'); g.hidden = !C.q; if (had) had.hidden = !!C.q; } grid(); });
  pal.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.cback != null) back(); else if (d.csec) { C.sec = d.csec; C.grp = -1; C.q = ''; C.paint(); pal.dataset.k = ''; pal.scrollTop = 0; } else if (d.cg != null) { C.grp = +d.cg; pal.querySelectorAll('[data-cg]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); C.all = false; grid(); } else if (d.cmore != null) { C.all = true; grid(); }
    else if (d.ch) high(d.ch); else if (d.cp) take(H.prod(d.cp));
  });

  /* ── what goes on what ── */
  const vanTop = it => { const p = H.prod(it.productId) || {}; return p.rk === 'van'; };
  function fits(it, sec, q) {
    if (!it) return false; const p = H.prod(it.productId) || {}, r = H.runOf(it), pt = H.partOf(it), K = it.look || {};
    if (q && q.rk === 'in') return !!r && R.insideKind(it, pt) === q.on && (/^u?c$/.test(q.on) || (n => n >= insideOf(q.v).lo - 0.1 && n <= insideOf(q.v).hi + 0.1)(it.w * 12)); if (sec === 'ext') return !!r && (/^(crown|stack|rail|valance|corbel|ucl|ucout)$/.test(q.v) ? r.up : /^(posts|feet|level|books|round|bench|stools)$/.test(q.v) ? r.kind === 'island' : q.v === 'surround' ? r.parts.some(x => x.k === 'fridge') : /^(airsw|wdisp|soap)$/.test(q.v) ? r.parts.some(x => x.k === 'sink') : q.v === 'downd' ? r.parts.some(x => x.k === 'cook') : r.base || r.up);
    if (sec === 'bs') return r ? r.kind !== 'island' && !!r.base : R.canSplash(p); if (sec === 'top') return r ? !!r.base : R.canSplash(p); if (sec === 'door') return r ? true : vanTop(it) || p.rk === 'box' || p.v === 'panel';
    if (sec === 'fau') return q && q.rk === 'fill' ? p.rk === 'tub' && !/^alcove/.test(p.v || '') : q && /^b/.test(q.v) ? p.rk === 'van' || p.rk === 'ped' : q && q.v === 'pot' ? !!pt && /^(range|cook)$/.test(pt.k) : !!pt && pt.k === 'sink'; if (sec === 'sink' && q && q.rk === 'basin') return vanTop(it);
    const wetT = p.rk === 'shower' && p.v !== 'panel' || p.rk === 'tub' && /alcove|deck/.test(p.v || ''); if (sec === 'tile') return wetT; if (sec === 'trim') return p.rk === 'shower' || /^alcove/.test(p.v || '') && p.rk === 'tub'; if (sec === 'glass') return p.rk === 'shower'; if (sec === 'drain') return p.rk === 'shower' && p.v !== 'panel'; void K; return false;
  }
  /* put a look on a piece */
  function put(it, sec, q) {
    if (q.rk === 'in') { app.select({ kind: 'item', id: it.id }); if (U.putInside(H.sel(), q)) { U.tab = 'inside'; app.renderProps(); H.palette(); seen(H.short(q) + ' is in.'); } return; }
    if (q.rk === 'ext') { app.select({ kind: 'item', id: it.id }); const r = H.runOf(H.sel()), was = U.scope; U.scope = 'run'; if (!(r.extras || []).includes(q.v)) U.toggleExt(r, q.v); U.scope = was; U.tab = 'finish'; app.renderProps(); H.palette(); seen(q.name + ' is on.'); return; }
    const r = H.runOf(it), was = U.scope; U.scope = 'run'; app.select({ kind: 'item', id: it.id }); it = H.sel(); const tab = sec === 'bs' ? r ? 'tile' : 'bs' : sec === 'fau' ? q.rk === 'fill' ? 'fill' : q.v === 'pot' ? 'pot' : r ? 'fauk' : 'fau' : sec === 'glass' ? q.rk === 'gdoor' ? 'gdoor' : 'glass' : sec === 'sink' ? 'bas' : sec;
    if (tab === 'pot') { const pt = H.partOf(it); (pt.look = pt.look || {}).pot = 'yes'; H.end('Pot filler'); } else if (tab === 'gdoor') { it.look.door = q.v; H.end(H.short(q)); } else if (tab === 'top' && !r && H.bare(it)) { it.productId = q.id; H.end(H.short(q)); } else H.choose(q.id, tab, 1);
    U.scope = was; U.tab = { gdoor: 'glass', pot: 'model' }[tab] || tab; app.renderProps(); H.palette(); const m = H.short(q) + ' is on.'; app.status(m); seen(m);
  }
  const seen = m => { if (H.small()) app.toast(m, 6000, { label: 'See it', run: () => { const s = document.querySelector('#stage'); if (s) s.scrollIntoView({ block: 'nearest' }); } }); };
  const near = (p, sec, q) => { let b = null; H.L().items.forEach(i => { if (!fits(i, sec, q)) return; const a = -(i.rot || 0) * Math.PI / 180, x = p.x - i.x, y = p.y - i.y, u = Math.abs(x * Math.cos(a) - y * Math.sin(a)) - i.w / 2, v = Math.abs(x * Math.sin(a) + y * Math.cos(a)) - i.d / 2, d = Math.hypot(Math.max(0, u), Math.max(0, v)); if (d < 1.2 && (!b || d < b.d)) b = { i, d }; }); return b && b.i; };
  const only = (sec, q) => { const m = new Map(); H.L().items.forEach(i => { if (fits(i, sec, q)) { const k = sec === 'fau' && i.part || i.run || i.id; if (!m.has(k)) m.set(k, i); } }); return m.size === 1 ? [...m.values()][0] : null; };
  function high(v) { const it = H.sel(), r = H.runOf(it); if (!it) return; if (v === 'range' && !r.parts.some(q => /^(range|cook)$/.test(q.k))) return app.toast('There is no range or cooktop on this wall yet.'); if (r) { if (v === 'slab') { r.look.bst = 'slab'; if (!r.splash) r.splash = true; } else r.splash = v === 'no' ? false : v === 'full' ? true : v; } else { const K = it.look = it.look || {}; if (v === 'slab') { K.bst = 'slab'; if (!/^(low|full|ceil)$/.test(K.bs || '')) K.bs = 'full'; } else K.bs = v; } H.end('Backsplash'); C.paint(); }
  function take(q) {
    if (!q) return; const sec = q.rk === 'drain' ? 'drain' : C.sec && SECTIONS.find(s => s[0] === C.sec)[2](q) ? C.sec : secOf(q), look = !!LOOKS[sec] || q.rk === 'basin' || (q.rk === 'in' && /^(c|uc|s)$/.test(q.on)), it = H.sel(); C.arm = null; if (U.mode === 'cat') U.mode = '';
    if (!H.L().walls.length) return app.toast('First the size of the room.');
    if (sec === 'floor') { const s = app.selection, rs = H.L().rooms.filter(r => !r.outdoor), rm = s && s.kind === 'room' ? H.roomFor() : rs.length === 1 ? rs[0] : null; if (rm) return floor(rm, q); }
    else if (q.rk === 'in' && it && fits(it, sec, q)) return put(it, sec, q); else if (look) { const t = it && fits(it, sec, q) ? it : only(sec, q); if (t) return put(t, sec, q); if (q.rk === 'in' && !H.L().items.some(i => fits(i, sec, q))) return app.toast(q.on === 's' ? 'Put the sink in first. Then this goes under it.' : 'This goes where two rows of cabinets meet in a corner. There is no corner yet.', 6000); if (q.rk === 'ext' && !H.L().items.some(i => fits(i, sec, q))) return app.toast(q.v === 'surround' ? 'Put the refrigerator in first.' : /^(airsw|wdisp|soap)$/.test(q.v) ? 'Put the sink in first.' : q.v === 'downd' ? 'Put a cooktop in first.' : q.grp === 'Island' ? 'Draw an island first.' : 'Draw the cabinets first.', 6000); if (!H.L().items.some(i => fits(i, sec, q))) return app.toast(sec === 'fau' || sec === 'sink' ? 'Put the ' + (q.rk === 'fill' ? 'tub' : /^b/.test(q.v) || q.rk === 'basin' ? 'vanity' : q.v === 'pot' ? 'range' : 'sink') + ' in first. Then this goes on it.' : `There is nothing for it yet. First put in ${LOOKS[sec]}.`, 6000); }
    else if (it && swap(it, q)) return;
    C.arm = { p: q, sec, bas: q.rk === 'basin' || (look && q.rk === 'in'), inn: look && q.rk === 'in' }; U.mode = 'cat'; C.paint(); pal.dataset.k = ''; app.plan.cv.style.cursor = 'crosshair'; if (app.view === '3d' && !look) app.setView(H.small() ? 'plan' : 'split'); app.status(C.hint()); app.toast(C.hint(), 5000); if (H.small()) { const s = document.querySelector('#stage'); if (s) s.scrollIntoView({ block: 'nearest' }); }
  }
  function floor(rm, q) { rm.floorId = q.id; pickedFloor(rm); delete rm.floorLay; app.selection = { kind: 'room', id: rm.id }; U.tab = 'floor'; U.last = 'room' + rm.id; H.end(H.short(q)); app.select(app.selection); H.palette(); app.status(H.short(q) + ' is on.'); seen(H.short(q) + ' is on.'); }
  /* the picked piece is of the same kind: this one takes its place */
  function swap(it, q) {
    const pt = H.partOf(it), p = H.prod(it.productId) || {}, k = R.partKind(q); if (pt ? pt.k !== k || !k : it.run || !p.rk || p.rk !== q.rk && !(k && R.partKind(p) === k)) return false; if (p.rk === 'light' && /van|sconce/.test(p.v) !== /van|sconce/.test(q.v)) return false;
    U.tab = 'model'; H.choose(q.id, 'model'); H.palette(); return true;
  }
  C.tapped = (p, onIt) => {
    const A = C.arm; if (!A) return; const q = A.p, sec = A.sec, l = H.L(); if (onIt && onIt.of) onIt = H.itemOf(onIt.of); const stop = () => { C.arm = null; U.mode = ''; app.plan.cv.style.cursor = 'default'; };
    if (sec === 'floor') { const rm = R.roomOf(l, p); if (!rm) return app.toast('Tap inside a room.'); stop(); return floor(rm, q); }
    if (LOOKS[sec] || A.bas) { const t = onIt && fits(onIt, sec, q) ? onIt : near(p, sec, q); if (!t) return app.toast(C.hint()); stop(); return put(t, sec, q); }
    if (place(p, onIt, q)) { stop(); H.palette(); }
  };
  C.from3D = pk => { const A = C.arm; if (!A) return false; if (pk.kind === 'item') { const it = H.itemOf(pk.id); if (!it) return true; if (LOOKS[A.sec] || A.bas) C.tapped({ x: it.x, y: it.y }, it); else { C.arm = null; U.mode = ''; app.select({ kind: 'item', id: it.id }); if (!swap(H.sel(), A.p)) take(A.p); } return true; } if (pk.kind === 'room' && A.sec === 'floor') { const rm = H.L().rooms.find(r => r.id === pk.id); if (rm) { C.arm = null; U.mode = ''; floor(rm, A.p); return true; } } app.toast(LOOKS[A.sec] ? C.hint() : 'Tap the drawing, where it goes.'); return true; };

  /* a new piece where it was tapped: in the cabinets when there are some, else with its back on the nearest wall */
  function place(p, onIt, q) {
    const l = H.L(), k = R.partKind(q), cab = (R.LOOK && ((l.runs || [])[0] || {}).look || R.LOOK), metal = H.metalNow(), wall = { cab: cab.cab, metal };
    if (q.rk === 'set') { const g = R.addSet(l, q.v, p, H.cat(), { cab: cab.cab, counter: cab.counter, metal, hw: cab.hw }); if (!g.ok) { app.toast(g.say, 6000); return false; } R.applyRooms(H.P(), H.cat()); const b = l.items.find(i => i.run === g.run.id && i.look.k === 'counter'); H.done(H.short(q), b && b.id); return true; }
    if (k) {
      const a = R.runAt(l, p); if (a) { const same = onIt && H.partOf(onIt); if (same && same.k === k && onIt.run === a.run.id) { app.select({ kind: 'item', id: onIt.id }); U.tab = 'model'; H.choose(q.id, 'model'); return true; } const g = R.dropIn(l, a.run, a.u, q, H.cat(), { k }); if (!g.ok) { app.toast(g.say, 6000); return false; } R.applyRooms(H.P(), H.cat()); const b = l.items.find(i => i.part === g.part.id && !/-base$/.test(i.productId)) || l.items.find(i => i.part === g.part.id); H.done(H.short(q), b && b.id); if (g.say.trim()) app.toast(g.say.trim(), 5000); return true; }
      if (/^(sink|cook|hood|micro)$/.test(k)) { app.toast('Draw the cabinets first. Then this goes in them.'); return false; } const it = H.put(q.id, p, {}, wall); R.snapBack(l, it, q, H.cat()); H.done(H.short(q), it.id); return true;
    }
    const wet = q.rk === 'shower' || (q.rk === 'tub' && /^(alcove|deck|corner|walkin)/.test(q.v)), tileL = { tile: 'tile-w-subway-3-6-white', metal };
    if (wet) { const f = R.faceNear(l, p, 5), v = f && Math.abs(f.F.n.x) > 0.5, w = q.w, h = q.d; if (f) { const lo = f.lim.lo + w / 2, hi = f.lim.hi - w / 2; let u = f.u; if (lo <= hi) { if (u < lo + 1) u = lo; if (u > hi - 1) u = hi; } const c = R.at(f.F, u, h / 2); p = c; } const s = R.wetRect(l, v ? { x: p.x - h / 2, y: p.y - w / 2, w: h, h: w } : { x: p.x - w / 2, y: p.y - h / 2, w, h }), it = H.put(q.id, s, { w: s.w, d: s.d, rot: s.rot }, q.rk === 'shower' ? { ...tileL, pan: 'tile-w-penny-round-white', glass: 'frameless', door: 'hinged', head: 'wall' } : /^(alcove|deck)/.test(q.v) ? tileL : { metal }); if (/^(corner|walkin|neo)/.test(q.v)) { Object.assign(it, { w: q.w, d: q.d }); if (f) { R.snapBack(l, it, q, H.cat()); const c = R.faceNear(l, it, 6); if (c && q.v !== 'walkin') { const u = c.u - c.lim.lo < c.lim.hi - c.u ? c.lim.lo + it.w / 2 : c.lim.hi - it.w / 2, z = R.at(c.F, u, it.d / 2); it.x = H.RD(z.x); it.y = H.RD(z.y); } } } H.done(H.short(q), it.id); return true; }
    if (q.rk === 'hood') { const it = H.put(q.id, p, {}, { metal }), a = R.runAt(l, p); if (a && a.run.kind === 'island') { const c = R.at(a.F, a.u, a.run.d / 2); it.x = H.RD(c.x); it.y = H.RD(c.y); it.rot = a.F.rot; } H.done(H.short(q), it.id); return true; }
    if (q.rk === 'small') { const a = R.runAt(l, p); if (!a || !a.run.base) { app.toast('Tap a counter for it.'); return false; } const c = R.at(a.F, a.u, a.run.kind === 'island' ? a.run.d / 2 : q.d / 2 + 0.25), it = H.put(q.id, { x: H.RD(c.x), y: H.RD(c.y) }, { rot: a.F.rot, elev: R.TOP }, { metal }); H.done(H.short(q), it.id); return true; }
    if (q.rk === 'light' && !/van|sconce/.test(q.v)) { const it = H.put(q.id, p, {}, { metal }), a = R.runAt(l, p); if (a && a.run.kind === 'island') { const c = R.at(a.F, a.u, a.run.d / 2); it.x = H.RD(c.x); it.y = H.RD(c.y); it.rot = a.F.rot; } H.done(H.short(q), it.id); return true; }
    const it = H.put(q.id, p, {}, q.rk === 'van' ? { cab: cab.cab, counter: cab.counter, metal, hw: 'bar' } : { metal }); if (q.rk === 'mir') { const v = l.items.find(i => (H.prod(i.productId) || {}).rk === 'van' && Math.hypot(i.x - p.x, i.y - p.y) < 2.6); if (v) it.w = Math.min(it.w, H.RD((v.w >= 5 ? v.w / 2 : v.w) - 0.3)); }
    const okd = R.snapBack(l, it, q, H.cat()); if (!okd && /^(mir|light|van|wc|ped|acc)$/.test(q.rk || '')) { l.items = l.items.filter(i => i !== it); app.toast('Tap next to a wall.'); return false; } H.done(H.short(q), it.id); return true;
  }
  return C;
}
