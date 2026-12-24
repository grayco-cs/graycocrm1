// PlanBuilder shell (patch PBSHELL): the job's 3D model in a construction dashboard.
//   LEFT   project + Rev, TOTAL, $/SF, key quantity tiles (only what the takeoff has), SYSTEMS by trade ($ staff only) with eye toggles
//   TOP    view Iso / Top / Front / Side · CUTAWAY (a clipping plane) · Finished / Explode / Ortho / Blueprint / Grid · tools
//   RIGHT  the picked system: phase, Total / $/SF / Share, line items (qty, unit, amount, unit price), markups, total —
//          every line opens its plan sheet at the spot (🔵 read · 🟡 measured · blank = needs a quantity / Needs pricing)
//   BOTTOM the build sequence: play, step, phase, scrub, speed 0.5–4×, "in place $" — the job's CRM schedule when it has one
//   LABELS grid bubbles, dimension strings, level tags, room names
//   + plans beside the model (synced), measure, meeting mode, GLB export (no prices) / import (second opinion, never counted)
// No timers that call the cloud: the player and the drop-in run on requestAnimationFrame, locally.
import * as THREE from 'three';
import { NOBODY, systemsOf, totalOf, keyTiles, grossSF, sequenceFor, inPlace, inPlaceAmount, sheetMap, firstRef, ftIn, money, moneyK, systemOfLayer } from './pbshell-core.js';
import { SheetView } from './pbsheet.js';
import { exportCleanGLB, importSecondOpinion, placeOn } from './glbio.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = v => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
const n1 = v => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('en-US'));
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1M6.6 6.6A17 17 0 002 12s3.6 7 10 7a10 10 0 005.4-1.6"/></svg>';
const EXPLODE = { site: 0, siteutil: 0, landscape: 0, concrete: 0, steel: 1, framing: 1, stairs: 1, hvac: 2, plumbing: 2, electrical: 2, fire: 2, firealarm: 2, lowvolt: 2, insulation: 3, drywall: 3, ceilings: 3, paint: 3, flooring: 3, trim: 3, casework: 3, doors: 4, windows: 4, siding: 4, roofing: 5 };
const CONF = { blue: ['b', '🔵', 'read from the plans'], yellow: ['y', '🟡', 'measured from the drawing'], manual: ['m', '✎', 'entered by hand'] };

/**
 * root: the page element (fills its box) · opts: {
 *   makeViewer(el) → Trade3D, project, record, prices (staff role: the server said so), sub (view-only page for a sub),
 *   schedule ([{title,date,endDate,done}] from the CRM), today ('YYYY-MM-DD'), rev, title, loadPdf() → Promise<pdfDoc>,
 *   sheets ([{i,number,title}]), markups (a Markups instance, optional, set later with shell.setMarkups), onRough() }
 */
export function mountShell(root, opts = {}) {
  root.classList.add('pbs'); root.innerHTML = '';
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';   /* the host sizes the shell */
  const st = document.getElementById('pbs-css') || Object.assign(document.createElement('style'), { id: 'pbs-css', textContent: PBS_CSS }); document.head.append(st);
  const P = opts.project, record = opts.record || { trades: {} };
  const S = { mode: 'finished', view: 'iso', cut: 100, sel: null, hidden: new Set(), step: 0, playing: false, speed: 1, split: false, measure: false, meet: false, meetPrices: false,
    labels: { grid: true, dims: true, levels: true, rooms: true }, pick: null, pen: false, second: null };
  const priceOk = () => !!opts.prices && !opts.sub && (!S.meet || S.meetPrices);

  root.innerHTML = `
    <div class="pbs-stage"><div class="pbs-3d"><div class="pbs-labels" aria-hidden="true"></div><canvas class="pbs-pen" hidden></canvas></div><div class="pbs-split" hidden></div></div>
    <aside class="pbs-left pbs-glass" aria-label="Project and systems"></aside>
    <div class="pbs-top pbs-glass" role="toolbar" aria-label="View">
      <span class="pbs-lab">View</span><div class="pbs-seg" data-g="view">${[['iso', 'Iso'], ['top', 'Top'], ['front', 'Front'], ['side', 'Side']].map(([k, l]) => `<button data-view="${k}" class="${k === 'iso' ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="pbs-div"></span><span class="pbs-lab">Cutaway</span><input type="range" class="pbs-range" data-cut min="5" max="100" value="100" aria-label="Cutaway height">
      <span class="pbs-div"></span><div class="pbs-seg" data-g="mode">${[['finished', 'Finished'], ['explode', 'Explode'], ['ortho', 'Ortho'], ['blueprint', 'Blueprint'], ['grid', 'Grid']].map(([k, l]) => `<button data-mode="${k}" class="${k === 'finished' ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="pbs-div"></span>
      <div class="pbs-tools">
        <button data-tool="measure" title="Measure: tap two points">📏 <span>Measure</span></button>
        ${opts.loadPdf ? '<button data-tool="split" title="Plans beside the model">📄 <span>Plans</span></button>' : ''}
        <button data-tool="meet" title="Meeting mode: full screen, big controls, pen">🖥 <span>Meeting</span></button>
        <div class="pbs-mw"><button data-tool="labels" title="Labels">🏷 <span>Labels</span></button>
          <div class="pbs-menu" data-menu="labels" hidden>${[['grid', 'Grid bubbles'], ['dims', 'Dimension strings'], ['levels', 'Level tags'], ['rooms', 'Room names']].map(([k, l]) => `<label><input type="checkbox" data-lab="${k}" checked> ${l}</label>`).join('')}</div></div>
        <div class="pbs-mw"><button data-tool="more" title="More">⋯</button>
          <div class="pbs-menu" data-menu="more" hidden>
            <button data-act="layers">▤ Layers, details &amp; finishes</button>
            ${opts.markupsAllowed === false ? '' : '<button data-act="marks">✏️ Markups</button>'}
            <button data-act="glb">⤓ Export 3D model (.glb, no prices)</button>
            ${opts.sub ? '' : '<label class="pbs-file">⤒ Import a .glb — second opinion (never counted)<input type="file" accept=".glb,.gltf,model/gltf-binary" data-act="glbin" hidden></label>'}
            ${opts.onRough ? '<button data-act="rough">🧱 Rough model from one sheet or photo…</button>' : ''}
            <button data-act="theme">◐ Light / dark</button>
          </div></div>
      </div>
    </div>
    <aside class="pbs-right pbs-glass" hidden aria-label="Line items"></aside>
    <div class="pbs-player pbs-glass">
      <div class="pbs-prow">
        <button class="pbs-play" data-play aria-label="Play the build sequence"></button>
        <div class="pbs-meta"><small>Step</small><b data-stepn>0</b></div>
        <div class="pbs-meta wide"><small>Phase</small><b data-phase></b></div>
        <input type="range" class="pbs-range grow" data-scrub min="0" max="16" value="16" aria-label="Build step">
        <span class="pbs-lab">Speed</span><div class="pbs-seg small" data-g="speed">${[0.5, 1, 2, 4].map(s => `<button data-speed="${s}" class="${s === 1 ? 'on' : ''}">${s}×</button>`).join('')}</div>
        <button class="pbs-spd1" data-speedcycle aria-label="Speed 1× (tap to change)">1×</button>
        <div class="pbs-meta end" data-inplace-wrap><small>In place</small><b data-inplace>—</b></div>
      </div>
      <div class="pbs-chips" data-chips></div>
    </div>
    <div class="pbs-meetbar pbs-glass" hidden><button data-meet="pen">✒️ Pen</button><button data-meet="clear">Clear ink</button>${opts.prices && !opts.sub ? '<label><input type="checkbox" data-meet="prices"> Show $ (staff only in the room)</label>' : ''}<button data-meet="exit">✕ Exit meeting</button></div>
    <div class="pbs-toast" hidden></div>`;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const left = $('.pbs-left'), right = $('.pbs-right'), el3d = $('.pbs-3d'), labelsEl = $('.pbs-labels'), splitEl = $('.pbs-split');
  const toast = (t, ms = 2600) => { const x = $('.pbs-toast'); x.textContent = t; x.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { x.hidden = true; }, ms); };

  // ---------------------------------------------------------------- the viewer
  const v = opts.makeViewer(el3d);
  const T = v.trades(), drawn = T.filter(t => !t.notRead).map(t => t.id);
  let rows = systemsOf(record, drawn, { prices: priceOk() });
  const phases = sequenceFor(rows, opts.schedule, opts.today);
  S.step = phases.length;
  const sysById = () => Object.fromEntries(rows.map(r => [r.id, r]));
  const sf = grossSF(P), maps = sheetMap(P);
  const box = v.box.clone(); const H = Math.max(10, box.max.y - box.min.y), ground = box.min.y;
  // the element card's own "Open sheet" goes to the same place as a line
  v.opts.onOpenSheet = info => openSheet(firstRef(info.ref), info.point ? { x: info.point.x, y: info.point.z } : null, info.trade);

  // ---------------------------------------------------------------- LEFT
  function paintLeft() {
    rows = systemsOf(record, drawn, { prices: priceOk() }); sequenceFor(rows, opts.schedule, opts.today);
    const tot = totalOf(record, rows, { prices: priceOk() }), tiles = keyTiles(record), pr = priceOk();
    const psf = pr && tot.amount != null && sf ? tot.amount / sf : null;
    const allTiles = [pr ? { label: '$ / SF', value: psf == null ? '—' : '$' + psf.toFixed(2), note: psf == null ? (sf ? 'Needs pricing' : 'no floor area read') : '' } : null,
      pr ? { label: 'Floor area', value: sf ? n0(sf) : '—', unit: sf ? 'SF' : '', note: sf ? '' : 'no rooms read' } : null,
      ...(opts.sub ? [] : tiles.map(t => ({ label: t.label, value: n1(t.value), unit: t.unit, note: t.note })))].filter(Boolean).slice(0, 8);
    const rev = opts.rev || (record.runs && record.runs.length) || '';
    left.innerHTML = `<div class="pbs-handle" data-sheet-toggle aria-label="Show systems"></div>
      <div class="pbs-proj"><div class="pbs-pn">${esc(opts.title || P.name || 'Project')}</div>${rev ? `<span class="pbs-rev">Rev ${esc(rev)}</span>` : ''}${S.second ? '<span class="pbs-rev so">+ second opinion</span>' : ''}${P.roughModel ? '<span class="pbs-rev rough">Rough model</span>' : ''}</div>
      ${pr ? `<div class="pbs-total"><small>Total${tot.source ? ' · ' + esc(tot.source) : ''}</small><b>${tot.amount == null ? '—' : money(tot.amount)}</b>${tot.amount == null || tot.needPricing ? `<span class="pbs-np">${tot.needPricing ? tot.needPricing + ' line' + (tot.needPricing === 1 ? '' : 's') + ' · ' : ''}Needs pricing</span>` : ''}</div>`
        : `<div class="pbs-total"><small>${opts.sub ? 'Model for reference' : 'Floor area'}</small><b>${sf ? n0(sf) + ' <em>SF</em>' : '—'}</b>${opts.sub ? '<span class="pbs-np n">Bid from the plans and specs</span>' : S.meet && opts.prices ? '<span class="pbs-np n">Prices hidden for the meeting</span>' : ''}</div>`}
      <div class="pbs-tiles">${allTiles.map(t => `<div class="pbs-tile"><small>${esc(t.label)}</small><b>${esc(t.value)}${t.unit ? ` <em>${esc(t.unit)}</em>` : ''}</b>${t.note ? `<span>${esc(t.note)}</span>` : ''}</div>`).join('')}</div>
      <div class="pbs-sh"><span>Systems</span><span class="pbs-cnt">${rows.length}</span></div>
      <div class="pbs-sys">${rows.map(r => `<div class="pbs-row ${S.sel === r.id ? 'sel' : ''} ${S.hidden.has(r.id) ? 'off' : ''} ${r.drawn ? '' : 'nod'}" data-sys="${r.id}" tabindex="0" role="button" aria-pressed="${S.sel === r.id}">
          <i style="--c:${r.color}"></i><span class="nm">${esc(r.name)}${r.drawn ? '' : '<small>not in 3D</small>'}</span>
          ${pr ? `<span class="amt ${r.amount == null ? 'np' : ''}" title="${r.amount == null ? 'Needs pricing' : r.needPricing ? r.needPricing + ' line(s) still need pricing' : 'priced lines'}">${r.amount == null ? '—' : moneyK(r.amount)}${r.amount != null && r.needPricing ? '<sup>+</sup>' : ''}</span>` : ''}
          <button class="eye" data-eye="${r.id}" aria-label="${S.hidden.has(r.id) ? 'Show' : 'Hide'} ${esc(r.name)}">${S.hidden.has(r.id) ? EYE_OFF : EYE}</button></div>`).join('')}
        ${S.second ? `<div class="pbs-row so ${S.second.visible ? '' : 'off'}" data-sys="__second"><i style="--c:#c88cff"></i><span class="nm">${esc(S.second.userData.name)}<small>second opinion · never counted</small></span><button class="eye" data-eye="__second">${S.second.visible ? EYE : EYE_OFF}</button></div>` : ''}
      </div>
      ${opts.sub ? '' : '<div class="pbs-legend"><span>🔵 read</span><span>🟡 measured</span><span class="bl">▨ blank = a question</span></div>'}`;
  }
  left.addEventListener('click', e => {
    if (e.target.closest('[data-sheet-toggle]')) { left.classList.toggle('open'); return; }
    const eye = e.target.closest('[data-eye]');
    if (eye) { e.stopPropagation(); const id = eye.dataset.eye; if (id === '__second') { S.second.visible = !S.second.visible; v.render(); } else { S.hidden.has(id) ? S.hidden.delete(id) : S.hidden.add(id); show(); } paintLeft(); return; }
    const row = e.target.closest('[data-sys]'); if (row && row.dataset.sys !== '__second') select(S.sel === row.dataset.sys ? null : row.dataset.sys);
  });
  left.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.sys) { e.preventDefault(); e.target.click(); } });

  // ---------------------------------------------------------------- RIGHT: the picked system
  function paintRight() {
    const r = S.sel && sysById()[S.sel]; right.hidden = !r; root.classList.toggle('pbs-has-right', !!r); if (!r) return;
    const pr = priceOk(), tot = totalOf(record, rows, { prices: pr }), ph = phases.find(p => p.std >= r.step) || phases[phases.length - 1];
    const share = pr && r.amount != null && tot.amount ? (r.amount / tot.amount * 100) : null;
    const conf = c => { const x = CONF[c]; return x ? `<span class="cf ${x[0]}" title="${x[2]}">${x[1]}</span>` : '<span class="cf n" title="blank — not known">▨</span>'; };
    const items = r.items, mats = r.materials;
    const lineBtn = (ref, i, kind) => ref ? `<button class="ref" data-line="${kind}:${i}" title="Open ${esc(firstRef(ref))} at this spot">📄 ${esc(firstRef(ref))}</button>` : '<span class="ref none">no sheet</span>';
    right.innerHTML = `<button class="x" data-close aria-label="Close">✕</button>
      <div class="pbs-rh"><i style="--c:${r.color}"></i><div><b>${esc(r.name)}</b><small>Phase: ${esc(ph ? ph.name : '—')}</small></div></div>
      ${opts.sub ? '<p class="pbs-note">Model for reference — bid from the plans and specs.</p>' : `
      <div class="pbs-rtiles">${pr ? `<div><small>Total</small><b>${money(r.amount)}</b></div><div><small>$ / SF</small><b>${r.amount != null && sf ? '$' + (r.amount / sf).toFixed(2) : '—'}</b></div><div><small>Share</small><b>${share == null ? '—' : share.toFixed(1) + '%'}</b></div>`
        : `<div><small>Lines</small><b>${items.length}</b></div><div><small>Read / measured</small><b>${items.filter(i => i.confidence === 'blue' || i.confidence === 'yellow').length}</b></div><div><small>Blank</small><b>${items.filter(i => i.qty == null).length}</b></div>`}</div>
      <div class="pbs-sh"><span>Takeoff</span><span class="pbs-cnt">${items.length}</span></div>
      <div class="pbs-lines">${items.length ? items.map((i, k) => `<div class="pbs-li ${i.qty == null ? 'blank' : ''}" data-line="i:${k}" role="button" tabindex="0">
          <div class="l1">${conf(i.confidence)}<span class="it">${esc(i.item)}</span><span class="q">${i.qty == null ? '—' : n1(i.qty) + ' <em>' + esc(i.unit) + '</em>'}</span></div>
          <div class="l2">${i.qty == null ? '<span class="np">Needs a quantity</span>' : `<span>${i.read ? '<b class="np">' + NOBODY + '</b> · ' : ''}${esc(i.method).slice(0, 80)}</span>`}${lineBtn(i.ref, k, 'i')}</div></div>`).join('') : '<p class="pbs-note">Nothing in the takeoff for this system — shown from the drawing only.</p>'}</div>
      ${mats.length ? `<div class="pbs-sh"><span>Line items</span><span class="pbs-cnt">${mats.length}</span></div>
      <div class="pbs-lines">${mats.map((m, k) => `<div class="pbs-li ${pr && m.amount == null ? 'unpriced' : ''}" data-line="m:${k}" role="button" tabindex="0">
          <div class="l1"><span class="it">${esc(m.item)}</span><span class="q">${m.qty == null ? '—' : n1(m.qty) + ' <em>' + esc(m.unit) + '</em>'}</span>${pr ? `<span class="a">${m.amount == null ? '—' : money(m.amount)}</span>` : ''}</div>
          <div class="l2">${m.read ? `<span class="np">${NOBODY}</span>` : ''}${pr ? (m.amount == null ? '<span class="np">Needs pricing</span>' : `<span>$${m.unitPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} / ${esc(m.unit)}${m.priceSource ? ' · ' + esc(m.priceSource) : ''}</span>`) : '<span></span>'}${lineBtn(m.ref || (items[0] && items[0].ref), k, 'm')}</div></div>`).join('')}</div>` : ''}
      ${pr ? `<div class="pbs-tot"><div><span>Subtotal</span><b>${money(r.amount)}</b></div><div><span>Markups</span><b title="Markups come from the approved estimate">—</b></div><div class="g"><span>Total</span><b>${money(r.amount)}</b></div>${r.needPricing ? `<div class="np">${r.needPricing} line${r.needPricing === 1 ? '' : 's'} need pricing — the total is the priced lines only</div>` : ''}</div>` : ''}`}`;
  }
  right.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { select(null); return; }
    const L = e.target.closest('[data-line]'); if (!L) return; const [kind, k] = L.dataset.line.split(':'), r = sysById()[S.sel]; if (!r) return;
    const line = kind === 'i' ? r.items[+k] : r.materials[+k]; const ref = firstRef(line.ref || (r.items[0] && r.items[0].ref));
    if (!ref) { toast('This line has no sheet reference.'); return; }
    openSheet(ref, S.pick && S.pick.sys === r.id ? S.pick.pt : null, null, r);
  });
  right.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.line) e.target.click(); });

  // ---------------------------------------------------------------- showing: eye toggles × build step × mode × selection
  const matCache = {};
  const mc = (k, f) => matCache[k] || (matCache[k] = f());
  const layerColor = id => { const s = rows.find(r => r.layers.includes(id)); return s ? s.color : '#9aa0a6'; };
  function show() {
    const on = inPlace(rows, phases, S.step);
    rows.forEach(r => r.layers.forEach(l => { if (v.groups[l]) v.on[l] = !S.hidden.has(r.id) && on.has(r.id); }));
    v.apply(); look();
  }
  function look() {
    const bp = S.mode === 'blueprint', clay = S.mode === 'grid', sel = S.sel ? new Set((sysById()[S.sel] || { layers: [] }).layers) : null;
    const dy = Math.max(8, H * 0.55);
    Object.entries(v.groups).forEach(([k, g]) => {
      const base = S.mode === 'explode' ? (EXPLODE[k] || 0) * dy : 0; g.userData.baseY = base; g.position.y = base + (g.userData.dropY || 0);
      const col = layerColor(k), isSel = sel && sel.has(k);
      g.traverse(o => {
        if (o.userData && o.userData.bpEdge) { o.visible = bp && (!sel || isSel || true); if (o.visible) o.material = mc('e' + col + (sel && !isSel ? 'g' : ''), () => new THREE.LineBasicMaterial({ color: sel && !isSel ? '#8fa3a0' : col, transparent: true, opacity: sel && !isSel ? 0.16 : 0.85, depthWrite: false })); return; }
        if (!(o.isMesh || o.isInstancedMesh) || !o.material || o.userData.secondOpinion) return;
        const m0 = o.userData.mat0 || (o.userData.mat0 = o.material);
        if (o.material === o.userData.matPeel) return;   // peel-away (layers panel) wins
        if (bp) {
          o.material = isSel ? mc('g' + col, () => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.5, transparent: true, opacity: 0.92 }))
            : mc('x' + col + (sel ? 's' : ''), () => new THREE.MeshBasicMaterial({ color: sel ? '#9fb3ae' : col, transparent: true, opacity: sel ? 0.04 : 0.1, depthWrite: false }));
          o.castShadow = false;
          if (!o.userData.bpEdgeMade && o.isMesh && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count < 300000) {
            o.userData.bpEdgeMade = true; const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 28), mc('e' + col, () => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false })));
            e.userData.bpEdge = true; e.userData.edge = true; e.raycast = () => {}; o.add(e);
          }
        } else if (clay) { o.material = sel && !isSel ? mc('cg', () => new THREE.MeshStandardMaterial({ color: '#d8d4cc', transparent: true, opacity: 0.12, depthWrite: false })) : isSel ? mc('g' + col, () => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.5, transparent: true, opacity: 0.92 })) : mc('clay', () => new THREE.MeshStandardMaterial({ color: '#dcd8d0', roughness: 0.9 })); }
        else if (sel && !isSel) { o.material = m0.userData.ghost || (m0.userData.ghost = Object.assign(m0.clone(), { transparent: true, opacity: 0.1, depthWrite: false })); o.castShadow = false; }
        else o.material = m0;
      });
    });
    root.classList.toggle('pbs-bp', bp); root.classList.toggle('pbs-clay', clay);
    if (v.pad) v.pad.visible = !bp; if (v.shadowCatcher) v.shadowCatcher.visible = !bp;
    if (v.gridH) { v.gridH.visible = bp || clay || v.theme === 'dark'; v.gridH.material.opacity = bp ? 0.9 : 0.55; }
    gridLines.visible = S.labels.grid && (bp || clay || S.mode === 'ortho' || S.view === 'top');
    v.render();
  }

  // ---------------------------------------------------------------- cutaway
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
  function setCut(p) { S.cut = p; const y = ground + (box.max.y - ground) * p / 100; cutPlane.constant = y; v.renderer.clippingPlanes = p >= 100 ? [] : [cutPlane]; v.cut = p >= 100 ? null : cutPlane; v.render(); }

  // ---------------------------------------------------------------- camera: views + ortho
  const persp = v.camera; let ortho = null;
  function setOrtho(on) {
    if (on && v.camera === persp) {
      const d = persp.position.distanceTo(v.controls.target), h = 2 * d * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)), a = persp.aspect;
      ortho = ortho || new THREE.OrthographicCamera(-h * a / 2, h * a / 2, h / 2, -h / 2, -v.radius * 40, v.radius * 40);
      Object.assign(ortho, { left: -h * a / 2, right: h * a / 2, top: h / 2, bottom: -h / 2, zoom: 1 }); ortho.position.copy(persp.position); ortho.quaternion.copy(persp.quaternion); ortho.updateProjectionMatrix();
      ortho.userData.h = h; v.camera = ortho; v.controls.object = ortho;
    } else if (!on && v.camera !== persp) { persp.position.copy(v.camera.position); v.camera = persp; v.controls.object = persp; }
    v.controls.update(); v.render();
  }
  new ResizeObserver(() => { if (ortho && v.camera === ortho) { const a = el3d.clientWidth / Math.max(1, el3d.clientHeight), h = ortho.userData.h; Object.assign(ortho, { left: -h * a / 2, right: h * a / 2, top: h / 2, bottom: -h / 2 }); ortho.updateProjectionMatrix(); v.render(); } }).observe(el3d);
  function setView(name) { S.view = name; $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === name)); v.view(name); look(); }

  // ---------------------------------------------------------------- labels: grid bubbles, dimension strings, level tags, room names
  const gridLines = new THREE.Group(); gridLines.name = 'pbs-grid'; v.scene.add(gridLines);
  const dimLines = new THREE.Group(); dimLines.name = 'pbs-dims'; v.scene.add(dimLines);
  const LBL = [];   // { kind, pos: Vector3, el, level }
  const addLabel = (kind, pos, html, cls, extra) => { const e = document.createElement('div'); e.className = 'pbs-lbl ' + cls; e.innerHTML = html; labelsEl.append(e); const L = Object.assign({ kind, pos, el: e }, extra || {}); LBL.push(L); return L; };
  (function buildLabels() {
    const lm = new THREE.LineDashedMaterial({ color: '#8fd3c4', transparent: true, opacity: 0.5, dashSize: 1.2, gapSize: 0.8 }), y0 = ground + 0.05;
    const grid = P.planLayers && P.planLayers.frame && P.planLayers.frame.grid;
    const x0 = box.min.x - 18, x1 = box.max.x + 18, z0 = box.min.z - 18, z1 = box.max.z + 18, pts = []; let pair = 0;
    if (grid && grid.xs && grid.ys) {
      grid.xs.forEach(g => { pts.push(new THREE.Vector3(g.x, y0, z0), new THREE.Vector3(g.x, y0, z1)); pair++; addLabel('grid', new THREE.Vector3(g.x, y0, z0 - 2.2), esc(g.label), 'bub', { pair }); addLabel('grid', new THREE.Vector3(g.x, y0, z1 + 2.2), esc(g.label), 'bub', { pair }); });
      grid.ys.forEach(g => { pts.push(new THREE.Vector3(x0, y0, g.y), new THREE.Vector3(x1, y0, g.y)); pair++; addLabel('grid', new THREE.Vector3(x0 - 2.2, y0, g.y), esc(g.label), 'bub', { pair }); addLabel('grid', new THREE.Vector3(x1 + 2.2, y0, g.y), esc(g.label), 'bub', { pair }); });
      const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lm); ls.computeLineDistances(); ls.raycast = () => {}; gridLines.add(ls);
    }
    gridLines.visible = false;
    // dimension strings: overall + grid-to-grid along the front, overall along the side
    const dm = new THREE.LineBasicMaterial({ color: '#cfd6d4', transparent: true, opacity: 0.75 }), dp = [];
    const dimX = (xa, xb, z, big) => { dp.push(new THREE.Vector3(xa, y0, z), new THREE.Vector3(xb, y0, z)); [xa, xb].forEach(x => dp.push(new THREE.Vector3(x, y0, z - 1), new THREE.Vector3(x, y0, z + 1))); addLabel('dims', new THREE.Vector3((xa + xb) / 2, y0, z), esc(ftIn(Math.abs(xb - xa))), 'dim' + (big ? ' big' : '')); };
    const dimZ = (za, zb, x, big) => { dp.push(new THREE.Vector3(x, y0, za), new THREE.Vector3(x, y0, zb)); [za, zb].forEach(z => dp.push(new THREE.Vector3(x - 1, y0, z), new THREE.Vector3(x + 1, y0, z))); addLabel('dims', new THREE.Vector3(x, y0, (za + zb) / 2), esc(ftIn(Math.abs(zb - za))), 'dim' + (big ? ' big' : '')); };
    dimX(box.min.x, box.max.x, box.max.z + 11, true); dimZ(box.min.z, box.max.z, box.max.x + 8, true);
    if (grid && grid.xs && grid.xs.length > 1) { const xs = grid.xs.filter(g => !g.loose).map(g => g.x).sort((a, b) => a - b); for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 2) dimX(xs[i - 1], xs[i], box.max.z + 5, false); }
    const dl = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dp), dm); dl.raycast = () => {}; dimLines.add(dl);
    // level tags (+ the ceiling height most rooms have) and the top of the building
    P.levels.forEach((L, i) => {
      const E = L.elevation || 0; addLabel('levels', new THREE.Vector3(box.max.x + 2, E + 0.2, box.min.z), `${esc(L.name || 'Level ' + (i + 1))} <em>EL ${esc(ftIn(E))}</em>`, 'lvl', { level: i });
      const hs = {}; (L.rooms || []).forEach(r => { if (r.height) hs[r.height] = (hs[r.height] || 0) + 1; }); const top = Object.entries(hs).sort((a, b) => b[1] - a[1])[0];
      if (top && Math.abs(+top[0] - (L.height || 0)) > 0.4) addLabel('levels', new THREE.Vector3(box.max.x + 2, E + +top[0], box.min.z), `Ceiling <em>${esc(ftIn(+top[0]))}</em>`, 'lvl ceil', { level: i });
    });
    addLabel('levels', new THREE.Vector3(box.max.x + 2, box.max.y, box.min.z), `${P.roofs && P.roofs.length ? 'T.O. Roof' : 'T.O. Structure'} <em>EL ${esc(ftIn(box.max.y - ground))}</em>`, 'lvl tor');
    // room names (skip what the reader could not name)
    P.levels.forEach((L, i) => { const E = L.elevation || 0; (L.rooms || []).slice(0, 120).forEach(r => {
      const nm = String(r.name || '').trim(); if (!nm || /^(room|line of|clear|unit|ref\.?|open|n\/a)$/i.test(nm) || !r.points || r.points.length < 3) return;
      let ax = 0, az = 0, A = 0; const p = r.points; for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const c = p[b].x * p[a].y - p[a].x * p[b].y; A += c; ax += (p[b].x + p[a].x) * c; az += (p[b].y + p[a].y) * c; }
      if (Math.abs(A / 2) < 30) return; addLabel('rooms', new THREE.Vector3(ax / (3 * A), E + 0.3, az / (3 * A)), esc(nm), 'room', { level: i, area: Math.abs(A / 2) });
    }); });
  })();
  const vtmp = new THREE.Vector3();
  function placeLabels() {
    const W = el3d.clientWidth, Hh = el3d.clientHeight, cam = v.camera, cutY = cutPlane.constant;
    const lvVis = P.levels.map((L, i) => (L.elevation || 0) < (S.cut >= 100 ? 1e9 : cutY - 0.5)); let topLv = -1; lvVis.forEach((on, i) => { if (on) topLv = i; });
    const roofOn = S.cut >= 100 && ['roofing'].some(l => v.groups[l] && v.groups[l].visible);
    const camP = cam.position, far = new Set(); const byPair = {}; LBL.forEach(L => { if (L.pair) (byPair[L.pair] = byPair[L.pair] || []).push(L); });
    Object.values(byPair).forEach(([a, b]) => { if (a && b) far.add(a.pos.distanceToSquared(camP) > b.pos.distanceToSquared(camP) ? a : b); });
    LBL.forEach(L => {
      let on = S.labels[L.kind] !== false && !far.has(L) && !(S.measure && L.kind === 'rooms');
      if (L.kind === 'rooms') on = on && L.level === topLv && !roofOn && (S.view === 'top' || S.mode === 'blueprint' || S.mode === 'grid' || S.cut < 100 || P.levels.length === 1 && !roofOn);
      if (L.kind === 'levels' && L.level != null) on = on && lvVis[L.level];
      if (L.kind === 'grid') on = on && gridLines.children.length > 0;
      if (L.kind === 'pins') on = S.labels.pins !== false;
      if (on) { vtmp.copy(L.pos); if (S.mode === 'explode' && L.kind === 'rooms') vtmp.y += (v.groups.flooring ? v.groups.flooring.position.y : 0); vtmp.project(cam); on = vtmp.z < 1 && vtmp.x > -1.05 && vtmp.x < 1.05 && vtmp.y > -1.05 && vtmp.y < 1.05; }
      if (!on) { if (!L.el.hidden) L.el.hidden = true; return; }
      L.el.hidden = false; L.el.style.transform = `translate(${((vtmp.x + 1) / 2 * W).toFixed(1)}px,${((1 - vtmp.y) / 2 * Hh).toFixed(1)}px)`;
    });
    dimLines.visible = S.labels.dims;
  }
  v.onFrame = () => { placeLabels(); syncSheet(); };

  // ---------------------------------------------------------------- select a system (list or 3D pick)
  function select(id, pick) {
    S.sel = id || null; if (!pick) S.pick = null;
    paintLeft(); paintRight(); look();
    if (id && S.split) { const r = sysById()[id], ref = r && firstRef((r.items.find(i => i.ref) || r.materials.find(m => m.ref) || {}).ref); if (ref) openSheet(ref, S.pick && S.pick.pt, null, r); }
  }
  const origCard = v.card.bind(v);
  v.card = (info, x, y) => {
    if (S.measure) return;
    origCard(info, x, y);
    if (info) { const sid = systemOfLayer(info.trade); if (sid) { S.pick = info.point ? { sys: sid, pt: { x: info.point.x, y: info.point.z }, levelName: info.level } : null; select(sid, true); } }
  };
  const origPick = v.pick.bind(v);
  v.pick = (x, y) => (S.measure ? measureAt(x, y) : origPick(x, y));

  // ---------------------------------------------------------------- plans beside the model (synced)
  let sheetView = null, pin3d = null;
  function ensureSplit() {
    if (sheetView) return sheetView;
    sheetView = new SheetView(splitEl, { loadPdf: opts.loadPdf, sheets: opts.sheets || [], onClose: () => setSplit(false),
      onPick: (num, pt) => { const m = maps[num]; if (!m) { toast('This sheet is not one of the model’s floor plans — no spot in 3D.'); return; }
        const f = m.toFeet(pt.x, pt.y), L = P.levels[m.level], p = new THREE.Vector3(f.x, (L.elevation || 0) + 0.2, f.y); drop3dPin(p); v.focus(p); } });
    return sheetView;
  }
  function drop3dPin(p) {
    if (!pin3d) { pin3d = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: '#2fbf8a', depthTest: false, transparent: true }); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 16), m); cone.rotation.x = Math.PI; cone.position.y = 1.3; const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.7, 32), m); ring.rotation.x = -Math.PI / 2; pin3d.add(cone, ring); pin3d.renderOrder = 20; pin3d.traverse(o => { o.raycast = () => {}; o.renderOrder = 20; }); v.scene.add(pin3d); }
    pin3d.position.copy(p); pin3d.visible = true; v.render();
  }
  /* + PBSWEEP: 📄 Plans opens on the model's first floor plan (the picker showed G0.0 over an empty pane, and picking G0.0 did nothing) */
  function firstSheet() { const lv = Object.entries(maps).sort((a, b) => a[1].level - b[1].level)[0]; return lv ? lv[0] : ((opts.sheets || [])[0] || {}).i; }
  function setSplit(on) { S.split = !!on; splitEl.hidden = !S.split; root.classList.toggle('pbs-splitting', S.split); const sb = $('[data-tool="split"]'); if (sb) sb.classList.toggle('on', S.split); if (S.split) ensureSplit(); if (!S.split && pin3d) { pin3d.visible = false; } setTimeout(() => v.resize(), 0); }
  function openSheet(ref, ptFeet, trade, row) {
    setSplit(true);
    const m = maps[ref]; let spot = null;
    if (m) {
      let f = ptFeet;
      if (!f && row) {   // the system's geometry on that sheet's level → its middle
        const b = new THREE.Box3(), L = P.levels[m.level], E0 = L.elevation || 0, E1 = E0 + (L.height || 9);
        row.layers.forEach(l => { const g = v.groups[l]; if (!g) return; g.traverse(o => { if ((o.isMesh) && o.geometry) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (bb.max.y > E0 - 1 && bb.min.y < E1 + 1) b.union(bb); } }); });
        if (!b.isEmpty()) { const c = b.getCenter(new THREE.Vector3()); f = { x: c.x, y: c.z }; }
      }
      if (f) spot = m.toSheet(f.x, f.y);
    }
    ensureSplit().show(ref, spot).then(ok => { if (ok === false && !(opts.sheets || []).length) toast('The plan set is not loaded here.'); });
  }
  function syncSheet() {
    if (!S.split || !sheetView || !sheetView.cur) return; const m = maps[sheetView.cur.number]; if (!m) { sheetView.crosshair(null); return; }
    const t = v.controls.target; sheetView.crosshair(m.toSheet(t.x, t.z));
  }

  // ---------------------------------------------------------------- measure
  const meas = { a: null, line: null, lbl: null };
  const ray = new THREE.Raycaster(), gplane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ground);
  function hitPoint(x, y) {
    const h = v._hits(x, y)[0]; if (h) return h.point.clone();
    const r = v.renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    const p = new THREE.Vector3(); return ray.ray.intersectPlane(gplane, p) ? p : null;
  }
  function clearMeasure() { if (meas.line) { v.scene.remove(meas.line); meas.line = null; } if (meas.lbl) { meas.lbl.el.remove(); LBL.splice(LBL.indexOf(meas.lbl), 1); meas.lbl = null; } meas.a = null; v.render(); }
  function measureAt(x, y) {
    const p = hitPoint(x, y); if (!p) return null;
    if (!meas.a || meas.lbl) { clearMeasure(); meas.a = p; meas.line = new THREE.Group(); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false })); dot.position.copy(p); dot.renderOrder = 30; meas.line.add(dot); v.scene.add(meas.line); toast('Tap the second point.'); v.render(); return null; }
    const a = meas.a, d = a.distanceTo(p), dh = Math.hypot(p.x - a.x, p.z - a.z), dv = Math.abs(p.y - a.y);
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, p]), new THREE.LineBasicMaterial({ color: '#ffd23f', depthTest: false })); l.renderOrder = 30; meas.line.add(l);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false })); dot.position.copy(p); dot.renderOrder = 30; meas.line.add(dot);
    meas.lbl = addLabel('measure', a.clone().add(p).multiplyScalar(0.5), `${esc(ftIn(d))}${dv > 0.3 && dh > 0.3 ? `<em>run ${esc(ftIn(dh))} · rise ${esc(ftIn(dv))}</em>` : ''}`, 'meas');
    v.render(); return null;
  }
  function setMeasure(on) { S.measure = !!on; $('[data-tool="measure"]').classList.toggle('on', S.measure); root.classList.toggle('pbs-measuring', S.measure); if (!S.measure) clearMeasure(); else { v.card(null); toast('Measure: tap two points on the model (or the ground).'); } }

  // ---------------------------------------------------------------- build sequence player
  const chips = $('[data-chips]'), scrub = $('[data-scrub]');
  scrub.max = String(phases.length); scrub.value = String(S.step);
  chips.innerHTML = phases.map((p, i) => `<button data-chip="${i + 1}" title="${esc(p.name)}${p.date ? ' · ' + esc(p.date) : ''}${p.done ? ' · done' : ''}">${String(i + 1).padStart(2, '0')} ${esc(p.name)}${p.today ? ' <em>Today</em>' : ''}</button>`).join('');
  function paintPlayer() {
    $('[data-stepn]').textContent = String(S.step); scrub.value = String(S.step); scrub.style.setProperty('--p', (S.step / phases.length * 100) + '%');
    $('[data-phase]').textContent = S.step === 0 ? 'Before work' : phases[S.step - 1].name + (phases[S.step - 1].date ? ' · ' + phases[S.step - 1].date : '');
    $$('[data-chip]').forEach(b => { const n = +b.dataset.chip; b.classList.toggle('on', n === S.step); b.classList.toggle('done', n < S.step); });
    const ip = $('[data-inplace-wrap]'); ip.hidden = !priceOk(); if (priceOk()) { const a = inPlaceAmount(rows, phases, S.step, { prices: true }); $('[data-inplace]').textContent = a == null ? '—' : money(a); }
    $('[data-play]').classList.toggle('on', S.playing); $('[data-play]').setAttribute('aria-label', S.playing ? 'Pause' : 'Play the build sequence');
    const cur = $('[data-chip].on'); if (cur && cur.scrollIntoView && S.playing) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function setStep(n, animate) {
    const prev = inPlace(rows, phases, S.step); S.step = Math.max(0, Math.min(phases.length, n | 0)); const now = inPlace(rows, phases, S.step);
    if (animate) rows.forEach(r => { if (now.has(r.id) && !prev.has(r.id)) r.layers.forEach(l => { const g = v.groups[l]; if (g) { g.userData.dropY = H * 0.6; g.userData.dropT0 = performance.now(); drops.add(g); } }); });
    show(); paintPlayer(); tick();
  }
  const drops = new Set(); let raf = 0, lastT = 0, acc = 0;
  function tick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(t) {
    raf = 0; const dt = lastT ? Math.min(100, t - lastT) : 16; lastT = t;
    drops.forEach(g => { const k = Math.min(1, (t - g.userData.dropT0) / 520), e = 1 - Math.pow(1 - k, 3); g.userData.dropY = H * 0.6 * (1 - e); g.position.y = (g.userData.baseY || 0) + g.userData.dropY; if (k >= 1) { g.userData.dropY = 0; drops.delete(g); } });
    if (drops.size) v.render();
    if (S.playing) { acc += dt * S.speed; if (acc >= 1500) { acc = 0; if (S.step >= phases.length) { S.playing = false; paintPlayer(); } else setStep(S.step + 1, true); } }
    if (S.playing || drops.size) raf = requestAnimationFrame(frame); else lastT = 0;
  }
  function setSpeed(sp) { S.speed = sp; $$('[data-speed]').forEach(x => x.classList.toggle('on', +x.dataset.speed === sp)); const c = $('[data-speedcycle]'); c.textContent = sp + '×'; c.setAttribute('aria-label', 'Speed ' + sp + '× (tap to change)'); }
  function play(on) { S.playing = on == null ? !S.playing : !!on; if (S.playing && S.step >= phases.length) setStep(0); acc = 1500; paintPlayer(); tick(); }
  root.querySelector('.pbs-player').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.play !== undefined) play();
    if (b.dataset.speed) setSpeed(+b.dataset.speed);
    if (b.dataset.speedcycle !== undefined) { const L = [0.5, 1, 2, 4]; setSpeed(L[(L.indexOf(S.speed) + 1) % L.length]); }   /* + PBSWEEP: the phone's one speed button */
    if (b.dataset.chip) { play(false); setStep(+b.dataset.chip, true); }
  });
  scrub.addEventListener('input', () => { play(false); setStep(+scrub.value, false); });

  // ---------------------------------------------------------------- top bar + menus
  const top = $('.pbs-top');
  /* + PBSWEEP: the top bar wraps to two rows on a 1440 laptop — the right panel starts below it, so its ✕ and title are never covered */
  const tbFit = () => root.style.setProperty('--pbs-tb', (top.offsetTop + top.offsetHeight) + 'px');
  new ResizeObserver(tbFit).observe(top); tbFit();
  top.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.view) setView(b.dataset.view);
    if (b.dataset.mode) setMode(b.dataset.mode);
    if (b.dataset.tool === 'measure') setMeasure(!S.measure);
    if (b.dataset.tool === 'split') { setSplit(!S.split); if (S.split && sheetView && !sheetView.cur) sheetView.show(firstSheet()); }
    if (b.dataset.tool === 'meet') setMeet(!S.meet);
    if (b.dataset.tool === 'labels' || b.dataset.tool === 'more') { const m = $(`[data-menu="${b.dataset.tool}"]`); const was = m.hidden; $$('.pbs-menu').forEach(x => { x.hidden = true; }); m.hidden = !was; return; }
    if (b.dataset.act) { $$('.pbs-menu').forEach(x => { x.hidden = true; }); await act(b.dataset.act); }
  });
  top.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.lab) { S.labels[t.dataset.lab] = t.checked; look(); v.render(); }
    if (t.dataset.act === 'glbin' && t.files && t.files[0]) { $$('.pbs-menu').forEach(x => { x.hidden = true; }); await importGlb(t.files[0]); t.value = ''; }
  });
  top.querySelector('[data-cut]').addEventListener('input', e => { setCut(+e.target.value); e.target.style.setProperty('--p', ((+e.target.value - 5) / 95 * 100) + '%'); });
  document.addEventListener('click', e => { if (!e.target.closest('.pbs-mw')) $$('.pbs-menu').forEach(x => { x.hidden = true; }); });
  function setMode(m) { S.mode = m; $$('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m)); setOrtho(m === 'ortho' || (m === 'blueprint' && false)); look(); }
  let layersBox = null;
  async function act(a) {
    if (a === 'layers') { if (!layersBox && opts.layersPanel) { layersBox = opts.layersPanel(v, el3d); layersBox.classList.add('pbs-layers'); } else if (layersBox) layersBox.hidden = !layersBox.hidden; }
    if (a === 'marks') root.classList.toggle('pbs-marks-on');
    if (a === 'theme') { v.setTheme(v.theme === 'dark' ? 'light' : 'dark'); root.classList.toggle('pbs-light', v.theme === 'light'); look(); }
    if (a === 'glb') { try { toast('Making the .glb…'); const blob = await exportCleanGLB(v.root); const u = URL.createObjectURL(blob); const A = Object.assign(document.createElement('a'), { href: u, download: (String(opts.title || P.name || 'model').replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim() || 'model') + '.glb' }); document.body.append(A); A.click(); A.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('3D model saved (.glb) — geometry only, no prices or notes.'); } catch (e) { toast('Could not make the .glb.'); } }
    if (a === 'rough' && opts.onRough) opts.onRough();
  }
  async function importGlb(file) {
    try { toast('Opening ' + file.name + '…'); const g = await importSecondOpinion(file); if (S.second) v.scene.remove(S.second); placeOn(g, box); v.scene.add(g); S.second = g; paintLeft(); v.render(); toast('Second opinion shown in purple — never counted in any quantity.'); }
    catch (e) { toast('Could not read that model (.glb / .gltf).'); }
  }

  // ---------------------------------------------------------------- meeting mode
  const pen = $('.pbs-pen'), pg = pen.getContext('2d'); let drawing = null;
  function setMeet(on) {
    S.meet = !!on; root.classList.toggle('pbs-meet', S.meet); $('.pbs-meetbar').hidden = !S.meet; $('[data-tool="meet"]').classList.toggle('on', S.meet);
    try { if (S.meet && root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {}); if (!S.meet && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
    if (!S.meet) { S.pen = false; pen.hidden = true; S.meetPrices = false; const c = root.querySelector('[data-meet="prices"]'); if (c) c.checked = false; }
    paintLeft(); paintRight(); paintPlayer(); setTimeout(() => v.resize(), 60);
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && S.meet) setMeet(false); });
  const sizePen = () => { const r = el3d.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); pen.width = r.width * d; pen.height = r.height * d; pg.setTransform(d, 0, 0, d, 0, 0); pg.lineCap = pg.lineJoin = 'round'; pg.strokeStyle = '#ffd23f'; pg.lineWidth = 4; };
  $('.pbs-meetbar').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.meet;
    if (k === 'pen') { S.pen = !S.pen; pen.hidden = !S.pen; b.classList.toggle('on', S.pen); if (S.pen) sizePen(); }
    if (k === 'clear') pg.clearRect(0, 0, pen.width, pen.height);
    if (k === 'exit') setMeet(false); });
  $('.pbs-meetbar').addEventListener('change', e => { if (e.target.dataset.meet === 'prices') { S.meetPrices = e.target.checked; paintLeft(); paintRight(); paintPlayer(); } });
  let stroke = [];
  pen.addEventListener('pointerdown', e => { pen.setPointerCapture(e.pointerId); const r = pen.getBoundingClientRect(); drawing = [e.clientX - r.left, e.clientY - r.top]; stroke = [[e.clientX, e.clientY]]; });
  pen.addEventListener('pointermove', e => { if (!drawing) return; const r = pen.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top]; pg.beginPath(); pg.moveTo(drawing[0], drawing[1]); pg.lineTo(p[0], p[1]); pg.stroke(); drawing = p; if (stroke.length < 1500) stroke.push([e.clientX, e.clientY]); });
  pen.addEventListener('pointerup', () => { drawing = null; const st = stroke; stroke = []; saveInk(st); });
  /* + ROUND 5: meeting ink is saved to the job — each stroke is laid onto the model where it was drawn (a 3D drawing markup on the
     Drawings layer, text "Meeting ink <time>", archived never purged, staff who may mark up only); with no markups (sub page, rough model) ink stays on screen */
  function saveInk(st) {
    const M = api.markups; if (!M || !M.canEdit || !M._hit || st.length < 2) return;
    const pts = []; st.forEach(([x, y]) => { const h = M._hit(x, y); if (!h) return; const q = h.p.clone().addScaledVector(h.n, 0.08); if (!pts.length || q.distanceTo(pts[pts.length - 1]) > 0.15) pts.push(q); });
    if (pts.length < 2) return;
    const r3 = x => Math.round(x * 1000) / 1000, when = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const m = M._mk('draw', { pts: pts.map(p => [r3(p.x), r3(p.y), r3(p.z)]) }, { color: '#ffd23f', width: 3, text: 'Meeting ink ' + when });
    M._commit([{ id: m.id, before: null, after: m }], 'Ink saved to the job');
    pg.clearRect(0, 0, pen.width, pen.height);   // the saved stroke is now on the model (it turns with the camera)
  }

  // keyboard: Esc closes / stops, space plays
  root.tabIndex = -1;
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range') return;
    if (e.key === 'Escape') { if (S.measure) setMeasure(false); else if (S.sel) select(null); else if (S.meet) setMeet(false); }
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); play(); }
  });

  // ---------------------------------------------------------------- + PBSWEEP: submittal pins (📑 Submittals in the CRM) in 3D
  const pinGroup = new THREE.Group(); pinGroup.name = 'pbs-subpins'; v.scene.add(pinGroup); let pinList = [];
  function setPins(list, focusId) {
    pinGroup.clear(); for (let i = LBL.length - 1; i >= 0; i--) if (LBL[i].kind === 'pins') { LBL[i].el.remove(); LBL.splice(i, 1); }
    pinList = (list || []).filter(p => p && p.pos && isFinite(p.pos.x) && isFinite(p.pos.z));
    pinList.forEach(p => {
      const pos = new THREE.Vector3(p.pos.x, p.pos.y || 0, p.pos.z), m = mc('pin' + p.color, () => new THREE.MeshBasicMaterial({ color: p.color || '#d9a036', depthTest: false, transparent: true }));
      const g = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 14), m), head = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), m);
      cone.rotation.x = Math.PI; cone.position.y = 1.1; head.position.y = 2.7; g.add(cone, head); g.position.copy(pos); g.traverse(o => { o.renderOrder = 31; o.raycast = () => {}; }); g.userData.pin = p.id; pinGroup.add(g);
      const L = addLabel('pins', pos.clone().add(new THREE.Vector3(0, 4.4, 0)), `📍 ${esc(p.label || 'Submittal')}${p.title ? ` <em>${esc(p.title)}</em>` : ''}`, 'pin' + (p.id === focusId ? ' focus' : ''), { pin: p });
      L.el.style.setProperty('--c', p.color || '#d9a036'); L.el.dataset.pin = p.id; L.el.title = [p.label, p.title, p.status].filter(Boolean).join(' · ');
    });
    const f = focusId && pinList.find(p => p.id === focusId); if (f) v.focus(new THREE.Vector3(f.pos.x, f.pos.y || 0, f.pos.z)); v.render();
    return pinList.length;
  }
  labelsEl.addEventListener('click', e => { const el = e.target.closest('[data-pin]'); if (!el) return; const p = pinList.find(x => x.id === el.dataset.pin); if (!p) return;
    $$('.pbs-lbl.pin').forEach(x => x.classList.toggle('focus', x === el)); v.focus(new THREE.Vector3(p.pos.x, p.pos.y || 0, p.pos.z)); toast('📍 ' + [p.label, p.title, p.status].filter(Boolean).join(' · ')); });

  paintLeft(); paintRight(); show(); paintPlayer(); setCut(100);
  if (el3d.clientWidth < el3d.clientHeight * 1.3) { v.view('iso'); v.renderNow(); }   /* a tall screen: frame the whole building */
  if (!priceOk()) root.classList.add('pbs-noprice');
  const api = { v, state: S, select, setMode, setView, setCut: p => { top.querySelector('[data-cut]').value = String(p); setCut(p); }, setStep, play, setSplit, openSheet, setMeasure, setMeet, rows: () => rows, phases, measureAt, importGlb,
    setPins, pins: () => pinList, toast,
    setMarkups(m) { api.markups = m; }, paint() { paintLeft(); paintRight(); paintPlayer(); } };
  return api;
}

export const PBS_CSS = `
.pbs{--bg:#0a0b0d;--glass:rgba(17,18,21,.86);--line:rgba(255,255,255,.08);--line2:rgba(255,255,255,.14);--tx:#eef0f1;--tx2:#a3a8ae;--tx3:#71767d;--acc:#2fbf8a;--np:#f0a35e;--blank:#ff5fd8;
  overflow:hidden;background:var(--bg);color:var(--tx);font:13px/1.35 Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif}
.pbs *{box-sizing:border-box}.pbs [hidden]{display:none!important}
.pbs-stage{position:absolute;inset:0;display:flex}.pbs-3d{position:relative;flex:1;min-width:0;height:100%}.pbs-split{flex:1;min-width:0;height:100%;border-left:1px solid var(--line2)}
.pbs-3d>.t3d{position:absolute;inset:0}
.pbs.pbs-splitting .pbs-3d{position:absolute;left:0;top:0;bottom:0;right:calc(46% + 12px);flex:none;width:auto}.pbs.pbs-splitting .pbs-split{position:absolute;right:12px;top:70px;bottom:118px;width:46%;border:1px solid var(--line2);border-radius:14px;overflow:hidden;z-index:4;box-shadow:0 16px 44px rgba(0,0,0,.45)}
.pbs.pbs-splitting .pbs-top,.pbs.pbs-splitting.pbs-has-right .pbs-top{right:calc(46% + 24px)}.pbs.pbs-splitting .pbs-right{left:12px;right:auto;top:12px;width:292px;z-index:7}.pbs-split.pbs-sheet{height:auto}.pbs.pbs-splitting .pbs-player{right:calc(46% + 24px)}.pbs.pbs-splitting .pbs-tools span{display:none}.pbs.pbs-splitting .pbs-top .pbs-lab{display:none}.pbs.pbs-splitting .pbs-top .pbs-range{width:80px}
.pbs-glass{background:var(--glass);backdrop-filter:blur(14px) saturate(1.15);-webkit-backdrop-filter:blur(14px) saturate(1.15);border:1px solid var(--line);border-radius:14px;box-shadow:0 16px 44px rgba(0,0,0,.45)}
.pbs button{font:inherit;color:inherit}
.pbs-lab,.pbs small{font-size:10.5px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--tx3)}
.pbs-left{position:absolute;left:12px;top:12px;bottom:118px;width:292px;padding:14px 12px 10px;overflow:auto;scrollbar-width:thin;z-index:5;display:flex;flex-direction:column;gap:12px}
.pbs-handle{display:none}
.pbs-proj{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pbs-pn{font-weight:700;font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 100%}
.pbs-rev{font-size:11px;color:var(--tx2);border:1px solid var(--line2);border-radius:999px;padding:1px 8px}.pbs-rev.so{color:#c88cff;border-color:#c88cff55}.pbs-rev.rough{color:#ffd23f;border-color:#ffd23f55}
.pbs-total small{display:block}.pbs-total b{display:block;font-size:30px;font-weight:700;letter-spacing:-.01em;line-height:1.1;margin-top:2px}.pbs-total b em,.pbs-tile b em,.pbs-li em{font-style:normal;font-size:.55em;color:var(--tx3);font-weight:600}
.pbs-np{display:inline-block;margin-top:4px;font-size:11.5px;font-weight:600;color:var(--np)}.pbs-np.n{color:var(--tx2)}
.pbs-tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px}.pbs-tile{border:1px solid var(--line);border-radius:10px;padding:7px 9px;background:rgba(255,255,255,.02)}
.pbs-tile small{display:block;font-size:9.5px}.pbs-tile b{display:block;font-size:17px;font-weight:700;margin-top:1px}.pbs-tile span{display:block;font-size:10.5px;color:var(--np)}
.pbs-sh{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--tx3);margin-top:2px}.pbs-cnt{color:var(--tx3)}
.pbs-sys{display:grid;gap:1px;margin:-4px -4px 0}
.pbs-row{display:flex;align-items:center;gap:9px;padding:6px 6px;border-radius:9px;cursor:pointer;border:1px solid transparent}.pbs-row:hover{background:rgba(255,255,255,.04)}
.pbs-row.sel{background:rgba(47,191,138,.12);border-color:rgba(47,191,138,.45)}.pbs-row.off .nm,.pbs-row.off .amt{opacity:.4}.pbs-row.nod i{opacity:.5}
.pbs-row i{width:11px;height:11px;border-radius:3px;background:var(--c);flex:none;box-shadow:0 0 8px color-mix(in srgb,var(--c) 55%,transparent)}
.pbs-row .nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pbs-row .nm small{display:block;font-size:9.5px;letter-spacing:.04em;text-transform:none;color:var(--tx3)}
.pbs-row .amt{font-variant-numeric:tabular-nums;font-weight:600;color:var(--tx)}.pbs-row .amt.np{color:var(--tx3)}.pbs-row .amt sup{color:var(--np);font-size:9px}
.pbs-row .eye{border:0;background:none;padding:2px;width:24px;height:24px;cursor:pointer;color:var(--tx2);border-radius:6px;flex:none}.pbs-row .eye:hover{background:rgba(255,255,255,.08)}
.pbs-row .eye svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
.pbs-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--tx3);margin-top:auto;padding-top:6px;border-top:1px solid var(--line)}.pbs-legend .bl{color:var(--blank)}
.pbs-top{position:absolute;left:316px;right:12px;top:12px;display:flex;align-items:center;gap:8px;padding:6px 10px;z-index:6;flex-wrap:wrap;min-height:46px}
.pbs.pbs-has-right .pbs-top{right:12px}
.pbs-div{width:1px;height:20px;background:var(--line2)}
.pbs-seg{display:flex;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:9px;padding:2px;gap:1px}
.pbs-seg button{border:0;background:none;padding:5px 10px;border-radius:7px;cursor:pointer;color:var(--tx2);font-weight:500;white-space:nowrap}.pbs-seg button:hover{color:var(--tx)}
.pbs-seg button.on{background:#f1f2f3;color:#111214;font-weight:600}.pbs-seg.small button{padding:4px 8px;font-size:12px}
.pbs-range{-webkit-appearance:none;appearance:none;width:120px;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--acc) var(--p,100%),rgba(255,255,255,.14) var(--p,100%));outline:none}
.pbs-range::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#fff;border:0;box-shadow:0 0 0 3px rgba(47,191,138,.35)}.pbs-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff;border:0}
.pbs-range.grow{flex:1;width:auto;min-width:80px}
.pbs-tools{display:flex;gap:4px;margin-left:auto;align-items:center}
.pbs-tools>button,.pbs-mw>button{border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:9px;padding:5px 9px;cursor:pointer;white-space:nowrap;color:var(--tx)}
.pbs-tools button.on{background:rgba(47,191,138,.18);border-color:rgba(47,191,138,.6)}
.pbs-mw{position:relative}.pbs-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:260px;background:#15171a;border:1px solid var(--line2);border-radius:12px;padding:6px;display:grid;gap:2px;z-index:20;box-shadow:0 18px 50px rgba(0,0,0,.55)}
.pbs-menu button,.pbs-menu label{display:flex;gap:8px;align-items:center;border:0;background:none;text-align:left;padding:7px 9px;border-radius:8px;cursor:pointer;color:var(--tx);font-size:13px}.pbs-menu button:hover,.pbs-menu label:hover{background:rgba(255,255,255,.06)}
.pbs-menu input[type=checkbox]{accent-color:var(--acc)}
.pbs-right{position:absolute;right:12px;top:72px;bottom:118px;width:352px;padding:14px 14px 12px;overflow:auto;z-index:5;scrollbar-width:thin}
.pbs-right .x{position:absolute;top:8px;right:8px;border:0;background:none;color:var(--tx3);font-size:15px;cursor:pointer;padding:4px 7px;border-radius:7px}.pbs-right .x:hover{background:rgba(255,255,255,.08);color:var(--tx)}
.pbs-rh{display:flex;gap:10px;align-items:center;padding-right:24px}.pbs-rh i{width:14px;height:14px;border-radius:4px;background:var(--c);box-shadow:0 0 12px var(--c);flex:none}.pbs-rh b{display:block;font-size:16px}.pbs-rh small{display:block;margin-top:2px}
.pbs-rtiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0}.pbs-rtiles div{border:1px solid var(--line);border-radius:10px;padding:7px 9px}.pbs-rtiles small{display:block;font-size:9.5px}.pbs-rtiles b{display:block;font-size:16px;margin-top:2px}
.pbs-lines{display:grid;gap:2px;margin:6px -6px 10px}
.pbs-li{min-width:0;overflow:hidden;padding:7px 6px;border-radius:9px;cursor:pointer;border-bottom:1px solid var(--line)}.pbs-li:hover{background:rgba(255,255,255,.04)}
.pbs-li .l1{display:flex;gap:7px;align-items:baseline}.pbs-li .it{flex:1;min-width:0}.pbs-li .q{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}.pbs-li .a{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap;min-width:70px;text-align:right}
.pbs-li .l2{display:flex;gap:8px;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--tx3);margin-top:3px;padding-left:0}.pbs-li .l2>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pbs-li .np{color:var(--np);font-weight:600}.pbs-li.blank .q{color:var(--blank)}
.pbs-li .ref{border:1px solid var(--line2);background:none;color:var(--tx2);border-radius:999px;padding:1px 8px;font-size:11px;cursor:pointer;white-space:nowrap;flex:none}.pbs-li .ref:hover{border-color:var(--acc);color:var(--tx)}.pbs-li .ref.none{border-style:dashed}
.pbs-li .cf{font-size:11px;flex:none}.pbs-li .cf.n{color:var(--blank)}
.pbs-tot{border-top:1px solid var(--line2);padding-top:8px;display:grid;gap:4px}.pbs-tot div{display:flex;justify-content:space-between}.pbs-tot div span{color:var(--tx2)}.pbs-tot .g b{font-size:18px}.pbs-tot .np{color:var(--np);font-size:11.5px}
.pbs-note{color:var(--tx2);font-size:12.5px;margin:10px 0}
.pbs-player{position:absolute;left:12px;right:12px;bottom:12px;padding:9px 12px 8px;z-index:6}
.pbs-prow{display:flex;align-items:center;gap:12px}
.pbs-play{width:38px;height:38px;border-radius:50%;border:0;background:#f1f2f3;cursor:pointer;flex:none;position:relative}
.pbs-play::before{content:'';position:absolute;left:14px;top:11px;border-left:13px solid #111214;border-top:8px solid transparent;border-bottom:8px solid transparent}
.pbs-play.on::before{left:12px;top:12px;width:4px;height:14px;border:0;background:#111214;box-shadow:8px 0 0 #111214}
.pbs-meta{display:flex;flex-direction:column;min-width:44px}.pbs-meta small{font-size:9.5px}.pbs-meta b{font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap}.pbs-meta.wide{min-width:150px;max-width:230px}.pbs-meta.wide b{overflow:hidden;text-overflow:ellipsis}
.pbs-meta.end{text-align:right;min-width:110px}
.pbs-chips{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin-top:7px;padding-bottom:1px}.pbs-chips::-webkit-scrollbar{display:none}
.pbs-chips button{flex:none;border:1px solid var(--line);background:none;border-radius:999px;padding:3px 9px;font-size:11.5px;color:var(--tx3);cursor:pointer;white-space:nowrap}
.pbs-chips button.done{color:var(--tx2);border-color:rgba(47,191,138,.35)}.pbs-chips button.on{background:var(--acc);border-color:var(--acc);color:#07120d;font-weight:600}.pbs-chips button em{font-style:normal;color:#ffd23f;font-weight:700}
.pbs-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.pbs-lbl{position:absolute;left:0;top:0;white-space:nowrap;will-change:transform}
.pbs-lbl.bub{width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:1.5px solid #8fd3c4;color:#dff5ef;background:rgba(10,12,12,.75);font:700 11px/19px Inter,system-ui,sans-serif;text-align:center}
.pbs-lbl.dim{font:600 11px Inter,system-ui,sans-serif;color:#e8ecea;background:rgba(10,11,13,.78);padding:1px 6px;border-radius:5px;margin:-9px 0 0 0;transform-origin:0 0;translate:-50% 0}.pbs-lbl.dim.big{font-size:12px;border:1px solid rgba(255,255,255,.2)}
.pbs-lbl.lvl{font:700 10.5px Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#e9ecef;border-left:2px solid var(--acc);padding:2px 7px;background:rgba(10,11,13,.7);margin-top:-10px}
.pbs-lbl.lvl em{font-style:normal;color:var(--tx2);margin-left:5px}.pbs-lbl.lvl.tor{border-color:#ffd23f}
.pbs-spd1{display:none;flex:none;min-width:44px;min-height:36px;border-radius:10px;border:1px solid var(--line2);background:rgba(255,255,255,.06);font-weight:700!important;cursor:pointer}
@media (max-width:760px){.pbs-spd1{display:inline-block}}
.pbs-lbl.pin{pointer-events:auto;cursor:pointer;font:700 11px Inter,system-ui,sans-serif;color:#16171a;background:var(--c,#d9a036);padding:3px 8px;border-radius:999px;translate:-50% -100%;box-shadow:0 2px 10px rgba(0,0,0,.45);max-width:220px;overflow:hidden;text-overflow:ellipsis}
.pbs-lbl.pin em{font-style:normal;font-weight:600;margin-left:4px;opacity:.8}.pbs-lbl.pin.focus{outline:2px solid #fff;outline-offset:1px;z-index:1}
@media (min-width:761px){.pbs:not(.pbs-splitting) .pbs-right{top:max(72px,calc(var(--pbs-tb,60px) + 10px))}.pbs.pbs-meet:not(.pbs-splitting) .pbs-right{top:max(96px,calc(var(--pbs-tb,60px) + 10px))}}.pbs-lbl.lvl.ceil{border-color:#7fd0f0;opacity:.9}
.pbs-lbl.room{font:600 10.5px Inter,system-ui,sans-serif;color:#f4f5f5;text-shadow:0 1px 3px #000,0 0 8px #000;translate:-50% -50%;text-transform:uppercase;letter-spacing:.04em}
.pbs-lbl.meas{font:700 13px Inter,system-ui,sans-serif;color:#16171a;background:#ffd23f;padding:3px 8px;border-radius:7px;translate:-50% -130%}.pbs-lbl.meas em{display:block;font-style:normal;font-weight:600;font-size:10.5px}
.pbs.pbs-bp .t3d{background:#060708 radial-gradient(90% 80% at 55% 40%,#0d1112 0%,#060708 70%)}
.pbs.pbs-bp .pbs-3d::before{content:'';position:absolute;inset:0;z-index:0;pointer-events:none;background-image:linear-gradient(rgba(143,211,196,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(143,211,196,.05) 1px,transparent 1px);background-size:32px 32px}
.pbs.pbs-bp .pbs-3d>.t3d{z-index:1;background:transparent}.pbs.pbs-bp .pbs-3d{background:#060708}
.pbs.pbs-measuring .t3d-canvas{cursor:crosshair}
.pbs .t3d-panel.pbs-layers{top:72px;left:316px;z-index:7}
.pbs .mk-bar,.pbs .mk-lay,.pbs .mk-ro{display:none}.pbs.pbs-marks-on .mk-bar{display:flex;bottom:124px}.pbs.pbs-marks-on .mk-lay{display:block;top:72px;right:12px}
.pbs .t3d-card{z-index:8}.pbs .t3d-note{display:none}
.pbs-pen{position:absolute;inset:0;width:100%;height:100%;z-index:4;touch-action:none;cursor:crosshair}
.pbs-meetbar{position:absolute;left:50%;transform:translateX(-50%);bottom:170px;z-index:9;display:flex;gap:6px;align-items:center;padding:6px}
.pbs-meetbar button,.pbs-meetbar label{border:1px solid var(--line2);background:rgba(255,255,255,.05);border-radius:10px;padding:10px 16px;cursor:pointer;font-size:15px;display:flex;gap:8px;align-items:center}.pbs-meetbar button.on{background:#ffd23f;color:#16171a}
.pbs.pbs-meet{font-size:16px}.pbs.pbs-meet .pbs-seg button{padding:10px 18px;font-size:16px}.pbs.pbs-meet .pbs-tools>button,.pbs.pbs-meet .pbs-mw>button{padding:10px 14px;font-size:16px}
.pbs.pbs-meet .pbs-play{width:58px;height:58px}.pbs.pbs-meet .pbs-play::before{left:22px;top:17px;border-left-width:19px;border-top-width:12px;border-bottom-width:12px}.pbs.pbs-meet .pbs-play.on::before{left:19px;top:18px;width:6px;height:22px;box-shadow:13px 0 0 #111214}
.pbs.pbs-meet .pbs-chips button{font-size:15px;padding:7px 14px}.pbs.pbs-meet .pbs-meta b{font-size:22px}.pbs.pbs-meet .pbs-range{height:7px}.pbs.pbs-meet .pbs-range::-webkit-slider-thumb{width:24px;height:24px}
.pbs.pbs-meet .pbs-left{width:340px;bottom:150px}.pbs.pbs-meet .pbs-top{left:364px}.pbs.pbs-meet .pbs-row{padding:10px 8px;font-size:15px}.pbs.pbs-meet .pbs-total b{font-size:38px}.pbs.pbs-meet .pbs-right{width:400px;top:96px;bottom:150px}
.pbs.pbs-meet .pbs-lbl.room{font-size:13px}.pbs.pbs-meet .pbs-lbl.bub{width:28px;height:28px;margin:-14px 0 0 -14px;line-height:25px;font-size:13px}
.pbs-toast{position:absolute;left:50%;top:70px;transform:translateX(-50%);z-index:30;background:#f1f2f3;color:#111214;font-weight:600;padding:8px 14px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:calc(100% - 32px)}
.pbs-sheet{position:relative;height:100%;display:flex;flex-direction:column;background:#141518}
.pbs-sh-top{display:flex;gap:6px;align-items:center;padding:8px 10px 8px 10px;border-bottom:1px solid var(--line);position:relative;z-index:3;background:#141518}
.pbs-sh-top select{background:#1d1f23;color:var(--tx);border:1px solid var(--line2);border-radius:8px;padding:5px 8px;font:inherit;max-width:60%}
.pbs-sh-top button{border:1px solid var(--line2);background:#1d1f23;border-radius:8px;padding:4px 10px;cursor:pointer}.pbs-sh-top .sp{flex:1}.pbs-sh-st{color:var(--tx3);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pbs-sh-view{position:relative;flex:1;overflow:hidden;touch-action:none;cursor:grab;background:#2a2c30}
.pbs-sh-pan{position:absolute;left:0;top:0;transform-origin:0 0}.pbs-sh-pan canvas{display:block;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.pbs-sh-pin{position:absolute;width:30px;height:40px;transform-origin:50% 100%;pointer-events:none;background:no-repeat center/contain url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 40'%3E%3Cpath d='M15 39C15 39 2 23 2 14a13 13 0 0126 0c0 9-13 25-13 25z' fill='%232fbf8a' stroke='%23062' stroke-width='2'/%3E%3Ccircle cx='15' cy='14' r='5' fill='%23fff'/%3E%3C/svg%3E")}
.pbs-sh-cross{position:absolute;width:44px;height:44px;pointer-events:none;border:2px solid #ffd23f;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.35)}
.pbs-sh-cross::before,.pbs-sh-cross::after{content:'';position:absolute;background:#ffd23f}.pbs-sh-cross::before{left:50%;top:-10px;bottom:-10px;width:2px;margin-left:-1px}.pbs-sh-cross::after{top:50%;left:-10px;right:-10px;height:2px;margin-top:-1px}
.pbs-sh-msg{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);color:#c8c9cc;max-width:80%;text-align:center}
.pbs.pbs-light{--bg:#e9ebed;--glass:rgba(255,255,255,.88);--line:rgba(0,0,0,.08);--line2:rgba(0,0,0,.14);--tx:#1d2125;--tx2:#4b535c;--tx3:#6b7280}
.pbs.pbs-light .pbs-seg button.on{background:#1d2125;color:#fff}.pbs.pbs-light .pbs-play{background:#1d2125}.pbs.pbs-light .pbs-play::before{border-left-color:#fff}.pbs.pbs-light .pbs-menu{background:#fff}
@media (max-width:760px){
  .pbs-top{left:8px;right:8px;top:8px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:5px 8px;gap:6px}.pbs-top::-webkit-scrollbar{display:none}.pbs-top .pbs-tools span{display:none}.pbs-menu{position:fixed;right:8px;top:62px;left:8px;min-width:0}
  .pbs-left{left:0;right:0;width:auto;top:auto;bottom:86px;max-height:min(62vh,560px);border-radius:16px 16px 0 0;padding:6px 14px 10px;transform:translateY(calc(100% - 92px));transition:transform .25s ease;gap:10px}
  .pbs-left.open{transform:none}.pbs-handle{display:block;width:44px;height:5px;border-radius:3px;background:rgba(255,255,255,.3);margin:2px auto 2px;flex:none;cursor:pointer;position:relative}.pbs-handle::after{content:'';position:absolute;inset:-12px -60px}
  .pbs-total b{font-size:24px}.pbs-proj{display:none}.pbs-left.open .pbs-proj{display:flex}
  .pbs-right{left:0;right:0;width:auto;top:auto;bottom:0;max-height:72vh;border-radius:16px 16px 0 0;z-index:12}
  .pbs-player{left:0;right:0;bottom:0;border-radius:0;padding:7px 10px}.pbs-prow{gap:8px}.pbs-player .pbs-lab,.pbs-player [data-g=speed],.pbs-meta.wide small{display:none}.pbs-meta.wide{min-width:0;flex:1}.pbs-range.grow{display:none}.pbs-chips{margin-top:5px}
  .pbs-meta.end{min-width:0}.pbs .t3d-panel.pbs-layers{left:8px;right:8px;top:62px}.pbs-meetbar{bottom:180px;flex-wrap:wrap;justify-content:center;width:calc(100% - 16px)}
  .pbs-lbl.dim:not(.big){display:none}.pbs-lbl.lvl{font-size:9px;padding:1px 5px}
  .pbs.pbs-splitting .pbs-3d{right:0;bottom:50%}.pbs.pbs-splitting .pbs-split{left:0;right:0;width:auto;top:50%;bottom:86px;border-radius:0}.pbs.pbs-splitting .pbs-top,.pbs.pbs-splitting .pbs-player{right:0}.pbs.pbs-splitting .pbs-top{right:8px}.pbs.pbs-splitting .pbs-right{right:0;width:auto}
}`;
