// patch PBMANUAL (owner 12/2): "the manual estimate builder we been using should be a button on here … use those
// calculators in this plan builder too but i want both ways to make estimates but sharing data pricing etc"
//
//   • 📋 Estimate Builder (top bar): opens the CRM's own Estimate Builder — the same component and saved estimates.
//     In the CRM (PlanBuilder in its 📐 tab) it opens over this panel ("📐 Back to PlanBuilder" closes it); in a window
//     of its own it opens the CRM's estimates in a new tab with the same sign-in (/?pbmanual=<job>&plan=<plan>).
//     The plan's estimate opens when it has one; otherwise the job's estimates, with 🔗 Link to this plan and + New.
//   • 🧮 Calculators (the Estimate screen, and a selected room, wall or roof): the Estimate Builder's calculators, run BY
//     the Estimate Builder (window._gcPBMANUAL.run on the CRM page) — no calculator math lives here. The fields are
//     filled from the drawing (room SF, perimeter, wall height and LF, openings, ceiling, roof squares / eaves); labor
//     only from the owner's Rate Book labor line (blank → "labor rate needed", $0). "➕ Add to the estimate" puts the
//     lines into the same Estimate Builder estimate (tagged as calculator lines: the plan never changes them).
//   • Prices: the calculators price from the Estimate Builder Rate Book (one price book). A price typed here is for that
//     line only; "💲 Propose" sends it to the CRM's 💲 Price changes for approval.
// Nothing here runs on a timer; no blocking popups (the calculators are a side panel, the drawing stays usable).

import { roomStats, wallFaceArea } from './takeoff.js';
import { wallLength, wallHeight, roofMeasure } from './geom.js';

const W = window;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r1 = v => Math.round((+v || 0) * 10) / 10;
const $ = s => document.querySelector(s);

// the CRM page: around this frame, or the window that opened this one
export function crmM() {
  const look = w => { try { return w && w !== window && w._gcPBMANUAL && typeof w._gcPBMANUAL.run === 'function' ? w._gcPBMANUAL : null; } catch (e) { return null; } };
  return look(window.parent) || look(window.opener) || null;
}
const embedded = () => { try { return window.parent !== window && !!(window.parent._gcPBMANUAL); } catch (e) { return false; } };

// ---------- what the drawing says ----------
const isDoor = o => o && o.type !== 'window';
function onRoom(room, level) {
  // the openings whose middle sits on one of the room's edges (the same test the takeoff uses for a room's walls)
  const out = [];
  (level.openings || []).forEach(o => {
    const w = (level.walls || []).find(x => x.id === o.wallId); if (!w) return;
    const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }, reach = (w.thickness || 0.5) / 2 + 0.3;
    for (let i = 0; i < room.points.length; i++) {
      const a = room.points[i], b = room.points[(i + 1) % room.points.length], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / L2)), px = a.x + dx * t, py = a.y + dy * t;
      if (Math.hypot(c.x - px, c.y - py) < reach) { out.push(o); break; }
    }
  });
  return out;
}
export function measures(A, sel) {
  const P = A.project, L = A.level, m = { scope: 'plan', name: P.name || 'Plan' };
  const obj = sel && A.findSel ? A.findSel(sel) : null;
  if (obj && sel.kind === 'room' && !obj.outdoor) {
    const st = roomStats(obj, L), ops = onRoom(obj, L);
    return { scope: 'room', name: obj.name || 'Room', floorSF: r1(st.area), ceilingSF: r1(st.area), perimeter: r1(st.perim), wallLF: r1(st.perim), height: r1(st.height), wallArea: r1(st.wallArea), baseLF: r1(st.baseLF),
      openings: st.openings, doors: ops.filter(isDoor).length, windows: ops.filter(o => !isDoor(o)).length };
  }
  if (obj && sel.kind === 'wall') {
    const ops = (L.openings || []).filter(o => o.wallId === obj.id);
    return { scope: 'wall', name: (obj.exterior ? 'Outside wall' : 'Inside wall') + ' ' + r1(wallLength(obj)) + ' ft', wallLF: r1(wallLength(obj)), height: r1(wallHeight(obj, L)), wallArea: r1(wallFaceArea(obj, L)),
      openings: ops.length, doors: ops.filter(isDoor).length, windows: ops.filter(o => !isDoor(o)).length, floorSF: 0, ceilingSF: 0, perimeter: r1(wallLength(obj)), baseLF: r1(wallLength(obj)) };
  }
  if (obj && sel.kind === 'roof') {
    const r = roofMeasure(obj);
    return { scope: 'roof', name: 'Roof', roofSF: r1(r.area), roofSQ: Math.round(r.squares * 100) / 100, pitch: r.pitch, eavesLF: r1(r.eaves), perimeter: r1(r.eaves + r.rakes) };
  }
  // the whole plan: every inside room and wall on every level, every roof
  let floorSF = 0, perim = 0, wallArea = 0, baseLF = 0, wallLF = 0, ops = [], hs = [];
  P.levels.forEach(lv => {
    (lv.rooms || []).filter(r => !r.outdoor).forEach(r => { const st = roomStats(r, lv); floorSF += st.area; perim += st.perim; wallArea += st.wallArea; baseLF += st.baseLF; hs.push(st.height); });
    (lv.walls || []).forEach(w => { wallLF += wallLength(w); });
    ops = ops.concat(lv.openings || []);
  });
  let roofSF = 0, roofSQ = 0, eaves = 0, pitch = 0;
  (P.roofs || []).forEach(r => { const x = roofMeasure(r); roofSF += x.area; roofSQ += x.squares; eaves += x.eaves; pitch = Math.max(pitch, x.pitch); });
  return Object.assign(m, { floorSF: r1(floorSF), ceilingSF: r1(floorSF), perimeter: r1(perim), wallLF: r1(wallLF), height: r1(hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : (L.height || 9)),
    wallArea: r1(wallArea), baseLF: r1(baseLF), openings: ops.length, doors: ops.filter(isDoor).length, windows: ops.filter(o => !isDoor(o)).length, roofSF: r1(roofSF), roofSQ: Math.round(roofSQ * 100) / 100, eavesLF: r1(eaves), pitch });
}
const SUGGEST = { room: ['dw', 'pt', 'flr', 'act', 'trim', 'ins', 'door', 'win'], wall: ['fr', 'dw', 'pt', 'ins', 'frp', 'stu', 'mas'], roof: ['tpo', 'gutter'], plan: ['dw', 'pt', 'flr', 'fr', 'tpo', 'gutter'] };
const MEAS = { floorSF: 'floor SF', ceilingSF: 'ceiling SF', wallArea: 'wall SF (less openings)', perimeter: 'around', wallLF: 'wall LF', height: 'high', baseLF: 'base LF', doors: 'doors', windows: 'windows', roofSQ: 'squares', eavesLF: 'eaves LF', pitch: '/12 pitch' };

// ---------- the side panel ----------
function css() {
  if (document.getElementById('pbm-css')) return;
  const st = document.createElement('style'); st.id = 'pbm-css';
  st.textContent = `
.pbm-drawer{position:fixed;top:64px;right:12px;bottom:12px;width:min(440px,calc(100vw - 24px));z-index:60;background:var(--panel-solid,#111a2e);color:var(--text);border:1px solid var(--line2);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden}
.pbm-drawer .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}.pbm-drawer .hd b{flex:1;font-size:15px}
.pbm-drawer .bd{flex:1;overflow:auto;padding:10px 12px}.pbm-drawer .ft{border-top:1px solid var(--line);padding:10px 12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.pbm-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}.pbm-chips button{border:1px solid var(--line2);background:var(--panel2);border-radius:999px;padding:4px 10px;font-size:12.5px}.pbm-chips button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.pbm-ctx{font-size:12px;color:var(--muted);margin:0 0 8px}.pbm-f{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.pbm-f label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}.pbm-f label.full{grid-column:1/-1}
.pbm-f input,.pbm-f select{width:100%;min-width:0;box-sizing:border-box;background:var(--panel2);border:1px solid var(--line2);border-radius:8px;padding:6px 8px;color:var(--text);min-height:34px}.pbm-f .lab input{border-color:var(--gold)}.pbm-f small{font-size:11px;color:var(--muted)}.pbm-f small.need{color:var(--danger)}
.pbm-f .fromd{color:var(--accent);font-size:10.5px}.pbm-res table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}.pbm-res td,.pbm-res th{padding:4px 5px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.pbm-res td.n{text-align:right;white-space:nowrap}
.pbm-res .need{color:var(--danger);font-weight:700}.pbm-tot{display:flex;gap:14px;margin-top:8px;font-size:13px}.pbm-note{font-size:12px;color:var(--muted);margin:8px 0 0}.pbm-msg{font-size:12px}.pbm-msg.bad{color:var(--danger)}.pbm-msg.ok{color:var(--ok)}
.pbm-prop{align-self:flex-start;font-size:11px;border:1px solid var(--line2);background:none;border-radius:6px;padding:1px 6px}
#btn-pbm-eb.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
#btn-pbm-eb{white-space:nowrap}
@media (max-width:700px){.pbm-drawer{top:auto;height:70vh}.pbm-f{grid-template-columns:1fr}}`;
  document.head.append(st);
}

export function installCalcBridge(A) {
  if (!A || A.__pbm) return; A.__pbm = true;
  css();
  const state = { key: '', sel: null, schema: null, values: {}, result: null, tmr: null, seq: 0, msg: '', proposed: {} };
  A.pbm = state;

  // ---- 📋 Estimate Builder ----
  A.openEstimateBuilder = async () => {
    const P = A.project, job = P.crmJob || null, M = crmM();
    const o = { planId: P.id, planName: P.name || '', pid: (job && job.pid) || '', kind: (job && job.kind) || '', jobName: (job && job.name) || '', client: P.client || '', estId: P.ebEstId || '', embedded: embedded() };
    if (M) {
      if (M.canEstimate && !M.canEstimate()) { A.toast('Estimates are for admins, the office, estimators and project managers.', 5000); return { ok: false }; }
      if (embedded() && M.isOpen && M.isOpen()) { M.closeBuilder(); onState(); return { ok: true, closed: true }; }
      const r = M.openBuilder(o); onState();
      if (!embedded()) { try { window.opener.focus(); } catch (e) { /* ignore */ } }
      return r;
    }
    const q = new URLSearchParams({ pbmanual: o.pid || 'all', plan: o.planId, planName: o.planName, name: o.jobName, client: o.client, kind: o.kind });
    if (o.estId) q.set('pbest', o.estId);
    window.open('/?' + q.toString() + '#estimates', '_blank');
    return { ok: true, url: '/?' + q.toString() };
  };
  const onState = () => { const b = document.getElementById('btn-pbm-eb'), M = crmM(); if (b) b.classList.toggle('on', !!(embedded() && M && M.isOpen && M.isOpen())); };
  const top = () => {
    if (document.getElementById('btn-pbm-eb')) return;
    const b = document.createElement('button');
    b.id = 'btn-pbm-eb'; b.className = 'btn price-only'; b.type = 'button';
    b.title = 'The Estimate Builder: every saved estimate, the same calculators and price book (opens the plan\'s estimate when it has one)';
    b.textContent = '📋 Estimate Builder';
    b.onclick = () => A.openEstimateBuilder();
    const after = document.getElementById('btn-customer');
    if (after && after.parentNode) after.parentNode.insertBefore(b, after.nextSibling); else { const tb = document.querySelector('.topbar'); if (tb) tb.append(b); }
  };
  top();

  // the Estimate screen's "Open in Estimate Builder" opens it the same way (over this panel in the CRM's 📐 tab)
  const openInEB0 = A.openInEB;
  A.openInEB = () => { if (crmM() && A.project.ebEstId) { A.openEstimateBuilder(); return true; } return openInEB0 ? openInEB0() : false; };

  // ---- 🧮 Calculators: a side panel ----
  A.openCalculators = async (key, sel) => {
    const M = crmM();
    state.sel = sel === undefined ? A.selection : sel;
    let d = document.getElementById('pbm-drawer');
    if (!d) {
      d = document.createElement('aside'); d.id = 'pbm-drawer'; d.className = 'pbm-drawer price-only'; d.setAttribute('aria-label', 'Calculators');
      d.innerHTML = '<div class="hd"><b>🧮 Calculators <small style="font-weight:400;color:var(--muted)">— the Estimate Builder\'s</small></b><button class="btn small" id="pbm-x" aria-label="Close">✕</button></div><div class="bd" id="pbm-bd"></div><div class="ft" id="pbm-ft"></div>';
      document.body.append(d);
      d.querySelector('#pbm-x').onclick = () => d.remove();
    }
    const bd = d.querySelector('#pbm-bd'), ft = d.querySelector('#pbm-ft');
    if (!M) {
      bd.innerHTML = '<p>The calculators are the Estimate Builder\'s own: they run in the CRM. Open PlanBuilder from the CRM (its 📐 PlanBuilder tab), or open the CRM in this browser, then come back here.</p>';
      ft.innerHTML = '<button class="btn primary" id="pbm-crm">📋 Open the Estimate Builder</button>';
      ft.querySelector('#pbm-crm').onclick = () => A.openEstimateBuilder();
      return null;
    }
    const meas = measures(A, state.sel), list = M.list();
    const sug = (SUGGEST[meas.scope] || SUGGEST.plan).filter(k => list.some(c => c.key === k));
    key = key || (state.key && sug.includes(state.key) ? state.key : sug[0]) || 'dw';
    state.key = key; state.meas = meas; state.result = null; state.msg = '';
    const ctxBits = Object.keys(MEAS).filter(k => meas[k] > 0).map(k => (k === 'height' ? meas[k] + ' ft ' : k === 'pitch' ? meas[k] : (+meas[k]).toLocaleString('en-US') + ' ') + MEAS[k]);
    bd.innerHTML = `<div class="pbm-ctx"><b>${esc(meas.name)}</b> · ${ctxBits.map(esc).join(' · ') || 'nothing drawn yet'}</div>
      <div class="pbm-chips" id="pbm-chips">${sug.map(k => { const c = list.find(x => x.key === k); return `<button data-k="${k}" class="${k === key ? 'on' : ''}">${esc(c.icon || '')} ${esc(c.label)}</button>`; }).join('')}
      <select id="pbm-all" aria-label="Every calculator"><option value="">All calculators…</option>${list.map(c => `<option value="${c.key}"${c.key === key && !sug.includes(key) ? ' selected' : ''}>${esc(c.icon || '')} ${esc(c.label)}</option>`).join('')}</select></div>
      <div id="pbm-form" class="pbm-f"><small>Reading the calculator…</small></div><div id="pbm-res" class="pbm-res"></div>
      <p class="pbm-note">The Estimate Builder runs this calculator (the same one as in the CRM) with its Rate Book prices. Labor comes only from your Rate Book labor rates; blank = "labor rate needed".</p>`;
    bd.querySelectorAll('#pbm-chips [data-k]').forEach(b => { b.onclick = () => A.openCalculators(b.dataset.k, state.sel); });
    bd.querySelector('#pbm-all').onchange = e => { if (e.target.value) A.openCalculators(e.target.value, state.sel); };
    paintFoot();
    const sc = await M.schema(key, {});
    if (!sc || !sc.ok) { bd.querySelector('#pbm-form').innerHTML = `<small class="need">${esc((sc && sc.why) || 'The calculator is not available.')}</small>`; return null; }
    state.schema = sc; state.values = {}; state.proposed = {};
    sc.fields.forEach(f => {
      let v = f.value;
      if (f.from && meas[f.from] != null) v = f.from === 'name' ? meas.name : meas[f.from];
      if (f.from === 'name') v = meas.name;
      state.values[f.id] = v == null ? '' : v;
    });
    paintForm();
    return run();
  };
  function paintForm() {
    const box = document.getElementById('pbm-form'); if (!box || !state.schema) return;
    box.innerHTML = state.schema.fields.map(f => {
      const v = state.values[f.id], id = 'pbm-' + f.id.replace(/[^a-z0-9]+/gi, '-');
      let inp;
      if (f.type === 'select') inp = `<select id="${id}" data-f="${esc(f.id)}">${(f.options || []).map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      else if (f.type === 'check') inp = `<input id="${id}" type="checkbox" data-f="${esc(f.id)}"${v === true || v === 'true' ? ' checked' : ''}>`;
      else inp = `<input id="${id}" data-f="${esc(f.id)}" type="${f.type === 'number' ? 'number' : 'text'}" step="any" value="${esc(v)}"${f.labor ? ' placeholder="labor rate needed"' : ''}>`;
      const from = f.from && f.from !== 'name' ? `<span class="fromd">from the drawing</span>` : '';
      const hint = f.labor ? `<small class="${state.values[f.id] === '' ? 'need' : ''}">${esc(f.hint || '')}</small>` : (f.price && state.proposed[f.id] !== undefined ? '' : '');
      const prop = f.price ? `<button type="button" class="pbm-prop" data-prop="${esc(f.id)}" title="Ask to make this the Rate Book price (💲 Price changes, approval)">💲 Propose</button>` : '';
      return `<label class="${f.type === 'text' && /name|area|desc|tile/i.test(f.label) ? 'full' : ''}${f.labor ? ' lab' : ''}">${esc(f.label)} ${from}${prop}${inp}${hint}</label>`;
    }).join('') || '<small>This calculator has no inputs to fill from the drawing: open it in the Estimate Builder.</small>';
    box.querySelectorAll('[data-f]').forEach(el => {
      const set = () => { state.values[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; clearTimeout(state.tmr); state.tmr = setTimeout(run, 250); };
      el.addEventListener('input', set); el.addEventListener('change', set);
    });
    box.querySelectorAll('[data-prop]').forEach(b => { b.onclick = () => propose(b.dataset.prop); });
  }
  async function propose(fid) {
    const M = crmM(), f = state.schema && state.schema.fields.find(x => x.id === fid); if (!M || !f) return;
    const v = +state.values[fid];
    if (!(v > 0)) { state.msg = 'Type the price first.'; return paintFoot(true); }
    const name = (state.schema.label + ' ' + f.label.replace(/\s*\(.*\)$/, '').replace(/\$\/\w+/, '')).trim();
    const r = await M.propose({ name, unit: f.unit || 'EA', newCost: v, cat: state.schema.label, calc: state.key });
    state.msg = r && r.ok ? (r.n ? 'Sent to 💲 Price changes for approval. Nothing changes before someone approves it.' : 'No change: the Rate Book already has that price.') : 'Not sent: ' + ((r && r.why) || '');
    paintFoot(!(r && r.ok));
  }
  async function run() {
    const M = crmM(); if (!M || !state.schema) return null;
    const my = ++state.seq;
    const r = await M.run(state.key, { values: Object.assign({}, state.values), from: 'planbuilder' });
    if (my !== state.seq) return state.result;
    state.result = r;
    const box = document.getElementById('pbm-res'); if (!box) return r;
    if (!r || !r.ok) { box.innerHTML = `<small class="need">${esc((r && r.why) || 'Not calculated.')}</small>`; paintFoot(); return r; }
    box.innerHTML = r.lines.length ? `<table><thead><tr><th>Line</th><th>Qty</th><th>Our cost</th></tr></thead><tbody>${r.lines.map(l => `<tr><td>${esc(l.desc)}${l.laborNeeded ? ' <span class="need">labor rate needed</span>' : ''}<div style="color:var(--muted);font-size:11px">${esc(l.type)}${l.calcNote ? ' · ' + esc(l.calcNote) : ''}</div></td><td class="n">${(+l.qty).toLocaleString('en-US')} ${esc(l.unit || '')}</td><td class="n">${money(l.cost * l.qty)}</td></tr>`).join('')}</tbody></table>
      <div class="pbm-tot"><span>Our cost <b>${money(r.totals.cost)}</b></span><span>Charge <b>${money(r.totals.charge)}</b></span></div>` : `<small>${esc(r.text || 'Enter the quantities.')}</small>`;
    paintFoot();
    return r;
  }
  function paintFoot(bad) {
    const ft = document.getElementById('pbm-ft'); if (!ft) return;
    const P = A.project, tied = !!(P.crmJob && P.crmJob.pid);
    const can = state.result && state.result.ok && state.result.lines.length;
    ft.innerHTML = `<button class="btn primary" id="pbm-add"${can ? '' : ' disabled'}>➕ Add to the estimate</button><button class="btn" id="pbm-eb">📋 Estimate Builder</button>
      <span class="pbm-msg ${bad ? 'bad' : (state.msg ? 'ok' : '')}" id="pbm-msg">${esc(state.msg || (tied ? (P.ebEstId ? 'Adds to the estimate on ' + (P.crmJob.name || P.crmJob.pid) + '.' : 'The plan\'s estimate is made on ' + (P.crmJob.name || P.crmJob.pid) + ' when you add.') : 'Pick the CRM job on the Estimate screen first (or link an estimate in the Estimate Builder).'))}</span>`;
    ft.querySelector('#pbm-add').onclick = () => A.addCalcLines();
    ft.querySelector('#pbm-eb').onclick = () => A.openEstimateBuilder();
  }
  A.addCalcLines = async () => {
    const M = crmM(), r = state.result, P = A.project;
    if (!M || !r || !r.ok || !r.lines.length) return { ok: false };
    if (!P.ebEstId && P.crmJob && P.crmJob.pid && A.ebSend) { try { await A.ebSend(true); } catch (e) { /* ignore */ } }
    if (!P.ebEstId) { state.msg = 'Pick the CRM job on the Estimate screen first (or link an estimate in the Estimate Builder).'; paintFoot(true); return { ok: false, why: 'no estimate' }; }
    const out = await M.addLines(P.ebEstId, r.lines, { key: r.key, label: r.label, planId: P.id, room: state.meas && state.meas.name });
    state.msg = out && out.ok ? `${out.added} line${out.added > 1 ? 's' : ''} added to "${out.name}" (${money(out.total)}). The plan never changes them.` : 'Not added: ' + ((out && out.why) || '');
    paintFoot(!(out && out.ok));
    return out;
  };

  // ---- the doors to the calculators: a selected room / wall / roof, and the Estimate screen ----
  const props = document.getElementById('props');
  if (props) new MutationObserver(() => {
    const sel = A.selection;
    if (!sel || !['room', 'wall', 'roof'].includes(sel.kind) || document.getElementById('pbm-props-btn')) return;
    const obj = A.findSel(sel); if (!obj || (sel.kind === 'room' && obj.outdoor)) return;
    const row = document.createElement('div'); row.className = 'row price-only'; row.id = 'pbm-props-btn';
    const b = document.createElement('button'); b.className = 'btn small'; b.type = 'button'; b.textContent = '🧮 Calculators';
    b.title = 'The Estimate Builder\'s calculators, filled from this ' + sel.kind;
    b.onclick = () => A.openCalculators('', sel);
    row.append(b); props.append(row);
  }).observe(props, { childList: true });
  const est = document.getElementById('est-pane');
  if (est) new MutationObserver(() => {
    const row = document.querySelector('#eb-panel .eb-row');
    if (!row || row.querySelector('#pbm-eb-calc')) return;
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'pbm-eb-calc'; b.type = 'button'; b.textContent = '🧮 Calculators';
    b.title = 'The Estimate Builder\'s calculators, filled from the whole plan (select a room or wall for just that one)';
    b.onclick = () => A.openCalculators('', null);
    const b2 = document.createElement('button'); b2.className = 'btn'; b2.id = 'pbm-eb-open'; b2.type = 'button'; b2.textContent = '📋 Estimate Builder';
    b2.onclick = () => A.openEstimateBuilder();
    row.append(' ', b, ' ', b2);
  }).observe(est, { childList: true, subtree: true });

  // the CRM says an estimate was linked to this plan: the plan's lines go into it now
  try { const M = crmM(); if (M && M.on) M.on(d => { if (d && d.linked && d.planId === A.project.id) { A.project.ebEstId = d.linked; if (A.ebSend) A.ebSend(true); } onState(); }); } catch (e) { /* ignore */ }
}

// PlanBuilder starts first (app.js); this attaches to it
(function wait(n) {
  if (W.PlanBuilder && W.PlanBuilder.project && document.getElementById('props')) return installCalcBridge(W.PlanBuilder);
  if (n < 600) setTimeout(() => wait(n + 1), 100);
})(0);
