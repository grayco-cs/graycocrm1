/* ESTROW screen part: window._gcBidStatus(lead) for every place that shows or counts a bid's status, and the estimate on the bid's own row (📐 My estimating).
   Shown and counted here; written only when a person does something. No timer that calls the cloud, no alert / confirm / prompt. */
(function(){
'use strict';
if (window.__GC_PATCH_ESTROW__) return; window.__GC_PATCH_ESTROW__ = true;
var W = window, D = document, C = W._gcEstRowCore, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, function(){ try { f(); } catch (e) { warn(e); } }, ms || 0); }
function warn(e){ try { console.warn('[GC ESTROW]', e && e.message || e); } catch (x) {} }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money0(v){ return '$' + Math.round(num(v)).toLocaleString('en-US'); }
function money2(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function LA(){ return (W._gcLA && W._gcLA.h) || {}; }
function view(){ try { return localStorage.getItem('grayco_view') || ''; } catch (e) { return ''; } }
var DF = null, YF = null;
function day(at){ var t = Date.parse(s(at)); if (!isFinite(t)) return ''; try { DF = DF || new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }); YF = YF || new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric' }); return DF.format(t) + (YF.format(t) !== YF.format(Date.now()) ? ', ' + YF.format(t) : ''); } catch (e) { return ''; } }

/* ── read once, again only when a list changed ── */
var IX = null, IK = [], NO = 0, TK = { at: 0, raw: '', list: [] }, PL = { v: null, list: [], busy: false };
function builderEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }
function leadsNow(){ var a = []; try { a = W._gcLaLeads ? W._gcLaLeads() : []; } catch (e) {} return a && a.length ? a : arr(crm().leads); }
function takeoffs(){ var n = Date.now(); if (n - TK.at > 5000) { TK.at = n; var r = ''; try { r = localStorage.getItem('gc_takeoff_items') || ''; } catch (e) {} if (r !== TK.raw) { TK.raw = r; try { TK.list = arr(JSON.parse(r || '[]')); } catch (e) { TK.list = []; } } } return TK.list; }
/* the plans people made in PlanBuilder: this computer's copy, read again only when it has a new version; kept to what is needed */
function plansSoon(){
  if (PL.busy || typeof W.idbGet !== 'function') return; var v = ''; try { v = W.__gcKvVer ? s(W.__gcKvVer('gc_pb_plans')) : ''; } catch (e) {}
  if (PL.v === v) return; PL.busy = true;
  Promise.resolve(W.idbGet('gc_pb_plans')).then(function(l){ PL.v = v; PL.busy = false; l = arr(l).filter(function(p){ return p && p.id && !p.deleted && !p.archived; }).map(function(p){ return { id: s(p.id), pid: s(p.pid || (p.crmJob && p.crmJob.pid)), by: s(p.by), createdAt: p.createdAt, updatedAt: p.updatedAt, lines: arr(p.est && p.est.lines).length, total: num(p.est && p.est.total) }; }); if (l.length || PL.list.length) { PL.list = l; repaint(); } }, function(){ PL.v = v; PL.busy = false; });
}
function ix(){
  plansSoon();
  var L = leadsNow(), a = crm().estimates, b = W._gcEstimatesState, c = builderEsts(), p = crm().projects, t = takeoffs(), k = [L, L.length, a, a && a.length, b, b && b.length, c, c.length, p, p && p.length, t, PL.list];
  if (IX && k.every(function(x, i){ return x === IK[i]; })) return IX;
  var by = {}, dd = {}; try { dd = (W._gcxDeadIds && W._gcxDeadIds('estimates')) || {}; } catch (e) {}
  var stamp = function(e){ var x = s(e.updatedAt || e.updated_at), y = s(e.savedAt); return x > y ? x : y; };
  [a, b, c].forEach(function(l){ arr(l).forEach(function(e){ if (!e || !s(e.id)) return; var o = by[e.id]; if (!o || stamp(e) > stamp(o)) by[e.id] = e; }); });
  IK = k; NO++; IX = C.build({ leads: L, estimates: Object.keys(by).map(function(x){ return by[x]; }), projects: p, plans: PL.list, takeoffs: t, isBid: W._gcIsBidLead,
    gone: function(e){ if (dd[e.id]) return true; try { return !!(typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', e.id)); } catch (x) { return false; } } });
  IX.goneId = function(id){ return !!dd[id] || !!by[id] || !!(typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', id)); };
  IX.byLead = {}; L.forEach(function(l){ if (l && l.id) IX.byLead[l.id] = l; });
  return IX;
}
/* { status, why, at (ISO), by, auto (worked out, nobody picked it), est (the estimate's id) }: also for the performance report and the bid portal */
function label(r){ if (!r || !r.why) return ''; var d = day(r.at); return r.why + (d ? ' ' + d : ''); }
W._gcBidStatus = function(l){
  try { var X = ix(); if (typeof l === 'string') l = X.byLead[l]; return X.of(l); } catch (e) { warn(e); return { status: C.stored(l), why: '', at: '', by: '', auto: false, seen: [] }; }
};
W._gcBidStatus.label = function(l){ return label(W._gcBidStatus(l)); };

/* what is saved with a status a person picks: who, when, and what was known then (only something newer moves it again) */
function pick(id, st){
  var l = ix().byLead[id], r = l ? ix().of(l) : { seen: [] }, me = LA().who ? LA().who() : '';
  return { bidStatusAt: nowIso(), bidStatusBy: me, bidStatusSeen: arr(r.seen).slice(-80), bidStatusFor: /^(Won|Lost|No bid)$/.test(st) && l ? ix().group(l).map(function(x){ return x.id; }).filter(function(x){ return x !== id; }) : [] };
}

/* ── one row for one project ── */
function mineOnly(){ try { return !(LA().isAdmin && LA().isAdmin()) && !!(W._gcMyScope && W._gcMyScope.on && W._gcMyScope.on()); } catch (e) { return false; } }
function mayLead(x, person){ if (LA().isAdmin && LA().isAdmin()) return true; var a = low(LA().assigneeOf ? LA().assigneeOf(x) : x.estimator); return !a || a === low(person); }
function groups(list){
  var X = ix(), have = {}, out = [], ids = {}; list.forEach(function(l){ ids[l.id] = 1; });
  list.forEach(function(l){
    if (have[l.id]) return; var g = X.group(l).filter(function(x){ return ids[x.id]; }); if (!g.length) g = [l];
    g.forEach(function(x){ have[x.id] = 1; });
    var score = function(x){ return (arr(x.plansLinks).length || arr(x.docs).length ? 4 : 0) + (s(x.dueToCompany) ? 2 : 0) + (s(x.address) ? 1 : 0); };
    out.push({ lead: g.slice().sort(function(a, b){ return score(b) - score(a) || (s(a.createdAt) < s(b.createdAt) ? -1 : 1); })[0], all: g });
  });
  return out;
}
/* the other leads of the same project a person may open; the ones he may not are only named */
function also(l, person){ return ix().group(l).filter(function(x){ return x.id !== l.id; }).map(function(x){ return { id: x.id, src: s(x.source || x.leadSource) || 'another lead', no: s(x.bidNumber), to: s(x.dueToCompany) && low(x.dueToCompany) !== low(l.dueToCompany) ? s(x.dueToCompany) : '', may: mayLead(x, person) }; }); }
/* amounts: the roles that see estimate amounts today (never a superintendent or the field) */
function seesAmt(){
  try { if (W._gcSeesMoney && W._gcSeesMoney.no && W._gcSeesMoney.no()) return false; } catch (e) {}
  try { if (W._gcCanSeeMoney && W._gcCanSeeMoney()) return true; } catch (e) {}
  var r = ''; try { r = LA().role ? LA().role() : ''; } catch (e) {} return /estimat|project manager|assistant/i.test(r) || !!(LA().isAdmin && LA().isAdmin());
}
function itemsOf(l, person){
  var lim = mineOnly();
  return ix().estimates(l, function(x){ return mayLead(x, person); }).filter(function(x){ if (x.kind !== 'est' || !lim) return true; try { if (W._gcMyScope.estMine(x.e)) return true; } catch (e) {} var o = ix().byLead[x.lead]; return !!o && low(LA().assigneeOf ? LA().assigneeOf(o) : o.estimator) === low(person); });   /* his own bids' and his own estimates (patch MYSCOPE's rule) */
}
function amount(l){ var a = ix().estimates(l).filter(function(x){ return !x.old && x.total > 0; }), z = a.filter(function(x){ return x.sent; })[0] || a[0]; return z ? z.total : 0; }

/* ── files on their way ── */
var UP = {}, UPN = 0, OKX = /\.(pdf|xlsx|xls|csv|docx)$/i;
function repaint(){ UPN++; later(function(){ if (LA().mountDash) LA().mountDash(); }, 0); }
function sig(){ ix(); return NO + '.' + UPN; }
function change(id, f){
  var h = LA(); if (!h.setLeads) return Promise.resolve(false);
  return h.setLeads(function(list){ var hit = false, out = list.map(function(l){ if (!l || l.id !== id) return l; var x = Object.assign({}, l); if (f(x) === false) return l; x.updatedAt = x.savedAt = nowIso(); hit = true; return x; }); return hit ? out : null; });
}
function addFiles(id, files, instead){
  var list = Array.prototype.slice.call(files || []); if (!list.length) return;
  UP[id] = UP[id] || [];
  list.forEach(function(f){ var u = { id: 'oe' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: s(f.name) || 'estimate', file: f, instead: instead || '' };
    if (!OKX.test(u.name)) { u.state = 'no'; u.msg = 'is not a PDF or an Excel file.'; } UP[id].push(u); if (u.state !== 'no') send(id, u); });
  repaint();
}
function send(id, u){
  u.state = 'up'; u.msg = ''; repaint();
  Promise.resolve().then(function(){ if (typeof W._gcStoreFile !== 'function') throw new Error('the file store is not ready'); return u.meta || W._gcStoreFile(u.file, { kind: 'doc', name: u.name }); })
    .then(function(m){ if (!m || !m.ref) throw new Error('the file could not be stored'); u.meta = m; var at = nowIso(), rec = { id: u.id, ref: m.ref, name: u.name, type: s(m.type || u.file.type), size: num(m.size || u.file.size), at: at, by: LA().who ? LA().who() : '' };
      return change(id, function(x){ var a = arr(x.ourEst); if (a.some(function(y){ return y.id === rec.id; })) return false; x.ourEst = a.map(function(y){ return u.instead && y.id === u.instead ? Object.assign({}, y, { removedAt: at, removedBy: rec.by }) : y; }).concat([rec]); }); })   /* the file it takes the place of stays on record */
    .then(function(okd){ if (!okd) throw new Error('the bid could not be saved'); drop(id, u); repaint(); watch(id, u, [4000, 15000, 60000]); })
    .then(null, function(e){ u.state = 'bad'; u.msg = 'could not be saved: ' + (s(e && e.message) || 'no answer') + '.'; repaint(); });
}
function drop(id, u){ UP[id] = arr(UP[id]).filter(function(x){ return x !== u; }); if (!UP[id].length) delete UP[id]; }
/* saved on this computer first, then sent to the company's file store by the CRM's own queue: say so while it has not got there (local reads only) */
function watch(id, u, waits){
  if (typeof W._gcFilesStatus !== 'function' || !waits.length) return;
  later(function(){ Promise.resolve(W._gcFilesStatus()).then(function(st){
    var has = function(l){ return arr(l).some(function(x){ return s(x).indexOf(u.name) === 0; }); }, off = typeof navigator !== 'undefined' && navigator.onLine === false && num(st.waitingToUpload) > 0;
    var why = has(st.tooBigForStorage) ? 'is too big for the file store.' : has(st.refusedType) || has(st.keptBack) ? 'was refused by the file store.' : has(st.waitingAfterError) ? 'has not reached the file store yet.' : off ? 'uploads when you are online again.' : '';
    var on = arr(UP[id]).indexOf(u) > -1;
    if (why) { u.state = 'wait'; u.msg = why + ' It is kept on this computer.'; if (!on) (UP[id] = UP[id] || []).push(u); repaint(); } else if (on) { drop(id, u); repaint(); }
    watch(id, u, why && waits.length === 1 ? [60000] : waits.slice(1));
  }, function(){}); }, waits[0]);
}
function retry(id, uid){ var u = arr(UP[id]).filter(function(x){ return x.id === uid; })[0]; if (!u) return; if (u.state === 'wait') { u.msg = 'is being sent again.'; repaint(); try { Promise.resolve(W._gcFilesUploadNow(true)).then(function(){ watch(id, u, [500, 8000]); }); } catch (e) { warn(e); } } else send(id, u); }
function pickFile(id, instead){
  var i = D.createElement('input'); i.type = 'file'; i.accept = '.pdf,.xlsx,.xls,.csv,.docx,application/pdf'; i.multiple = !instead; i.style.cssText = 'position:fixed;left:-9999px;top:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('aria-hidden', 'true');
  i.onchange = function(){ var f = i.files; addFiles(id, f, instead); i.remove(); }; D.body.appendChild(i); i.click(); later(function(){ if (i.isConnected && !i.files.length) i.remove(); }, 600000);
}

/* ── the row's cells ── */
var btn = function(k, t, tip, x){ return '<button type="button" data-er="' + k + '"' + (x ? ' data-x="' + esc(x) + '"' : '') + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + t + '</button>'; };
function isPdf(x){ return /\.pdf$/i.test(s(x.name)) || /pdf/i.test(s(x.f && x.f.type)); }
function whyHtml(l){ var t = label(ix().of(l)); return t ? '<div class="gc-er-why">' + esc(t) + '</div>' : ''; }
function alsoHtml(l, person){
  var a = also(l, person), tw = ix().twin(l) && [l.address, l.city, l.bidNumber && 'bid ' + s(l.bidNumber)].map(s).filter(Boolean).join(' · '), h = tw ? '<div class="sub gc-er-at"><b>' + esc(tw) + '</b></div>' : ''; if (!a.length) return h;
  return h + '<div class="sub gc-er-also">also from ' + a.map(function(x){ return (x.may ? '<a href="#" data-er="lead" data-x="' + esc(x.id) + '" title="Open that lead too">' + esc(x.src) + (x.no ? ' (' + esc(x.no) + ')' : '') + '</a>' : esc(x.src) + ' (another estimator)') + (x.to ? ', <b>also due to ' + esc(x.to) + '</b>' : ''); }).join(', ') + '</div>';
}
function estHtml(l, person){
  var it = itemsOf(l, person), z = it.filter(function(x){ return !x.old; })[0], st = ix().of(l).status, amt = seesAmt(), h = '';
  /* what was typed when it went out is the bid; our estimate may say something else */
  var bid = st === 'Submitted' ? num((ix().group(l).filter(function(x){ return num(x.bidAmount) > 0; })[0] || {}).bidAmount) : 0;
  if (z) {
    h = '<div class="gc-er-amt">' + (amt && bid > 0 && Math.abs(bid - z.total) >= 1 ? money0(bid) + '<div class="gc-er-none">' + (z.total > 0 ? 'our estimate: ' + money0(z.total) : esc(z.name)) + '</div>' : amt && z.total > 0 ? money0(z.total) : z.kind === 'file' ? '<span class="gc-er-none">' + esc(z.name) + '</span>' : amt ? '<span class="gc-er-none">no amount yet</span>' : 'Estimate') + '</div>'
      + '<div class="gc-er-b">' + btn('pdf', z.kind === 'file' && !isPdf(z) ? 'Open' : 'PDF', 'See the estimate here: ' + z.name) + btn('edit', 'Edit', z.kind === 'file' ? 'Read this file into an estimate you can change' : 'Open this estimate in the builder') + (st === 'Submitted' ? '' : btn('sub', 'Submitted', 'It went out: mark the bid submitted')) + btn('more', 'More ▾', 'Open lead, plans, other estimates') + '</div>';
  } else h = (amt && bid > 0 ? '<div class="gc-er-amt">' + money0(bid) + '</div>' : '') + '<div class="gc-er-b">' + btn('start', 'Start estimate', 'A new estimate tied to this bid') + btn('add', 'Add PDF', 'Our estimate as a PDF or Excel file; you can drop it on this row') + btn('more', 'More ▾', 'Open lead, plans, mark submitted') + '</div>';
  arr(UP[l.id]).forEach(function(u){ h += '<div class="gc-er-up' + (u.state === 'up' ? '' : ' bad') + '" role="status">' + (u.state === 'up' ? 'Saving ' + esc(u.name) + ' …' : esc(u.name) + ' ' + esc(u.msg) + ' ' + (u.state === 'no' ? '' : btn('retry', 'Try again', '', u.id) + ' ') + (u.state === 'wait' ? '' : btn('drop', 'Leave it out', '', u.id))) + '</div>'; });
  return '<div class="gc-er-est">' + h + '</div>';
}

/* ── More ▾ ── */
function closeMenu(focus){ var m = D.getElementById('gc-er-menu'); if (!m) return; var b = m.__btn; m.remove(); if (focus && b && b.isConnected) try { b.focus(); } catch (e) {} }
function menu(l, b, person){
  if (D.getElementById('gc-er-menu')) { var same = D.getElementById('gc-er-menu').__id === l.id; closeMenu(); if (same) return; }
  var it = itemsOf(l, person), z = it.filter(function(x){ return !x.old; })[0], rest = it.filter(function(x){ return x !== z; }), G = also(l, person), amt = seesAmt(), h = '';
  var one = function(k, t, sub, x){ return '<button type="button" role="menuitem" data-er="' + k + '" data-x="' + esc(x || '') + '">' + t + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>'; };
  h += one('lead', 'Open lead', G.length ? s(l.source) : '', l.id) + G.filter(function(x){ return x.may; }).map(function(x){ return one('lead', 'Open the other lead', x.src + (x.no ? ' · ' + x.no : ''), x.id); }).join('');
  var pl = ix().group(l).filter(function(x){ return mayLead(x, person) && (arr(x.plansLinks).length || arr(x.docs).some(function(d){ return d && d.ref; })); })[0];
  h += pl ? one('plans', 'Plans', '', pl.id) : '<div class="n">No plans on this lead yet</div>';
  if (ix().of(l).status !== 'Submitted') h += one('sub', 'Mark submitted', '');
  if (z) h += one('add', 'Add another PDF or Excel file', 'our estimate, only staff see it') + one('start2', 'New estimate', 'from scratch, tied to this bid');
  if (z && z.kind === 'file') h += one('instead', 'Put a newer file in its place', z.name, z.id);
  if (rest.length) h += '<div class="t">Other estimates on this bid</div>' + rest.map(function(x){ return '<div class="r"><span>' + esc(x.name) + '<small>' + esc([amt && x.total > 0 ? money0(x.total) : '', day(x.at), x.read ? 'the file it was read from' : x.old ? 'earlier file' : ''].filter(Boolean).join(' · ')) + '</small></span>' + one('pdf', x.kind === 'file' && !isPdf(x) ? 'Open' : 'PDF', '', x.id) + (x.old ? '' : one('edit', 'Edit', '', x.id)) + '</div>'; }).join('');
  var m = D.createElement('div'); m.id = 'gc-er-menu'; m.setAttribute('role', 'menu'); m.setAttribute('data-gc-keep', '1'); m.__id = l.id; m.__btn = b; m.innerHTML = h; D.body.appendChild(m);
  var r = b.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight; m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; m.style.top = (r.bottom + hh + 6 > innerHeight && r.top - hh - 4 > 8 ? r.top - hh - 4 : Math.max(8, Math.min(r.bottom + 4, innerHeight - hh - 8))) + 'px';
  var f = m.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
}

/* ── going to an estimate and coming back to this same place ── */
var RET = null;
function box(){ var e = D.getElementById('gc-la-dash'); for (e = e && e.parentElement; e && e !== D.body; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return D.scrollingElement || D.documentElement; }
function leaveFor(id){ RET = { id: id, y: box().scrollTop, at: Date.now(), was: false }; }
function back(){ if (!RET || view() !== 'estbuilder') return false; try { W._setView('dashboard'); } catch (e) { return false; } return true; }
/* asked by the card each time it looks (it looks anyway): the page changed? */
function tick(v, fresh){
  if (!RET) return;
  if (v === 'estbuilder') { RET.was = true; return; }
  if (v === 'dashboard') { if ((RET.was || fresh) && D.getElementById('gc-la-dash')) { var r = RET; RET = null; var put = function(){ box().scrollTop = r.y; }; put(); later(put, 250); later(put, 900); } else if (Date.now() - RET.at > 120000) RET = null; return; }
  if (RET.was) RET = null;
}
function openIt(l, x){
  if (!x) return;
  if (x.kind === 'est') { leaveFor(l.id); if (W._gcEST3 && W._gcEST3.open) W._gcEST3.open(x.id); else if (W._gcOpenEstimate) W._gcOpenEstimate(x.id); return; }
  check(l, x);
}
function seeIt(l, x){ if (!x) return; if (x.kind === 'est') { if (typeof W._gcEstPdfOpen === 'function') { leaveFor(l.id); W._gcEstPdfOpen(x.e); } return; }   /* its own Edit button leads back here too */ if (typeof W._gcOpenRef === 'function') W._gcOpenRef(x.f.ref, x.name); }
function start(l, fresh){
  leaveFor(l.id);
  try { if (!fresh && W._gcPortalStage && W._gcPortalStage.start) { W._gcPortalStage.start(l.id); return; } } catch (e) { warn(e); }
  if (W._gcEST3 && W._gcEST3.newEst) W._gcEST3.newEst('', { leadId: s(l.id), by: LA().who ? LA().who() : '', name: s(l.name || l.title), client: s(l.client || l.dueToCompany), address: [l.address, l.city, l.state, l.zip].map(s).filter(Boolean).join(', '), due: s(l.bidDue).slice(0, 10) });
}

/* ── an estimate made elsewhere → one we can change here: read by the CRM's own reader, checked by a person, the total held against the paper ── */
var CK = null;
function check(l, x){
  shut(); var o = D.createElement('div'); o.id = 'gc-er-check'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Check our estimate'); o.setAttribute('data-gc-keep', '1');
  o.innerHTML = '<div class="h"><button type="button" data-er="ckback">← Back</button><div><b>Check our estimate</b><span>' + esc(x.name) + ' · ' + esc(l.name) + '</span></div><button type="button" data-er="ckfile">Open the file</button></div><div class="b"><div class="c" role="status">Reading the file …</div></div>';
  D.body.appendChild(o); css(); CK = { o: o, l: l, x: x, lines: [], paper: 0 }; var K = CK;
  try { o.querySelector('button').focus(); } catch (e) {}
  var T = W._gcEstin && W._gcEstin._t;
  if (!T || typeof W._gcFileBlob !== 'function') { K.none = 'The reader is not ready on this page.'; draw(); return; }
  Promise.resolve(W._gcFileBlob(x.f.ref)).then(function(b){ if (!b) throw new Error('the file is not here yet'); return T.ingest(new File([b], x.name, { type: x.f.type || b.type }), { leadId: l.id }); })
    .then(function(r){ if (CK !== K) return; K.res = r;
      if (!r || !r.ok) { K.none = 'This file cannot be read' + (r && r.error ? ': ' + s(r.error) : '.'); return draw(); }
      K.lines = arr(r.rd.lines).map(function(y){ var q = num(y.qty) || 1; return { d: s(y.desc), q: q, u: s(y.unit), c: r2(y.charge), cat: s(y.cat), type: s(y.type) }; });
      K.paper = /No total on the paper/i.test(s(r.rd.why)) ? 0 : r2(r.rd.total); if (!K.paper && !K.lines.length) K.none = 'No price lines could be read from this file.'; else if (!K.lines.length) K.none = 'Only the total could be read from this file.'; K.scan = !!r.rd.fromScan; draw(); },
      function(e){ if (CK !== K) return; K.none = 'This file cannot be read right now: ' + (s(e && e.message) || 'no answer') + '.'; draw(); });
}
function shut(){ if (!CK) return; CK.o.remove(); CK = null; }
function lineRow(y, i){ return '<tr data-i="' + i + '"><td><input data-er-l="d" aria-label="What" value="' + esc(y.d) + '"></td><td><input data-er-l="q" inputmode="decimal" aria-label="How many" value="' + esc(y.q) + '"></td><td><input data-er-l="u" aria-label="Unit" value="' + esc(y.u) + '"></td><td><input data-er-l="c" inputmode="decimal" aria-label="Price of the line" value="' + esc(y.c) + '"></td><td><button type="button" data-er="ckdel" title="Leave this line out" aria-label="Leave this line out">✕</button></td></tr>'; }
function draw(){
  var K = CK, h = ''; if (!K) return;
  if (K.none) h += '<div class="gc-er-bad">' + esc(K.none) + ' Type its lines here, or keep the file and type only its total.</div>';
  if (K.res && K.res.have) h += '<div class="gc-er-bad">' + (K.res.similar ? 'An estimate like this one is already in the CRM' : 'This file is already an estimate in the CRM') + ': "' + esc(K.res.have.name) + '". <button type="button" data-er="ckhave">Open that one</button></div>';
  h += '<div class="c"><p>' + (K.lines.length ? 'These lines were read from the file' + (K.scan ? ' (a scan: look at every number)' : '') + '. ' : '') + 'Compare them with the paper before you save. The prices are the ones on the paper, not our cost.</p><table><thead><tr><th>What</th><th>Qty</th><th>Unit</th><th>Price</th><th></th></tr></thead><tbody>' + K.lines.map(lineRow).join('') + '</tbody></table><button type="button" data-er="ckadd">Add a line</button></div>'
    + '<div class="c" data-er-sum></div>';
  K.o.querySelector('.b').innerHTML = h; sum();
}
function sum(){
  var K = CK; if (!K) return; var t = r2(K.lines.reduce(function(a, y){ return a + num(y.c); }, 0)), d = r2(t - K.paper), e = K.o.querySelector('[data-er-sum]'); if (!e) return;
  var h = '<div class="s"><span>Lines</span><b>' + money2(t) + '</b></div><div class="s"><span>Total on the paper</span><b>' + (K.paper ? money2(K.paper) : 'none found') + '</b></div>'
    + (!K.lines.length ? '' : !K.paper ? '<div class="gc-er-bad">The file shows no total to compare with. Check the sum yourself.</div>' : Math.abs(d) < 0.01 ? '<div class="gc-er-good">The lines match the total on the paper.</div>' : '<div class="gc-er-bad">Not the same: the lines are ' + money2(Math.abs(d)) + (d > 0 ? ' more' : ' less') + ' than the paper.</div>')
    + '<div class="f"><button type="button" class="go" data-er="save"' + (K.lines.length && t > 0 ? '' : ' disabled') + '>' + (K.paper && Math.abs(d) >= 0.01 ? 'Save with ' + money2(t) : 'Save and open in the builder') + '</button>'
    + '<label>Or keep the file and only its total <input data-er-tot inputmode="decimal" value="' + esc(K.x.f.amount || K.paper || '') + '" placeholder="0.00"></label><button type="button" data-er="cktot">Keep the total</button></div>';
  if (e.__h !== h) { e.__h = h; e.innerHTML = h; }
}
function putEst(est){
  var has = function(l){ return arr(l).some(function(x){ return x && x.id === est.id; }); }, add = function(l){ l = arr(l).slice(); if (!has(l)) l.unshift(est); return l; }, done = false;
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('estimate from a file'); } catch (e) {} later(function(){ W.__GC_MANUAL_SAVE__ = false; }, 1500);
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(add); done = true; } } catch (e) { warn(e); }
  try { if (Array.isArray(crm().estimates)) W._crm.estimates = add(crm().estimates); } catch (e) {}
  if (done) return Promise.resolve(true);
  return Promise.resolve(W.idbGet ? W.idbGet('estimates') : []).then(function(v){ var a = add(v); try { W.idbSet('estimates', a); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('estimates', a); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', a); } catch (e) {} return true; });
}
function saveCheck(){
  var K = CK; if (!K || K.busy) return; var L = K.lines.filter(function(y){ return s(y.d) || num(y.c); }), t = r2(L.reduce(function(a, y){ return a + num(y.c); }, 0)); if (!L.length || !(t > 0)) return; K.busy = true;
  var T = W._gcEstin._t, r = K.res || {}, x = K.x, me = LA().who ? LA().who() : '', rd = Object.assign({ f: {}, conf: 'medium', why: '' }, r.rd || {}, { lines: L.map(function(y){ var q = num(y.q) || 1; return { desc: s(y.d) || 'Line without a name', qty: q, unit: s(y.u), charge: r2(y.c), cost: num(y.c) / q, cat: s(y.cat) || 'General', type: 'sub' }; }), total: t, sum: t });
  var est = T.estimateFrom(rd, { key: 'up:' + (r.hash || x.f.ref), name: x.name, title: s(K.l.name || K.l.title), leadId: K.l.id, by: me, source: 'upload', ref: x.f.ref, type: x.f.type });
  if (r.have || ix().goneId(est.id)) est.id += '_' + Date.now().toString(36);
  est.status = 'draft'; est.estinHold = true; est.estinReview = false; est.leadId = s(K.l.id); est.createdBy = me; est.fromOurFile = x.id; est.updatedAt = est.savedAt = est.firstSavedAt = nowIso();
  est.estinWhy = K.paper && Math.abs(t - K.paper) >= 0.01 ? 'Checked by ' + (me || 'a person') + ': the lines are ' + money2(t) + ', the paper says ' + money2(K.paper) : 'Checked by ' + (me || 'a person') + ' against the paper';
  Promise.resolve(putEst(est)).then(function(){ var l = K.l; shut(); leaveFor(l.id); if (W._gcEST3 && W._gcEST3.open) W._gcEST3.open(est.id); }, function(e){ K.busy = false; warn(e); });
}
function saveTotal(){
  var K = CK, i = K && K.o.querySelector('[data-er-tot]'), v = r2(i && i.value); if (!K || !(v > 0)) { if (i) i.focus(); return; }
  change(K.x.lead || K.l.id, function(x){ x.ourEst = arr(x.ourEst).map(function(f){ return f && f.id === K.x.id ? Object.assign({}, f, { amount: v, amountBy: LA().who ? LA().who() : '', amountAt: nowIso() }) : f; }); }).then(function(okd){ if (CK === K) { if (okd) shut(); else { K.none = 'The total could not be saved. Try again.'; draw(); } } repaint(); });
}

/* ── clicks, drops, typing ── */
function personNow(){ return LA().person ? LA().person() : ''; }
function act(k, l, x, b){
  var it = function(){ var a = itemsOf(l, personNow()); return x ? a.filter(function(y){ return y.id === x; })[0] : a.filter(function(y){ return !y.old; })[0]; };
  if (k === 'more') return menu(l, b, personNow());
  var from = D.getElementById('gc-er-menu'), anchor = from && from.contains(b) ? from.__btn : b; closeMenu();
  if (k === 'pdf') seeIt(l, it()); else if (k === 'edit') openIt(l, it()); else if (k === 'start') start(l); else if (k === 'start2') start(l, true); else if (k === 'add') pickFile(l.id); else if (k === 'instead') pickFile(l.id, x);
  else if (k === 'sub') LA().markSubmitted(l.id, anchor); else if (k === 'lead') LA().openLead(x || l.id); else if (k === 'plans') LA().openPlans(x || l.id);
  else if (k === 'retry') retry(l.id, x); else if (k === 'drop') { var u = arr(UP[l.id]).filter(function(y){ return y.id === x; })[0]; if (u) { drop(l.id, u); repaint(); } }
}
D.addEventListener('click', function(ev){
  var t = ev.target, b = t && t.closest ? t.closest('[data-er]') : null, m = D.getElementById('gc-er-menu');
  if (!b) { if (m && !m.contains(t)) closeMenu(); var fl = t && t.closest ? t.closest('[data-er-file]') : null; if (fl) { ev.preventDefault(); ev.stopPropagation(); if (typeof W._gcOpenRef === 'function') W._gcOpenRef(fl.getAttribute('data-er-file'), fl.getAttribute('data-x')); } return; }
  var k = b.getAttribute('data-er'), x = b.getAttribute('data-x') || '';
  if (CK && CK.o.contains(b)) { ev.preventDefault(); ev.stopPropagation();
    if (k === 'ckback') shut(); else if (k === 'ckfile') seeIt(CK.l, CK.x); else if (k === 'ckhave') { var h = CK.res.have, l0 = CK.l; shut(); leaveFor(l0.id); W._gcEST3.open(h.id); } else if (k === 'ckadd') { CK.lines.push({ d: '', q: 1, u: '', c: 0 }); draw(); var a = CK.o.querySelectorAll('[data-er-l="d"]'); a[a.length - 1].focus(); } else if (k === 'ckdel') { CK.lines.splice(+b.closest('tr').getAttribute('data-i'), 1); draw(); } else if (k === 'save') saveCheck(); else if (k === 'cktot') saveTotal(); return; }
  var tr = b.closest('#gc-la-dash tr[data-id]'), id = tr ? tr.getAttribute('data-id') : m && m.contains(b) ? m.__id : ''; if (!id) return;
  ev.preventDefault(); ev.stopPropagation(); var l = ix().byLead[id]; if (l) act(k, l, x, b);
}, true);
D.addEventListener('input', function(ev){ var t = ev.target, k = CK && t && t.getAttribute && t.getAttribute('data-er-l'); if (!k || !CK.o.contains(t)) return; var y = CK.lines[+t.closest('tr').getAttribute('data-i')]; if (!y) return; y[k] = k === 'c' ? num(t.value) : t.value; if (k === 'c') sum(); }, true);
D.addEventListener('keydown', function(ev){ if (ev.key !== 'Escape') return; if (D.getElementById('gc-er-menu')) { ev.stopPropagation(); closeMenu(true); } else if (CK && !D.getElementById('gc-est-pdfview')) { ev.stopPropagation(); shut(); } }, true);
W.addEventListener('popstate', function(){ closeMenu(); });
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function(n){ D.addEventListener(n, function(ev){
  var tr = ev.target && ev.target.closest ? ev.target.closest('#gc-la-dash tr[data-id]') : null; if (!tr || !ev.dataTransfer || Array.prototype.indexOf.call(ev.dataTransfer.types || [], 'Files') < 0) return;
  ev.preventDefault(); ev.stopPropagation(); tr.classList.toggle('gc-er-drop', n === 'dragenter' || n === 'dragover'); if (n === 'drop') addFiles(tr.getAttribute('data-id'), ev.dataTransfer.files);
}, true); });

/* ── Leads: the same words there ── */
/* on the lead's own page: our own files stay in reach after the bid is won or lost and left the card (who may see the amounts and the lead only) */
function fileLine(l, stage){
  if (stage !== undefined || !seesAmt() || !mayLead(l, LA().who ? LA().who() : '')) return ''; var a = arr(l.ourEst).filter(function(f){ return f && s(f.ref) && !f.removedAt; }); if (!a.length) return '';
  return '<div class="note">Our estimate (staff only): ' + a.map(function(f){ return '<a href="#" data-er-file="' + esc(f.ref) + '" data-x="' + esc(f.name) + '">' + esc(f.name) + '</a>' + (num(f.amount) > 0 ? ' ' + money0(f.amount) : ''); }).join(', ') + '</div>';
}
function chip(l, stage){
  try { if (!l || !W._gcIsBidLead || !W._gcIsBidLead(l)) return ''; var r = W._gcBidStatus(l); if (stage === undefined ? r.status !== 'Estimating' && r.status !== 'Submitted' : r.status !== 'Estimating' && r.status !== 'Submitted' && !(r.status === 'Reviewing' && /^(Estimating|Estimate Sent)$/.test(stage))) return fileLine(l, stage); var t = label(r), full = 'Bid: ' + r.status + (t && low(t).indexOf(low(r.status)) !== 0 ? ', ' + t : day(r.at) ? ' ' + day(r.at) : '');
    if (stage === r.status) return '';   /* the list says it already */
    return '<div class="gclu-nt" data-er-chip="' + esc(l.id) + '" title="' + esc(full) + '">' + esc(stage === undefined ? full : 'Bid: ' + r.status) + '</div>' + fileLine(l, stage); } catch (e) { return ''; }
}
function css(){
  if (D.getElementById('gc-er-css')) return; var e = D.createElement('style'); e.id = 'gc-er-css';
  e.textContent = '#root #gc-la-dash td,#root #gc-la-dash td .sub{white-space:normal!important}@media (min-width:641px){#root #gc-la-dash table{table-layout:fixed!important}#root #gc-la-dash th:nth-child(2){width:150px!important}#root #gc-la-dash th:nth-child(3){width:18%!important}#root #gc-la-dash th:nth-child(4){width:138px!important}#root #gc-la-dash th:nth-child(5){width:292px!important}}@media (min-width:641px) and (max-width:1199px){#root #gc-la-dash th:nth-child(5){width:190px!important}}'   /* the page's own table rules put every cell on one line: the due time was cut off */
    + '#gc-la-dash .gc-er-why{color:#64748b;font-size:11px;margin-top:3px;white-space:normal}#gc-la-dash .gc-er-amt{font-weight:800;font-size:14px;margin-bottom:4px;overflow-wrap:anywhere}#gc-la-dash .gc-er-none{font-weight:600;font-size:12px;color:#475569}#gc-la-dash .gc-er-b{display:flex;flex-wrap:wrap;gap:5px}#gc-la-dash .gc-er-b button,#gc-la-dash .gc-er-up button{white-space:nowrap;color:#1f2937;margin:0;font-size:12px;padding:4px 9px;min-height:30px}'
    + '#gc-la-dash .gc-er-b button:hover,#gc-er-menu button:hover{background:#f1f5f9}#gc-la-dash [data-er]:focus-visible,#gc-er-menu button:focus-visible,#gc-er-check button:focus-visible,#gc-er-check input:focus-visible{outline:2px solid #b45309;outline-offset:1px}#gc-la-dash .gc-er-also a{color:#1d4ed8}#gc-la-dash .gc-er-up{margin-top:5px;font-size:12px;color:#475569;overflow-wrap:anywhere}#gc-la-dash .gc-er-up.bad{color:#991b1b;font-weight:600}#gc-la-dash tr.gc-er-drop td{background:#fef9c3}'
    + '#gc-er-menu{position:fixed;z-index:100002;background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.18);padding:6px;width:300px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;box-sizing:border-box;font:14px/1.35 Inter,Segoe UI,Arial,sans-serif}#gc-er-menu button{display:block;width:100%;text-align:left;background:#fff;border:0;border-radius:7px;padding:9px 10px;font:600 14px/1.3 inherit;font-family:inherit;color:inherit;cursor:pointer;min-height:40px}#gc-er-menu small{display:block;color:#64748b;font-size:12px;font-weight:500;overflow-wrap:anywhere}#gc-er-menu .n{padding:9px 10px;color:#64748b}#gc-er-menu .t{border-top:1px solid #e2e8f0;margin-top:4px;padding:8px 10px 2px;font-size:12px;font-weight:700;color:#64748b}#gc-er-menu .r{display:flex;align-items:center;gap:4px;padding-left:10px}#gc-er-menu .r span{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:600}#gc-er-menu .r button{width:auto;border:1px solid #cbd5e1;padding:5px 9px;min-height:34px;font-size:13px}'
    + '#gc-er-check{position:fixed;inset:0;z-index:2147483100;background:#f6f7f9;color:#1f2937;display:flex;flex-direction:column;font:15px/1.45 Inter,Segoe UI,Arial,sans-serif}#gc-er-check .h{display:flex;flex-wrap:wrap;align-items:center;gap:10px;background:#fff;border-bottom:1px solid #e2e8f0;padding:10px 14px;padding-top:max(10px,env(safe-area-inset-top,0px))}#gc-er-check .h>div{flex:1;min-width:160px}#gc-er-check .h span{display:block;color:#64748b;font-size:13px;overflow-wrap:anywhere}#gc-er-check .b{flex:1;overflow:auto;padding:14px;max-width:900px;width:100%;margin:0 auto;box-sizing:border-box}#gc-er-check .c{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:12px}#gc-er-check p{margin:0 0 10px}'
    + '#gc-er-check button{border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;min-height:40px;padding:6px 14px;font:600 14px inherit;font-family:inherit;cursor:pointer}#gc-er-check button.go{background:#166534;border-color:#166534;color:#fff}#gc-er-check button:disabled{opacity:.5;cursor:default}#gc-er-check table{width:100%;border-collapse:collapse;margin-bottom:10px}#gc-er-check th{text-align:left;font-size:12px;color:#64748b;padding:2px 4px}#gc-er-check td{padding:3px 4px}#gc-er-check th:nth-child(2),#gc-er-check td:nth-child(2){width:74px}#gc-er-check th:nth-child(3),#gc-er-check td:nth-child(3){width:74px}#gc-er-check th:nth-child(4),#gc-er-check td:nth-child(4){width:120px}#gc-er-check td:nth-child(5){width:46px}#gc-er-check input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:7px;padding:8px;font:16px inherit;font-family:inherit;background:#fff;color:inherit}'
    + '#gc-er-check .s{display:flex;justify-content:space-between;gap:12px;padding:3px 0;font-size:16px}#gc-er-check .f{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px}#gc-er-check .f label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:#475569}#gc-er-check .f input{width:130px}#gc-er-check .gc-er-bad{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:8px;padding:9px 12px;margin:8px 0;font-weight:600}#gc-er-check .gc-er-good{background:#f0fdf4;border:1px solid #86efac;color:#166534;border-radius:8px;padding:9px 12px;margin:8px 0;font-weight:600}'
    + '@media (max-width:640px){#gc-er-check table,#gc-er-check tbody{display:block}#gc-er-check thead{display:none}#gc-er-check tr{display:grid;grid-template-columns:1fr 1fr 1.6fr 46px;gap:4px;border-bottom:1px solid #e2e8f0;padding:6px 0}#gc-er-check td,#gc-er-check td:nth-child(n){width:auto;padding:0}#gc-er-check td:first-child{grid-column:1/-1}#gc-la-dash .gc-er-b button{min-height:40px;padding:6px 12px;font-size:14px}}';
  (D.head || D.documentElement).appendChild(e);
}
W._gcEstRow = { sig: sig, css: css, groups: groups, whyHtml: whyHtml, alsoHtml: alsoHtml, estHtml: estHtml, amount: amount, pick: pick, chip: chip, tick: tick, back: back, forget: function(){ RET = null; }, backLabel: function(){ return RET && view() === 'estbuilder' ? (LA().isAdmin && LA().isAdmin() ? '← Back to estimating' : '← Back to my estimating') : ''; },
  add: addFiles, estimates: function(l){ return ix().estimates(typeof l === 'string' ? ix().byLead[l] : l); }, state: function(){ return { builds: NO, plans: PL.list.length, up: UP }; } };
try { console.log('[GC] The estimate on the bid\'s row, the status by itself (patch ESTROW) ready'); } catch (e) {}
})();
