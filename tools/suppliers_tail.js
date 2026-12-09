<script id="gc-patch-suppliers-screen">
/*__GC_PATCH_SUPPLIERS__ (owner 12/9: "How can we make sure our Home Depot, Lowe's, Farrell, Sherwin — all our supplier accounts — info is current,
  our balances office and admin can see, and everything double checks with invoices, our data, receipts, POs, and shows inconsistencies, fixes
  them … I get emails and some I miss … make them start emailing to the invoices email" · "make sure the scanner understands charge account or
  paid with cash or credit card" · "be able to match charge receipts to jobs and actual spent receipts").
  🏪 SUPPLIER ACCOUNTS — Accounting's top bar (owners / admins and the office only, by role, never a name, never while viewing as someone else).
    · ACCOUNTS: one card per supplier account (Home Depot Pro, Lowe's Pro, Farrell-Calhoun, Ferguson, Sherwin-Williams, ABC, SRS, Beacon,
      84 Lumber, Gulfeagle + any the office adds): account ••last 4, terms, credit limit, rep, the address it e-mails from, "invoices go to
      invoices@? ✓/✗", balance (the newest statement e-mailed in / entered / typed), open in the CRM, statement date, "data is N days old".
      Edit · Archive (never deleted).
    · ⚠ NEEDS A LOOK: the three-way double check (window._gcSuppliers.check — ticket / receipt ↔ invoice ↔ statement line, orders, the
      company card lines). Each item proposes its fix: ✓ applies it, ✗ dismisses it. Only sure links are made by the CRM itself (the same
      invoice / ticket #, PO + amount + date, supplier + date + exact total); nothing is paid, e-mailed or sent to QuickBooks.
    · BY JOB: every supplier line on each job with 🧾 Charge – owed / 📄 Billed / ✅ Paid (card …1234 / cash / check), and what is still owed.
    · SETUP: per supplier, the steps to send invoices / statements to invoices@ (orders → orders@) and require a PO — ✓ per supplier.
  Records: gc_kv gc_supplier_accounts { items } · gc_supplier_checks { items } (merged by id, newest wins). Read when the page opens (never on a
  timer); the money mailbox through window._gcMoneyMail (the office's read goes through bid-inbox). Writes to costs go through the CRM's own
  saves (window._gcSetExpenseJob, the decisions ledger, window._gcMoney.place, window._gcMoneyDone).
  API: window._gcSuppliersUI = { open(tab), close(), result(), apply(id, arg), dismiss(id), saveAccount(id, ch), canUse(), state() } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_SUPPLIERS__) return; W.__GC_PATCH_SUPPLIERS__ = true;
var SUP = W._gcSuppliers; if (!SUP || !D) return;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return SUP.money(n); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function jget(k, d){ try { var v = JSON.parse(lsGet(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return jget('grayco_user', {}) || {}; }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function isOwner(){ try { if (typeof W.__gcAuthIsAdmin === 'function' && W.__gcAuthIsAdmin()) return true; } catch (e) {} try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /^(admin|owner)/i.test(s(me().role)) || low(me().payType) === 'owner'; }
/* owners / admins and the office (by role, never a name); never while viewing as someone else */
function canUse(){
  if (viewingAs()) return false;
  if (isOwner()) return true;
  var u = me(), r = s(u.role) + ' ' + s(u.profile);
  try { if (W._gcRP && W._gcRP.role) r += ' ' + s(W._gcRP.role()); } catch (e) {}
  if (/\b(pm|project\s*manager|field|crew|super|estimator|sales|laborer|sub)\b/i.test(s(u.role)) && !/office|admin|owner|bookkeep|account/i.test(r)) return false;
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  return SUP.canSee({ role: r });
}

/* ── gc_kv (the tests swap in window._gcOT_kv) ── */
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function authHdr(k){ var h = { apikey: k }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function kvGet(key){
  if (W._gcOT_kv) return Promise.resolve(W._gcOT_kv.get(key));
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: authHdr(k), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  if (W._gcOT_kv) { W._gcOT_kv.put(key, value); return Promise.resolve(true); }
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(authHdr(k), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
var KEYS = { acc: 'gc_supplier_accounts', chk: 'gc_supplier_checks' };
var S = { acc: {}, chk: {}, orders: [], at: 0, loading: null, res: null };
function newer(a, b){ return s(a && (a.upd || a.at)) >= s(b && (b.upd || b.at)) ? a : b; }
function mergeMap(mine, theirs){ var o = Object.assign({}, obj(theirs)); Object.keys(obj(mine)).forEach(function(k){ o[k] = o[k] ? newer(mine[k], o[k]) : mine[k]; }); return o; }
function pull(){
  if (S.loading) return S.loading;
  var mm = W._gcMoneyMail && W._gcMoneyMail.pull ? Promise.resolve(W._gcMoneyMail.pull()).then(null, function(){}) : Promise.resolve();
  var ss = W._gcSupStmt && W._gcSupStmt.list ? Promise.resolve(W._gcSupStmt.list()).then(null, function(){ return []; }) : Promise.resolve([]);
  S.loading = Promise.all([kvGet(KEYS.acc), kvGet(KEYS.chk), kvGet('gc_orders'), mm, ss]).then(function(r){
    S.acc = mergeMap(S.acc, obj(obj(r[0]).items)); S.chk = mergeMap(S.chk, obj(obj(r[1]).items)); S.orders = arr(r[2]); S.stmts = arr(r[4]); S.at = Date.now(); S.loading = null; S.res = null; return S;
  }, function(){ S.loading = null; return S; });
  return S.loading;
}
function push(which, changed){
  S[which] = Object.assign({}, S[which], changed); S.res = null;
  return kvGet(KEYS[which]).then(function(cur){ var m = mergeMap(S[which], obj(obj(cur).items)); S[which] = m; return kvPut(KEYS[which], { items: m, at: nowIso() }); });
}

/* ── the check ── */
function own(){ try { var c = W._gcCompanyAddress && W._gcCompanyAddress.config && W._gcCompanyAddress.config(); return c ? [c.current, c.next].filter(Boolean) : []; } catch (e) { return []; } }
function mmState(){ try { return (W._gcMoneyMail && W._gcMoneyMail.state && W._gcMoneyMail.state()) || {}; } catch (e) { return {}; } }
function result(){
  if (S.res) return S.res;
  var mm = mmState();
  S.res = SUP.check({ accounts: { items: S.acc }, mail: arr(mm.list), done: obj(mm.done), orders: S.orders, expenses: arr(crm().expenses), projects: arr(crm().projects), statements: S.stmts || [],
    decisions: { items: S.chk }, staff: arr(crm().users), decide: W._gcMatchOk && W._gcMatchOk.decide, today: today(), own: own() });
  return S.res;
}

/* ── writing a cost row (like ✅ Match & approve: the decisions ledger first, then the list's own save) ── */
function saveExpenses(list, why){
  try { if (W._gcManualNow) W._gcManualNow(why || 'Supplier accounts'); } catch (e) {}
  try { if (typeof W._setExpenses === 'function') W._setExpenses(list.slice()); } catch (e) {}
  try { if (W._crm) W._crm.expenses = list; } catch (e) {}
  try { var up = W._supaUpsertNow || W._supaUpsert; if (up) up('expenses', list); } catch (e) {}
  try { if (W._gcPushAll) ST(function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return Promise.resolve(W.idbSet ? W.idbSet('expenses', list) : null).then(null, function(){});
}
function setExp(id, fields, what){
  var L = arr(crm().expenses).slice(), i = L.findIndex(function(x){ return s(x.id) === s(id); });
  if (i < 0) return Promise.resolve({ ok: false, error: 'That cost is not in the CRM any more.' });
  var x = Object.assign({}, L[i]); Object.keys(fields).forEach(function(k){ if (fields[k] === undefined) delete x[k]; else x[k] = fields[k]; }); x.updatedAt = nowIso(); L[i] = x;
  try { if (typeof W._gcDecide === 'function') W._gcDecide('expenses', id, fields, { src: 'person', what: what || 'Supplier accounts', by: myName() }); } catch (e) {}
  return saveExpenses(L, what).then(function(){ return { ok: true }; });
}
function decide(it, status, extra){ var o = {}; o[it.id] = Object.assign({ status: status, sig: it.sig, at: nowIso(), upd: nowIso(), by: myName(), type: it.type }, extra || {}); return push('chk', o); }
function itemOf(id){ return arr(result().issues).filter(function(x){ return x.id === id; })[0] || null; }
function mailRec(id){ return arr(mmState().list).filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function apply(id, arg){
  arg = arg || {}; var it = itemOf(id); if (!it) return Promise.resolve({ ok: false, error: 'That item is not waiting any more.' });
  var f = Object.assign({}, it.fix, arg), a = f.action, p;
  if (a === 'setJob') { if (!f.pid) return Promise.resolve({ ok: false, error: 'Pick the job first.' });
    /* the job only — how it was paid (owed / paid) is never touched by a move */
    p = setExp(f.exp, { pid: s(f.pid), jobId: s(f.pid), pidManual: true, _jobSetBy: 'supplier accounts' }, 'Supplier accounts: job'); }
  else if (a === 'book') { if (!f.pid) return Promise.resolve({ ok: false, error: 'Pick the job first.' }); var rec = mailRec(f.mail); var r = rec && W._gcMoney && W._gcMoney.place ? W._gcMoney.place({ k: 'mail', id: f.mail, rec: rec }, f.pid) : ''; p = Promise.resolve(r === 'ok' ? { ok: true } : { ok: false, error: 'It could not be added — open it in ✅ Match & approve.' }); }
  else if (a === 'skipMail') p = W._gcMoneyDone ? Promise.resolve(W._gcMoneyDone(f.mail, { done: true, skip: true, why: 'the same invoice came in twice (Supplier accounts)', at: nowIso(), by: myName() })).then(function(){ return { ok: true }; }) : Promise.resolve({ ok: false, error: 'Not available here.' });
  else if (a === 'archive') p = setExp(f.exp, { archived: true, _dupOf: s(f.keep), archivedWhy: s(it.title).slice(0, 160), archivedBy: myName(), archivedAt: nowIso() }, 'Supplier accounts: merge duplicate');
  else if (a === 'setAmount') { var x = arr(crm().expenses).filter(function(e){ return s(e.id) === s(f.exp); })[0]; p = setExp(f.exp, { amt: r2(f.amount), amount: r2(f.amount), amountWas: x ? r2(x.amt != null ? x.amt : x.amount) : null }, 'Supplier accounts: invoice amount'); }
  else if (a === 'setPaid') { if (!/^(charge|card|cash|check)$/.test(s(f.paidWith))) return Promise.resolve({ ok: false, error: 'Pick how it was paid.' }); p = setExp(f.exp, { paidWith: s(f.paidWith), paidWithBy: myName() }, 'Supplier accounts: how it was paid'); }
  else if (a === 'link') { p = Promise.resolve({ ok: true }); var mid = /^MM-/.test(s(f.a)) ? s(f.a) : ''; if (mid && W._gcMoneyDone) p = Promise.resolve(W._gcMoneyDone(mid, { done: true, expId: s(f.b), why: 'the same purchase as a ticket already in the CRM (Supplier accounts)', at: nowIso(), by: myName() })).then(function(){ return { ok: true }; }); }
  else p = Promise.resolve({ ok: true });   /* asked / ack: the office's answer only */
  return p.then(function(r){
    if (!r || r.ok === false) return r || { ok: false, error: 'That did not work.' };
    return decide(it, a === 'asked' ? 'asked' : 'applied', { how: a, link: a === 'link' ? [s(f.a), s(f.b)] : undefined, pid: f.pid || undefined }).then(function(){ S.res = null; return { ok: true, note: a === 'asked' ? 'Marked asked — it stays here until the invoice comes in.' : 'Done: ' + s(f.label || a) }; });
  });
}
function dismiss(id){ var it = itemOf(id); if (!it) return Promise.resolve({ ok: false, error: 'That item is not waiting any more.' }); return decide(it, 'dismissed').then(function(){ S.res = null; return { ok: true, note: 'Dismissed (it comes back if the amounts change).' }; }); }
function saveAccount(id, ch){
  var cur = Object.assign({}, S.acc[id] || {}, ch || {}, { id: id, upd: nowIso(), by: myName() });
  if (ch && ch.acctLast4 != null) cur.acctLast4 = SUP.last4(ch.acctLast4);   /* only the last 4 are ever kept */
  delete cur.account; delete cur.accountNo;
  var o = {}; o[id] = cur; return push('acc', o).then(function(ok){ return ok ? { ok: true, note: 'Saved.' } : { ok: false, error: 'Could not save — try again.' }; });
}

/* ════════════════ THE SCREEN ════════════════ */
var CSS = [
'#gck-root.sup-on #gck-body,#gck-root.sup-on #gas-panel,#gck-root.sup-on #mok{display:none!important}',
'.gas-b.sup-b{background:#fff;border-color:#b45309;color:#7c2d12}.gas-b.sup-b .gas-n{background:#b45309;color:#fff}',
'#sup{padding:14px 16px 24px;color:#0f172a;font-size:14px;max-width:100%;box-sizing:border-box}',
'#sup *{box-sizing:border-box}',
'#sup .sp-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}#sup .sp-hd h2{margin:0;font-size:19px;flex:1;min-width:200px}',
'#sup .sp-sub{font-size:12.5px;color:#5b6b82;line-height:1.45}',
'#sup .sp-tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid #e2e8f0;margin:10px 0 12px}',
'#sup .sp-tab{border:none;background:none;padding:9px 12px;font:700 14px inherit;color:#475569;cursor:pointer;border-bottom:3px solid transparent}#sup .sp-tab.on{color:#0f172a;border-bottom-color:#b45309}',
'#sup .sp-n{display:inline-block;min-width:20px;padding:1px 7px;border-radius:999px;background:#e2e8f0;font-size:12px;margin-left:4px}#sup .sp-n.hot{background:#b45309;color:#fff}#sup .sp-n.ok{background:#dcfce7;color:#166534}',
'#sup .sp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}',
'#sup .sp-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;min-width:0}#sup .sp-card.arch{opacity:.65}',
'#sup .sp-card h3{margin:0 0 2px;font-size:16px}#sup .sp-prog{font-size:12px;color:#64748b;margin-bottom:8px}',
'#sup .sp-bal{font-size:22px;font-weight:800;margin:4px 0 2px}#sup .sp-kv{display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);gap:3px 10px;font-size:12.5px;color:#334155}#sup .sp-kv b{color:#0f172a;font-weight:600;overflow-wrap:anywhere;min-width:0}#sup .sp-kv span{min-width:0;overflow-wrap:anywhere}',
'#sup .sp-warn{margin-top:6px;font-size:12.5px;padding:6px 8px;border-radius:8px;background:#fffbeb;color:#92400e;border:1px solid #fde68a}',
'#sup .sp-okm{margin-top:6px;font-size:12.5px;padding:6px 8px;border-radius:8px;background:#f0fdf4;color:#166534}',
'#sup .sp-yn{display:inline-flex;gap:4px;align-items:center}#sup .sp-yn button{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:2px 8px;font:700 12px inherit;cursor:pointer}#sup .sp-yn button.on.y{background:#15803d;color:#fff;border-color:#15803d}#sup .sp-yn button.on.n{background:#b91c1c;color:#fff;border-color:#b91c1c}',
'#sup button.sp-a{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px inherit;cursor:pointer;color:#0f172a;min-height:36px}#sup button.sp-a.go{background:#15803d;border-color:#15803d;color:#fff}#sup button.sp-a.no{color:#b91c1c}#sup button.sp-a:disabled{opacity:.5}',
'#sup .sp-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}',
'#sup .sp-q{font-size:15px;font-weight:700;margin-bottom:4px;overflow-wrap:anywhere}#sup .sp-det{font-size:12.5px;color:#475569;margin-bottom:4px;overflow-wrap:anywhere}#sup .sp-fix{font-size:13px;color:#14532d;background:#f0fdf4;border-radius:8px;padding:6px 8px;margin-top:4px}',
'#sup .sp-tag{display:inline-block;font-size:11px;font-weight:700;color:#7c2d12;background:#ffedd5;border-radius:6px;padding:1px 6px;margin-right:6px}#sup .sp-tag.sure{background:#dcfce7;color:#166534}',
'#sup .sp-asked{opacity:.7}#sup .sp-asked .sp-q:after{content:" — asked";font-weight:600;color:#64748b;font-size:12px}',
'#sup input.sp-in,#sup select.sp-in{padding:7px 8px;border:1px solid #94a3b8;border-radius:8px;font-size:13px;max-width:100%;width:100%}',
'#sup .sp-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin-top:8px}#sup .sp-form label{font-size:12px;color:#475569;display:block}',
'#sup .sp-msg{padding:8px 10px;border-radius:8px;font-size:13px;margin:6px 0}#sup .sp-msg.good{background:#f0fdf4;color:#166534}#sup .sp-msg.bad{background:#fef2f2;color:#b91c1c}',
'#sup table.sp-t{border-collapse:collapse;width:100%;font-size:13px;background:#fff}#sup table.sp-t th,#sup table.sp-t td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}#sup table.sp-t th{color:#475569;font-size:12px}',
'#sup .sp-chip{display:inline-block;font-size:12px;border-radius:999px;padding:1px 8px;background:#f1f5f9;white-space:nowrap}#sup .sp-chip.owed{background:#ffedd5;color:#9a3412}#sup .sp-chip.billed{background:#e0f2fe;color:#075985}#sup .sp-chip.paid{background:#dcfce7;color:#166534}',
'#sup .sp-steps{margin:6px 0 0 18px;padding:0;font-size:13px;line-height:1.5}#sup .sp-scroll{overflow-x:auto}',
'@media (max-width:600px){#sup{padding:10px 8px 20px}#sup .sp-hd h2{min-width:0;flex-basis:100%}#sup .sp-kv{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#sup .sp-grid{grid-template-columns:1fr}#sup .sp-tab{padding:8px 8px;font-size:13px}}'
].join('\n');
function css(){ if (D.getElementById('sup-css')) return; var st = D.createElement('style'); st.id = 'sup-css'; st.textContent = CSS; D.head.appendChild(st); }
var UI = { on: false, tab: 'acc', msg: '', bad: false, edit: '', arch: false, pick: {} };
function root(){ return D.getElementById('gck-root'); }
function host(){
  var r = root(); if (!r) return null;
  var h = D.getElementById('sup'); if (h) return h;
  var body = r.querySelector('#gas-panel') || r.querySelector('#gck-body'); if (!body) return null;
  h = D.createElement('div'); h.id = 'sup'; h.setAttribute('data-gc-keep', '1'); body.parentNode.insertBefore(h, body); return h;
}
function count(){ try { return canUse() && S.at ? arr(result().issues).filter(function(x){ return !x.asked; }).length : 0; } catch (e) { return 0; } }
function paint(){
  var r = root(); if (!r) return;
  if (!canUse()) { var ob = D.getElementById('sup-btn'); if (ob) ob.remove(); r.classList.remove('sup-on'); return; }
  css();
  var bar = D.getElementById('gas-bar');
  if (bar && !D.getElementById('sup-btn')) {
    var b = D.createElement('button'); b.type = 'button'; b.id = 'sup-btn'; b.className = 'gas-b sup-b'; b.setAttribute('data-sup', 'open');
    b.innerHTML = '🏪 Supplier accounts <span class="gas-n" data-sup-n></span>';
    var after = D.getElementById('mok-btn') || bar.querySelector('[data-gas="upload"]'); bar.insertBefore(b, after ? after.nextSibling : bar.firstChild);
  }
  var n = D.querySelector('[data-sup-n]'); if (n) { var c = count(), t = c ? String(c) : ''; if (n.textContent !== t) n.textContent = t; n.style.display = c ? '' : 'none'; }
  r.classList.toggle('sup-on', UI.on);
  if (UI.on && !D.getElementById('sup')) draw();
}
var MOB = null;
function watch(on){
  if (!on) { if (MOB) { MOB.disconnect(); MOB = null; } return; }
  if (MOB || !W.MutationObserver || !D.body) return;
  var due = false;
  MOB = new W.MutationObserver(function(){ if (due || !UI.on || D.getElementById('sup')) return; due = true; ST(function(){ due = false; if (UI.on && !D.getElementById('sup') && root()) draw(); }, 0); });
  MOB.observe(D.body, { childList: true, subtree: true });
}
function open(tab){
  if (!canUse()) return false;
  try { if (W._gcMatchOkUI && W._gcMatchOkUI.close) W._gcMatchOkUI.close(); } catch (e) {}
  UI.on = true; if (tab) UI.tab = tab; UI.msg = ''; watch(true);
  var r = root(); if (r) r.classList.add('sup-on');
  draw();
  pull().then(function(){ draw(); paint(); });
  var h = D.getElementById('sup'); if (h && h.scrollIntoView) try { h.scrollIntoView({ block: 'start' }); } catch (e) {}
  return true;
}
function close(){ UI.on = false; watch(false); var r = root(); if (r) r.classList.remove('sup-on'); var h = D.getElementById('sup'); if (h) h.remove(); }
function tabBtn(k, t, n, cls){ return '<button type="button" class="sp-tab' + (UI.tab === k ? ' on' : '') + '" data-sup-tab="' + k + '">' + t + (n != null ? ' <span class="sp-n' + (cls ? ' ' + cls : '') + '">' + n + '</span>' : '') + '</button>'; }
function yn(id, v){ return '<span class="sp-yn" data-sup-acc="' + esc(id) + '"><button type="button" class="y' + (v === true ? ' on' : '') + '" data-sup="inv-y" title="Yes">✓</button><button type="button" class="n' + (v === false ? ' on' : '') + '" data-sup="inv-n" title="No">✗</button></span>'; }
function accCard(a){
  var h = '<div class="sp-card' + (a.archived ? ' arch' : '') + '" data-sup-acc="' + esc(a.id) + '"><h3>' + esc(a.name) + (a.archived ? ' <span class="sp-tag">archived</span>' : '') + '</h3><div class="sp-prog">' + esc(a.program || 'Supplier account') + (a.acctLast4 ? ' · acct ••' + esc(a.acctLast4) : '') + '</div>';
  h += '<div class="sp-sub">Balance</div><div class="sp-bal">' + (a.balance != null ? esc(money(a.balance)) : '—') + '</div><div class="sp-sub">' + (a.balance != null ? esc(a.balanceFrom) + ', ' + esc(a.stmtDate) : 'no statement yet — it is read when ' + esc(a.name) + ' e-mails one to invoices@') + '</div>';
  h += '<div class="sp-kv" style="margin-top:8px"><span>Open in the CRM</span><b>' + esc(money(a.openTotal)) + ' (' + a.openCount + ')</b><span>Charges not billed yet</span><b>' + esc(money(a.owedNotBilled)) + '</b>' +
    '<span>Terms</span><b>' + esc(a.terms || '—') + '</b><span>Credit limit</span><b>' + (a.creditLimit != null ? esc(money(a.creditLimit)) : '—') + '</b><span>Rep</span><b>' + esc([a.rep, a.repPhone].filter(Boolean).join(' · ') || '—') + '</b>' +
    '<span>E-mails from</span><b>' + esc(a.sendsFrom || (a.domains || []).map(function(d){ return '@' + d; }).join(', ') || '—') + '</b><span>Invoices go to invoices@?</span><b>' + yn(a.id, a.invoicesToUs) + '</b></div>';
  if (a.stale) h += '<div class="sp-warn">' + (a.daysOld == null ? '⚠ No balance yet — no statement in the CRM.' : '⚠ Data is ' + a.daysOld + ' days old — no statement in 35 days.') + '</div>';
  if (a.issues) h += '<div class="sp-warn">⚠ ' + a.issues + ' item' + (a.issues === 1 ? '' : 's') + ' need a look <button type="button" class="sp-a" data-sup="issues" style="min-height:26px;padding:2px 8px">Show</button></div>';
  else if (!a.stale) h += '<div class="sp-okm">✓ Everything matches</div>';
  h += '<div class="sp-acts"><button type="button" class="sp-a" data-sup="edit">Edit</button>' + (a.archived ? '<button type="button" class="sp-a" data-sup="restore">Restore</button>' : '<button type="button" class="sp-a no" data-sup="archive">Archive</button>') + '</div>';
  if (UI.edit === a.id) {
    var f = function(k, l, v, ph){ return '<label>' + l + '<input class="sp-in" data-sup-f="' + k + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(ph || '') + '"></label>'; };
    h += '<div class="sp-form">' + f('acctLast4', 'Account # (last 4 only)', a.acctLast4, '1234') + f('terms', 'Terms', a.terms, 'Net 30') + f('creditLimit', 'Credit limit', a.creditLimit) + f('rep', 'Rep / contact', a.rep) + f('repPhone', 'Rep phone', a.repPhone) +
      f('sendsFrom', 'They e-mail from', a.sendsFrom, 'billing@…') + f('domains', 'Their e-mail domains', (a.domains || []).join(', ')) + f('balance', 'Balance (from their site)', a.balance != null && /typed/.test(a.balanceFrom) ? a.balance : '') + f('balanceAt', 'Balance date', /typed/.test(a.balanceFrom) ? a.stmtDate : today()) + '</div>' +
      '<div class="sp-acts"><button type="button" class="sp-a go" data-sup="save">Save</button><button type="button" class="sp-a" data-sup="cancel">Cancel</button></div>';
  }
  return h + '</div>';
}
function issueCard(it){
  var opts = '';
  if (it.alt === 'pick' || it.alt === 'pickbook' || it.fix.action === 'setJob' || it.fix.action === 'book') {
    var jobs = arr(crm().projects).filter(function(p){ return !p.deleted && !/complete|closed|lost|cancel|archiv/i.test(s(p.status)); });
    var cur = s(UI.pick[it.id] || (it.fix.pid || ''));
    opts = '<select class="sp-in" data-sup-pick style="margin-top:6px"><option value="">— pick the job —</option>' + arr(it.cands).map(function(c){ return '<option value="' + esc(c.pid) + '"' + (cur === c.pid ? ' selected' : '') + '>★ ' + esc(c.name) + ' — ' + esc(c.why) + '</option>'; }).join('') +
      jobs.slice(0, 600).map(function(p){ return '<option value="' + esc(p.id) + '"' + (cur === s(p.id) && !arr(it.cands).some(function(c){ return c.pid === cur; }) ? ' selected' : '') + '>' + esc(p.name) + (s(p.autoPO || p.po) ? ' (' + esc(p.autoPO || p.po) + ')' : '') + '</option>'; }).join('') + '</select>';
  }
  if (it.fix.action === 'setPaid') opts = '<select class="sp-in" data-sup-paid style="margin-top:6px"><option value="">— how was it paid? —</option><option value="charge">Charge account (owed to the supplier)</option><option value="card">Company card</option><option value="cash">Cash</option><option value="check">Check</option></select>';
  return '<div class="sp-card' + (it.asked ? ' sp-asked' : '') + '" data-sup-q="' + esc(it.id) + '" style="margin-bottom:10px"><div><span class="sp-tag">' + esc(it.acctName || 'Supplier') + '</span>' + (it.fix.sure ? '<span class="sp-tag sure">certain</span>' : '') + '</div>' +
    '<div class="sp-q">' + esc(it.title) + '</div><div class="sp-det">' + esc(it.detail) + '</div>' +
    (it.asked ? '<div class="sp-det">Asked ' + esc(s(it.asked.at).slice(0, 10)) + ' by ' + esc(it.asked.by) + '</div>' : '') +
    '<div class="sp-fix">Proposed fix: ' + esc(it.fix.label) + '</div>' + opts +
    '<div class="sp-acts"><button type="button" class="sp-a go" data-sup="apply">✓ ' + esc(it.fix.action === 'asked' ? 'Mark asked' : 'Apply') + '</button><button type="button" class="sp-a no" data-sup="dismiss">✗ Dismiss</button>' +
    (it.file && it.file.ref ? '<button type="button" class="sp-a" data-sup="file">Open the file</button>' : '') + '</div></div>';
}
function draw(){
  if (!UI.on) return; var h = host(); if (!h) return;
  var R = S.at ? result() : null, L = R ? R.issues : [], open = L.filter(function(x){ return !x.asked; }).length;
  var html = '<div class="sp-hd"><h2>🏪 Supplier accounts</h2><button type="button" class="sp-a" data-sup="close">← Back to Accounting</button></div>' +
    '<div class="sp-sub">Every supplier account, its balance and how current it is. The CRM double-checks tickets, receipts, invoices, orders and statements; it links them by itself only when it is certain (the same invoice / ticket #, or PO + amount + date). Everything else is a proposal you ✓ or ✗. It never pays, e-mails a supplier, or writes QuickBooks.</div>' +
    '<div class="sp-tabs">' + tabBtn('acc', 'Accounts', null) + tabBtn('q', '⚠ Needs a look', R ? open : '…', open ? 'hot' : 'ok') + tabBtn('job', 'By job', null) + tabBtn('setup', 'Setup', null) + '</div>';
  if (UI.msg) html += '<div class="sp-msg ' + (UI.bad ? 'bad' : 'good') + '" data-sup-msg>' + esc(UI.msg) + '</div>';
  if (!R) html += '<div class="sp-sub">Reading the supplier mail and statements…</div>';
  else if (UI.tab === 'acc') {
    var A = R.accounts.filter(function(a){ return UI.arch || !a.archived; }), na = R.accounts.filter(function(a){ return a.archived; }).length;
    var tot = R.accounts.filter(function(a){ return !a.archived && a.balance != null; }).reduce(function(t, a){ return t + a.balance; }, 0);
    html += '<div class="sp-sub" style="margin-bottom:8px">Balances on statements: <b>' + esc(money(tot)) + '</b> · ' + R.counts.invoices + ' supplier invoices, ' + R.counts.statements + ' statements, ' + R.counts.tickets + ' tickets / costs, ' + R.counts.orders + ' orders · ' + R.links.filter(function(l){ return l.sure; }).length + ' linked by the CRM (certain)</div>';
    html += '<div class="sp-grid">' + A.map(accCard).join('') + '</div>';
    html += '<div class="sp-acts" style="margin-top:12px"><input class="sp-in" data-sup-newname placeholder="Another supplier (name)" style="max-width:260px"><button type="button" class="sp-a" data-sup="add">+ Add account</button>' + (na ? '<button type="button" class="sp-a" data-sup="showarch">' + (UI.arch ? 'Hide' : 'Show') + ' archived (' + na + ')</button>' : '') + '</div>';
  } else if (UI.tab === 'q') {
    html += L.length ? L.slice(0, 150).map(issueCard).join('') : '<div class="sp-okm" style="font-weight:700;font-size:15px">✓ Nothing needs a look — every invoice, ticket and statement line matches.</div>';
  } else if (UI.tab === 'job') {
    var J = Object.keys(R.byJob).map(function(k){ return R.byJob[k]; }).sort(function(a, b){ return b.owed - a.owed || b.total - a.total; });
    html += '<div class="sp-sub" style="margin-bottom:8px">Every supplier ticket counts on its job once, as soon as it is on the job. Paid or owed is shown beside it and never moves it.</div>';
    html += J.length ? J.slice(0, 80).map(function(j){ return '<div class="sp-card" style="margin-bottom:10px" data-sup-job="' + esc(j.pid) + '"><h3>' + esc(j.name || j.pid) + '</h3><div class="sp-sub">Supplier materials ' + esc(money(j.total)) + ' · still owed on charge accounts <b>' + esc(money(j.owed)) + '</b></div><div class="sp-scroll"><table class="sp-t"><tr><th>Date</th><th>Supplier</th><th>#</th><th>Amount</th><th>Status</th></tr>' +
      j.lines.map(function(l){ return '<tr><td>' + esc(l.date) + '</td><td>' + esc(l.acctName) + '</td><td>' + esc(l.invNo) + '</td><td>' + esc(money(l.amount)) + '</td><td><span class="sp-chip ' + esc(l.status) + '">' + esc(l.chip) + '</span></td></tr>'; }).join('') + '</table></div></div>'; }).join('') : '<div class="sp-sub">No supplier tickets on jobs yet.</div>';
  } else if (UI.tab === 'setup') {
    html += '<div class="sp-sub" style="margin-bottom:8px">Per supplier: send invoices and statements to <b>invoices@grayco-cs.com</b> (order confirmations to <b>orders@grayco-cs.com</b>) and require a PO / job name on every purchase. Tick ✓ when it is done. Full steps: docs/SUPPLIER_EMAIL_SETUP.md.</div>';
    html += R.accounts.filter(function(a){ return !a.archived; }).map(function(a){ var d = !!(a.setup && a.setup.email); return '<div class="sp-card" style="margin-bottom:10px" data-sup-acc="' + esc(a.id) + '"><h3>' + (d ? '✅ ' : '') + esc(a.name) + '</h3><ol class="sp-steps">' + a.steps.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ol><div class="sp-acts"><button type="button" class="sp-a' + (d ? '' : ' go') + '" data-sup="setupdone">' + (d ? 'Undo ✓' : '✓ Done for ' + esc(a.name)) + '</button></div></div>'; }).join('');
  }
  h.innerHTML = html;
  paint();
}
function say(r){ UI.msg = r && r.ok !== false ? (r.note || 'Done.') : ((r && r.error) || 'That did not work.'); UI.bad = !(r && r.ok !== false); S.res = null; draw(); return r; }
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-sup],[data-sup-tab]') : null; if (!t) return;
  var a = t.getAttribute('data-sup'), tb = t.getAttribute('data-sup-tab');
  if (tb) { e.preventDefault(); UI.tab = tb; UI.msg = ''; draw(); return; }
  if (a === 'open') { e.preventDefault(); open(); return; }
  if (!t.closest('#sup')) return;
  if (a === 'close') { close(); return; }
  if (a === 'issues') { UI.tab = 'q'; draw(); return; }
  if (a === 'showarch') { UI.arch = !UI.arch; draw(); return; }
  if (a === 'add') { var nm = D.querySelector('[data-sup-newname]'), name = s(nm && nm.value); if (!name) return say({ ok: false, error: 'Type the supplier\'s name first.' }); var id = 'c_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24); saveAccount(id, { name: name }).then(say); return; }
  var q = t.closest('[data-sup-q]');
  if (q) { var qid = q.getAttribute('data-sup-q');
    if (a === 'file') { var it0 = itemOf(qid); try { if (it0 && it0.file && W._gcOpenRef) W._gcOpenRef(it0.file.ref, it0.file.name); } catch (x) {} return; }
    t.disabled = true;
    if (a === 'dismiss') { dismiss(qid).then(say); return; }
    if (a === 'apply') { var sel = q.querySelector('[data-sup-pick]'), pd = q.querySelector('[data-sup-paid]'), arg = {};
      if (sel && sel.value) { arg.pid = sel.value; var it1 = itemOf(qid); if (it1 && it1.fix.action === 'asked') arg.action = it1.alt === 'pickbook' ? 'book' : 'setJob'; if (it1 && it1.fix.action === 'ack' && it1.alt === 'pick') arg.action = 'setJob'; if (it1 && arg.action === 'setJob' && !it1.fix.exp) arg.exp = it1.ref; if (it1 && arg.action === 'book' && !it1.fix.mail) arg.mail = it1.ref; }
      if (pd) arg.paidWith = pd.value;
      apply(qid, arg).then(say); return; }
  }
  var c = t.closest('[data-sup-acc]'); if (!c) return; var aid = c.getAttribute('data-sup-acc');
  if (a === 'inv-y' || a === 'inv-n') { var cur = (S.acc[aid] || {}).invoicesToUs; var v = a === 'inv-y' ? (cur === true ? null : true) : (cur === false ? null : false); saveAccount(aid, { invoicesToUs: v }).then(say); return; }
  if (a === 'edit') { UI.edit = UI.edit === aid ? '' : aid; draw(); return; }
  if (a === 'cancel') { UI.edit = ''; draw(); return; }
  if (a === 'archive') { saveAccount(aid, { archived: true, archivedAt: nowIso(), archivedBy: myName() }).then(function(r){ r.note = 'Archived (kept, not deleted).'; say(r); }); return; }
  if (a === 'restore') { saveAccount(aid, { archived: false }).then(say); return; }
  if (a === 'setupdone') { var st = Object.assign({}, obj((S.acc[aid] || {}).setup)); st.email = !st.email; st.po = st.email; saveAccount(aid, { setup: st }).then(say); return; }
  if (a === 'save') { var ch = {}; Array.prototype.forEach.call(c.querySelectorAll('[data-sup-f]'), function(i){ ch[i.getAttribute('data-sup-f')] = i.value; });
    ch.domains = s(ch.domains).split(/[\s,;]+/).filter(Boolean); if (s(ch.balance) === '') { delete ch.balance; delete ch.balanceAt; } else ch.balanceBy = myName();
    UI.edit = ''; saveAccount(aid, ch).then(say); return; }
}, true);
D.addEventListener('change', function(e){ var t = e.target; if (!t || !t.closest || !t.closest('#sup')) return; if (t.hasAttribute('data-sup-pick')) { var q = t.closest('[data-sup-q]'); if (q) UI.pick[q.getAttribute('data-sup-q')] = t.value; } }, true);
/* the button only (page-side, like ✅ Match & approve) — nothing here reaches the cloud */
SI(function(){ if (!D.hidden && root()) paint(); }, 1500);
W._gcSuppliersUI = { open: open, close: close, draw: draw, pull: pull, result: function(){ S.res = null; return result(); }, apply: apply, dismiss: dismiss, saveAccount: saveAccount, canUse: canUse, state: function(){ return { S: S, UI: UI }; } };
try { console.log('[GC] 🏪 Supplier accounts — balances, the three-way check, and the setup steps (patch SUPPLIERS)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
</script>
