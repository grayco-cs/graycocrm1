// patch PBEST: PlanBuilder and the CRM's Estimate Builder work hand in hand.
//
//   • A plan is tied to a CRM job (or lead): project.crmJob = { pid, name, kind: 'job' | 'lead' }. Opening PlanBuilder from
//     the CRM (?job=<id>, or the 📐 PlanBuilder tab with a job open) ties it; or pick the job on the Estimate screen.
//   • A tied plan is saved in the CRM's cloud (gc_kv "gc_pb_plans", one record per plan, through the CRM page's own
//     sync: the newest copy is read first, a record is replaced only by a newer one) and this browser keeps its copy
//     (localStorage, store.js) for working offline.
//   • Its estimate becomes an Estimate Builder estimate on that job ("From PlanBuilder: <plan name>") with the same lines
//     (material and labor as their own Estimate Builder lines), updated when the plan changes — the CRM keeps every
//     line or field a person changed in the Estimate Builder, never brings back a line a person deleted there, and
//     archives (never deletes) a line whose item left the plan. index.html patch PBEST does that part.
//   • How PlanBuilder reaches the CRM: the CRM page around it (the 📐 PlanBuilder tab) or the CRM window that opened it
//     (both on the same site): window._gcPBEST there. With neither open, what is to be sent waits in this browser
//     (localStorage "gc_pbest_outbox_v1", same site as the CRM) and the CRM sends it the next time it is opened here.
//   Nothing here runs on a timer: a change is sent a moment after a person's edit (and when the page is left).

import { categoryName } from './catalog.js';
import { newProject } from './model.js';
import { readCrmIDB, writeBackOf, isPlaceholder, placeholderList, onlineFor, onlineLabel, loadOnline } from './crm.js';
import { defaultsMap, excludesPlaceholders, waits, provenTotal } from './takeoff.js';
import * as store from './store.js';
import { LOOK, lookApp, lookSay } from './look.js';

const OUTBOX = 'gc_pbest_outbox_v1';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = v => Math.round((+v || 0) * 100) / 100;
const r4 = v => Math.round((+v || 0) * 10000) / 10000;

// ---------- the CRM page ----------
export function bridge() {
  const look = w => { try { return w && w !== window && w._gcPBEST && typeof w._gcPBEST.savePlan === 'function' ? w._gcPBEST : null; } catch (e) { return null; } };
  return look(window.parent) || look(window.opener) || null;
}
// The CRM's sub bid portal (patch LEADS: window._gcSubBidScope.attach(pid, scope) puts a no-price scope on the job's or
// lead's PRIVATE sub bid job — never public by itself, nobody is contacted).
export function subScopeApi() {
  const look = w => { try { return w && w !== window && w._gcSubBidScope && typeof w._gcSubBidScope.attach === 'function' ? w : null; } catch (e) { return null; } };
  return look(window.parent) || look(window.opener) || null;
}
// What is to be built, from the plan: description, trade, room, quantity and unit — never a price.
export function scopeLines(t) {
  return (t.lines || []).filter(l => (+l.qty || 0) > 0 && !l.held)   /* patch WALLSTOP2: only what a person drew or confirmed */
    .map(l => ({ desc: l.name, cat: categoryName(l.category) || 'Other', room: (l.sources && l.sources.length === 1) ? l.sources[0] : '', qty: r2(l.qty), unit: l.unit || '' }));
}
export function scopeText(title, lines) {
  const by = {}; lines.forEach(l => { (by[l.cat] = by[l.cat] || []).push(l); });
  return title + '\n\n' + Object.keys(by).map(c => c + ':\n' + by[c].map(l => '• ' + l.desc + (l.room ? ' — ' + l.room : '') + ' — qty ' + l.qty + ' ' + l.unit).join('\n')).join('\n\n');
}
function outbox() { try { return JSON.parse(localStorage.getItem(OUTBOX) || '[]') || []; } catch (e) { return []; } }
function queue(item) {
  const q = outbox().filter(x => !(item.op === 'savePlan' && x.op === 'savePlan' && x.rec && x.rec.id === item.rec.id));
  q.push({ ...item, at: new Date().toISOString() });
  try { localStorage.setItem(OUTBOX, JSON.stringify(q.slice(-60))); return true; } catch (e) { return false; }
}
export const outboxCount = () => outbox().length;

// ---------- a plan as the CRM keeps it ----------
// Pictures (data: URLs) stay in this browser's copy and the file you save; the cloud copy has the drawing and the estimate.
function slim(v, n) {
  if (typeof v === 'string') { if (v.length > 20000 && /^data:/.test(v)) { n.k++; return undefined; } return v; }
  if (Array.isArray(v)) return v.map(x => slim(x, n)).filter(x => x !== undefined);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { const x = slim(v[k], n); if (x !== undefined) o[k] = x; }); return o; }
  return v;
}

// The Estimate Builder lines for a PlanBuilder estimate: each PlanBuilder line is one material line and (when it has
// labor) one labor line; a price-list line is its material part + the rest; a Studio installed rate is one sub line.
// Estimate Builder math: material × (1 + tax), labor, sub — each × the line's margin (1 + overhead % + profit %).
export function ebLines(t, settings) {
  const out = [];
  const byRoom = !!t.byRoom;
  t.lines.forEach(l => {
    const room = byRoom ? (l.sources && l.sources[0]) || l.source || '' : ((l.sources && l.sources.length === 1) ? l.sources[0] : '');
    const trade = categoryName(l.category) || 'Other';
    const base = { room, trade, cat: byRoom ? (room || trade) : trade, unit: l.unit, qty: +l.qty || 0, ...(waits(l) ? { hold: true } : {}), waste: l.waste || 0, code: l.code || '', name: l.name, source: l.source || '' };
    const push = (part, type, cost, extra = {}) => out.push({ ...base, ...extra, pbKey: l.key + '#' + part, part, type, cost: +cost || 0, desc: l.name + (room ? ' — ' + room : '') + (part === 'lab' ? ' (labor)' : '') });
    const ph = l.placeholder || {};
    if (l.priced === 'list') {
      const mu = l.qty ? (l.taxBase || 0) / l.qty : 0, rest = l.qty ? (l.total - (l.taxBase || 0)) / l.qty : 0;
      if (mu > 0) push('mat', 'material', mu);
      push('sub', 'sub', rest);
      return;
    }
    if (l.category === 'structure') { push('sub', 'sub', l.price, { needPrice: !l.price, placeholder: ph.price != null ? ph.price : undefined }); return; }
    push('mat', 'material', l.price, { needPrice: !l.price && !l.labor, placeholder: ph.price != null ? ph.price : undefined });
    if (l.labor > 0 || ph.labor != null) push('lab', 'labor', l.labor, { needPrice: !l.labor, placeholder: ph.labor != null ? ph.labor : undefined });
  });
  const s = settings || {};
  const mult = r4(1 + ((+s.overheadPct || 0) + (+s.profitPct || 0)) / 100) || 1;
  return { lines: out, mult, tax: +s.taxRate || 0 };
}

export function planRecord(app, hold) {
  const P = app.project, n = { k: 0 }, data = slim(JSON.parse(JSON.stringify(P)), n); if (hold) { delete data.crmJob; Object.assign(data, hold.was); }
  if (hold || !P.crmJob || !P.crmJob.pid) return { id: P.id, name: P.name, pid: '', jobName: '', kind: '', loose: true, practice: !!P.practice, updatedAt: P.updated || new Date().toISOString(), base: P.cloudAt || '', by: app.who ? app.who() : '', pictures: n.k, data };   /* patch PLANHASJOB: on no job yet: the drawing only */
  const t = app.takeoffNow();
  const eb = ebLines(t, P.settings);
  return {
    id: P.id, name: P.name, pid: P.crmJob.pid, jobName: P.crmJob.name || '', kind: P.crmJob.kind || 'job',
    updatedAt: P.updated || new Date().toISOString(), base: P.cloudAt || '', by: app.who ? app.who() : '',
    pictures: n.k, data,
    est: { lines: eb.lines, mult: eb.mult, tax: eb.tax, overheadPct: +P.settings.overheadPct || 0, profitPct: +P.settings.profitPct || 0,
      layout: t.byRoom ? 'room' : 'category', total: r2(t.held.length || t.opens.length || t.wallsNotSure.length ? provenTotal(t, P.settings) : t.totals.grand), gate: 1, anyway: P.missLog || [], totals: t.totals, placeholdersExcluded: excludesPlaceholders(P) },
  };
}

// ---------- installing it ----------
export function installEB(app) {
  app.eb = { last: null, sending: false, err: '' };
  let tmr = null;
  const tied = () => !!(app.project && app.project.crmJob && app.project.crmJob.pid);

  // send this plan to the CRM (a moment after the last edit; at once when asked)
  app.ebSend = async (now) => {
    if (LOOK) return null;
    clearTimeout(tmr); tmr = null; const hold = app.tieHold;
    /* patch PLANHASJOB: just put on a job by itself. Until the person taps something or leaves, the cloud keeps the plan on no job, so "Change" leaves nothing on that job */
    if (hold) { if (hold.id === app.project.id && (hold.fresh || !now)) { hold.fresh = false; return sendLoose(hold); } app.tieHold = null; if (app.hasJob) app.hasJob.off(); }
    if (!tied()) return loose() ? sendLoose() : null;
    const rec = inStep(planRecord(app));
    const B = bridge();
    if (!B) { queue({ op: 'savePlan', rec }); app.eb.last = { queued: true, at: rec.updatedAt }; paint(); return app.eb.last; }
    app.eb.sending = true;
    const mine = () => !!app.project && app.project.id === rec.id;   /* patch PLANJOB: another plan may be open when the answer comes */
    try {
      const r = await B.savePlan(rec);
      if (!mine()) { if (r && r.ok) store.noteOn(rec.id, { ...(r.plan ? { cloudAt: r.plan.updatedAt } : {}), ...(r.est && r.est.id ? { ebEstId: r.est.id } : {}) }); app.eb.sending = false; return r || null; }
      app.eb.last = r || null; app.eb.err = '';
      if (r && r.ok && r.plan) app.project.cloudAt = r.plan.updatedAt;
      if (r && r.est && r.est.id) app.project.ebEstId = r.est.id;
      if (r && r.ok) store.saveProject(app.project);
      if (r && r.stale) app.eb.last = { stale: r.stale, why: r.why };
    } catch (e) { if (mine()) app.eb.err = String(e && e.message || e); queue({ op: 'savePlan', rec }); }
    app.eb.sending = false; paint();
    return app.eb.last;
  };
  /* patch PLANHASJOB: a plan on no job is kept in the cloud too (no estimate). Never one that was on a job: that job's copy stays as it is */
  const loose = () => { const P = app.project; return !!P && !tied() && !P.wasJob && !P.putOn && !app.customer && !!bridge() && !bare(P) && (!P.practice || !!P.cloudAt); };
  /* two saves of this page close together: the second is in step with the first, also before the first is answered */
  let seen = null; const inStep = rec => { if (seen && seen.id === rec.id && seen.at > rec.base) rec.base = seen.at; return rec; };
  async function sendLoose(hold) {
    if (hold && (app.customer || !bridge() || bare(app.project))) return null;
    const rec = inStep(planRecord(app, hold)); seen = { id: rec.id, at: rec.updatedAt }; let r = null; try { r = await bridge().savePlan(rec); } catch (e) { return null; } if (!r) return r; if (!r.ok) seen = null; const here = app.project && app.project.id === rec.id;
    if (r.ok && r.plan) { store.noteOn(rec.id, { cloudAt: r.plan.updatedAt }); if (here && String(r.plan.updatedAt) > String(app.project.cloudAt || '')) app.project.cloudAt = r.plan.updatedAt; }
    if (r.onJob && here && (!tied() || app.tieHold)) { app.tieHold = null; if (app.hasJob) app.hasJob.off(); app.project.crmJob = { pid: String(r.onJob.id), name: r.onJob.name || '', kind: r.onJob.kind || 'job' }; app.toast(`This plan is on ${r.onJob.name || 'a job'} already.`, 6000); app.save(); }
    return r;
  }
  const soon = () => { if (!tied() && !loose()) return; clearTimeout(tmr); tmr = setTimeout(() => app.ebSend(), tied() && !app.tieHold ? 1800 : 6000); };
  const save0 = app.save.bind(app);
  app.save = function () { save0(); soon(); };
  window.addEventListener('pagehide', () => { if (tmr || app.tieHold) app.ebSend('leave'); });

  // ---- the bid portal: this plan's scope (no prices) on the job's private sub bid job ----
  app.sendScope = async () => {
    if (app.hasJob && !app.hasJob.need('send the scope')) return { ok: false, why: 'not tied' };   /* patch PLANHASJOB */
    const P = app.project;
    if (!tied()) { app.toast('Pick the CRM job first: the scope goes on that job\'s sub bid portal.'); return { ok: false, why: 'not tied' }; }
    const W = subScopeApi();
    if (!W) { app.toast('Open PlanBuilder from the CRM (its 📐 PlanBuilder tab, or the job) to put the scope on the sub bid portal.', 6000); return { ok: false, why: 'no CRM' }; }
    const tk = app.takeoffNow(), lines = scopeLines(tk);
    if (!(await app.missingOk(tk, 'send'))) return { ok: false, why: 'measure first' };   /* patch WALLSTOP2 */
    if (!lines.length) { app.toast(tk.held.length ? 'Nothing measured yet: check the walls against the sheet first.' : 'Nothing on the plan to put in a scope yet.'); return { ok: false, why: 'empty' }; }
    const title = 'Scope from the PlanBuilder plan "' + P.name + '"';
    let text = '';
    try { if (typeof W._gcScopeFromLines === 'function') text = W._gcScopeFromLines(lines, { stripPrices: true, title }); } catch (e) { text = ''; }
    if (!text) text = scopeText(title, lines);
    try {
      const j = await W._gcSubBidScope.attach(P.crmJob.pid, { title, text, lines, source: 'planbuilder', noPrices: true });
      app.eb.scope = { ok: true, at: new Date().toISOString(), lines: lines.length, state: (j && j.state) || '', jobId: (j && j.jobId) || '' };
      app.toast(`Scope (${lines.length} lines, no prices) is on the private sub bid job for ${P.crmJob.name || P.crmJob.pid}. Nothing was sent to anyone.`, 7000);
    } catch (e) { app.eb.scope = { ok: false, why: String(e && e.message || e) }; app.toast('The sub bid portal did not take the scope: ' + app.eb.scope.why, 7000); }
    paint();
    return app.eb.scope;
  };

  app.who = () => { try { const B = bridge(); if (B && B.me) { const m = B.me(); if (m && m.email) return m.email; } } catch (e) { /* ignore */ } return ''; };

  // ---- jobs to tie a plan to ----
  app.ebJobs = async () => {
    const B = bridge();
    if (B && B.jobs) { try { return await B.jobs(); } catch (e) { /* fall through */ } }
    const v = await readCrmIDB(['projects', 'leads']);
    const arr = x => (Array.isArray(x) ? x : (typeof x === 'string' ? (() => { try { return JSON.parse(x); } catch (e) { return []; } })() : []));
    return arr(v.projects).filter(p => p && p.id && !/^(completed|lost|archived|deleted)$/i.test(String(p.status || '')))
      .map(p => ({ id: String(p.id), name: p.name || p.po || String(p.id), client: p.client || '', address: p.address || '', kind: 'job' }))
      .concat(arr(v.leads).filter(l => l && l.id).map(l => ({ id: String(l.id), name: l.name || String(l.id), client: l.company || '', address: l.address || '', kind: 'lead' })));
  };
  /* patch PLANJOB: a plan belongs to one job. The estimate goes by the plan (est_pb_<plan>), so the same plan on another job rewrote the first job's
     estimate and took that customer's name, notes and photo along. Another job gets a new plan with the drawing only; the old one stays as it is */
  const same = (a, b) => String(a) === String(b) || app.jobIds(b).includes(String(a)), flat = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* the same place: house number and street name ("12 N Main St" = "12 Main Street"); the same person: every word of the shorter name is a word of the longer one */
  const street = v => { const w = flat(String(v || '').split(',')[0]).split(' '); return /^\d+[a-z]?$/.test(w[0]) ? [w[0], w.slice(1).find(x => !/^([nsew]|north|south|east|west)$/.test(x)) || ''].join(' ') : ''; }, words = v => flat(v).split(' ').filter(x => x && !/^(mr|mrs|ms|dr|and|the)$/.test(x));
  const samePerson = (a, b) => { const x = words(a), y = words(b), [s, l] = x.length < y.length ? [x, y] : [y, x]; return s.length && s.every(w => l.includes(w)) ? s.length === l.length ? 2 : 1 : 0; };
  const others = (P, j) => { const J = P.crmJob && P.crmJob.pid ? P.crmJob : P.wasJob; if (J && J.pid) return !same(J.pid, j.id); if (P.ebEstId === 'est_pb_' + P.id) return true;
    const c = street(P.address), d = street(j.address); if (c && d && c !== d) return true; if (!flat(P.client)) return false; const p = samePerson(P.client, j.client || j.name); return !p || p < 2 && !(c && c === d); };   /* a name that fits only in part, and no address: a new plan (nothing is lost, the old one stays) */
  app.otherJob = others;
  const mark = P => { const t = JSON.stringify([P.levels, P.roofs]); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return t.length + '.' + h; };
  const PRICE = /^(taxRate|overheadPct|profitPct|pricing|xmActivity|estimateLayout|sysRates)$/, NOT = /^(notes?|underlay|notPlaced|cover|photos?|pics?|pictures?|by)$|damage/i;
  const ROOMS = /^(hall|bath|room|kitchen|bedroom|living|dining|family|great|master|primary|guest|closet|pantry|laundry|utility|garage|porch|deck|patio|office|study|entry|foyer|stair|stairs|attic|storage|shop|demo)$/;
  app.planFor = (O, j) => {
    const N = newProject(j.name || 'Plan', O.type), who = [O.client, O.address].map(flat).filter(x => x.length > 3), last = words(O.client).filter(x => x.length > 3 && !ROOMS.test(x));
    const his = v => { const f = flat(v), w = f.split(' '); return who.some(x => f.includes(x)) || last.some(x => w.includes(x) || w.includes(x + 's')) || /\b(gate|code|alarm|lock ?box|key|password|pin|phone|call)\b.*\d|\d{3}[-. ]?\d{4}|@/i.test(v); };
    const only = (v, k) => { if (typeof v === 'string') return /^data:/.test(v) ? '' : /^(name|label|text|title|file)$/.test(k) && his(v) ? (k === 'name' ? 'Room' : k === 'file' ? 'plan.pdf' : '') : v; if (Array.isArray(v)) return v.map(x => only(x, k)); if (!v || typeof v !== 'object') return v; const o = {}; Object.keys(v).forEach(q => { if (!NOT.test(q)) o[q] = only(v[q], q); }); return o; };
    ['levels', 'roofs', 'attic', 'roomKind', 'outdoor', 'looks'].forEach(k => { if (O[k]) N[k] = only(O[k], k); }); Object.keys(O.settings || {}).forEach(k => { if (!PRICE.test(k)) N.settings[k] = only(O.settings[k], k); }); if (O.setup && O.setup.remodel) N.setup = { v: 1, answers: {}, changes: [], remodel: O.setup.remodel };
    N.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; N.client = j.client || ''; N.address = j.address || ''; return N;
  };
  const SAY = 'Another job: makes a new plan for that job with your drawing. The old job keeps its own.';
  function toOther(j) {
    const P = app.project, J = P.crmJob, F = P.madeFrom; if (tied() && tmr) app.ebSend(true); store.saveProject(P);
    /* a wrong pick: back to the job he came from with nothing drawn since = that job's own plan again */
    if (F && same(F.pid, j.id) && F.mark === mark(P)) { const B = store.loadProject(F.id); if (B && B.crmJob && same(B.crmJob.pid, j.id)) { app.open(B); paint(); app.toast(`Back on the plan of ${j.name || 'that job'}.`); return; } }
    app.open(app.planFor(P, j), true); const N = app.project; app.eb.last = null; if (!(J && J.pid) && !P.wasJob) { P.putOn = N.id; store.saveProject(P); store.saveProject(N); } if (J && J.pid) N.madeFrom = { id: P.id, pid: J.pid, mark: mark(N) }; app.save(); app.ebSend(true); paint(); app.toast(`New plan for ${j.name || 'this job'} with your drawing. The old one is unchanged, in Projects.`, 6000);
  }
  app.tieJob = (job) => {
    const P = app.project;
    if (job && others(P, job)) { toOther(job); return; }
    if (!job) { if (P.crmJob && P.crmJob.pid) P.wasJob = { pid: P.crmJob.pid, name: P.crmJob.name || '' }; delete P.crmJob; app.commit('Not tied to a CRM job'); paint(); return; }
    P.crmJob = { pid: String(job.id), name: job.name || '', kind: job.kind || 'job' }; ['wasJob', 'askJob', 'practice', 'putOn'].forEach(k => { delete P[k]; });
    if (!P.client && job.client) P.client = job.client;
    if (!P.address && job.address) P.address = job.address;
    app.commit('Tied to ' + (job.name || job.id));
    app.ebSend(true);
  };
  /* patch ATTICPLAN: a job and the lead it was are one place — a plan drawn on the lead opens on the job, and is the job's from then on */
  app.jobIds = id => { try { const w = window.parent !== window && window.parent._gcDesign3D || window.opener && window.opener._gcDesign3D, l = w && w.pages && w.pages.ids ? w.pages.ids(id) : null; return l && l.length ? l.map(String) : [String(id)]; } catch (e) { return [String(id)]; } };
  app.toJob = async id => { const P = app.project, J = P && P.crmJob; if (!J || J.pid === String(id) || !app.jobIds(id).includes(J.pid)) return; const j = (await app.ebJobs()).find(x => x.id === String(id)); if (!j || j.kind !== 'job' || app.project !== P) return; P.crmJob = { pid: j.id, name: j.name || '', kind: 'job' }; app.save(); };
  // plans the CRM has (this person's other devices, the team)
  app.ebPlans = async () => {
    const B = bridge();
    if (B && B.plans) { try { return await B.plans(); } catch (e) { /* fall through */ } }
    const v = await readCrmIDB(['gc_pb_plans']);
    const l = typeof v.gc_pb_plans === 'string' ? JSON.parse(v.gc_pb_plans) : v.gc_pb_plans;
    return Array.isArray(l) ? l : [];
  };
  // open a plan from the CRM: the newer of the CRM's copy and this browser's
  app.openCloudPlan = (rec) => {
    if (!rec || !rec.data) return false;
    const local = store.loadProject(rec.id);
    const pick = local && String(local.updated || '') >= String(rec.updatedAt || '') ? local : { ...rec.data, updated: rec.updatedAt, cloudAt: rec.updatedAt };
    app.open(pick, !local); store.saveProject(app.project);
    if (pick !== local && rec.pictures) app.toast(`Opened "${rec.name}" from the CRM. ${rec.pictures} picture${rec.pictures > 1 ? 's are' : ' is'} kept only on the computer it was drawn on.`, 6000);
    return true;
  };
  app.ebPlansBox = () => {
    const box = document.createElement('div'); box.className = 'eb-plans';
    box.innerHTML = '<h4 style="margin-top:18px">Plans saved in the CRM</h4><p class="hint">Reading the CRM…</p>';
    app.ebPlans().then(list => {
      list = list.filter(r => r && r.id && r.pid && !r.archived).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      if (!list.length) { box.innerHTML = '<h4 style="margin-top:18px">Plans saved in the CRM</h4><p class="hint">None yet. A plan tied to a CRM job (Estimate screen → Pick the CRM job) is saved there for the team and your other devices.</p>'; return; }
      box.innerHTML = '<h4 style="margin-top:18px">Plans saved in the CRM (' + list.length + ')</h4><table class="cat-table"><thead><tr><th>Plan</th><th>Job</th><th>Saved</th><th></th></tr></thead><tbody>' +
        list.slice(0, 200).map(r => `<tr><td><b>${esc(r.name)}</b>${app.project && r.id === app.project.id ? ' (open)' : ''}</td><td>${esc(r.jobName || r.pid)}</td><td>${esc(new Date(r.updatedAt).toLocaleString())}${r.by ? ' · ' + esc(r.by) : ''}</td><td><button class="btn small" data-open="${esc(r.id)}">Open</button></td></tr>`).join('') + '</tbody></table>';
      box.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { const r = list.find(x => x.id === b.dataset.open); if (app.openCloudPlan(r) && app.closeModal) app.closeModal(); }; });
    });
    return box;
  };
  app.openInEB = () => {
    const B = bridge(), id = app.project.ebEstId;
    if (B && B.openEstimate && id) { B.openEstimate(id); return true; }
    const u = '/?pbest=' + encodeURIComponent(id || '') + '#estimates';
    window.open(u, '_blank', 'noopener'); return false;
  };

  // ---- a price a person typed in PlanBuilder ----
  app.onPriceTyped = (p, field) => {
    p.own = { ...(p.own || {}), [field]: true };
    const k = field === 'price' ? 'mat' : 'lab';
    const link = p.crm && p.crm[k];
    if (!link || !app.crm || !app.crm.found) return;
    const wb = writeBackOf(link, app.crm, p.unit, p[field]);
    if (!wb) return;
    if (wb.why) { app.toast(`${p.name}: this price follows the Estimate Builder (${wb.why}).`, 6000); return; }
    const src = app.crm.byKey.get(wb.key); if (src) src.cost = wb.cost;   // so the next refresh does not put the old one back
    const msg = { key: wb.key, cost: wb.cost, field, name: wb.name, pbProductId: p.id, pbName: p.name };
    const B = bridge();
    if (B && B.setPrice) Promise.resolve(B.setPrice(msg)).then(r => { if (r && r.ok) app.toast(`Saved to the Estimate Builder: ${wb.name} ${money(wb.cost)} ${wb.unit}.`); else app.toast('Not saved to the Estimate Builder: ' + ((r && r.why) || 'the CRM did not answer'), 6000); });
    else { queue({ op: 'setPrice', msg }); app.toast(`Saved here; it goes to the Estimate Builder the next time the CRM is open in this browser.`, 6000); }
  };
  // online price → the CRM's 💲 Price changes list (a person approves it there; nothing changes before that)
  app.proposeOnline = (p, o) => {
    if (!o) return;
    const link = p.crm && p.crm.mat;
    const ch = { kind: 'online', name: p.name, unit: p.unit, newCost: +o.material, cat: categoryName(p.category), pbProductId: p.id,
      target: link && /^rb:/.test(link.key) ? { key: link.key } : { newRate: { desc: p.name, unit: 'per ' + p.unit, cat: categoryName(p.category), type: 'material' } },
      source: { kind: 'online', store: o.source || '', url: o.url || '', date: o.date || '', confidence: o.confidence || '', low: o.low, high: o.high, key: o.key } };
    const B = bridge();
    if (B && B.propose) Promise.resolve(B.propose([ch])).then(r => app.toast(r && r.ok ? 'Sent to 💲 Price changes in the CRM for approval.' : 'The CRM did not take it: ' + ((r && r.why) || '')));
    else { queue({ op: 'propose', changes: [ch] }); app.toast('It goes to 💲 Price changes the next time the CRM is open in this browser.'); }
  };
  app.ebProposals = async () => { const B = bridge(); if (B && B.priceChanges) { try { return await B.priceChanges(); } catch (e) { /* ignore */ } } const v = await readCrmIDB(['gc_price_changes']); return Array.isArray(v.gc_price_changes) ? v.gc_price_changes : []; };

  // labels for the estimate table and the catalog
  app.lineTags = (l) => {
    const tags = [];
    const ph = l.placeholder || {};
    if (ph.price != null || ph.labor != null) tags.push(['ph', `placeholder — enter your price (${[ph.price != null ? 'material' : '', ph.labor != null ? 'labor' : ''].filter(Boolean).join(' and ')}${excludesPlaceholders(app.project) ? ': not priced' : `: starting price ${[ph.price != null ? money(ph.price) : '', ph.labor != null ? money(ph.labor) : ''].filter(Boolean).join(' + ')} counted`})`]);
    if (l.held) tags.push(['need', 'not proven: measure first']);   /* patch WALLSTOP2 */
    if (l.needPrice && !l.measure) tags.push(['need', 'price needed']);
    const span = document.createElement('div'); span.className = 'src';
    tags.forEach(([c, t]) => { const b = document.createElement('span'); b.className = 'pb-tag ' + c; b.textContent = t; span.append(b, ' '); });
    return tags.length ? span : null;
  };
  app.phTag = (p, field) => (isPlaceholder(p, field, defaultsMap()) ? 'placeholder — enter your price' : '');

  // ---- the panel on the Estimate screen ----
  let jobsCache = null;
  app.ebPanel = (t) => {
    const P = app.project, box = document.createElement('div');
    box.className = 'eb-panel price-only'; box.id = 'eb-panel';
    const phs = placeholderList(app.catalog, defaultsMap()).filter(x => (t.lines || []).some(l => l.productId === x.p.id));
    const need = (t.lines || []).filter(l => l.needPrice).length;
    const last = app.eb.last, est = last && last.est;
    const B = bridge();
    let html = '<div class="eb-head"><b>🧮 Estimate Builder</b> ';
    if (!tied()) html += '<span class="hint">This plan is not tied to a CRM job yet. Pick the job: its Estimate Builder estimate is made from this plan and kept up to date.</span>';
    else html += `<span>Job: <b>${esc(P.crmJob.name || P.crmJob.pid)}</b> <small>(${esc(P.crmJob.kind || 'job')})</small></span>`;
    html += '</div><div class="row eb-row"><select id="eb-job"><option value="">' + (tied() ? 'Change the job…' : 'Pick the CRM job…') + '</option></select>' +
      (tied() ? '<button class="btn" id="eb-untie" title="The plan stays; its Estimate Builder estimate stays on the job">Untie</button> <button class="btn" id="eb-send">⟳ Update the Estimate Builder now</button>' : '') +
      (P.ebEstId ? ' <button class="btn primary" id="eb-open">Open in Estimate Builder</button>' : '') +
      (tied() && subScopeApi() ? ' <button class="btn" id="eb-scope" title="What is to be built (no prices) onto the job\'s private sub bid job: nobody is contacted">🏗 Scope to the sub bid portal</button>' : '') + '</div>';
    if (tied() || P.wasJob) html += `<p class="hint" id="eb-other" style="margin:6px 0 0">${SAY}</p>`;
    if (app.eb.scope) html += app.eb.scope.ok ? `<div class="eb-note ok">🏗 Scope on the sub bid portal (private): ${app.eb.scope.lines} lines, no prices · ${esc(new Date(app.eb.scope.at).toLocaleString())}</div>` : `<div class="eb-note bad">⚠ Scope not taken: ${esc(app.eb.scope.why)}</div>`;
    if (tied()) {
      if (last && last.stale) html += `<div class="eb-note warn">${esc(last.why || 'A newer copy of this plan is in the CRM.')} <button class="btn small" id="eb-newer">Open the newer copy</button> <button class="btn small" id="eb-mine">Keep mine (save it as the newest)</button></div>`;
      if (last && last.queued) html += `<div class="eb-note warn">Saved in this browser. It goes to the CRM (and its Estimate Builder) the next time the CRM is open here${outboxCount() ? ' · ' + outboxCount() + ' waiting' : ''}.</div>`;
      else if (app.eb.err) html += `<div class="eb-note bad">⚠ Not sent: ${esc(app.eb.err)}</div>`;
      if (est) {
        const pbT = t.held.length || t.opens.length || t.wallsNotSure.length ? r2(provenTotal(t, P.settings)) : t.totals.grand, same = Math.abs((+est.total || 0) - pbT) < 0.01;
        html += `<div class="eb-note ${same ? 'ok' : 'warn'}">Estimate Builder: <b>${esc(est.name || '')}</b> · ${(est.lines || 0)} lines · <b>${money(est.total)}</b> ${same ? '— the same total as here ✓' : `— PlanBuilder says ${money(pbT)}${est.why ? ' (' + esc(est.why) + ')' : ''}`}</div>`;
        if (est.waiting) html += `<div class="eb-note warn">${est.waiting} line${est.waiting === 1 ? '' : 's'} not proven: not in the estimate until a person ${t.held.length ? 'checked the walls' : 'counted the doors and windows'}.</div>`;
        if (est.taxRate != null && Math.abs(est.taxRate - (+P.settings.taxRate || 0)) > 1e-9) html += `<div class="eb-note warn">The Estimate Builder figures sales tax at ${est.taxRate}%; this plan uses ${P.settings.taxRate}%. <button class="btn small" id="eb-tax">Use ${est.taxRate}%</button></div>`;
        if (est.kept && est.kept.length) html += `<div class="eb-note"><b>Changed in Estimate Builder, kept:</b><ul>${est.kept.slice(0, 30).map(k => `<li>${esc(k.desc)}: ${esc(k.fields.join(', '))}${k.by ? ' · ' + esc(k.by) : ''}</li>`).join('')}</ul></div>`;
        if (est.deleted && est.deleted.length) html += `<div class="eb-note">Deleted in the Estimate Builder, stays deleted: ${est.deleted.slice(0, 20).map(esc).join(' · ')}</div>`;
        if (est.archived && est.archived.length) html += `<div class="eb-note">Taken out of the plan, archived on the estimate: ${est.archived.slice(0, 20).map(esc).join(' · ')}</div>`;
      } else if (!B && !(last && last.queued)) html += '<div class="eb-note">Open PlanBuilder from the CRM (its 📐 PlanBuilder tab, or a job) to send the estimate now; otherwise it is sent the next time the CRM is open in this browser.</div>';
    }
    if (phs.length || need) {
      html += `<details class="eb-note warn"${phs.length > 0 && phs.length < 8 ? ' open' : ''}><summary><b>${phs.length}</b> placeholder price${phs.length === 1 ? '' : 's'} on this plan — enter your price${need ? ` · <b>${need}</b> line${need === 1 ? '' : 's'} need a price` : ''}${excludesPlaceholders(P) ? ' (not priced: no made-up numbers — they count $0 until a price is entered or linked)' : ''}</summary><ul>` +
        phs.slice(0, 60).map(x => `<li>${esc(x.p.name)}: ${[x.price ? 'material' : '', x.labor ? 'labor' : ''].filter(Boolean).join(' and ')} price needed</li>`).join('') +
        '</ul><button class="btn small" id="eb-cat">🔗 Link them to Estimate Builder prices…</button></details>';
    }
    box.innerHTML = html;
    const sel = box.querySelector('#eb-job');
    const fill = list => { jobsCache = list; sel.innerHTML = `<option value="">${tied() ? 'Change the job…' : 'Pick the CRM job…'}</option>` + list.slice(0, 800).map(j => `<option value="${esc(j.kind + ':' + j.id)}"${tied() && P.crmJob.pid === j.id ? ' selected' : ''}>${esc(j.name)}${j.client ? ' — ' + esc(j.client) : ''}${j.kind === 'lead' ? ' (lead)' : ''}</option>`).join(''); };
    if (jobsCache) fill(jobsCache); else app.ebJobs().then(fill);
    sel.onchange = () => { const v = sel.value; if (!v) return; const [kind, ...rest] = v.split(':'); const id = rest.join(':'); const j = (jobsCache || []).find(x => x.id === id && x.kind === kind); if (j) app.tieJob(j); };
    const on = (id, f) => { const b = box.querySelector(id); if (b) b.onclick = f; };
    on('#eb-untie', () => app.tieJob(null));
    on('#eb-send', () => app.ebSend(true));
    on('#eb-open', () => app.openInEB());
    on('#eb-scope', () => app.sendScope());
    on('#eb-tax', () => { P.settings.taxRate = est.taxRate; app.commit('Tax ' + est.taxRate + '%'); });
    on('#eb-cat', () => app.showCRM && app.showCRM('products'));
    on('#eb-newer', () => { const r = last.stale; app.eb.last = null; app.open({ ...r.data, updated: r.updatedAt, cloudAt: r.updatedAt }); store.saveProject(app.project); });
    on('#eb-mine', () => { app.project.cloudAt = last.stale.updatedAt; store.saveProject(app.project); app.eb.last = null; app.ebSend(true); });
    return box;
  };
  function paint() { if (app.view === 'estimate' && !app.customer) { const old = document.getElementById('eb-panel'); if (old) old.replaceWith(app.ebPanel(app.takeoff || app.takeoffNow())); } }
  app.ebPaint = paint;

  // the CRM tells us when its prices or the estimate changed
  try { const B = bridge(); if (B && B.on) B.on('estimate', (d) => { if (d && app.project && d.planId === app.project.id) { app.eb.last = { est: d.est }; paint(); } }); } catch (e) { /* ignore */ }

  /* patch PLANLATE: the plan on the screen is on no job (the list of jobs did not load, the job is not in it, or it is an older plan or a file): one quiet line and the choice */
  const lineOff = () => { const b = document.getElementById('job-line'); if (b) b.remove(); };
  function jobLine(from) {
    lineOff(); const at = document.getElementById('levels'); if (!at) return; const b = document.createElement('div'); b.id = 'job-line'; b.setAttribute('role', 'status'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 12px';
    const s = document.createElement('span'); s.textContent = 'This plan is not on a job yet.' + (app.project.client || app.project.wasJob ? ' ' + SAY : ''); const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Put it on a job'); sel.style.cssText = 'min-height:40px;max-width:100%';
    let jobs = []; const fill = l => { jobs = [from].concat((l || []).filter(j => String(j.id) !== from.id)); sel.textContent = ''; [['', 'Pick the job…']].concat(jobs.slice(0, 800).map((j, i) => [String(i), i ? j.name + (j.client ? ', ' + j.client : '') + (j.kind === 'lead' ? ' (lead)' : '') : from.name || 'The job you came from'])).forEach(([v, n]) => sel.append(new Option(n, v))); };
    fill([]); const get = () => { if (jobs.length < 2) app.ebJobs().then(l => { if (l && l.length && !sel.value) { const mine = l.find(j => String(j.id) === from.id); if (mine) from = { ...mine, id: String(mine.id) }; fill(l); } }).catch(() => {}); }; sel.onfocus = get;
    sel.onchange = () => { const j = jobs[+sel.value]; if (sel.value === '' || !j) return; lineOff(); app.tieJob(j); }; b.append(s, sel); at.parentNode.insertBefore(b, at); get();
  }
  { const open0 = app.open; app.open = function () { lineOff(); return open0.apply(this, arguments); }; }

  /* patch PLANLATE: before 12/24 a late answer could put an empty plan over the one a person had just started; that one stayed in this browser without a job.
     When the job's plan is empty and such a drawing (started in the ten minutes before it) is here, one line offers it. Never by itself */
  const bare = p => !(p.levels || []).some(L => (L.walls || []).length || (L.rooms || []).length || (L.items || []).length), NO = 'pb.late.no', nos = () => { try { return JSON.parse(localStorage.getItem(NO) || '[]'); } catch (e) { return []; } };
  const lateOff = () => { const b = document.getElementById('late-plan'); if (b) b.remove(); };
  /* a small picture of a plan that is not open: its rooms and walls */
  const mini = p => {
    const c = document.createElement('canvas'), W = 132, H = 84, k = Math.min(2, window.devicePixelRatio || 1), x = c.getContext('2d'); c.width = W * k; c.height = H * k; c.style.cssText = `width:${W}px;height:${H}px;background:#fff;border-radius:6px;flex:none`; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The drawing');
    const L = p.levels.find(l => (l.walls || []).length || (l.rooms || []).length) || p.levels.find(l => (l.items || []).length); if (!L) return c; const pts = [].concat(...(L.walls || []).map(q => [q.a, q.b]), ...(L.rooms || []).map(r => r.points), (L.items || []).map(i => ({ x: i.x, y: i.y }))).filter(q => q && isFinite(q.x) && isFinite(q.y)); if (!pts.length) return c;
    const X = pts.map(q => q.x), Y = pts.map(q => q.y), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0 || 1, h = Math.max(...Y) - y0 || 1, s = Math.min((W - 14) / w, (H - 14) / h), at = q => [(W - w * s) / 2 + (q.x - x0) * s, (H - h * s) / 2 + (q.y - y0) * s]; x.scale(k, k);
    x.fillStyle = '#e8edf0'; (L.rooms || []).forEach(r => { x.beginPath(); r.points.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...at(q))); x.closePath(); x.fill(); }); x.strokeStyle = '#20262c'; x.lineWidth = 2; x.lineCap = 'round'; (L.walls || []).forEach(q => { x.beginPath(); x.moveTo(...at(q.a)); x.lineTo(...at(q.b)); x.stroke(); });
    x.fillStyle = '#7b8794'; if (!(L.walls || []).length) (L.items || []).forEach(i => { const [u, v] = at(i); x.fillRect(u - 2, v - 2, 4, 4); }); return c;
  };
  app.lateOffer = from => {   /* one at a time, the newest first; from: there were more than one, this is the next */
    lateOff(); const P = app.project; if (LOOK || !tied() || !from && !bare(P)) return; const t0 = from || Date.parse(P.created), skip = nos();
    const L = store.listProjects().filter(x => !x.pid && x.id !== P.id && !skip.includes(x.id)).map(x => store.loadProject(x.id)).filter(p => p && !(p.crmJob && p.crmJob.pid) && !(p.wasJob && !same(p.wasJob.pid, P.crmJob.pid)) && !bare(p) && t0 - Date.parse(p.created) >= 0 && t0 - Date.parse(p.created) < 6e5).sort((a, b) => String(b.updated).localeCompare(String(a.updated)))[0], at = document.getElementById('levels'); if (!L || !at) return;
    const b = document.createElement('div'); b.id = 'late-plan'; b.setAttribute('role', 'status'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line,#8885)';
    b.append(mini(L)); const s = document.createElement('span'); s.style.cssText = 'flex:1 1 220px;max-width:460px'; s.textContent = 'A drawing from ' + new Date(L.updated).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) + ' on this device is not on a job yet. Put it on this job?'; b.append(s);
    const btn = (t, f) => { const q = document.createElement('button'); q.type = 'button'; q.className = 'btn'; q.style.minHeight = '40px'; q.textContent = t; q.onclick = f; b.append(q); };
    btn('Put it on this job', () => { const D = store.loadProject(L.id), J = app.project.crmJob, j = J && { id: J.pid, name: J.name, kind: J.kind, client: app.project.client, address: app.project.address }; lateOff(); if (!D || !J) return; if (D.name === 'New plan') D.name = app.project.name || D.name; app.open(D); app.tieJob(j); app.lateOffer(t0); });   /* tieJob: another customer's drawing makes a new plan */
    btn('No', () => { try { localStorage.setItem(NO, JSON.stringify(nos().concat([L.id]).slice(-200))); } catch (e) { /* storage blocked */ lateOff(); return; } app.lateOffer(from); });   /* the drawing itself stays in Projects */
    at.parentNode.insertBefore(b, at);
  };
  /* he drew on the plan that was showing while the job was looked up: his drawing stays on the screen and the line asks. A new plan started meanwhile goes on the job */
  let asking = null; const tieTo = (p, j) => { p.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; p.client = j.client || ''; p.address = j.address || ''; return p; };
  /* he started two: the first one, with something drawn, goes on the job as well */
  const tieFirst = j => { (app.tieAll || []).filter(id => !app.project || id !== app.project.id).forEach(id => { const p = store.loadProject(id); if (p && !(p.crmJob && p.crmJob.pid) && !bare(p)) store.saveProject(others(p, j) ? app.planFor(p, j) : tieTo(p, j)); }); app.tieAll = []; };
  const askDrew = (j, wasBare, show) => {
    lateOff(); const at = document.getElementById('levels'), P = app.project, other = tied(); if (!at) { show(); return; } asking = j; app.jobSoon = true;
    const b = document.createElement('div'); b.id = 'late-plan'; b.setAttribute('role', 'status'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line,#8885)'; const s = document.createElement('span'); s.style.cssText = 'flex:1 1 220px;max-width:460px';
    s.textContent = other ? 'What you just drew is on the plan of ' + (P.crmJob.name || 'another job') + (j.name ? ', not on ' + j.name : '') + '.' : 'What you just drew is not on a job yet.' + (j.name ? ' You opened ' + j.name + '.' : ''); b.append(mini(P), s);
    const btn = (t, f) => { const q = document.createElement('button'); q.type = 'button'; q.className = 'btn'; q.style.minHeight = '40px'; q.textContent = t; q.onclick = f; b.append(q); }, end = () => { asking = null; app.jobSoon = false; lateOff(); };
    if (!other) btn('Put it on this job', () => { end(); const N = app.project; N.client = N.client || j.client || ''; N.address = N.address || j.address || ''; app.tieJob(j); });
    else if (wasBare) btn('Put a copy on this job', () => { app.save(); end(); const O = JSON.parse(JSON.stringify(app.project)), N = newProject(j.name || 'Plan', O.type);   /* a new plan with only what he drew: never the other customer's claim, notes, lines, prices or estimate */
      ['levels', 'roofs', 'attic', 'roomKind', 'looks'].forEach(k => { if (O[k]) N[k] = O[k]; }); Object.keys(O.settings || {}).forEach(k => { if (!/^(taxRate|overheadPct|profitPct|pricing|xmActivity|estimateLayout|sysRates)$/.test(k)) N.settings[k] = O.settings[k]; }); app.open(tieTo(N, j)); app.save(); app.ebSend(true); });
    btn('Open the job’s plan', () => { app.save(); end(); show(); }); btn('Stay on this one', end); at.parentNode.insertBefore(b, at);
  };
  { const open0 = app.open; app.open = function (p) { if (asking) { const j = asking; asking = null; app.jobSoon = false; if (p && p.id === app.tieLate && !(p.crmJob && p.crmJob.pid)) tieTo(p, j); } lateOff(); return open0.apply(this, arguments); }; }

  // ---- opened from the CRM: ?job=<id> (&kind=lead) or ?plan=<id> ----
  (async () => {
    let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    // ?plan=<address of a plan set> / bp:<id> (the CRM's 📐 Plan sets → Open in PlanBuilder) is a FILE, read by js/planurl.js:
    // it is not a plan id. The job it came from (&job=) still ties the plan: the set is read into that job's plan.
    const pArg = q.get('plan') || '', planId = /^(bp:|https?:|\/)/i.test(pArg) ? '' : pArg, job = q.get('job') || (() => { try { return window.frameElement && window.frameElement.getAttribute('data-pid'); } catch (e) { return ''; } })();
    if (LOOK) {   // patch PHONELIGHT: the newest drawn plan of this job, 3D only; nothing is started, saved or sent
      const drawn = p => !!p && (p.levels || []).some(L => (L.walls || []).length || (L.rooms || []).length);
      const cloud = (await app.ebPlans()).filter(r => r && !r.archived && (planId ? r.id === planId : r.pid === job) && drawn(r.data)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      const mine = cloud ? null : store.listProjects().map(x => store.loadProject(x.id)).find(p => p && (planId ? p.id === planId : p.crmJob && p.crmJob.pid === job) && drawn(p));
      if (!cloud && !mine) { lookSay('No 3D is built for this one yet. It is built on the computer.'); return; }
      app.open(cloud ? { ...cloud.data, updated: cloud.updatedAt, cloudAt: cloud.updatedAt } : mine);
      await lookApp(app); return;
    }
    if (planId) {
      const local = store.loadProject(planId);
      const cloud = (await app.ebPlans()).find(r => r && r.id === planId);
      if (cloud) app.openCloudPlan(cloud); else if (local) app.open(local);
      if (q.get('view') === 'estimate' && app.setView) app.setView('estimate');
      if (q.get('send') && app.sendStep) { try { history.replaceState(null, '', location.pathname + '?plan=' + encodeURIComponent(planId) + (job ? '&job=' + encodeURIComponent(job) : '')); } catch (e) { /* the address stays */ } app.sendStep.open(); }   /* patch PBSIMPLE: “Send to customer” on the job's 3D design */
      const ch = q.get('choice'); if (ch && job && app.useCustomerChoice) { try { history.replaceState(null, '', location.pathname + '?plan=' + encodeURIComponent(planId) + '&job=' + encodeURIComponent(job)); } catch (e) { /* the address stays */ } await app.useCustomerChoice(planId, job, ch); }   /* patch ROOMDESIGN: "Use these choices"; a reload does not do it twice */
      return;
    }
    if (!job) return;
    /* patch PLANLATE: on a slow signal the job's answer can come after somebody opened or started another plan. That one stays on the screen, and a new
       one gets the job (without it the plan would only be in this browser, never on the job or in the cloud). By id: Undo makes a new copy of the same plan */
    const was = app.project && app.project.id, drawing = () => JSON.stringify([app.project.levels, app.project.roofs]), before = app.project ? drawing() : '', wasBare = !!app.project && bare(app.project) && !(app.project.levels || []).some(L => L.underlay);   /* with a plan sheet under it, it is that customer's house */
    const moved = async () => {
      const N = app.project; if (!N || N.id === was) return false; app.jobSoon = false;
      if (!(N.crmJob && N.crmJob.pid)) {   /* a plan on another job stays there */
        const j = (await app.ebJobs()).find(x => String(x.id) === String(job)), P = app.project; if (!P || P.id !== N.id || (P.crmJob && P.crmJob.pid)) return true;
        if (j) tieFirst(j); if (j && N.id === app.tieLate) { P.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; P.client = P.client || j.client || ''; P.address = P.address || j.address || ''; app.save(); }
        else jobLine(j ? { ...j, id: String(j.id) } : { id: String(job), name: q.get('name') || '', kind: q.get('kind') || 'job' });   /* no list of jobs, or an older plan or a file he opened: he says where it goes */
      }
      return true;
    };
    const ids = app.jobIds(job), of = pid => ids.includes(String(pid || ''));
    if (app.project && app.project.crmJob && of(app.project.crmJob.pid)) { app.toJob(job); app.lateOffer(); return; }
    const mine = store.listProjects().map(x => store.loadProject(x.id)).find(p => p && p.crmJob && of(p.crmJob.pid));
    if (mine) { app.open(mine); app.toJob(job); app.lateOffer(); return; }
    app.jobSoon = true; const cloud = (await app.ebPlans()).filter(r => r && of(r.pid)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0]; if (await moved()) return;
    const show = () => { if (cloud) { app.openCloudPlan(cloud); app.toJob(job); app.lateOffer(); return; } app.open(P, true); };
    if (cloud && drawing() === before) { app.jobSoon = false; show(); return; }
    const jobs = await app.ebJobs().catch(() => []); if (await moved()) return; app.jobSoon = false; const j = jobs.find(x => x.id === job) || { id: job, name: q.get('name') || job, kind: q.get('kind') || 'job' };
    const P = newProject(j.name || 'Plan', 'custom'); P.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; P.client = j.client || ''; P.address = j.address || '';
    if (drawing() !== before) { askDrew(j, wasBare, show); return; }
    show();
    app.toast(`New plan for ${j.name || job}. Its estimate goes into the Estimate Builder on that job.`, 6000);
  })();

  loadOnline().then(() => { app.online = true; });
  app.onlineFor = p => onlineFor(p);
  app.onlineLabel = onlineLabel;
}
