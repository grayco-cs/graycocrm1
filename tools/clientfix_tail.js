/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch CLIENTFIX (owner 12/9, a job showed another job's name as its Client).
   WHAT HAPPENED (live data, read-only): ESTPIPE made the job from a priced estimate with no client (client blank). Two seconds later
   AUT1's "estimate → job carries the customer" found no lead linked to the estimate and fell back to ANY lead at the same address — the
   address was a town only (a town and state), and an old lead of another job had the same town-only address. AUT1
   copied that lead's name, its GC contact's phone / e-mail and its lead id onto the job, saving through _gcManualNow('automations'), so
   SYNC-A recorded the three fields as the Owner's own edit (_fe). CUSTALL then made a new customer from that name + e-mail.
   HERE:
     · the rule (tools/clientfix_core.js, inlined): a name that is not in the job's own words and belongs to another job / lead / customer
       reached only by address or phone / e-mail is never used, copied, or made into a customer — the client stays blank with
       "Pick client ▾" (job.clientCheck { state: 'open' }) for the office.
     · AUT1: the same-address lead only for a real street address (house number), a lead not tied to another job, whose name is in the
       job's own words; a foreign name and its phone / e-mail are dropped from the carry.
     · ESTPIPE: the new job's client from forGroup (the estimate's typed client unless foreign; commercial: the bid's GC / due-to
       company); a blank client is flagged for a pick. A robot's save is never a person's edit (_gcRobotWrote → SYNC-A skips it).
     · CUSTALL: no customer made or linked from a foreign name or from a phone / e-mail alone that belongs to another name.
     · ESTPDF: the customer profile never takes a customer found only by phone / e-mail with another name.
     · 🔎 Client check (Owners / admins / office): the jobs to look at, each with Change client ▾ / Keep (a person's edit, logged).
     · Estimate → job (owner 12/9): every started estimate (a draft too, after this release) has ONE job with a PO from the start —
       the lead's PO when it has one; a Bidding job turns Estimating when its first estimate is made; the estimate takes its customer,
       contact, address, type, claim / GC / bid due and PO from the job (empty fields; a foreign client replaced); what the job lacks is
       flagged (estimate.jobFill.missing), never borrowed from another record.
   API: window._gcClientFix = { forGroup, carry, leadByAddrOk, contactMatchOk, custSkip, leadPO, started, toEstimating, estFill, pill,
        rows, apply, keep, panel, stats }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
/*@@CORE@@*/
(function(W){
'use strict';
if (W.__GC_CLIENTFIX__) return; W.__GC_CLIENTFIX__ = true;
var D = W.document, CF = W._gcClientFixCore;
if (!CF) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function nowIso(){ return new Date().toISOString(); }
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC CLIENTFIX]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
var STATS = { carried: 0, dropped: 0, custSkipped: 0, flagged: 0, moved: 0, filled: 0, applied: 0, kept: 0 };
/* the release: estimates STARTED after it make their job (a draft too); older ones keep ESTPIPE's rule (priced only) */
var START = ts(W.__GC_ESTSTART_SINCE__) || ts('2026-12-09T18:00:00Z');

/* ── a robot's save is not a person's edit (SYNC-A reads this before it stamps _fe) ── */
var ROBOT = {};
W._gcRobotWrote = function(pid, keys, rec){
  try { if (!pid || !rec) return; var m = ROBOT[s(pid)] = ROBOT[s(pid)] || {}, until = Date.now() + 90000;
    arr([]).concat(keys || []).forEach(function(k){ m[k] = { v: rec[k], until: until }; }); } catch (e) {}
};
W._gcRobotField = function(pid, f, v){
  var m = ROBOT[s(pid)], r = m && m[f]; if (!r) return false;
  if (Date.now() > r.until) { delete m[f]; return false; }
  return JSON.stringify(r.v == null ? '' : r.v) === JSON.stringify(v == null ? '' : v);
};

/* ── the data, one index per change ── */
function ests(){
  var by = {}, L = [arr(crm().estimates), arr(W._gcEstimatesState)];
  try { if (W._gcEST && typeof W._gcEST.all === 'function') L.push(arr(W._gcEST.all())); } catch (e) {}
  L.forEach(function(l){ l.forEach(function(e){ if (s(e.id) && !by[s(e.id)]) by[s(e.id)] = e; }); });
  return Object.keys(by).map(function(k){ return by[k]; });
}
function custs(){ var c = arr(W._graycoCustomers); return c.length ? c : arr(crm().customers); }
var IX = { at: 0, sig: '', I: null };
function sigOf(){ var c = crm(); return [arr(c.projects).length, arr(c.leads).length, custs().length, arr(c.estimates).length, arr(W._gcEstimatesState).length].join('|'); }
function I(){
  var c = crm(), sig = sigOf();
  if (IX.I && sig === IX.sig && Date.now() - IX.at < 2000) return IX.I;
  IX = { at: Date.now(), sig: sig, I: CF.index({ projects: arr(c.projects), leads: arr(c.leads), customers: custs(), estimates: ests() }) };
  return IX.I;
}
function fresh(){ IX.I = null; return I(); }

/* ── who may fix a client: the Owners / admins and the office ── */
function me(){
  var email = ''; try { email = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = (email && arr(crm().users).filter(function(x){ return low(x.email) === email; })[0]) || null;
  try { if (!u && typeof W._gcMeUser === 'function') u = W._gcMeUser(); } catch (e) {}
  u = u || {};
  var admin = false; try { admin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  var role = low(u.role) + ' ' + low(u.profile);
  if (!admin) admin = /\badmin|owner/.test(role) || low(u.payType) === 'owner';
  var office = /office/.test(role) || /^office@/.test(email);
  return { email: email, name: s(u.name) || email, may: !!email && (admin || office) };
}

/* ── the rules on this page's data ── */
function forGroup(g){ try { var r = CF.forGroup(fresh(), g); if (r.check) STATS.flagged++; return r; } catch (e) { warn(e); return { client: s(g && g.client) }; } }
function carry(p, add, src){ try { var d = CF.carry(I(), p, add, src); if (d.length) { STATS.dropped++; } else STATS.carried++; return d; } catch (e) { warn(e); return []; } }
function leadByAddrOk(p, l){ try { return CF.leadByAddrOk(I(), p, l); } catch (e) { warn(e); return false; } }
function contactMatchOk(m, cand, p, l, e){ try { return CF.contactMatchOk(m, cand, p, e, W._gcCustAllCore); } catch (x) { warn(x); return true; } }
function leadPO(g){
  try { var l = g && g.leadId ? arr(crm().leads).filter(function(x){ return s(x.id) === s(g.leadId); })[0] : null; if (!l) return '';
    var po = s(l.autoPO || l.jobPO || l.po || l.poNumber).toUpperCase(); if (!po) return '';
    var taken = arr(crm().projects).some(function(p){ return p && !p.deleted && s(p.autoPO || p.po).toUpperCase() === po; });
    return taken ? '' : po; } catch (e) { return ''; }
}
/* an estimate STARTED after the release (not the backfill) with a name, client or lead: its job is made even before it is priced */
var GENERIC = /^(new estimate|untitled|estimate|draft|new|test|\(untitled draft\))?$/i;
function started(g, bf){ if (bf || !g || g.lost) return false; return (g.at || 0) >= START && (!GENERIC.test(s(g.name).replace(/\s+[—–-]\s+estimate$/i, '')) || !!s(g.leadId)); }
/* Bidding → Estimating once an estimate is made on the job (a robot's status move: logged, by 'auto') */
/* the status patch for a Bidding job whose first estimate was started (null when nothing to do); given patchJob it is written */
function toEstimating(job, g, patchJob){
  try {
    if (!job || !/^bidding$/i.test(s(job.status)) || job.archived || job.deleted) return null;
    if (!g || !arr(g.ests).length || (g.at || 0) < START) return null;   /* an estimate started after the release (no mass move of older jobs) */
    var at = nowIso();
    var patch = { status: 'estimating', statusLog: arr(job.statusLog).concat([{ from: s(job.status), to: 'estimating', at: at, why: 'an estimate was started (' + s(g.name || g.ids && g.ids[0]) + ')', by: 'auto' }]).slice(-50) };
    STATS.moved++;
    if (typeof patchJob === 'function') patchJob(job.id, patch, 'Estimating (an estimate was started)');
    return patch;
  } catch (e) { warn(e); return null; }
}
/* the estimate's fields from its job (called for each estimate ESTPIPE links to the job) */
function estFill(e, pid, at){
  try { var ix = I(), job = ix.jobs.filter(function(p){ return s(p.id) === s(pid); })[0]; if (!job) return null;
    var r = CF.estFill(ix, e, job, at || nowIso()); if (r) STATS.filled++; return r; } catch (x) { warn(x); return null; }
}
/* CUSTALL: no customer from a foreign name / a phone or e-mail alone */
function wrapCust(){
  var CA = W._gcCustAllCore; if (!CA || CA.__gcCF) return !!(CA && CA.__gcCF);
  var up = CA.upsert;
  CA.upsert = function(list, kind, rec){
    try { var why = CF.custSkip(I(), kind, rec, list, CA); if (why) { STATS.custSkipped++; return { list: Array.isArray(list) ? list : [], action: 'skip', why: why }; } } catch (e) { warn(e); }
    return up.apply(this, arguments);
  };
  CA.__gcCF = true; return true;
}
(function tryWrap(n){ if (!wrapCust() && n < 120) later(function(){ tryWrap(n + 1); }, 500); })(0);

/* ── the repair: Change client ▾ / Keep (a person's edit through _gcxPatchJob: stamped, wins over older copies) ── */
function job(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
function apply(pid, name, opt){
  opt = opt || {}; var w = me(); if (!w.may) return Promise.resolve(false);
  var p = job(pid); if (!p) return Promise.resolve(false);
  var ix = fresh(), o = CF.ownOf(ix, p), old = s(p.client), at = nowIso();
  name = s(name);
  var clear = opt.clearContact != null ? !!opt.clearContact : CF.contactFromOther(ix, p, o) || (p.leadId && o.lead == null && !!ix.leads[s(p.leadId)]);
  var patch = { client: name, clientCheck: { state: name ? 'done' : 'open', at: at, by: w.name, was: old, to: name, why: name ? 'picked in 🔎 Client check' : 'left blank — pick the client' } };
  if (clear) { patch.clientEmail = ''; patch.clientPhone = ''; }
  var cu = arr(custs()).filter(function(c){ return s(c.id) === s(p.customerId); })[0];
  if (cu && CF.norm(cu.name) !== CF.norm(name)) patch.customerId = '';
  if (p.leadId && o.lead == null && ix.leads[s(p.leadId)]) { patch.leadId = ''; patch.leadIdWas = s(p.leadId); }   /* a lead that is not this job's (matched by the town only) */
  STATS.applied++;
  return patchJob(pid, patch, '🔎 Client check: ' + (name ? 'client changed' : 'client cleared')).then(function(ok){ later(paint, 300); return ok; });
}
function keep(pid){
  var w = me(); if (!w.may) return Promise.resolve(false);
  var p = job(pid); if (!p) return Promise.resolve(false);
  STATS.kept++;
  return patchJob(pid, { clientCheck: { state: 'kept', at: nowIso(), by: w.name, to: s(p.client), was: s(p.client) } }, '🔎 Client check: kept').then(function(ok){ later(paint, 300); return ok; });
}
function rows(){ try { return CF.rows(fresh()); } catch (e) { warn(e); return []; } }

/* ── the Projects row: "Pick client ▾" on a job whose client is to be picked ── */
var PILL = { fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: '1px 7px', marginLeft: 5, whiteSpace: 'nowrap', display: 'inline-block', lineHeight: '15px', verticalAlign: 'middle', cursor: 'pointer', fontFamily: 'inherit' };
function pill(jt, e){
  try {
    if (!jt || !e) return null;
    var cc = jt.clientCheck; if (!(cc && cc.state === 'open') || s(jt.client)) return null;
    return e.jsx('button', { key: 'cf', type: 'button', 'data-gc-cf-pick': s(jt.id), title: s(cc.why) || 'Pick the client',
      onClick: function(ev){ try { ev.stopPropagation(); } catch (x) {} panel(true, s(jt.id)); },
      style: Object.assign({}, PILL, { background: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74' }), children: 'Pick client ▾' });
  } catch (x) { warn(x); return null; }
}

/* ── 🔎 Client check: a small panel (no pop-up, no overlay) ── */
var FOCUS = '';
function paint(){ if (D.getElementById('gc-cf-panel')) panel(true); }
function panel(open, focus){
  if (focus) FOCUS = focus;
  var w = me(), el = D.getElementById('gc-cf-panel');
  if (!el) {
    if (!open || !D.body) return null;
    el = D.createElement('div'); el.id = 'gc-cf-panel'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Client check');
    el.style.cssText = 'position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482000;width:min(440px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:12.5px Inter,-apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.14)';
    el.addEventListener('change', function(ev){
      var t = ev.target; if (!t || !t.getAttribute) return;
      if (t.getAttribute('data-cf') === 'pick') {
        var pid = t.getAttribute('data-pid'), v = t.value, row = t.closest('[data-cf-row]');
        if (v === '__type') { var box = row && row.querySelector('[data-cf-typebox]'); if (box) { box.style.display = 'flex'; var i = box.querySelector('input'); if (i) i.focus(); } return; }
        if (v === '') return;
        apply(pid, v === '__blank' ? '' : v);
      }
    });
    el.addEventListener('click', function(ev){
      var t = ev.target.closest && ev.target.closest('[data-cf]'); if (!t) return;
      var k = t.getAttribute('data-cf'), pid = t.getAttribute('data-pid');
      if (k === 'x') { el.remove(); FOCUS = ''; }
      else if (k === 'keep') keep(pid);
      else if (k === 'save') { var row = t.closest('[data-cf-row]'), i = row && row.querySelector('[data-cf-typed]'); if (i && s(i.value)) apply(pid, s(i.value)); }
    });
    D.body.appendChild(el);
  }
  var R = rows(), b = 'style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:3px 9px;font:600 12px inherit;cursor:pointer;color:#1f2937;min-height:28px"';
  if (FOCUS) R.sort(function(a, c){ return (a.pid === FOCUS ? -1 : 0) - (c.pid === FOCUS ? -1 : 0); });
  el.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>🔎 Client check</b><button type="button" data-cf="x" aria-label="Close" ' + b + '>✕</button></div>' +
    (!w.may ? '<div style="color:#64748b;margin-top:6px">Owners and the office.</div>' :
    (R.length ? R.map(function(r){
      var opts = '<option value="">Change client ▾</option>' + r.suggest.map(function(x){ return '<option value="' + esc(x.name) + '">' + esc(x.name) + ' — ' + esc(x.from) + '</option>'; }).join('') +
        '<option value="__type">Type a name…</option><option value="__blank">Leave blank (Pick client)</option>';
      return '<div data-cf-row="' + esc(r.pid) + '" style="border-top:1px solid #f1f5f9;padding:6px 0' + (r.pid === FOCUS ? ';background:#fffbeb' : '') + '">' +
        '<div><b>' + esc(r.name || '(no name)') + '</b>' + (r.po ? ' · PO ' + esc(r.po) : '') + ' · Client: <b>' + esc(r.client || '—') + '</b></div>' +
        '<div style="color:#64748b;font-size:11.5px;margin:2px 0 4px">' + esc(r.why) + (r.clearContact ? ' · its phone / e-mail came with that name and are cleared on a change' : '') + '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select data-cf="pick" data-pid="' + esc(r.pid) + '" aria-label="Change client" style="max-width:100%;min-height:28px;font:12px inherit">' + opts + '</select>' +
        (r.client ? '<button type="button" data-cf="keep" data-pid="' + esc(r.pid) + '" ' + b + '>Keep</button>' : '') + '</div>' +
        '<div data-cf-typebox style="display:none;gap:6px;margin-top:4px"><input data-cf-typed aria-label="Client name" style="flex:1;min-width:0;min-height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:2px 6px;font:12px inherit"><button type="button" data-cf="save" data-pid="' + esc(r.pid) + '" ' + b + '>Save</button></div></div>';
    }).join('') : '<div style="color:#64748b;margin-top:6px">Nothing to check.</div>'));
  return el;
}
function hubItem(p){
  try {
    if (!p) { var all = D.querySelectorAll('.gc-hub-panel'); for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) { p = all[i]; break; } }
    if (!p || !me().may || p.querySelector('#gc-cf-hub')) return;
    var it = D.createElement('div'); it.id = 'gc-cf-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Client check');
    it.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
    it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">🔎</span><span>Client check</span>';
    it.onclick = function(){ panel(true); };
    p.appendChild(it);
  } catch (e) { warn(e); }
}
if (D && D.addEventListener) D.addEventListener('gc-hub-open', function(ev){ var p = ev && ev.detail && ev.detail.panel; hubItem(p); later(function(){ hubItem(p); }, 300); });

W._gcClientFix = { forGroup: forGroup, carry: carry, leadByAddrOk: leadByAddrOk, contactMatchOk: contactMatchOk, custSkip: function(k, r, l){ return CF.custSkip(I(), k, r, l, W._gcCustAllCore); },
  leadPO: leadPO, started: started, toEstimating: toEstimating, estFill: estFill, pill: pill, rows: rows, apply: apply, keep: keep, panel: function(f){ return panel(true, f); },
  stats: function(){ return Object.assign({ start: new Date(START).toISOString() }, STATS); } };
try { console.log('[GC] 🔎 client names come only from the job’s own records; Client check for the office (patch CLIENTFIX) — _gcClientFix.stats()'); } catch (e) {}
})(window);
