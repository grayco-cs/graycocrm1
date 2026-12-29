/* __GC_PATCH_SUBONCE__ — ✅ COMPLETE & INVOICE ON THE SCHEDULE BOOKS ONLY WHAT IS LEFT OF THE SUB'S BID   (patch SUBONCE, tools/patch_SUBONCE.py, owner 12/28)
   The numbers come from the one rule in /onesource-core.js (GCOneSrc.sub.left): agreed amount + approved change orders − every bill of that sub on the job.
     press(o, go)   the button: asks how much is due for this part (never more than what is left), then go(addBill, words); go(null, words) = only complete
     undo(o)        a completed item opened again: the bill this button made is void while nobody has approved it, so the amount is free again
     match(bill)    the sub's own bill (portal, e-mail) for the same work: it goes on the bill this button made, never a second one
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

/* a bill made by this button (older ones carry no item id) */
function made(b){ return low(b.type) === 'sub' && (s(b.schedId) !== '' || (b.by === 'system' && / from schedule$/.test(s(b.desc)))); }
function live(b){ return core() ? core().sub.live(b) : !/void|denied|rejected|cancel/.test(low(b.status)); }
function decided(b){ var q = queue().filter(function(a){ return s(a.invId || a.id) === s(b.id); })[0];
  return b._pmApproved === true || b.approved === true || b.paid === true || num(b.amountPaid) > 0 || arr(b.payments).length > 0 || !/^(|received|draft|new|pending|pending_pm)$/.test(low(b.status)) || !!(q && !/^(|pending|pending_pm|needs_office_match)$/.test(low(q.status))); }
function ofItem(it){ return invs().filter(function(b){ return s(b.schedId) === s(it.id) && made(b) && live(b); })[0] || null; }
function setInvs(f){
  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ return f(Array.isArray(l) ? l : []); });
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
  var it = o.item, p = o.job, base = 'INVSCH-' + s(it.id), used = {}, id = base, n = 1, K = core().sub;
  invs().forEach(function(b){ used[s(b.id)] = 1; }); gone().forEach(function(x){ used[s(x)] = 1; }); while (used[id]) id = base + '-' + (++n);
  var rec = arr(crm().subs).concat(arr(crm().vendors)).filter(function(r){ return L.who.ids[s(r.id)]; }).sort(function(a, b){ return (/^SBP/.test(s(a.id)) ? 1 : 0) - (/^SBP/.test(s(b.id)) ? 1 : 0); })[0];
  var row = arr(p.subs).filter(function(r){ return K.is(L.who, r); })[0] || {};
  return { id: id, pid: p.id, type: 'sub', sub: s(rec && rec.name) || s(row.name) || o.sub, subId: s(rec && rec.id) || s(row.subId), po: s(p.autoPO), amt: r2(amt), desc: s(it.title) + ' — ' + s(p.name) + ' — from schedule',
    recvDate: day(), status: 'received', by: 'system', files: [], source: 'schedule', schedId: s(it.id), madeBy: meName(), createdAt: now(), updatedAt: now() };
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
  '#gc-subonce .so-r input{width:100%;box-sizing:border-box;min-height:46px;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px 8px 26px;font-size:16px;color:#111827;background:#fff}#gc-subonce .so-r .so-b{width:auto;margin:0}#gc-subonce .so-m{color:#b45309;font-weight:600;min-height:0}#gc-subonce .so-m:not(:empty){margin:0 0 10px}#gc-subonce .so-n{color:#4b5563;font-size:13px;margin:0}';
function ask(o, L, go){
  if (D.getElementById('gc-subonce')) return;
  if (!D.getElementById('gc-subonce-css')) { var st = D.createElement('style'); st.id = 'gc-subonce-css'; st.textContent = CSS; D.head.appendChild(st); }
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
function voidOne(ids, why, at, who){
  setInvs(function(l){ return l.map(function(x){ return x && ids.indexOf(s(x.id)) > -1 ? Object.assign({}, x, { status: 'void', voidedAt: at, voidedBy: who, voidReason: why, updatedAt: at }) : x; }); });
  var q = queue(), hit = {}; q = q.map(function(a){ if (ids.indexOf(s(a.invId || a.id)) < 0) return a; hit[s(a.invId || a.id)] = 1; return Object.assign({}, a, { status: 'void', decidedBy: who, matchedAt: Date.now(), updatedAt: at }); });
  ids.forEach(function(id){ if (!hit[id]) { var b = invs().filter(function(x){ return s(x.id) === id; })[0] || {}; q.unshift({ invId: id, pid: s(b.pid), sub: s(b.sub), amt: num(b.amt), desc: s(b.desc), status: 'void', createdAt: Date.now(), updatedAt: at }); } });   /* so it is not asked about later */
  saveQueue(q);
}
/* the sub's own bill → the bill this button made for that work (its record), or null = not one of ours. Same job and sub, and
     the same amount · or all their open ones together · or one open one, and both would be more than the bid (then the sub's own amount counts) */
var PAPER = ['invNum', 'invDate', 'date', 'dueDate', 'terms', 'lines', 'subtotal', 'tax', 'files', 'fileName', 'fileData', 'fileLink', 'mailId', 'fromEmail', 'forwardedBy', 'madeIn', 'numbered', 'note', 'scopeId', 'payDate', 'payDateAuto', 'payDateRule', 'retainagePct', 'retainage', 'netPayable'];
function match(iv){
  try {
    var p = jobOf(iv && iv.pid), amt = r2(iv && iv.amt), list = invs(); if (!p || !core() || !(amt > 0) || low(iv.type) !== 'sub') return null;
    var had = list.filter(function(b){ return b.ownBill && s(b.ownBill.id) === s(iv.id); })[0]; if (had) return had;
    if (list.some(function(b){ return s(b.id) === s(iv.id); })) return null;
    var L = left(p, { subId: iv.subId, name: iv.sub }), mine = list.filter(function(b){ return pidOf(b) === s(p.id) && made(b) && !b.ownBill && live(b) && core().sub.is(L.who, b); }), free = mine.filter(function(b){ return !decided(b); }), hit = null, rest = [];
    hit = free.concat(mine).filter(function(b){ return Math.abs(r2(b.amt) - amt) < 0.005; })[0] || null;
    if (!hit && free.length > 1 && Math.abs(free.reduce(function(t, b){ return t + r2(b.amt); }, 0) - amt) < 0.005) { hit = free[0]; rest = free.slice(1).map(function(b){ return s(b.id); }); }
    if (!hit && free.length === 1 && L.agreed > 0 && L.billed + amt > L.agreed + 0.5) hit = free[0];
    if (!hit) return null;
    var at = now(), up = { ownBill: { id: s(iv.id), from: s(iv.source), at: at }, updatedAt: at }; PAPER.forEach(function(k){ if (iv[k] != null && iv[k] !== '' && !(Array.isArray(iv[k]) && !iv[k].length)) up[k] = iv[k]; });
    up.desc = s(hit.desc).replace(/ — from schedule$/, '') + ' — sub’s bill' + (s(iv.invNum) ? ' #' + s(iv.invNum) : ''); if (r2(hit.amt) !== amt) { up.amt = amt; up.amtWas = r2(hit.amt); }
    setInvs(function(l){ return l.map(function(x){ return x && s(x.id) === s(hit.id) ? Object.assign({}, x, up, { schedId: s(x.schedId) || 'old' }) : x; }); });
    saveQueue(queue().map(function(a){ return s(a.invId || a.id) === s(hit.id) ? Object.assign({}, a, { amt: amt, desc: up.desc, matchedAt: Date.now(), updatedAt: at }) : a; }));
    if (rest.length) voidOne(rest, 'In the sub’s own bill', at, meName());
    return Object.assign({}, hit, up);
  } catch (e) { try { console.warn('[GC SUBONCE]', e && e.message || e); } catch (x) {} return null; }
}
W._gcSubOnce = { press: press, undo: undo, match: match, prefill: prefill, can: can, left: left };
})(window, document);
