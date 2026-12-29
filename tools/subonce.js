/* __GC_PATCH_SUBONCE__ — ✅ COMPLETE & INVOICE ON THE SCHEDULE BOOKS ONLY WHAT IS LEFT OF THE SUB'S BID   (patch SUBONCE, tools/patch_SUBONCE.py, owner 12/28)
   The numbers come from the one rule in /onesource-core.js (GCOneSrc.sub.left): agreed amount + approved change orders − every bill of that sub on the job.
     press(o, go)   the button: asks how much is due for this part (never more than what is left), then go(addBill, words); go(null, words) = only complete
     undo(o)        a completed item opened again: the bill this button made is void while nobody has approved it, so the amount is free again
     match(bill)    the sub's own bill (portal, e-mail) that is plainly the one this button made goes on it; anything else stays its own bill and a person is asked
     card(id)       the question on the new bill's own card in ✅ Approvals: "Is this the bill for Drywall hang ($2,250)?" Yes / No, for whoever decides that bill
     answer(id, ids) / takeBack(id)   ids = the bills it is the same as, none = another bill; takeBack = Undo
     prefill(pid, name)   the sub invoice form: what is left of the bid
     can(job)       admins, the office and a PM on his own job; everybody else only marks complete and sees no amount. By role only; no timers, no cloud calls.
   This text is word for word in tools/subonce.js and index.html. */
(function(W, D){
'use strict';
if (W.__GC_PATCH_SUBONCE__) return; W.__GC_PATCH_SUBONCE__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ n = r2(n); return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function core(){ return W.GCOneSrc && W.GCOneSrc.sub ? W.GCOneSrc : null; }
function now(){ return new Date().toISOString(); }
function day(){ if (typeof W._gcDay === 'function') try { return W._gcDay(); } catch (e) {} var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function meName(){ try { var u = W._gcMeUser && W._gcMeUser(); if (u && s(u.name)) return s(u.name); } catch (e) {} return ''; }
function queue(){ try { return arr(JSON.parse(W.localStorage.getItem('gc_sub_approvals') || '[]')); } catch (e) { return []; } }
function saveQueue(q){ try { W.localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); } catch (e) {} }
function gone(){ try { return W._gcInvTombstones ? W._gcInvTombstones() : []; } catch (e) { return []; } }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId)); }
function invs(){ return arr(crm().invoices || crm().invs); }
function jobOf(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }

/* who: true = the step with the amounts · false = only marks complete · 'wait' = the page does not know yet */
function can(p){
  try {
    var M = W._gcSeesMoney, st = M && M.state ? M.state() : ''; if (st === 'no') return false; if (st === 'wait') return 'wait';
    if (W._gcNoCustMoney && W._gcNoCustMoney()) return false;
    if (W._gcProjSeesAll && W._gcProjSeesAll()) return true;
    var P = W._gcPMNoCo, v = (W._gcProjViewer && W._gcProjViewer()) || {}, r = low(v.role);
    if (!P || P.apm() && /assist|\bapm\b/.test(r)) return false;
    return (P.on() || /project\s*manager|\bpm\b/.test(r)) && P.own(p) === true;
  } catch (e) { return false; }
}
/* the one rule, on this job's records only */
function data(p, list){
  var pid = s(p.id), mine = function(l){ return arr(l).filter(function(x){ return pidOf(x) === pid; }); }, c = crm();
  return core().norm({ projects: [p], invoices: mine(list || invs()), changeOrders: mine(arr(c.changeOrders).concat(arr(c.cos))), expenses: mine(c.expenses), gcAcctRegister: mine(W._gcCostRegister ? W._gcCostRegister() : c.gcAcctRegister),
    subs: arr(c.subs).concat(arr(c.vendors)), gc_sub_approvals: queue(), goneInvs: gone() });
}
function left(p, sub, list){ return core() && p ? core().sub.left(data(p, list), p, { subId: s(sub.subId), name: s(sub.name) }) : null; }
function prefill(pid, name){ try { var L = left(jobOf(pid), { name: name }); return L && L.left > 0 ? String(L.left) : ''; } catch (e) { return ''; } }

/* a bill made by this button for one item (bills from before carry no item id and are left alone) */
function made(b){ return low(b.type) === 'sub' && s(b.schedId) !== ''; }
function live(b){ return core() ? core().sub.live(b) : !/void|denied|rejected|cancel/.test(low(b.status)); }
function decided(b){ var q = queue().filter(function(a){ return s(a.invId || a.id) === s(b.id); })[0];
  return b._pmApproved === true || b.approved === true || b.paid === true || num(b.amountPaid) > 0 || arr(b.payments).length > 0 || !/^(|received|draft|new|pending|pending_pm)$/.test(low(b.status)) || !!(q && !/^(|pending|pending_pm|needs_office_match)$/.test(low(q.status))); }
/* is this the bill of that item? (one bill of the sub can stand for several items) */
function forItem(b, id){ return s(b.schedId) === id || Array.isArray(b.soItems) && b.soItems.map(s).indexOf(id) > -1; }
function ofItem(it){ return invs().filter(function(b){ return made(b) && live(b) && forItem(b, s(it.id)); })[0] || null; }
function billOf(id){ return invs().filter(function(b){ return s(b.id) === s(id); })[0] || null; }
function rowOf(id){ return queue().filter(function(a){ return s(a.invId || a.id) === s(id); })[0] || null; }
function newId(base){ var used = {}, id = base, n = 1; invs().forEach(function(b){ used[s(b.id)] = 1; }); gone().forEach(function(x){ used[s(x)] = 1; }); queue().forEach(function(a){ used[s(a.invId || a.id)] = 1; });   /* a void one is remembered there also while the list is catching up */ while (used[id]) id = base + '-' + (++n); return id; }
function setInvs(f){
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('sub bill'); setTimeout(function(){ W.__GC_MANUAL_SAVE__ = false; }, 2000); } catch (e) {}   /* a person's own save, like the other money buttons: on this device and in the cloud at once, so an older copy does not bring the old list back */
  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ var n = f(Array.isArray(l) ? l : []); try { if (W.idbSet) W.idbSet('invs', n); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('invs', n); } catch (e) {} return n; });
  show(f);
}
/* this page's own copy at once, so the next press already counts it */
function show(f){ try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = f(W._crm.invoices); } catch (e) {} }

/* the sub's other open work on this job; a run of days is one item */
function others(o, w){
  var it = o.item, K = core().sub, g = s(it.groupId), more = {}, days = 0;
  arr(o.sched).forEach(function(x){
    if (pidOf(x) !== s(o.job.id) || s(x.id) === s(it.id) || x.completed || x.deleted || x.archived || x._gcDerived || !(s(x.vendor) || s(x.subId)) || !K.is(w, { subId: x.subId, vendor: x.vendor })) return;
    if (g && s(x.groupId) === g) days++; else more[s(x.groupId) || s(x.id)] = 1; });
  return { items: Object.keys(more).length, days: days };
}
function words(L, m, title){
  return L.name + ': bid ' + usd(L.bid) + (L.cos ? ' plus change orders ' + usd(L.cos) : '') + ', billed so far ' + usd(L.billed) + ', left ' + usd(L.left) + '. ' +
    (m.items ? 'This sub has ' + m.items + ' more item' + (m.items === 1 ? '' : 's') + ' on the schedule. ' : '') + (m.days ? '“' + title + '” has ' + m.days + ' more day' + (m.days === 1 ? '' : 's') + ' on the schedule. ' : '') +
    (m.items || m.days ? 'How much is due for this part?' : 'This is their last item on the schedule. How much is due?');
}
function billFor(o, L, amt){
  var it = o.item, p = o.job, id = newId('INVSCH-' + s(it.id)), K = core().sub;
  var rec = arr(crm().subs).concat(arr(crm().vendors)).filter(function(r){ return L.who.ids[s(r.id)]; }).sort(function(a, b){ return (/^SBP/.test(s(a.id)) ? 1 : 0) - (/^SBP/.test(s(b.id)) ? 1 : 0); })[0];
  var row = arr(p.subs).filter(function(r){ return K.is(L.who, r); })[0] || {};
  return { id: id, pid: p.id, type: 'sub', sub: s(rec && rec.name) || s(row.name) || o.sub, subId: s(rec && rec.id) || s(row.subId), po: s(p.autoPO), amt: r2(amt), desc: s(it.title) + ' — ' + s(p.name) + ' — from schedule',
    recvDate: day(), status: 'received', by: 'system', files: [], source: 'schedule', schedId: s(it.id), notDup: L.bills.map(function(b){ return s(b.id); }).filter(Boolean) /* these were in "billed so far" */, madeBy: meName(), createdAt: now(), updatedAt: now() };
}
/* the bill into the list: once, and never above what is left when it gets there */
function adder(p, w, bill){ return function(l){
  l = Array.isArray(l) ? l : []; if (l.some(function(x){ return x && s(x.id) === bill.id; })) return l;
  var L = core().sub.left(data(p, l), p, w), a = Math.min(bill.amt, L.left); return a > 0 ? [a === bill.amt ? bill : Object.assign({}, bill, { amt: r2(a) })].concat(l) : l; }; }

var CSS = '#gc-subonce{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:15px/1.45 system-ui,-apple-system,sans-serif}' +
  '#gc-subonce .so-c{background:#fff;color:#111827;border-radius:14px;width:100%;max-width:440px;max-height:92vh;overflow:auto;box-sizing:border-box;padding:16px;box-shadow:0 16px 48px rgba(0,0,0,.3)}' +
  '#gc-subonce .so-t{display:flex;align-items:flex-start;gap:8px;font-weight:700;font-size:17px}#gc-subonce .so-t span{flex:1;overflow-wrap:anywhere}#gc-subonce .so-x{border:0;background:none;color:#4b5563;font-size:18px;min-width:44px;min-height:44px;margin:-10px -10px 0 0;cursor:pointer}' +
  '#gc-subonce p{margin:6px 0 14px;overflow-wrap:anywhere}#gc-subonce .so-b{display:block;width:100%;min-height:46px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#111827;font:600 15px system-ui,-apple-system,sans-serif;padding:8px 12px;cursor:pointer;margin:0 0 10px}' +
  '#gc-subonce .so-g{background:#15803d;border-color:#15803d;color:#fff}#gc-subonce .so-r{display:flex;gap:8px;margin:0 0 10px}#gc-subonce .so-r label{flex:1;position:relative;min-width:0}#gc-subonce .so-r label i{position:absolute;left:12px;top:12px;font-style:normal;color:#4b5563}' +
  '#gc-subonce .so-r input{width:100%;box-sizing:border-box;min-height:46px;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px 8px 26px;font-size:16px;color:#111827;background:#fff}#gc-subonce .so-r .so-b{width:auto;margin:0}#gc-subonce .so-m{color:#b45309;font-weight:600;min-height:0}#gc-subonce .so-m:not(:empty){margin:0 0 10px}#gc-subonce .so-n{color:#4b5563;font-size:13px;margin:0}' +
  '.so-q{background:#fffbeb;border:1px solid #f59e0b;border-radius:10px;padding:10px 12px;margin:8px 0;color:#111827;font:14px/1.4 system-ui,-apple-system,sans-serif;overflow-wrap:anywhere}.so-q b{display:block}.so-q small{display:block;font-size:13px;color:#4b5563}.so-q>div:not(:empty){display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.so-q .so-qm{color:#b45309;font-weight:600}.so-q .so-qo{display:block;color:#b45309;font-weight:600;margin-top:6px}' +
  '.so-q .so-qb{min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#111827;font:600 14px system-ui,-apple-system,sans-serif;padding:8px 14px;cursor:pointer;text-align:left}.so-q .so-qg{background:#15803d;border-color:#15803d;color:#fff}' +
  '.so-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483001;background:#166534;color:#fff;border-radius:10px;padding:10px 14px;font:600 14px system-ui,-apple-system,sans-serif;width:max-content;max-width:90vw;box-sizing:border-box;display:flex;gap:10px;align-items:center}.so-toast button{flex:none;width:auto;min-height:40px;border:0;border-radius:8px;background:#fff;color:#14532d;font:700 14px system-ui,-apple-system,sans-serif;padding:6px 12px;white-space:nowrap;cursor:pointer}';
function css(){ if (!D.getElementById('gc-subonce-css')) { var st = D.createElement('style'); st.id = 'gc-subonce-css'; st.textContent = CSS; D.head.appendChild(st); } }
function ask(o, L, go){
  if (D.getElementById('gc-subonce')) return;
  css();
  var m = others(o, L.who), last = !m.items && !m.days, title = s(o.item.title), done = false, el = D.createElement('div'); el.id = 'gc-subonce'; el.setAttribute('data-gc-keep', '1');
  el.innerHTML = '<div class="so-c" role="dialog" aria-modal="true" aria-label="What is due to the sub"><div class="so-t"><span>✅ ' + esc(title) + '</span><button type="button" class="so-x" data-so="x" aria-label="Close">✕</button></div><p data-so-say></p>' +
    '<button type="button" class="so-b so-g" data-so="all">All that is left</button><div class="so-r"><label><i>$</i><input data-so-amt inputmode="decimal" autocomplete="off" aria-label="Amount due for this part" placeholder="Amount"></label><button type="button" class="so-b" data-so="amt">Bill this amount</button></div>' +
    '<div class="so-m" data-so-msg role="status"></div><button type="button" class="so-b" data-so="none">No bill now, only mark complete</button><p class="so-n">The bill waits in Approvals. Nothing is paid by itself.</p></div>';
  var q = function(x){ return el.querySelector(x); }, inp = q('[data-so-amt]'), msg = q('[data-so-msg]');
  function draw(){ q('[data-so-say]').textContent = words(L, m, title); q('[data-so="all"]').textContent = 'All that is left' + ' (' + usd(L.left) + ')'; }
  function close(){ el.remove(); D.removeEventListener('keydown', key, true); }
  function key(e){ if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); pick('amt'); } }
  function pick(k){
    if (done) return; if (k === 'x') return close();
    var cur = arr(crm().schedule).filter(function(x){ return s(x.id) === s(o.item.id); })[0]; if (cur && cur.completed) { done = true; close(); return o.say('Already marked complete'); }
    if (k === 'none') { done = true; close(); return go(null, '✅ ' + title + ' complete, no bill'); }
    var N = left(o.job, { subId: o.item.subId, name: o.sub }), a = k === 'all' ? L.left : r2(inp.value);
    if (!N || !(N.left > 0)) { done = true; close(); return go(null, '✅ ' + title + ' complete. Already billed in full'); }
    if (k === 'amt' && !(a > 0)) { msg.textContent = 'Type the amount first.'; return inp.focus(); }
    if (a > N.left) { var was = L.left; L = N; draw(); msg.textContent = was !== N.left ? 'Another bill came in. ' + usd(N.left) + ' is left now.' : 'Only ' + usd(N.left) + ' is left of the bid.'; return inp.focus(); }
    done = true; close(); var b = billFor(o, N, a), f = adder(o.job, N.who, b);
    go(f, '✅ ' + title + ' complete. Bill of ' + usd(a) + ' for ' + b.sub + ' waits in Approvals'); show(f);
  }
  el.addEventListener('click', function(e){ if (e.target === el) return close(); var b = e.target.closest && e.target.closest('[data-so]'); if (b) pick(b.getAttribute('data-so')); });
  D.addEventListener('keydown', key, true); draw(); if (last) inp.value = String(L.left);
  D.body.appendChild(el);
}
/* o: { item, job, sub, sched, say } */
function press(o, go){
  var t = '✅ ' + s(o.item.title) + ' complete', c = can(o.job);
  if (c === false) return go(null, t);
  if (c === 'wait' || !core()) return o.say('Still loading. Press again in a moment.');
  var b = ofItem(o.item); if (b) return go(null, t + '. Its bill of ' + usd(b.amt) + ' is already there');
  var L = left(o.job, { subId: o.item.subId, name: o.sub });
  if (!(L.agreed > 0)) return go(null, t + '. No bid on file: add the bill when it comes');
  if (!(L.left > 0)) return go(null, t + '. Already billed in full');
  ask(o, L, go);
}
/* o: { item, job, open() = the item open again, say } */
function undo(o){
  var t = s(o.item.title), b = ofItem(o.item), c = o.job ? can(o.job) : false, at = now(), who = meName(); if (c === 'wait') return o.say('Still loading. Press again in a moment.');
  o.open(); if (!b || c !== true) return o.say(t + ' is open again');
  if (b.ownBill || decided(b)) return o.say(t + ' is open again. The bill of ' + usd(b.amt) + ' stays: ' + (b.ownBill ? 'it is the sub’s own bill' : 'it is already approved') + '. Void it in Invoices if it is wrong');
  voidOne([s(b.id)], 'The schedule item was opened again', at, who); o.say(t + ' is open again. Its bill of ' + usd(b.amt) + ' is void');
}
/* a person's decision, field by field, in the CRM's own list of decisions: an older copy (this screen's, or another computer's) does not turn it back */
function said(b, y){
  if (typeof W._gcDecide !== 'function') return; var f = {}, n = 0; Object.keys(y).forEach(function(k){ if (k !== 'updatedAt' && JSON.stringify(b[k]) !== JSON.stringify(y[k])) { f[k] = y[k]; n++; } });
  if (n) try { W._gcDecide('invs', s(b.id), f, { what: 'sub bill' }); } catch (e) {}
}
function voidOne(ids, why, at, who){
  var f = function(x){ return Object.assign({}, x, { status: 'void', voidedAt: at, voidedBy: who, voidReason: why, updatedAt: at }, x.approved ? { approved: false } : {}, x._pmApproved ? { _pmApproved: false } : {}); };   /* who approved it, and when, stays on it */
  ids.forEach(function(id){ var b = billOf(id); if (b) said(b, f(b)); });
  setInvs(function(l){ return l.map(function(x){ return x && ids.indexOf(s(x.id)) > -1 ? f(x) : x; }); });
  var q = queue(), hit = {}; q = q.map(function(a){ if (ids.indexOf(s(a.invId || a.id)) < 0) return a; hit[s(a.invId || a.id)] = 1; return Object.assign({}, a, { status: 'void', decidedBy: who, matchedAt: Date.now(), updatedAt: at }); });
  ids.forEach(function(id){ if (!hit[id]) { var b = invs().filter(function(x){ return s(x.id) === id; })[0] || {}; q.unshift({ invId: id, pid: s(b.pid), sub: s(b.sub), amt: num(b.amt), desc: s(b.desc), status: 'void', createdAt: Date.now(), updatedAt: at }); } });   /* so it is not asked about later */
  saveQueue(q);
}
/* the sub's own bill comes in. It goes on the bill this button made by itself only when all of this is so: ours is not approved, paid or void; the amount is the same
   to the cent (or all of theirs that wait are together exactly that much); and no other waiting bill and no item finished without a bill could be meant instead.
   Everything else: both bills stay as they are and a person is asked on the new bill's card (card / answer). No amount is changed and nothing is void by itself,
   and bills from before this button knew its item are never touched. */
var PAPER = ['invNum', 'invDate', 'date', 'dueDate', 'terms', 'lines', 'subtotal', 'tax', 'fileName', 'fileData', 'fileLink', 'mailId', 'fromEmail', 'forwardedBy', 'madeIn', 'numbered', 'note', 'scopeId', 'payDate', 'payDateAuto', 'payDateRule', 'retainagePct', 'retainage', 'netPayable'];
var PAPER2 = ['invNum', 'invDate', 'fileName', 'fileData', 'fileLink', 'mailId', 'fromEmail', 'forwardedBy', 'note', 'scopeId'];   /* on a paid bill, or one paper for several bills: their money stays their own */
function free(b){ return made(b) && !b.ownBill && live(b); }
function sumOf(l){ return r2(l.reduce(function(t, b){ return t + r2(b.amt); }, 0)); }
function same(a, b){ return Math.abs(r2(a) - r2(b)) < 0.005; }
function no(v){ return low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
function paperOn(b, iv, keys, at){
  if (b.ownBill && s(b.ownBill.id) === s(iv.id)) return b;
  var up = { updatedAt: at }, was = {}; keys.forEach(function(k){ if (iv[k] != null && iv[k] !== '' && !(Array.isArray(iv[k]) && !iv[k].length)) up[k] = iv[k]; });
  if (arr(iv.files).length) up.files = arr(b.files).concat(arr(iv.files));
  up.desc = s(b.desc).replace(/ — from schedule$/, '') + ' — sub’s bill' + (s(iv.invNum) ? ' #' + s(iv.invNum) : '');
  Object.keys(up).forEach(function(k){ was[k] = b[k] === undefined ? null : b[k]; }); up.ownBill = { id: s(iv.id), from: s(iv.source), at: at, was: was }; return Object.assign({}, b, up);
}
/* an item of this sub that is finished with no bill of its own? (the schedule is not there = not known = yes) */
function unbilledDone(p, w, hits){
  var done = {}, has = {}, seen = {}, K = core().sub, bills = invs().filter(function(b){ return made(b) && live(b); });
  arr(crm().schedule).forEach(function(x){ var id = s(x.id), g = s(x.groupId) || id; seen[id] = 1; if (pidOf(x) !== s(p.id) || x.deleted || x.archived || x._gcDerived || !(s(x.vendor) || s(x.subId)) || !K.is(w, { subId: x.subId, vendor: x.vendor })) return;
    if (x.completed) done[g] = 1; if (bills.some(function(b){ return forItem(b, id); })) has[g] = 1; });
  return hits.some(function(b){ return !seen[s(b.schedId)]; }) || Object.keys(done).some(function(g){ return !has[g]; });
}
/* "another bill" is kept in notDup, the CRM's own "not the same" list */
function apart(a, b){ return Array.isArray(a.notDup) && a.notDup.map(s).indexOf(s(b.id)) > -1 || Array.isArray(b.notDup) && b.notDup.map(s).indexOf(s(a.id)) > -1; }
function match(iv){
  try {
    var p = jobOf(iv && iv.pid), amt = r2(iv && iv.amt), list = invs(), n = no(iv && iv.invNum); if (!p || !core() || !(amt > 0) || low(iv.type) !== 'sub') return null;
    var had = list.filter(function(b){ return b.ownBill && s(b.ownBill.id) === s(iv.id); })[0]; if (had) return had;
    if (list.some(function(b){ return s(b.id) === s(iv.id); })) return null;
    var w = left(p, { subId: iv.subId, name: iv.sub }).who, mine = list.filter(function(b){ return pidOf(b) === s(p.id) && low(b.type) === 'sub' && live(b) && core().sub.is(w, b); }), hits = mine.filter(function(b){ return free(b) && !decided(b); });
    if (!hits.length || !same(sumOf(hits), amt) || (n && mine.some(function(b){ return no(b.invNum || b.invNo) === n; }))) return null;
    /* another one that could be meant: it waits too, or it is ours, approved, the same amount and has no paper yet */
    if (mine.some(function(b){ return hits.indexOf(b) < 0 && !b.ownBill && (free(b) ? same(b.amt, amt) : !decided(b) && !hits.every(function(h){ return apart(b, h); })); }) || unbilledDone(p, w, hits)) return null;
    var at = now(), ids = hits.map(function(b){ return s(b.id); }), keys = hits.length > 1 ? PAPER2.concat(['date', 'dueDate', 'terms', 'payDate', 'payDateAuto', 'payDateRule']) : PAPER, desc = {};
    hits.forEach(function(b){ desc[s(b.id)] = paperOn(b, iv, keys, at).desc; });
    setInvs(function(l){ return l.map(function(x){ return x && ids.indexOf(s(x.id)) > -1 ? paperOn(x, iv, keys, at) : x; }); });
    saveQueue(queue().map(function(a){ var d = desc[s(a.invId || a.id)]; return d ? Object.assign({}, a, { desc: d, updatedAt: at }) : a; }));
    return billOf(ids[0]);
  } catch (e) { try { console.warn('[GC SUBONCE]', e && e.message || e); } catch (x) {} return null; }
}
/* who is asked: whoever decides that bill today (its PM in ✅ Approvals; no PM: admins and the office). Nobody who may not see money. */
function asks(o, p){
  var c = can(p); if (c === true || c === 'wait') return c === true;
  try { var a = rowOf(o.id); return !!(a && s(a.pmName) && s(a.pmName) === meName() && W._gcSeesMoney.yes() && !(W._gcNoCustMoney && W._gcNoCustMoney())); } catch (e) { return false; }
}
/* the open question of one bill: a sub's bill that came in after the button's bill for that sub on that job, and nobody answered yet */
function qOf(o, seen){
  if (!core() || low(o.type) !== 'sub' || s(o.schedId) || !(num(o.amt) > 0) || !live(o)) return null;
  var pid = pidOf(o), ours = invs().filter(function(b){ return pidOf(b) === pid && free(b); }), p = ours.length ? jobOf(pid) : null; if (!p || !asks(o, p)) return null;
  var d = seen && seen[pid] || data(p); if (seen) seen[pid] = d;
  var w = core().sub.who(d, { subId: s(o.subId), name: s(o.sub || o.vendor) }), c = ours.filter(function(b){ return core().sub.is(w, b) && !apart(o, b); });
  return c.length ? { own: o, cands: c, job: p, all: c.length > 1 && same(sumOf(c), o.amt) } : null;
}
function questions(){ try { var seen = {}, l = invs(), on = {}; l.forEach(function(b){ if (free(b)) on[pidOf(b)] = 1; });   /* OPENFAST: the bills by job, once */
  return l.filter(function(o){ return on[pidOf(o)] === 1; }).map(function(o){ return qOf(o, seen); }).filter(Boolean); } catch (e) { return []; } }
function open(id){ try { var o = billOf(id); return !!(o && qOf(o)); } catch (e) { return false; } }
function title2(b){ return s(b.desc).split(' — ')[0] || 'the schedule'; }
/* has money left for this bill? (paid, part paid, or its check is written) */
function checks(){ try { return arr(JSON.parse(W.localStorage.getItem('gc_check_queue') || '[]')); } catch (e) { return []; } }
function moved(b){ return b.paid === true || /paid|partial/.test(low(b.status)) && !/unpaid/.test(low(b.status)) || num(b.amountPaid) > 0 || arr(b.payments).some(function(x){ return !/void/.test(low(x.status)); }) || checks().some(function(c){ return s(c.subInvId) === s(b.id) && !/^(|entered|void|voided)$/.test(low(c.status)); }); }
/* a person said this bill is not one of its own: void with the note, its drafted check and its cost line too */
function drop(ids, why, at, who){
  voidOne(ids, why, at, who); var on = function(x){ return ids.indexOf(s(x && x.subInvId)) > -1; };
  if (checks().some(function(c){ return on(c) && low(c.status) === 'entered'; })) try { W.localStorage.setItem('gc_check_queue', JSON.stringify(checks().map(function(c){ return on(c) && low(c.status) === 'entered' ? Object.assign({}, c, { status: 'voided', voidNote: why, updatedAt: at }) : c; }))); } catch (e) {}
  if (typeof W._setExpenses === 'function' && arr(crm().expenses).some(on)) W._setExpenses(function(l){ return (Array.isArray(l) ? l : []).map(function(e){ return e && on(e) ? Object.assign({}, e, { status: 'void', voidReason: why, updatedAt: at }) : e; }); });
}
function put(id, f){ var b = billOf(id); if (b) said(b, f(b)); setInvs(function(l){ return l.map(function(x){ return x && s(x.id) === s(id) ? f(x) : x; }); }); }
function answer(ownId, ids){
  var o = billOf(ownId), q = o && qOf(o), at = now(), who = meName(); if (!q) return { ok: true, say: 'Already answered' };
  if (!ids.length) { var c = q.cands.map(function(b){ return s(b.id); }); put(ownId, function(x){ return Object.assign({}, x, { notDup: (Array.isArray(x.notDup) ? x.notDup : []).concat(c), soSaid: { no: c, by: who, at: at }, updatedAt: at }); }); return { ok: true, undo: true, say: 'Both bills stay' }; }
  var set = q.cands.filter(function(b){ return ids.indexOf(s(b.id)) > -1; }), all = set.map(function(b){ return s(b.id); }), sum = sumOf(set), more = r2(num(o.amt) - sum), names = set.map(title2).join(', ');
  if (set.length !== ids.length) return { ok: false, say: 'These bills just changed. Look again.' };
  if (!set.some(moved)) {   /* the sub's own amount and paper count */
    drop(all, 'The same bill as the sub’s own' + (s(o.invNum) ? ' #' + s(o.invNum) : ''), at, who);
    put(ownId, function(x){ return Object.assign({}, x, { schedId: s(set[0].schedId), soItems: set.map(function(b){ return s(b.schedId); }), ownBill: { id: s(o.ownBill && o.ownBill.id) || s(o.id), from: s(o.source), at: at }, soSaid: { yes: all, was: set.map(slim), names: names, sum: sum, by: who, at: at }, updatedAt: at }); });
    return { ok: true, undo: true, say: 'One bill now: ' + usd(o.amt) };
  }
  if (moved(o)) return { ok: false, say: 'Both are already paid. Look at them in Invoices.' };
  if (more > 0.004) return { ok: false, say: 'We already paid ' + usd(sum) + ' for this. This bill is ' + usd(more) + ' more. Press No and change it to ' + usd(more) + ', so that is still owed.' };
  all.forEach(function(id){ put(id, function(x){ return paperOn(x, o, PAPER2, at); }); }); drop([s(o.id)], 'The same bill as ' + names + ', already paid', at, who);
  put(ownId, function(x){ return Object.assign({}, x, { soSaid: { on: all, by: who, at: at }, updatedAt: at }); });
  return { ok: true, undo: true, say: 'One bill now: ' + usd(sum) + ' stays, it is already paid' + (same(sum, o.amt) ? '' : '. The sub’s paper says ' + usd(o.amt)) };
}
/* a void bill stays void (that is how the lists sync); its copy counts again and waits in ✅ Approvals. Its id is made from the void one: two computers make the same copy, and no id comes twice */
function slim(b){ var x = Object.assign({}, b); ['files', '_files', 'soSaid', 'payHistory', 'history', 'statusHistory'].forEach(function(k){ delete x[k]; }); return x; }   /* kept with the answer: Undo must not depend on the void bill still being in the list */
function again(id, more, at, was){
  var b = billOf(id) || was; if (!b) return false; var x = Object.assign({}, b, { id: s(id) + 'u', status: 'received', copyOf: s(id), createdAt: at, updatedAt: at, notDup: (Array.isArray(b.notDup) ? b.notDup : []).concat(invs().filter(function(o){ return Array.isArray(o.notDup) && o.notDup.map(s).indexOf(s(id)) > -1; }).map(function(o){ return s(o.id); })) }, more);
  ['voidedAt', 'voidedBy', 'voidReason', 'approved', 'approvedBy', 'approvedAt', '_pmApproved', '_pmDenied', '_pmDecidedBy', 'soSaid'].forEach(function(k){ delete x[k]; }); setInvs(function(l){ return l.some(function(y){ return y && s(y.id) === x.id; }) ? l : [x].concat(l); });
  return true;
}
function takeBack(ownId){
  var o = billOf(ownId), d = o && o.soSaid, at = now(), lost = false; if (!d) return { ok: false, say: 'Nothing to undo' };
  var clean = function(x, f){ x = Object.assign({}, x, { updatedAt: at, soSaid: null }); f(x); return x; };
  if (d.no) put(ownId, function(x){ return clean(x, function(y){ y.notDup = (Array.isArray(y.notDup) ? y.notDup : []).filter(function(v){ return d.no.indexOf(s(v)) < 0; }); }); });
  else if (d.yes) { put(ownId, function(x){ return clean(x, function(y){ y.schedId = ''; y.soItems = null; if (y.ownBill && s(y.ownBill.id) === s(y.id)) y.ownBill = null; }); }); d.yes.forEach(function(id){ if (!again(id, {}, at, arr(d.was).filter(function(b){ return s(b.id) === s(id); })[0])) lost = true; }); }
  else if (d.on) { d.on.forEach(function(id){ put(id, function(x){ return x.ownBill && x.ownBill.was ? Object.assign({}, x, x.ownBill.was, { ownBill: null, updatedAt: at }) : x; }); }); put(ownId, function(x){ return clean(x, function(){}); }); again(ownId, { ownBill: { id: s(o.ownBill && o.ownBill.id) || s(ownId), from: s(o.source), at: at } }, at); }
  return lost ? { ok: false, say: 'The other bill could not be found. Look in Invoices.' } : { ok: true, say: 'Undone. Both bills are there again' };
}
/* the lines on a bill's card in ✅ Approvals */
function card(id){
  try {
    var o = billOf(id), p = o && jobOf(pidOf(o)); if (!p || !core() || !live(o) || !(s(o.schedId) || o.soSaid || invs().some(free)) || !asks(o, p)) return '';
    var q = qOf(o), d = o.soSaid, h = '', L = left(p, { subId: o.subId, name: o.sub || o.vendor }), b = function(at, t, g){ return '<button type="button" class="so-qb' + (g ? ' so-qg' : '') + '" ' + at + '>' + esc(t) + '</button>'; };
    var one = function(l){ return (l.length > 1 ? 'all of these together' : title2(l[0])) + ' (' + usd(sumOf(l)) + ')'; }, yes = function(l){ return 'data-so-yes="' + esc(l.map(function(x){ return s(x.id); }).join('|')) + '"'; }, st = function(l){ return l.some(moved) ? 'paid' : l.some(decided) ? 'approved' : ''; };
    if (q && q.cands.length === 1) h = '<b>Is this the bill for ' + esc(one(q.cands)) + '?</b>' + (st(q.cands) ? '<small>That one is already ' + st(q.cands) + '.</small>' : '') + '<div>' + b(yes(q.cands), 'Yes', 1) + b('data-so-no="1"', 'No, it is another bill') + '</div>';
    else if (q) h = '<b>Is this the bill for one of these?</b><div>' + (q.all ? [q.cands] : []).concat(q.cands.map(function(c){ return [c]; }), q.all ? [] : [q.cands]).map(function(l){ return b(yes(l), 'Yes, ' + one(l) + (st(l) ? ', already ' + st(l) : ''), 1); }).join('') + b('data-so-no="1"', 'No, it is another bill') + '</div>';
    else if (d && (d.yes || d.no)) h = '<span>' + (d.yes ? 'This is the bill for ' + esc(d.names) + '. Ours (' + usd(d.sum) + ') is void.' : 'This is another bill. Both stay.') + '</span><div>' + b('data-so-undo="1"', '↩ Undo') + '</div>';
    if (L && L.over > 0 && !decided(o)) h += '<span class="so-qo">⚠ With this, ' + esc(L.name) + ' is billed ' + usd(L.over) + ' more than the bid.</span>';
    if (!h) return ''; css(); return '<div class="so-q" data-so-q="' + esc(id) + '">' + h + '<div class="so-qm" role="status"></div></div>';
  } catch (e) { return ''; }
}
function toast(t, id){
  if (id) [].slice.call(D.querySelectorAll('.so-toast [data-so-undo]')).forEach(function(b){ if (b.getAttribute('data-so-undo') === s(id)) b.closest('.so-toast').remove(); });
  var e = D.createElement('div'); e.className = 'so-toast'; e.setAttribute('role', 'status'); e.setAttribute('data-gc-keep', '1'); e.innerHTML = '<span>' + esc(t) + '</span>' + (id ? '<button type="button" data-so-undo="' + esc(id) + '">↩ Undo</button>' : ''); css(); D.body.appendChild(e); setTimeout(function(){ e.remove(); }, id ? 15000 : 6000);
}
function click(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-so-yes],[data-so-no],[data-so-undo]'); if (!b) return; ev.preventDefault(); ev.stopPropagation();
  var box = b.closest('[data-so-q]'), id = box ? box.getAttribute('data-so-q') : b.getAttribute('data-so-undo'), r = b.hasAttribute('data-so-undo') ? takeBack(id) : answer(id, (b.getAttribute('data-so-yes') || '').split('|').filter(Boolean));
  if (!r.ok && box) { box.querySelector('.so-qm').textContent = r.say; return; }
  var t = b.closest('.so-toast'), dlg = b.closest('#gc-subonce'); if (t) t.remove(); if (dlg) dlg.remove(); toast(r.say, r.undo ? id : '');
  var o = billOf(id), h = card(id); [].forEach.call(D.querySelectorAll('[data-so-q]'), function(x){ if (x.getAttribute('data-so-q') !== id) return; var c = x.closest('[data-sub]'); if (c && !(o && live(o))) c.remove(); else x.outerHTML = h; });
  try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); if (W.__GC_REFRESH_UI__) W.__GC_REFRESH_UI__(); } catch (e) {}
}
D.addEventListener('click', click, true);
/* "✓ Approve" on the new bill waits for the answer (both would count and nobody had looked), and an old card of a void bill cannot bring it back */
function guard(){
  var f = W._gcPmDecideSub; if (typeof f !== 'function' || f.__gcSO) return;
  var g = function(id, yes){ if (yes) { var o = billOf(id); if (o && !live(o) && /void/.test(low(o.status)) && (made(o) || o.soSaid)) { toast('This bill is void. Nothing was approved.'); return false; } if (open(id)) { toast('First say if this is the bill we already made. The question is on its card.'); return false; } } return f.apply(this, arguments); };
  Object.keys(f).forEach(function(k){ g[k] = f[k]; }); g.__gcSO = true; W._gcPmDecideSub = g;
}
guard();
/* a bill that was approved elsewhere has no card of its own any more: then the question is a line in ✅ Approvals */
function askSame(id){
  var o = billOf(id), h = card(id); if (!o || !h || D.getElementById('gc-subonce')) return; var el = D.createElement('div'); el.id = 'gc-subonce'; el.setAttribute('data-gc-keep', '1');
  el.innerHTML = '<div class="so-c" role="dialog" aria-modal="true" aria-label="Which bill is this?"><div class="so-t"><span>🧾 ' + esc(s(o.sub || o.vendor)) + ' ' + usd(o.amt) + '</span><button type="button" class="so-x" data-so="x" aria-label="Close">✕</button></div><p>' + esc(s((jobOf(pidOf(o)) || {}).name)) + (s(o.desc) ? ': ' + esc(s(o.desc).slice(0, 120)) : '') + '</p>' + h + '</div>';
  el.addEventListener('click', function(e){ if (e.target === el || e.target.closest && e.target.closest('[data-so="x"]')) el.remove(); }); D.body.appendChild(el);
}
(function(){
  var prev = W._gcHot1Approvals, w = function(){ var base = []; try { base = typeof prev === 'function' ? arr(prev.apply(this, arguments)) : []; } catch (e) {}
    return base.concat(questions().filter(function(q){ return decided(q.own); }).map(function(q){ var o = q.own; return { id: 'subonce:' + s(o.id), title: '🧾 Is this a bill we already have? ' + s(o.sub || o.vendor) + ' ' + usd(o.amt), sub: s(q.job.name) + ' · from the schedule: ' + q.cands.map(function(b){ return title2(b) + ' ' + usd(b.amt); }).join(', '), at: s(o.createdAt || o.recvDate), urgency: 'soon', act: { l: 'Answer', f: function(){ askSame(s(o.id)); } } }; })); };
  if (prev) Object.keys(prev).forEach(function(k){ w[k] = prev[k]; }); W._gcHot1Approvals = w;
})();
/* "It is new" was pressed on a possible double: not asked again */
function isNew(inv){ var l = invs().filter(function(b){ return free(b) && pidOf(b) === pidOf(inv); }).map(function(b){ return s(b.id); }); if (l.length) inv.notDup = (Array.isArray(inv.notDup) ? inv.notDup : []).concat(l); }
/* "Open the bills" (Data check): the Sub Invoices list with this sub on this job only, until "Show all" */
var F = null;
function focus(pid, name){ F = pid ? { pid: s(pid), name: s(name) } : null; }
function only(l){ if (!F || !core() || !Array.isArray(l)) return l; var w = core().sub.who(core().norm({ projects: [], subs: arr(crm().subs).concat(arr(crm().vendors)) }), { name: F.name }), r = l.filter(function(b){ return b && pidOf(b) === F.pid && core().sub.is(w, b); }); return r.length ? r : l; }
function bar(e){ return F && e.jsxs('div', { 'data-so-only': '1', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '8px 12px', margin: '0 0 10px', fontSize: 13, color: '#14532d' }, children: ['Only ' + F.name + ' on ' + s((jobOf(F.pid) || {}).name),
  e.jsx('button', { type: 'button', style: { border: '1px solid #86efac', background: '#fff', color: '#14532d', borderRadius: 8, minHeight: 36, padding: '4px 12px', fontWeight: 700, cursor: 'pointer' }, onClick: function(){ focus(''); setInvs(function(l){ return l.slice(); }); }, children: 'Show all' })] }); }
W._gcSubOnce = { press: press, undo: undo, match: match, questions: questions, open: open, card: card, answer: answer, takeBack: takeBack, askSame: askSame, guard: guard, isNew: isNew, focus: focus, only: only, bar: bar, prefill: prefill, can: can, left: left };
})(window, document);
