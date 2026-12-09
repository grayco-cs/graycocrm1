/* __GC_PATCH_BIDCOI__ (patch BIDCOI) — ⚠ Conflict of interest on a bid (owner 12/9: "When we get a bid from a GC we work with AND a
   direct prime invite (same project), have a conflict-of-interest little warning and show who we bid to, and the GC as the second
   bidder, so we can choose. Don't want to step on toes — and if we do, we want to know who, when, why, and if it was smart or not.")

   ONE project, two ways in: we are invited as 🏛 PRIME (straight to the owner / agency) AND a GC we work with (past jobs, past bids,
   or on our customer list as a GC) invited us as a sub. The project link is the CRM's own: the lead's GC rows (patch BIDMERGE
   "🔗 N GCs") and the other leads for the same project (the Leads list's Bid-to cell, patch BIDGCS: only sure GCs counted).
     · the bid row: a small "⚠ Conflict of interest" chip (until a choice is made; then "⚠ COI · decided")
     · the bid page: "We were invited as PRIME by <owner> and as a sub by <GC> (we've done N jobs / $X with them)"; who we bid to —
       Prime (direct) and each GC as another bidder, each with Bid / Don't bid / Bid to both; nothing chosen by default, and the
       panel stays open until a choice is saved. A short "why" is required.
     · the decision log on the bid record (l.bidCoi — added to, never cut: decisions, Owner "seen", outcome reviews): who (title),
       when, why; after the bid is Won / Lost, "Was it smart?" 👍 / 👎 + a note and how it left each GC relationship.
     · Owners: "⚠ Conflicts" in the Leads ⋯ menu (every decision and outcome over time), and an in-CRM To-Do when an estimator
       chose to bid PRIME against one of our GCs (no text, no e-mail) until an Owner marks it seen.
   Who: Owners, executives and estimators see and choose (by role, never a name); nobody else sees any of it.
   Private: the record lives on the CRM lead only. Nothing goes to the bid site, a GC, an e-mail or a portal.
   API: window._gcBidCoi = { detect, chip, panel, count, list, open, isOwner, tier, rel } */
(function(){
'use strict';
if (window.__GC_PATCH_BIDCOI__) return; window.__GC_PATCH_BIDCOI__ = true;
var W = window, D = document;
var later = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function money(n){ return '$' + Math.round(num(n)).toLocaleString('en-US'); }
function when(t){ var d = new Date(s(t)); return isNaN(d) ? s(t) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function plural(n, w){ return n + ' ' + w + (n === 1 ? '' : 's'); }
function clone(o){ return o && typeof o === 'object' ? JSON.parse(JSON.stringify(o)) : null; }
function warn(e){ try { console.warn('[BIDCOI]', e); } catch (x) {} }

/* ── who: Owners, executives, estimators (roles, never names) ── */
function tier(){
  var ex = null; try { ex = W.__gcExec && W.__gcExec.me ? W.__gcExec.me() : null; } catch (e) {}
  var adm = false; try { adm = ex ? !!ex.admin : !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  var vas = false; try { vas = !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) {}
  if (vas) { var r0 = ''; try { r0 = s(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) {} return /estimat/i.test(r0) ? 'est' : ''; }   /* "View as": that role */
  if (adm) return ex && ex.exec ? 'exec' : 'owner';
  try { if (W._gcRP && typeof W._gcRP.role === 'function' && /estimat/i.test(s(W._gcRP.role()))) return 'est'; } catch (e) {}
  try { var u = (typeof W._gcMeUser === 'function' && W._gcMeUser()) || W._gcMeNow || {}; if (/estimat/i.test(s(u.role) + ' ' + s(u.profile))) return 'est'; } catch (e) {}
  return '';
}
function titleOf(t){
  if (t === 'owner') return 'Owner';
  if (t === 'exec') { var x = ''; try { x = s(W.__gcExec.me().title); } catch (e) {} return 'Executive' + (x ? ' (' + x + ')' : ''); }
  if (t === 'est') return 'Estimator';
  return '';
}
function canSee(){ return !!tier(); }
function isOwner(){ return tier() === 'owner'; }
function kit(){ return W._gcLeadsHubKit || null; }
function meName(){ try { var k = kit(); if (k && k.me) return s(k.me()); } catch (e) {} try { return s(W._gcMeNow && W._gcMeNow.name); } catch (e) { return ''; } }

/* ── the CRM's lists ── */
function leads(){ var k = kit(); try { if (k && k.all) return arr(k.all()); } catch (e) {} return arr(W._crm && W._crm.leads); }
function projects(){ return arr(W._crm && W._crm.projects); }
function customers(){ return arr(W._crm && W._crm.customers); }
function coKey(n){
  try { var B = W._gcBidMergeCore; if (B && B.coKey) return B.coKey(n); } catch (e) {}
  return low(n).replace(/&/g, ' and ').replace(/[.,']/g, '').replace(/\b(inc|llc|co|corp|corporation|company|ltd|lp|pllc|construction|contractors?|builders|group|general|the)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function roleOf(l){ try { return W._gcPrimeSub ? s(W._gcPrimeSub.of(l)) : low(l.bidRole); } catch (e) { return ''; } }
/* the Leads list's own row: prime / sub, the project key and the Bid-to cell (the GCs of this lead and of the other leads for the project) */
function rowOf(l){
  var k = kit();
  try { if (k && k.coiRow) return k.coiRow(l); } catch (e) {}
  return { role: roleOf(l), pk: '', bc: { names: arr(l.gcs).map(function(g){ return s(g && g.name); }).filter(Boolean).concat([s(l.dueToCompany), s(l.gc)].filter(Boolean)) } };
}
function resultOf(l){ var b = low(l && l.bidStatus), st = low(l && l.stage); if (b === 'won' || st === 'won') return 'Won'; if (b === 'lost' || st === 'lost') return 'Lost'; if (b === 'submitted' || s(l && l.submittedAt)) return 'Submitted'; return ''; }
function contractOf(p){ var v = 0; ['contractAmount', 'contractAmt', 'contract', 'contractValue', 'contractTotal', 'value'].some(function(k){ var n = num(p[k]); if (n > 0) { v = n; return true; } return false; }); return v; }
function deadL(l){ return !l || !l.id || l.deleted || l._deleted || l.deletedAt || l.mergedInto; }

/* ── the GCs we work with + which leads make one project (rebuilt when the lists change) ── */
var VER = 0, IDX = { sig: '', v: null };
function sigOf(L){
  var m = ''; for (var i = 0; i < L.length; i++) { var u = L[i] ? s(L[i].updatedAt || L[i].savedAt) : ''; if (u > m) m = u; }
  return VER + '|' + L.length + '|' + m + '|' + projects().length + '|' + customers().length + '|' + (W._gcBidGcs && W._gcBidGcs.ver ? W._gcBidGcs.ver() : 0);
}
function build(){
  var L = leads(), sg = sigOf(L); if (IDX.v && IDX.sig === sg) return IDX.v;
  var rel = {}, byPk = {}, primeByPk = {}, rows = {};
  var R = function(k){ return rel[k] || (rel[k] = { jobs: 0, amt: 0, bids: [], won: [], cust: false }); };
  projects().forEach(function(p){
    if (!p || p.deleted || p._deleted || p.deletedAt) return;
    var seen = {}; [p.gc, p.gcName, p.generalContractor, p.client, typeof p.customer === 'string' ? p.customer : '', p.customerName].forEach(function(n){ var k = coKey(n); if (!k || seen[k]) return; seen[k] = 1; var r = R(k); r.jobs++; r.amt += contractOf(p); });
  });
  customers().forEach(function(c){ if (!c || c.deleted) return; if (low(c.type) === 'gc' || c.gcInfo) [c.name, c.company].forEach(function(n){ var k = coKey(n); if (k) R(k).cust = true; }); });
  L.forEach(function(l){
    if (deadL(l)) return;
    var st = resultOf(l);
    if (st) { var seen = {}; [l.dueToCompany, l.gc].concat(arr(l.gcs).map(function(g){ return g && g.name; })).forEach(function(n){ var k = coKey(n); if (!k || seen[k]) return; seen[k] = 1; var r = R(k); r.bids.push(s(l.id)); if (st === 'Won') r.won.push(s(l.id)); }); }
    var row = rowOf(l); rows[s(l.id)] = row;
    if (row.pk) { (byPk[row.pk] = byPk[row.pk] || []).push(s(l.id)); if (row.role === 'prime' && !primeByPk[row.pk]) primeByPk[row.pk] = l; }
  });
  IDX = { sig: sg, v: { rel: rel, byPk: byPk, primeByPk: primeByPk, rows: rows } };
  return IDX.v;
}
function relOf(name, excl){
  var x = build().rel[coKey(name)] || { jobs: 0, amt: 0, bids: [], won: [], cust: false };
  var bids = arr(x.bids).filter(function(id){ return !excl[id]; }), won = arr(x.won).filter(function(id){ return !excl[id]; });
  return { jobs: x.jobs, amt: x.amt, bids: bids.length, won: won.length, cust: !!x.cust, works: x.jobs > 0 || bids.length > 0 || !!x.cust };
}
function ownerOf(l){
  var o = s(l.owner);
  if (!o) { try { var P = W._gcBidGcs && W._gcBidGcs.parties ? W._gcBidGcs.parties(l, null) : null; if (P && arr(P.owners).length) o = s(P.owners[0]); } catch (e) {} }
  return o || s(l.dueToCompany) || '';
}
function lastDec(rec){ var d = arr(rec && rec.decisions); return d.length ? d[d.length - 1] : null; }
function lastOut(rec){ var d = arr(rec && rec.outcomes); return d.length ? d[d.length - 1] : null; }

/* ── one bid: is it a conflict? (the decision is kept on the PRIME lead; a GC's lead for the same project points to it) ── */
var DC = typeof WeakMap === 'function' ? new WeakMap() : null;
function detect(l, bc, depth){
  if (!l || !l.id || typeof l !== 'object') return null;
  var X = build(), sig = IDX.sig + '|' + s(l.updatedAt || l.savedAt);
  if (DC && !bc) { var c = DC.get(l); if (c && c.sig === sig) return c.v; }
  var v = detect0(l, bc, X, depth || 0);
  if (DC && !bc) DC.set(l, { sig: sig, v: v });
  return v;
}
function detect0(l, bc, X, depth){
  var r = X.rows[s(l.id)] || rowOf(l);
  if (r.role !== 'prime') {
    var pl = r.pk && X.primeByPk[r.pk];
    if (!pl || s(pl.id) === s(l.id) || depth) return null;
    var d0 = detect(pl, null, 1); return d0 && d0.live ? Object.assign({}, d0, { via: s(l.id) }) : null;
  }
  bc = bc || r.bc || {};
  /* the sure GCs (the "🔗 N GCs" count); a name the CRM is not sure is a GC counts only when we have worked with it (jobs, bids, customer list) */
  var names = (Array.isArray(bc.sure) ? bc.sure : arr(bc.names)).map(function(n){ return { n: n }; }).concat(arr(bc.unsure).map(function(n){ return { n: n, unsure: true }; }));
  var owner = ownerOf(l), ok = coKey(owner), C = W._gcBidRoleCore, excl = {}, seen = {}, gcs = [];
  excl[s(l.id)] = 1; arr(r.pk && X.byPk[r.pk]).forEach(function(id){ excl[id] = 1; }); arr(l.mergedFrom).forEach(function(id){ excl[s(id)] = 1; });
  names.forEach(function(x){
    var n = x.n, k = coKey(n); if (!k || seen[k] || k === ok) return;
    try { if (C && C.isPublic && C.isPublic(n)) return; } catch (e) {}
    var g = relOf(n, excl); if (x.unsure && !g.works) return;
    seen[k] = 1; g.name = s(n); g.key = k; gcs.push(g);
  });
  gcs.sort(function(a, b){ return (b.works ? 1 : 0) - (a.works ? 1 : 0) || b.jobs - a.jobs || b.bids - a.bids; });
  var works = gcs.filter(function(g){ return g.works; }), rec = l.bidCoi && typeof l.bidCoi === 'object' ? l.bidCoi : null;
  if (!works.length && !lastDec(rec)) return null;
  return { id: s(l.id), lead: l, name: s(l.name || l.title) || 'Bid', owner: owner, gcs: gcs, works: works, live: works.length > 0, rec: rec, dec: lastDec(rec), out: lastOut(rec), result: resultOf(l) };
}
function gcSays(g){
  if (g.jobs) return "we've done " + plural(g.jobs, 'job') + (g.amt ? ' / ' + money(g.amt) : '') + ' with them';
  if (g.bids) return "we've bid to them " + plural(g.bids, 'time') + (g.won ? ' (won ' + g.won + ')' : '');
  if (g.cust) return 'a GC on our customer list';
  return 'new to us';
}

/* ── the row chip ── */
function chip(l, bc){
  try {
    if (!canSee()) return '';
    var d = detect(l, bc); if (!d || (!d.live && !d.dec)) return '';
    var tip = 'Invited as PRIME by ' + (d.owner || 'the owner / agency') + ' and as a sub by ' + d.works.map(function(g){ return g.name + ' (' + gcSays(g) + ')'; }).join(', ');
    if (d.dec) return ' <span class="coi-chip done" data-coi-chip="' + esc(l.id) + '" title="' + esc(tip + ' — decided by ' + s(d.dec.byTitle) + ' ' + when(d.dec.at)) + '">⚠ COI · decided</span>';
    return ' <span class="coi-chip" data-coi-chip="' + esc(l.id) + '" title="' + esc(tip + ' — choose who we bid to') + '">⚠ Conflict of interest</span>';
  } catch (e) { warn(e); return ''; }
}

/* ── the panel on the bid ── */
var DR = {};   /* a choice being made: { c: { prime, 'gc:<key>' }, both, why, edit, err, o: { smart, note, rel, err } } */
function draft(id){ return DR[id] || (DR[id] = { c: {}, both: false, why: '', edit: false, err: '', o: { smart: '', note: '', rel: {}, err: '' } }); }
var CH = { bid: 'Bid', no: "Don't bid", both: 'Bid to both' };
function rowHtml(id, k, label, sub, cur, both){
  var b = function(v){ var on = v === 'both' ? (both && cur === 'bid') : (cur === v && !(both && v === 'bid')); return '<button type="button" class="coi-b coi-' + v + (on ? ' on' : '') + '" data-coi="pick" data-coi-id="' + esc(id) + '" data-coi-k="' + esc(k) + '" data-coi-v="' + v + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + CH[v] + '</button>'; };
  return '<div class="coi-row" data-coi-row="' + esc(k) + '"><div class="coi-who"><b>' + esc(label) + '</b><div class="coi-m">' + esc(sub) + '</div></div><div class="coi-bs">' + b('bid') + b('no') + b('both') + '</div></div>';
}
function choiceTxt(dec){
  var c = dec && dec.choices || {}, bid = [], no = [];
  (c.prime === 'bid' ? bid : no).push('PRIME');
  arr(c.gcs).forEach(function(g){ (g.choice === 'bid' ? bid : no).push(g.name); });
  return (bid.length ? 'Bid to ' + bid.join(' + ') : "Don't bid") + (bid.length && no.length ? ' · not to ' + no.join(', ') : '');
}
function logHtml(rec){
  var ev = [];
  arr(rec && rec.decisions).forEach(function(x, i){
    ev.push({ at: x.at, h: '<div class="coi-ev"><b>' + (i ? 'Changed' : 'Decided') + ':</b> ' + esc(choiceTxt(x)) + (x.primeVsGc ? ' <span class="coi-tag">PRIME against our GC</span>' : '')
      + '<div class="coi-m">' + esc(x.byTitle) + (x.by ? ' · ' + esc(x.by) : '') + ' · ' + esc(when(x.at)) + '</div><div class="coi-why">Why: ' + esc(x.why) + '</div>'
      + arr(x.seen).map(function(a){ return '<div class="coi-m">✓ Seen by ' + esc(a.byTitle || 'Owner') + (a.by ? ' · ' + esc(a.by) : '') + ' · ' + esc(when(a.at)) + '</div>'; }).join('') + '</div>' });
  });
  arr(rec && rec.outcomes).forEach(function(o){
    ev.push({ at: o.at, h: '<div class="coi-ev"><b>Review after ' + esc(o.result || 'the result') + ':</b> ' + (o.smart === 'up' ? '👍 Smart' : '👎 Not smart') + '<div class="coi-why">' + esc(o.note) + '</div>'
      + (arr(o.rel).length ? '<div class="coi-m">Relationship: ' + esc(arr(o.rel).map(function(r){ return r.name + ' — ' + ({ better: 'better', same: 'no change', worse: 'hurt' }[r.effect] || r.effect); }).join(' · ')) + '</div>' : '')
      + (o.relNote ? '<div class="coi-m">' + esc(o.relNote) + '</div>' : '')
      + '<div class="coi-m">' + esc(o.byTitle) + (o.by ? ' · ' + esc(o.by) : '') + ' · ' + esc(when(o.at)) + '</div></div>' });
  });
  ev.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
  return ev.map(function(e){ return e.h; }).join('');
}
function panel(l, bc){
  try {
    if (!l || !canSee()) return '';
    var d = detect(l, bc); if (!d) return ''; css();
    if (d.via) {
      return '<section class="coi-box coi-via" data-coi-box="' + esc(l.id) + '"><h4>⚠ Conflict of interest</h4><div class="coi-txt">This project is also a 🏛 PRIME invitation (' + esc(d.owner || 'the owner / agency') + '). Who we bid to is chosen — and kept — on the prime bid.</div>'
        + '<button type="button" class="coi-b" data-coi="go" data-coi-id="' + esc(d.id) + '">Open the prime bid: ' + esc(d.name) + '</button></section>';
    }
    var id = d.id, f = draft(id), dec = d.dec, t = tier(), editing = !dec || f.edit;
    var gcTxt = d.works.map(function(g){ return '<b>' + esc(g.name) + '</b> (' + esc(gcSays(g)) + ')'; }).concat(d.gcs.filter(function(g){ return !g.works; }).map(function(g){ return '<b>' + esc(g.name) + '</b> (new to us)'; }));
    var h = '<section class="coi-box' + (dec && !f.edit ? ' done' : '') + '" data-coi-box="' + esc(id) + '"><h4>⚠ Conflict of interest' + (dec && !f.edit ? ' — decided' : ' — choose who we bid to') + '</h4>'
      + '<div class="coi-txt">We were invited as <b>PRIME</b> by <b>' + esc(d.owner || 'the owner / agency') + '</b> and as a sub by ' + (gcTxt.join(', ') || 'a GC') + '.</div>';
    if (editing) {
      var c0 = dec && f.edit && !Object.keys(f.c).length ? dec.choices : null;
      if (c0) { f.c.prime = c0.prime; arr(c0.gcs).forEach(function(g){ f.c['gc:' + g.key] = g.choice; }); f.both = !!dec.both; }
      h += '<div class="coi-h">Who we bid to</div>'
        + rowHtml(id, 'prime', '🏛 Prime (direct) — ' + (d.owner || 'the owner / agency'), 'we bid straight to the owner', f.c.prime, f.both)
        + d.gcs.map(function(g){ return rowHtml(id, 'gc:' + g.key, '🔧 ' + g.name, 'another bidder: we bid to them as a sub · ' + gcSays(g), f.c['gc:' + g.key], f.both); }).join('')
        + '<label class="coi-lab">Why (required — a short note, kept in the log)<textarea data-coi-why="' + esc(id) + '" rows="2" maxlength="500" placeholder="e.g. owner asked us directly; the GC is not bidding the roof">' + esc(f.why) + '</textarea></label>'
        + (f.err ? '<div class="coi-err" role="alert">' + esc(f.err) + '</div>' : '')
        + '<div class="coi-acts"><button type="button" class="coi-b pri" data-coi="save" data-coi-id="' + esc(id) + '">Save decision</button>' + (dec ? '<button type="button" class="coi-b" data-coi="cancel" data-coi-id="' + esc(id) + '">Cancel</button>' : '')
        + '<span class="coi-m">Decided by: ' + esc(titleOf(t)) + (meName() ? ' · ' + esc(meName()) : '') + '</span></div>';
    } else {
      h += '<div class="coi-dec"><b>' + esc(choiceTxt(dec)) + '</b>' + (dec.primeVsGc ? ' <span class="coi-tag">PRIME against our GC</span>' : '') + '<div class="coi-m">' + esc(dec.byTitle) + (dec.by ? ' · ' + esc(dec.by) : '') + ' · ' + esc(when(dec.at)) + ' — why: ' + esc(dec.why) + '</div></div>'
        + '<div class="coi-acts"><button type="button" class="coi-b" data-coi="edit" data-coi-id="' + esc(id) + '">Change decision</button>'
        + (t === 'owner' && dec.primeVsGc && dec.byTier !== 'owner' && !arr(dec.seen).length ? '<button type="button" class="coi-b pri" data-coi="seen" data-coi-id="' + esc(id) + '">✓ Seen (Owner)</button>' : '') + '</div>';
      /* after the result: was it smart? */
      if ((d.result === 'Won' || d.result === 'Lost') && !(d.out && d.out.result === d.result)) {
        var o = f.o;
        h += '<div class="coi-rev"><div class="coi-h">' + (d.result === 'Won' ? '🏆 Won' : '✖ Lost') + ' — was it smart?</div><div class="coi-bs">'
          + '<button type="button" class="coi-b coi-bid' + (o.smart === 'up' ? ' on' : '') + '" data-coi="smart" data-coi-id="' + esc(id) + '" data-coi-v="up" aria-pressed="' + (o.smart === 'up') + '">👍 Smart</button>'
          + '<button type="button" class="coi-b coi-no' + (o.smart === 'down' ? ' on' : '') + '" data-coi="smart" data-coi-id="' + esc(id) + '" data-coi-v="down" aria-pressed="' + (o.smart === 'down') + '">👎 Not smart</button></div>'
          + '<label class="coi-lab">Note (required)<textarea data-coi-onote="' + esc(id) + '" rows="2" maxlength="500">' + esc(o.note) + '</textarea></label>'
          + d.gcs.map(function(g){ var v = o.rel[g.key] || ''; return '<label class="coi-lab coi-inl">' + esc(g.name) + ' relationship: <select data-coi-rel="' + esc(id) + '" data-coi-k="' + esc(g.key) + '"><option value=""' + (v ? '' : ' selected') + '>—</option><option value="better"' + (v === 'better' ? ' selected' : '') + '>Better</option><option value="same"' + (v === 'same' ? ' selected' : '') + '>No change</option><option value="worse"' + (v === 'worse' ? ' selected' : '') + '>Hurt</option></select></label>'; }).join('')
          + '<label class="coi-lab">Relationship note (optional)<input type="text" data-coi-rnote="' + esc(id) + '" maxlength="300" value="' + esc(o.relNote || '') + '"></label>'
          + (o.err ? '<div class="coi-err" role="alert">' + esc(o.err) + '</div>' : '')
          + '<div class="coi-acts"><button type="button" class="coi-b pri" data-coi="review" data-coi-id="' + esc(id) + '">Save review</button></div></div>';
      }
    }
    var lg = logHtml(d.rec);
    if (lg) h += '<details class="coi-log"><summary>Decision log (' + (arr(d.rec.decisions).length + arr(d.rec.outcomes).length) + ')</summary>' + lg + '</details>';
    return h + '</section>';
  } catch (e) { warn(e); return ''; }
}
function repaint(id){
  var box = D.querySelector('[data-coi-box="' + String(id).replace(/["\\]/g, '') + '"]'); if (!box) return;
  var l = leads().filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!l) return;
  var tmp = D.createElement('div'); tmp.innerHTML = panel(l); if (tmp.firstChild) box.parentNode.replaceChild(tmp.firstChild, box);
}

/* ── save (on the lead: added to, never cut) ── */
function save(id, fn){
  var H = W._gcLeadsHub;
  if (!H || typeof H.patchLead !== 'function') return Promise.resolve(false);
  return Promise.resolve(H.patchLead(id, function(x){ var c = clone(x.bidCoi) || { v: 1 }; c.decisions = arr(c.decisions); c.outcomes = arr(c.outcomes); if (fn(c, x) === false) return false; x.bidCoi = c; })).then(function(ok){ VER++; return ok; });
}
function find(id){ return leads().filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function decide(id){
  var l = find(id), d = l && detect(l), f = draft(id), t = tier();
  if (!d || !t) return Promise.resolve(false);
  var c = { prime: f.c.prime || '', gcs: d.gcs.map(function(g){ return { key: g.key, name: g.name, choice: f.c['gc:' + g.key] || '' }; }) };
  if (!c.prime || c.gcs.some(function(g){ return !g.choice; })) { f.err = 'Choose Bid, Don\'t bid or Bid to both on every row.'; repaint(id); return Promise.resolve(false); }
  if (s(f.why).length < 4) { f.err = 'Say why in a few words — the note is required.'; repaint(id); return Promise.resolve(false); }
  var dec = { id: 'coi' + Date.now().toString(36), at: nowIso(), by: meName(), byTier: t, byTitle: titleOf(t), choices: c, both: !!f.both && c.prime === 'bid' && c.gcs.every(function(g){ return g.choice === 'bid'; }),
    primeVsGc: c.prime === 'bid' && d.works.length > 0, why: s(f.why).slice(0, 500), owner: d.owner,
    gcs: d.gcs.map(function(g){ return { key: g.key, name: g.name, jobs: g.jobs, amt: Math.round(g.amt), bids: g.bids, won: g.won, works: g.works }; }), seen: [] };
  return save(id, function(rec){ rec.decisions.push(dec); rec.key = rec.key || dec.id; }).then(function(ok){
    if (ok) { delete DR[id]; toast('⚠ Decision saved: ' + choiceTxt(dec) + (dec.primeVsGc && t === 'est' ? ' — the Owners are told in the CRM' : '')); }
    else { f.err = 'Not saved — try again.'; repaint(id); }
    return ok;
  });
}
function seen(id){
  if (!isOwner()) return Promise.resolve(false);
  var a = { at: nowIso(), by: meName(), byTitle: 'Owner' };
  return save(id, function(rec){ var dd = rec.decisions[rec.decisions.length - 1]; if (!dd) return false; dd.seen = arr(dd.seen).concat([a]); });
}
function review(id){
  var l = find(id), d = l && detect(l), f = draft(id), o = f.o, t = tier();
  if (!d || !t || !d.dec) return Promise.resolve(false);
  if (!o.smart) { o.err = 'Tap 👍 or 👎.'; repaint(id); return Promise.resolve(false); }
  if (s(o.note).length < 4) { o.err = 'A short note is required.'; repaint(id); return Promise.resolve(false); }
  var rec = { at: nowIso(), by: meName(), byTier: t, byTitle: titleOf(t), result: d.result, decision: d.dec.id, smart: o.smart, note: s(o.note).slice(0, 500),
    rel: d.gcs.filter(function(g){ return o.rel[g.key]; }).map(function(g){ return { key: g.key, name: g.name, effect: o.rel[g.key] }; }), relNote: s(o.relNote).slice(0, 300) };
  return save(id, function(r){ r.outcomes.push(rec); }).then(function(ok){ if (ok) { delete DR[id]; toast('Review saved'); } return ok; });
}
function toast(msg){ try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.className = 'coi-toast'; t.textContent = msg; D.body.appendChild(t); later(function(){ t.remove(); }, 4500); } catch (e) {} }
function goLead(id){
  try { if (typeof W._setView === 'function') W._setView('leads'); } catch (e) {}
  later(function(){ try { W._gcLeadsHub.open(id); } catch (e) {} }, 600);
}

/* ── events ── */
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var m = t.closest('[data-gcl-bidcoi]'); if (m) { e.preventDefault(); e.stopPropagation(); open(); return; }
  var b = t.closest('[data-coi]'); if (!b || !t.closest('[data-coi-box], #gc-bidcoi')) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-coi'), id = b.getAttribute('data-coi-id'), f = id ? draft(id) : null;
  if (a === 'pick') {
    var k = b.getAttribute('data-coi-k'), v = b.getAttribute('data-coi-v');
    if (v === 'both') { var l = find(id), d = l && detect(l); f.c.prime = 'bid'; arr(d && d.gcs).forEach(function(g){ f.c['gc:' + g.key] = 'bid'; }); f.both = true; }
    else { f.c[k] = v; f.both = false; }
    f.err = ''; repaint(id); return;
  }
  if (a === 'save') { b.disabled = true; decide(id); return; }
  if (a === 'edit') { f.edit = true; f.c = {}; f.err = ''; repaint(id); return; }
  if (a === 'cancel') { delete DR[id]; repaint(id); return; }
  if (a === 'seen') { b.disabled = true; seen(id); return; }
  if (a === 'smart') { f.o.smart = b.getAttribute('data-coi-v'); f.o.err = ''; repaint(id); return; }
  if (a === 'review') { b.disabled = true; review(id); return; }
  if (a === 'go') { if (D.getElementById('gc-bidcoi')) close(); goLead(id); return; }
  if (a === 'close') { close(); return; }
}, true);
D.addEventListener('input', function(e){
  var t = e.target; if (!t || !t.getAttribute) return; var id;
  if ((id = t.getAttribute('data-coi-why'))) draft(id).why = t.value;
  else if ((id = t.getAttribute('data-coi-onote'))) draft(id).o.note = t.value;
  else if ((id = t.getAttribute('data-coi-rnote'))) draft(id).o.relNote = t.value;
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute) return; var id = t.getAttribute('data-coi-rel'); if (!id) return;
  draft(id).o.rel[t.getAttribute('data-coi-k')] = t.value;
}, true);

/* ── Owners: ⚠ Conflicts (every decision and outcome over time) ── */
function all(){
  var seenIds = {}, out = [], pool = leads().concat(arr(W._crm && W._crm.leads));
  pool.forEach(function(l){
    if (!l || !l.id || seenIds[s(l.id)]) return; seenIds[s(l.id)] = 1;
    var d = null; try { d = deadL(l) ? null : detect(l); } catch (e) {}
    if (d && d.via) return;
    if (!d && l.bidCoi && lastDec(l.bidCoi)) d = { id: s(l.id), lead: l, name: s(l.name || l.title) || 'Bid', owner: s(lastDec(l.bidCoi).owner), gcs: arr(lastDec(l.bidCoi).gcs), works: [], live: false, rec: l.bidCoi, dec: lastDec(l.bidCoi), out: lastOut(l.bidCoi), result: resultOf(l), gone: deadL(l) };
    if (d) out.push(d);
  });
  return out.sort(function(a, b){ return s(b.dec ? b.dec.at : '9').localeCompare(s(a.dec ? a.dec.at : '9')); });
}
function count(){ try { return canSee() ? all().filter(function(d){ return d.live && !d.dec && !/^(won|lost|dead)$/i.test(s(d.lead.stage)); }).length : 0; } catch (e) { return 0; } }
function listHtml(){
  var L = all(), dec = L.filter(function(d){ return d.dec; }), pvg = dec.filter(function(d){ return d.dec.primeVsGc; }), outs = [];
  L.forEach(function(d){ arr(d.rec && d.rec.outcomes).forEach(function(o){ outs.push(o); }); });
  var up = outs.filter(function(o){ return o.smart === 'up'; }).length, dn = outs.filter(function(o){ return o.smart === 'down'; }).length;
  var h = '<div class="coi-sum">' + plural(L.filter(function(d){ return !d.dec && d.live; }).length, 'open conflict') + ' waiting on a choice · ' + plural(dec.length, 'decision') + ' (' + pvg.length + ' bid PRIME against our GC) · reviews: 👍 ' + up + ' · 👎 ' + dn + '</div>';
  if (!L.length) return h + '<div class="coi-m">No conflicts of interest found. 👍</div>';
  h += '<table class="coi-tbl"><thead><tr><th>Bid</th><th>Prime (owner)</th><th>Our GCs</th><th>Decision</th><th>Result</th><th>Smart?</th></tr></thead><tbody>';
  L.forEach(function(d){
    var o = d.out;
    h += '<tr><td><button type="button" class="coi-lk" data-coi="go" data-coi-id="' + esc(d.id) + '">' + esc(d.name) + '</button>' + (d.gone ? ' <span class="coi-m">(deleted — kept)</span>' : '') + '</td>'
      + '<td>' + esc(d.owner || '—') + '</td>'
      + '<td>' + esc(arr(d.dec ? d.dec.gcs : d.gcs).filter(function(g){ return g.works !== false; }).map(function(g){ return g.name + ' (' + gcSays(g) + ')'; }).join(' · ') || '—') + '</td>'
      + '<td>' + (d.dec ? esc(choiceTxt(d.dec)) + (d.dec.primeVsGc ? ' <span class="coi-tag">PRIME vs GC</span>' : '') + '<div class="coi-m">' + esc(d.dec.byTitle) + (d.dec.by ? ' · ' + esc(d.dec.by) : '') + ' · ' + esc(when(d.dec.at)) + '</div><div class="coi-why">' + esc(d.dec.why) + '</div>' + (arr(d.rec.decisions).length > 1 ? '<div class="coi-m">' + plural(arr(d.rec.decisions).length, 'decision') + ' in the log</div>' : '') : '<span class="coi-chip">⚠ not decided</span>') + '</td>'
      + '<td>' + esc(d.result || 'open') + '</td>'
      + '<td>' + (o ? (o.smart === 'up' ? '👍' : '👎') + ' <span class="coi-why">' + esc(o.note) + '</span>' + (arr(o.rel).length ? '<div class="coi-m">' + esc(arr(o.rel).map(function(r){ return r.name + ': ' + ({ better: 'better', same: 'no change', worse: 'hurt' }[r.effect] || r.effect); }).join(' · ')) + '</div>' : '') : '—') + '</td></tr>';
  });
  return h + '</tbody></table>';
}
function close(){ var o = D.getElementById('gc-bidcoi'); if (o) o.remove(); }
function open(){
  if (!isOwner()) { toast('⚠ Conflicts is for the Owners'); return null; }
  css(); close();
  var o = D.createElement('div'); o.id = 'gc-bidcoi'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Conflicts of interest');
  o.innerHTML = '<div class="box"><div class="hd"><h3>⚠ Conflicts of interest</h3><button type="button" data-coi="close" aria-label="Close">✕</button></div><div class="bd">' + listHtml() + '</div></div>';
  o.addEventListener('click', function(e){ if (e.target === o) close(); });
  D.body.appendChild(o);
  return o;
}
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && D.getElementById('gc-bidcoi')) { e.stopPropagation(); close(); } }, true);

/* ── Owners: an in-CRM To-Do when an estimator chose to bid PRIME against one of our GCs (until an Owner marks it seen) ── */
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){
  try {
    if (!isOwner()) return [];
    var t0 = new Date().toISOString().slice(0, 10), out = [];
    leads().forEach(function(l){
      var dd = l && l.bidCoi && lastDec(l.bidCoi);
      if (!dd || !dd.primeVsGc || dd.byTier !== 'est' || arr(dd.seen).length || deadL(l)) return;
      var id = s(l.id);
      out.push({ key: 'bidcoi:' + id + ':' + s(dd.id), thing: 'bidcoi|' + id, cat: 'leads', prio: 'high', due: t0, pid: '', vis: 'company', who: [],
        title: '⚠ Conflict of interest: ' + (s(dd.byTitle) || 'Estimator') + (dd.by ? ' ' + s(dd.by) : '') + ' chose to bid PRIME against ' + arr(dd.gcs).filter(function(g){ return g.works; }).map(function(g){ return g.name; }).join(', ') + ' — ' + s(l.name || l.title),
        sub: 'Why: ' + s(dd.why).slice(0, 160), act: { l: 'Open', f: function(){ goLead(id); } } });
    });
    return out;
  } catch (e) { warn(e); return []; }
});

function css(){
  if (D.getElementById('gc-bidcoi-css')) return;
  var st = D.createElement('style'); st.id = 'gc-bidcoi-css';
  st.textContent = [
    '.coi-chip{display:inline-flex;align-items:center;border-radius:999px;padding:1px 8px;margin:0 4px 2px 0;font:800 11px/18px Arial,sans-serif;white-space:nowrap;vertical-align:middle;background:#fef3c7;color:#92400e;border:1px solid #f59e0b}',
    '.coi-chip.done{background:#fffbeb;color:#78716c;border-color:#e7d9b0;font-weight:700}',
    '.coi-box{border:1px solid #f59e0b;border-left:5px solid #d97706;border-radius:10px;background:#fffbeb;padding:10px 12px;margin:8px 0;font:13px/1.45 Arial,sans-serif;color:#1f2937;overflow-wrap:anywhere}',
    '.coi-box.done{border-color:#e7d9b0;border-left-color:#d6a84f;background:#fffdf7}',
    '.coi-box h4{margin:0 0 6px;font-size:14px;color:#92400e}.coi-txt{margin:0 0 8px}.coi-h{font-weight:800;margin:6px 0 4px;color:#44403c}',
    '.coi-row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between;border-top:1px solid #f3e6c4;padding:6px 0}',
    '.coi-who{flex:1 1 200px;min-width:0}.coi-m{color:#6b7280;font-size:12px}.coi-why{color:#374151;font-size:12.5px;white-space:pre-wrap}',
    '.coi-bs{display:flex;gap:6px;flex-wrap:wrap}',
    '.coi-b{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:6px 10px;font:700 12.5px Arial,sans-serif;cursor:pointer;min-height:34px}',
    '.coi-b:hover{border-color:#a8a29e}.coi-b.pri{background:#b45309;border-color:#b45309;color:#fff}',
    '.coi-b.coi-bid.on{background:#dcfce7;border-color:#16a34a;color:#14532d}.coi-b.coi-no.on{background:#fee2e2;border-color:#dc2626;color:#7f1d1d}.coi-b.coi-both.on{background:#e0f2fe;border-color:#0284c7;color:#0c4a6e}',
    '.coi-lab{display:block;margin:8px 0 0;font-weight:700;font-size:12.5px;color:#44403c}.coi-lab textarea,.coi-lab input{display:block;width:100%;box-sizing:border-box;margin-top:3px;border:1px solid #d1d5db;border-radius:8px;padding:6px 8px;font:13px Arial,sans-serif}',
    '.coi-lab.coi-inl select{margin-left:6px;border:1px solid #d1d5db;border-radius:6px;padding:4px;font:13px Arial}',
    '.coi-err{color:#b91c1c;font-weight:700;margin-top:6px}.coi-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}',
    '.coi-dec{margin:4px 0}.coi-tag{display:inline-block;background:#fee2e2;color:#991b1b;border-radius:999px;padding:0 7px;font:700 11px/18px Arial}',
    '.coi-rev{border-top:1px dashed #e7d9b0;margin-top:8px;padding-top:6px}.coi-log{margin-top:8px}.coi-log summary{cursor:pointer;font-weight:700;color:#78716c}.coi-ev{border-top:1px solid #f3e6c4;padding:5px 0}',
    '#gc-bidcoi{position:fixed;inset:0;z-index:100160;background:rgba(17,17,17,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px;box-sizing:border-box;font:13px Arial,sans-serif;color:#1f2937}',
    '#gc-bidcoi .box{background:#fff;border-radius:12px;max-width:1100px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.3)}',
    '#gc-bidcoi .hd{display:flex;align-items:center;background:#b45309;color:#fff;padding:10px 14px;border-radius:12px 12px 0 0}#gc-bidcoi .hd h3{margin:0;flex:1;font-size:16px}',
    '#gc-bidcoi .hd button{background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;min-width:40px;min-height:40px}#gc-bidcoi .bd{padding:10px 14px 16px;overflow-x:auto}',
    '.coi-sum{font-weight:700;margin:0 0 8px}.coi-tbl{border-collapse:collapse;width:100%;min-width:720px}.coi-tbl th,.coi-tbl td{border-bottom:1px solid #eee;text-align:left;vertical-align:top;padding:6px}.coi-tbl th{font-size:12px;color:#6b7280}',
    '.coi-lk{background:none;border:0;padding:0;color:#b45309;font:700 13px Arial;cursor:pointer;text-align:left}',
    '.coi-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#292524;color:#fff;padding:10px 16px;border-radius:8px;font:14px Arial;z-index:2147483300;max-width:90vw}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
css();

W._gcBidCoi = { detect: function(l){ return detect(l); }, chip: chip, panel: panel, count: count, list: all, open: open, close: close, isOwner: isOwner, tier: tier, canSee: canSee,
  rel: function(name){ return relOf(name, {}); }, decide: decide, review: review, seen: seen, draft: draft, _idx: function(){ VER++; return build(); } };
try { console.log('[GC] ⚠ Conflict of interest on a bid — prime + one of our GCs (patch BIDCOI): window._gcBidCoi'); } catch (e) {}
})();
