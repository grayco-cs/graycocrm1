/* __GC_PATCH_APPRPHONESEC__ — the phone's ✅ Approvals page in the same sections as the computer (tools/patch_APPRPHONESEC.py; owner 12/23: "approvals
   needs to be grouped together in sections right so I can find what I need to approve easier, same as notifications was made to do, we can't
   be overloading this CRM and making it freeze"). Only GrayCo Field on a phone (html.gc-pu-app); the computer's pop-up is as it was.
   · "Only you" first, then "Shared"; inside each one fold-out group per type with its count. The types, the order and who decides are
     apprslim-core.js (through window._gcApprSlim.sections) — no second set of rules here.
   · On top: a search box (name, address, PO) and a row of type buttons (tap one: its group opens and comes up).
   · More than 8 waiting: the groups start closed; else open. What the person opened stays open. The cards of a closed group are not
     made; an open one shows 20, then "Show more". Only what changed is drawn again.
   · Every card is the one from before (the same code draws and wires it): the ✅ queue cards (patch AP2), sub invoices, invoices to sign
     off, old e-mails, expenses, and "Other approvals". What is counted in the badge is exactly what is listed.
   · "N approvals overdue with others" folds out into its cards; what waits on the job's PM / the office is a closed line under Shared (not
     in the badge); "Jobs still need a source" is a closed group at the bottom ("Setup & records").
   No timer and no cloud call of its own: drawn by the page's own refresh and the gc-approvals-changed event.
   Console: _gcApprPhoneSec.state()   Off: localStorage gc_apprphonesec_off = '1' */
(function(W, D){
'use strict';
if (W._gcApprPhoneSec) return;
var OFF = false; try { OFF = W.localStorage.getItem('gc_apprphonesec_off') === '1'; } catch (e) {}
var H = D.documentElement, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, CT = W.__GC_NATIVE_CLEARTIMEOUT__ || W.clearTimeout;
var PAGE = 20, FEW = 8;   /* cards drawn per group at a time; up to FEW waiting: every group starts open */
var S = { open: {}, lim: {}, q: '', shut: {}, touched: false, def: true, draws: 0, looks: 0, cards: 0, ms: 0, max: 0 };
var P = null;   /* the page now on screen: { ov, card, F, el … } */
var MOD = null, IX = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC APPRPHONESEC]', e && e.message || e); } catch (x) {} }
function el(tag, cls, t){ var e = D.createElement(tag); if (cls) e.className = cls; if (t != null) e.textContent = t; return e; }
function on(){ return !OFF && H.classList.contains('gc-pu-app') && !!(W._gcApprSlim && W._gcApprSlim.sections && W._gcApprSlim.on()) && !!W._gcAp2Cards && !!W._gcApprOther && typeof W._gcApprovalCurrent === 'function'; }
function live(){ return P && P.ov.isConnected ? P : null; }
function own(ov){ return !!(ov && ov.__aps); }
function txtLen(k){ var v = ''; try { v = W.localStorage.getItem(k) || ''; } catch (e) {} return v.length + ':' + v.slice(-40); }
var LS = {};
function list(k){ var r = null; try { r = W.localStorage.getItem(k); } catch (e) {} if (LS[k] && LS[k].r === r) return LS[k].v; var v = []; try { v = arr(JSON.parse(r || '[]')); } catch (e) {} LS[k] = { r: r, v: v }; return v; }   /* read again only when it changed */
var OID = new WeakMap(), ON = 0; function oid(o){ if (!o || typeof o !== 'object') return 0; if (!OID.has(o)) OID.set(o, ++ON); return OID.get(o) + '.' + (o.length || 0); }

/* ── what is waiting ── */
function sig(set){
  var p = [set.total, set.tip, W._gcAp2Cards.sig(), txtLen('gc_sub_approvals'), txtLen('gc_expense_approvals'), txtLen('gc_email_queue'), oid(crm().projects), oid(crm().invoices), W._gcApprClear ? W._gcApprClear.ver() : '', W._gcApprMass ? W._gcApprMass.ver() : '', set.routineN];   /* BIDASK · APPRIMP */
  Object.keys(set.groups || {}).forEach(function(g){ arr(set.groups[g]).forEach(function(e){ p.push(e && e.id, e && e.title, e && e.sub); }); });
  return p.join('|');
}
function build(set, sg){
  var es = [], seen = {}, by = {};
  Object.keys(set.groups || {}).forEach(function(g){ arr(set.groups[g]).forEach(function(e){ if (e) es.push(e); }); });
  var X = W._gcApprSlim.sections(es);   /* { only: [{ type, label, rows }], shared, over, overLine, away } — apprslim-core's */
  function row(c){ var k = s(c.key), n = 2, b = k; while (seen[k]) k = b + '~' + n++; seen[k] = 1; return by[k] = { k: k, id: s(c.id), e: c.e || null, c: c }; }   /* the same id twice is counted twice, so it is listed twice */
  function secOf(name, gs){ return arr(gs).map(function(g){ return { id: name + ':' + g.type, type: g.type, label: g.label, rows: g.rows.map(row) }; }); }
  var m = { sig: sg, by: by, set: set, only: secOf('only', X.only), shared: secOf('shared', X.shared), routine: secOf('routine', X.routine), over: null, away: null };   /* APPRIMP */
  if (X.overLine) m.over = { id: 'over', label: X.overLine, one: true, rows: X.over.map(function(c){ return row(Object.assign({}, c, { key: 'o~' + c.key, id: c.key })); }) };
  /* still waiting but not in this person's count (with the job's PM or the office, on a finished job …): never dropped, in one closed group at the end */
  var have = {}; [m.only, m.shared, m.routine, m.over ? [m.over] : []].forEach(function(l){ l.forEach(function(g){ g.rows.forEach(function(r){ have[nid(r.id)] = 1; }); }); });
  var aw = arr(X.away).filter(function(c){ return !have[nid(c.key)]; }); aw.forEach(function(c){ have[nid(c.key)] = 1; });
  try { arr(P && P.F.rest && P.F.rest()).forEach(function(x){ var ids = x.ids.map(s).filter(Boolean); if (!ids.length || ids.some(function(i){ return have[nid(x.k + ':' + i)]; })) return; ids.forEach(function(i){ have[nid(x.k + ':' + i)] = 1; });
    aw.push({ key: x.k + ':' + ids[0], kind: '', title: s(x.t), pid: s(x.pid), pm: s(x.pm), since: +x.at || Date.parse(x.at || '') || 0 }); }); } catch (e) { warn(e); }
  if (W._gcApprClear) aw = aw.filter(function(c){ return !W._gcApprClear.hidden(c.key); });   /* BIDASK: cleared / deleted */
  if (aw.length) m.away = { id: 'away', label: 'Also waiting — with the PM or office, or a finished job', rows: aw.map(function(c){ return row(Object.assign({}, c, { key: 'w~' + c.key, id: c.key })); }) };
  return m;
}
function nid(i){ return s(i).replace(/^(sub|exp|eq|inv):(?:expId|invId):/, '$1:'); }
function count(gs){ return gs.reduce(function(n, g){ return n + g.rows.length; }, 0); }

/* ── records by id, made once per change ── */
function recs(){
  var a = list('gc_sub_approvals'), b = list('gc_expense_approvals'), c = list('gc_email_queue'), iv = crm().invoices, q = W._gcAp2Cards.all(), pj = crm().projects;
  if (IX && IX.a === a && IX.b === b && IX.c === c && IX.iv === iv && IX.q === q && IX.pj === pj && IX.n === arr(iv).length) return IX;
  var X = { a: a, b: b, c: c, iv: iv, q: q, pj: pj, n: arr(iv).length, sub: {}, exp: {}, eq: {}, inv: {}, ap2: {}, job: {} };
  a.forEach(function(x){ if (x) { [x.invId, x.id].forEach(function(i){ i = s(i); if (i && (!X.sub[i] || x.status === 'pending_pm')) X.sub[i] = x; }); } });
  b.forEach(function(x){ if (x) { [x.expId, x.id].forEach(function(i){ i = s(i); if (i) X.exp[i] = x; }); } });
  c.forEach(function(x){ if (x && x.id) X.eq[s(x.id)] = x; });
  arr(iv).forEach(function(x){ if (x && x.type === 'client') X.inv[s(x.id)] = x; });
  arr(q).forEach(function(x){ if (x) X.ap2[s(x.id)] = x; });
  arr(pj).forEach(function(x){ if (x) X.job[s(x.id)] = x; });
  return (IX = X);
}
function recOf(r, X){
  var m = /^(sub|exp|eq|inv|ap2):([\s\S]*)$/.exec(r.id); if (!m) return null;
  var k = m[1], x = X[k][m[2]] || X[k][m[2].replace(/^(expId|invId):/, '')] || null; return x ? { k: k, x: x } : null;
}
/* the card, drawn by the same code as before (F: the approval centre's own; AP2: the ✅ queue; the rest: "Other approvals") */
function cardHtml(r, X){
  var a = recOf(r, X), F = P.F;
  if (a) { if (a.k === 'ap2') return W._gcAp2Cards.html(a.x); if (a.k === 'sub') return F.sub(a.x); if (a.k === 'inv') return F.inv(a.x); if (a.k === 'eq') return F.eq(a.x); return W._gcExpCard.html(a.x); }
  return W._gcApprOther.html(r.e || { id: r.id, title: r.c.title || 'Approval' }, 0);
}
function cardWire(box, r, X){
  var a = recOf(r, X), F = P.F;
  if (a) { if (a.k === 'ap2') W._gcAp2Cards.wire(box); else if (a.k === 'exp') W._gcExpCard.wire(box, F.act, F.again); else F.wire(box); return; }
  box.__one = [r.e || {}]; W._gcApprOther.wire(box, box.__one, P.ov);
}

/* ── drawing: keyed, only what changed ── */
function sync(box, want){   /* box's children become `want`, moving as little as possible */
  var i, keep = new Set(want), kids = Array.prototype.slice.call(box.children);
  for (i = 0; i < kids.length; i++) if (!keep.has(kids[i])) kids[i].remove();
  var at = box.firstElementChild;
  for (i = 0; i < want.length; i++) { if (want[i] === at) at = at.nextElementSibling; else box.insertBefore(want[i], at); }
}
function set(e, t){ t = String(t); if (e.textContent !== t) e.textContent = t; }
function isOpen(id){ if (S.q) return !S.shut[id]; if (S.open[id] !== undefined) return S.open[id]; return /^(only|shared):/.test(id) ? S.def : false; }
function typing(box){ var a = D.activeElement; return !!(a && a !== box && box.contains(a) && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName)); }
function drawCards(g, G, X, left){
  var n = Math.min(g.rows.length, S.q ? left : (S.lim[g.id] || PAGE)), want = [], used = {}, kept = P.kept || (P.kept = W._gcAp2Cards.kept());
  if (g.rows.some(function(r){ return /^exp:/.test(r.id); }) && !g.one && g.id !== 'away' && !S.q && P.F.expAll) { if (!G.exp) { G.exp = el('div', 'aps-ex'); P.F.expAll(G.exp); } var ne = g.rows.filter(function(r){ return /^exp:/.test(r.id); }).length, eb = G.exp.firstElementChild; if (eb) set(eb, '🧾 See the ' + ne + ' expense' + (ne === 1 ? '' : 's') + ' on one page'); want.push(G.exp); }
  function put(r){
    var c = G.cards[r.k], h = ''; used[r.k] = 1;
    try { h = cardHtml(r, X); } catch (e) { warn(e); h = W._gcApprOther.html(r.e || { id: r.id, title: r.c.title || 'Approval' }, 0); }
    if (!c) { c = G.cards[r.k] = el('div', 'aps-c'); c.setAttribute('data-aps-c', r.id); S.cards++; }
    if (c.__h !== h && !typing(c)) { c.__h = h; c.innerHTML = h; try { cardWire(c, r, X); } catch (e) { warn(e); } }
    else if (c.__one) c.__one[0] = r.e || c.__one[0];
    if (W._gcApprClear) { try { W._gcApprClear.phoneBar(c, r.id, r.e, r.c); } catch (e) { warn(e); } }   /* BIDASK: Open · Clear · Delete */
    if (W._gcApprMass) { try { W._gcApprMass.phoneTick(c, W._gcApprMass.on() && g.id !== 'away' ? W._gcApprClear.row(r.id, r.e, r.c) : null); } catch (e) { warn(e); } }   /* APPRIMP */
    want.push(c);
  }
  var AM = W._gcApprMass, amOn = !!(AM && AM.on());   /* APPRIMP: Select → a box per card, Select all per type */
  if (W._gcApprClear && /^(only|shared|routine):/.test(g.id) && !S.q) {   /* BIDASK: 3 or more of a kind: Clear all · Delete all */
    var gr = g.rows.map(function(r){ return W._gcApprClear.row(r.id, r.e, r.c, !amOn); }), ga = amOn ? AM.secHtml('ph:' + g.id, gr, 'gc-aw-b') : W._gcApprClear.groupHtml('ph:' + g.id, gr, 'gc-aw-b');
    if (ga) { if (!G.all) G.all = el('div', 'gc-aw-gb'); if (G.all.__h !== ga) { G.all.__h = ga; G.all.innerHTML = ga; } want.unshift(G.all); }
  }
  for (var i = 0; i < n; i++) put(g.rows[i]);
  /* a card just answered keeps its place while it says so (✓ Approved · saved), then goes */
  Object.keys(G.cards).forEach(function(k){ if (used[k]) return; var c = G.cards[k], id = /^ap2:(.+)$/.exec(c.getAttribute('data-aps-c')), x = id && kept[id[1]];
    if (x && c.isConnected) { var h = W._gcAp2Cards.html(x); if (c.__h !== h) { c.__h = h; c.innerHTML = h; W._gcAp2Cards.wire(c); } var pv = c.previousElementSibling, j = pv ? want.indexOf(pv) : -1; want.splice(j + 1, 0, c); } else delete G.cards[k]; });
  if (g.rows.length > n) { if (!G.more) { G.more = el('button', 'aps-more'); G.more.type = 'button'; G.more.setAttribute('data-aps-more', g.id); } set(G.more, 'Show more (' + (g.rows.length - n) + ')'); want.push(G.more); }
  sync(G.box, want); return n;
}
function group(g, X, left){
  var G = P.g[g.id];
  if (!G) {
    G = P.g[g.id] = { cards: {}, node: el('div', 'aps-g' + (g.one ? ' aps-over' : '')) }; G.node.setAttribute('data-aps-g', g.id);
    G.head = el('button', 'aps-gh'); G.head.type = 'button'; G.head.appendChild(el('span', 'aps-car')); G.lab = el('span', 'aps-gl'); G.head.appendChild(G.lab); G.n = el('b', 'aps-gn'); if (!g.one) G.head.appendChild(G.n);
    G.box = el('div', 'aps-gb'); G.node.appendChild(G.head); G.node.appendChild(G.box);
  }
  var op = isOpen(g.id), a = op ? 'true' : 'false'; set(G.lab, (g.one ? '⏰ ' : '') + g.label); set(G.n, g.n != null ? g.n : g.rows.length);
  if (G.head.getAttribute('aria-expanded') !== a) G.head.setAttribute('aria-expanded', a);
  var n = 0;
  if (g.id === 'setup:src') { if (op) { if (!G.src || G.src !== g.key) { G.src = g.key; P.F.src.draw(G.box); } } else if (G.src) { G.src = null; G.box.textContent = ''; } }
  else if (op) n = drawCards(g, G, X, left == null ? PAGE : left);
  else if (G.box.firstChild) { G.cards = {}; G.box.textContent = ''; }   /* closed: no hidden cards */
  G.drawn = n; return G.node;
}
function section(id, title, sub, gs, X, left){
  var C = P.sec[id]; if (!C) { C = P.sec[id] = { node: el('div', 'aps-s') }; C.node.setAttribute('data-aps-sec', id); C.h = el('div', 'aps-sh'); C.h.appendChild(el('span', '', title + ' ')); C.b = el('b'); C.h.appendChild(C.b); C.sub = el('small'); C.h.appendChild(C.sub); C.box = el('div'); C.none = el('div', 'aps-none'); C.node.appendChild(C.h); C.node.appendChild(C.box); }
  var cnt = gs.some(function(g){ return !g.uncounted && g.id !== 'setup:src'; }); C.b.style.display = cnt ? '' : 'none'; set(C.b, gs.reduce(function(n, g){ return n + (g.one ? 1 : g.uncounted || g.id === 'setup:src' ? 0 : g.rows.length); }, 0)); set(C.sub, sub);
  var nodes = gs.map(function(g){ var nd = group(g, X, left && left.n); if (left) left.n = Math.max(0, left.n - P.g[g.id].drawn); return nd; });
  if (!gs.length) { set(C.none, id === 'only' ? '✓ Nothing waits only on you.' : 'Nothing shared is waiting.'); nodes = [C.none]; }
  sync(C.box, nodes); return C.node;
}

/* Routine (n): closed to start; its types are closed too */
function routSec(gs, X, left){
  var R = P.rout, n = count(gs), op = S.q ? true : !!S.open.routine;
  if (!R) { R = P.rout = { node: el('div', 'aps-rs') }; R.node.setAttribute('data-aps-sec', 'routine'); R.h = el('button', 'aps-rh'); R.h.type = 'button'; R.h.setAttribute('data-aps-rout', '1'); R.h.appendChild(el('span', 'aps-car')); R.t = el('span', 'aps-gl'); R.h.appendChild(R.t); R.s = el('small', '', 'Records, photo links, documents, posts. Not in the count.'); R.h.appendChild(R.s); R.box = el('div', 'aps-rb'); R.node.appendChild(R.h); R.node.appendChild(R.box); }
  set(R.t, 'Routine (' + n + ')'); R.h.setAttribute('aria-expanded', op ? 'true' : 'false');
  sync(R.box, op ? gs.map(function(g){ var nd = group(g, X, left && left.n); if (left) left.n = Math.max(0, left.n - P.g[g.id].drawn); return nd; }) : []);
  return R.node;
}
/* ── the search: name, address, PO, who, how much ── */
function hay(r, X){
  if (r.h) return r.h;
  var a = recOf(r, X), x = a && a.x || {}, c = r.c || {}, m = x.meta || {}, p = X.job[s(x.pid || x.jobId || c.pid)] || {}, po = [p.autoPO, p.po].map(s).filter(Boolean);
  return r.h = low([c.title, r.e && r.e.title, r.e && r.e.sub, W._gcApprSlimCore.TYPE_L[W._gcApprSlimCore.typeOf(c)], x.sub, x.subName, x.payee, x.vendor, x.desc, x.subject, x.to, x.jobName, x.client, x.invNum, x.amt, x.amount, m.name, m.address, x.pm, x.pmName,
    p.name, p.client, p.customer, p.address, p.jobAddress, p.city, p.zip, p.pm, po.length ? 'po ' + po.join(' ') : ''].map(s).filter(Boolean).join(' '));
}
function finder(q, X){ var w = low(q).replace(/^#/, '').split(/\s+/).filter(Boolean); return function(r){ var h = hay(r, X); return w.every(function(k){ return h.indexOf(k) >= 0; }); }; }

function paint(){
  var p = live(); if (!p || !MOD) return;
  p.kept = null; var t0 = performance.now(), m = MOD, X = recs(), only = m.only, shared = m.shared, rout = m.routine, over = m.over, away = m.away, left = null;
  if (!S.touched) S.def = m.set.total <= FEW;   /* few: open. Settled with the first tap, so approving one never opens the rest */
  if (S.q) { var f = finder(S.q, X), cut = function(gs){ return gs.map(function(g){ return Object.assign({}, g, { rows: g.rows.filter(f) }); }).filter(function(g){ return g.rows.length; }); }; only = cut(only); shared = cut(shared); rout = cut(rout); over = over && cut([over])[0]; away = away && cut([away])[0]; left = { n: PAGE }; }
  var sh = (over ? [over] : []).concat(shared); if (away) sh = sh.concat([Object.assign({}, away, { uncounted: true })]);
  var admin = false; try { admin = p.F.admin(); } catch (e) {}
  var secs = [];
  if (S.q) { var nf = count(only) + count(shared) + count(rout) + (over ? over.rows.length : 0) + (away ? away.rows.length : 0); set(p.found, nf ? nf + ' found' : 'Nothing matches “' + S.q + '”.'); } p.found.style.display = S.q ? '' : 'none';
  p.imp.style.display = !S.q && m.set.total ? '' : 'none'; set(p.impN, m.set.total);
  if (!S.q && !m.set.total) { secs.push(p.done); }
  if (!S.q && m.set.total || only.length) secs.push(section('only', 'Only you', admin ? 'only you (an owner / admin) decide these' : 'only you decide these', only, X, left));
  if (sh.length) secs.push(section('shared', 'Shared', 'others may decide these too', sh, X, left));
  if (rout.length) secs.push(routSec(rout, X, left));   /* APPRIMP: one closed section, not in the count */
  var src = S.q ? null : p.F.src.count(); if (src && src.n) { var gs = { id: 'setup:src', label: 'Jobs still need a source', n: src.n, key: src.key, rows: [] }; var ss = section('setup', 'Setup & records', 'nothing to approve here', [gs], X); secs.push(ss); }
  if (W._gcApprClear && !S.q) { var dh = W._gcApprClear.deletedHtml(); if (dh) { if (!p.del) p.del = el('div'); if (p.del.__h !== dh) { p.del.__h = dh; p.del.innerHTML = dh; } secs.push(p.del); } }   /* BIDASK: Deleted (n) */
  sync(p.secs, secs);
  /* the type buttons */
  var by = {}; only.concat(shared).forEach(function(g){ by[g.type] = (by[g.type] || 0) + g.rows.length; });
  var chips = W._gcApprSlimCore.TYPES.filter(function(t){ return by[t[0]]; }).map(function(t){ var c = p.chip[t[0]]; if (!c) { c = p.chip[t[0]] = el('button', 'aps-chip'); c.type = 'button'; c.setAttribute('data-aps-chip', t[0]); c.__b = el('b'); c.appendChild(D.createTextNode(t[1] + ' ')); c.appendChild(c.__b); } set(c.__b, by[t[0]]); return c; });
  sync(p.chips, chips); p.chips.style.display = chips.length > 1 ? '' : 'none';
  S.draws++; var ms = performance.now() - t0; S.ms = Math.round(ms * 10) / 10; if (ms > S.max) S.max = S.ms;
}
/* look again: draws only when something it shows changed */
function refresh(force){
  var p = live(); if (!p) return false;
  try {
    var st = W._gcApprovalCurrent(); if (!st || !st.groups) return true; S.looks++;
    var sg = MOD && MOD.set === st && MOD.ap2 === W._gcAp2Cards.sig() && !force ? MOD.sig : sig(st);
    if (MOD && MOD.sig === sg && p.sig === sg && !force) return true;
    if (!MOD || MOD.sig !== sg) { MOD = build(st, sg); }
    MOD.set = st; MOD.ap2 = W._gcAp2Cards.sig(); p.sig = sg; head(st); paint();
  } catch (e) { warn(e); }
  return true;
}
function head(st){ var h = P.pill, t = st.total + ' to approve' + (st.tip ? ' — ' + st.tip : ''); set(h, t); if (W._gcApprMass) { var mh = W._gcApprMass.barHtml('gc-aw-b'); if (P.mass.__h !== mh || P.mass.innerHTML === '') { P.mass.__h = mh; P.mass.innerHTML = mh; } P.mass.style.display = st.total || st.routineN ? '' : 'none'; var pb = P.ov.querySelector(':scope > .gc-pu-bar'); P.mass.style.top = (pb ? pb.offsetHeight : 0) + 'px'; }   /* APPRIMP */
  h.setAttribute('data-gc-appr-total', String(st.total)); h.style.display = st.total ? '' : 'none'; routine(); }
function routine(){   /* "✅ All routine (N)": patch AUTO-DIGEST's own list and window */
  var n = 0, A = W._gcAutoDigest; try { n = A && typeof A.routine === 'function' ? arr(A.routine()).length : 0; } catch (e) {}
  var b = P.bar.querySelector('[data-gc-routine]'); if (!n) { if (b) b.remove(); return; }
  if (!b) { b = el('button', 'aps-rt'); b.type = 'button'; b.setAttribute('data-gc-routine', '1'); b.onclick = function(e){ e.stopPropagation(); var l = arr(A.routine()); if (l.length && A.confirmAll) A.confirmAll(l); }; P.bar.insertBefore(b, P.hist); }
  b.setAttribute('data-n', String(n)); b.title = 'Approve all routine (' + n + ')'; set(b, '✅ All routine (' + n + ')');
}

/* the approval centre's own render() hands the page over (F = its cards, its buttons) */
function mount(ov, card, F){
  if (P && P.ov === ov && P.card === card && card.contains(P.secs)) { P.F = F; refresh(true); return; }
  css(); ov.__aps = 1; card.textContent = ''; S.touched = false; S.q = '';
  P = { ov: ov, card: card, F: F, g: {}, sec: {}, chip: {}, sig: '' };
  var t = el('div', '', 'My Approvals'); t.style.cssText = 'color:#fff;font-size:22px;font-weight:800;margin-bottom:2px;';
  var i = el('div', '', 'Everything on your jobs that needs you. You control your profit — approve what’s right.'); i.style.cssText = 'color:#475569;font-size:13px;margin-bottom:16px;';
  P.pill = el('div', 'aps-pill'); P.pill.setAttribute('data-gc-appr-total', ''); P.pill.style.cssText = 'border:1px solid #bbf7d0;border-radius:10px;font-weight:700;';
  P.bar = el('div', 'aps-bar'); var q = P.q = el('input', 'aps-q'); q.type = 'search'; q.setAttribute('data-aps-q', '1'); q.setAttribute('data-gc-keep', '1'); q.placeholder = 'Search name, address, PO'; q.setAttribute('aria-label', 'Search the approvals'); q.autocomplete = 'off'; q.setAttribute('enterkeyhint', 'search');
  P.hist = el('button', '_ap2All aps-hist', 'History'); P.hist.type = 'button'; P.hist.onclick = function(e){ e.stopPropagation(); if (W._gcOpenApprovals) W._gcOpenApprovals(); };
  P.bar.appendChild(q); P.bar.appendChild(P.hist);
  P.chips = el('div', 'aps-chips'); P.chips.setAttribute('role', 'group'); P.chips.setAttribute('aria-label', 'Kinds of approvals');
  P.found = el('div', 'aps-found'); P.found.setAttribute('data-aps-found', '1'); P.found.setAttribute('role', 'status'); P.found.style.display = 'none';
  P.mass = el('div'); P.mass.setAttribute('data-am-bar', 'gc-aw-b'); P.imp = el('div', 'aps-imp', 'Important '); P.impN = el('b'); P.imp.appendChild(P.impN);   /* APPRIMP */
  P.secs = el('div', 'aps-secs'); P.secs.setAttribute('data-gc-appr-other-box', '');
  P.done = el('div', 'aps-none aps-all', '✓ You\'re all caught up! Nothing important is waiting.');
  var x = el('button', 'aps-close', 'Close'); x.type = 'button'; x.onclick = function(){ ov.remove(); };
  [t, i, P.pill, P.bar, P.chips, P.found, P.mass, P.imp, P.secs, x].forEach(function(n){ card.appendChild(n); });
  card.addEventListener('click', tap); q.addEventListener('input', typed); card.addEventListener('pointerdown', fillSel, true); card.addEventListener('touchstart', fillSel, { capture: true, passive: true }); card.addEventListener('focusin', fillSel, true);
  refresh(true);
}
function fillSel(ev){ var t = ev.target; if (t && t.tagName === 'SELECT' && t.classList.contains('_eaJobSel') && W._gcExpCard) W._gcExpCard.fill(t); else if (t && t.tagName === 'SELECT' && t.hasAttribute('data-srcpid') && live()) P.F.src.fill(t); }   /* the long lists (every job, everyone's name): made when the pull-down is touched */
var QT = 0;
function typed(){ if (QT) CT.call(W, QT); QT = ST.call(W, function(){ QT = 0; if (!live()) return; var v = s(P.q.value); if (v === S.q) return; S.q = v; S.shut = {}; S.touched = true; paint(); }, 160); }
function toggle(id, v){ S.touched = true; if (S.q) { if (v) delete S.shut[id]; else S.shut[id] = 1; } else S.open[id] = v; if (!v) delete S.lim[id]; }
function tap(ev){
  var t = ev.target; if (!t || !t.closest || !live()) return; var b;
  if ((b = t.closest('.aps-gh'))) { var id = b.parentElement.getAttribute('data-aps-g'); toggle(id, !isOpen(id)); paint(); return; }
  if ((b = t.closest('[data-aps-rout]'))) { if (!S.q) { S.open.routine = !S.open.routine; paint(); } return; }   /* APPRIMP */
  if ((b = t.closest('[data-aps-more]'))) { var g = b.getAttribute('data-aps-more'); S.touched = true; if (S.q) { S.q = ''; P.q.value = ''; S.open[g] = true; } S.lim[g] = (S.lim[g] || PAGE) + PAGE; paint(); return; }
  if ((b = t.closest('[data-aps-chip]'))) { var k = b.getAttribute('data-aps-chip'), first = null; ['only', 'shared'].forEach(function(n){ var i = n + ':' + k; if (MOD && MOD[n].some(function(x){ return x.id === i; })) { toggle(i, true); first = first || i; } }); paint(); if (first && P.g[first]) bring(P.g[first].node); return; }
}
function bring(n){ var o = P.ov, bar = o.querySelector(':scope > .gc-pu-bar'), top = bar ? bar.getBoundingClientRect().bottom : 0; o.scrollTop += n.getBoundingClientRect().top - top - 8; }
/* one card asked for from somewhere else (✏️ Open invoice …): its group opens as far as that card */
function reveal(sel){
  var m = /\[data-(sub|inv|email|ap2)="((?:[^"\\]|\\.)*)"\]/.exec(s(sel)); if (!m || !live()) return false; refresh(); if (!MOD) return false;
  var want = m[2].replace(/\\(.)/g, '$1'), X = recs(), k = { sub: 'sub', inv: 'inv', email: 'eq', ap2: 'ap2' }[m[1]], hit = null;
  MOD.only.concat(MOD.shared, MOD.routine, MOD.over || [], MOD.away || []).forEach(function(g){ g.rows.forEach(function(r, i){ if (hit) return; var a = recOf(r, X); if (a && a.k === k && (s(a.x.invId) === want || s(a.x.id) === want)) hit = { g: g, i: i }; }); });
  if (!hit) return false; if (/^routine:/.test(hit.g.id)) S.open.routine = true; S.q = ''; P.q.value = ''; toggle(hit.g.id, true); S.lim[hit.g.id] = Math.max(PAGE, Math.ceil((hit.i + 1) / PAGE) * PAGE); paint(); return true;
}
W.addEventListener('gc-approvals-changed', function(){ if (live()) refresh(); });

function css(){
  if (D.getElementById('gc-apsec-css')) return; var st = D.createElement('style'); st.id = 'gc-apsec-css';
  st.textContent = '.aps-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 8px}.aps-q{flex:1 1 150px;min-width:0;box-sizing:border-box;min-height:44px;padding:0 12px;border:1px solid #cbd5e1!important;border-radius:10px;background:#fff!important;color:#0f172a!important;font:16px Inter,-apple-system,Arial,sans-serif}'
    + '.aps-hist{flex:none;border:0;background:none;color:#2563eb;font:700 13px Inter,-apple-system,Arial,sans-serif;text-decoration:underline;min-height:44px;padding:0 4px}.aps-rt{flex:none;border:0;border-radius:10px;background:#16a34a;color:#fff;font:800 13px Inter,-apple-system,Arial,sans-serif;min-height:44px;padding:0 10px}'
    + '.aps-chips{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -4px 8px;padding:0 4px 4px;scrollbar-width:none}.aps-chips::-webkit-scrollbar{display:none}'
    + '.aps-chip{flex:none;min-height:40px;padding:0 12px;border:1px solid #bbf7d0;border-radius:999px;background:#f0fdf4;color:#14532d;font:700 13.5px Inter,-apple-system,Arial,sans-serif;white-space:nowrap}.aps-chip b{color:#15803d}'
    + '.aps-found{font:700 13px Inter,-apple-system,Arial,sans-serif;color:#475569;margin:0 2px 8px}'
    + '.aps-s{margin:0 0 14px}.aps-sh{font:800 16px Inter,-apple-system,Arial,sans-serif;color:#0f172a;margin:4px 2px 6px;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 6px}.aps-sh b{padding:0 8px;border-radius:999px;background:#e2e8f0;color:#334155;font-size:13px}.aps-sh small{font-weight:500;font-size:12px;color:#64748b}'
    + '.aps-g{border:1px solid #e2e8f0;border-radius:12px;background:#fff;margin:0 0 8px;overflow:hidden}.aps-gh{display:flex;align-items:center;gap:8px;width:100%;min-height:50px;padding:8px 12px;border:0;background:#fff;color:#0f172a;text-align:left;font:700 15.5px/1.3 Inter,-apple-system,Arial,sans-serif;cursor:pointer}'
    + '.aps-car{flex:none;width:9px;height:9px;border-right:2.5px solid #64748b;border-bottom:2.5px solid #64748b;transform:rotate(-45deg);margin:0 4px 0 2px}.aps-gh[aria-expanded="true"] .aps-car{transform:rotate(45deg)}'
    + '.aps-gl{flex:1 1 auto;min-width:0}.aps-gn{flex:none;min-width:28px;padding:3px 9px;box-sizing:border-box;border-radius:999px;background:#dcfce7;color:#166534;font-size:14px;text-align:center}'
    + '.aps-gh[aria-expanded="true"]{border-bottom:1px solid #e2e8f0;background:#f8fafc}.aps-gb{background:#f8fafc}.aps-gb:not(:empty){padding:8px 8px 1px}.aps-over{border-color:#fde68a}.aps-over .aps-gh{background:#fffbeb;color:#92400e;font-size:14px}'
    + '.aps-c{contain:layout style}[data-aps-g="away"] .aps-gn,[data-aps-g="setup:src"] .aps-gn{background:#e2e8f0;color:#475569}'
    + '.aps-imp{font:800 19px Inter,-apple-system,Arial,sans-serif;color:#0f172a;margin:2px 2px 6px}.aps-imp b{display:inline-block;min-width:28px;padding:2px 9px;box-sizing:border-box;border-radius:999px;background:#16a34a;color:#fff;font-size:15px;text-align:center}.aps-rs{border:1px solid #cbd5e1;border-radius:12px;background:#fff;margin:0 0 14px;overflow:hidden}.aps-rh{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;width:100%;min-height:54px;padding:10px 12px;border:0;background:#fff;color:#1f2937;text-align:left;font:700 16px/1.3 Inter,-apple-system,Arial,sans-serif;cursor:pointer}.aps-rh small{flex:1 1 100%;padding-left:23px;font-weight:400;font-size:13px;color:#475569}.aps-rh[aria-expanded="true"] .aps-car{transform:rotate(45deg)}.aps-rb:not(:empty){padding:8px 8px 1px;border-top:1px solid #e2e8f0}'
    + '.aps-more{display:block;width:100%;min-height:46px;margin:0 0 8px;border:1px dashed #16a34a;border-radius:10px;background:#fff;color:#14532d;font:800 14px Inter,-apple-system,Arial,sans-serif}'
    + '.aps-ex button{display:block;width:100%;min-height:42px;margin:0 0 8px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;font:700 13.5px Inter,-apple-system,Arial,sans-serif}'
    + '.aps-none{padding:12px;border:1px dashed #cbd5e1;border-radius:12px;color:#475569;text-align:center;font:600 13.5px Inter,-apple-system,Arial,sans-serif}.aps-all{padding:28px;margin:0 0 14px;color:#166534;background:#f0fdf4;border-color:#86efac;font-size:15px}'
    + '.aps-close{width:100%;min-height:46px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#475569;font:700 14px Inter,-apple-system,Arial,sans-serif}'
    + '.aps-g ._ap2Card:last-child,.aps-c>div:last-child{margin-bottom:8px!important}';
  (D.head || H).appendChild(st);
}
W._gcApprPhoneSec = { on: on, own: own, covers: function(){ var p = live(); return !!(p && p.ov.style.display !== 'none'); }, mount: mount, refresh: refresh, reveal: reveal,
  open: function(id, v){ toggle(s(id), v !== false); paint(); },
  state: function(){ return { on: on(), page: !!live(), open: Object.assign({}, S.open), startOpen: S.def, search: S.q, draws: S.draws, looks: S.looks, cards: S.cards, lastMs: S.ms, maxMs: S.max, total: MOD && MOD.set.total }; } };
try { console.log('[GC] ✅ Approvals on the phone: Only you / Shared, a group per type (patch APPRPHONESEC): _gcApprPhoneSec.state()'); } catch (e) {}
})(window, document);
