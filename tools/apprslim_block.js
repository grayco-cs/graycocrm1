/* __GC_PATCH_APPRSLIM__ — the owner's Approvals hold only what truly needs an owner (owner 12/21: "I have 162 approvals myself … some things
   can be auto approved or they are someone else's responsibility"; "show admin their approvals that they have to do strictly them as the
   first section and the second section is when approvals are shared, and I want sections for each type of approval").
   The rules are apprslim-core.js (window._gcApprSlimCore, word for word netlify/functions/_lib/apprslim.js). By ROLE, never by name.
   · THE SET (badge = To-Do chip = tab): for every viewer, two cards for the same thing count once and a card whose job is closed /
     archived / deleted (or whose invoice is paid, whose lead is assigned) leaves (kept in _gcApprSlim.archived(), never deleted).
     For an ADMIN (not "View as"): a card that is someone else's job by role — the job's PM (sub bills, expenses, invoice sign-off,
     customer e-mails of his job), the office (records, papers, photo links, assigning leads) — leaves his list; it stays in the PM's /
     the office's list and under "All". Past 3 business days without an answer it comes back as ONE line: "⏰ N approvals overdue with
     others". A card on the server's own chain (✅ queue) is moved only when it is basic
     office work (apprslim-core officeBasic, owner 12/21: possible duplicates, clock-out checks, W-9 / COI requests …); else its step decides.
   · THE TAB (default view, every role): Section 1 "Only you" — what only you / only your role decides; Section 2 "Shared" — what
     others may decide too (the overdue line and its cards are here). Inside each, one collapsible group per type (Payments & money,
     Bills & receipts, Customer messages, Leads, Subs & papers, Bids & awards, Schedule & field, Store prices, Marketing, Setup & records,
     Notices, Other) with its count, newest first; empty groups hidden. The chips (Waiting on a PM, All …) are unchanged.
   No new timer that calls the cloud (a local 1.5-s check keeps this wrapper outermost). Console: _gcApprSlim.state() */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_APPRSLIM__) return; W.__GC_PATCH_APPRSLIM__ = true;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC APPRSLIM]', e && e.message || e); } catch (x) {} }
function K(){ return W._gcApprSlimCore || null; }
function crm(){ return W._crm || {}; }
var LS = {};
function lsList(k){ var r = null; try { r = localStorage.getItem(k); } catch (e) {} if (LS[k] && LS[k].r === r) return LS[k].v; var v = []; try { v = JSON.parse(r || '[]'); } catch (e) { v = []; } v = Array.isArray(v) ? v : []; LS[k] = { r: r, v: v }; return v; }
function ms(v){ if (typeof v === 'number') return v > 1e11 ? v : 0; var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meUser(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function who(){
  var u = meUser(), r = low(u && u.role);
  var role = vas() ? low(W._gcVAS.role()) : ((realAdmin() || r === 'admin' || low(u && u.payType) === 'owner') ? 'admin' : /office/.test(r) ? 'office' : /project manager|assistant pm|apm/.test(r) ? 'pm' : r);
  if (/office/.test(role)) role = 'office'; else if (/project manager/.test(role)) role = 'pm';
  return { name: s(u && u.name), email: myEmail(), role: role, preview: vas() };
}
function ctx(){ var c = crm(); return { users: arr(c.users), projects: arr(c.projects), leads: arr(c.leads) }; }
function queue(){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all); } catch (e) { return []; } }
function td2(){ try { return arr(W._gcTD2 && W._gcTD2.__lastItems); } catch (e) { return []; } }
function officeKind(x){ try { return !!(W._gcApOfficeKind && W._gcApOfficeKind(x)); } catch (e) { return false; } }
/* a set entry → the card the rules read */
function descOf(e, M){
  var id = s(e && e.id), m, c = { key: id, id: id, title: s(e && e.title), since: 0 };
  if ((m = /^ap2:(.+)$/.exec(id))) { var x = M.q[m[1]]; if (x) { c.kind = s(x.kind); c.pid = s(x.jobId || x.pid); c.pm = s(x.pm); c.since = ms(x.createdAt); c.to = s(x.to); c.meta = x.meta; } c.noRoute = true; c.shared = !!(x && officeKind(x)); return c; }
  if ((m = /^sub:(.+)$/.exec(id))) { var a = M.sub[m[1]]; c.kind = 'sub_invoice'; c.to = m[1]; if (a) { c.pid = s(a.pid); c.pm = s(a.pmName); c.since = ms(a.createdAt || a.enteredAt || a.at || a.updatedAt); c.sub = s(a.sub || a.subName); c.title = c.title || s(a.desc); } return c; }
  if ((m = /^exp:(.+)$/.exec(id))) { var b = M.exp[m[1]]; c.kind = 'expense'; c.to = m[1]; if (b) { c.pid = s(b.jobId || b.pid); c.pm = s(b.pm); c.since = ms(b.enteredAt || b.createdAt || b.updatedAt); } return c; }
  if ((m = /^inv:(.+)$/.exec(id))) { var iv = M.inv[m[1]]; c.kind = 'invoice_signoff'; c.to = m[1]; if (iv) { c.pid = s(iv.pid); c.since = ms(iv.createdAt || iv.created || iv.date || iv.updatedAt); } return c; }
  if ((m = /^eq:(.+)$/.exec(id))) { var q = M.eq[m[1]]; c.kind = 'customer_email'; if (q) { c.pid = s(q.pid); c.since = ms(q.createdAt || q.created || q.at); c.to = s(q.to); } return c; }
  if ((m = /^td:(.+)$/.exec(id))) { var it = M.td[m[1]]; if (it) { c.pid = s(it.pid); c.since = ms(it.created || it.at || it.since); c.kind = s(it.kind || it.cat2 || ''); }
    var lm = /^hot1:asg:(.+)$/.exec(m[1]); if (lm) { c.lead = M.lead[lm[1]] || null; c.kind = 'lead_assign'; if (c.lead && !c.since) c.since = ms(c.lead.receivedAt || c.lead.createdAt || c.lead.created || c.lead.savedAt); } return c; }
  c.kind = s(e && e.kind) || id.split(':')[0]; c.since = ms(e && (e.since || e.createdAt)); return c;
}
function maps(){
  var M = { q: {}, inv: {}, td: {}, lead: {}, sub: {}, exp: {}, eq: {} };
  function ix(o, l, ks){ l.forEach(function(x){ if (x) ks.forEach(function(k){ var i = s(x[k]); if (i && !o[i]) o[i] = x; }); }); }   /* patch APPRPHONESEC: one pass, not one scan per card */
  ix(M.sub, lsList('gc_sub_approvals'), ['id', 'invId']); ix(M.exp, lsList('gc_expense_approvals'), ['expId', 'id']); ix(M.eq, lsList('gc_email_queue'), ['id']);
  queue().forEach(function(x){ if (x && x.id) M.q[s(x.id)] = x; });
  arr(crm().invoices).forEach(function(x){ if (x && x.id) M.inv[s(x.id)] = x; });
  td2().forEach(function(x){ if (x && x.key) M.td[s(x.key)] = x; });
  arr(crm().leads).forEach(function(x){ if (x && x.id) M.lead[s(x.id)] = x; });
  return M;
}
/* what already waits on someone else (the job's PM, the office) and has sat OVERDUE business days — the owner's one line */
function others(M, cx, now, inSet){
  var C = K(), bd = C.OVERDUE_BD, out = [];
  function add(d, role, name){ if (W._gcApprClear && W._gcApprClear.hidden(d.key)) return;   /* BIDASK: cleared / deleted */ if (inSet[d.key] || d.kind === 'dup_review' || !C.important(d, now) || C.doneWhy(d, cx)) return; var age = C.businessDays(d.since, now); if (age >= bd) out.push(Object.assign(d, { routedTo: { role: role, name: s(name) }, ageBd: age })); }
  Object.keys(M.q).forEach(function(id){ var x = M.q[id]; if (!x || x.status !== 'waiting' || (x.step !== 'pm' && x.step !== 'office')) return; add({ key: 'ap2:' + id, kind: s(x.kind), title: s(x.title || x.subject), pid: s(x.jobId || x.pid), since: ms(x.createdAt) }, x.step, x.pm && x.pm.name || x.pm); });
  lsList('gc_sub_approvals').forEach(function(a){ if (!a || (a.status !== 'pending_pm' && a.status !== 'escalated')) return; add({ key: 'sub:' + s(a.id || a.invId), kind: 'sub_invoice', title: s(a.sub || a.desc), pid: s(a.pid), since: ms(a.createdAt || a.enteredAt || a.updatedAt), to: s(a.id) }, a.status === 'escalated' ? 'office' : 'pm', a.pmName); });
  lsList('gc_expense_approvals').forEach(function(a){ if (!a || (a.status !== 'pending_pm' && a.status !== 'escalated')) return; add({ key: 'exp:' + s(a.expId || a.id), kind: 'expense', title: s(a.payee || a.desc), pid: s(a.jobId || a.pid), since: ms(a.enteredAt || a.createdAt || a.updatedAt), to: s(a.expId || a.id) }, a.status === 'escalated' ? 'office' : 'pm', a.pm); });
  return out;
}
var S = { overdue: [], away: [], archived: [], wraps: 0, open: {}, at: 0, who: null };
var OVK = 'slim:overdue';
function trim(r){
  var C = K(); if (!C || !r || !r.groups) return r;
  var w = who(); S.who = w;
  if (w.preview) return r;
  var sig = memoSig(r, w); if (MEMO && MEMO.sig === sig && Date.now() - MEMO.at < 4000) return copy(MEMO.out);   /* the tab's 1-s tick reads the set: the same input → the same answer */
  var M = maps(), cx = ctx(), now = Date.now(), all = [];
  Object.keys(r.groups).forEach(function(g){ arr(r.groups[g]).forEach(function(e){ if (s(e && e.id) === OVK) return; var d = descOf(e, M); d.__g = g; d.__e = e; all.push(d); }); });
  var out = C.slim(all, { name: w.name, email: w.email, role: w.role }, cx, now);
  var drop = {}; out.archived.concat(out.overdue, out.routedAway).forEach(function(d){ drop[d.key + '|' + d.__g] = (drop[d.key + '|' + d.__g] || 0) + 1; });
  if (w.role === 'admin') { var inSet = {}; all.forEach(function(d){ inSet[d.key] = 1; }); others(M, cx, now, inSet).forEach(function(d){ out.overdue.push(d); }); }   /* already with the PM / the office: overdue → the one line */
  S.overdue = out.overdue; S.away = out.routedAway; S.archived = out.archived; S.at = now;
  var g2 = {}, total = 0;
  Object.keys(r.groups).forEach(function(g){ g2[g] = arr(r.groups[g]).filter(function(e){ var k = s(e && e.id) + '|' + g; if (s(e && e.id) === OVK) return false; if (drop[k]) { drop[k]--; return false; } return true; }); });
  if (out.overdue.length) { g2.other = arr(g2.other).concat([{ id: OVK, title: '⏰ ' + C.overdueLine(out.overdue), sub: 'Tap to see them — they wait on the people listed', act: { l: 'See them', f: function(){ S.open['sh:over'] = true; try { W._gcAPX.open(''); } catch (e) {} } } }]); }
  Object.keys(g2).forEach(function(g){ total += g2[g].length; });
  var res = Object.assign({}, r, { groups: g2, total: total, slim: { overdue: out.overdue.length, away: out.routedAway.length, archived: out.archived.length } });
  MEMO = { sig: sig, at: Date.now(), out: copy(res) };
  return res;
}
var MEMO = null;
function copy(o){ var g = {}; Object.keys(o.groups).forEach(function(k){ g[k] = o.groups[k].slice(); }); return Object.assign({}, o, { groups: g }); }   /* callers may trim the lists in place */
function lsLen(k){ try { var v = localStorage.getItem(k) || ''; return v.length + ':' + v.slice(-48); } catch (e) { return ''; } }
function memoSig(r, w){
  var p = [w.role, w.email], c = crm(), q = null; try { q = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {}
  Object.keys(r.groups).forEach(function(g){ p.push(g); arr(r.groups[g]).forEach(function(e){ p.push(s(e && e.id)); }); });
  p.push(q && q.loadedAt, arr(q && q.all).length, arr(c.projects).length, arr(c.users).length, arr(c.invoices).length, arr(c.leads).length, td2().length, lsLen('gc_sub_approvals'), lsLen('gc_expense_approvals'), lsLen('gc_email_queue'), W._gcApprClear ? W._gcApprClear.ver() : '');   /* BIDASK */
  return p.join('|');
}
function wrap(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcSlim || S.wraps > 30) return;
  var w = function(){ var r = f.apply(this, arguments); try { return trim(r); } catch (e) { warn(e); return r; } };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcSlim = true; W._gcApprovalSet = w; S.wraps++;
  try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
}
/* ── APPRIMP (owner 12/29): Important = what the badge, the menus and the page count; Routine = one closed section below ──
   The rule is C.important (by kind). One answer per card, kept a few minutes, so the count and the page can never differ. */
var IMPK = {}, IMPB = 0, SPLIT = new WeakMap();
function bucket(){ var b = Math.floor(Date.now() / 3e5); if (b !== IMPB) { IMPB = b; IMPK = {}; } }
function nkey(k){ return s(k).replace(/#\d+$/, ''); }
function impOf(c, x){ return K().important(Object.assign({}, x && typeof x === 'object' ? { due: x.due, dueAt: x.dueAt, dueDate: x.dueDate, bidDue: x.bidDue, slaAt: x.slaAt, urgent: x.urgent } : {}, { key: c.key, kind: c.kind, title: c.title, meta: (x && x.meta) || c.meta }), Date.now()); }
function impSet(es){   /* the entries of the one set → { id: true | false } */
  bucket(); var M = null, X = null, now = Date.now();
  es.forEach(function(e){
    var id = nkey(e && e.id), h = IMPK[id], t = s(e && e.title); if (id === OVK || (h && h.t === t)) return;
    if (!M) { M = maps(); X = extras(who(), now); }
    var c = secCard(e, M, X, now), v = impOf(c, /^ap2:/.test(id) ? M.q[id.slice(4)] : null); IMPK[id] = { t: t, v: v, y: K().typeOf(c) };
    var x = X[c.key]; if (x && x.key) IMPK[nkey(x.key)] = IMPK[id];
  });
}
function impId(id){ id = nkey(id); return id === OVK || !IMPK[id] ? true : IMPK[id].v; }
var KP = { queue: 'ap2:', sub: 'sub:', inv: 'inv:', exp: 'exp:', eq: 'eq:' };
function imp(r, raw){   /* a row of the page, or a card's own record */
  if (!r || !K()) return true; bucket();
  var k = nkey(r.key || (KP[r.src] || '') + s(r.id)), h = IMPK[k] || IMPK[k.replace(/^td:/, '')]; if (h) return h.v;
  return impOf({ key: k, kind: s(r.kind) === 'todo' ? '' : s(r.kind), title: s(r.title) + ' ' + s(r.kindL), meta: r.meta }, raw || r.__raw);
}
/* the one set as everybody counts it: total = Important only; all / routineN = the rest; the groups stay whole */
function split(set){
  if (!set || !set.groups || set.split || !K()) return set;
  var es = []; Object.keys(set.groups).forEach(function(g){ arr(set.groups[g]).forEach(function(e){ es.push(e); }); });
  var h = SPLIT.get(set); if (h && h.all === es.length && h.b === IMPB && Math.floor(Date.now() / 3e5) === IMPB) return h.v;
  impSet(es);
  var C = K(), n = 0, by = {}; es.forEach(function(e){ if (!impId(e.id)) return; n++; var h1 = IMPK[nkey(e.id)], t = C.TYPE_L[h1 && h1.y || 'other']; by[t] = (by[t] || 0) + 1; });
  var v = Object.assign({}, set, { split: true, total: n, all: es.length, routineN: es.length - n, tip: Object.keys(by).map(function(t){ return t + ' ' + by[t]; }).join(' · ') });
  SPLIT.set(set, { all: es.length, b: IMPB, v: v }); return v;
}
/* ── the tab: Only you / Shared, a group per type ── */
function rowCard(r){ return { key: s(r.key).replace(/#\d+$/, ''), kind: s(r.kind) === 'todo' ? '' : s(r.kind), title: s(r.title) + ' ' + s(r.kindL), pid: s(r.pid), pm: s(r.pm), since: +r.since || 0, shared: !!(r.escalated || r.pmOpt || (r.chain && /→/.test(r.chain))), noRoute: true, row: r }; }
/* patch APPRPHONESEC: the same sections for the phone's My Approvals page — an entry of the ONE set → the card the tab's rows become (rowCard) */
function extras(w, now){ var m = {}, sc = { kind: w.role === 'admin' || w.role === 'office' ? w.role : 'pm', pm: w.name }; arr(W._gcApxExtra).forEach(function(f){ try { arr(f(sc, now)).forEach(function(r){ if (r && r.drop) m[s(r.drop)] = r; if (r && r.key) m[s(r.key)] = r; }); } catch (e) {} }); return m; }
var OWN = { sub: ['sub_invoice', 'Sub invoice'], inv: ['invoice_signoff', 'Invoice to sign off'], eq: ['email', 'E-mail'], exp: ['expense', 'Expense'] };
function secCard(e, M, X, now){
  var id = s(e.id), m = /^(ap2|sub|inv|eq|exp|nt):(.*)$/.exec(id), key = m ? id : 'td:' + id.replace(/^td:/, ''), x = X[key];
  if (x) return Object.assign(rowCard(x), { id: id, e: e });
  var d = descOf(e, M), k = m && m[1], o = OWN[k], c = { key: key, id: id, e: e, kind: o ? o[0] : '', title: s(e.title) + ' ' + (o ? o[1] : 'To-Do approval'), pid: d.pid, pm: d.pm, since: d.since, shared: false, noRoute: true };
  if (k === 'exp') { var b = M.exp[m[2]]; c.shared = !!(b && b.status === 'escalated'); }
  if (k === 'ap2') { var q = M.q[m[2]]; if (q) { var l = W._gcAPX && W._gcAPX.lite ? W._gcAPX.lite(q, now) : {}; c.kind = s(q.kind); c.title = (s(l.title) || c.title) + ' ' + s(l.kindL); c.shared = !!(l.escalated || l.chain); c.since = +l.since || c.since; } }
  return c;
}
function sections(list){
  var C = K(), w = who(), now = Date.now(), M = maps(), X = extras(w, now), ov = false, cards = [];
  arr(list).forEach(function(e){ if (s(e.id) === OVK) { ov = true; return; } cards.push(secCard(e, M, X, now)); });
  var o = C.slim(cards, { name: w.name, email: w.email, role: w.role }, { users: [], projects: [] }, now, { noTidy: true });
  function mark(d){ return Object.assign({}, d, { e: d.__e || null }); }
  impSet(arr(list)); var I = function(c){ return impId(c.id); }, N = function(c){ return !impId(c.id); };   /* APPRIMP */
  return { only: C.groupByType(o.only.filter(I)), shared: C.groupByType(o.shared.filter(I)), routine: C.groupByType(o.only.concat(o.shared).filter(N)), over: ov ? S.overdue.map(mark) : [], overLine: ov ? C.overdueLine(S.overdue) : '', away: w.role === 'admin' && !w.preview ? S.away.map(mark) : [] };
}
/* … and for the tab's other lists (All, Waiting on a PM, a job, a kind …): one group per type, closed to start when there are many */
function listHtml(id, list, rowFn, lim){
  LEFT = lim || 25; CARDS = {};
  var h = '<div class="apx-slim apx-slim-f"><div class="slim-sec">' + groupsH('f-' + (id || 'x'), arr(list).map(rowCard), rowFn, list.length <= 25) + '</div></div>';
  NEXT = { skel: h, cards: CARDS }; return fill(h, CARDS);
}
/* each card in its own wrapper: the skeleton (sections, groups, counts) and the cards are kept apart so a redraw replaces only the
   cards that changed (a Note being typed keeps its box) — the tab's own card-by-card patching, for the sections */
var CARDS = {}, NEXT = null;
function ri(r, rowFn){ var k = s(r.key), n = 0; while (CARDS[k + (n ? '~' + n : '')] != null) n++; k += n ? '~' + n : ''; CARDS[k] = rowFn(r); return '<div class="apx-ri" data-slim-ri="' + esc(k) + '" style="display:contents">\u0000' + esc(k) + '\u0000</div>'; }
function fill(skel, cards){ return skel.replace(/\u0000([^\u0000]*)\u0000/g, function(m, k){ var x = k.replace(/&(amp|lt|gt|quot|#39);/g, function(q, e){ return { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]; }); return cards[x] != null ? cards[x] : ''; }); }
function patch(a, b){
  var nx = NEXT; if (!nx || !a || !b) return false;
  var old = a.__slim; b.__slim = nx;
  if (!old || old.skel !== nx.skel) return false;   /* the sections / groups / counts changed: the caller swaps the block */
  var els = {}; Array.prototype.forEach.call(a.querySelectorAll('[data-slim-ri]'), function(e){ els[e.getAttribute('data-slim-ri')] = e; });
  for (var k in nx.cards) { if (!els[k]) return false; if (old.cards[k] !== nx.cards[k]) els[k].innerHTML = nx.cards[k]; }
  a.__slim = nx; return true;
}
/* at most `lim` cards drawn in all (the tab's own 25, then "Show more"); a group past that shows its header and count only */
var LEFT = 0, FEW = 8;
function groupsH(sec, list, rowFn, def){
  var C = K();
  return C.groupByType(list).map(function(g){
    var id = sec + ':' + g.type, op = S.open[id] !== undefined ? !!S.open[id] : def !== false, n = op ? Math.min(g.rows.length, Math.max(0, LEFT)) : 0;
    LEFT -= n;
    return '<details class="slim-g" data-slim-g="' + esc(id) + '"' + (def === false ? ' data-slim-d="0"' : '') + (op ? ' open' : '') + '><summary>' + esc(g.label) + ' <b>' + g.rows.length + '</b>' + (W._gcApprMass && W._gcApprMass.on() ? W._gcApprMass.secHtml(id, g.rows.map(function(c){ return c.row; }), 'apx-b') : W._gcApprClear ? W._gcApprClear.groupHtml(id, g.rows.map(function(c){ return c.row; }), 'apx-b') : '') /* BIDASK: Clear all · Delete all · APPRIMP: Select all */ + '</summary>'
      + (n ? '<div class="apx-list">' + g.rows.slice(0, n).map(function(c){ return ri(c.row, rowFn); }).join('') + '</div>' : '') + (op && g.rows.length > n ? '<button type="button" class="apx-more" data-apx-more="1">Show more (' + (g.rows.length - n) + ')</button>' : '') + '</details>';
  }).join('');
}
function tabHtml(sc, rows, list, now, rowFn, lim){
  var C = K(); if (!C || !sc || sc.preview) return '';
  var w = who(); lim = lim || 25; LEFT = lim; CARDS = {};
  var cards = arr(list).filter(function(r){ return r && !/slim:overdue/.test(s(r.key)); }).map(rowCard);
  var out = C.slim(cards, { name: w.name, email: w.email, role: w.role }, { users: [], projects: [] }, now, { noTidy: true });
  var isI = function(c){ return imp(c.row); }, rout = out.only.concat(out.shared).filter(function(c){ return !isI(c); }), only = out.only.filter(isI), shared = out.shared.filter(isI);   /* APPRIMP */
  var few = only.length + shared.length <= FEW;   /* a few: their cards are open; many: every type closed with its count */
  var ovKeys = {}; S.overdue.forEach(function(d){ ovKeys[s(d.key)] = 1; });
  var ov = arr(rows).filter(function(r){ return r && !r.mine && ovKeys[s(r.key).replace(/#\d+$/, '')]; }).map(rowCard);
  var h = '<div class="apx-slim"><div class="slim-top" data-slim-imp="' + (only.length + shared.length) + '">Important <b>' + (only.length + shared.length + (ov.length ? 1 : 0)) + '</b></div>';
  h += '<div class="slim-sec" data-slim-sec="only"><div class="slim-h">Only you <b>' + only.length + '</b><span> — only you' + (w.role === 'admin' ? ' (an owner / admin)' : '') + ' can decide these</span></div>'
    + (only.length ? groupsH('only', only, rowFn, few) : '<div class="apx-empty sm">✓ Nothing waits only on you.</div>') + '</div>';
  h += '<div class="slim-sec" data-slim-sec="shared"><div class="slim-h">Shared <b>' + (shared.length + (ov.length ? 1 : 0)) + '</b><span> — others may decide these too; whoever acts first wins</span></div>';
  if (ov.length) { var op = !!S.open['sh:over']; h += '<details class="slim-g slim-over" data-slim-g="sh:over"' + (op ? ' open' : '') + '><summary>⏰ ' + esc(C.overdueLine(S.overdue)) + '</summary>' + (op ? groupsH('over', ov, rowFn) : '') + '</details>'; }   /* closed: no hidden cards */
  h += shared.length ? groupsH('shared', shared, rowFn, few) : (ov.length ? '' : '<div class="apx-empty sm">Nothing shared is waiting.</div>');
  h += '</div>';
  if (rout.length) { var ro = !!S.open.routine; h += '<details class="slim-rt" data-slim-g="routine" data-slim-d="0"' + (ro ? ' open' : '') + '><summary>Routine (' + rout.length + ')<span>Records, photo links, documents, posts. Not in the count.</span></summary>' + (ro ? '<div class="slim-sec" data-slim-sec="routine">' + groupsH('routine', rout, rowFn, false) + '</div>' : '') + '</details>'; }   /* APPRIMP: closed: nothing of it is drawn */
  if (w.role === 'admin' && S.away.length) h += '<div class="slim-away">' + S.away.length + ' more ' + (S.away.length === 1 ? 'is' : 'are') + ' with the job’s PM or the office (not overdue) — under <button type="button" class="apx-lnk" data-apx-f="all">All</button>.</div>';
  h += '</div>';
  NEXT = { skel: h, cards: CARDS };
  return fill(h, CARDS);
}
function css(){
  if (D.getElementById('gc-slim-css')) return;
  var st = D.createElement('style'); st.id = 'gc-slim-css';
  st.textContent = '.apx-slim{display:flex;flex-direction:column;gap:14px;margin-top:6px}'
    + '.slim-sec{border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:10px 10px 4px}'
    + '.slim-h{font:700 16px Inter,sans-serif;color:#0f172a;margin:0 2px 8px}.slim-h b{display:inline-block;min-width:22px;padding:1px 7px;margin-left:4px;border-radius:999px;background:#f1f5f9;color:#334155;font-size:13px;text-align:center}'
    + '.slim-h span{font-weight:400;font-size:12.5px;color:#64748b}'
    + '.slim-g{border-top:1px solid #f1f5f9;padding:4px 0}.slim-g>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:6px;padding:8px 4px;font:600 14px Inter,sans-serif;color:#1e293b}'
    + '.slim-g>summary::-webkit-details-marker{display:none}.slim-g>summary:before{content:"▸";color:#94a3b8;font-size:12px}.slim-g[open]>summary:before{content:"▾"}'
    + '.slim-g>summary b{padding:0 7px;border-radius:999px;background:#ecfdf5;color:#047857;font-size:12px}'
    + '.slim-over{border:1px solid #fde68a;background:#fffbeb;border-radius:10px;padding:2px 6px;margin-bottom:6px}.slim-over>summary{color:#92400e;font-size:13.5px}'
    + '.slim-top{font:800 19px Inter,sans-serif;color:#0f172a;margin:2px 2px -4px}.slim-top b{display:inline-block;min-width:26px;padding:1px 8px;margin-left:4px;border-radius:999px;background:#16a34a;color:#fff;font-size:15px;text-align:center}'
    + '.slim-rt{border:1px solid #cbd5e1;border-radius:12px;background:#fff}.slim-rt>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:12px 14px;font:700 15px Inter,sans-serif;color:#1f2937}.slim-rt>summary::-webkit-details-marker{display:none}.slim-rt>summary:before{content:"▸";color:#475569}.slim-rt[open]>summary:before{content:"▾"}.slim-rt>summary span{font-weight:400;font-size:13px;color:#475569}.slim-rt>.slim-sec{border:0;border-top:1px solid #e2e8f0;border-radius:0 0 12px 12px}'
    + '.slim-away{font:12.5px Inter,sans-serif;color:#64748b;padding:0 4px}';
  D.head.appendChild(st);
}
/* APPRIMP: a tap on a section's line opens it from here, not from the browser's own late "toggle": a redraw in between can't lose the tap */
D.addEventListener('click', function(ev){ var t = ev.target, m = t && t.closest && t.closest('.apx-slim summary'); if (!m || t.closest('button,label,input,a') || !m.parentElement.hasAttribute('data-slim-g')) return; ev.preventDefault(); S.open[m.parentElement.getAttribute('data-slim-g')] = !m.parentElement.open; try { W._gcAPX.draw(); } catch (e) { warn(e); } }, true);
D.addEventListener('toggle', function(ev){ var t = ev.target, id = t && t.getAttribute && t.getAttribute('data-slim-g'); if (!id) return; var was = S.open[id] !== undefined ? !!S.open[id] : id !== 'sh:over' && t.getAttribute('data-slim-d') !== '0'; S.open[id] = t.open;
  if (t.open && !was) { try { setTimeout(function(){ try { W._gcAPX.draw(); } catch (e) {} }, 0); } catch (e) {} } }, true);   /* opened: draw its cards */
W._gcApprSlim = {
  on: function(){ return !!K(); },
  tabHtml: function(sc, rows, list, now, rowFn, lim){ try { css(); return tabHtml(sc, rows, list, now, rowFn, lim); } catch (e) { warn(e); return ''; } },
  sections: sections, listHtml: function(id, list, rowFn, lim){ try { css(); return listHtml(id, list, rowFn, lim); } catch (e) { warn(e); return ''; } },   /* patch APPRPHONESEC */
  patch: function(a, b){ try { return patch(a, b); } catch (e) { warn(e); return false; } },
  openGroup: function(id, on){ S.open[s(id)] = on !== false; },
  imp: function(r, raw){ try { return imp(r, raw); } catch (e) { warn(e); return true; } }, split: function(x){ try { return split(x); } catch (e) { warn(e); return x; } }, impId: impId,   /* APPRIMP */
  trim: trim, archived: function(){ return S.archived.slice(); }, overdue: function(){ return S.overdue.slice(); }, away: function(){ return S.away.slice(); },
  state: function(){ return { who: S.who, overdue: S.overdue.length, away: S.away.length, archived: S.archived.length, wraps: S.wraps, at: S.at }; }
};
wrap(); RI.call(W, wrap, 1500);
try { console.log('[GC] ✅ Approvals: only-you / shared sections by type; routed cards leave the owner’s list until overdue (patch APPRSLIM)'); } catch (e) {}
})();
