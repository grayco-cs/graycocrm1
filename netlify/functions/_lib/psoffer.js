/* ==========================================================================
   _lib/psoffer.js — patch PSOFFER (owner 12/11): "subs never see internal numbers, EXCEPT when the owner deliberately chooses a sub to see
   a price for the job — that is GrayCo telling that sub 'this is what we'll pay'".

   💲 Offer a price to a sub (the CRM bid review / trade scope — an Owner / admin or an estimator ONLY):
     one trade · one sub (invited / bidding on that trade, or a ⭐ preferred sub for it) · an amount (default: OUR approved number for THAT
     trade only — the approved takeoff, else the price typed for our crews on the review; never a total, the target, GC, markup or anyone
     else's bid) · an optional note / terms → Preview → Confirm.
   The offer shows ONLY to that sub, ONLY on that trade (the sub's scope for it + their bid-site view of the job). They Accept / Counter /
   Decline on the bid site: Accept = their bid for that trade at that amount; Counter = their bid at their amount; Decline = recorded.
   Logged (who, amount, when), editable, withdrawable (archived, never purged — a withdrawn offer is gone from the sub's view).
   Nothing is sent by itself: "Notify them" (a person's click) uses the bid site's own notice path (a portal message to that sub + the
   ✅ Approvals e-mail queue) — the notice never carries the amount.

   SUB PAYLOADS ARE ALLOW-LISTED: subView() is the only shape a sub ever gets — the only money field is their own offer.amount (and their
   own answer's amount). Storage: sp_rows collection 'psoffer' (job_id = the bid job, user_id = the sub's portal id) — never on the job
   record, so no other sub / supplier / customer path can carry it.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ return s(v).replace(/\s+/g, ' ').slice(0, n || 200); }
function money(n){ const x = Math.round(+n * 100) / 100; return isFinite(x) && x > 0 && x < 1e9 ? x : null; }
function tmatch(a, b){ a = low(a).replace(/[^a-z0-9]+/g, ' ').trim(); b = low(b).replace(/[^a-z0-9]+/g, ' ').trim(); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); }
function optReq(p){ try { return require(p); } catch (e) { return null; } }   /* docname-core.js (patch DOCNAMES) when this build has it */
const KIND = 'psoffer';
const OPEN = 'open', LIVE = ['open', 'accepted', 'countered', 'declined'];
/* who may make / change / withdraw / notify an offer: an Owner / admin or an estimator (by role, never a name) */
function canOffer(who){ return !!(who && (who.admin || who.estimator)); }

/* the doc naming standard (docname-core.js gcDocName, type "Sub Scope", sub-named → the sub portal only); the same shape when that module
   is not on this build: "<PO> <Short job> - Sub Scope - <Company> - <YYYY-MM-DD>.pdf" */
function docName(job, company, day){
  job = obj(job); const d = /^\d{4}-\d{2}-\d{2}/.test(s(day)) ? s(day).slice(0, 10) : new Date().toISOString().slice(0, 10);
  try { const N = optReq('../../../docname-core.js'); const f = N.name || N.gcDocName; if (typeof f === 'function') { const n = f({ job: { autoPO: s(job.poNumber || job.po), name: s(job.title) }, type: 'Sub Scope', sub: s(company), date: d }); if (s(n)) return s(n); } } catch (e) {}
  const short = s(job.title).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').split(' ').slice(0, 3).join(' ');
  return [s(job.poNumber || job.po), short].filter(Boolean).join(' ') + ' - Sub Scope - ' + (s(company).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Sub') + ' - ' + d + '.pdf';
}

/* ── THE sub shape (allow-list) ── */
function subView(o){
  o = obj(o); if (LIVE.indexOf(s(o.status)) < 0 || s(o.archivedAt)) return null;
  const r = obj(o.response), out = { id: s(o.id), jobId: s(o.jobId), trade: s(o.trade), amount: money(o.amount), note: clip(o.note, 1000), at: s(o.at), status: s(o.status), docName: s(o.docName) };
  const lic = obj(o.lic || o.license);   /* idempotent: a view passed in again keeps its license */
  if (s(lic.state) || s(lic.number)) out.license = { state: s(lic.state), number: s(lic.number) };   /* GrayCo's license for the job's state (not money) */
  if (r.kind) out.response = { kind: s(r.kind), amount: r.kind === 'decline' ? null : money(r.amount), note: clip(r.note, 1000), at: s(r.at) };
  return out;
}
/* the offers ONE sub sees (their own, live) — rows of any jobs; grouped by job id */
function forSub(offers, userId){
  const out = {}; if (!s(userId)) return out;
  arr(offers).forEach(o => { if (!o || s(o.userId) !== s(userId)) return; const v = subView(o); if (!v) return; (out[v.jobId] = out[v.jobId] || []).push(v); });
  return out;
}
/* the sub's job view + their offers for that job (subportal.js loadKey 'jobs'); nothing for a job with none */
function attach(view, list){ const l = arr(list).map(subView).filter(Boolean); if (!l.length) { if (view) delete view.psOffers; return view; } return Object.assign({}, view, { psOffers: l }); }

/* the subs an offer may go to for a trade: invited / bidding on that trade (bid-hub audience), a bid on that trade, a ⭐ preferred sub of it */
function candidates(trade, ctx){
  ctx = obj(ctx); const out = {}, add = (x, how) => { const id = s(x.userId); if (!id || out[id]) return; out[id] = { userId: id, email: low(x.email), company: s(x.company || x.name) || low(x.email), name: s(x.name), how }; };
  arr(ctx.audience).forEach(a => { if (!a || (a.how !== 'invited' && a.how !== 'bid')) return; if (arr(a.trades).length && !arr(a.trades).some(t => tmatch(t, trade))) return; add(a, a.how === 'bid' ? 'bidding' : 'invited'); });
  arr(ctx.bids).forEach(b => { if (b && !b.withdrawn && tmatch(b.trade, trade) && s(b.userId)) add({ userId: b.userId, email: b.email || b.userEmail, company: b.company }, 'bidding'); });
  arr(ctx.preferred).forEach(p => { if (p && tmatch(p.trade, trade)) add(p, 'preferred'); });
  return Object.keys(out).map(k => out[k]);
}
/* the default amount: OUR approved number for THAT trade only (an approved takeoff total, else the price typed for our crews on the review) */
function defaultAmount(trade, tk, ours){
  const T = obj(tk && tk.trades), k = Object.keys(T).find(x => tmatch(x, trade)), e = k ? obj(T[k]) : null;
  if (e && e.approved && money(e.total) != null) return { amount: money(e.total), from: 'our approved takeoff for ' + trade };
  const O = obj(ours), ok = Object.keys(O).find(x => tmatch(x, trade));
  if (ok && money(O[ok]) != null) return { amount: money(O[ok]), from: 'our price for ' + trade + ' (typed on the review)' };
  return { amount: null, from: '' };
}

/* ── IO (injected; tests replace it) ── */
function SP(){ return require('../subportal.js')._hub; }
function HUB(){ return require('../bid-hub.js')._test; }
const _D = {
  now: () => Date.now(),
  uid: () => 'pso_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
  get: async id => { const r = await SP().getRow(KIND, s(id)); return r && r.data ? Object.assign({}, r.data) : null; },
  put: (o, by) => SP().upsertRows([{ collection: KIND, id: s(o.id), job_id: s(o.jobId), user_id: s(o.userId), data: o }], by || 'psoffer'),
  ofJob: async jobId => (await SP().listRows([SP().eq('collection', KIND), SP().eq('job_id', s(jobId))])).map(r => r.data).filter(Boolean),
  ofSub: async userId => (await SP().listRows([SP().eq('collection', KIND), SP().eq('user_id', s(userId))])).map(r => r.data).filter(Boolean),
  jobRow: async id => { const r = await SP().getRow('jobs', s(id)); return r && r.data ? Object.assign({}, r.data) : null; },
  audience: job => HUB().audience(job),
  bids: id => HUB().subBids(id),
  preferred: async () => {
    let crm = []; try { crm = await SP().crmSubs(); } catch (e) { crm = []; }
    const pref = crm.filter(c => c && c.flag === 'preferred' && s(c.email)); if (!pref.length) return [];
    const us = await SP().listRows([SP().eq('collection', 'users'), SP().inList('email', pref.map(c => low(c.email)).slice(0, 200))]).catch(() => []);
    const byE = {}; us.forEach(r => { const u = r && r.data; if (u && u.role === 'sub' && u.approved) byE[low(u.email)] = u; });
    return pref.filter(c => byE[low(c.email)]).map(c => ({ userId: s(byE[low(c.email)].id), email: low(c.email), company: s(c.company || c.name), name: s(c.name), trade: s(c.trade) }));
  },
  takeoff: id => require('./planscope-io.js')._D.takeoff(id),
  ours: async id => { try { const r = await require('./planscope-io.js').rowOf(id); return obj(obj(r.autoDraft).ours); } catch (e) { return {}; } },
  /* their bid for that trade (sp_rows 'bids' — the same row the bid site's own form saves) */
  putBid: (b, by) => SP().upsertRows([SP().rowFor('bids', b)], by),
  getBid: async id => { const r = await SP().getRow('bids', s(id)); return r && r.data ? r.data : null; },
  /* "Notify them": the bid site's notice path — a portal message to that ONE sub + the ✅ Approvals e-mail queue (never the amount) */
  notify: async (who, job, o) => {
    const at = new Date().toISOString(), id = 'bpo_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    const body = 'GrayCo sent you an offer for the ' + s(o.trade) + ' scope on ' + (s(job.title) || 'this job') + '. Open the job on the bid site to see it and Accept, Counter or Decline.';
    await SP().upsertRows([SP().rowFor('messages', { id, jobId: s(job.id), recipientSubId: s(o.userId), body, at, readBy: [], kind: 'update', postId: id,
      senderId: 'st_' + low(who.email).split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40), senderName: s(who.name) || 'GrayCo', senderCompany: 'GrayCo Construction Services', senderRole: 'admin' })], low(who.email));
    let mail = { status: 'portal only' };
    try { const q = HUB().queueNotice; if (typeof q === 'function') mail = await q(who, job, 'post', id, { body }, [{ email: low(o.email), lang: 'en' }]); } catch (e) { mail = { status: 'error', why: s(e && e.message) }; }
    return { at, message: id, mail };
  }
};

function logAdd(o, who, what, extra){ o.log = arr(o.log).concat([Object.assign({ at: new Date(_D.now()).toISOString(), by: s(who && (who.name || who.email)) || 'GrayCo', what }, extra || {})]).slice(-100); }

/* ── staff ── */
/* the offers on a job + who each trade may go to + the default amounts (the review's dialog) */
async function staffView(who, jobId, trades){
  if (!canOffer(who)) return { code: 403, error: 'Only an Owner / admin or an estimator offers a price to a sub.' };
  const job = await _D.jobRow(jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const [offers, aud, bids, pref, tk, ours] = await Promise.all([_D.ofJob(jobId).catch(() => []), _D.audience(job).catch(() => []), _D.bids(jobId).catch(() => []), _D.preferred().catch(() => []), _D.takeoff(jobId).catch(() => null), _D.ours(jobId).catch(() => ({}))]);
  const T = arr(trades).length ? arr(trades).map(s).filter(Boolean) : Array.from(new Set(arr(job.tradeScopes).map(x => s(x && x.trade)).filter(Boolean)));
  const per = {}; T.forEach(t => { per[t] = { candidates: candidates(t, { audience: aud, bids, preferred: pref }), dflt: defaultAmount(t, tk, ours) }; });
  return { ok: true, offers: offers.sort((a, b) => s(b.at).localeCompare(s(a.at))), trades: per };
}
/* create (no id) or edit (id) — b: { jobId, trade, userId, amount, note, id? } */
async function save(who, b){
  if (!canOffer(who)) return { code: 403, error: 'Only an Owner / admin or an estimator offers a price to a sub.' };
  const job = await _D.jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const amount = money(b.amount); if (amount == null) return { code: 400, error: 'Type the amount GrayCo will pay.' };
  const note = clip(b.note, 1000), at = new Date(_D.now()).toISOString();
  if (s(b.id)) {
    const o = await _D.get(b.id); if (!o || s(o.jobId) !== s(b.jobId)) return { code: 404, error: 'No such offer.' };
    if (o.status === 'withdrawn' || s(o.archivedAt)) return { code: 409, error: 'That offer was withdrawn — make a new one.' };
    if (o.status === 'accepted') return { code: 409, error: 'The sub accepted that offer — it is their bid now.' };
    const was = o.amount; Object.assign(o, { amount, note, status: OPEN, editedAt: at, editedBy: s(who.name || who.email) });
    if (o.response && o.response.kind) { o.responses = arr(o.responses).concat([o.response]).slice(-20); delete o.response; }
    logAdd(o, who, 'edited', { amount, was }); await _D.put(o, low(who.email)); return { ok: true, offer: o };
  }
  const trade = s(b.trade); if (!trade) return { code: 400, error: 'Which trade?' };
  const [aud, bids, pref] = await Promise.all([_D.audience(job).catch(() => []), _D.bids(job.id).catch(() => []), _D.preferred().catch(() => [])]);
  const c = candidates(trade, { audience: aud, bids, preferred: pref }).find(x => x.userId === s(b.userId));
  if (!c) return { code: 400, error: 'Pick a sub invited to / bidding on ' + trade + ', or a preferred sub for it.' };
  const live = (await _D.ofJob(job.id).catch(() => [])).find(o => o && s(o.userId) === c.userId && tmatch(o.trade, trade) && o.status !== 'withdrawn' && !s(o.archivedAt));
  if (live) return { code: 409, error: c.company + ' already has an offer for ' + trade + ' — edit or withdraw that one.', id: s(live.id) };
  const o = { id: _D.uid(), jobId: s(job.id), trade, userId: c.userId, email: c.email, company: c.company, how: c.how, amount, note, status: OPEN, at, by: s(who.name || who.email), byEmail: low(who.email), docName: docName(job, c.company, at) };
  try { const tx = require('./planscope.js').stateTax(job); o.lic = { state: s(tx.state), number: s(tx.license) }; } catch (e) {}   /* the license of the job's state on the sub's scope document (never a tax on the offer — it is what we pay the sub) */
  logAdd(o, who, 'offered', { amount }); await _D.put(o, low(who.email)); return { ok: true, offer: o };
}
async function withdraw(who, b){
  if (!canOffer(who)) return { code: 403, error: 'Only an Owner / admin or an estimator withdraws an offer.' };
  const o = await _D.get(b.id); if (!o || s(o.jobId) !== s(b.jobId)) return { code: 404, error: 'No such offer.' };
  if (o.status === 'withdrawn') return { ok: true, offer: o };
  const at = new Date(_D.now()).toISOString(); Object.assign(o, { status: 'withdrawn', archivedAt: at, archivedBy: s(who.name || who.email), statusBefore: o.status });
  logAdd(o, who, 'withdrawn'); await _D.put(o, low(who.email)); return { ok: true, offer: o };   /* archived, never purged */
}
async function notify(who, b){
  if (!canOffer(who)) return { code: 403, error: 'Only an Owner / admin or an estimator sends the offer notice.' };
  const o = await _D.get(b.id); if (!o || s(o.jobId) !== s(b.jobId) || o.status === 'withdrawn') return { code: 404, error: 'No such offer.' };
  const job = await _D.jobRow(o.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const r = await _D.notify(who, job, o);
  o.notified = arr(o.notified).concat([{ at: r.at, by: s(who.name || who.email), mail: s(obj(r.mail).status) }]).slice(-20); logAdd(o, who, 'notified');
  await _D.put(o, low(who.email)); return { ok: true, notice: r };
}

/* ── the sub: Accept / Counter / Decline — b: { id, kind, amount?, note? }; me = their portal profile ── */
async function respond(me, b){
  me = obj(me); const uid = s(me.id); if (!uid || me.role !== 'sub') return { code: 403, error: 'Subcontractors only.' };
  const o = await _D.get(b.id); if (!o || s(o.userId) !== uid || o.status === 'withdrawn' || s(o.archivedAt)) return { code: 404, error: 'That offer is no longer open.' };
  const kind = s(b.kind); if (['accept', 'counter', 'decline'].indexOf(kind) < 0) return { code: 400, error: 'Accept, counter or decline.' };
  if (o.status !== OPEN) return { code: 409, error: 'You already answered this offer. Message GrayCo to change it.' };
  const job = await _D.jobRow(o.jobId); if (!job || /^(archived|deleted|closed|cancell?ed)$/i.test(s(job.status))) return { code: 409, error: 'This job is no longer open.' };
  const at = new Date(_D.now()).toISOString(), note = clip(b.note, 1000);
  let amount = null;
  if (kind === 'accept') amount = money(o.amount);
  if (kind === 'counter') { amount = money(b.amount); if (amount == null) return { code: 400, error: 'Type your price.' }; }
  o.response = { kind, amount, note, at, by: s(me.name || me.email) };
  o.status = kind === 'accept' ? 'accepted' : kind === 'counter' ? 'countered' : 'declined';
  logAdd(o, { name: s(me.company || me.name) }, kind === 'accept' ? 'sub accepted' : kind === 'counter' ? 'sub countered' : 'sub declined', amount != null ? { amount } : {});
  /* their answer is their bid for that trade: Accept → at the offer's amount; Counter → at theirs (one bid row per offer, updated) */
  if (amount != null) {
    const id = 'bid_' + s(o.id), prev = await _D.getBid(id).catch(() => null);
    const bid = Object.assign({}, prev || {}, { id, jobId: s(o.jobId), userId: uid, userName: s(me.name), userCompany: s(me.company), userEmail: low(me.email), userPhone: s(me.phone),
      trade: s(o.trade), amount, scope: (kind === 'accept' ? 'Accepted GrayCo\'s offer for the ' : 'Counter-offer for the ') + s(o.trade) + ' scope.' + (note ? '\n' + note : ''), notes: note,
      via: 'offer', fromOffer: s(o.id), offerKind: kind, submittedAt: s(prev && prev.submittedAt) || at, updatedAt: at });
    await _D.putBid(bid, low(me.email)); o.bidId = id;
  }
  await _D.put(o, low(me.email));
  return { ok: true, offer: subView(o) };
}

module.exports = { _D, KIND, canOffer, docName, subView, forSub, attach, candidates, defaultAmount, staffView, save, withdraw, notify, respond };
