<script id="gc-patch-payback-screen">
/*__GC_PATCH_PAYBACK__ (owner 12/9: "track which cards are ours so if another card is used for our jobs we have a notification to admin and office
  sometimes an employees or office pays cuz we can't and we need to track it to payback").
  💵 PAY BACK — Accounting's top bar (owners / admins and the office only, by role, never a name, never while viewing as someone else):
    · 💵 Pay back: per person, what is owed back (date, store, job, amount, the receipt) and the total. The office ticks the items and marks them
      "Paid back" with the date and how (check / ADP reimbursement / cash / Zelle) → kept forever (gc_kv "gc_paybacks", never purged). "Not owed"
      and "It is a company card" clear an item (kept too). Nothing is ever paid, texted or e-mailed by the CRM.
    · 💳 Company cards: type, last 4 (ONLY the last 4), nickname, who holds it, company, archive / restore (gc_kv "gc_company_cards", plus the
      cards already in 💎 → 💳 Credit cards, kept in step).
  A purchase is owed back when (window._gcPaybackLib.owedOf): the poster ticked "I paid with my own card / cash — pay me back" on 🧾 Log Expense /
  Snap a receipt; or the receipt says card …1234 and 1234 is not one of ours; or it was paid cash by an employee. A card with no readable last 4 is
  never guessed. The purchase stays on its job unchanged — pay-back is its own status.
  To-Do (patch TD2 reads window._gcTodoExt): ONE line per owed purchase for the owners / admins + the office; the employee's own "the office owes
  you" line for them only (their own items, nobody else's). In-app only. Reads happen when a screen needs them (once per page, or when the page
  opens) — never on a timer. API: window._gcPayback = { open(tab), close(), mine(), model(), stamp(exp, ov), stampMail(exp, rec), markPaid(ids, o),
  notOwed(id, why), assign(id, name), saveCard(id, ch), canUse(), load(force), state() } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_PAYBACK__) return; W.__GC_PATCH_PAYBACK__ = true;
var L = W._gcPaybackLib; if (!L || !D) return;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return L.money(n); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function jget(k, d){ try { var v = JSON.parse(lsGet(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return jget('grayco_user', {}) || {}; }
function myEmail(){ var e = low(me().email); if (!e) try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return e; }
function myName(){ var e = myEmail(), t = e ? arr(crm().users).filter(function(x){ return low(x.email) === e; })[0] : null; if (t && s(t.name)) return s(t.name); var u = me(); return s(u.name) || e.split('@')[0] || ''; }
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
  return L.canEdit({ role: r });
}

/* ── gc_kv (the tests may swap in window._gcOT_kv) ── */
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
var KEYS = { cards: 'gc_company_cards', rec: 'gc_paybacks' };
var S = { cards: {}, since: '', legacy: [], rec: {}, cardsAt: 0, recAt: 0, loading: null, m: null, sig: '' };
function newer(a, b){ return s(a && (a.upd || a.at)) >= s(b && (b.upd || b.at)) ? a : b; }
function mergeMap(mine, theirs){ var o = Object.assign({}, obj(theirs)); Object.keys(obj(mine)).forEach(function(k){ o[k] = o[k] ? newer(mine[k], o[k]) : mine[k]; }); return o; }
function legacyCards(){ try { if (typeof W._gcCards === 'function') return Promise.resolve(W._gcCards()).then(arr, function(){ return []; }); if (W.idbGet) return Promise.resolve(W.idbGet('gc_credit_cards')).then(arr, function(){ return []; }); } catch (e) {} return Promise.resolve([]); }
/* once per page (or when the page opens: force) — never on a timer. The records only on an office / admin computer. */
function load(force){
  if (S.loading) return S.loading;
  if (!force && S.cardsAt && (S.recAt || !canUse())) return Promise.resolve(S);
  var office = canUse();
  S.loading = Promise.all([kvGet(KEYS.cards), legacyCards(), office ? kvGet(KEYS.rec) : Promise.resolve(null)]).then(function(r){
    var c = obj(r[0]); S.cards = mergeMap(S.cards, obj(c.items)); if (s(c.since)) S.since = s(c.since); S.legacy = arr(r[1]); S.cardsAt = Date.now();
    if (office) { S.rec = mergeMap(S.rec, obj(obj(r[2]).items)); S.recAt = Date.now(); }
    S.loading = null; S.m = null; return S;
  }, function(){ S.loading = null; return S; });
  return S.loading;
}
function cardList(){ return S.cardsAt ? L.cards({ items: S.cards }, S.legacy) : null; }
function model(){
  var ex = crm().expenses, cl = cardList(), sig = [ex ? ex.length : 0, S.cardsAt, S.recAt, Object.keys(S.rec).length, S.since, arr(crm().users).length, arr(crm().projects).length].join('|');
  if (S.m && S.sig === sig && S.ex === ex) return S.m;
  S.m = L.build({ expenses: arr(ex), cards: cl, records: { items: S.rec }, projects: arr(crm().projects), users: arr(crm().users), since: S.since || L.START });
  S.sig = sig; S.ex = ex; return S.m;
}
function pushRec(changed){
  S.rec = Object.assign({}, S.rec, changed); S.m = null;
  return kvGet(KEYS.rec).then(function(cur){ var m = mergeMap(S.rec, obj(obj(cur).items)); S.rec = m; S.m = null; return kvPut(KEYS.rec, { items: m, at: nowIso() }); });
}
function pushCards(changed, since){
  S.cards = Object.assign({}, S.cards, changed || {}); if (since != null) S.since = since; S.m = null;
  return kvGet(KEYS.cards).then(function(cur){ cur = obj(cur); var m = mergeMap(S.cards, obj(cur.items)); S.cards = m; S.m = null; if (since == null && s(cur.since)) S.since = s(cur.since);
    return kvPut(KEYS.cards, { items: m, since: S.since || '', at: nowIso() }); });
}

/* ── writing the purchase (its pay-back stamp only — never the amount, the job or how it counts) ── */
function saveExpenses(list, why){
  try { if (W._gcManualNow) W._gcManualNow(why || 'Pay back'); } catch (e) {}
  try { if (typeof W._setExpenses === 'function') W._setExpenses(list.slice()); } catch (e) {}
  try { if (W._crm) W._crm.expenses = list; } catch (e) {}
  try { var up = W._supaUpsertNow || W._supaUpsert; if (up) up('expenses', list); } catch (e) {}
  try { if (W._gcPushAll) ST(function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return Promise.resolve(W.idbSet ? W.idbSet('expenses', list) : null).then(null, function(){});
}
function stampExp(map, what){
  var L0 = arr(crm().expenses).slice(), n = 0;
  L0 = L0.map(function(x){ var f = map[s(x.id)]; if (!f) return x; n++; var y = Object.assign({}, x); Object.keys(f).forEach(function(k){ if (f[k] === undefined) delete y[k]; else y[k] = f[k]; }); y.updatedAt = nowIso(); return y; });
  if (!n) return Promise.resolve(0);
  return saveExpenses(L0, what).then(function(){ S.m = null; return n; });
}

/* ── actions (office / admins) ── */
function itemsBy(ids){ var M = model(), set = {}; ids.forEach(function(i){ set[s(i)] = 1; }); return M.items.filter(function(x){ return set[x.id]; }); }
function markPaid(ids, o){
  o = o || {}; if (!canUse()) return Promise.resolve({ ok: false, error: 'Only the office or an owner marks pay-backs.' });
  var its = itemsBy(ids || []).filter(function(x){ return x.status === 'owed'; });
  if (!its.length) return Promise.resolve({ ok: false, error: 'Tick the purchases that were paid back.' });
  var m = s(o.method); if (!L.METHODS.some(function(x){ return x[0] === m; })) return Promise.resolve({ ok: false, error: 'Pick how it was paid back.' });
  var on = /^\d{4}-\d{2}-\d{2}$/.test(s(o.on)) ? s(o.on) : today(), at = nowIso(), by = myName() || 'office', ch = {}, st = {};
  its.forEach(function(it){ ch[it.id] = { id: it.id, status: 'paid', who: it.who, whoEmail: it.whoEmail, paidOn: on, method: m, note: s(o.note).slice(0, 200), by: by, at: at, upd: at, snap: L.snapOf(it) };
    st[it.id] = { payBack: { status: 'paid', on: on, method: m, by: by, at: at, why: it.why, label: it.label } }; });
  var tot = its.reduce(function(t, x){ return t + x.amount; }, 0);
  return pushRec(ch).then(function(ok){ if (!ok) return { ok: false, error: 'Could not save — try again.' }; return stampExp(st, 'Pay back: paid').then(function(){ return { ok: true, note: '✓ ' + money(tot) + ' marked paid back to ' + (its[0].who || 'them') + ' (' + L.methodLabel(m) + ', ' + on + ') — kept in the history.' }; }); });
}
function notOwed(id, why){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only the office or an owner can do that.' });
  var it = itemsBy([id])[0]; if (!it) return Promise.resolve({ ok: false, error: 'That item is not on the list any more.' });
  var at = nowIso(), ch = {}, st = {}; ch[it.id] = { id: it.id, status: 'notowed', who: it.who, whoEmail: it.whoEmail, note: s(why || 'Not owed').slice(0, 200), by: myName() || 'office', at: at, upd: at, snap: L.snapOf(it) };
  st[it.id] = { payBack: { status: 'notowed', by: myName() || 'office', at: at, note: s(why || 'Not owed').slice(0, 200) } };
  return pushRec(ch).then(function(ok){ return ok ? stampExp(st, 'Pay back: not owed').then(function(){ return { ok: true, note: 'Marked not owed (kept in the history).' }; }) : { ok: false, error: 'Could not save — try again.' }; });
}
function assign(id, name){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only the office or an owner can do that.' });
  var u = arr(crm().users).filter(function(x){ return s(x.name) === s(name) || low(x.email) === low(name); })[0];
  if (!u) return Promise.resolve({ ok: false, error: 'Pick the person who paid.' });
  var it = itemsBy([id])[0]; if (!it) return Promise.resolve({ ok: false, error: 'That item is not on the list any more.' });
  var at = nowIso(), ch = {}, st = {}; ch[id] = { id: id, status: 'owed', who: s(u.name), whoEmail: low(u.email), by: myName(), at: at, upd: at, snap: L.snapOf(it) };
  st[id] = { postedBy: s(u.name), postedByEmail: low(u.email) };
  return pushRec(ch).then(function(){ return stampExp(st, 'Pay back: who paid'); }).then(function(){ return { ok: true, note: 'Set: ' + s(u.name) + ' paid it.' }; });
}
function saveCard(id, ch){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only the office or an owner edits the company cards.' });
  ch = Object.assign({}, ch || {}); var had = s(ch.last4).replace(/\D/g, '').length > 4;
  var base = S.cards[id] || (cardList() || []).filter(function(c){ return c.id === id; })[0] || {};
  var c = L.cleanCard(Object.assign({}, base, ch, { id: id }));
  if (!c.last4) return Promise.resolve({ ok: false, error: 'Type the last 4 digits of the card.' });
  var rec = { id: c.id, type: c.type, last4: c.last4, nickname: c.nickname, holder: c.holder, company: c.company, archived: c.archived, archivedAt: c.archived ? (c.archivedAt || today()) : '', upd: nowIso(), by: myName() };
  var o = {}; o[id] = rec;
  return pushCards(o).then(function(ok){
    if (!ok) return { ok: false, error: 'Could not save — try again.' };
    /* 💎 → 💳 Credit cards keeps the same card (same id, last 4 only) */
    try { if (typeof W._gcCards === 'function' && typeof W._gcSaveCards === 'function') Promise.resolve(W._gcCards()).then(function(l){ l = arr(l).slice(); var i = l.findIndex(function(x){ return s(x.id) === id; });
      var y = Object.assign({}, i >= 0 ? l[i] : { addedAt: nowIso(), limit: 0 }, { id: id, name: rec.nickname || (rec.type + ' ····' + rec.last4), last4: rec.last4, issuer: rec.type, active: !rec.archived });
      if (i >= 0) l[i] = y; else l.push(y); S.legacy = l; return W._gcSaveCards(l); }).then(null, function(){}); } catch (e) {}
    return { ok: true, note: (had ? 'Saved — only the last 4 (…' + rec.last4 + ') are kept.' : 'Saved …' + rec.last4 + '.') };
  });
}
function companyFrom(id){ var it = itemsBy([id])[0]; if (!it || !it.last4) return Promise.resolve({ ok: false, error: 'No card number on that one.' }); var e = arr(crm().expenses).filter(function(x){ return s(x.id) === it.id; })[0] || {};
  return saveCard('card_' + it.last4 + '_' + Date.now().toString(36), { last4: it.last4, type: s(e.cardType) || 'Other', holder: it.who }).then(function(r){ if (r.ok) r.note = '…' + it.last4 + ' is on the company cards now — its purchases are not pay-backs.'; return r; }); }

/* ── 🧾 Log Expense / Snap a receipt: who posted it, and "I paid with my own card / cash — pay me back" ── */
function stamp(exp, ov){
  if (!exp) return exp;
  var n = myName(), e = myEmail();
  if (n && !exp.postedBy) exp.postedBy = n; if (e && !exp.postedByEmail) exp.postedByEmail = e;
  var cb = ov && ov.querySelector ? ov.querySelector('#_lePayMe') : null;
  if (cb && cb.checked) { exp.paidOwn = true; exp.paidOwnAt = nowIso(); }
  S.m = null; return exp;
}
/* an e-mailed receipt: the staff member who sent it in is the poster (a supplier's own e-mail is no one) */
function stampMail(exp, rec){
  if (!exp || !rec) return exp;
  var from = low(rec.fwdFrom || rec.from).replace(/^.*</, '').replace(/>.*$/, '');
  var u = from ? arr(crm().users).filter(function(x){ return low(x.email) === from; })[0] : null;
  if (u && !exp.postedBy) { exp.postedBy = s(u.name); exp.postedByEmail = from; }
  return exp;
}

/* ════════════════ THE SCREEN ════════════════ */
var CSS = [
'#gck-root.pbk-on #gck-body,#gck-root.pbk-on #gas-panel,#gck-root.pbk-on #mok,#gck-root.pbk-on #sup{display:none!important}',
'.gas-b.pbk-b{background:#fff;border-color:#15803d;color:#14532d}.gas-b.pbk-b .gas-n{background:#15803d;color:#fff}',
'#pbk{padding:14px 16px 24px;color:#0f172a;font-size:14px;max-width:100%;box-sizing:border-box}#pbk *{box-sizing:border-box}',
'#pbk .pb-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}#pbk .pb-hd h2{margin:0;font-size:19px;flex:1;min-width:200px}',
'#pbk .pb-sub{font-size:12.5px;color:#5b6b82;line-height:1.45}',
'#pbk .pb-tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid #e2e8f0;margin:10px 0 12px}',
'#pbk .pb-tab{border:none;background:none;padding:9px 12px;font:700 14px inherit;color:#475569;cursor:pointer;border-bottom:3px solid transparent}#pbk .pb-tab.on{color:#0f172a;border-bottom-color:#15803d}',
'#pbk .pb-n{display:inline-block;min-width:20px;padding:1px 7px;border-radius:999px;background:#e2e8f0;font-size:12px;margin-left:4px}#pbk .pb-n.hot{background:#b45309;color:#fff}',
'#pbk .pb-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:10px;min-width:0}#pbk .pb-card.arch{opacity:.65}',
'#pbk .pb-card h3{margin:0;font-size:16px;flex:1;min-width:0;overflow-wrap:anywhere}#pbk .pb-tot{font-size:20px;font-weight:800;color:#9a3412}',
'#pbk .pb-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
'#pbk table.pb-t{border-collapse:collapse;width:100%;font-size:13px;margin-top:8px}#pbk table.pb-t th,#pbk table.pb-t td{border-bottom:1px solid #e2e8f0;padding:6px 6px;text-align:left;vertical-align:top}#pbk table.pb-t th{color:#475569;font-size:12px}#pbk td.r,#pbk th.r{text-align:right;white-space:nowrap}',
'#pbk .pb-chip{display:inline-block;font-size:12px;border-radius:999px;padding:1px 8px;background:#ffedd5;color:#9a3412;white-space:nowrap}#pbk .pb-chip.paid{background:#dcfce7;color:#166534}#pbk .pb-chip.no{background:#f1f5f9;color:#475569}',
'#pbk button.pb-a{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px inherit;cursor:pointer;color:#0f172a;min-height:36px}#pbk button.pb-a.go{background:#15803d;border-color:#15803d;color:#fff}#pbk button.pb-a.no{color:#b91c1c}#pbk button.pb-a.sm{min-height:28px;padding:3px 8px;font-size:12px}#pbk button.pb-a:disabled{opacity:.5}',
'#pbk .pb-link{background:none;border:none;color:#1d4ed8;text-decoration:underline;cursor:pointer;font:inherit;padding:0}',
'#pbk input.pb-in,#pbk select.pb-in{min-width:0;padding:7px 8px;border:1px solid #94a3b8;border-radius:8px;font-size:13px;max-width:100%;width:100%;background:#fff;color:#0f172a}',
'#pbk .pb-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(160px,100%),1fr));gap:8px;margin-top:8px;align-items:end}#pbk .pb-form>*{min-width:0}#pbk .pb-form label{font-size:12px;color:#475569;display:block}',
'#pbk .pb-msg{padding:8px 10px;border-radius:8px;font-size:13px;margin:6px 0}#pbk .pb-msg.good{background:#f0fdf4;color:#166534}#pbk .pb-msg.bad{background:#fef2f2;color:#b91c1c}',
'#pbk .pb-warn{margin:6px 0;font-size:12.5px;padding:8px 10px;border-radius:8px;background:#fffbeb;color:#92400e;border:1px solid #fde68a}',
'#pbk .pb-scroll{overflow-x:auto;max-width:100%}#pbk .pb-hist{margin-top:14px}',
'@media (max-width:600px){#pbk{padding:10px 8px 20px}#pbk .pb-hd h2{min-width:0;flex-basis:100%}#pbk .pb-tab{padding:8px 8px;font-size:13px}#pbk table.pb-t .hx{display:none}#pbk .pb-form{grid-template-columns:repeat(auto-fill,minmax(min(140px,100%),1fr))}#pbk .pb-row>div{min-width:0}}',
'.pbm-ov{position:fixed;inset:0;z-index:100090;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:Inter,Arial,sans-serif}',
'.pbm-box{background:#fff;color:#0f172a;border-radius:14px;max-width:520px;width:100%;padding:16px;margin:auto;box-sizing:border-box}.pbm-box h3{margin:0 0 6px;font-size:18px}',
'.pbm-it{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:6px 0;font-size:13.5px;overflow-wrap:anywhere}.pbm-it b{font-size:15px}.pbm-sub{font-size:12.5px;color:#64748b}',
'.pbm-x{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px;color:#0f172a}'
].join('\n');
function css(){ if (D.getElementById('pbk-css')) return; var st = D.createElement('style'); st.id = 'pbk-css'; st.textContent = CSS; D.head.appendChild(st); }
var UI = { on: false, tab: 'pb', msg: '', bad: false, sel: {}, hist: false, arch: false, edit: '' };
function root(){ return D.getElementById('gck-root'); }
function host(){
  var r = root(); if (!r) return null;
  var h = D.getElementById('pbk'); if (h) return h;
  var body = r.querySelector('#gas-panel') || r.querySelector('#gck-body'); if (!body) return null;
  h = D.createElement('div'); h.id = 'pbk'; h.setAttribute('data-gc-keep', '1'); body.parentNode.insertBefore(h, body); return h;
}
function count(){ try { return canUse() && S.cardsAt ? model().count : 0; } catch (e) { return 0; } }
function paint(){
  var r = root(); if (!r) return;
  if (!canUse()) { var ob = D.getElementById('pbk-btn'); if (ob) ob.remove(); r.classList.remove('pbk-on'); return; }
  css();
  var bar = D.getElementById('gas-bar');
  if (bar && !D.getElementById('pbk-btn')) {
    var b = D.createElement('button'); b.type = 'button'; b.id = 'pbk-btn'; b.className = 'gas-b pbk-b'; b.setAttribute('data-pbk', 'open');
    b.innerHTML = '💵 Pay back <span class="gas-n" data-pbk-n></span>';
    var after = D.getElementById('sup-btn') || D.getElementById('mok-btn') || bar.querySelector('[data-gas="upload"]'); bar.insertBefore(b, after ? after.nextSibling : bar.firstChild);
  }
  var n = D.querySelector('[data-pbk-n]'); if (n) { var c = count(), t = c ? String(c) : ''; if (n.textContent !== t) n.textContent = t; n.style.display = c ? '' : 'none'; }
  r.classList.toggle('pbk-on', UI.on);
  if (UI.on && !D.getElementById('pbk')) draw();
}
var MOB = null;
function watch(on){
  if (!on) { if (MOB) { MOB.disconnect(); MOB = null; } return; }
  if (MOB || !W.MutationObserver || !D.body) return;
  var due = false;
  MOB = new W.MutationObserver(function(){ if (due || !UI.on || D.getElementById('pbk')) return; due = true; ST(function(){ due = false; if (UI.on && !D.getElementById('pbk') && root()) { css(); draw(); paint(); } }, 0); });
  MOB.observe(D.body, { childList: true, subtree: true });
}
function open(tab){
  if (!canUse()) return false;
  try { if (W._gcSuppliersUI && W._gcSuppliersUI.close) W._gcSuppliersUI.close(); } catch (e) {}
  try { if (W._gcMatchOkUI && W._gcMatchOkUI.close) W._gcMatchOkUI.close(); } catch (e) {}
  UI.on = true; if (tab) UI.tab = tab; UI.msg = ''; watch(true); css();
  if (!root()) { try { if (typeof W._setView === 'function') W._setView('taxcenter'); } catch (e) {} }
  var r = root(); if (r) r.classList.add('pbk-on');
  draw();
  load(true).then(function(){ draw(); paint(); });
  var h = D.getElementById('pbk'); if (h && h.scrollIntoView) try { h.scrollIntoView({ block: 'start' }); } catch (e) {}
  return true;
}
function close(){ UI.on = false; watch(false); var r = root(); if (r) r.classList.remove('pbk-on'); var h = D.getElementById('pbk'); if (h) h.remove(); }
function tabBtn(k, t, n, hot){ return '<button type="button" class="pb-tab' + (UI.tab === k ? ' on' : '') + '" data-pbk-tab="' + k + '">' + t + (n != null ? ' <span class="pb-n' + (hot ? ' hot' : '') + '">' + n + '</span>' : '') + '</button>'; }
function whyChip(it){ return '<span class="pb-chip">' + esc(it.why === 'card' ? '💳 Personal card' + (it.last4 ? ' …' + it.last4 : '') : it.why === 'cash' ? '💵 Cash' : '🙋 Own money') + '</span>'; }
function rcptBtn(it){ return it.receipt ? '<button type="button" class="pb-link" data-pbk="rcpt" data-id="' + esc(it.id) + '">Receipt</button>' : '<span class="pb-sub">—</span>'; }
function staffOpts(){ return arr(crm().users).filter(function(u){ return u.active !== false && s(u.name); }).map(function(u){ return '<option value="' + esc(u.name) + '">' + esc(u.name) + '</option>'; }).join(''); }
function personCard(g){
  var allSel = g.owed.every(function(it){ return UI.sel[it.id] !== false; });
  var h = '<div class="pb-card" data-pbk-person="' + esc(g.key) + '"><div class="pb-row"><h3>' + (g.unknown ? '❔ Who paid? (not known yet)' : '👤 ' + esc(g.name)) + '</h3><div><div class="pb-sub" style="text-align:right">Owed back</div><div class="pb-tot" data-pbk-total>' + esc(money(g.total)) + '</div></div></div>';
  h += '<div class="pb-scroll"><table class="pb-t"><tr><th><input type="checkbox" data-pbk="all"' + (allSel ? ' checked' : '') + ' aria-label="All"></th><th>Date</th><th>Store</th><th class="hx">Job</th><th class="r">Amount</th><th class="hx">Why</th><th>Receipt</th><th></th></tr>' +
    g.owed.map(function(it){ return '<tr data-pbk-item="' + esc(it.id) + '"><td><input type="checkbox" data-pbk="pick"' + (UI.sel[it.id] !== false ? ' checked' : '') + ' aria-label="Pick"></td><td>' + esc(it.date) + '</td><td>' + esc(it.store) + '</td><td class="hx">' + esc(it.job || '—') + '</td><td class="r"><b>' + esc(money(it.amount)) + '</b></td><td class="hx">' + whyChip(it) + '</td><td>' + rcptBtn(it) + '</td><td style="white-space:nowrap">' +
      (g.unknown ? '<select class="pb-in" data-pbk-who style="max-width:140px;margin-bottom:4px"><option value="">— who paid? —</option>' + staffOpts() + '</select><button type="button" class="pb-a sm" data-pbk="assign">Set</button> ' : '') +
      (it.why === 'card' && it.last4 ? '<button type="button" class="pb-a sm" data-pbk="ours" title="…' + esc(it.last4) + ' is a company card">Ours</button> ' : '') + '<button type="button" class="pb-a sm no" data-pbk="notowed">Not owed</button></td></tr>'; }).join('') + '</table></div>';
  if (!g.unknown) h += '<div class="pb-form"><label>Paid back on<input type="date" class="pb-in" data-pbk-f="on" value="' + today() + '"></label><label>How<select class="pb-in" data-pbk-f="method"><option value="">— how? —</option>' + L.METHODS.map(function(m){ return '<option value="' + m[0] + '">' + esc(m[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label>Note (optional)<input class="pb-in" data-pbk-f="note" placeholder="check #, memo…"></label><div><button type="button" class="pb-a go" data-pbk="paid" style="width:100%">✓ Mark paid back</button></div></div>';
  return h + '</div>';
}
function histHtml(M){
  var H = M.items.filter(function(x){ return x.status !== 'owed'; }).sort(function(a, b){ return s(b.paidOn || b.at).localeCompare(s(a.paidOn || a.at)); });
  if (!H.length) return '';
  var h = '<div class="pb-hist"><button type="button" class="pb-a" data-pbk="hist">' + (UI.hist ? 'Hide' : 'Show') + ' the history (' + H.length + ')</button>';
  if (UI.hist) h += '<div class="pb-scroll"><table class="pb-t" data-pbk-history><tr><th>Person</th><th>Date</th><th>Store</th><th class="hx">Job</th><th class="r">Amount</th><th>Paid back</th><th>Receipt</th></tr>' + H.map(function(it){
    return '<tr data-pbk-hist="' + esc(it.id) + '"><td>' + esc(it.who || '—') + '</td><td>' + esc(it.date) + '</td><td>' + esc(it.store) + '</td><td class="hx">' + esc(it.job || '—') + '</td><td class="r">' + esc(money(it.amount)) + '</td><td>' +
      (it.status === 'paid' ? '<span class="pb-chip paid">✓ ' + esc(it.paidOn) + ' · ' + esc(L.methodLabel(it.method)) + '</span>' : '<span class="pb-chip no">Not owed</span>') + (it.note ? ' <span class="pb-sub">' + esc(it.note) + '</span>' : '') + (it.by ? ' <span class="pb-sub">— ' + esc(it.by) + '</span>' : '') + '</td><td>' + rcptBtn(it) + '</td></tr>'; }).join('') + '</table></div>';
  return h + '</div>';
}
function cardRow(c){
  var h = '<div class="pb-card' + (c.archived ? ' arch' : '') + '" data-pbk-card="' + esc(c.id) + '"><div class="pb-row"><h3>💳 ' + esc(c.type || 'Card') + ' …' + esc(c.last4) + (c.nickname ? ' — ' + esc(c.nickname) : '') + (c.archived ? ' <span class="pb-chip no">archived</span>' : '') + '</h3>' +
    '<button type="button" class="pb-a sm" data-pbk="cedit">Edit</button>' + (c.archived ? '<button type="button" class="pb-a sm" data-pbk="crestore">Restore</button>' : '<button type="button" class="pb-a sm no" data-pbk="carch">Archive</button>') + '</div>' +
    '<div class="pb-sub">Holder: <b>' + esc(c.holder || '—') + '</b> · Company: <b>' + esc(L.companyLabel(c.company) || '—') + '</b>' + (c.legacy ? ' · from 💎 Credit cards' : '') + '</div>';
  if (UI.edit === c.id) h += cardForm(c);
  return h + '</div>';
}
function cardForm(c){
  c = c || {}; var hl = '<datalist id="pbk-staff">' + staffOpts() + '</datalist>';
  return '<div class="pb-form" data-pbk-cform="' + esc(c.id || 'new') + '"><label>Type<select class="pb-in" data-pbk-c="type">' + L.TYPES.map(function(t){ return '<option' + (c.type === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
    '<label>Last 4 only<input class="pb-in" data-pbk-c="last4" inputmode="numeric" maxlength="4" placeholder="1234" value="' + esc(c.last4 || '') + '"></label><label>Nickname<input class="pb-in" data-pbk-c="nickname" placeholder="e.g. Fuel card" value="' + esc(c.nickname || '') + '"></label>' +
    '<label>Who holds it<input class="pb-in" data-pbk-c="holder" list="pbk-staff" value="' + esc(c.holder || '') + '"></label>' + hl +
    '<label>Company<select class="pb-in" data-pbk-c="company"><option value="">—</option>' + L.COMPANIES.map(function(x){ return '<option value="' + x[0] + '"' + (c.company === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>' +
    '<div><button type="button" class="pb-a go" data-pbk="csave" style="width:100%">' + (c.id ? 'Save' : '+ Add card') + '</button></div></div>';
}
function draw(){
  if (!UI.on) return; var h = host(); if (!h) return;
  var ready = !!S.cardsAt, M = ready ? model() : null, CL = cardList() || [];
  var html = '<div class="pb-hd"><h2>💵 Pay back</h2><button type="button" class="pb-a" data-pbk="close">← Back to Accounting</button></div>' +
    '<div class="pb-sub">Purchases for our jobs paid with someone\'s own card or cash. The purchase stays on its job as it is — this only tracks paying the person back. The CRM never pays, texts or e-mails anyone.</div>' +
    '<div class="pb-tabs">' + tabBtn('pb', '💵 Pay back', M ? M.count : '…', M && M.count) + tabBtn('cards', '💳 Company cards', ready ? CL.filter(function(c){ return !c.archived; }).length : '…') + '</div>';
  if (UI.msg) html += '<div class="pb-msg ' + (UI.bad ? 'bad' : 'good') + '" data-pbk-msg>' + esc(UI.msg) + '</div>';
  if (!ready) html += '<div class="pb-sub">Reading the company cards…</div>';
  else if (UI.tab === 'pb') {
    if (!CL.length) html += '<div class="pb-warn">No company cards on the list yet — a receipt paid by card can only be checked once our cards are in 💳 Company cards. ("I paid with my own money" and cash still show here.)</div>';
    var P = M.people.filter(function(g){ return g.owed.length; });
    html += '<div class="pb-sub" style="margin-bottom:8px">Owed back now: <b data-pbk-grand>' + esc(money(M.total)) + '</b> · ' + M.count + ' purchase' + (M.count === 1 ? '' : 's') + ' · ' + P.filter(function(g){ return !g.unknown; }).length + ' people</div>';
    html += P.length ? P.map(personCard).join('') : '<div class="pb-card" style="font-weight:700;color:#166534">✓ Nobody is owed anything right now.</div>';
    html += histHtml(M);
  } else {
    var A = CL.filter(function(c){ return UI.arch || !c.archived; }), na = CL.filter(function(c){ return c.archived; }).length;
    html += '<div class="pb-sub" style="margin-bottom:8px">Our cards — only the last 4 digits are ever kept. A receipt paid with a card that is not on this list becomes a pay-back (owners / admins and the office get a To-Do).</div>';
    html += A.length ? A.map(cardRow).join('') : '<div class="pb-warn">No company cards yet — add each one below.</div>';
    if (na) html += '<div class="pb-acts" style="margin:6px 0"><button type="button" class="pb-a" data-pbk="showarch">' + (UI.arch ? 'Hide' : 'Show') + ' archived (' + na + ')</button></div>';
    html += '<div class="pb-card"><h3>Add a company card</h3>' + cardForm(null) + '</div>';
    html += '<div class="pb-card"><div class="pb-form"><label>Look for card / cash pay-backs from<input type="date" class="pb-in" data-pbk-since value="' + esc(S.since || L.START) + '"></label><div><button type="button" class="pb-a" data-pbk="since" style="width:100%">Save the date</button></div></div><div class="pb-sub" style="margin-top:6px">"I paid with my own money" always counts, whatever the date.</div></div>';
  }
  h.innerHTML = html;
  paint();
}
function say(r){ UI.msg = r && r.ok !== false ? (r.note || 'Done.') : ((r && r.error) || 'That did not work.'); UI.bad = !(r && r.ok !== false); S.m = null; draw(); return r; }

/* the receipt: a stored file (sb:… / a link) or the Log Expense photo on this computer */
function openReceipt(id){
  var it = itemsBy([id])[0] || mineItems().filter(function(x){ return x.id === id; })[0]; var r = it && it.receipt; if (!r) return;
  if (r.ref) { try { if (typeof W._gcOpenRef === 'function') { W._gcOpenRef(r.ref, r.name); return; } } catch (e) {} if (/^https?:/i.test(r.ref)) { try { W.open(r.ref, '_blank', 'noopener'); } catch (e) {} return; } }
  Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : []).then(function(docs){
    docs = arr(docs); var d = docs.filter(function(x){ return r.doc && s(x.id) === r.doc; })[0] || docs.filter(function(x){ return s(x.pid) === it.pid && /receipt/i.test(s(x.tag) + ' ' + s(x.name)) && s(x.name).indexOf(it.date) >= 0; })[0];
    sheet('<h3>🧾 ' + esc(it.store) + ' · ' + esc(money(it.amount)) + '</h3>' + (d && d.data ? '<img alt="Receipt" src="' + esc(d.data) + '" style="max-width:100%;border-radius:8px">' : d && (d.url || d.ref) ? '<a href="' + esc(d.url || d.ref) + '" target="_blank" rel="noopener">Open the receipt</a>' : '<div class="pbm-sub">The receipt photo is on the phone that took it — it is not on this computer yet.</div>'));
  }, function(){});
}
function sheet(inner){
  css(); var ov = D.createElement('div'); ov.className = 'pbm-ov'; ov.setAttribute('data-pbk-sheet', '1');
  ov.innerHTML = '<div class="pbm-box">' + inner + '<div style="margin-top:12px;text-align:right"><button type="button" class="pbm-x" data-pbm="x">Close</button></div></div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-pbm="x"]'))) ov.remove(); var b = e.target.closest && e.target.closest('[data-pbm-rcpt]'); if (b) openReceipt(b.getAttribute('data-pbm-rcpt')); });
  D.body.appendChild(ov); return ov;
}

/* ── the employee: their own pay-backs only ── */
function mineItems(){
  var em = myEmail(), nm = low(myName()); if (!em && !nm) return [];
  return model().items.filter(function(it){ return (em && low(it.whoEmail) === em) || (!it.whoEmail && nm && low(it.who) === nm); });
}
function mine(){
  return load(false).then(function(){
    var L0 = mineItems(), ow = L0.filter(function(x){ return x.status === 'owed'; }), pd = L0.filter(function(x){ return x.status === 'paid'; }).slice(0, 10);
    var tot = ow.reduce(function(t, x){ return t + x.amount; }, 0);
    var row = function(it){ return '<div class="pbm-it" data-pbm-item="' + esc(it.id) + '"><b>' + esc(money(it.amount)) + '</b> · ' + esc(it.store) + '<div class="pbm-sub">' + esc(it.date) + (it.job ? ' · ' + esc(it.job) : '') + ' · ' + esc(it.label) +
      (it.status === 'paid' ? ' · ✓ paid back ' + esc(it.paidOn) + ' (' + esc(L.methodLabel(it.method)) + ')' : ' · waiting for the office') + '</div>' + (it.receipt ? '<button type="button" class="pbm-x" style="min-height:30px;padding:3px 10px;margin-top:4px" data-pbm-rcpt="' + esc(it.id) + '">Receipt</button>' : '') + '</div>'; };
    sheet('<h3>💵 My pay-backs</h3><div class="pbm-sub" style="margin-bottom:6px">Purchases for our jobs you paid with your own card or cash. The office pays you back and marks them here.</div>' +
      '<div style="font-size:15px;margin:6px 0">The office owes you <b data-pbm-total>' + esc(money(tot)) + '</b></div>' + (ow.length ? ow.map(row).join('') : '<div class="pbm-sub">Nothing waiting.</div>') +
      (pd.length ? '<div style="font-weight:700;margin-top:10px">Paid back</div>' + pd.map(row).join('') : ''));
    return { owed: ow.length, total: tot };
  });
}

D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-pbk],[data-pbk-tab],[data-sup="open"]') : null; if (!t) return;
  if (t.getAttribute('data-sup') === 'open') { if (UI.on) close(); return; }
  var a = t.getAttribute('data-pbk'), tb = t.getAttribute('data-pbk-tab');
  if (tb) { e.preventDefault(); UI.tab = tb; UI.msg = ''; UI.edit = ''; draw(); return; }
  if (a === 'open') { e.preventDefault(); open(); return; }
  if (!t.closest('#pbk')) return;
  if (a === 'close') { close(); return; }
  if (a === 'hist') { UI.hist = !UI.hist; draw(); return; }
  if (a === 'showarch') { UI.arch = !UI.arch; draw(); return; }
  var row = t.closest('[data-pbk-item]'), id = row ? row.getAttribute('data-pbk-item') : (t.getAttribute('data-id') || '');
  if (a === 'rcpt') { openReceipt(t.getAttribute('data-id')); return; }
  if (a === 'pick') { UI.sel[id] = !!t.checked; return; }
  if (a === 'all') { var pc = t.closest('[data-pbk-person]'); Array.prototype.forEach.call(pc.querySelectorAll('[data-pbk-item]'), function(r){ UI.sel[r.getAttribute('data-pbk-item')] = !!t.checked; var c = r.querySelector('[data-pbk="pick"]'); if (c) c.checked = !!t.checked; }); return; }
  if (a === 'notowed') { t.disabled = true; notOwed(id, 'Not owed (office)').then(say); return; }
  if (a === 'ours') { t.disabled = true; companyFrom(id).then(say); return; }
  if (a === 'assign') { var w = row.querySelector('[data-pbk-who]'); t.disabled = true; assign(id, w ? w.value : '').then(say); return; }
  if (a === 'paid') { var P = t.closest('[data-pbk-person]'), ids = [], f = {};
    Array.prototype.forEach.call(P.querySelectorAll('[data-pbk-item]'), function(r){ var c = r.querySelector('[data-pbk="pick"]'); if (c && c.checked) ids.push(r.getAttribute('data-pbk-item')); });
    Array.prototype.forEach.call(P.querySelectorAll('[data-pbk-f]'), function(i){ f[i.getAttribute('data-pbk-f')] = i.value; });
    t.disabled = true; markPaid(ids, f).then(say); return; }
  var cc = t.closest('[data-pbk-card]'), cid = cc ? cc.getAttribute('data-pbk-card') : '';
  if (a === 'cedit') { UI.edit = UI.edit === cid ? '' : cid; draw(); return; }
  if (a === 'carch') { saveCard(cid, { archived: true, archivedAt: today() }).then(function(r){ if (r.ok) r.note = 'Archived (kept, not deleted).'; say(r); }); return; }
  if (a === 'crestore') { saveCard(cid, { archived: false, archivedAt: '' }).then(say); return; }
  if (a === 'csave') { var fm = t.closest('[data-pbk-cform]'), ch = {}; Array.prototype.forEach.call(fm.querySelectorAll('[data-pbk-c]'), function(i){ ch[i.getAttribute('data-pbk-c')] = i.value; });
    var fid = fm.getAttribute('data-pbk-cform'); if (fid === 'new') fid = 'card_' + s(ch.last4).replace(/\D/g, '').slice(-4) + '_' + Date.now().toString(36);
    UI.edit = ''; saveCard(fid, ch).then(say); return; }
  if (a === 'since') { var v = (D.querySelector('[data-pbk-since]') || {}).value; if (!/^\d{4}-\d{2}-\d{2}$/.test(s(v))) return say({ ok: false, error: 'Pick a date.' }); pushCards(null, v).then(function(ok){ say(ok ? { ok: true, note: 'Pay-backs are looked for from ' + v + '.' } : { ok: false, error: 'Could not save — try again.' }); }); return; }
}, true);

/* To-Do (patch TD2): ONE line per owed purchase for the owners / admins + the office; the employee's own line for them only */
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){
  try {
    if (!W._crm || !arr(crm().expenses).length) return [];
    if (!S.cardsAt && !S.loading) load(false);   /* the first time only (a read once per page, not a timer) */
    var company = canUse(), out = L.todo(model(), { company: company, name: myName(), email: myEmail() });
    out.forEach(function(o){ o.act = /^payback-mine/.test(o.key) ? { l: 'See them', f: function(){ mine(); } } : { l: 'Pay back', f: function(){ open('pb'); } }; });
    return viewingAs() ? out.filter(function(o){ return o.vis !== 'company'; }) : out;
  } catch (e) { return []; }
});
/* the button only (page-side) — nothing here reaches the cloud */
SI(function(){ if (!D.hidden && root()) paint(); }, 1500);
W._gcPayback = { open: open, close: close, draw: draw, mine: mine, model: function(){ S.m = null; return model(); }, stamp: stamp, stampMail: stampMail, markPaid: markPaid, notOwed: notOwed, assign: assign, saveCard: saveCard, canUse: canUse, load: load, cards: cardList, state: function(){ return { S: S, UI: UI }; } };
try { console.log('[GC] 💵 Pay back — company cards, personal card / cash pay-backs (patch PAYBACK)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
</script>
