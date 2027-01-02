/* ============================================================================
   GrayCo — PM CLOSEOUT (patch PMCLOSEOUT, owner 12/14)   /pmcloseout.js
   "PMs don't get paid until the job is closed out by them manually."
   The rules: /payreview-core.js (window._gcPayReviewCore, section 8 — the server requires the same file).

   1. The job's Punch & Closeout tab gets a closeout card: the job's stage ("Work done (100 %)", "Closeout — waiting on: …",
      "Closeout — waiting on <PM> to close out", "Complete (final)"), the checklist (every customer invoice paid incl. retainage, every
      sub / vendor bill paid, signed contract, signed change orders, lien waivers when the job needs them, closeout / warranty papers,
      final inspection / permit where tracked, punch list done) and:
        · ✅ Complete — the job's PM, an admin or the office. Anything missing → the list, the job stays "Closeout — waiting on: …".
          The PM's press = his closeout → Complete (final). An admin / office press records who checked it and leaves the job
          "Closeout — waiting on <PM>"; the PM gets a "✅ Confirm my closeout" to-do.
        · ✅ Confirm my closeout — the job's PM only.
        · PM closeout waived — Admin only, only when the job's PM is no longer active, with a reason; logged on the job.
        · 📨 Ask the PM to close out — adds the PM's to-do.
   2. Every save of the jobs list goes through guardSave: a job set to Complete / Completed / Closed any other way (pipeline drag, status
      dropdowns, bulk edits, 100 %, automations, stage sync) is put back and marked "asked" — the PM's to-do; nothing auto-completes.
   3. Payroll: a PM's job pay for a job the PM has not closed out shows "⏳ Waiting on PM closeout" (Run Payroll, the PM's My Pay) and
      is not on the check / ADP file; once closed out it rides on the next pay period. Estimators / sales keep their rule.
   4. CLOSEOUT2 (owner 12/17): only the money stops a closeout (every customer invoice paid, retainage collected). Everything else —
      warranty certificate, certificate of completion, final photos, lien waivers, permit final and the rest of the list — is
      encouraged and shown as ticks, never required. The button reads "✅ Close out job". The PM's tap (or an admin's / the office's):
        (a) marks the job Completed (status → completed through the same jobs save; the lifecycle's gc:job-complete fires),
        (b) starts the PM's commission for this job (window._gcQueueCommissionForJob — the pay run picks it up),
        (c) sends the "job closed out" event (window 'gc:job-closed-out' { pid, by, how, at }) the customer portal hooks — nothing
            here texts or e-mails a customer.
      The "paid in full" heartbeat only marks a job paid in full now — it no longer starts the commission (the closeout does).
   5. PAIDCHECKS (owner 12/19: "If jobs are paid in full then job is immediately changed to completed and no close out tabs need to be
      clicked"): this REPLACES the PM's tap as the trigger. The moment a job's customer invoices are paid in full (a recorded check, an
      online payment, Record payment …) the job is Completed — closed out by "Paid in full" (the core's paidCloseout) — and what the tap
      used to start starts here: the PM's commission (turned in = the paid-in-full day), the 11-month check-up date, the PM's closeout
      to-do closed and the "job closed out" event. ONE code path (paidRule) runs after every invoice save, after an online payment is
      booked, on load and on the "paid in full" heartbeat (which only ever calls this version). Never touched: archived / cancelled /
      lost / bid / lead jobs, and a status a person picked by hand after the last payment (until a newer payment comes in).
      ✅ Close out job stays for a job with nothing billed (warranty / no-charge work).
   By role and job assignment, never by name. No timers that reach the cloud, nothing sent to a customer, no pop-up dialogs.
   ============================================================================ */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PMCLOSEOUT__) return; W.__GC_PMCLOSEOUT__ = true;
var CORE = W._gcPayReviewCore; if (!CORE || !CORE.pressComplete) { try { console.warn('[GC] PMCLOSEOUT: payreview-core.js did not load'); } catch (e) {} return; }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return CORE.money(v); }
function C(){ return W._crm || {}; }
function ymd(v){ return s(v).slice(0, 10); }

/* ── who is signed in ── */
function myEmail(){ try { var e = W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email(); if (e) return low(e); } catch (e) {} try { return low(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
/* patch CLOSEPHONE: a person's role by the CRM's role list: a role an admin made counts as the role it works like; one known only by the profile (role "staff") by that */
function roleOf(u){ var r = s(u && u.role); try { if (W.__GC_ROLES__ && W.__GC_ROLES__.gateText) r = W.__GC_ROLES__.gateText(r); } catch (e) {} r = low(r); return r && r !== 'staff' && r !== 'user' ? r : low(u && (u.profile || u.title)); }
function posId(){ try { var d = W.GC && W.GC.position && W.GC.position(), id = s(d && d.id); return id === 'staff' ? '' : id; } catch (e) { return ''; } }
/* the signed-in person's position is a known one that does not close jobs (Assistant PM, superintendent, field …) */
function posNoClose(){ try { var id = posId(); return !!id && !/estimator$/.test(id) && !W.GC.can('jobs.close'); } catch (e) { return false; } }
function me(){
  var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0] || {};
  var role = low(u.role), admin = false;
  try { admin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (x) {}
  admin = admin || u.admin === true || /^(admin|administrator|owner)/.test(role);
  var mkt = u.marketing === true || role === 'marketing';
  var office = !mkt && (u.office === true || /^office/.test(role) || low(u.profile) === 'office' || e.indexOf('office@') === 0);
  return { id: s(u.id), name: s(u.name) || e, email: e, admin: admin && !mkt, office: office, role: roleOf(u) || posId(), role2: s(u.role2), noClose: posNoClose(), active: u.active !== false };
}
function userByName(nm){ nm = low(nm); return arr(C().users).filter(function(u){ return nm && low(u.name) === nm; })[0] || null; }
function pmUser(p){
  var L = arr(C().users), e = low(p && p.pmEmail), id = low(p && (p.pmId || p.pmUserId));
  return L.filter(function(u){ return (e && low(u.email) === e) || (id && low(u.id) === id); })[0] || userByName(CORE.pmNameOf(p));
}
function pmActive(p){ var u = pmUser(p); return !!(u && u.active !== false && !u.departed && !u.terminated && !u.archived); }
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }

/* ── the checklist facts for one job, from what the CRM already has ── */
var PAID = /^(paid|paid in full|closed)$/i, VOID = /void|cancel|deleted|declin|reject|archiv/i;
var LATEST = { invs: null, at: 0 };   /* patch CUSTTEXT3: the newest invoice list a save just carried (a "mark paid" saves invoices right before the job) */
function invs(){ var c = C(), a = arr(c.invoices), b = arr(c.invs), seen = {}, out = []; if (LATEST.invs && Date.now() - LATEST.at < 60000) a = arr(LATEST.invs).concat(a); a.concat(b).forEach(function(i){ var k = s(i.id) || JSON.stringify(i).slice(0, 80); if (seen[k] !== undefined) { if (s(i.updatedAt) > s(out[seen[k]].updatedAt)) out[seen[k]] = i; return; } seen[k] = out.length; out.push(i); }); return out; }   /* PAIDCHECKS: the newer copy of an invoice wins (an online payment booked after a save) */
var DOCS = { list: [], at: 0, busy: false };
function loadDocs(){ if (DOCS.busy || Date.now() - DOCS.at < 5000 || !W.idbGet) return; DOCS.busy = true;
  Promise.resolve(W.idbGet('projectDocs')).then(function(l){ DOCS.list = arr(l); DOCS.at = Date.now(); DOCS.busy = false; paint(true); }, function(){ DOCS.busy = false; DOCS.at = Date.now(); }); }
function docsOf(pid){ return arr(C().projectDocs).concat(DOCS.list).filter(function(d){ return s(d.pid) === s(pid) && !d.deleted && !d.archived; }); }
function punchOf(pid){
  var L = []; try { var P2 = W._gcPunch2; L = P2 && P2.list ? arr(P2.list()) : []; } catch (e) {}
  if (!L.length) L = arr(C().punch); L = L.concat(arr(C().punchlist));
  return L.filter(function(x){ return s(x.pid || x.projectId || x.jobId) === s(pid) && x.deleted !== true && x.archived !== true && !x.removed; });
}
function punchOpen(x){ return !x.done && !/^(done|complete|completed|closed|fixed)$/i.test(s(x.status)); }
/* patch CLOSEPHONE: before a job counts as no-charge, the cloud's invoice and change-order lists are read once, now (a press reads them again). Any part that can't be read = not read. One read per look, no timer. */
var FR = { at: 0, busy: null, err: false, invs: [], cos: [] };
function kvArr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } return Array.isArray(v) ? v : null; }
function freshRead(force){
  if (FR.busy) return FR.busy; if (!force && FR.at && Date.now() - FR.at < 60000) return Promise.resolve(true);
  var u = '', k = ''; try { u = (W.localStorage.getItem('grayco_sb_url') || '').replace(/\/$/, ''); k = W.localStorage.getItem('grayco_sb_key') || ''; } catch (e) {}
  var get = function(sel, keys){ return W.fetch(u + '/rest/v1/gc_kv?select=' + sel + '&key=in.(' + keys.map(function(x){ return '%22' + x + '%22'; }).join(',') + ')', { headers: { apikey: k, Authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function(r){ if (!r || !r.ok) throw new Error('read'); return r.json(); }).then(function(a){ if (!Array.isArray(a)) throw new Error('read'); return a; }); };
  var L = ['invs', 'invoices', 'cos', 'changeOrders'], all = L.concat(L.map(function(x){ return x + '__manifest'; }));
  var read = function(){ return (!u || !k ? Promise.reject(new Error('no address')) : get('key', all)).then(function(h){
    var have = h.map(function(x){ return s(x.key); }); if (have.indexOf('invs') < 0 && have.indexOf('invs__manifest') < 0) throw new Error('no invoice list');   /* a list that isn't there is not an empty one */
    return get('key,value', have).then(function(rows){
      if (rows.length !== have.length) throw new Error('read'); var out = { invs: [], cos: [] }, put = function(n, a){ if (!a) throw new Error('read'); var to = /^inv/.test(n) ? 'invs' : 'cos'; out[to] = out[to].concat(a); }, ch = [];
      rows.forEach(function(x){ var n = s(x.key); if (!/__manifest$/.test(n)) { put(n, x.value == null ? [] : kvArr(x.value)); return; }
        var m = x.value; if (typeof m === 'string') m = JSON.parse(m); if (m && m.chunked) { n = n.replace('__manifest', ''); ch.push(Promise.resolve(W._gcSbReadChunked(n)).then(function(a){ put(n, a); })); } });
      return Promise.all(ch).then(function(){ return out; }); }); }); };
  /* a weak signal, or the page's own pause after one (it answers 503 itself): again every 2.5 s, 25 s in all; without any signal it says so at once */
  var end = Date.now() + 25000, job = (function go(){ return Promise.resolve().then(read).then(null, function(e){ if (Date.now() > end - 2500 || (W.navigator && W.navigator.onLine === false) || /no address/.test(e && e.message)) throw e; return new Promise(function(res){ ST.call(W, res, 2500); }).then(go); }); })();
  var late = new Promise(function(res, rej){ ST.call(W, function(){ rej(new Error('slow')); }, 25000); });
  FR.busy = Promise.race([job, late]).then(function(o){ FR.busy = null; FR.err = false; FR.at = Date.now(); FR.invs = o.invs; FR.cos = o.cos; return true; }, function(){ FR.busy = null; FR.err = true; FR.at = 0; return false; }).then(function(ok){ paint(true); return ok; });
  return FR.busy;
}
function gone(ty, x){ if (!x || x.deleted || x._deleted || x.archived || VOID.test(s(x.status))) return true; try { return !!(W._gcxDead && ty.some(function(t){ return W._gcxDead(t, x.id); })); } catch (e) { return false; } }
function coOk(c){ if (W._gcCoCounts) return W._gcCoCounts(c);   /* patch SIGNFIRST: signed by the customer, or billed already */
  return /^(approved|signed|executed|paid|complete|completed)$/i.test(s(c.status)) || !!c.signedAt || c.signed === true; }
function coSum(pid, list){ var seen = {}; return Math.round(list.reduce(function(t, c){ var k = s(c && c.id); if (gone(['cos', 'changeOrders'], c) || (k && seen[k]) || !coOk(c)) return t; if (k) seen[k] = 1; return t + Math.max(0, n2(c.amt != null ? c.amt : c.amount)); }, 0) * 100) / 100; }
function facts(p){
  var pid = s(p.id), L = invs().filter(function(i){ return s(i.pid) === pid && !VOID.test(s(i.status)) && !i.archived; });
  var cl = L.filter(function(i){ return i.type === 'client' || (!i.type && !i.vendor && !i.sub); });
  var bills = L.filter(function(i){ return i.type === 'sub' || i.type === 'bill' || i.type === 'vendor' || i.type === 'supplier'; });
  var ret = cl.reduce(function(t, i){ if (s(i.payAppId)) return t; var r =  /* patch PAYAPPINV: a pay application's retainage is the total so far, counted once below */ n2(i.retainage || i.retainageAmt || i.retainageHeld); return t + (r > 0 && !(i.retainageReleased || i.retainagePaid || i.retainageCollected) ? r : 0); }, 0) + n2(p.retainageHeld) + (W._gcPayAppCore ? W._gcPayAppCore.held(p) : 0);
  var dk = docsOf(pid), kinds = dk.map(function(d){ return low(d.kind) + ' ' + low(d.name || d.title || d.fileName); });
  var hasK = function(rx){ return kinds.some(function(k){ return rx.test(k); }); };
  var cos = arr(C().changeOrders).filter(function(c){ return s(c.pid || c.projectId) === pid; }).concat(arr(p.cos)).concat(arr(p.changeOrders));
  var seen = {}; cos = cos.filter(function(c){ var k = s(c.id) || s(c.name); if (seen[k]) return false; seen[k] = 1; return !VOID.test(s(c.status)); });
  var sgn = null; try { sgn = W._gcSignFirst ? W._gcSignFirst.papers(pid) : null; } catch (e) {}
  var permits = arr(p.permits), mine = function(c){ return !!c && s(c.pid || c.projectId) === pid; };
  var out = {
    money: CORE.moneyOpen ? CORE.moneyOpen(p, invs(), arr(C().changeOrders).concat(arr(C().cos))) : null,   /* patch CUSTTEXT3 COMPLETE GATE */
    invoices: cl.length, unpaid: cl.filter(function(i){ return !PAID.test(s(i.status)); }).map(function(i){ return s(i.num || i.number || i.name || i.id); }),
    retainageHeld: Math.round(ret * 100) / 100,
    billsUnpaid: bills.filter(function(i){ return !PAID.test(s(i.status)); }).map(function(i){ return s(i.vendor || i.sub || i.subName || i.name || i.id); }),
    contractSigned: sgn ? sgn.ok === true && sgn.how !== 'po' : /* patch JOBTRAIL: the same answer as the signature rule, never "on file" next to "Not signed" */ low(p.contractStatus) === 'signed' || !!s(p.contractSignedAt) || hasK(/contract|subagreement/) && hasK(/signed/) || dk.some(function(d){ return /contract/.test(low(d.kind)) && (d.signed || d.signedAt); }),
    cosUnsigned: cos.filter(function(c){ if (W._gcSignFirstCore) return !coOk(c); return !/^(approved|signed|executed|paid|complete|completed)$/i.test(s(c.status)) && !c.signedAt && !c.signed; }).map(function(c){ return s(c.name || c.title || c.num || c.id); }),
    lienNeeded: !!p.needsLienWaiver, lienOnFile: hasK(/lien|waiver/),
    closeoutDocs: hasK(/closeout|warranty/),
    inspectionTracked: permits.length > 0, inspectionClosed: permits.length > 0 && permits.every(function(x){ return /closed|final|passed|approved|complete/i.test(s(x.status)); }),
    punchOpen: punchOf(pid).filter(punchOpen).length,
    /* CLOSEOUT2: the encouraged closeout papers (ticks, never required) */
    papers: { warranty: hasK(/warranty/), completion: hasK(/completion|substantial/), photos: hasK(/photo/) || !!(p.finalPhotosAt || p.finalPhotos),
      lien: hasK(/lien|waiver/), permit: (permits.length > 0 && permits.every(function(x){ return /closed|final|passed|approved|complete/i.test(s(x.status)); })) || hasK(/permit.*final|final.*(inspection|permit)/) }
  };
  /* patch CLOSEPHONE: the approved change orders with an amount, from every place they are kept; and what the cloud's own lists say */
  out.coMoney = coSum(pid, arr(C().changeOrders).concat(arr(C().cos)).filter(mine).concat(arr(p.cos), arr(p.changeOrders), FR.at ? FR.cos.filter(mine) : []));
  if (FR.at) { out.late = FR.invs.some(function(i){ return i && s(i.pid || i.projectId || i.jobId) === pid && !gone(['invs', 'invoices'], i) && (i.type === 'client' || (!i.type && !i.vendor && !i.sub)); }) && !cl.length; out.listsRead = !out.late; }
  /* a signed estimate or contract on the job, also with the contract price still empty: the amount the CRM already uses */
  try { var AS = W._gcAutoStage, sg = AS && AS.signed ? AS.signed(p) : null, est = arr(C().estimates).filter(function(e){ return e && s(e.pid || e.projectId || e.jobId) === pid && !e.deleted && !e.archived && !VOID.test(s(e.status)) && (low(e.contractStatus) === 'signed' || e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted|approved|won)$/i.test(s(e.status))); });   /* also the estimate's own status buttons */
    var acct = 0; try { acct = n2(W._gcAcctContract && W._gcAcctContract(p)); } catch (e1) {}
    out.signed = !!sg || est.length > 0 || (!AS && (/^(signed|executed)$/.test(low(p.contractStatus)) || !!s(p.contractSignedAt)));
    out.signedAmt = Math.max(acct, n2(sg && sg.amount), est.reduce(function(m, e){ return Math.max(m, n2(e.totalCharge) || n2(e.quoteTotal) || n2(e.total)); }, 0));
  } catch (e) { out.listsRead = false; }
  try { var JT = W._gcJobTrail; if (JT) { out.trail = JT.hold(p); out.trailFree = out.trail && !out.trail.ok ? JT.hold(p, { free: true }) : out.trail; } } catch (e) {}   /* patch JOBTRAIL: the papers and the expenses check */
  return out;
}

/* ── saving the job (the same path as the other job fields; the guard lets a real closeout through) ── */
function saveJob(pid, patch){
  var apply = function(list){ return (list || []).map(function(x){ if (!x || s(x.id) !== s(pid)) return x; var y = Object.assign({}, x, patch, { updatedAt: new Date().toISOString() }); Object.keys(patch).forEach(function(k){ if (patch[k] === null) delete y[k]; }); return y; }); };
  var done = false;
  if (W._setProjects) { try { W._setProjects(function(list){ var u = apply(list); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} done = true; return u; }); } catch (e) {} }
  if (!done) { var u = apply(arr(C().projects)); try { if (W._gcApplySync) W._gcApplySync('projects', u); else if (W.idbSet) W.idbSet('projects', u); } catch (e) {} try { if (W._crm) W._crm.projects = u; } catch (e) {} }
  try { var p = proj(pid); if (p) { Object.assign(p, patch); Object.keys(patch).forEach(function(k){ if (patch[k] === null) delete p[k]; }); } } catch (e) {}
  try { if (patch.status) PREV[s(pid)] = patch.status; } catch (e) {}
}

/* ── the PM's to-do (gc_office_tasks, the same list the to-dos read) ── */
function tasks(){ try { var l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function saveTasks(l){ try { localStorage.setItem('gc_office_tasks', JSON.stringify(l)); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('gc_office_tasks', l); } catch (e) {} try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); } catch (e) {} }
function askPm(p, why){
  var pm = pmUser(p), nm = CORE.pmNameOf(p) || (pm && pm.name) || '', l = tasks(), id = 'PMCO_' + s(p.id), at = new Date().toISOString(), m = me();
  var t = l.filter(function(x){ return x && x.id === id; })[0];
  var rec = { id: id, kind: 'assigned', pmCloseoutFor: s(p.id), pid: s(p.id), label: '✅ Confirm my closeout — ' + s(p.name || 'job'), note: s(why) + ' Open the job → Punch & Closeout → ✅ Confirm my closeout. Your pay for this job waits on it.',
    assignees: pm && pm.email ? [low(pm.email)] : [], assignee: nm, personal: true, shared: false, self: false, prio: 'high', addedBy: m.name || 'CRM', addedByEmail: m.email, addedAt: at, updatedAt: at, done: false };
  if (t) { if (!t.done) return t; Object.assign(t, rec); } else l.push(rec);
  saveTasks(l); return rec;
}
function closeTask(pid){ var l = tasks(), ch = false; l.forEach(function(t){ if (t && t.id === 'PMCO_' + s(pid) && !t.done) { t.done = true; t.doneAt = new Date().toISOString(); t.updatedAt = t.doneAt; t.resolution = 'PM closed out the job'; ch = true; } }); if (ch) saveTasks(l); }

/* ── toast (in-page) ── */
function toast(msg, bad){
  var el = D.getElementById('_pmcoToast'); if (!el) { el = D.createElement('div'); el.id = '_pmcoToast'; el.setAttribute('data-pmco-toast', '1'); D.body.appendChild(el); }
  el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(560px,calc(100vw - 32px));z-index:100000;padding:10px 14px;border-radius:10px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.18);'
    + (bad ? 'background:#fffbeb;color:#92400e;border:1px solid #fcd34d;' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;');
  el.textContent = msg; el.style.display = 'block'; clearTimeout(el._t); el._t = ST.call(W, function(){ el.style.display = 'none'; }, 7000);
}

/* ── 2. the guard on every jobs-list save ── */
var PREV = {}, SEEDED = false, PICKED = {};
function seed(list){ arr(list).forEach(function(p){ if (p.id != null) PREV[s(p.id)] = s(p.status); }); SEEDED = true; }
try { if (W.idbGet) Promise.resolve(W.idbGet('projects')).then(function(l){ if (!SEEDED) seed(l); }, function(){}); } catch (e) {}
var REVERTED = [], UNDONE = {}, LASTIN = 0;
function arr2(v){ return Array.isArray(v) ? v : []; }
['pointerdown', 'keydown', 'change'].forEach(function(t){ try { D.addEventListener(t, function(ev){ if (ev.isTrusted) LASTIN = Date.now(); }, true); } catch (e) {} });
function guardValue(value, via){
  if (!SEEDED) { seed(arr(C().projects)); }
  var isStr = typeof value === 'string', list = value;
  if (isStr) { try { list = JSON.parse(value); } catch (e) { return value; } }
  if (!Array.isArray(list)) return value;
  /* STAFFCLOSE: only a person's own click / typing in the last 3 s counts as an admin / office closeout — never an automation */
  var m = me(), human = Date.now() - LASTIN < 3000, staff = human && (m.admin || m.office) ? { role: m.admin ? 'admin' : 'office', id: m.id } : null;
  var moneyOf = CORE.moneyOpen ? function(p){ return CORE.moneyOpen(p, invs(), arr(C().changeOrders).concat(arr(C().cos))); } : null;   /* COMPLETE GATE (owner 12/17) */
  var JT = W._gcJobTrail, trailOf = JT ? function(p){ try { return JT.hold(p); } catch (e) { return null; } } : null;   /* patch JOBTRAIL */
  if (JT && (human || via !== 'idbSet')) { var nowJ = new Date().toISOString(), fresh = []; list = list.map(function(p){ if (!p || p.id == null) return p; var was = PREV[s(p.id)]; if (was !== undefined && s(was) === s(p.status)) return p; var st = JT.stamp(was, p, nowJ); if (!st.trailFrom) return p; if (human) fresh.push(s(p.id)); return Object.assign({}, p, st); });
    if (fresh.length && fresh.length < 6) ST.call(W, function(){ fresh.forEach(function(id){ try { JT.look(id, nowJ); } catch (e) {} }); }, 1500); }   /* just made or just gone active by this person: its estimate comes along now */
  /* patch COMMGATE: a completed job opened again by a person: its close-out and expenses check don't count for the commission any more */
  if (human && JT && JT.core && JT.core.turned) { var atO = new Date().toISOString(); list = list.map(function(p){ return p && p.id != null && CORE.isDone(PREV[s(p.id)]) && !CORE.isDone(p.status) && JT.core.turned(p) ? Object.assign({}, p, { openedAgainAt: atO }) : p; }); }
  var g = CORE.guardSave(PREV, list, m.name || 'the CRM', via, undefined, staff, moneyOf, trailOf);
  /* patch JOBTRAIL: a status typed through the job writer is remembered as that person's own edit and would come back after being put back: the edit is put back too */
  /* … and the CRM's memory of typed edits (job._fe and _gcxFieldEdits) says the same: a "Completed" left there by an automation right after somebody clicked would put it back on the screen for good */
  (g.blocked || []).concat(g.reverted).forEach(function(r){ try { var q = g.list.filter(function(x){ return x && s(x.id) === r.id; })[0]; if (!q) return; var fe = q._fe && q._fe.status, E = typeof W._gcxFieldEdits === 'function' ? W._gcxFieldEdits(q.id) : null, mem = E && E.status && CORE.isDone(E.status.v) ? E.status : null;
    if (!(fe && CORE.isDone(fe.v)) && !mem) return; var n = { v: r.from, at: new Date().toISOString(), by: m.email || m.name || 'the CRM', was: [r.to].concat(arr2(fe && fe.was), arr2(mem && mem.was)).filter(function(x, i, L){ return s(x) && s(x) !== s(r.from) && L.indexOf(x) === i; }).slice(0, 8) };
    q._fe = Object.assign({}, q._fe || {}, { status: n }); if (mem) E.status = n; } catch (e) {} });
  (g.blocked || []).concat(g.reverted).forEach(function(r){ var p = list.filter(function(x){ return x && s(x.id) === r.id; })[0], fe = p && p._fe && p._fe.status; if (!fe || !CORE.isDone(fe.v) || UNDONE[r.id + s(fe.at)] || typeof W._gcxPatchJob !== 'function') return; UNDONE[r.id + s(fe.at)] = 1;
    var q = g.list.filter(function(x){ return x && s(x.id) === r.id; })[0] || {}, pt = { status: r.from }; if (q.completeBlocked) pt.completeBlocked = q.completeBlocked; if (q.closeoutAsk) pt.closeoutAsk = q.closeoutAsk;
    ST.call(W, function(){ try { if (W._gcStatusIntent) W._gcStatusIntent(); } catch (e) {} /* or the hold that keeps finished jobs finished (STATUSFIX) brings it back on the screen */ try { W._gcxPatchJob(p.id, pt, 'not final yet'); } catch (e) {} }, 0); });
  if (g.blocked && g.blocked.length) {
    var b0 = g.blocked[0], bids = {}; g.blocked.forEach(function(r){ bids[r.id] = r.from; });
    try { if (b0.trail) { toast('“' + (b0.name || b0.id) + '”: ' + b0.msg, true); if (human && !D.getElementById('gc-jt-co')) JT.closeout(b0.id, { msg: b0.msg }); } else moneyToast(b0); } catch (e) {}
    try { arr(C().projects).forEach(function(x){ if (bids[s(x.id)] !== undefined && CORE.isDone(x.status)) x.status = bids[s(x.id)]; }); } catch (e) {}
    ST.call(W, function(){ try { if (W._setProjects) W._setProjects(function(l){ return (l || []).map(function(x){ return x && bids[s(x.id)] !== undefined && CORE.isDone(x.status) ? Object.assign({}, x, { status: bids[s(x.id)] }) : x; }); }); } catch (e) {} }, 0);
  }
  if (g.reverted.length) {
    g.reverted.forEach(function(r){
      REVERTED.push(Object.assign({ at: new Date().toISOString(), via: via }, r));
      var p = g.list.filter(function(x){ return x && s(x.id) === r.id; })[0];
      if (p) { try { askPm(p, (m.name || 'Someone') + ' set it to "' + r.to + '".'); } catch (e) {} }
    });
    var names = g.reverted.map(function(r){ return r.name || r.id; }).join(', ');
    try { toast('“' + names + '” stays in Closeout — the job’s PM, an admin or the office closes it out (✅ Complete on Punch & Closeout). ' + (g.reverted[0].pm ? g.reverted[0].pm + ' got a to-do.' : ''), true); } catch (e) {}
    /* the screen too (once — the second pass has nothing to put back) */
    var ids = {}; g.reverted.forEach(function(r){ ids[r.id] = r.from; });
    try { arr(C().projects).forEach(function(x){ if (ids[s(x.id)] !== undefined && CORE.isDone(x.status) && !CORE.pmCloseoutAt(x)) x.status = ids[s(x.id)]; }); } catch (e) {}
    ST.call(W, function(){ try { if (W._setProjects) W._setProjects(function(l){ return (l || []).map(function(x){ return x && ids[s(x.id)] !== undefined && CORE.isDone(x.status) && !CORE.pmCloseoutAt(x) ? Object.assign({}, x, { status: ids[s(x.id)] }) : x; }); }); } catch (e) {} }, 0);
  }
  /* PAIDCHECKS: a person's own status pick (a click / typing in the last 3 s) is remembered — the paid-in-full rule never undoes it
     unless a payment comes in after it */
  if (human) { var atP = new Date().toISOString(); g.list = g.list.map(function(p){ if (!p || p.id == null) return p; var was = PREV[s(p.id)];
    if (was === undefined || s(was) === s(p.status) || (p.pmCloseout && p.pmCloseout.how === 'paid' && CORE.isDone(p.status))) return p;
    PICKED[s(p.id)] = atP; return Object.assign({}, p, { statusPickedAt: atP, statusPickedBy: m.name || m.email || 'staff' }); }); }
  g.list.forEach(function(p){ if (p && p.id != null) PREV[s(p.id)] = s(p.status); });
  return isStr ? JSON.stringify(g.list) : g.list;
}
/* COMPLETE GATE: "Can't complete yet — $X still unpaid on 2 invoices" + a link to the job's invoices (no pop-up) */
function moneyToast(b){
  toast('“' + (b.name || b.id) + '” — ' + b.msg + '.', true);
  var el = D.getElementById('_pmcoToast'); if (!el) return;
  el.setAttribute('data-pmco-money', b.id);
  var a = D.createElement('a'); a.href = '#'; a.textContent = ' Open invoices →'; a.setAttribute('data-pmco-invlink', b.id); a.style.cssText = 'margin-left:6px;color:#92400e;text-decoration:underline;font-weight:800;';
  a.addEventListener('click', function(ev){ ev.preventDefault(); try { if (W._gcOpenJob) W._gcOpenJob(b.id, 'invoices'); else if (W._gcOpenProject) W._gcOpenProject(b.id, 'invoices'); else location.hash = '#job=' + encodeURIComponent(b.id) + '&tab=invoices'; } catch (e) {} });
  el.appendChild(a);
}
function done(pid, m, r){ if (DONE1[pid] && Date.now() - DONE1[pid] < 5000) return; DONE1[pid] = Date.now(); if (r.patch) saveJob(pid, r.patch); closeTask(pid); closedOut(pid, m, r); toast(r.msg); ST.call(W, function(){ paint(true); }, 60); }   /* patch JOBTRAIL: Finish on the close-out screen */
function wrapKey(name){
  var f = W[name]; if (typeof f !== 'function' || f.__pmco) return;
  var w = function(key, value){ if (key === 'invs' || key === 'invoices') { try { LATEST.invs = typeof value === 'string' ? JSON.parse(value) : value; LATEST.at = Date.now(); } catch (e) {} soon(); }
    if ((key === 'estimates' || key === 'expenses' || key === 'projectDocs') && W._gcJobTrail) { soon(); if (key === 'estimates' && Date.now() - LASTIN < 15000) try { W._gcJobTrail.estSaved(); } catch (e) {} }   /* patch JOBTRAIL: the missing paper is there: a paid job is completed now */
   
    if (key === 'projects') { try { value = guardValue(value, name); } catch (e) {} } return f.apply(this, [key, value].concat([].slice.call(arguments, 2))); };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__pmco = true; w.__orig = f; W[name] = w;
}
function wrapAll(){ ['_gcApplySync', '_supaUpsert', '_supaUpsertNow', 'idbSet'].forEach(wrapKey); }
wrapAll(); ST.call(W, wrapAll, 3000); ST.call(W, wrapAll, 12000);   /* once more after late scripts wrap them (no cloud polling) */

/* ── 1. the closeout card on the job (Punch & Closeout) ── */
function btn(a, label, tone, extra){ var bg = tone === 'go' ? '#16a34a' : tone === 'warn' ? '#b45309' : '#fff', fg = tone ? '#fff' : '#1f2937';
  return '<button type="button" data-pmco="' + a + '"' + (extra || '') + ' style="padding:7px 12px;border-radius:8px;border:1px solid ' + (tone ? bg : '#d1d5db') + ';background:' + bg + ';color:' + fg + ';font-weight:700;font-size:12px;cursor:pointer;">' + label + '</button>'; }
function cardHtml(pid){
  var p = proj(pid); if (!p) return '';
  var f = facts(p), list = CORE.closeoutChecklist(f), st = CORE.jobStage(p, f), m = me(), isPm = CORE.closerPm(m, p), pmN = CORE.pmNameOf(p) || 'the PM';
  var fin = st.k === 'final', may = isPm || m.admin || m.office, act = pmActive(p);
  var tone = fin ? 'background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;' : st.k === 'waiting_pm' || st.k === 'legacy' ? 'background:#fffbeb;border:1px solid #fcd34d;color:#92400e;' : 'background:#f8fafc;border:1px solid #e5e7eb;color:#1f2937;';
  var h = '<div data-pmco-card="' + esc(pid) + '" data-pmco-stage="' + esc(st.k) + '" style="width:100%;box-sizing:border-box;border-radius:10px;padding:10px 12px;margin:6px 0 2px;' + tone + '">'
    + '<div data-pmco-banner="1" style="font-weight:800;font-size:13px;">' + (fin ? '✅ ' : '🏁 ') + esc(st.label) + '</div>'
    + (st.note ? '<div style="font-size:12px;margin-top:2px;">' + esc(st.note) + '</div>' : '')
    + (st.k === 'legacy' && p.completedBy ? '<div data-pmco-note="1" style="font-size:12px;margin-top:2px;">Marked complete by ' + esc(p.completedBy) + ' — ' + esc(pmN) + ' still needs to confirm closeout to be paid.</div>' : '')
    + (p.closeoutAsk && !fin ? '<div style="font-size:11px;margin-top:2px;">' + esc(p.closeoutAsk.by) + ' tried to set it to “' + esc(p.closeoutAsk.wanted) + '” ' + esc(ymd(p.closeoutAsk.at)) + ' — it stays in Closeout until ' + esc(pmN) + ' closes it out.</div>' : '');
  /* patch CLOSEPHONE: why it can't close, what to do, or the close-out itself: first, above the ticks */
  var top = '';
  var mo = CORE.isDone(p.status) ? null : f.money;   /* COMPLETE GATE (a job already Completed stays as it is): money open → say so; paid + work done → "✅ Mark completed" */
  if (!fin && mo && mo.ok === false) top = '<div data-pmco-moneymsg="1" style="font-size:12px;font-weight:700;color:#92400e;margin:2px 0 4px;">' + esc(mo.msg) + '.</div>'
    /* patch CLOSEPHONE: and what to do about it */
    + '<div data-pmco-todo="1" style="font-size:12px;margin:0 0 4px;"><b>What to do:</b> ' + [mo.unbilled ? 'Bill the rest of the contract.' : '', mo.unpaidCount ? 'Get the open invoice' + (mo.unpaidCount === 1 ? '' : 's') + ' paid and record the payment.' : ''].filter(Boolean).join(' ') + ' Once everything is billed and paid, this job closes out by itself.</div>';
  else if (!fin && may && mo && CORE.noCharge(f)) top = '<div data-pmco-nocharge="1" style="font-size:12px;margin:2px 0 4px;">This job has no contract price and no invoice. Close it out only if the work was no-charge (warranty). Otherwise bill it first.</div>'
    + '<label data-pmco-whybox="1" style="display:block;width:100%;font-size:12px;font-weight:700;">Why no charge?<input data-pmco-why="1" type="text" maxlength="60" placeholder="for example: warranty" style="display:block;box-sizing:border-box;width:min(420px,100%);min-height:44px;margin:4px 0;padding:6px 10px;border:1px solid #9ca3af;border-radius:8px;font-size:16px;font-weight:400;"></label>' + '<div style="display:flex;margin:4px 0;">' + btn('complete', '✅ Close out job', 'go') + '</div><div data-pmco-msg="1" style="font-size:12px;margin:2px 0 4px;"></div>';
  else if (!fin && may && mo && CORE.looksFree(f)) top = '<div data-pmco-wait="1" style="font-size:12px;font-weight:700;margin:2px 0 4px;">' + (
      f.coMoney > 0 ? 'This job has an approved change order (' + esc(CORE.money ? CORE.money(f.coMoney) : '$' + f.coMoney) + ') and no contract price. Bill it first. Once it is paid, this job closes out by itself.'
      : f.late ? 'There is an invoice or a change order on this job that this screen has not loaded yet. Reload the page, then look again.'
      : FR.err ? 'The invoices could not be loaded, so this job can’t be closed out yet. Check the signal and try again.' : 'Still loading the invoices. One moment.') + '</div>'
    + (FR.err && !f.late && !(f.coMoney > 0) ? '<div style="display:flex;margin:4px 0;">' + btn('reread', 'Try again') + '</div>' : '');
  else if (!fin && mo && CORE.signedWork(f) && !(mo.contractTotal > 0) && !(f.invoices > 0)) top = '<div data-pmco-signed="1" style="font-size:12px;font-weight:700;margin:2px 0 4px;">The customer signed or approved this job' + (f.signedAmt > 0 ? ' (' + esc(CORE.money ? CORE.money(f.signedAmt) : '$' + f.signedAmt) + ')' : '') + ', but it has no contract price and no invoice. Put in the contract price and bill it. Once it is paid, this job closes out by itself.</div>';
  h += top;
  /* CLOSEOUT2: the money (needed) first, then the encouraged ticks (closeout papers + the rest of the list) */
  var li = function(x){ var need = x.req === true; return '<li data-pmco-item="' + x.k + '" data-ok="' + (x.ok ? 1 : 0) + '"' + (need ? ' data-pmco-req="1"' : ' data-pmco-enc="1"') + ' style="margin:2px 0;break-inside:avoid;">' + (x.ok ? '✓ ' : need ? '✗ ' : '○ ') + '<b>' + esc(x.l) + '</b>' + (x.why && (need || !x.ok) ? ' <span style="color:' + (need ? '#b45309' : '#6b7280') + ';">— ' + esc(x.why) + '</span>' : '') + '</li>'; };
  if (!fin) h += '<div style="font-size:11px;font-weight:700;margin-top:6px;">Needed to close out</div><ul data-pmco-list="1" style="list-style:none;padding:0;margin:2px 0 4px;font-size:12px;columns:2 260px;">' + list.filter(function(x){ return x.req === true; }).map(li).join('') + '</ul>'
    + '<div style="font-size:11px;font-weight:700;">Closeout papers — encouraged, not required</div><ul data-pmco-papers="1" style="list-style:none;padding:0;margin:2px 0 4px;font-size:12px;columns:2 260px;">' + (CORE.closeoutPapers ? CORE.closeoutPapers(f) : []).concat(list.filter(function(x){ return x.req !== true; })).map(li).join('') + '</ul>';
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">';
  if (!fin && may && !top) h += btn('complete', '✅ Close out job', 'go');   /* CLOSEOUT2 (money paid → the PM closes out the job) */
  if (!fin && !isPm && (m.admin || m.office) && p.closeoutWaiting && list.some(function(x){ return !x.ok && x.req === true; }) && !(mo && mo.ok === false)) h += btn('force', 'Close out anyway', 'warn');   /* STAFFCLOSE */
  if (!fin && isPm && (st.k === 'waiting_pm' || st.k === 'legacy' || p.closeoutAsk)) h += btn('confirm', '✅ Confirm my closeout', 'go');
  if (!fin && !isPm && (m.admin || m.office)) h += btn('ask', '📨 Ask ' + esc(pmN) + ' to close out');
  if (!fin && m.admin && !act) h += btn('waive', 'PM closeout waived…', 'warn');
  h += '</div>' + (top.indexOf('data-pmco-msg') >= 0 ? '' : '<div data-pmco-msg="1" style="font-size:12px;margin-top:6px;"></div>')
    + '<div data-pmco-waive="1" style="display:none;margin-top:6px;font-size:12px;">' + esc(pmN) + ' is no longer active. Why is the PM closeout waived? (logged on the job)<br><input data-pmco-reason="1" style="width:min(420px,100%);padding:6px;border:1px solid #d1d5db;border-radius:6px;margin:4px 0;"> ' + btn('waiveok', 'Waive and complete', 'warn') + '</div>'
    + (fin || !may ? '' : '<div data-pmco-paidnote="1" style="font-size:10px;color:#6b7280;margin-top:4px;">100 % progress means the work is done. The moment every customer invoice is paid in full the job is Completed by itself and ' + esc(pmN) + '’s commission for it starts — no tap needed. ✅ Close out job is only for a job with nothing billed. The papers are encouraged, not required.</div>')
    + '</div>';
  return h;
}
var DONE1 = {}, READING = {};
function act(box, pid, a){
  if (DONE1[pid] && Date.now() - DONE1[pid] < 5000) return;   /* patch CLOSEPHONE: two quick taps close it once */
  if (/^(complete|force|confirm)$/.test(a) && W._gcJobTrail) { var p0 = proj(pid); if (p0 && !CORE.isDone(p0.status)) { W._gcJobTrail.closeout(pid, { why: s((box.querySelector('[data-pmco-why]') || {}).value) }); return; } }   /* patch JOBTRAIL: one screen for every way to finish */
  if (a === 'reread') { FR.err = false; paint(true); freshRead(true); return; }
  var p = proj(pid); if (!p) return;
  if (/^(complete|force|confirm|waiveok)$/.test(a) && !CORE.isDone(p.status) && CORE.looksFree(facts(p)) && !(FR.at && Date.now() - FR.at < 3000)) {   /* patch CLOSEPHONE: no-charge: only on lists read now */
    if (READING[pid]) return; READING[pid] = 1; var w1 = box.querySelector('[data-pmco-msg]'); if (w1) w1.textContent = 'Checking the invoices…';
    freshRead(true).then(function(ok){ delete READING[pid]; if (ok) act(box, pid, a); }); return;
  }
  var m = me(), f = facts(p), r = null, msg = box.querySelector('[data-pmco-msg]'); f.whyFree = s((box.querySelector('[data-pmco-why]') || {}).value).slice(0, 60);
  if (a === 'complete') r = CORE.pressComplete(p, m, f);
  else if (a === 'force') r = CORE.pressComplete(p, m, f, undefined, true);   /* STAFFCLOSE: admin / office only (the core checks) */
  else if (a === 'confirm') r = CORE.confirmCloseout(p, m, f);
  else if (a === 'ask') { askPm(p, (m.name || 'The office') + ' asked you to close out the job.'); toast('📨 ' + (CORE.pmNameOf(p) || 'The PM') + ' got a “✅ Confirm my closeout” to-do.'); return; }
  else if (a === 'waive') { var w = box.querySelector('[data-pmco-waive]'); if (w) w.style.display = 'block'; return; }
  else if (a === 'waiveok') { var why = s((box.querySelector('[data-pmco-reason]') || {}).value); r = CORE.waiveCloseout(p, m, f, pmActive(p), why); }
  if (!r) return;
  if (r.ok && r.final) DONE1[pid] = Date.now();
  if (r.patch) saveJob(pid, r.patch);
  if (r.ok && r.final) { closeTask(pid); closedOut(pid, m, r); }
  if (r.ok && !r.final && r.patch && !(m.admin || m.office)) askPm(p, 'The closeout checklist passed (' + (m.name || 'office') + ').');
  if (msg) { msg.textContent = r.msg; msg.style.color = r.ok ? '#065f46' : '#92400e'; }
  toast(r.msg, !r.ok);
  ST.call(W, function(){ paint(true); if (msg && !r.ok) { var b2 = D.querySelector('[data-pmco-card="' + pid + '"] [data-pmco-msg]'); if (b2) { b2.textContent = r.msg; b2.style.color = '#92400e'; } } }, 60);
}
/* CLOSEOUT2: what the close-out tap starts — the PM's commission for the job (queued for the pay run; the payroll gate releases it now
   that the closeout is on file), the 11-month check-up date and the "job closed out" event the customer portal hooks. Once per job. */
var CLOSED = {};
function closedOut(pid, m, r){
  if (CLOSED[s(pid)]) return; CLOSED[s(pid)] = 1;
  var p = proj(pid) || { id: pid }, at = new Date().toISOString(), how = (r && r.patch && r.patch.pmCloseout && r.patch.pmCloseout.how) || 'pm';
  var day = (r && r.paidDay) || at.slice(0, 10);   /* PAIDCHECKS: paid in full → turned in on the paid-in-full day */
  try { var d = new Date(day + 'T12:00:00'); d.setMonth(d.getMonth() + 11); if (!p.checkup11Due) saveJob(pid, { checkup11Due: d.toISOString().slice(0, 10), closedOutAt: at }); } catch (e) {}
  try { if (how === 'paid' && day < CORE.PM_GATE_START) { /* paid before the PM-closeout rule began: paid under the old rule — never twice */ } else if (typeof W._gcQueueCommissionForJob === 'function') Promise.resolve(W._gcQueueCommissionForJob(pid, { turnedIn: day, by: (m && m.name) || 'Paid in full', via: how === 'paid' ? 'paid in full' : 'closeout' })).then(function(q){ try { saveJob(pid, { commissionStartedAt: at, commissionQueued: !!(q && q.ok !== false) }); } catch (e) {} }, function(){}); } catch (e) {}
  try { W.dispatchEvent(new CustomEvent('gc:job-closed-out', { detail: { pid: s(pid), by: (m && m.name) || '', how: how, at: at } })); } catch (e) {}
}
function fill(sp, force){
  var pid = sp.getAttribute('data-pmco-pid'); if (!pid) return; loadDocs();
  var p = proj(pid), sig = p ? [p.status, p.pct, JSON.stringify(p.pmCloseout || ''), JSON.stringify(p.closeoutReady || ''), JSON.stringify(p.closeoutAsk || ''), invs().length, arr(C().projectDocs).length + DOCS.list.length, myEmail()].join('|') : '';
  if (!force && sp.__sig === sig && sp.firstChild) return; sp.__sig = sig;   /* patch CLOSEPHONE: an empty card is drawn again */
  sp.style.display = 'block'; sp.style.width = '100%';
  var w0 = sp.querySelector('[data-pmco-why]'), v0 = w0 ? w0.value : '', on0 = !!w0 && D.activeElement === w0;   /* what is being typed stays */
  sp.innerHTML = cardHtml(pid);
  if (sp.querySelector('[data-pmco-wait]') && !FR.at && !FR.busy && !FR.err) freshRead();   /* patch CLOSEPHONE */
  if (v0) { var w1 = sp.querySelector('[data-pmco-why]'); if (w1) { w1.value = v0; if (on0) w1.focus(); } }
  Array.prototype.forEach.call(sp.querySelectorAll('[data-pmco]'), function(b){ b.onclick = function(ev){ ev.preventDefault(); ev.stopPropagation(); act(sp, pid, b.getAttribute('data-pmco')); }; });
}
function paint(force){ Array.prototype.forEach.call(D.querySelectorAll('[data-pmco-pid]'), function(sp){ try { fill(sp, force); } catch (e) { try { console.warn('[GC PMCLOSEOUT]', e && e.message); } catch (x) {} } }); }
var pend = false;
try { new MutationObserver(function(){ if (D.querySelector('.gc-pj-co:empty')) paint(false);   /* patch CLOSEPHONE: the phone sheet: at once, never an empty heading */
  if (pend) return; pend = true; ST.call(W, function(){ pend = false; paint(false); }, 250); }).observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch (e) {}

/* ── 3. payroll: the PM's job pay waits on the PM's closeout ── */
/* the page's commission ledger (gc_commission_paid: { pid: { pm, amount, payDate } }) → the same gate as the core */
function ledgerGate(who, from, to, payDate){
  var out = { removed: 0, added: 0, waiting: [], moved: [] }, w = low(who), led = {};
  try { led = JSON.parse(localStorage.getItem('gc_commission_paid') || '{}') || {}; } catch (e) {}
  var Q = []; try { Q = JSON.parse(localStorage.getItem('gc_check_queue') || '[]') || []; } catch (e) {}
  if (W._gcCommLedgerWin) { var lw = W._gcCommLedgerWin(from, to, payDate); from = lw.from; to = lw.to; }
  Object.keys(led).forEach(function(pid){
    var e = led[pid]; if (!e || low(e.pm || e.who) !== w) return;
    if (CORE.commissionCheck && CORE.commissionCheck(pid, who, led, Q)) return;   /* patch PAYREL: it has its own commission check, so it is never payroll */
    var p = proj(pid); if (!p || low(CORE.pmNameOf(p)) !== w) return;   /* only the job's PM is gated */
    var d = ymd(e.payDate || e.at || e.date), amt = n2(e.amount != null ? e.amount : e.amt); if (!d || d < CORE.PM_GATE_START || !amt) return;
    var at = (CORE.payTurnInAt || CORE.pmCloseoutAt)(p), inWin = d >= ymd(from) && d <= ymd(to);
    if (!at) { if (d <= ymd(to)) out.waiting.push({ job: pid, name: s(p.name || e.job || pid), amount: amt }); if (inWin) out.removed += amt; return; }
    if (at > d) { var inWin2 = at >= ymd(from) && at <= ymd(to); if (inWin && !inWin2) out.removed += amt; if (!inWin && inWin2) { out.added += amt; out.moved.push({ job: pid, name: s(p.name || pid), amount: amt, at: at }); } }
  });
  return out;
}
function decorate(r, who, from, to, payDate){
  if (!r || typeof r !== 'object') return r;
  if (r.source !== 'contract') {
    var g = ledgerGate(who, from, to, payDate);
    if (g.removed || g.added || g.waiting.length) {
      var earned = Math.max(0, n2(r.earned != null ? r.earned : r.total) - g.removed + g.added), paid = n2(r.alreadyOnACheck);
      r.earned = Math.round(earned * 100) / 100; r.total = Math.round(Math.max(0, earned - paid) * 100) / 100;
      var wj = {}; g.waiting.forEach(function(x){ wj[low(x.name)] = 1; wj[low(x.job)] = 1; });
      r.detail = arr(r.detail).filter(function(d){ return !wj[low(d.job)]; }).concat(g.moved.map(function(x){ return { job: x.name + ' (PM closed out ' + x.at + ')', commission: x.amount }; }));
      r.note = r.total ? money(r.total) + ' of commission this period' + (paid ? ' (after ' + money(paid) + ' already on a check)' : '') : 'no commission payable this period';
      r.waiting = g.waiting; r.waitingTotal = Math.round(g.waiting.reduce(function(t, x){ return t + x.amount; }, 0) * 100) / 100;
    }
  }
  var wt = arr(r.waiting);
  if (wt.length) {
    r.detail = arr(r.detail).concat(wt.map(function(x){ return { job: '⏳ ' + CORE.WAIT_PM + ': ' + (x.name || x.job) + ' ' + money(x.amount) + ' (not on this check)', commission: 0, waitingPm: true }; }));
    var t = '⏳ ' + CORE.WAIT_PM + ' ' + money(r.waitingTotal || wt.reduce(function(a, x){ return a + n2(x.amount); }, 0)) + ' (' + wt.map(function(x){ return x.name || x.job; }).join(', ') + ') — not on this check or the ADP file';
    r.note = s(r.note) ? s(r.note) + ' — ' + t : t;
  }
  return r;
}
function wrapComm(){
  var cp = W._gcCommissionForPM; if (typeof cp !== 'function' || cp.__pmco) return;
  var w = async function(who, from, to, payDate){ var r = await cp.apply(this, arguments); try { return decorate(r, who, from, to, payDate); } catch (e) { return r; } };
  Object.keys(cp).forEach(function(k){ try { w[k] = cp[k]; } catch (e) {} });
  w.__pmco = true; w.__prOne = cp.__prOne; w.__noOwnerComm = cp.__noOwnerComm; W._gcCommissionForPM = w;
}
/* the PM's own My Pay rows: the amount stays visible, marked waiting */
function wrapMyPay(){
  var f = W._gcMyPayRow; if (typeof f !== 'function' || f.__pmco) return;
  var w = function(job, user){ var r = f.apply(this, arguments); try {
    if (r && job && user && CORE.isJobPm(user, job) && !CORE.pmCloseoutAt(job) && n2(r.pay) > 0) { r.payNote = (s(r.payNote) ? s(r.payNote) + ' · ' : '') + '⏳ ' + CORE.WAIT_PM + ' — press ✅ Confirm my closeout on the job (Punch & Closeout) to be paid'; r.waitingPm = true; }
  } catch (e) {} return r; };
  w.__pmco = true; W._gcMyPayRow = w;
}
/* PAIDCHECKS (owner 12/19): the ONE paid-in-full path. window._gcAutoCompletePaidJobs is this function (the "paid in full" heartbeat
   only calls it once it carries __pmco — HEALTH_PAIDBEAT); it also runs right after every invoice save (soon), after an online payment
   is booked (gc:portal-paid) and when a check is recorded (paidchecks.js). A job whose customer invoices are paid in full → Completed
   by "Paid in full" + closedOut (commission once, turned in on the paid-in-full day). */
function lastPayOf(pid){
  var t = '';
  invs().forEach(function(i){ if (s(i.pid || i.projectId || i.jobId) !== s(pid)) return;
    [i.paidAt, i.paidDate, i.lastPaidDate].forEach(function(v){ if (s(v) > t) t = s(v); });
    arr(i.payments).forEach(function(x){ [x.receivedAt, x.at, x.recordedAt, x.date].forEach(function(v){ if (s(v) > t) t = s(v); }); }); });
  return t;
}
/* patch YEARBACK: the day the money came in, as typed on the payment (not the moment somebody typed it) */
function paidDayOf(pid){
  var t = '', day = function(v){ v = s(v).slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v > t) t = v; };
  invs().forEach(function(i){ if (s(i.pid || i.projectId || i.jobId) !== s(pid)) return; var rows = arr(i.payments).filter(function(x){ return !/void/i.test(s(x.status)); });
    if (rows.length) rows.forEach(function(x){ day(x.date || x.receivedAt || x.at); }); else day(i.paidDate || i.lastPaidDate || i.paidAt); });
  return t;
}
/* patch PAIDCO (12/26): a computer that had the invoices but not yet the change orders completed a job whose signed change order was still open (and started the commission).
   Nothing is completed before the shared lists have come in once, and the change orders saved here (the screen may still wait for them) count too. */
function cosHere(){
  if ('__gcPulledOkAt' in W ? !W.__gcPulledOkAt : typeof W._gcPullsDone === 'function') return Promise.resolve(null);
  if (typeof W.idbGet !== 'function') return Promise.resolve([]);
  return Promise.all(['cos', 'changeOrders'].map(function(k){ return Promise.resolve(W.idbGet(k)); })).then(function(l){ return arr(l[0]).concat(arr(l[1])); }, function(){ return null; });
}
var RUNNING = false;
function paidRule(){
  var IV = invs(), CO = arr(C().changeOrders);   /* patch OPENFAST: the list once, not per job */
  var open = arr(C().projects).some(function(p){ if (!p || p.id == null || CORE.isDone(p.status) || !CORE.moneyOpen) return false; var m = CORE.moneyOpen(p, IV, CO); return m.ok && m.billed > 0 && !m.coWaiting; });
  if (!open || RUNNING) return Promise.resolve(paidRun([]));
  return cosHere().then(function(l){ return l ? paidRun(l) : { completed: [], queued: 0, paidInFull: [], skipped: [], waiting: true }; });
}
function paidRun(more){
  if (RUNNING) return { completed: [], queued: 0, paidInFull: [], busy: true };
  RUNNING = true;
  var out = { completed: [], queued: 0, paidInFull: [], skipped: [] };
  try {
    var cos = arr(C().changeOrders).concat(arr(C().cos)), now = new Date().toISOString();
    var on = {}; cos.forEach(function(c){ if (c) on[s(c.id)] = 1; }); cos = cos.concat(more.filter(function(c){ return c && !on[s(c.id)]; }));
    var IV2 = invs(); arr(C().projects).forEach(function(p){
      if (!p || p.id == null || CORE.isDone(p.status)) return;
      var mo = CORE.moneyOpen ? CORE.moneyOpen(p, IV2, cos) : null; if (!mo || !mo.ok || !(mo.billed > 0) || mo.coWaiting) return;   /* patch SIGNFIRST: extra work still waits for the customer's signature = not closed by itself */
      if (!W._gcJobTrail || !W._gcJobTrail.ready() || W._gcJobTrail.openOn(p.id)) { out.skipped.push({ id: s(p.id), why: 'still loading, or the close-out screen is open' }); return; }   /* patch JOBTRAIL: never before the papers can be looked at (jobtrail.js asks again when it is there, the server every 15 minutes); on the open screen Finish does it */
      var f = facts(p), pk = s(PICKED[s(p.id)]) > s(p.statusPickedAt) ? s(PICKED[s(p.id)]) : s(p.statusPickedAt);
      if (s(p.reopenedAt) > pk) pk = s(p.reopenedAt);
      var r = CORE.paidCloseout(p, mo, Object.assign({}, f, { paidDay: paidDayOf(p.id) }), lastPayOf(p.id), pk, now);
      if (!r.ok) { out.skipped.push({ id: s(p.id), why: r.why }); return; }
      saveJob(p.id, r.patch); closeTask(p.id);
      out.completed.push(s(p.name || p.id)); out.paidInFull.push(s(p.name || p.id));
      if (!CLOSED[s(p.id)]) out.queued++;
      closedOut(p.id, { name: 'Paid in full' }, r);
      try { W.dispatchEvent(new CustomEvent('gc:job-paid-complete', { detail: { pid: s(p.id), day: r.paidDay } })); } catch (e) {}
    });
    if (out.completed.length) { try { toast('✅ Paid in full → Completed: ' + out.completed.join(', ') + '. The PM’s commission started.'); } catch (e) {} ST.call(W, function(){ paint(true); }, 60); }
  } catch (e) { try { console.warn('[GC] PAIDCHECKS paid rule', e); } catch (x) {} }
  RUNNING = false;
  out.note = out.completed.length ? 'Paid in full → Completed (no closeout tap needed).' : '';
  return out;
}
paidRule.__pmco = true; paidRule.__paid = true;
var SOON = false;
function soon(){ if (SOON) return; SOON = true; ST.call(W, function(){ SOON = false; try { paidRule(); } catch (e) {} }, 400); }   /* after an invoice save (local, one shot — no cloud request of its own) */
try { W.addEventListener('gc:portal-paid', soon); W.addEventListener('gc-sync-updated', soon); } catch (e) {}
/* PAIDCHECKS: paid in full now sets the job Completed, so the "turned in" sweep may ask for the same job's commission while the
   paid-in-full call is still working it out. One call per job at a time: a second call for the same job waits for the first one's
   answer (the queue's own "already worked out" check then holds), never a second queue. */
var QIN = {};
function wrapQueue(){
  var f = W._gcQueueCommissionForJob; if (typeof f !== 'function' || f.__pmcoOne) return;
  var w = function(pid){
    var k = s(pid), self = this, args = arguments;
    var run = function(){ return Promise.resolve().then(function(){ return f.apply(self, args); }); };
    var p = (QIN[k] || Promise.resolve()).then(run, run);
    var mine = QIN[k] = p.then(function(){}, function(){});
    mine.then(function(){ if (QIN[k] === mine) delete QIN[k]; });
    return p;
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__pmcoOne = true; W._gcQueueCommissionForJob = w;
}
function replaceAutoComplete(){
  var f = W._gcAutoCompletePaidJobs; if (f === paidRule) return;
  paidRule.__orig = typeof f === 'function' && !f.__pmco ? f : paidRule.__orig; W._gcAutoCompletePaidJobs = paidRule;
}
function saveMany(ids, patch){
  var apply = function(list){ return (list || []).map(function(x){ return x && ids[s(x.id)] ? Object.assign({}, x, patch, { updatedAt: new Date().toISOString() }) : x; }); };
  var done = false;
  if (W._setProjects) { try { W._setProjects(function(list){ var u = apply(list); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} done = true; return u; }); } catch (e) {} }
  if (!done) { var u = apply(arr(C().projects)); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} }
  try { arr(C().projects).forEach(function(x){ if (ids[s(x.id)]) Object.assign(x, patch); }); } catch (e) {}
}
replaceAutoComplete();
function wrapPay(){ wrapComm(); wrapMyPay(); wrapQueue(); replaceAutoComplete(); }
wrapPay(); ST.call(W, wrapPay, 4000); ST.call(W, wrapPay, 9000);   /* after PAYREVIEW's own wrap (2.5 s) */

W._gcPmCloseout = { paidRule: paidRule, lastPayOf: lastPayOf, picked: PICKED, closedOut: closedOut, facts: facts, cardHtml: cardHtml, paint: paint, guardValue: guardValue, ledgerGate: ledgerGate, decorate: decorate, askPm: askPm, me: me, pmActive: pmActive, reverted: REVERTED, _prev: PREV, _read: freshRead, _save: saveJob, _done: done, closeTask: closeTask, core: CORE };
try { console.log('[GC] ✅ PM closeout: the PM’s own closeout makes a job Complete and releases the PM’s job pay (patch PMCLOSEOUT)'); } catch (e) {}
})();
