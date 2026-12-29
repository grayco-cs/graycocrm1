/* netlify/functions/_lib/dupes.js — patch NODUPES: the server side of the one duplicate guard (/dupes-core.js, the rules).

   1. CARDS. A "likely" duplicate (some strong keys agree, something differs) is never merged by itself: one ✅ Approvals card
      (kind dup_review, staff only, nothing is sent) "Possible duplicate <kind> — same <keys>, differs in <fields>" with
      🔗 Merge (approve) / ✋ Not a duplicate (don't approve). Fixed id per pair (appr_dup_<hash>): asked once.
        · the CRM page sends what it found at create time (portal approvals op 'queue', kind dup_review, pairs) → queue();
        · the nightly sweep (run) cards the rest — at most 20 a night, the most money first.
      ✋ Not a duplicate → remembered for that pair (gc_kv gc_dup_notdup), so it is never asked again (page or sweep).
      🔗 Merge → an approved change on gc_srv_apply (op dup_merge, _lib/srvapply.js): the CRM page merges through its own setters
      (the older record kept, the other archived "merged into <id>", links repointed) — the server never writes the big record
      lists an open CRM pushes whole.
   2. EXACT duplicates found by the nightly sweep go on gc_srv_apply as already-approved dup_merge changes (approvedBy "Duplicate
      guard — exact copy"): the next CRM page that has both records merges them. Money records only when every money field is
      identical (the rule in dupes-core.js). Nothing is ever deleted.
   3. SERVER CREATE PATHS use the same rules before they add a record: guardLead (website / LSA / missed-call / text / e-mail leads —
      website-intake.js fileLead), guardAdd (jobs made from photo projects — companycam-sync.js), photoDup (GrayCo Photos: a customer's
      portal photo, a photo a PM texted in — portal.js photoRecAdd).
   No customer, sub or supplier is ever contacted from here. */
'use strict';
const NOT_KEY = 'gc_dup_notdup';
const LOG_KEY = 'gc_dup_log';
const APPLY_KEY = 'gc_srv_apply';
const CAP = 20;
const WHO = 'Duplicate guard';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function G(){ return require('../../../dupes-core.js'); }

const D = {
  core: function(){ return require('../portal.js')._core; },
  now: function(){ return Date.now(); }
};
function handles(kind){ return s(kind) === 'dup_review'; }

/* the pairs a person said "Not a duplicate" to → { pairKey: 1 } */
async function notDup(){
  const out = {};
  try { const cur = await D.core().kvListRead(NOT_KEY); (cur ? cur.list : []).forEach(function(x){ if (s(x.pairKey)) out[s(x.pairKey)] = 1; }); } catch (e) {}
  return out;
}
function cardId(pairKey){ return 'appr_dup_' + G().h32(pairKey) + '_' + G().h32('x' + pairKey); }
function cardFor(p){
  const C = G(), kind = s(p.kind), a = p.a || {}, b = p.b || {};
  const keep = C.keeperOf(a, b), k = keep[0], d = keep[1];
  const la = s(a.line) || C.describe(kind, a), lb = s(b.line) || C.describe(kind, b);
  const title = s(p.title) || C.cardTitle({ kind: kind, same: p.same, differs: p.differs });
  const html = '<p><b>' + esc(title) + '</b></p><p>1. ' + esc(la) + '<br>2. ' + esc(lb) + '</p>' +
    '<p>🔗 Merge keeps the older one (' + esc(s(k.id)) + '), adds the other\'s notes, history and files to it, moves its links (payments, documents, schedule …) and archives it — nothing is deleted. ' +
    (C.MONEY_KIND[kind] ? 'Money records merge only when every amount is the same. ' : '') + '✋ Not a duplicate is remembered — this pair is never asked again.</p>' +
    '<p style="color:#55626F">Nothing is sent to anyone.</p>';
  return { id: cardId(p.pairKey), kind: 'dup_review', title: title.slice(0, 120), pid: s(p.pid || (kind === 'job' ? '' : (a.pid || b.pid || ''))), channel: 'crm', to: '', subject: title.slice(0, 200), html: html, attachments: [],
    priority: C.MONEY_KIND[kind] ? 'high' : 'normal',
    madeBy: { kind: 'automation', name: WHO, auto: 'dup_review' },
    meta: { by: 'automation@grayco-cs.com', server: true, officeTask: true, risk: 'medium', neverAuto: true,
      dup: { kind: kind, pairKey: s(p.pairKey), aId: s(a.id), bId: s(b.id), aLine: la.slice(0, 220), bLine: lb.slice(0, 220), listKey: s(p.listKey), same: p.same || [], differs: p.differs || [], money: p.money || 0 },
      apply: { op: 'dup_merge', target: s(d.id), pid: '', data: { kind: kind, listKey: s(p.listKey), keepId: s(k.id), dupId: s(d.id), pairKey: s(p.pairKey), why: 'approved: ' + title } } } };
}
/* one record's short form (what the page sends — never the whole record) */
function slim(kind, r){
  const C = G(), o = { id: s(r.id), line: s(r.line) || C.describe(kind, r) };
  ['createdAt', 'created', 'pid', 'projectId', 'jobId', 'amt', 'amount', 'total', 'contract'].forEach(function(k){ if (r[k] != null && s(r[k]) !== '') o[k] = r[k]; });
  return o;
}
/* owner 12/21: "it's either a duplicate or it's not" — one file (or photo) on two jobs is not: each job keeps its own, no card */
function twoJobs(kind, differs){ return require('./apprslim.js').twoJobsDup({ kind: 'dup_review', meta: { dup: { kind: s(kind), differs: arr0(differs).map(s) } } }); }
/* the CRM page → cards (portal.js approvals op 'queue', kind dup_review) */
async function queue(body, who, deps){
  const C = G(), Q = (deps && deps.queueApproval) || D.core().queueApproval;
  const pairs = arr(body && body.pairs).slice(0, 10), nd = await notDup(), out = { queued: 0, skipped: 0 };
  for (const p of pairs) {
    const kind = s(p.kind); if (kind === 'lead' /* patch LEADDUP: decided by the rule, never a card (an old open page still asks) */ || twoJobs(kind, p.differs)) { out.skipped++; continue; } if (!C.KIND_LISTS[kind] || !p.a || !p.b || !s(p.a.id) || !s(p.b.id)) { out.skipped++; continue; }
    const pk = C.pairKey(kind, p.a, p.b);
    if (nd[pk]) { out.skipped++; continue; }
    const card = cardFor({ kind: kind, a: slim(kind, p.a), b: slim(kind, p.b), same: arr0(p.same).map(s).slice(0, 8), differs: arr0(p.differs).map(s).slice(0, 8), pairKey: pk, listKey: s(p.listKey), money: +p.money || 0 });
    card.meta.by = s(who && who.email) || card.meta.by; card.meta.byName = s(who && who.name);
    if (await Q(card)) out.queued++;
  }
  return { status: 200, out: Object.assign({ ok: true, sent: false }, out) };
}
function arr0(v){ return Array.isArray(v) ? v : []; }
/* approved → the CRM page merges it (srvapply) */
async function onApproved(item, now){ return require('./srvapply.js').onApproved(item, now); }
/* ✋ Not a duplicate → remembered for the pair */
async function onRejected(item, me){
  const d = (item && item.meta && item.meta.dup) || {}; if (!s(d.pairKey)) return { ok: false };
  const rec = { pairKey: s(d.pairKey), kind: s(d.kind), a: s(d.aId), b: s(d.bId), by: s(me && (me.by || me.email)), at: new Date(D.now()).toISOString(), card: s(item.id) };
  const has = function(l){ return l.some(function(x){ return s(x.pairKey) === rec.pairKey; }); };
  const r = await D.core().kvListUpdate(NOT_KEY, function(l){ return has(l) ? null : { list: l.concat([rec]).slice(-5000), check: has }; });
  return { ok: !!(r && r.ok) };
}

/* ── server create paths ── */
/* a lead about to be filed: the same OPEN lead (dupes-core.js 3b: a bid by its project, a homeowner by phone / e-mail and address or person) → fold the
   touch onto it. → the lead it is, or null */
function guardLead(list, rec){
  const f = G().findDup('lead', rec, arr(list).filter(function(x){ return !x.dismissed && s(x.status) !== 'dismissed'; }), {});
  return f.outcome === 'exact' ? f.rec : null;
}
/* patch LEADDUP: something says they ARE two leads (another project, bid number, address, city) → fn(x) */
function leadApart(list, rec){
  let C, sh; try { C = G(); sh = C.sharedOf(arr(list)); } catch (e) { return function(){ return false; }; }
  return function(x){ try { return C.leadPair(x, rec, sh).apart === true; } catch (e) { return false; } };
}
/* every time the same person reaches us again (a call, an LSA message, a form …) the lead keeps the touch: leadExtra.touches */
function touch(x, rec, at, how){
  const ex = Object.assign({}, x.leadExtra || {}), touches = arr0(ex.touches).slice();
  if (!touches.length) touches.push({ at: s((x.leadExtra || {}).receivedAt || x.receivedAt || x.createdAt), how: s(x.websiteForm || x.sourceRef || x.source || 'first contact'), source: s(x.source), id: s(x.id), first: true });
  if (!touches.some(function(t){ return s(t.id) && s(t.id) === s(rec.id); })) touches.push({ at: at, how: s(how || rec.websiteForm || rec.sourceRef || rec.source || 'contact'), source: s(rec.source), said: s(rec.scope).slice(0, 300), id: s(rec.id) });
  ex.touches = touches.slice(-40); x.leadExtra = ex;
  return x;
}
function foldLead(x, rec, at, how){
  touch(x, rec, at, how);
  const ex = Object.assign({}, x.leadExtra || {}); ex.dupFolds = (+ex.dupFolds || 0) + 1; x.leadExtra = ex;
  x.notes = arr0(x.notes).concat(['🔁 Same person again (' + s(how || rec.websiteForm || rec.source || 'contact') + '), ' + at.slice(0, 16).replace('T', ' ') + ' UTC' + (s(rec.scope) ? ': ' + s(rec.scope).slice(0, 200) : '') + '. One lead — not a second one.']).slice(-60);
  const c = Object.assign({}, x.contact || {}), rc = rec.contact || {};
  ['phone', 'email', 'name'].forEach(function(k){ if (!s(c[k]) && s(rc[k])) c[k] = rc[k]; }); x.contact = c;
  ['address', 'city', 'state', 'zip'].forEach(function(k){ if (!s(x[k]) && s(rec[k])) x[k] = rec[k]; });
  x.mergedFrom = arr(x.mergedFrom).concat([{ id: s(rec.id), at: at, by: WHO, why: 'exact duplicate lead' }]).slice(-50);
  x.updatedAt = at;
  return x;
}
/* records about to be added to a list (a server sync): an exact copy of a live one is not added — its details go onto that one */
function guardAdd(kind, list, adds, opts){
  const C = G(), out = { add: [], fold: {}, merged: [] }, at = s(opts && opts.at) || new Date(D.now()).toISOString();
  const pool = arr(list).slice();
  arr(adds).forEach(function(r){
    const cur = pool.map(function(x){ return out.fold[s(x.id)] || x; });
    const f = C.findDup(kind, r, cur, opts || {});
    if (f.outcome === 'exact' && f.rec) {
      const m = C.merge(kind, f.rec, r, { by: s(opts && opts.by) || WHO, at: at, why: 'exact duplicate — same ' + f.same.join(', ') });
      if (m.ok) { out.fold[s(f.rec.id)] = m.kept; out.merged.push({ keepId: s(f.rec.id), dupId: s(r.id), same: f.same }); return; }
    }
    out.add.push(r); pool.push(r);
  });
  return out;
}
/* a GrayCo Photos record: the same contents (hash) on the same job is already there → that record */
function photoDup(list, rec){
  const f = G().findDup('photo', rec, arr(list), {});
  return f.outcome === 'exact' ? f.rec : null;
}

/* ── patch LEADDUP: the cards about leads that already wait ("Leads 181") ──
   Each pair is looked at again with today's rule (dupes-core.js 3b): surely the same → joined by itself like an exact copy; anything else → both
   stay. Either way the card is ARCHIVED with the reason (never deleted), the pair that is two leads is remembered, and nobody is told. An
   automatic join still waiting on gc_srv_apply that the rule no longer backs is closed too. Each list is written once, however many cards. */
const TIDY = 'GrayCo (tidy)';
function mergeRec(C, m, iso){
  const pk = C.pairKey(m.kind, m.keepId, m.dupId);
  return { id: 'apply_dupx_' + C.h32(pk) + '_' + C.h32('x' + pk), card: '', op: 'dup_merge', target: m.dupId, pid: '', status: 'approved', approvedBy: WHO + ' — exact copy (same ' + m.same.join(', ') + ')', approvedAt: iso, createdAt: iso,
    data: { kind: m.kind, listKey: m.listKey, dupListKey: m.dupListKey, keepId: m.keepId, dupId: m.dupId, pairKey: pk, why: 'exact duplicate — same ' + m.same.join(', '), auto: true } };
}
async function tidyLeads(opts){
  opts = opts || {};
  const C = G(), core = D.core(), iso = new Date(D.now()).toISOString(), AQ = core.AQ_KEY || 'gc_approval_queue', out = { ok: true, cards: 0, joined: 0, two: 0, unsure: 0, gone: 0, stopped: 0 };
  const isCard = function(x){ return !!x && x.status === 'waiting' && x.kind === 'dup_review' && s(((x.meta || {}).dup || {}).kind) === 'lead'; };
  const isWait = function(x){ return !!x && x.op === 'dup_merge' && x.status === 'approved' && s((x.data || {}).kind) === 'lead'; };
  const aq = await core.kvListRead(AQ), ap = await core.kvListRead(APPLY_KEY), cards = (aq ? aq.list : []).filter(isCard), waits = (ap ? ap.list : []).filter(isWait);
  if (!cards.length && !waits.length) return out;
  let leads = opts.leads; if (!leads) { try { leads = (await core.kvRead(['leads'])).leads; } catch (e) { leads = null; } }
  leads = arr(leads); if (!leads.length) return Object.assign(out, { ok: false, error: 'the leads could not be read' });
  const by = {}, nd = await notDup(), o = { shared: C.sharedOf(leads), notDup: nd }; leads.forEach(function(l){ by[s(l.id)] = l; });
  const look = function(x, y){
    const a = by[s(x)], b = by[s(y)]; if (!a || !b || !C.live(a) || !C.live(b)) return { v: 'gone' };
    if (C.leadSure(a, b, leads, o)) return { v: 'same', a: a, b: b, same: C.compare('lead', a, b, o).same };
    return { v: C.leadPair(a, b, o.shared).v === 'two' ? 'two' : 'maybe', a: a, b: b };
  };
  const why = {}, joins = [], remember = [];
  cards.forEach(function(x){
    const d = x.meta.dup, r = look(d.aId, d.bId); let w = 'Not a duplicate, closed by itself: two leads, both stay.';
    if (r.v === 'gone') { out.gone++; w = 'Closed by itself: only one of the two leads is still open.'; }
    else if (r.v === 'same') { const k = C.keeperOf(r.a, r.b); out.joined++; joins.push({ kind: 'lead', listKey: 'leads', dupListKey: 'leads', keepId: s(k[0].id), dupId: s(k[1].id), same: r.same }); w = 'The same lead: joined by itself (same ' + r.same.join(', ') + ').'; }
    else if (r.v === 'two') { out.two++; remember.push({ pairKey: C.pairKey('lead', d.aId, d.bId), kind: 'lead', a: s(d.aId), b: s(d.bId), by: TIDY, at: iso, card: s(x.id) }); }
    else { out.unsure++; w = 'Not a duplicate, closed by itself: not sure they are one lead, both stay.'; }
    why[s(x.id)] = w;
  });
  const stop = {}; waits.forEach(function(x){ const d = x.data || {}, auto = d.auto === true || s(x.approvedBy).indexOf(WHO) === 0, r = look(d.keepId, d.dupId); if (r.v === 'two' || (auto && r.v === 'maybe')) stop[s(x.id)] = 1; });
  /* 1. the joins (first: a card closes only when its join is on the list), and the joins that are not one */
  const recs = joins.map(function(m){ return mergeRec(C, m, iso); }), ids = {}; recs.forEach(function(x){ ids[x.id] = 1; });
  if (recs.length || Object.keys(stop).length) {
    let fresh = [];
    const r = await core.kvListUpdate(APPLY_KEY, function(l){
      const have = {}; let ch = false; out.stopped = 0; l.forEach(function(x){ have[s(x.id)] = 1; if (stop[s(x.id)] && isWait(x)) { x.status = 'done'; x.doneAt = iso; x.doneBy = TIDY; x.result = { ok: true, note: 'not the same lead: both stay' }; ch = true; out.stopped++; } });
      fresh = recs.filter(function(x){ const n = !have[x.id]; have[x.id] = 1; return n; }); if (!fresh.length && !ch) return null;
      let l2 = l.concat(fresh); if (l2.length > 500) { let over = l2.length - 500; l2 = l2.filter(function(x){ if (over > 0 && /^(done|failed)$/.test(s(x.status))) { over--; return false; } return true; }); }   /* a change that still waits is never pushed off the list */
      return { list: l2, check: function(l3){ return fresh.every(function(x){ return l3.some(function(y){ return s(y.id) === x.id; }); }); } };
    });
    if (r && r.ok === false) return Object.assign(out, { ok: false, error: 'the joins could not be recorded' });
    if (fresh.length) { try { await core.kvListUpdate(LOG_KEY, function(l){ return { list: l.concat(fresh.map(function(x){ return { at: iso, kind: 'lead', keepId: x.data.keepId, dupId: x.data.dupId, same: joins.filter(function(j){ return j.dupId === x.data.dupId && j.keepId === x.data.keepId; })[0].same, by: WHO }; })).slice(-1000) }; }); } catch (e) {} }
  }
  /* 2. the pairs that are two leads */
  if (remember.length) await core.kvListUpdate(NOT_KEY, function(l){ const have = {}; l.forEach(function(x){ have[s(x.pairKey)] = 1; }); const add = remember.filter(function(x){ const n = !have[x.pairKey]; have[x.pairKey] = 1; return n; }); return add.length ? { list: l.concat(add).slice(-5000), check: function(){ return true; } } : null; });
  /* 3. the cards */
  if (cards.length) {
    const mine = function(y){ return isCard(y) && !!why[s(y.id)]; };
    const r = await core.kvListUpdate(AQ, function(l){ out.cards = l.filter(mine).length; if (!out.cards) return null;
      l.forEach(function(y){ if (!mine(y)) return; y.status = 'archived'; y.archivedAt = iso; y.archivedBy = TIDY; y.why = why[s(y.id)]; y.updatedAt = iso; });
      return { list: l, check: function(l2){ return !l2.some(mine); } }; });
    if (r && r.ok === false) out.ok = false;
  }
  return out;
}

/* ── the nightly sweep (dupes-scheduled.js) ── */
async function run(opts){
  opts = opts || {};
  const C = G(), core = D.core(), now = D.now(), iso = new Date(now).toISOString(), res = { at: iso, merges: 0, cards: 0, skipped: 0 };
  const data = Object.assign({}, await core.crmData(true));
  try { Object.assign(data, await core.kvRead(['expenses', 'gc_supplier_pos', 'projectPayments'])); } catch (e) {}
  try { res.leads = await tidyLeads({ leads: data.leads }); } catch (e) { res.leads = { ok: false, error: s(e && e.message || e).slice(0, 120) }; }   /* patch LEADDUP */
  const nd = await notDup();
  const aq = await core.kvListRead(core.AQ_KEY || 'gc_approval_queue'), carded = {};
  (aq ? aq.list : []).forEach(function(x){ const d = x && x.meta && x.meta.dup; if (d && s(d.pairKey)) carded[s(d.pairKey)] = 1; });
  const sw = C.sweep(data, { notDup: nd, carded: carded, cap: opts.cap == null ? CAP : opts.cap });
  /* exact → already-approved merges for the CRM page (each pair once: a fixed id) */
  if (sw.merges.length) {
    const recs = sw.merges.slice(0, 200).map(function(m){ return mergeRec(C, m, iso); });
    const r = await core.kvListUpdate(APPLY_KEY, function(l){
      const have = {}; l.forEach(function(x){ have[s(x.id)] = 1; });
      const add = recs.filter(function(x){ return !have[x.id]; }); res.merges = add.length;
      return add.length ? { list: l.concat(add).slice(-500), check: function(l2){ return add.every(function(x){ return l2.some(function(y){ return s(y.id) === x.id; }); }); } } : null;
    });
    if (!r || !r.ok) res.mergeError = s(r && r.error) || 'could not record';
    try { await core.kvListUpdate(LOG_KEY, function(l){ return { list: l.concat(sw.merges.slice(0, 200).map(function(m){ return { at: iso, kind: m.kind, keepId: m.keepId, dupId: m.dupId, same: m.same, by: WHO }; })).slice(-1000) }; }); } catch (e) {}
  }
  for (const p of sw.cards) {
    if (twoJobs(p.kind, p.differs)) { res.skipped++; continue; }
    const card = cardFor({ kind: p.kind, a: slim(p.kind, p.a), b: slim(p.kind, p.b), same: p.same, differs: p.differs, pairKey: p.pairKey, listKey: p.listKey, money: p.money, title: p.title });
    if (await core.queueApproval(card)) res.cards++; else res.skipped++;
  }
  res.moreCards = sw.moreCards;
  return res;
}

module.exports = { handles, queue, onApproved, onRejected, notDup, cardFor, cardId, guardLead, leadApart, tidyLeads, foldLead, touch, guardAdd, photoDup, run, D, NOT_KEY, LOG_KEY, CAP };
