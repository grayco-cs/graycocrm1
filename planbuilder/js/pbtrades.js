// PBTRADES (owner 12/15): "In estimate builder make sure we can draft every single trade from a simple plan set floor plan
// drawing with even pencil" · "draw all trades in the 3D model and have custom items inside the 3D model for choices" · "be able
// to edit and draw up new plans".
//   1. 📤 SEND TO ESTIMATE BUILDER — ALL TRADES (top bar, the start page's More tools, the photo / pencil trace, the remodel list
//      of changes): ONE draft estimate with a section per trade (owner 12/15; framing, drywall, paint, flooring, tile, roofing, siding, insulation,
//      electrical through the Estimate Builder's ⚡ electrical calculator GElecCalc with the devices counted on the plan,
//      plumbing, HVAC, doors / windows / trim, concrete, demolition for a remodel). Quantities only from the drawing and the
//      setup answers (pbtrades-core.js); anything unknown is a "Needs info" line; labor is "Sub needed"; a price only from the
//      CRM's Rate Book / Products (a linked product, or the same unit and every word), else "price needed". It goes in through
//      the CRM's own estimate records (index.html patch PBTRADES: _gcPBMANUAL.draftAll). A section is the Estimate Builder's
//      own grouping, the line category (= the trade), in the 14 trades' order; empty trades are skipped; each trade's Needs info
//      and "Sub needed" lines stay in its section. Sending again updates the same draft (earlier lines archived, never deleted);
//      a submitted / sent / won estimate is never changed. Staff only (roles), a person's tap.
//   2. 🧱 TRADES in the 3D view: structure, electrical, plumbing, HVAC, finishes on / off; a trade with nothing drawn says so.
//   3. 🎨 CHOICES in the 3D view: vanity, toilet, shower, cabinets, lights, paint color — placed in a room (window.GCChoices when
//      the CRM has one, else plain generic pieces from the catalog). A price only from the Rate Book / Products, else "price
//      needed"; customers never see a price.
// No alert / confirm / prompt; no timers; nothing runs by itself.

import { findProduct } from './catalog.js';
import { centroid, polyArea } from './geom.js';
import { addItem } from './model.js';
import { resolveLink } from './crm.js';
import { crmM } from './calcbridge.js';
import * as SU from './pbsetup.js';
import { OUT_TRADES } from './outdoor-core.js';   // patch OUTDOOR2
import { installBudget } from './designbudget.js';   // patch DESIGNPRICE
import { tradeTakeoff, ebTradeLines, priceLine, nameMatch, TRADE_LIST } from './pbtrades-core.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => (+v || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

export const TRADES3D = [['structure', 'Structure', 'Walls, doors & windows, roof, framing, foundation'], ['electrical', 'Electrical', 'Receptacles, switches, lights, panel, wiring'], ['plumbing', 'Plumbing', 'Fixtures, water heater, pipes'], ['hvac', 'HVAC', 'Equipment, registers, ducts'], ['finishes', 'Finishes', 'Floors, cabinets, counters, appliances, choices']];
// generic choices (no CRM choices list): catalog products, so they look and count like anything placed
export const GENERIC_CHOICES = [
  ['vanity', 'Vanity', ['cab-vanity']], ['toilet', 'Toilet', ['pl-toilet', 'cm-ada-wc']], ['shower', 'Shower / tub', ['pl-shower', 'pl-tub']],
  ['cabinets', 'Cabinets', ['cab-base', 'cab-wall', 'cab-tall', 'cab-island']], ['lights', 'Lights', ['el-recessed', 'el-pendant', 'el-chandelier', 'el-fan']], ['paint', 'Paint color', null],
];
const CSS = `
.pbt-tr{border:1px solid #e5e7eb;border-radius:12px;margin:8px 0;overflow:hidden}
.pbt-tr>summary{list-style:none;display:flex;align-items:center;gap:10px;padding:10px 12px;cursor:pointer;min-height:48px;font-weight:700}
.pbt-tr>summary::-webkit-details-marker{display:none}.pbt-tr>summary .n{margin-left:auto;font-weight:600;font-size:12.5px;color:#4b5563;text-align:right}
.pbt-tr input[type=checkbox]{width:22px;height:22px;min-height:22px;flex:0 0 22px}
.pbt-tb{width:100%;border-collapse:collapse;font-size:13px}.pbt-tb td{padding:6px 10px;border-top:1px solid #f1f5f9;vertical-align:top}.pbt-tb td.q{text-align:right;white-space:nowrap}
.pbt-tb small{display:block;color:#6b7280;font-size:11.5px;overflow-wrap:anywhere}
.pbt-st{display:inline-block;font-size:11px;font-weight:700;border-radius:8px;padding:1px 7px;white-space:nowrap}
.pbt-st.need{background:#fef2f2;color:#991b1b}.pbt-st.sub{background:#fffbeb;color:#92400e}.pbt-st.pn{background:#f3f4f6;color:#374151}.pbt-st.ok{background:#ecfdf5;color:#065f46}
.pbt-res li{margin:4px 0}
#btn-pbt{white-space:nowrap}
.pbt-pop{width:min(330px,calc(100vw - 24px))}
.pbt-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line)}.pbt-row:first-of-type{border-top:0}
.pbt-row label{display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer}.pbt-row input{width:20px;height:20px}
.pbt-row small{display:block;color:var(--muted);font-size:11.5px}.pbt-row .empty{color:var(--muted);font-style:italic}
.pbt-cats{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.pbt-cats button{border-radius:999px;padding:4px 10px;font-size:12.5px}
.pbt-cats button.on{background:var(--accent-soft);color:var(--accent);border-color:var(--accent)}
.pbt-opts{display:flex;flex-direction:column;gap:6px;max-height:40vh;overflow:auto}
.pbt-opt{display:flex;align-items:center;gap:8px;text-align:left;width:100%;padding:8px;border-radius:8px;min-height:44px;height:auto;line-height:1.3;flex:0 0 auto}
.pbt-opt i{flex:0 0 18px;height:18px;border-radius:4px;border:1px solid var(--line2)}.pbt-opt span{flex:1;min-width:0;overflow-wrap:anywhere}.pbt-opt small{color:var(--muted);font-size:11.5px;white-space:nowrap}
.pbt-opt.on{border-color:var(--accent)}
.pbt-place{display:flex;gap:6px;align-items:center;margin-top:8px}.pbt-place select{flex:1;min-width:0;min-height:36px}
@media (max-width:700px){.pbt-pop{left:8px!important;right:8px!important;width:auto}}`;

export function installTrades(app) {
  if (!app || app.trades) return;
  if (!document.getElementById('pbt-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'pbt-css', textContent: CSS }));
  const T = app.trades = { last: null };
  const P = () => app.project;
  const elec = () => window.GElecCalc || (() => { try { return window.parent !== window && window.parent.GElecCalc; } catch (e) { return null; } })() || null;
  const choicesApi = () => { const look = w => { try { return w && w.GCChoices ? w.GCChoices : null; } catch (e) { return null; } }; return look(window) || look(window.parent) || look(window.opener); };
  const prices = () => (app.crm && app.crm.found ? app.crm.sources : []);
  const linked = (pid, unit) => {
    const p = findProduct(app.catalog, pid), l = p && p.crm && p.crm.mat; if (!l || !app.crm || p.unit !== unit) return null;
    const r = resolveLink(l, app.crm, p.unit); if (!r || !r.ok || !r.src || !/^(Rate Book|Products)$/.test(r.src.from) || r.src.kind !== 'material' || !(r.value > 0)) return null;
    return { cost: r.value, name: r.src.name, from: r.src.from + ' (linked)' };
  };
  const staff = () => !app.customer && !app.noMoney;

  // ---------------------------------------------------------------- 1. all trades → the Estimate Builder
  T.compute = () => {
    const p = P(); const answers = SU.answersFor(p, null);
    const r = tradeTakeoff(p, app.catalog, { answers, elec: elec(), prices: prices(), linked });
    T.last = r; return r;
  };
  function sheet() {
    const old = document.getElementById('pbt-sheet'); if (old) old.remove();
    const o = document.createElement('div'); o.className = 'pbe-ov wide price-only'; o.id = 'pbt-sheet'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Send to Estimate Builder — all trades');
    o.innerHTML = `<div class="pbe-in"><div class="pbe-hd"><h3>📤 Send to Estimate Builder — all trades<span class="sub">One draft estimate, a section per trade, from the drawing and the setup answers</span></h3><button type="button" class="pbe-x" data-x aria-label="Close">✕</button></div><div class="pbe-body"></div></div>`;
    o.querySelector('[data-x]').onclick = () => o.remove();
    o.addEventListener('keydown', e => { if (e.key === 'Escape') o.remove(); });
    document.body.append(o); return o.querySelector('.pbe-body');
  }
  T.open = async () => {
    if (!staff()) { app.toast('Prices and the takeoff are for staff.'); return null; }
    const p = P(); if (!p || !p.levels.some(L => L.walls.length || L.rooms.length)) { app.toast('Draw or open a plan first.', 6000); return null; }
    const body = sheet(); body.innerHTML = '<div class="pbe-st">Measuring every trade…</div>';
    if (!app.crm && app.crmSync) { try { await app.crmSync(true); } catch (e) { /* prices stay "price needed" */ } }
    paint(body);
    return body;
  };
  function paint(body, msg) {
    const p = P(), r = T.compute(), need = SU.needsInfo(p, null);
    const pick = T.pick || (T.pick = {});
    const hasRoom = p.levels.some(L => L.rooms.length);
    r.trades.forEach(t => { if (pick[t.id] == null) pick[t.id] = t.measured > 0 || t.read > 0 || (t.id === 'demo' && r.remodel && t.lines.length > 1); });
    const J = p.crmJob, M = crmM();
    const st = l => l.read != null ? '<span class="pbt-st need">Not proven</span>' : l.status === 'needs-info' ? '<span class="pbt-st need">Needs info</span>' : l.status === 'sub-needed' ? '<span class="pbt-st sub">Sub needed</span>' : l.price ? `<span class="pbt-st ok">${esc(money(l.price.cost))} / ${esc(l.unit)}</span>` : '<span class="pbt-st pn">price needed</span>';
    const n = r.trades.filter(t => pick[t.id]).length;
    body.innerHTML = `<div class="pbe-sec">
        ${need.length ? `<div class="pbe-need"><b>Setup questions open (${need.length})</b> — they come in as “Needs info” lines, never a guess.<ul>${need.slice(0, 6).map(x => `<li>${esc(x.label)}</li>`).join('')}${need.length > 6 ? `<li>… ${need.length - 6} more</li>` : ''}</ul></div><button type="button" class="pbe-lnk" data-setup>❓ Answer the setup questions</button>` : '<div class="pbe-st ok">✓ The setup questions are answered.</div>'}
        ${r.held.length ? `<div class="pbe-need" data-held="1"><b>Not proven: measure before you use this.</b> The computer read the walls from ${esc([...new Set(r.held.map(x => x.sheet))].join(', '))}. Until a person checked them the draft gets these lines without an amount.</div><button type="button" class="pbe-lnk" data-okwalls>✓ I checked the walls against the sheet</button>` : ''}
        ${r.opens.length ? `<div class="pbe-need" data-opens="1"><b>Doors and windows: count them before you use this.</b> The computer read them from ${esc([...new Set(r.opens.map(x => x.sheet))].join(', '))}.</div><button type="button" class="pbe-lnk" data-okopens>✓ I counted the doors and windows</button>` : ''}
        ${!hasRoom ? '<div class="pbe-st warn">No rooms drawn yet: floors, paint and ceilings need rooms (R).</div>' : ''}
      </div>
      <div class="pbe-sec" data-trades>${r.trades.map(t => `<details class="pbt-tr" data-tr="${t.id}"><summary><input type="checkbox" data-pick="${t.id}" ${pick[t.id] ? 'checked' : ''} aria-label="Send ${esc(t.name)}"><span>${esc(t.name)}</span><span class="n">${t.measured ? t.measured + ' measured' : t.read ? t.read + ' not proven' : 'nothing drawn yet'}${t.needs ? ' · ' + t.needs + ' needs info' : ''}</span></summary>
        <table class="pbt-tb"><tbody>${t.lines.map(l => `<tr><td>${esc(l.desc)}<small>${esc(l.why || '')}${l.price ? ' · ' + esc(l.price.from + ': ' + l.price.name) : ''}</small></td><td class="q">${l.read != null ? esc(num(l.read) + ' ' + l.unit) : l.status === 'measured' ? esc(num(l.qty) + ' ' + l.unit) : ''}</td><td class="q">${st(l)}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>
      <div class="pbe-acts"><button type="button" class="pbe-b go wide" data-send ${n ? '' : 'disabled'}>${sendLabel(n)}</button></div>
      <div data-msg>${msg || `<div class="pbe-st${M ? '' : ' warn'}">${M ? (J && J.pid ? `The draft goes on ${esc(J.name || J.pid)}: one estimate, a section per trade. Sending again updates the same draft (the earlier lines are archived on the estimate).` : 'This plan is not tied to a CRM job: the draft is saved in the Estimate Builder by the plan name. (🏠 Start → Start from a job ties it.)') : 'Sending works when PlanBuilder is opened from the CRM (📐 on the job). The quantities above are ready.'}</div>`}</div>
      <p class="pbe-note">Quantities only from what is drawn and the setup answers — no waste, labor or price is made up. Labor is “Sub needed”. Prices only from the CRM’s Rate Book / Products; anything else is “price needed”. Past job prices are not used.</p>`;
    body.onclick = e => {
      if (e.target.closest('[data-pick]')) return;
      if (e.target.closest('[data-setup]')) { const ov = document.getElementById('pbt-sheet'); if (ov) ov.remove(); if (app.easy && app.easy.openSetup) app.easy.openSetup({ then: () => T.open() }); return; }
      if (e.target.closest('[data-okopens]')) { app.okOpens(r.opens.map(x => x.id)); paint(body); return; }
      if (e.target.closest('[data-okwalls]')) { app.okWalls(r.held.map(x => x.id), 'Walls checked against the sheet'); paint(body); return; }
      if (e.target.closest('[data-send]')) { if (app.hasJob && !app.hasJob.need('send the estimate')) { const ov = document.getElementById('pbt-sheet'); if (ov) ov.remove(); return; } send(body); }   /* patch PLANHASJOB */
      const md = e.target.closest('[data-estmode]'); if (md) send(body, md.dataset.estmode);   /* patch ONEEST: a person changed the estimate: update it or keep it */
    };
    body.onchange = e => { const c = e.target.closest('[data-pick]'); if (c) { pick[c.dataset.pick] = c.checked; const k = r.trades.filter(t => pick[t.id]).length, b = body.querySelector('[data-send]'); b.disabled = !k; b.textContent = sendLabel(k); } };
  }
  const sendLabel = n => `📤 Send ${n} trade${n === 1 ? '' : 's'} to the Estimate Builder — one draft`;
  async function send(body, mode) {
    const M = crmM(), p = P(), r = T.last, box = body.querySelector('[data-msg]'), btn = body.querySelector('[data-send]');
    const say = (h, cls) => { box.innerHTML = `<div class="pbe-st ${cls || ''}">${h}</div>`; };
    if (!M) { say('Sending works when PlanBuilder is opened from the CRM (📐 on the job).', 'warn'); return { ok: false }; }
    if (M.canEstimate && !M.canEstimate()) { say('Estimates are for admins, the office, estimators and project managers.', 'warn'); return { ok: false }; }
    if (typeof M.draftAll !== 'function') { try { const w = window.parent !== window ? window.parent : window.opener; if (w && w.__gcPbtradesInstall) w.__gcPbtradesInstall(); } catch (e) { /* ignore */ } }
    if (typeof M.draftAll !== 'function') { say('The Estimate Builder on the CRM page is an older version — reload the CRM, then send again.', 'warn'); return { ok: false }; }
    // the picked trades in the 14 trades' order; a trade with nothing but its labor line is empty and skipped
    const list = r.trades.filter(t => T.pick[t.id] && t.lines.some(l => l.status !== 'sub-needed'));
    // patch OUTDOOR2: a section sent before with nothing drawn in it any more (the pool was taken out): one "nothing drawn now" line takes the place of its old lines
    { const last = (p.tradeSends || [])[(p.tradeSends || []).length - 1]; ((last && last.trades) || []).forEach(o => { const t = r.trades.find(q => q.id === o.trade); if (list.length && (!t || !t.lines.some(l => l.status !== 'sub-needed'))) list.push({ id: o.trade, name: (t && t.name) || (OUT_TRADES.find(q => q[0] === o.trade) || [])[1] || o.trade, lines: [{ desc: 'nothing drawn for this now', status: 'needs-info', why: 'taken out of the plan since the last send' }] }); }); }
    if (!list.length) { say('Nothing to send: the picked trades have nothing drawn or asked yet.', 'warn'); return { ok: false }; }
    btn.disabled = true; say('Sending…');
    const J = p.crmJob || {}; let lastId = '';
    (p.tradeSends || []).forEach(s => { if (s.estId) lastId = s.estId; });
    let x; try { x = await M.draftAll({ mode: mode || '', estId: lastId, planId: p.id, planName: p.name || 'Plan', pid: J.pid || '', kind: J.kind || 'job', jobName: J.name || '', client: p.client || '', sections: list.map(t => ({ trade: t.id, tradeName: t.name, lines: ebTradeLines(t) })) }); } catch (e) { x = { ok: false, why: e && e.message }; }
    if (x && x.ask) {   /* patch ONEEST: one estimate per plan; what a person changed in it is never overwritten without asking */
      box.innerHTML = x.kept ? `<div class="pbe-st" data-kept>Kept: ${esc(x.name || 'your estimate')} is as it was. Nothing was sent.</div>`
        : `<div class="pbe-st warn" data-ask><b>Update your estimate or keep it?</b> Somebody changed ${esc(x.name || 'the estimate of this plan')} since the last send. Update: the trades from this plan replace the plan's lines, lines typed by hand stay, the old lines go to the estimate's archive.</div><div class="pbe-acts"><button type="button" class="pbe-b go" data-estmode="update">Update it</button><button type="button" class="pbe-b" data-estmode="keep">Keep it</button></div>`;
      btn.disabled = false; return { ok: false, ask: !x.kept, out: x };
    }
    const good = !!(x && x.ok), secs = (x && x.sections) || [];
    if (good) p.tradeSends = (p.tradeSends || []).concat([{ at: new Date().toISOString(), estId: x.id, trades: secs.map(o => ({ trade: o.trade, lines: o.added })), by: (app.who && app.who()) || '' }]).slice(-20);
    app.commit(good ? 'Sent to the Estimate Builder: one draft, ' + secs.length + ' trade sections' : 'Send to the Estimate Builder did not finish');
    box.innerHTML = good
      ? `<div class="pbe-st ok" data-sent="${secs.length}">${esc(x.name || 'The draft')} saved in the Estimate Builder — ${secs.length} trade section${secs.length === 1 ? '' : 's'}, ${x.added} lines${x.fresh ? ' (new draft)' : ' (updated; ' + x.archived + ' earlier lines archived)'}.</div><ul class="pbt-res">${secs.map(o => `<li>${esc(o.tradeName)}: ${o.added} lines</li>`).join('')}</ul>`
      : `<div class="pbe-st warn" data-sent="0">Not sent — ${esc((x && x.why) || 'the Estimate Builder did not answer')}${secs.length ? ` (${secs.length} section${secs.length === 1 ? '' : 's'} were added before it stopped; send again to finish — the same draft is updated)` : ''}</div>`;
    btn.disabled = false;
    return { ok: good, out: x };
  }

  // the top bar button (staff only; hidden in the customer view)
  const tb = document.querySelector('.tb-actions');
  if (tb && !document.getElementById('btn-pbt')) {
    const b = document.createElement('button'); b.id = 'btn-pbt'; b.type = 'button'; b.className = 'btn price-only'; b.textContent = '📤 All trades';
    b.title = 'Send to Estimate Builder — all trades: one draft estimate, a section per trade, from the drawing';
    b.onclick = () => T.open();
    const eb = document.getElementById('btn-pbm-eb'); if (eb && eb.parentNode === tb) eb.after(b); else tb.append(b);
  }
  try { installBudget(app); } catch (e) { console.warn('DESIGNPRICE', e); }

  // ---------------------------------------------------------------- 2. trade layers in 3D
  const stage = $('#stage') || document.body;
  const pop = document.createElement('div'); pop.id = 'pbt-trades'; pop.className = 'float-panel layers-pop pbt-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Trades in 3D');
  const cpop = document.createElement('div'); cpop.id = 'pbt-choices'; cpop.className = 'float-panel layers-pop pbt-pop'; cpop.hidden = true; cpop.setAttribute('role', 'dialog'); cpop.setAttribute('aria-label', 'Choices');
  stage.append(pop, cpop);
  const tstate = () => { const s = (P() && P().settings && P().settings.trades3d) || {}; const o = {}; TRADES3D.forEach(([id]) => { o[id] = s[id] !== false; }); return o; };
  function itemTrade(p) {
    if (!p) return null;
    if (p.category === 'electrical') return 'electrical';
    if (/hvac|furnace|condens|air hand|register|grille/i.test(p.id + ' ' + p.name) || /^hv-/.test(p.id)) return 'hvac';
    if (p.category === 'plumbing' || /toilet|ada-wc|water heater|tub|shower/i.test(p.id + ' ' + p.name)) return 'plumbing';
    if (['cabinet', 'countertop', 'tile', 'appliance', 'furniture', 'flooring', 'paint', 'commercial', 'trim'].includes(p.category)) return 'finishes';
    return null;
  }
  T.countByTrade = () => {
    const p = P(), c = { structure: 0, electrical: 0, plumbing: 0, hvac: 0, finishes: 0 };
    p.levels.forEach(L => {
      c.structure += L.walls.length + L.openings.length;
      c.finishes += L.rooms.filter(r => !r.outdoor).length;
      L.items.forEach(it => { const t = itemTrade(findProduct(app.catalog, it.productId)); if (t) c[t]++; });
    });
    c.structure += p.roofs.length;
    return c;
  };
  function objTrade(o) {
    const u = o.userData || {};
    if (u.member) { const s = u.member.sys; return s === 'elec' ? 'electrical' : (s === 'plumb' || s === 'ugp') ? 'plumbing' : s === 'hvac' ? 'hvac' : /^(found|rebar|frame|intfr|extfr|deck)$/.test(s) ? 'structure' : null; }
    const pk = u.pick;
    if (pk) {
      if (pk.kind === 'wall' || pk.kind === 'opening' || pk.kind === 'roof') return 'structure';
      if (pk.kind === 'room') return 'finishes';
      if (pk.kind === 'item') { const L = P().levels.find(l => l.id === pk.levelId), it = L && L.items.find(x => x.id === pk.id); return it ? itemTrade(findProduct(app.catalog, it.productId)) : null; }
      return null;
    }
    if (u.L3 === 'mep') return 'hvac';   // rooftop units
    if (u.L3 === 'found' || u.L3 === 'frame') return 'structure';
    return null;
  }
  // after the layers (layers.js): hide the pieces of a trade that is off
  app.tradeFilter3d = v => {
    const st = tstate(); if (TRADES3D.every(([id]) => st[id])) return;
    const walk = o => { const t = objTrade(o); if (t && !st[t]) { o.visible = false; return; } o.children.forEach(walk); };
    v.root.children.forEach(walk);
  };
  function setTrade(id, on) {
    const p = P(); p.settings = p.settings || {}; const s = p.settings.trades3d = p.settings.trades3d || {}; s[id] = !!on;
    // a trade turned on shows the layer it lives in (MEP pieces sit in the MEP layer, which starts off)
    if (on) { const L3 = p.settings.layers3d = p.settings.layers3d || {}; const want = { structure: ['walls', 'roof'], electrical: ['mep'], plumbing: ['mep', 'furn'], hvac: ['mep'], finishes: ['finish', 'furn'] }[id] || []; want.forEach(k => { L3[k] = { ...(L3[k] || {}), on: true }; }); }
    if (app.layersChanged) app.layersChanged(); else if (app.view3d) app.view3d.layersChanged();
    renderTrades();
  }
  function renderTrades() {
    const st = tstate(), c = T.countByTrade();
    pop.innerHTML = `<div class="fp-head"><b>🧱 Trades in 3D</b><button class="fp-x" data-x aria-label="Close trades">×</button></div>
      ${TRADES3D.map(([id, name, hint]) => `<div class="pbt-row" data-trow="${id}"><label><input type="checkbox" data-t="${id}" ${st[id] ? 'checked' : ''}><span>${esc(name)}<small${c[id] ? '' : ' class="empty"'}>${c[id] ? c[id] + ' drawn · ' + esc(hint) : 'nothing drawn yet'}</small></span></label></div>`).join('')}
      <p class="fp-hint">Draw a trade on the 2D plan (📦 Products: receptacles, switches, lights, fixtures, registers) and it shows here. Pipes, wires and ducts the drawing implies show with the MEP layer (▤ Layers).</p>`;
  }
  pop.addEventListener('click', e => { if (e.target.closest('[data-x]')) { pop.hidden = true; sync(); } });
  pop.addEventListener('change', e => { const id = e.target.dataset.t; if (id) setTrade(id, e.target.checked); });

  // ---------------------------------------------------------------- 3. choices in 3D
  const CH = { cat: 'vanity', sel: null };
  function choiceList(cat) {
    const api = choicesApi();
    if (api) {
      let L = []; try { L = typeof api.list === 'function' ? api.list(cat) : (api.items || []); } catch (e) { L = []; }
      L = (Array.isArray(L) ? L : []).filter(x => x && (!x.cat || String(x.cat).toLowerCase().includes(cat === 'shower' ? 'show' : cat.replace(/s$/, ''))));
      if (L.length) return L.map(x => ({ id: x.productId || '', name: String(x.name || 'Choice'), color: x.color || x.hex || '', unit: x.unit || (cat === 'paint' ? 'SF' : 'EA'), w: +x.w || 0, d: +x.d || 0, h: +x.h || 0, src: 'CRM choices', sku: x.sku || '' }));
    }
    if (cat === 'paint') return app.catalog.filter(p => p.category === 'paint' && p.kind === 'wall' && /interior/i.test(p.name)).slice(0, 24).map(p => ({ id: p.id, name: p.name, color: p.color, unit: p.unit, src: 'catalog' }));
    const g = GENERIC_CHOICES.find(x => x[0] === cat);
    const ids = g && g[2] ? g[2] : [];
    const own = app.catalog.filter(p => ids.includes(p.id) || (cat === 'vanity' && /vanity/i.test(p.name) && p.kind === 'object')).slice(0, 16);
    return own.map(p => ({ id: p.id, name: p.name, color: p.color, unit: p.unit, src: 'catalog' }));
  }
  function choicePrice(c) {
    if (!staff()) return null;
    if (c.id) { const l = linked(c.id, c.unit || 'EA'); if (l) return l; }
    return priceLine({ status: 'measured', unit: c.unit || 'EA', match: nameMatch(c.name) }, prices());
  }
  // a CRM choice that is not a catalog product: a plain generic piece (a box of its size), no price, no labor
  function productFor(c, cat) {
    let p = c.id && findProduct(app.catalog, c.id); if (p) return p;
    const id = 'ch-' + cat + '-' + String(c.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    p = findProduct(app.catalog, id); if (p) return p;
    const dims = { vanity: [3, 1.75, 2.83, 0, 'base', 'cabinet'], toilet: [1.6, 2.4, 2.5, 0, 'toilet', 'plumbing'], shower: [4, 3, 7, 0, 'shower', 'plumbing'], cabinets: [3, 2, 3, 0, 'base', 'cabinet'], lights: [1.2, 1.2, 1.2, 6.5, 'pendant', 'electrical'] }[cat] || [2, 2, 3, 0, 'box', 'other'];
    p = { id, category: dims[5], kind: 'object', name: c.name, unit: 'EA', price: 0, labor: 0, color: c.color || '#d9d4cc', sku: c.sku || '', vendor: '', notes: 'Choice from the CRM (generic piece)', w: c.w || dims[0], d: c.d || dims[1], h: c.h || dims[2], elev: dims[3], objType: dims[4], priceNeeded: true, laborNeeded: true, choice: true };
    app.catalog.push(p); if (app.saveCat) app.saveCat();
    return p;
  }
  function roomsHere() { return (app.level.rooms || []).filter(r => !r.outdoor); }
  function renderChoices(msg) {
    const list = choiceList(CH.cat), rooms = roomsHere(), sel = app.selection && app.selection.kind === 'room' ? app.selection.id : (CH.room || (rooms[0] && rooms[0].id) || '');
    const api = !!choicesApi();
    cpop.innerHTML = `<div class="fp-head"><b>🎨 Choices</b><button class="fp-x" data-x aria-label="Close choices">×</button></div>
      <div class="pbt-cats">${GENERIC_CHOICES.map(([id, name]) => `<button type="button" data-cat="${id}" class="${id === CH.cat ? 'on' : ''}">${esc(name)}</button>`).join('')}</div>
      <div class="pbt-opts">${list.length ? list.map((c, i) => { const pr = choicePrice(c); return `<button type="button" class="pbt-opt${CH.sel === i ? ' on' : ''}" data-opt="${i}"><i style="background:${esc(c.color || '#ddd')}"></i><span>${esc(c.name)}</span>${staff() ? `<small class="price-only" data-price>${pr ? esc(money(pr.cost) + ' / ' + (c.unit || 'EA')) : 'price needed'}</small>` : ''}</button>`; }).join('') : '<p class="fp-hint">Nothing in this list yet.</p>'}</div>
      <div class="pbt-place"><select data-room aria-label="Room">${rooms.length ? rooms.map(r => `<option value="${esc(r.id)}" ${r.id === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('') : '<option value="">Draw a room first</option>'}</select><button type="button" class="btn small" data-place ${list.length && rooms.length && CH.sel != null ? '' : 'disabled'}>${CH.cat === 'paint' ? 'Paint the room' : 'Place in the room'}</button></div>
      <div class="fp-hint" data-cmsg>${esc(msg || (api ? 'From the CRM’s choices list.' : 'Generic pieces — move or turn them on the 2D plan.'))}</div>
      ${staff() ? '<p class="fp-hint price-only">Prices only from the Rate Book / Products; otherwise “price needed”. Customers never see prices.</p>' : ''}`;
  }
  cpop.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) { cpop.hidden = true; sync(); return; }
    const c = e.target.closest('[data-cat]'); if (c) { CH.cat = c.dataset.cat; CH.sel = null; renderChoices(); return; }
    const o = e.target.closest('[data-opt]'); if (o) { CH.sel = +o.dataset.opt; renderChoices(); return; }
    if (e.target.closest('[data-place]')) { const r = T.placeChoice(CH.cat, CH.sel, cpop.querySelector('[data-room]').value); renderChoices(r.msg); }
  });
  cpop.addEventListener('change', e => { if (e.target.dataset.room != null) CH.room = e.target.value; });
  T.placeChoice = (cat, i, roomId) => {
    const c = choiceList(cat)[i], r = roomsHere().find(x => x.id === roomId);
    if (!c || !r) return { ok: false, msg: 'Pick a choice and a room.' };
    if (cat === 'paint') { r.wallFinishId = c.id; r.choice = { ...(r.choice || {}), paint: c.name }; app.commit(`Choice: ${r.name} painted ${c.name}`); if (app.view3d) app.view3d.rebuild(); return { ok: true, msg: `${r.name}: walls ${c.name}.` }; }
    const p = productFor(c, cat), at = centroid(r.points), n = app.level.items.filter(it => it.choice && Math.hypot(it.x - at.x, it.y - at.y) < 1.5).length;
    const it = addItem(app.level, p, at.x + n * 1.5, at.y); it.phase = 'new'; it.choice = { cat, name: c.name, src: c.src };
    app.commit(`Choice: ${c.name} in ${r.name}`);
    const st = tstate(), t = itemTrade(p); if (t && !st[t]) setTrade(t, true);
    if (t && t !== 'finishes') { const L3 = (P().settings.layers3d = P().settings.layers3d || {}); if (t === 'electrical' && !(L3.mep && L3.mep.on)) { L3.mep = { ...(L3.mep || {}), on: true }; if (app.layersChanged) app.layersChanged(); } }
    if (app.view3d) app.view3d.rebuild();
    return { ok: true, id: it.id, msg: `${c.name} placed in ${r.name} — drag it on the 2D plan to move it.` };
  };

  // ---------------------------------------------------------------- the 3D buttons
  const vb = document.querySelector('#view-pane .view-btns');
  const sync = () => { const a = $('#v-pbt-trades'), b = $('#v-pbt-choices'); if (a) a.classList.toggle('on', !pop.hidden); if (b) b.classList.toggle('on', !cpop.hidden); };
  if (vb && !document.getElementById('v-pbt-trades')) {
    const a = document.createElement('button'); a.id = 'v-pbt-trades'; a.type = 'button'; a.textContent = '🧱 Trades'; a.title = 'Trades in 3D: structure, electrical, plumbing, HVAC, finishes';
    a.onclick = () => { pop.hidden = !pop.hidden; cpop.hidden = true; if (!pop.hidden) renderTrades(); sync(); };
    const b = document.createElement('button'); b.id = 'v-pbt-choices'; b.type = 'button'; b.textContent = '🎨 Choices'; b.title = 'Choices: vanity, toilet, shower, cabinets, lights, paint color — place them in a room';
    b.onclick = () => { cpop.hidden = !cpop.hidden; pop.hidden = true; if (!cpop.hidden) renderChoices(); sync(); };
    const after = document.getElementById('v-layers'); if (after) after.after(a, b); else vb.append(a, b);
  }
  T.renderTrades = renderTrades; T.renderChoices = renderChoices; T.setTrade = setTrade;
  T.TRADES = TRADE_LIST;
}
