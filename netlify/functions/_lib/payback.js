/* netlify/functions/_lib/payback.js — patch PAYBACK (owner 12/9: "track which cards are ours so if another card is used for our jobs we have a
   notification to admin and office sometimes an employees or office pays cuz we can't and we need to track it to payback").

   ONE file, two homes (like suppliers.js): node require()s it (tools/tests/test_PAYBACK_fn.mjs); tools/patch_PAYBACK.py inlines the same text in
   index.html as <script id="gc-patch-payback"> → window._gcPaybackLib. Pure: no I/O, no timers.

   1. COMPANY CARDS — cards(stored, legacy): the office's list (gc_kv "gc_company_cards" { items: { id: card } }, merged by id, newest wins) on top
      of the cards already in 💎 → 💳 Credit cards (gc_credit_cards: { id, name, last4, issuer, active }). A card: type, last 4 (ONLY the last 4 —
      a longer number is cut to its last 4), nickname, who holds it, company (GrayCo / Mitigation / Environmental), archived (kept, never deleted).
   2. owedOf(expense, ctx) — is this purchase owed back to the person who made it?
        · own     — the poster ticked "I paid with my own card / cash — pay me back"            (always)
        · card    — the receipt says card …1234 and 1234 is NOT one of ours                       (only when the card list has a card, and from `since`)
        · cash    — paid cash, posted by a person (not an owner, not automatic / e-mail)          (from `since`)
      A card with no readable last 4 is never guessed (it stays in Supplier accounts' "Needs a look"). A company-card statement line is never owed.
   3. build(input) — the 💵 Pay back list: per person, what is still owed back (each item: date, store, job, amount, receipt) and the total; the
      items marked paid back (date + method: check / ADP reimbursement / cash / Zelle) and "not owed" — kept forever (gc_kv "gc_paybacks").
      The purchase stays on its job exactly as it was: pay-back is a separate status, never a cost change.
   4. todo(model, who) — the To-Do lines: ONE per owed purchase for the owners / admins + the office (by role); the person's own "the office owes
      you" line for them only. In-app only — nothing here texts, e-mails or pays anyone. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function ymd(v){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function money(n){ var v = r2(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function last4(v){ var d = s(v).replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; }
function hash(t){ var h = 5381; t = s(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }

var START = '2026-12-09';   /* card / cash pay-backs are looked for from the day this shipped (the office can move it in 💳 Company cards) */
var TYPES = ['Visa', 'Mastercard', 'Amex', 'Discover', 'Debit card', 'Fuel card', 'Other'];
var COMPANIES = [['construction', 'GrayCo'], ['mitigation', 'Mitigation'], ['environmental', 'Environmental']];
var METHODS = [['check', 'Check'], ['adp', 'ADP reimbursement'], ['cash', 'Cash'], ['zelle', 'Zelle']];
function methodLabel(k){ for (var i = 0; i < METHODS.length; i++) if (METHODS[i][0] === k) return METHODS[i][1]; return s(k); }
function companyLabel(k){ for (var i = 0; i < COMPANIES.length; i++) if (COMPANIES[i][0] === k) return COMPANIES[i][1]; return ''; }
function cardType(t){ t = low(t); if (!t) return ''; if (/visa/.test(t)) return 'Visa'; if (/master|\bm\/?c\b/.test(t)) return 'Mastercard'; if (/amex|american/.test(t)) return 'Amex'; if (/disc/.test(t)) return 'Discover'; if (/debit/.test(t)) return 'Debit card'; if (/fuel|fleet|wex/.test(t)) return 'Fuel card'; return 'Other'; }

/* ── 1. the company cards ── */
function cleanCard(c){
  c = obj(c);
  var l4 = last4(c.last4 || c.cardLast4 || c.number);
  var co = low(c.company); if (!companyLabel(co)) co = '';
  return { id: s(c.id).slice(0, 60) || ('card_' + l4), type: cardType(c.type || c.cardType || c.issuer || c.name) || '', last4: l4, nickname: s(c.nickname || c.name).slice(0, 60), holder: s(c.holder).slice(0, 80),
    company: co, archived: c.archived === true || c.active === false, archivedAt: ymd(c.archivedAt), upd: s(c.upd || c.at || c.addedAt), by: s(c.by).slice(0, 80), legacy: c.legacy === true };
}
/* the office's list (by id) over 💎 Credit cards' list; only cards with a last 4 count */
function cards(stored, legacy){
  var items = obj(obj(stored).items || stored), out = [], seen = {};
  Object.keys(items).forEach(function(k){ var c = cleanCard(Object.assign({ id: k }, items[k])); c.id = s(k).slice(0, 60); if (!c.last4 || seen[c.id]) return; seen[c.id] = 1; out.push(c); });
  arr(legacy).forEach(function(l){ var c = cleanCard(Object.assign({}, l, { legacy: true })); if (!c.last4 || seen[c.id]) return; if (out.some(function(x){ return x.last4 === c.last4 && x.type === c.type; }) && c.type) return; seen[c.id] = 1; out.push(c); });
  out.sort(function(a, b){ return (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || a.last4.localeCompare(b.last4); });
  return out;
}
/* is …1234 ours on that day? (an archived card stays ours for what was bought on or before the day it was archived) */
function companyCard(l4, day, list){
  l4 = last4(l4); if (!l4) return null; day = ymd(day);
  var hit = arr(list).filter(function(c){ return c.last4 === l4; });
  for (var i = 0; i < hit.length; i++) { var c = hit[i]; if (!c.archived || !c.archivedAt || !day || day <= c.archivedAt) return c; }
  return null;
}

/* ── 2. is it owed back? ── */
var AUTO_RE = /automatic|e-?mail|receipts@|invoices@|bulk drop|\bcrm\b|import|statement|quickbooks|\bqb\b|system/i;
function poster(e){
  e = obj(e);
  var cand = [[e.postedBy, e.postedByEmail], [e.lejBy, e.lejByEmail], [e.enteredBy, e.enteredByEmail], [e.addedBy, e.addedByEmail], [e.createdBy, e.createdByEmail], [e.by, e.byEmail]];
  for (var i = 0; i < cand.length; i++) { var n = s(cand[i][0]), m = low(cand[i][1]); if ((n || m) && !AUTO_RE.test(n)) return { name: n || m, email: /@/.test(m) ? m : '' }; }
  return { name: '', email: '' };
}
function personOf(users, name, email){
  var n = low(name), m = low(email);
  return arr(users).filter(function(u){ return (m && low(u.email) === m) || (n && low(u.name) === n); })[0] || null;
}
function isOwnerUser(u){ u = obj(u); return /^owner\b/i.test(s(u.role)) || low(u.payType) === 'owner' || /\bowner\b/i.test(s(u.profile)); }
function dead(e){ return !e || !s(e.id) || e.deleted === true || e._deleted === true || e.archived === true || !!e._dupOf || e.rejected === true || /^(void|voided|deleted|denied|rejected|archived|duplicate)$/i.test(s(e.status)) || /^(payment|mpo|cardpayment|income)$/i.test(s(e.type)); }
function isStatementLine(e){ var t = low(e.source) + ' ' + low(e.payMethod || e.method) + ' ' + low(e.category); return /creditcard|card statement|card charge|cc import|statement/.test(t) && e.paidWith !== 'card'; }
function dayOf(e){ return ymd(e.enteredAt || e.at || e.createdAt) || ymd(e.date); }
/* ctx: { cards: [..] | null (not loaded: no card decision), since, users } → null | { why, label, last4, card } */
function owedOf(e, ctx){
  ctx = ctx || {}; e = obj(e);
  if (dead(e)) return null;
  if (!(r2(e.amt != null ? e.amt : e.amount) > 0)) return null;
  if (e.paidOwn === true) return { why: 'own', label: 'Paid with their own money', last4: last4(e.cardLast4), card: s(e.cardType) };
  var since = ymd(ctx.since) || START, day = dayOf(e);
  if (day && day < since) return null;
  var pw = low(typeof e.paidWith === 'object' && e.paidWith ? e.paidWith.paidWith : e.paidWith);
  if (pw === 'card') {
    if (isStatementLine(e)) return null;
    var l4 = last4(e.cardLast4); if (!l4) return null;                  /* never guessed */
    if (!Array.isArray(ctx.cards) || !ctx.cards.length) return null;   /* no card list yet: nothing to compare with */
    if (companyCard(l4, ymd(e.date) || day, ctx.cards)) return null;
    var t = cardType(e.cardType) || 'Card';
    return { why: 'card', label: 'Personal card ' + (t === 'Other' ? 'Card' : t) + ' …' + l4, last4: l4, card: t };
  }
  if (pw === 'cash') {
    var p = poster(e); if (!p.name && !p.email) return null;
    var u = personOf(ctx.users, p.name, p.email); if (u && isOwnerUser(u)) return null;
    return { why: 'cash', label: 'Paid cash', last4: '', card: '' };
  }
  return null;
}

/* ── 3. the pay-back list ── */
function cleanRec(r){
  r = obj(r);
  var st = /^(paid|notowed|owed)$/.test(s(r.status)) ? s(r.status) : 'owed';
  return { id: s(r.id).slice(0, 80), status: st, who: s(r.who).slice(0, 80), whoEmail: low(r.whoEmail).slice(0, 120), paidOn: ymd(r.paidOn), method: s(r.method).slice(0, 20), note: s(r.note).slice(0, 200),
    by: s(r.by).slice(0, 80), at: s(r.at), upd: s(r.upd || r.at), snap: obj(r.snap) };
}
function jobName(projects, pid){ pid = s(pid); if (!pid) return ''; var p = arr(projects).filter(function(x){ return s(x.id) === pid; })[0]; return p ? s(p.name || p.client || pid) : ''; }
function receiptOf(e){
  var f = arr(e.files)[0] || {};
  var ref = typeof e.receipt === 'string' ? s(e.receipt) : s(e.receiptRef || e.receiptUrl || f.ref || e.fileRef);
  var doc = s(e.receiptDocId);
  return ref || doc || e.receipt === true ? { ref: ref, doc: doc, name: s(e.receiptName || f.name) || 'Receipt', has: true } : null;
}
function keyOf(name, email){ return email ? 'e:' + low(email) : name ? 'n:' + low(name) : 'unknown'; }
/* input: { expenses, cards (null = not loaded), records ({ items } | map), projects, users, since } */
function build(input){
  input = input || {};
  var recs = {}, items0 = obj(obj(input.records).items || input.records);
  Object.keys(items0).forEach(function(k){ var r = cleanRec(Object.assign({ id: k }, items0[k])); r.id = s(k); recs[r.id] = r; });
  var ctx = { cards: input.cards, since: input.since, users: input.users }, seenExp = {}, all = [];
  arr(input.expenses).forEach(function(e){
    var id = s(e.id); if (!id || seenExp[id]) return; seenExp[id] = 1;
    var rec = recs[id], stamp = obj(e.payBack);
    var why = owedOf(e, ctx);
    if (!why && !rec && !/^(paid|notowed)$/.test(s(stamp.status))) return;
    if (!why && rec && rec.status === 'owed') return;                    /* a person assigned, but it is no longer owed (e.g. now a company card) */
    if (!why && dead(e) && !rec) return;
    var p = poster(e), who = rec && rec.who ? rec.who : p.name, whoEmail = rec && rec.whoEmail ? rec.whoEmail : p.email;
    var u = personOf(input.users, who, whoEmail); if (u) { who = s(u.name) || who; whoEmail = low(u.email) || whoEmail; }
    var amount = r2(e.amt != null ? e.amt : e.amount);
    var it = { id: id, expId: id, date: ymd(e.date) || dayOf(e), store: s(e.vendor || e.payee || e.aiVendor) || 'Store', pid: s(e.pid || e.jobId), job: jobName(input.projects, e.pid || e.jobId) || (e.overhead ? 'Overhead' : ''),
      amount: amount, why: why ? why.why : s((rec && rec.snap && rec.snap.why) || stamp.why), label: why ? why.label : s((rec && rec.snap && rec.snap.label) || stamp.label || 'Pay back'), last4: why ? why.last4 : s(rec && rec.snap && rec.snap.last4),
      receipt: receiptOf(e), who: who, whoEmail: whoEmail, key: keyOf(who, whoEmail), status: 'owed', paidOn: '', method: '', note: '', by: '', gone: false };
    var st = rec && rec.status !== 'owed' ? rec : (/^(paid|notowed)$/.test(s(stamp.status)) ? cleanRec(Object.assign({ id: id }, stamp, { paidOn: stamp.on || stamp.paidOn })) : null);
    if (st) { it.status = st.status; it.paidOn = st.paidOn; it.method = st.method; it.note = st.note; it.by = st.by; it.at = st.at; }
    all.push(it);
  });
  /* kept forever: a paid / not-owed record whose purchase is gone still shows (from its snapshot) */
  Object.keys(recs).forEach(function(id){
    var r = recs[id]; if (seenExp[id] || r.status === 'owed') return; var sn = r.snap;
    all.push({ id: id, expId: id, date: ymd(sn.date), store: s(sn.store) || 'Store', pid: s(sn.pid), job: s(sn.job), amount: r2(sn.amount), why: s(sn.why), label: s(sn.label) || 'Pay back', last4: s(sn.last4), receipt: sn.receipt || null,
      who: r.who || s(sn.who), whoEmail: r.whoEmail || low(sn.whoEmail), key: keyOf(r.who || s(sn.who), r.whoEmail || low(sn.whoEmail)), status: r.status, paidOn: r.paidOn, method: r.method, note: r.note, by: r.by, at: r.at, gone: true });
  });
  all.sort(function(a, b){ return (b.date || '').localeCompare(a.date || '') || a.id.localeCompare(b.id); });
  var people = {}, order = [];
  all.forEach(function(it){
    var g = people[it.key]; if (!g) { g = people[it.key] = { key: it.key, name: it.who || '', email: it.whoEmail || '', unknown: !it.who && !it.whoEmail, owed: [], paid: [], notOwed: [], total: 0, paidTotal: 0 }; order.push(g); }
    if (it.status === 'owed') { g.owed.push(it); g.total = r2(g.total + it.amount); } else if (it.status === 'paid') { g.paid.push(it); g.paidTotal = r2(g.paidTotal + it.amount); } else g.notOwed.push(it);
  });
  order.sort(function(a, b){ return (a.unknown ? 1 : 0) - (b.unknown ? 1 : 0) || b.total - a.total || s(a.name).localeCompare(s(b.name)); });
  var owed = all.filter(function(x){ return x.status === 'owed'; });
  return { items: all, people: order, owed: owed, total: r2(owed.reduce(function(t, x){ return t + x.amount; }, 0)), count: owed.length };
}
/* the snapshot a paid / not-owed record keeps (so it is there forever, even if the purchase is later removed) */
function snapOf(it){ it = obj(it); return { date: s(it.date), store: s(it.store).slice(0, 80), pid: s(it.pid), job: s(it.job).slice(0, 80), amount: r2(it.amount), why: s(it.why), label: s(it.label).slice(0, 60), last4: last4(it.last4), who: s(it.who).slice(0, 80), whoEmail: low(it.whoEmail), receipt: it.receipt || null }; }

/* ── 4. the To-Do ── */
function firstName(n){ return s(n).split(/\s+/)[0] || s(n); }
function line(it){
  var who = it.who || 'Someone', job = it.job ? ' for ' + it.job : '';
  if (it.why === 'card') return who + ' paid ' + money(it.amount) + ' at ' + it.store + job + ' with their own card …' + it.last4 + ' — pay them back?';
  if (it.why === 'cash') return who + ' paid cash ' + money(it.amount) + ' at ' + it.store + job + ' — pay back?';
  return who + ' paid ' + money(it.amount) + ' at ' + it.store + job + ' with their own money — pay them back?';
}
/* who: { company: bool (owners / admins / office), name, email } → TD2 items ({ key, title, sub, cat, prio, vis, who, pid, due }) */
function todo(model, who){
  who = who || {}; var out = []; model = model || { owed: [] };
  if (who.company) {
    model.owed.forEach(function(it){
      out.push({ key: 'payback:' + it.id, thing: 'payback|' + it.id, cat: 'money', prio: 'med', vis: 'company', who: [], pid: it.pid || '', due: it.date || '',
        title: '💳 ' + line(it), sub: (it.why === 'card' ? '💳 Personal card — pay back' : it.why === 'cash' ? '💵 Cash — pay back' : '🙋 Own money — pay back') + (it.who ? '' : ' · who paid? pick the person in 💵 Pay back'), sig: hash(it.id + '|' + it.amount + '|' + it.who) });
    });
  }
  var me = keyOf(who.name, low(who.email)), mineN = low(who.name), mineE = low(who.email);
  var mine = model.owed.filter(function(it){ return (mineE && low(it.whoEmail) === mineE) || (!it.whoEmail && mineN && low(it.who) === mineN); });
  if (mine.length && (mineE || mineN)) {
    var tot = r2(mine.reduce(function(t, x){ return t + x.amount; }, 0));
    out.push({ key: 'payback-mine:' + me, thing: 'payback-mine|' + me, cat: 'money', prio: 'low', vis: 'who', who: [s(who.name) || mineE], title: '💵 The office owes you ' + money(tot) + ' — ' + mine.length + ' purchase' + (mine.length === 1 ? '' : 's') + ' to pay back',
      sub: mine.slice(0, 3).map(function(x){ return money(x.amount) + ' ' + x.store; }).join(' · '), sig: hash(me + '|' + tot + '|' + mine.length) });
  }
  return out;
}
/* owners / admins and the office (by role, never a name) */
function canEdit(u){ u = u || {}; var r = low(u.role) + ' ' + low(u.profile) + ' ' + low(u.payType); return /\b(admin|owner|office|bookkeep|accounting|accountant)/.test(r) && !/\b(field|crew|laborer)\b/.test(low(u.role)); }

var API = { START: START, TYPES: TYPES, COMPANIES: COMPANIES, METHODS: METHODS, methodLabel: methodLabel, companyLabel: companyLabel, cardType: cardType, cleanCard: cleanCard, cards: cards, companyCard: companyCard,
  poster: poster, owedOf: owedOf, cleanRec: cleanRec, build: build, snapOf: snapOf, line: line, todo: todo, canEdit: canEdit, last4: last4, money: money, firstName: firstName, keyOf: keyOf };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcPaybackLib = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
