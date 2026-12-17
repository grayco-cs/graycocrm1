/* __GC_PATCH_QUICKEST__ — 📐 QUICK ESTIMATE: the basic estimate form (owner 12/9).
   "I want that button very basic. The template and us editing it and saving and that's it. I do not want that difficult commercial
   estimate builder. The app is so it's easy for basic information to be in. This is the type of easy I need for PMs to enter estimates."
   + "We want our template" — the paper is GrayCo's OWN proposal (the office's: window._gcBuildGrayCoProposal, patch ESTIN's
   proposalHtml + the PORTALTPL proposal templates "GrayCo — Roofing / Residential / Commercial …" + PROPTERMS' notes, exclusions,
   payment terms and signature lines). Nothing new is worded on the paper except what the person types.
   • Who / where: on a PHONE every estimating role (PM / APM, estimator, office, admin, owner — by role, never by name) gets this form
     from every 📐 New estimate / 📐 Estimate door (FIELDDOCS tile + job row, the Field job tool, a lead's 📐 Estimate, PMFIELD's Quick
     estimate) — instead of the full Estimate Builder. On the DESK the builder stays; Estimates has "⚡ Quick estimate" beside it.
   • The form (light, big touch targets, fits 375 px, nothing heavy on open):
       Job or lead (the person's own, by the role scope) — or a new customer's name + address;
       Template = a scope starter by trade (Roofing, Painting, Drywall, Roofing + paint / drywall, Blank, the Templates tab's saved
       estimate templates — descriptions only, never their prices — and the ones an owner / admin adds; owners / admins edit them here,
       gc_kv "gc_quickest_tpls") + the proposal paper (GrayCo's templates, the job's own one picked as the builder picks it);
       Overview = the paper's Project / Location / Submitted to / Scope lines;
       one section per trade: its lines (tap to edit, "__" = a number typed in place, ＋ add, ↑ ↓ move, ✕ remove) and ITS PRICE —
       typed by the person, never filled, suggested or computed by the CRM (an empty price prints a blank line);
       Project exclusions (the paper's own section), payment terms (PROPTERMS' list + final payment on completion), deposit.
   • 💾 Save = a normal CRM estimate on that job / lead (the builder's fields: one line per trade at the typed price, scope, payTerms,
     propTerms, proposalTemplate; the form itself in est.quick), held (estinHold) — nothing made or sent by itself. "Saved ✓" once it
     is on this device's list; the app's own sync sends it on (a phone without signal: "Saved ✓ on this phone").
   • 👁 Preview / PDF = the office's proposal for this estimate (the same function the office's Send uses), Print / Save as PDF and
     ⬇ Word (.doc, the proposal's own Word copy).
   • 📤 Send = every trade priced ("Add a price first"), saved, then patch ESTIN's one door: the proposal PDF on the job + ONE item on
     ✅ Approvals ("📨 Put proposal in customer portal + send"); nothing reaches the customer until it is approved. Data-entry mode on:
     nothing is made — it says so.
   No pop-up dialogs, no timers that reach the cloud (one read of the templates when the form opens). Kill switch (this device):
   localStorage gc_quickest_off = "1".
   API: window._gcQuickEst = { want(), open(ctx), close(), build(), starters(), state(), html(est) } */
(function(){
'use strict';
if (window.__GC_PATCH_QUICKEST__) return; window.__GC_PATCH_QUICKEST__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function fmt(n){ return r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function warn(e){ try { console.warn('[GC QUICKEST]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function clone(o){ try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
var SRC = 'quick', KEY = 'gc_quickest_tpls', LSK = 'gc_quickest_tpls_v1', BL = '__';
var S = { cur: null, saves: 0, sends: [], saved: null, loaded: false, edit: null, msg: null };

/* ── who / where ── */
function role(){ try { return W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function isAdm(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function canEst(){ return isAdm() || /estimat|admin|office|owner|project\s*manager|\bapm\b|assistant\s*p/i.test(role()); }
function canEditTpl(){ return isAdm() || /\bowner|\badmin/i.test(role()); }
function phone(){ try { if (W._gcDevice && typeof W._gcDevice.phone === 'function' && W._gcDevice.phone()) return true; } catch (e) {} var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
function off(){ try { return localStorage.getItem('gc_quickest_off') === '1'; } catch (e) { return false; } }
function want(){ try { return !off() && phone() && canEst(); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meName(){ var m = myEmail(), u = m ? arr(C().users).filter(function(x){ return low(x.email) === m; })[0] : null; return u ? s(u.name) : m; }
function paused(){ try { var st = W._gcPause && W._gcPause.state && W._gcPause.state(); return !!(st && st.paused); } catch (e) { return false; } }

/* ── the CRM's lists ── */
function projects(){ return arr(C().projects); }
function proj(pid){ pid = s(pid); if (!pid) return null; return projects().filter(function(p){ return s(p.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
function leads(){ return arr(C().leads); }
function leadById(id){ id = s(id); return id ? leads().filter(function(l){ return s(l.id) === id; })[0] || null : null; }
function ests(){ var e = W._gcEstimatesState; if (!Array.isArray(e) || !e.length) e = C().estimates; return arr(e); }
function estById(id){ id = s(id); return ests().filter(function(e){ return s(e.id) === id; })[0] || null; }
function dead(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || /lost|cancel|dead|closed|complete/i.test(s(p.status)); }
function myJobs(){
  var L = projects().filter(function(p){ return !dead(p); });
  try { if (typeof W._gcProjScope === 'function' && !(W._gcProjSeesAll && W._gcProjSeesAll())) L = arr(W._gcProjScope(L)); } catch (e) {}
  return L.slice().sort(function(a, b){ return s(b.updatedAt || b.createdAt) < s(a.updatedAt || a.createdAt) ? -1 : 1; }).slice(0, 80);
}
function myLeads(){
  var me = low(meName()), m = myEmail(), all = isAdm() || /office|owner|admin|estimat/i.test(role());
  return leads().filter(function(l){ return l.deleted !== true && l.archived !== true && !s(l.projectId) && !/lost|dead|won|convert|closed|junk|spam/i.test(s(l.status || l.stage)) &&
    (all || [l.pm, l.estimator, l.assignedTo, l.owner].some(function(v){ return low(v) === me || (m && low(v) === m); })); }).slice(0, 60);
}
/* the job's quick draft (newest, not sent yet) — opening the form on the job again resumes it */
function draftOf(pid){
  pid = s(pid); if (!pid) return null;
  return ests().filter(function(e){ return s(e.pid) === pid && s(e.source) === SRC && e.quick && e.deleted !== true && e.estinHold === true && !/won|signed|accept|lost|declin|dead|void|cancel/i.test(s(e.status)); })
    .sort(function(a, b){ return s(b.savedAt) < s(a.savedAt) ? -1 : 1; })[0] || null;
}

/* ── the scope starters (by trade) — descriptions only, no prices; owners / admins edit them ── */
var ROOF = ['Tear off and haul away __ squares of existing roofing (__ layers).', 'Synthetic underlayment over the whole roof deck.',
  'Ice & water shield at valleys, walls and roof penetrations.', 'Starter strip at all eaves and rakes.', 'Install __ squares of architectural shingles — brand / color: chosen by the owner.',
  'New drip edge, __ LF.', 'New ridge cap, __ LF.', 'Replace pipe boots / roof jacks.', 'Haul off all roofing debris; magnet sweep the yard and driveway.'];
var PAINT = ['Paint walls, __ SF (__ coats).', 'Paint ceilings, __ SF.', 'Prime repaired and stained areas before painting.', 'Cover floors and furniture; clean up daily.'];
var DRY = ['Cut out and replace damaged drywall, __ SF.', 'Tape, mud and finish to match the existing texture.', 'Haul away drywall debris.'];
var BUILT = [
  { id: 'q-roof', name: 'Roofing', paper: 'grayco-roofing', sections: [{ trade: 'Roofing', lines: ROOF }] },
  { id: 'q-paint', name: 'Painting', sections: [{ trade: 'Painting', lines: PAINT }] },
  { id: 'q-drywall', name: 'Drywall', sections: [{ trade: 'Drywall', lines: DRY }] },
  { id: 'q-roofpd', name: 'Roofing + paint / drywall', paper: 'grayco-roofing', sections: [{ trade: 'Roofing', lines: ROOF }, { trade: 'Painting / drywall', lines: DRY.slice(0, 2).concat(PAINT.slice(0, 3)) }] },
  { id: 'q-blank', name: 'Blank', sections: [{ trade: 'Scope of work', lines: [''] }] }
];
function lsGet(){ try { return JSON.parse(localStorage.getItem(LSK) || 'null'); } catch (e) { return null; } }
function lsSet(v){ try { localStorage.setItem(LSK, JSON.stringify(v)); } catch (e) {} }
function savedList(){ var v = S.saved || lsGet(); return v && Array.isArray(v.list) ? v.list.filter(function(x){ return x && s(x.id); }) : []; }
function tplTab(){   /* the Templates tab's saved estimate templates: their line descriptions by category (never their prices) */
  return ests().filter(function(e){ return e.isTemplate === true && e.deleted !== true; }).slice(0, 20).map(function(e){
    var by = {}, order = [];
    var put = function(cat, d){ d = s(d); if (!d) return; cat = s(cat) || 'Scope of work'; if (!by[cat]) { by[cat] = []; order.push(cat); } if (by[cat].indexOf(d) < 0 && by[cat].length < 25) by[cat].push(d); };
    arr(e.lines).forEach(function(l){ put(l.cat, l.desc); }); arr(e.mats).forEach(function(m){ put(m.cat, m.name || m.desc); }); arr(e.labor).forEach(function(m){ put(m.cat || 'Labor', m.desc); });
    return { id: 'tt-' + s(e.id), name: s(e.name) || 'Template', from: 'templates tab', sections: order.map(function(c){ return { trade: c, lines: by[c] }; }) };
  }).filter(function(t){ return t.sections.length; });
}
function starters(){
  var sv = savedList(), byId = {}; sv.forEach(function(x){ byId[x.id] = x; });
  var out = BUILT.map(function(b){ var o = byId[b.id]; return o ? Object.assign({}, b, o, { builtin: true, edited: true }) : Object.assign({ builtin: true }, b); });
  sv.forEach(function(x){ if (!BUILT.some(function(b){ return b.id === x.id; })) out.push(Object.assign({ custom: true }, x)); });
  return out.filter(function(t){ return t.hidden !== true; }).concat(tplTab());
}
function starter(id){ return starters().filter(function(t){ return t.id === id; })[0] || null; }
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || '').replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: '', k: '' }; } }
function kvRead(key){
  var c = creds(); if (!c.u || !c.k) return Promise.resolve(null);
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows) || !rows[0]) return null; var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; });
}
function manual(why){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function kvWrite(key, value){
  var c = creds(); if (!c.u || !c.k) return Promise.resolve(false);
  manual('quick estimate templates');
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
function loadSaved(){
  if (S.loaded) return Promise.resolve(S.saved); S.loaded = true;
  return kvRead(KEY).then(function(v){ if (v && typeof v === 'object' && Array.isArray(v.list)) { S.saved = v; lsSet(v); } return S.saved; }, function(){ S.loaded = false; return null; });
}

/* ── the proposal paper: GrayCo's templates (patch PORTALTPL), the job's own one as the builder picks it ── */
function papers(){
  var L = []; try { L = W._gcEstTpl && W._gcEstTpl.list ? arr(W._gcEstTpl.list()) : []; } catch (e) { warn(e); }
  return L.map(function(t){ return { id: s(t.id), name: s(t.name) || 'Template' }; }).filter(function(x){ return x.id; }).concat([{ id: 'std', name: 'GrayCo standard proposal' }]);
}
function paperFor(pid, st){
  var ids = papers().map(function(p){ return p.id; }), want0 = st && st.paper;
  try { var t = W._gcEstTpl && W._gcEstTpl.forEst ? W._gcEstTpl.forEst({ pid: pid, estimator: meName(), pm: meName(), by: meName(), createdAt: nowIso(), firstSavedAt: nowIso() }) : null; if (t && t.id && ids.indexOf(s(t.id)) >= 0 && !(want0 && /roof/i.test(want0) && !/roof/i.test(s(t.id)))) return s(t.id); } catch (e) { warn(e); }
  if (want0 && ids.indexOf(want0) >= 0) return want0;
  return ids.length > 1 ? ids[0] : 'std';
}

/* ── payment terms (patch PROPTERMS' list) ── */
function payList(){ var P = W._gcPropTerms, L = P && Array.isArray(P.PAY) ? P.PAY : [['receipt', 'Due on receipt', 0], ['net10', 'Net 10', 10], ['net15', 'Net 15', 15], ['net30', 'Net 30', 30], ['net45', 'Net 45', 45]]; return L.filter(function(x){ return x[0] !== 'custom'; }); }
function payLabel(k, d){ if (k === 'receipt') return 'Due on receipt'; var x = payList().filter(function(p){ return p[0] === k; })[0]; return x ? x[1] : 'Net ' + d; }
function payStart(pid, paper){
  try { var m = W._gcPropTerms && W._gcPropTerms.myPref ? W._gcPropTerms.myPref() : null; if (m && m.pay && m.pay !== 'custom' && m.terms !== 'oncomp' /* patch PAYTERMS2: a pay-on-completion default is not a draw's terms */) return { key: s(m.pay), days: num(m.days), final: s(m.final) }; } catch (e) {}
  try { var o = W._gcPropTerms.payOf({ pid: pid, proposalTemplate: paper, payTerms: null }, paper); return { key: s(o.key) || 'net30', days: num(o.days), final: '' }; } catch (e) { return { key: 'net30', days: 30, final: '' }; }
}

/* patch PAYTERMS2 (owner 12/17): "📅 Draw schedule | ✅ Pay on completion", due in 15 | 30 days (15 unless the PM's default says 30) */
function qCanOnComp(){ try { return !!(W._gcPropTerms && W._gcPropTerms.canOnComp && W._gcPropTerms.canOnComp()); } catch (e) { return false; } }
function qOnComp(st, due){ st.terms = 'oncomp'; st.due = num(due) === 30 ? 30 : 15; st.pay = { key: 'net' + st.due, days: st.due, final: 'completion', mode: 'oncomp' }; }
function qTermsStart(st){ var m = null; try { m = W._gcPropTerms.myPref(); } catch (e) {} st.due = m && num(m.due) === 30 ? 30 : 15; st.terms = 'draw'; if (m && m.terms === 'oncomp' && qCanOnComp()) qOnComp(st, st.due); }
function qTermsCtl(st){
  if (!qCanOnComp()) return '';
  var oc = st.terms === 'oncomp', du = num(st.due) === 30 ? 30 : 15;
  return '<div class="gcpt2-terms" data-qe-terms2 role="group" aria-label="Payment terms"><button type="button" data-qe="terms" data-v="draw" aria-pressed="' + !oc + '">📅 Draw schedule</button><button type="button" data-qe="terms" data-v="oncomp" aria-pressed="' + oc + '">✅ Pay on completion</button></div>' +
    (oc ? '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Due in:</span><button type="button" data-qe="due" data-v="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-qe="due" data-v="30" aria-pressed="' + (du === 30) + '">30 days</button></div>' +
      '<div class="gcpt2-note" data-qe-ocnote>Payment in full when the job is complete — one final invoice, due ' + du + ' days after completion. No draws, no retainage.</div>' : '') +
    '<button type="button" class="gcpt2-my" data-pt2-open>⚙ My default payment terms</button>';
}

/* ── a scope line: text with "__" number blanks ── */
function blanks(t){ return s(t).split(BL).length - 1; }
function lineText(l){ var parts = String(l && l.t || '').split(BL), v = (l && l.v) || []; return parts.map(function(p, i){ return p + (i < parts.length - 1 ? (s(v[i]) || '____') : ''); }).join('').replace(/\s+/g, ' ').trim(); }
function priceOf(sec){ var t = s(sec && sec.price); if (t === '') return null; var n = num(t); return n > 0 ? r2(n) : null; }
function secOf(t){ return { trade: s(t.trade) || 'Scope of work', price: '', lines: arr(t.lines.map(function(x){ return { t: typeof x === 'string' ? x : s(x && x.t), v: [] }; })) }; }
function trades(L){ return arr(L).map(function(x){ return s(x.trade); }).filter(function(t){ return t && !/^scope of work$/i.test(t); }).join(' / '); }
function autoScope(){ var st = S.cur; if (!st || st.overview._scEdited) return; st.overview.scope = trades(st.sections); var x = D.getElementById('gc-qe-sc'); if (x) x.value = st.overview.scope; }   /* the short scope line follows the trades until the person types it */
function fresh(ctx){
  var p = proj(ctx.pid), lead = !p && ctx.leadId ? leadById(ctx.leadId) : null;
  var jt = [p && p.type, p && p.jobType, p && p.name, lead && lead.type, lead && lead.service].map(s).join(' ');
  var guess = /roof|shingle/i.test(jt) ? (/paint|drywall|sheetrock/i.test(jt) ? 'q-roofpd' : 'q-roof') : /paint/i.test(jt) ? 'q-paint' : /drywall|sheetrock/i.test(jt) ? 'q-drywall' : 'q-blank';   /* the job's type picks the starter; the person can change it */
  var stx = starter(ctx.starter || guess) || starter('q-blank') || BUILT[BUILT.length - 1];
  var st = { id: '', pid: p ? s(p.id) : '', leadId: s(lead && lead.id), nc: { name: '', address: '' }, starter: stx.id, paper: '', dirty: false,
    overview: { project: s(p && p.name) || s(lead && (lead.name || lead.client)), location: s(p && (p.address || p.jobAddress)) || s(lead && lead.address), to: s(p && p.client) || s(lead && (lead.client || lead.contact || lead.name)), scope: '' },
    sections: stx.sections.map(secOf), exc: '', deposit: '', pay: null, editing: {}, sched: null };   /* patch PAYTERMS: sched null = the template's default schedule */
  st.overview.scope = trades(st.sections);
  st.paper = paperFor(st.pid, { paper: stx.paper }); st.pay = payStart(st.pid, st.paper);
  try { if (st.pay && !st.pay.final && W._gcPropTerms.state({ pid: st.pid, proposalTemplate: st.paper || 'std', jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type), lines: [], totalCharge: 0 }).plan.key !== 'c1040') st.pay.final = 'completion'; } catch (e) {}   /* patch ESTPAYFIX: the new schedules end at completion */
  try { qCustPay(st); } catch (e) {}   /* patch ESTPAYFIX: commercial — the customer's terms on file (or Net 30) */
  try { qTermsStart(st); } catch (e) {}   /* patch PAYTERMS2: the PM's default (pay on completion / draw schedule) */
  return st;
}
function fromEst(e){
  var q = clone(e.quick) || {};
  return { id: s(e.id), pid: s(e.pid), leadId: s(e.leadId), nc: q.nc || { name: '', address: '' }, starter: s(q.starter), paper: s(e.proposalTemplate) || 'std', dirty: false,
    overview: Object.assign({ project: s(e.name), location: s(e.address), to: s(e.client), scope: s(e.scopeSummary) }, q.overview || {}),
    sections: arr(q.sections).map(function(x){ return { trade: s(x.trade), price: s(x.price), lines: arr(x.lines).map(function(l){ var o = { t: s(l.t), v: Array.isArray(l.v) ? l.v.map(s) : [] }; if (l.x && typeof l.x === 'object') o.x = clone(l.x); return o; }) }; }),   /* patch ESTANY */
    terms: e.drawPlan && s(e.drawPlan.key) === 'oncomp' ? 'oncomp' : 'draw', due: num(e.payTerms && e.payTerms.days) === 30 ? 30 : 15,   /* patch PAYTERMS2 */
    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {}, review: q.review && typeof q.review === 'object' ? q.review : null,   /* patch ESTANY */
    sched: e.drawPlan && (e.drawPlan._fe || e.drawPlan.auto !== true) && Array.isArray(e.drawPlan.rows) && e.drawPlan.rows.length ? clone(e.drawPlan.rows) : null };   /* patch ESTPAYFIX: a saved schedule is kept; one never changed (auto) follows the total */   /* patch PAYTERMS */
}
/* patch PAYTERMS: the payment schedule — the template's default for this paper / job (PROPTERMS' plan), or the person's own rows */
/* patch ESTPAYFIX: the customer's own terms (customers[].gcInfo.payTerms — what 💳 invoices read), for commercial / GC jobs */
function custRec(st){ var p = proj(st.pid), name = low(s(p && p.client) || s(st.overview && st.overview.to)); if (!name) return null; return arr((W._crm || {}).customers).filter(function(c){ return c && low(c.name) === name; })[0] || null; }
function custNet(st){ var c = custRec(st), m = /net\s*(\d+)/i.exec(s(c && c.gcInfo && c.gcInfo.payTerms)); return m ? Math.max(0, Math.min(120, +m[1])) : 0; }
function saveCustTerms(st, d){ var c = custRec(st); if (!c) return false; var id = s(c.id), nm = low(c.name);
  var L = arr((W._crm || {}).customers).map(function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; });
  var up = function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; };   /* like every customer save: the screen, this device, the cloud */
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} try { if (W._setCustomers) W._setCustomers(function(prev){ return Array.isArray(prev) ? prev.map(up) : L; }); } catch (e) { warn(e); } try { if (W._crm) W._crm.customers = L; } catch (e) {}
  try { if (W.idbSet) W.idbSet('customers', L); } catch (e) {} try { var f = W._supaUpsertNow || W._supaUpsert; if (f) f('customers', L); } catch (e) { warn(e); } return true; }
function qKindOf(st){ try { var p = proj(st.pid); return s(W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview && st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: 0 }).plan.kindP); } catch (e) { return ''; } }
function qKind(){ return S.cur ? qKindOf(S.cur) : ''; }
function qCustPay(st){ if (qKindOf(st) !== 'com') return; var n = custNet(st) || 30; st.pay = { key: 'net' + n, days: n, final: '', by: 'cust' }; }
function qTermsHtml(st){ var c = custRec(st), on = custNet(st), d = Math.round(num(st.pay && st.pay.days)) || on || 30;
  return '<div data-qe-terms style="margin:10px 0 0;padding:10px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff"><label for="gc-qe-ct" style="margin:0">Terms: Net ' + d + (on ? ' (' + esc(c.name) + '’s terms)' : ' (set the customer’s terms)') + '</label>' +
    '<select id="gc-qe-ct" data-qe-f="cterms">' + [15, 30].map(function(n){ return '<option value="' + n + '"' + (n === d ? ' selected' : '') + '>Net ' + n + '</option>'; }).join('') + (d !== 15 && d !== 30 ? '<option value="' + d + '" selected>Net ' + d + '</option>' : '') + '</select>' +
    '<small style="display:block;margin-top:4px;color:#4b5563;font-size:12.5px">Each payment is due Net ' + d + ' from its milestone invoice; the last 10% is always Net 30 after completion.' + (c ? (on ? '' : ' Your pick is saved to ' + esc(c.name) + '’s record for their next job.') : ' No customer record yet — this estimate only.') + '</small></div>'; }
function qTotal(st){ return r2(st.sections.reduce(function(a, x){ var p = priceOf(x); return a + (p || 0); }, 0)); }
function qPlan(){
  if (S.cur && S.cur.terms === 'oncomp') return { key: 'oncomp', rows: null, total: qTotal(S.cur), tplKey: S.cur.paper, start: null, kind: '' };   /* patch PAYTERMS2: one final invoice, no schedule */
  var st = S.cur, total = qTotal(st), key = 'dep5050', rows = null, p = proj(st.pid), start = null, kind = '';
  try { var pl = W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: total }).plan; key = pl.key; rows = pl.rows || null; start = pl.start || null; kind = pl.kindP || ''; } catch (e) { warn(e); }
  if (rows && st.sched) rows = st.sched;
  try { if (rows && W._gcPayTerms && W._gcPayTerms.finalOnDone) rows = W._gcPayTerms.finalOnDone(rows, kind !== 'com' && !!(st.pay && st.pay.final === 'completion'), key, st.paper || 'std'); } catch (e) { warn(e); }   /* patch ESTPAYFIX: never for commercial */
  return { key: key, rows: rows, total: total, tplKey: st.paper, start: start, kind: kind };
}
function qHost(){ if (W._gcPayTerms) W._gcPayTerms.host('quick', { plan: qPlan, set: function(rows){ if (S.cur) { S.cur.sched = rows; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } }, repaint: function(){ paint(); }, reset: function(){ if (S.cur) { S.cur.sched = null; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } } }); }   /* patch ESTPAYFIX: ↺ = follow the default again */
function qSchedHtml(){ if (!W._gcPayTerms) return ''; qHost(); var qp = qPlan(); return qp.rows ? W._gcPayTerms.editorHtml('quick', qp) : ''; }
function qSchedFollow(){ var b = D.querySelector('#gc-qe [data-qe-sched]'); if (!b || !W._gcPayTerms) return; var h = qSchedHtml(); if (h && b.innerHTML !== h) b.innerHTML = h; }   /* patch ESTPAYFIX: the amounts (and a default) follow the prices */
function qSchedWhy(){ if (!W._gcPayTerms) return ''; var qp = qPlan(); if (!qp.rows) return ''; var c = W._gcPayTerms.calc(qp.rows, qp.total); return c.ok ? '' : 'Payment schedule: ' + c.why; }

/* patch ESTANY: the "📎 From anything" box and the staff-only price notes (window._gcEstAny — tools/estany.js); never on the paper */
function qeTop(st){ try { return W._gcEstAny && W._gcEstAny.top ? String(W._gcEstAny.top(st) || '') : ''; } catch (e) { warn(e); return ''; } }
function qeTag(si, li, l){ try { return l && l.x && W._gcEstAny && W._gcEstAny.tag ? String(W._gcEstAny.tag(si, li, l) || '') : ''; } catch (e) { return ''; } }
function qeSecTag(si, sec){ try { return W._gcEstAny && W._gcEstAny.secTag ? String(W._gcEstAny.secTag(si, sec) || '') : ''; } catch (e) { return ''; } }
/* ══ the sheet ══ */
function css(){
  if (D.getElementById('gc-qe-css')) return;
  var st = D.createElement('style'); st.id = 'gc-qe-css';
  var R = '#gc-qe';
  st.textContent = R + '{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.35);display:flex;justify-content:center;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}' +
    R + ' *{box-sizing:border-box}' + R + ' .in{background:#fff;width:100%;max-width:560px;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px calc(28px + env(safe-area-inset-bottom,0px))}' +
    R + ' .hd{position:sticky;top:0;z-index:3;background:#fff;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #e5e7eb}' +
    R + ' h3{margin:0;font-size:19px}' + R + ' .job{font-size:13px;color:#4b5563;overflow-wrap:anywhere}' +
    R + ' .x{flex:0 0 48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}' +
    R + ' .sec{padding:14px 0;border-bottom:1px solid #f1f5f9}' + R + ' .h{font-weight:800;font-size:15px;margin:0 0 8px;display:flex;align-items:center;gap:8px}' +
    R + ' label{display:block;font-size:13px;font-weight:600;color:#374151;margin:10px 0 4px}' +
    R + ' input,' + R + ' select,' + R + ' textarea{width:100%;max-width:100%;min-height:48px;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}' +
    R + ' textarea{min-height:76px;resize:vertical}' + R + ' input:focus,' + R + ' select:focus,' + R + ' textarea:focus{outline:2px solid #b45309;outline-offset:1px}' +
    R + ' .chips{display:flex;flex-wrap:wrap;gap:8px}' + R + ' .chip{min-height:48px;border:1px solid #d1d5db;border-radius:24px;background:#fff;padding:8px 16px;font:600 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left}' +
    R + ' .chip[aria-pressed="true"]{border-color:#b45309;background:#fffbeb;color:#78350f}' +
    R + ' ol.ln{list-style:none;margin:0;padding:0}' + R + ' ol.ln>li{border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;margin:0 0 8px;background:#fff}' +
    R + ' .lt{display:flex;gap:8px;align-items:flex-start}' + R + ' .no{flex:0 0 auto;font-weight:800;color:#6b7280;min-width:22px;padding-top:12px}' +
    R + ' .tx{flex:1;min-width:0;line-height:2.1;overflow-wrap:anywhere;cursor:text;padding:4px 0;min-height:44px}' + R + ' .tx .w{cursor:text}' + R + ' .tx .ph{color:#9ca3af;font-style:italic}' +
    R + ' input.bl{display:inline-block;width:76px;min-height:44px;padding:6px 8px;margin:0 4px;text-align:center;font-weight:700;border-color:#b45309;background:#fffbeb;vertical-align:middle}' +
    R + ' .la{display:flex;justify-content:flex-end;gap:6px;margin-top:4px}' + R + ' .la button,' + R + ' .eb{min-width:48px;min-height:44px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#374151;font-size:17px;cursor:pointer}' +
    R + ' .la button.del{color:#b91c1c}' + R + ' .add{min-height:48px;width:100%;border:1px dashed #b45309;border-radius:12px;background:#fff;color:#92400e;font:700 15px Inter,Arial,sans-serif;cursor:pointer;margin-top:2px}' +
    R + ' .pr{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:8px;align-items:center;margin-top:12px;padding:10px 12px;border-radius:12px;background:#f9fafb;border:1px solid #e5e7eb}' +
    R + ' .pr b{font-size:15px;overflow-wrap:anywhere}' + R + ' .pr input{text-align:right;font-weight:700}' + R + ' .m{font-size:13px;color:#4b5563;margin:6px 0 0;overflow-wrap:anywhere}' +
    R + ' .ck{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:15px;font-weight:600;color:#111827;margin:10px 0 0;cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}' +   /* patch ESTPAYFIX (__GC_PATCH_ESTPAYFIX__): a switch, not a squeezed text box */
    R + ' .ck input[type=checkbox]{-webkit-appearance:none;appearance:none;position:relative;flex:0 0 52px;width:52px;max-width:52px;height:32px;min-height:32px;margin:0;padding:0;border:0;border-radius:16px;background:#d1d5db;cursor:pointer;transition:background .15s}' +
    R + ' .ck input[type=checkbox]::after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .15s}' +
    R + ' .ck input[type=checkbox]:checked{background:#15803d}' + R + ' .ck input[type=checkbox]:checked::after{left:23px}' + R + ' .ck.on{border-color:#15803d;background:#f0fdf4}' +
    R + ' .ck .ckw{flex:1;min-width:0}' + R + ' .ck small{display:block;font-weight:500;font-size:12.5px;color:#4b5563;margin-top:2px}' + R + ' .ck.on small{color:#166534}' +
    R + ' .acts{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 0 6px}' + R + ' .acts .wide{grid-column:1 / -1}' +
    R + ' .b{min-height:52px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 16px Inter,Arial,sans-serif;cursor:pointer;padding:8px 10px}' +
    R + ' .b.save{background:#b45309;border-color:#b45309;color:#fff}' + R + ' .b.send{background:#15803d;border-color:#15803d;color:#fff}' + R + ' button:disabled{opacity:.55;cursor:default}' +
    R + ' .st{display:none;font-size:15px;font-weight:600;padding:10px 12px;border-radius:12px;margin:8px 0 0;overflow-wrap:anywhere}' + R + ' .st.on{display:block}' +
    R + ' .st.ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}' + R + ' .st.warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e}' +
    R + ' .note{font-size:12.5px;color:#6b7280;line-height:1.45;margin:8px 0 0}' + R + ' .lnk{min-height:44px;border:0;background:none;color:#92400e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline;padding:6px 0;cursor:pointer;text-align:left}' +
    R + ' .tr{display:flex;gap:8px;align-items:center}' + R + ' .tr input{font-weight:800}' +
    '#gc-qe-pv{position:fixed;top:0!important;left:0!important;right:0!important;bottom:0!important;height:auto!important;z-index:2147483100;background:#f3f4f6;display:flex;flex-direction:column;font:15px Inter,-apple-system,Arial,sans-serif}' +
    '#gc-qe-pv .bar{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;background:#fff;border-bottom:1px solid #e5e7eb}' +
    '#gc-qe-pv .bar button{flex:0 0 auto;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px Inter,Arial,sans-serif;padding:8px 14px;cursor:pointer}' +
    '#gc-qe-pv iframe{flex:1 1 auto;min-height:0;width:100%;border:0;background:#fff}';
  (D.head || D.documentElement).appendChild(st);
}
function close(){ ['gc-qe', 'gc-qe-pv'].forEach(function(id){ var o = D.getElementById(id); if (o) o.remove(); }); S.cur = null; S.edit = null; }
function open(ctx){
  ctx = ctx || {}; css(); close(); wrapPaper();
  var pid = s(ctx.pid), lead = ctx.lead || leadById(ctx.leadId);
  if (!pid && lead) { var lp = proj(lead.projectId || lead.pid || lead.convertedTo || lead.jobId); if (lp) pid = s(lp.id); }
  var dr = ctx.estId ? estById(ctx.estId) : draftOf(pid);
  S.cur = dr && dr.quick ? fromEst(dr) : fresh({ pid: pid, leadId: s(lead && lead.id) });
  var o = D.createElement('div'); o.id = 'gc-qe'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'New estimate');
  o.innerHTML = '<div class="in"></div>';
  D.body.appendChild(o);
  o.addEventListener('click', onClick); o.addEventListener('input', onInput); o.addEventListener('change', onChange);
  paint();
  loadSaved().then(function(){ if (S.cur && D.getElementById('gc-qe') === o && !S.cur.dirty && !S.cur.id && S.cur.starter) { var t = starter(S.cur.starter); if (t) { S.cur.sections = t.sections.map(secOf); } } if (D.getElementById('gc-qe') === o) paint(); });
  return o;
}
function head(){
  var st = S.cur, p = proj(st.pid), l = leadById(st.leadId);
  return p ? s(p.name) + (s(p.client) && s(p.client) !== s(p.name) ? ' · ' + s(p.client) : '') : l ? s(l.name || l.client) + ' · lead' : s(st.nc.name) ? s(st.nc.name) + ' · new customer' : 'Pick the job or lead';
}
function jobSel(){
  var st = S.cur, v = st.pid ? 'p:' + st.pid : st.leadId ? 'l:' + st.leadId : st.nc.on ? 'new' : '';
  var js = myJobs(), ls = myLeads(), cur = proj(st.pid);
  if (cur && !js.some(function(j){ return s(j.id) === s(cur.id); })) js.unshift(cur);
  var cl = leadById(st.leadId); if (cl && !ls.some(function(x){ return s(x.id) === s(cl.id); })) ls.unshift(cl);
  var opt = function(val, t){ return '<option value="' + esc(val) + '"' + (val === v ? ' selected' : '') + '>' + esc(t) + '</option>'; };
  return '<select id="gc-qe-job" data-qe-f="job" aria-label="Job or lead">' + opt('', '— pick the job or lead —') +
    (js.length ? '<optgroup label="Jobs">' + js.map(function(j){ return opt('p:' + s(j.id), (s(j.name) || s(j.client) || s(j.id)) + (s(j.autoPO || j.po) ? ' · ' + s(j.autoPO || j.po) : '')); }).join('') + '</optgroup>' : '') +
    (ls.length ? '<optgroup label="Leads">' + ls.map(function(x){ return opt('l:' + s(x.id), s(x.name || x.client || x.contact || x.id) + (s(x.address) ? ' · ' + s(x.address) : '')); }).join('') + '</optgroup>' : '') +
    opt('new', '＋ New customer (type the name and address)') + '</select>';
}
function lineHtml(si, li, l){
  var ed = S.cur.editing[si + ':' + li] || !s(l.t);
  var body;
  if (ed) body = '<textarea data-qe-lt="' + si + ':' + li + '" rows="2" aria-label="Line ' + (li + 1) + ' wording" placeholder="Type the line (__ = a number you fill in)">' + esc(l.t) + '</textarea><div class="la"><button type="button" data-qe="done" data-k="' + si + ':' + li + '" aria-label="Done editing">✓</button></div>';
  else {
    var parts = String(l.t).split(BL);
    body = '<div class="tx" data-qe="edit" data-k="' + si + ':' + li + '" role="button" tabindex="0" aria-label="Edit line ' + (li + 1) + '">' + parts.map(function(pt, i){ return '<span class="w">' + esc(pt) + '</span>' + (i < parts.length - 1 ? '<input class="bl" data-qe-b="' + si + ':' + li + ':' + i + '" inputmode="decimal" aria-label="Number ' + (i + 1) + ' in line ' + (li + 1) + '" value="' + esc((l.v || [])[i] || '') + '">' : ''); }).join('') + '</div>';
  }
  return '<li data-qe-line="' + si + ':' + li + '"><div class="lt"><span class="no">' + (li + 1) + '.</span><div style="flex:1;min-width:0">' + body + '</div></div>' + qeTag(si, li, l) +   /* patch ESTANY */
    (ed ? '' : '<div class="la"><button type="button" data-qe="up" data-k="' + si + ':' + li + '" aria-label="Move up"' + (li ? '' : ' disabled') + '>↑</button><button type="button" data-qe="down" data-k="' + si + ':' + li + '" aria-label="Move down"' + (li < S.cur.sections[si].lines.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="del" data-qe="del" data-k="' + si + ':' + li + '" aria-label="Remove line">✕</button></div>') + '</li>';
}
function secHtml(sec, si){
  return '<div class="sec" data-qe-sec="' + si + '"><div class="tr"><input data-qe-tr="' + si + '" aria-label="Trade name" value="' + esc(sec.trade) + '">' + (S.cur.sections.length > 1 ? '<button type="button" class="eb" data-qe="delsec" data-k="' + si + '" aria-label="Remove this trade section">✕</button>' : '') + '</div>' +
    '<ol class="ln">' + sec.lines.map(function(l, li){ return lineHtml(si, li, l); }).join('') + '</ol>' +
    '<button type="button" class="add" data-qe="add" data-k="' + si + '">＋ Add line</button>' +
    '<div class="pr"><b>' + esc(sec.trade || 'Scope of work') + ' price</b><input data-qe-price="' + si + '" inputmode="decimal" aria-label="' + esc(sec.trade || 'Scope') + ' price" placeholder="$ type it" value="' + esc(sec.price) + '"></div>' + qeSecTag(si, sec) + '</div>';   /* patch ESTANY */
}
function paint(){
  var o = D.getElementById('gc-qe'), st = S.cur; if (!o || !st) return;
  var y = o.querySelector('.in').scrollTop, pays = payList(), ps = papers(), stx = starters();
  var opt = function(val, t, cur){ return '<option value="' + esc(val) + '"' + (val === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
  var h = '<div class="hd"><div style="flex:1;min-width:0"><h3>📐 ' + (st.id ? 'Estimate' : 'New estimate') + '</h3><div class="job" data-qe-head>' + esc(head()) + (st.id ? ' · saved' : '') + '</div></div><button type="button" class="x" data-qe="x" aria-label="Close">✕</button></div>' +
    qeTop(st) +   /* patch ESTANY: 📎 From anything */
    '<div class="sec"><div class="h">Job or lead</div>' + jobSel() +
      (st.nc.on ? '<label for="gc-qe-ncn">Customer name</label><input id="gc-qe-ncn" data-qe-f="ncname" autocomplete="off" value="' + esc(st.nc.name) + '"><label for="gc-qe-nca">Job address</label><input id="gc-qe-nca" data-qe-f="ncaddr" autocomplete="off" value="' + esc(st.nc.address) + '">' : '') + '</div>' +
    '<div class="sec"><div class="h">Template</div><div class="chips" role="radiogroup" aria-label="Template">' + stx.map(function(t){ var on = t.id === st.starter; return '<button type="button" class="chip" role="radio" data-qe-st="' + esc(t.id) + '" aria-pressed="' + on + '" aria-checked="' + on + '">' + esc(t.name) + '</button>'; }).join('') + '</div>' +
      (canEditTpl() ? '<button type="button" class="lnk" data-qe="tpledit">✏ Edit templates / ＋ add one</button>' : '') +
      '<div data-qe-tpled></div>' +
      '<label for="gc-qe-paper">Proposal paper</label><select id="gc-qe-paper" data-qe-f="paper">' + ps.map(function(p){ return opt(p.id, p.name, st.paper); }).join('') + '</select></div>' +
    '<div class="sec"><div class="h">Overview</div>' +
      '<label for="gc-qe-pj">Project</label><input id="gc-qe-pj" data-qe-o="project" autocomplete="off" value="' + esc(st.overview.project) + '">' +
      '<label for="gc-qe-lo">Location</label><input id="gc-qe-lo" data-qe-o="location" autocomplete="off" value="' + esc(st.overview.location) + '">' +
      '<label for="gc-qe-to">Submitted to</label><input id="gc-qe-to" data-qe-o="to" autocomplete="off" value="' + esc(st.overview.to) + '">' +
      '<label for="gc-qe-sc">Scope (one short line)</label><input id="gc-qe-sc" data-qe-o="scope" autocomplete="off" value="' + esc(st.overview.scope) + '"></div>' +
    '<div class="h" style="margin:14px 0 0">Scope of work</div>' +
    st.sections.map(secHtml).join('') +
    '<button type="button" class="add" data-qe="addsec" style="margin-top:12px">＋ Add a trade section</button>' +
    '<div class="sec"><div class="h">Project exclusions</div><textarea data-qe-f="exc" rows="3" aria-label="Project exclusions" placeholder="One per line (the template\'s own exclusions print too)">' + esc(st.exc) + '</textarea></div>' +
    '<div class="sec"><div class="h">Payment</div>' + qTermsCtl(st) + (st.terms === 'oncomp' ? '' : '<label for="gc-qe-pay">Payment terms</label>' /* patch PAYTERMS2 */ + '<select id="gc-qe-pay" data-qe-f="pay">' + pays.map(function(x){ return opt(x[0], x[1], st.pay && st.pay.key); }).join('') + '</select>' +
      (function(){ if (qKind() === 'com') return qTermsHtml(st); var fo = !!(st.pay && st.pay.final === 'completion'); return '<label class="ck' + (fo ? ' on' : '') + '" data-qe-ck="final"><input type="checkbox" role="switch" data-qe-f="final" aria-checked="' + fo + '"' + (fo ? ' checked' : '') + '><span class="ckw">Final payment due on completion<small>' + (fo ? 'On — the last payment is due when the job is complete' : 'Off') + '</small></span></label>'; })() +   /* patch ESTPAYFIX */
      (function(){ var sh = qSchedHtml(); return sh ? '<div data-qe-sched>' + sh + '</div>' : '<label for="gc-qe-dep">Deposit due at signing ($, optional)</label><input id="gc-qe-dep" data-qe-f="deposit" inputmode="decimal" placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '">'; })()) + '</div>' +   /* patch PAYTERMS: the schedule editor */   /* patch PAYTERMS2: hidden with pay on completion */
    '<div class="st" data-qe-st data-qe-msg role="status" aria-live="polite"></div>' +
    '<div class="acts"><button type="button" class="b save" data-qe="save">💾 Save</button><button type="button" class="b" data-qe="pv">👁 Preview / PDF</button><button type="button" class="b send wide" data-qe="send">📤 Send for approval</button></div>' +
    (S.oldOpen ? '<button type="button" class="lnk" data-qe="other">📋 Paste their text, 🖼 a screenshot or 📎 a paper instead</button>' : '') +
    '<div class="note">Saves as an estimate on the job — the office sees it under 📐 Estimates and can open it in the full builder. Prices are only what you type. 📤 Send puts the proposal on ✅ Approvals; nothing goes to the customer until it is approved.</div>';
  o.querySelector('.in').innerHTML = h;
  o.querySelector('.in').scrollTop = y;
  if (S.edit) paintEditor();
  if (S.msg) status(S.msg[0], S.msg[1]);
}
function status(t, cls){ S.msg = [t, cls]; var b = D.querySelector('#gc-qe [data-qe-msg]'); if (!b) return; b.className = 'st on ' + (cls || ''); b.textContent = t; try { b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
function unstatus(){ S.msg = null; var b = D.querySelector('#gc-qe [data-qe-msg]'); if (b) { b.className = 'st'; b.textContent = ''; } }
function key(k){ var a = String(k || '').split(':').map(function(x){ return parseInt(x, 10); }); return a; }
function touch(){ if (S.cur) { S.cur.dirty = true; } }
function onInput(ev){
  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;
  var a;
  if ((a = t.getAttribute('data-qe-b')) != null) { var k = key(a), l = st.sections[k[0]].lines[k[1]]; l.v = l.v || []; l.v[k[2]] = s(t.value); }
  else if ((a = t.getAttribute('data-qe-lt')) != null) { var k2 = key(a); st.sections[k2[0]].lines[k2[1]].t = t.value.replace(/\n+/g, ' '); }
  else if ((a = t.getAttribute('data-qe-price')) != null) { st.sections[+a].price = s(t.value); qSchedFollow(); }   /* patch ESTPAYFIX */
  else if ((a = t.getAttribute('data-qe-tr')) != null) { st.sections[+a].trade = t.value; var pb = t.closest('.sec') && t.closest('.sec').querySelector('.pr b'); if (pb) pb.textContent = (s(t.value) || 'Scope of work') + ' price'; autoScope(); }
  else if ((a = t.getAttribute('data-qe-o')) != null) { st.overview[a] = t.value; if (a === 'scope') st.overview._scEdited = true; }
  else if ((a = t.getAttribute('data-qe-f')) === 'exc') st.exc = t.value;
  else if (a === 'deposit') st.deposit = s(t.value);
  else if (a === 'ncname') { st.nc.name = t.value; if (!s(st.overview.to) || st.overview._toAuto) { st.overview.to = t.value; st.overview._toAuto = true; var x = D.getElementById('gc-qe-to'); if (x) x.value = t.value; } }
  else if (a === 'ncaddr') { st.nc.address = t.value; if (!s(st.overview.location) || st.overview._loAuto) { st.overview.location = t.value; st.overview._loAuto = true; var y = D.getElementById('gc-qe-lo'); if (y) y.value = t.value; } }
  else if (t.hasAttribute('data-qe-ed')) return;
  else return;
  touch(); if (S.msg && S.msg[1] === 'warn') unstatus();
}
function onChange(ev){
  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;
  var f = t.getAttribute('data-qe-f');
  if (f === 'job') {
    var v = s(t.value); st.pid = ''; st.leadId = ''; st.nc.on = false;
    if (/^p:/.test(v)) { st.pid = v.slice(2); var p = proj(st.pid); if (p) { st.overview.project = s(p.name) || st.overview.project; st.overview.location = s(p.address || p.jobAddress) || st.overview.location; st.overview.to = s(p.client) || st.overview.to; } st.paper = paperFor(st.pid, { paper: (starter(st.starter) || {}).paper }); }
    else if (/^l:/.test(v)) { st.leadId = v.slice(2); var l = leadById(st.leadId); if (l) { st.overview.project = s(l.name || l.client) || st.overview.project; st.overview.location = s(l.address) || st.overview.location; st.overview.to = s(l.client || l.contact || l.name) || st.overview.to; } }
    else if (v === 'new') st.nc.on = true;
    touch(); unstatus(); paint(); if (st.nc.on) { var n = D.getElementById('gc-qe-ncn'); try { n.focus(); } catch (e) {} } return;
  }
  if (f === 'paper') { st.paper = s(t.value); touch(); return; }
  if (f === 'pay') { var P = payList().filter(function(x){ return x[0] === s(t.value); })[0]; st.pay = { key: s(t.value), days: P ? num(P[2]) : 0, final: st.pay && st.pay.final || '' }; touch(); return; }
  if (f === 'cterms') { var cd = Math.round(num(t.value)) || 30; st.pay = { key: 'net' + cd, days: cd, final: '', by: 'cust' }; saveCustTerms(st, cd); touch(); paint(); return; }   /* patch ESTPAYFIX: saved to the customer's record */
  if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); paint(); return; }   /* patch ESTPAYFIX: the schedule follows */
}
function onClick(ev){
  var o = D.getElementById('gc-qe'); if (!o) return;
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-qe],[data-qe-st]') : null; if (!t || !o.contains(t)) return;
  if (t.tagName === 'INPUT') return;
  var st = S.cur, a = t.getAttribute('data-qe'), k = key(t.getAttribute('data-k'));
  if (ev.target && ev.target.tagName === 'INPUT') return;   /* a number blank inside a line: typing, not editing the wording */
  ev.preventDefault();
  if (t.hasAttribute('data-qe-st')) {
    var id = t.getAttribute('data-qe-st'), tp = starter(id); if (!tp) return;
    var typed = st.sections.some(function(x){ return s(x.price) || x.lines.some(function(l){ return (l.v || []).some(function(v){ return s(v); }); }); });
    if (typed && S.pendingStarter !== id) { S.pendingStarter = id; status('Tap “' + tp.name + '” again to replace the lines and prices you typed.', 'warn'); return; }
    S.pendingStarter = null; st.starter = id; st.sections = tp.sections.map(secOf); st.editing = {};
    st.overview._scEdited = false; st.overview.scope = trades(st.sections);
    if (tp.paper) st.paper = paperFor(st.pid, { paper: tp.paper });
    touch(); unstatus(); paint(); return;
  }
  if (a === 'x') { close(); return; }
  if (a === 'edit') { st.editing[k[0] + ':' + k[1]] = true; paint(); var ta = o.querySelector('[data-qe-lt="' + k[0] + ':' + k[1] + '"]'); try { ta.focus(); } catch (e) {} return; }
  if (a === 'done') { var L = st.sections[k[0]].lines[k[1]]; delete st.editing[k[0] + ':' + k[1]]; if (!s(L.t)) { st.sections[k[0]].lines.splice(k[1], 1); } else { L.v = (L.v || []).slice(0, blanks(L.t)); } touch(); paint(); return; }
  if (a === 'up' || a === 'down') { var ls = st.sections[k[0]].lines, j = a === 'up' ? k[1] - 1 : k[1] + 1; if (j < 0 || j >= ls.length) return; var x = ls[k[1]]; ls[k[1]] = ls[j]; ls[j] = x; st.editing = {}; touch(); paint(); var b2 = o.querySelector('[data-qe="' + a + '"][data-k="' + k[0] + ':' + j + '"]'); try { (b2 && !b2.disabled ? b2 : o.querySelector('[data-qe-line="' + k[0] + ':' + j + '"]')).focus(); } catch (e) {} return; }
  if (a === 'del') { st.sections[k[0]].lines.splice(k[1], 1); st.editing = {}; touch(); paint(); return; }
  if (a === 'add') { var sl = st.sections[k[0]].lines; sl.push({ t: '', v: [] }); st.editing = {}; st.editing[k[0] + ':' + (sl.length - 1)] = true; touch(); paint(); var na = o.querySelector('[data-qe-lt="' + k[0] + ':' + (sl.length - 1) + '"]'); try { na.focus(); } catch (e) {} return; }
  if (a === 'addsec') { st.sections.push({ trade: 'Other work', price: '', lines: [{ t: '', v: [] }] }); autoScope(); st.editing = {}; st.editing[(st.sections.length - 1) + ':0'] = true; touch(); paint(); return; }
  if (a === 'delsec') { if (st.sections.length > 1) st.sections.splice(k[0], 1); autoScope(); st.editing = {}; touch(); paint(); return; }
  if (a === 'terms' || a === 'due') { var v9 = t.getAttribute('data-v');   /* patch PAYTERMS2 */
    if (a === 'terms' && v9 !== 'oncomp') { st.terms = 'draw'; st.pay = payStart(st.pid, st.paper); try { qCustPay(st); } catch (e) {} }
    else qOnComp(st, a === 'due' ? v9 : st.due);
    touch(); paint(); return; }
  if (a === 'save') { save('draft'); return; }
  if (a === 'pv') { preview(); return; }
  if (a === 'send') { send(); return; }
  if (a === 'other') { var c0 = { pid: st.pid, leadId: st.leadId }; close(); try { S.oldOpen(c0); } catch (e) { warn(e); } return; }   /* patch PHONEEST's sheet (FIELDPASTE's 📋 / 🖼, 📎 upload) stays one tap away */
  if (a === 'tpledit') { S.edit = S.edit ? null : { id: st.starter }; paintEditor(); return; }
  if (/^te-/.test(a)) { editorClick(a, t); return; }
}

/* ══ the estimate record (the builder's fields; the form in est.quick) ══ */
function msOf(p, addr){ try { return !!(W._gcProposalMs && W._gcProposalMs({ pid: s(p && p.id), address: s(addr || (p && (p.address || p.jobAddress))), msInLines: false }, 100).ms); } catch (e) { return false; } }
function msRate(){ try { return W._gcProposalMs({ msInLines: false, msTaxAdded: true }, 100).rate || 0.035; } catch (e) { return 0.035; } }
function build(mode){
  var st = S.cur, p = proj(st.pid), lead = leadById(st.leadId), prev = st.id ? estById(st.id) : null, at = nowIso();
  var ov = st.overview, ms = msOf(p, ov.location), rate = msRate();
  var secs = st.sections.map(function(x){ return { trade: s(x.trade) || 'Scope of work', price: s(x.price), lines: x.lines.filter(function(l){ return s(l.t); }).map(function(l){ var o = { t: s(l.t), v: (l.v || []).slice(0, blanks(l.t)).map(s) }; if (l.x) o.x = clone(l.x); return o; }) }; });   /* patch ESTANY: x = the staff-only price note */
  var lines = secs.map(function(x, i){
    var L = { id: 'QL' + i + '-' + Date.now().toString(36), desc: x.trade, cat: x.trade, qty: 1, unit: 'LS', type: 'sub', mult: '1', quickSec: i };
    var pr = priceOf(x);
    if (pr == null) { L.cost = 0; L.charge = 0; L.unpriced = true; return L; }
    L.unitPrice = pr; L.charge = pr; L.cost = ms ? Math.round(pr / (1 + rate) * 10000) / 10000 : pr;   /* the builder adds the MS 3.5% to a line's cost: the same price on the desk */
    return L;
  });
  var total = r2(lines.reduce(function(a, l){ return a + (l.unpriced ? 0 : l.charge); }, 0));
  var scopeText = secs.map(function(x){ return x.trade + ':\n' + x.lines.map(function(l, i){ return (i + 1) + '. ' + lineText(l); }).join('\n'); }).join('\n\n');
  var pay = st.pay || { key: 'net30', days: 30, final: '' };
  var payTerms = { key: s(pay.key) || 'net30', days: num(pay.days), final: pay.final === 'completion' ? 'completion' : '', _fe: true, by: 'person', at: at, label: payLabel(pay.key, pay.days) };
  if (st.terms === 'oncomp') { payTerms.final = 'completion'; payTerms.mode = 'oncomp'; }   /* patch PAYTERMS2 */
  var pt = clone(prev && prev.propTerms) || { v: 1, cust: '', custBy: 'rules', _fe: {}, add: [], at: at, by: meName() };
  pt.add = arr(pt.add).filter(function(x){ return s(x.id) !== 'qe_dep'; });
  var qp = W._gcPayTerms ? qPlan() : null;   /* patch PAYTERMS: the schedule prints the deposit itself */
  var dep = num(st.deposit); if (dep > 0 && !(qp && qp.rows)) pt.add.push({ id: 'qe_dep', sect: 'note', text: 'Deposit due at signing: $' + fmt(dep) + '.' });
  var name = s(ov.project) || s(p && p.name) || s(lead && (lead.name || lead.client)) || s(st.nc.name) || 'Estimate';
  var e = Object.assign({}, prev || {}, {
    id: st.id || ('EQK' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name: name, pid: p ? s(p.id) : '', leadId: s(lead && lead.id) || s(prev && prev.leadId),
    client: s(ov.to) || s(p && p.client) || s(lead && (lead.client || lead.contact || lead.name)) || s(st.nc.name), address: s(ov.location) || s(p && (p.address || p.jobAddress)) || s(lead && lead.address) || s(st.nc.address),
    clientPhone: s(p && (p.clientPhone || p.phone)) || s(lead && lead.phone), po: s(p && (p.autoPO || p.po)), jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type),
    estimator: s(prev && prev.estimator) || meName(), by: s(prev && prev.by) || meName(), pm: s(p && p.pm) || s(prev && prev.pm) || meName(), pmEmail: s(p && p.pmEmail) || myEmail(),
    status: s(prev && prev.status) || 'Draft', date: s(prev && prev.date) || today(), created: s(prev && prev.created) || today(), createdAt: s(prev && prev.createdAt) || at, firstSavedAt: s(prev && prev.firstSavedAt) || at,
    savedAt: at, updatedAt: at, _isDraft: false,
    lines: lines, totalCharge: total, quoteTotal: total, scopeSummary: s(ov.scope), scope: { text: scopeText, inc: '', exc: s(st.exc), notes: '' }, scopeText: scopeText,
    proposalTemplate: st.paper || 'std', payTerms: payTerms, propTerms: pt,
    drawPlan: st.terms === 'oncomp' ? { key: 'oncomp', _fe: true, by: 'person', at: at /* patch PAYTERMS2 */ } : qp && qp.rows ? { key: qp.key, rows: clone(qp.rows), _fe: !!st.sched, by: st.sched ? 'person' : 'default', auto: !st.sched, at: at } : (prev && prev.drawPlan) || null,   /* patch PAYTERMS */
    jobState: ms ? 'MS' : '', msInLines: ms, settings: Object.assign({}, prev && prev.settings, { jobState: ms ? 'MS' : '', msContractorTax: rate * 100 }),
    source: SRC, quickEst: true, estinHold: mode !== 'send', jobMult: 'mat', useOvr: false,
    quick: { v: 1, starter: st.starter, overview: { project: s(ov.project), location: s(ov.location), to: s(ov.to), scope: s(ov.scope) }, sections: secs, exc: s(st.exc), deposit: s(st.deposit), pay: { key: payTerms.key, days: payTerms.days, final: payTerms.final }, nc: st.nc.on ? { on: true, name: s(st.nc.name), address: s(st.nc.address) } : null, review: st.review ? clone(st.review) : null /* patch ESTANY */, at: at, by: meName() }
  });
  if (mode === 'send') e.estinNow = true;
  if (!e.pid) delete e.pid;
  return e;
}
function put(est){
  var rep = function(list){ var a = Array.isArray(list) ? list.slice() : [], i = -1; for (var k = 0; k < a.length; k++) if (a[k] && s(a[k].id) === s(est.id)) { i = k; break; } if (i >= 0) a[i] = est; else a.unshift(est); return a; };
  var done = false; manual('estimate (quick)');
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(prev){ return rep(prev); }); done = true; } } catch (e) { warn(e); }
  try { if (W._crm && Array.isArray(W._crm.estimates)) W._crm.estimates = rep(W._crm.estimates); } catch (e) {}
  if (!done) { try { Promise.resolve(W.idbGet ? W.idbGet('estimates') : null).then(function(v){ var a = rep(arr(v)); try { W.idbSet('estimates', a); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('estimates', a); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', a); } catch (e) {} }); } catch (e) { warn(e); } }
  S.saves++; return est;
}
function seen(id, ms){ var t0 = Date.now(); return new Promise(function(res){ (function go(){ if (estById(id)) return res(true); if (Date.now() - t0 > (ms || 6000)) return res(false); later(go, 150); })(); }); }
function ready(forSend, forPv){
  var st = S.cur;
  if (!st.pid && !st.leadId && !(st.nc.on && s(st.nc.name))) return 'Pick the job or lead first (or ＋ New customer and type the name).';
  if (!st.sections.some(function(x){ return x.lines.some(function(l){ return s(l.t); }); })) return 'Add a scope line first.';
  if (forSend || forPv) { var qsw = qSchedWhy(); if (qsw) return qsw; }   /* patch ESTPAYFIX: 💾 Save always works */
  if (forSend && W._gcPayTerms && W._gcPayTerms.sendWhy) { var qp9 = qPlan(), sw9 = qp9.rows ? W._gcPayTerms.sendWhy(qp9.rows, qp9.total, qp9.kind) : ''; if (sw9) return 'Payment schedule: ' + sw9; }   /* patch ESTPAYFIX: Save works, Send waits */   /* patch PAYTERMS: never saved unless it adds up to 100% */
  if (forSend) {
    if (st.sections.some(function(x){ return priceOf(x) == null; })) return 'Add a price first — every trade needs its price before it goes out.';
    if (st.nc.on && !s(st.nc.address)) return 'Type the job address first.';
  }
  return '';
}
function save(mode){
  var st = S.cur; if (!st || st.busy) return Promise.resolve(null);
  var why = ready(mode === 'send'); if (why) { status(why, 'warn'); return Promise.resolve(null); }
  Object.keys(st.editing).forEach(function(k){ var a = key(k), L = st.sections[a[0]] && st.sections[a[0]].lines[a[1]]; if (L && !s(L.t)) st.sections[a[0]].lines.splice(a[1], 1); });
  st.editing = {};
  var e = build(mode); if (st.__lbLog && st.__lbLog.at) { e.lowBidLog = arr(e.lowBidLog).concat([st.__lbLog]).slice(-50); st.__lbLog = null; }   /* patch LOWBID */
  put(e); st.id = e.id; st.dirty = false;
  return seen(e.id).then(function(ok){
    if (!ok) { status('Not saved — try 💾 Save again.', 'warn'); return null; }
    if (mode !== 'send') { paint(); status(navigator.onLine === false ? 'Saved ✓ on this phone — it goes to the office when you have signal.' : 'Saved ✓', 'ok'); }
    return e;
  });
}
function send(){
  var st = S.cur; if (!st || st.busy) return;
  var why = ready(true); if (why) { status(why, 'warn'); return; }
  if (paused()) { save('draft').then(function(e){ if (e) status('Saved ✓ — Data-entry mode is on: nothing goes to customers right now, so it was not sent. Press 📤 Send again once sending is resumed.', 'warn'); }); return; }
  var EI = W._gcEstin; if (!EI || typeof EI.process !== 'function') { save('draft').then(function(e){ if (e) status('Saved ✓ — sending is not on this device yet; the office can send it from 📐 Estimates.', 'warn'); }); return; }
  if (W._gcLowBid && W._gcLowBid.gate && !st.__lbOk) { var _e0 = null; try { _e0 = build('draft'); } catch (_x) {} if (_e0) return W._gcLowBid.gate({ est: _e0, action: 'send' }, function(en){ st.__lbLog = en || null; st.__lbOk = true; try { send(); } finally { st.__lbOk = false; } }); }   /* patch LOWBID */
  st.busy = true; var b = D.querySelector('#gc-qe [data-qe="send"]'); if (b) { b.disabled = true; b.textContent = 'Saving and making the proposal…'; }
  var fin = function(t, cls){ st.busy = false; paint(); status(t, cls); };
  st.busy = false;
  save('send').then(function(e){
    if (!e) { fin(S.msg ? S.msg[0] : 'Not saved.', 'warn'); return; }
    st.busy = true;
    return Promise.resolve(EI.process(e)).then(function(r){
      r = r || {}; S.sends.push({ at: nowIso(), id: e.id, ok: !!r.ok, state: s(r.state), skip: s(r.skip), error: s(r.error) });
      if (r.ok) fin('Saved ✓ — sent for approval: the proposal is on the job and waits on ✅ Approvals. Nothing goes to the customer until it is approved.', 'ok');
      else if (r.skip === 'data-entry mode') fin('Saved ✓ — Data-entry mode is on: nothing was sent.', 'warn');
      else if (r.skip) fin('Saved ✓ — not sent yet (' + r.skip + '). The office can send it from 📐 Estimates.', 'warn');
      else fin('Saved ✓ — not sent: ' + (s(r.error) || 'no answer') + '. Try 📤 Send again.', 'warn');
    }, function(x){ fin('Saved ✓ — not sent: ' + s(x && x.message || x) + '. Try 📤 Send again.', 'warn'); });
  });
}

/* ══ the paper: the office's own proposal for this estimate ══ */
function html(e){
  var h = '';
  try { if (W._gcEstPdf && typeof W._gcEstPdf.proposalHtml === 'function') h = W._gcEstPdf.proposalHtml(e, s(e.proposalTemplate) || 'std'); } catch (x) { warn(x); }
  if (!h) { try { if (W._gcEstin && W._gcEstin.proposalHtml) h = W._gcEstin.proposalHtml(e, { tpl: s(e.proposalTemplate) || 'std' }); } catch (x) { warn(x); } }
  if (!h) { try { h = W._gcBuildGrayCoProposal(e); } catch (x) { warn(x); } }
  return String(h || '').replace(/<div class="gc-toolbar"[\s\S]*?<\/div>/, '').replace(/<script>\s*function gcSaveWord[\s\S]*?<\/script>/, '');
}
/* the office's GrayCo proposal (window._gcBuildGrayCoProposal) for a quick estimate: its trades as the numbered "Scope of Work and Pricing"
   (the paper's own markup), each trade's lines as its items, the typed price — an empty price is a blank line, never a number */
function inject(h, est){
  var Q = est.quick; if (!Q || !Array.isArray(Q.sections) || !Q.sections.length) return h;
  var blank = false;
  var li = Q.sections.map(function(x){
    var p = priceOf(x); if (p == null) blank = true;
    var items = arr(x.lines).map(lineText).filter(Boolean);
    return '<li class="trade"><div class="th"><span>' + esc(s(x.trade) || 'Scope of work') + ' - ' + (p == null ? '$__________' : '$' + fmt(p)) + '</span></div>' + (items.length ? '<ul class="items">' + items.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') + '</li>';
  }).join('');
  h = h.replace(/<ol class="scope">[\s\S]*?<\/ol>(?=\s*(<h2|<div class="total"))/, function(){ return '<ol class="scope" data-gc-qe="1">' + li + '</ol>'; });
  if (blank) h = h.replace(/<div class="total" data-gc-totals="1">(?:<div class="trow[^"]*">[^<]*<\/div>)*<\/div>/, '<div class="total" data-gc-totals="1"><div class="trow">The total amount of this Proposal is: $__________</div></div>');
  return h;
}
function wrapPaper(){
  var f = W._gcBuildGrayCoProposal; if (typeof f !== 'function' || f.__gcQE) return;
  var g = function(est){ var h = f.apply(this, arguments); try { if (est && est.quick) h = inject(String(h || ''), est); } catch (e) { warn(e); } return h; };
  try { Object.keys(f).forEach(function(k){ g[k] = f[k]; }); } catch (e) {}
  g.__gcQE = true; W._gcBuildGrayCoProposal = g;
}
function preview(){
  var st = S.cur; if (!st) return;
  var why = ready(false, true); if (why) { status(why, 'warn'); return; }
  wrapPaper();
  var e = build('draft'), h = html(e);
  if (!h) { status('The proposal could not be made on this device.', 'warn'); return; }
  var old = D.getElementById('gc-qe-pv'); if (old) old.remove();
  var o = D.createElement('div'); o.id = 'gc-qe-pv'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Proposal preview');
  o.innerHTML = '<div class="bar"><button type="button" data-pv="x">← Back to the form</button><button type="button" data-pv="print">🖨 Print / Save as PDF</button><button type="button" data-pv="word">⬇ Word (.doc)</button></div><iframe title="Proposal" data-pv-frame></iframe>';
  D.body.appendChild(o);
  var fr = o.querySelector('iframe'); fr.srcdoc = h; S.lastHtml = h;
  o.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-pv]') : null; if (!b) return; ev.preventDefault();
    var a = b.getAttribute('data-pv');
    if (a === 'x') { o.remove(); return; }
    if (a === 'print') { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (x) { warn(x); } return; }
    if (a === 'word') {
      try {
        var blob = new Blob(['\ufeff', h], { type: 'application/msword' }), url = URL.createObjectURL(blob), x = D.createElement('a');
        x.href = url; x.download = 'GrayCo Proposal - ' + (s(e.name).replace(/[^a-zA-Z0-9 ]/g, '') || 'Estimate') + '.doc'; D.body.appendChild(x); x.click();
        later(function(){ try { URL.revokeObjectURL(url); x.remove(); } catch (y) {} }, 800);
      } catch (y) { warn(y); }
    }
  });
}

/* ══ owners / admins: the starters ══ */
function paintEditor(){
  var box = D.querySelector('#gc-qe [data-qe-tpled]'); if (!box) return;
  if (!S.edit || !canEditTpl()) { box.innerHTML = ''; return; }
  var E = S.edit;
  if (!E.draft) { var t = starter(E.id); if (!t || /^tt-/.test(t.id)) t = null; E.draft = t ? { id: t.id, name: t.name, paper: t.paper || '', sections: t.sections.map(function(x){ return { trade: x.trade, text: arr(x.lines.map(function(l){ return { t: typeof l === 'string' ? l : s(l.t) }; })).map(function(l){ return l.t; }).join('\n') }; }), custom: !t.builtin } : { id: '', name: '', paper: '', sections: [{ trade: '', text: '' }], custom: true }; }
  var d = E.draft;
  box.innerHTML = '<div style="border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:10px 12px;margin-top:8px">' +
    '<div class="h">✏ ' + (d.id ? 'Edit “' + esc(d.name) + '”' : 'New template') + '</div>' +
    '<label for="gc-qe-ten">Template name</label><input id="gc-qe-ten" data-qe-ed="name" value="' + esc(d.name) + '">' +
    d.sections.map(function(x, i){ return '<label for="gc-qe-tet' + i + '">Trade ' + (i + 1) + '</label><input id="gc-qe-tet' + i + '" data-qe-ed="trade" data-i="' + i + '" value="' + esc(x.trade) + '" placeholder="e.g. Roofing">' +
      '<label for="gc-qe-tel' + i + '">Lines — one per line, __ = a number the PM types</label><textarea id="gc-qe-tel' + i + '" data-qe-ed="lines" data-i="' + i + '" rows="5">' + esc(x.text) + '</textarea>'; }).join('') +
    '<button type="button" class="add" data-qe="te-addsec" style="margin-top:8px">＋ Add a trade</button>' +
    '<div class="acts"><button type="button" class="b save" data-qe="te-save">Save template</button><button type="button" class="b" data-qe="te-new">＋ New template</button>' +
    (d.id && d.custom ? '<button type="button" class="b wide" data-qe="te-remove">Remove this template</button>' : '') + '<button type="button" class="b wide" data-qe="te-cancel">Close the editor</button></div>' +
    '<div class="m" data-qe-tem></div></div>';
  box.oninput = function(ev){ var t = ev.target, f = t && t.getAttribute && t.getAttribute('data-qe-ed'); if (!f) return; var i = +t.getAttribute('data-i'); if (f === 'name') d.name = t.value; else if (f === 'trade') d.sections[i].trade = t.value; else if (f === 'lines') d.sections[i].text = t.value; };
}
function editorClick(a){
  var E = S.edit; if (!E || !canEditTpl()) return; var d = E.draft, m = function(t){ var x = D.querySelector('#gc-qe [data-qe-tem]'); if (x) x.textContent = t; };
  if (a === 'te-cancel') { S.edit = null; paintEditor(); return; }
  if (a === 'te-new') { S.edit = { id: '' }; paintEditor(); return; }
  if (a === 'te-addsec') { d.sections.push({ trade: '', text: '' }); paintEditor(); return; }
  if (a === 'te-save' || a === 'te-remove') {
    var rec;
    if (a === 'te-save') {
      var secs = d.sections.map(function(x){ return { trade: s(x.trade) || 'Scope of work', lines: String(x.text || '').split(/\n+/).map(s).filter(Boolean) }; }).filter(function(x){ return x.lines.length; });
      if (!s(d.name)) { m('Give the template a name.'); return; }
      if (!secs.length) { m('Type at least one line.'); return; }
      rec = { id: d.id || ('qt-' + Date.now().toString(36)), name: s(d.name), sections: secs, paper: d.paper || '', at: nowIso(), by: meName() };
    } else rec = { id: d.id, name: s(d.name), sections: [], hidden: true, at: nowIso(), by: meName() };
    var cur = (S.saved && Array.isArray(S.saved.list) ? S.saved.list : savedList()).filter(function(x){ return s(x.id) !== rec.id; }).concat([rec]);
    var v = { list: cur, at: nowIso(), by: meName() };
    S.saved = v; lsSet(v);
    m('Saving…');
    kvWrite(KEY, v).then(function(ok){
      if (a === 'te-remove') { S.edit = null; if (S.cur && S.cur.starter === rec.id) S.cur.starter = 'q-blank'; paint(); status(ok ? 'Template removed ✓' : 'Removed here — the office copy did not answer; it is kept on this device.', ok ? 'ok' : 'warn'); return; }
      S.edit = { id: rec.id }; paint(); var x = D.querySelector('#gc-qe [data-qe-tem]'); if (x) x.textContent = ok ? 'Template saved ✓' : 'Saved on this device — the office copy did not answer; try Save template again.';
    });
  }
}

/* patch ESTANY: one template saved from a draft (⭐ Save as a template) — the same list, device copy and office copy as ✏ Edit templates */
function saveStarter(rec){
  if (!canEditTpl() || !rec || !s(rec.id) || !s(rec.name)) return Promise.resolve(false);
  var cur = (S.saved && Array.isArray(S.saved.list) ? S.saved.list : savedList()).filter(function(x){ return s(x.id) !== s(rec.id); }).concat([rec]);
  var v = { list: cur, at: nowIso(), by: meName() }; S.saved = v; lsSet(v);
  return kvWrite(KEY, v);
}

/* ══ the doors ══ */
/* patch PHONEEST's simple sheet is asked first by every phone 📐 Estimate door (Field estPicker, FIELDDOCS, PMFIELD, a lead) — on a phone it
   is this form now, for every estimating role */
(function hook(){
  var PE = W._gcPhoneEst;
  if (PE && !PE.__gcQE) {
    var w0 = PE.want, o0 = PE.open; S.oldOpen = function(ctx){ return o0.call(PE, ctx); };
    PE.want = function(){ return want() || (typeof w0 === 'function' ? w0.apply(this, arguments) : false); };
    PE.open = function(ctx){ if (want()) return open(ctx); return o0.apply(this, arguments); };
    PE.__gcQE = true;
  }
  /* the full builder's "new" on a phone (FIELDDOCS' fallback and any other caller of _gcEST3.newEst) → this form */
  var E3 = W._gcEST3;
  if (E3 && typeof E3.newEst === 'function' && !E3.newEst.__gcQE) {
    var n0 = E3.newEst; E3.newEst = function(pid){ if (want()) { open({ pid: pid }); return; } return n0.apply(this, arguments); }; E3.newEst.__gcQE = true;
  }
  wrapPaper();
  if (!(PE && PE.__gcQE) || !(E3 && E3.newEst && E3.newEst.__gcQE)) { if (!hook.n) hook.n = 0; if (++hook.n < 40) later(hook, 500); }
})();

W._gcQuickEst = { want: want, open: open, close: close, build: function(){ return S.cur ? build('draft') : null; },
  cur: function(){ return S.cur; }, repaint: function(){ paint(); }, status: status, canEditTpl: canEditTpl, paperFor: paperFor, saveStarter: saveStarter,   /* patch ESTANY */ starters: starters, html: html, inject: inject,
  state: function(){ return { want: want(), phone: phone(), role: role(), open: !!D.getElementById('gc-qe'), cur: S.cur && { id: S.cur.id, pid: S.cur.pid, leadId: S.cur.leadId, starter: S.cur.starter, paper: S.cur.paper, sections: clone(S.cur.sections), pay: S.cur.pay ? clone(S.cur.pay) : null, sched: !!S.cur.sched },   /* patch ESTPAYFIX */ saves: S.saves, sends: S.sends.slice(-10), msg: S.msg && S.msg[0] }; } };
try { console.log('[GC] 📐 Quick estimate: job → template → lines → prices → Save (patch QUICKEST) — _gcQuickEst.state()'); } catch (e) {}
})();
