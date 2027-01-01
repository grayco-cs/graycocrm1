/* ============================================================================
   GrayCo — THE INVITE LIST WAITS FOR AN ADMIN.   netlify/functions/_lib/inviteok.js   (patch SUBSORT)

   Owner 12/28: a priority 10 bid "can invite matching subs but i have to approve that".
   A 10 that posted by itself (./bidready.js), 🌐 public, with plans → ONE card in Approvals for the Admins: the job, its trades, per trade the
   subs that fit (./subsort.js) with a tick each. "Send invites" → the ordinary invite (bid-hub op invite) with everything it already checks:
   one invite per sub per job, the night and the weekend, blocked / do not use / e-mail off / not approved. "Not now" → the card is gone;
   the list can still be opened from the job on the Bid portal tab. Nothing here goes out without that tap.
   gc_portal_invok = { v, cards: { <bid job id>: { state: open | sending | sent | no | none | gone, at, title, due, leadId, n, fit, trades, unsorted, … } } }.
   A job has one card for good: new plans, a second run or a second Admin never make another. The plans are taken off, or it is no 10 any more
   (a 9 is invited by hand, as always) → the card goes; it is the same one that comes back when that is put right. No name or address of a sub is kept in it.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_portal_invok', SEND_MAX = 60, STUCK_MS = 10 * 60e3, AGAIN_MS = 60 * 60e3, NEW_PER_RUN = 3;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function BR(){ return require('./bidready.js'); }
function PUB(){ return require('./planspub.js'); }
function SS(){ return require('./subsort.js'); }
const _D = { now: () => BR()._D.now(), get: k => BR()._D.get(k), cas: (k, f) => BR()._D.cas(k, f), flags: () => BR().flags(), hub: () => BR()._D.hub(), dir: () => SS().load(), fit: (job, dir) => SS().forJob(job, dir), person: fn => { const CQ = require('./custquiet.js'); return CQ.byPerson(() => CQ.massBox(fn)); },   /* the same limit as any staff click: the rest wait on their own Approvals card */
  hold: async () => { try { const SN = require('./subnotify.js'), set = await SN.settings(), t = SN._D.now(), held = (SN.quiet(t, set) || SN.wkend('bid_invite', t)) && s(process.env.SUB_BID_HOLD_OFF) !== '1'; return held ? new Date(SN.nextFor('bid_invite', t, set)).toISOString() : ''; } catch (e) { return ''; } } };
function iso(ms){ return new Date(ms).toISOString(); }
function tms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function past(j){ const d = s(j && j.bidDueDate).slice(0, 10); return !!d && d < BR().ct(_D.now()).day; }
/* a job a 10 put on by itself, that subs can see now */
function on(j){ return !!(j && obj(j.auto10).at && PUB().isPub(j) && require('./adminpost.js').onPortal(j) && !/^(closed|won|lost|awarded)$/i.test(s(j.status)) && !past(j)); }
/* o = { leads, keep } as the run read them: false = its lead is there and is not a 10 now */
function ten(j, o){ if (!o || !arr(o.leads).length || !s(j && j.crmLeadId)) return true; const P = require('./prio10.js'), l = P.findLead(o.leads, s(j.crmLeadId)); return !l || P.prioOf(l, o.keep, s(j.crmLeadId)).v === 10; }
function first(){ try { const CQ = require('./custquiet.js'); return s(process.env.MASS_GUARD_OFF) === '1' ? 0 : +CQ.MASS.person[0] || 0; } catch (e) { return 0; } }   /* how many go out right away; the rest wait on their own card */
const NO_PLANS = 'Add the plans first. An invite without plans gets no bids.';
async function away(id, st){ return setCard(id, x => x && x.state === (st || 'open') ? Object.assign(x, { state: 'gone', goneAt: iso(_D.now()) }) : null); }
async function jobOf(id){ const r = s(id) ? await _D.hub().getRow('jobs', s(id)) : null; return r && r.data ? r.data : null; }
async function cards(){ return obj(obj(await _D.get(KEY)).cards); }
async function setCard(id, f){ let r = null; await _D.cas(KEY, v => { v = obj(v); v.v = 1; v.cards = obj(v.cards); const c = v.cards[id] ? Object.assign({}, v.cards[id]) : null; r = null; const n = f(c); if (!n) return undefined; v.cards[id] = r = n; return v; }); return r; }
function sum(j, m){ return { title: s(j.title).slice(0, 160), due: s(j.bidDueDate).slice(0, 10), leadId: s(j.crmLeadId), n: m.n, fit: m.fit, trades: m.trades.map(t => t.label).slice(0, 12), unsorted: m.unsorted, seenAt: iso(_D.now()) }; }

/* the card for ONE job, once. → { n (ticked), fit } | null (not now) */
async function make(jobId, o){
  o = obj(o); const id = s(jobId), old = (await cards())[id]; if (old && !/^(none|gone)$/.test(s(old.state))) return null;
  const j = o.job || await jobOf(id); if (!on(j) || !ten(j, o)) return null; if (!o.plansOk && (await PUB().check(j)).state !== 'ok') return null;
  const m = await _D.fit(j, o.dir), now = iso(_D.now()); let mine = false;
  const c = await setCard(id, x => { mine = false; if (x && !/^(none|gone)$/.test(s(x.state))) return null; mine = true; return Object.assign({ at: now }, x || {}, sum(j, m), { state: m.fit || m.unsorted ? 'open' : 'none' }); });
  return mine && c && c.state === 'open' ? { n: m.n, fit: m.fit } : null;
}
/* bid-alerts.js, with every run: what a cut-off run left, numbers an hour old, jobs that are over. o.jobs = the bid jobs as read */
async function sweep(o){
  const now = _D.now(), C = await cards(), out = { made: 0, gone: 0 }, by = {}, F = await _D.flags().catch(() => ({})), none = id => obj(F[id]).state === 'none', fits = j => on(j) && ten(j, o) && !none(s(j.id)); let dir = o.dir || null, k = 0; const D = async () => dir || (dir = await _D.dir()); arr(o.jobs).forEach(j => { if (j && s(j.id)) by[s(j.id)] = j; });
  for (const id of Object.keys(C)) { const c = C[id]; if (c.state === 'sending' && now - tms(c.claimAt) > STUCK_MS) await setCard(id, x => x && x.state === 'sending' && x.claim === c.claim ? Object.assign(x, { state: 'open' }) : null); else if (c.state === 'open' && !(by[id] && fits(by[id])) && !(!(by[id] && on(by[id])) && fits(await jobOf(id)))) { await away(id); out.gone++; } }
  for (const id of Object.keys(by)) { const j = by[id], c = C[id]; if (!fits(j) || (c && !/^(none|gone|open)$/.test(s(c.state)))) continue; if (c && c.state !== 'gone' && now - tms(c.seenAt) < AGAIN_MS) continue; if (k >= NEW_PER_RUN || (o.end && _D.now() > o.end)) break; k++;
    if (c && c.state === 'open') { const m = await _D.fit(j, await D()); await setCard(id, x => x && x.state === 'open' ? Object.assign(x, sum(j, m)) : null); } else if (await make(id, { job: j, dir: await D(), leads: o.leads, keep: o.keep })) out.made++; }
  return out;
}
/* what the Admins' page lists: numbers only, no sub */
async function list(){ const C = await cards(); return Object.keys(C).filter(id => /^(open|sending)$/.test(s(C[id].state))).map(id => { const c = C[id]; return { jobId: id, title: s(c.title), due: s(c.due), n: +c.n || 0, fit: +c.fit || 0, trades: arr(c.trades), unsorted: +c.unsorted || 0, at: s(c.at) }; }).sort((a, b) => s(a.due || '9').localeCompare(s(b.due || '9'))); }
async function states(){ const C = await cards(), o = {}; Object.keys(C).forEach(id => { o[id] = { s: s(C[id].state), n: +C[id].n || 0, fit: +C[id].fit || 0, sent: +C[id].sentN || 0 }; }); return o; }
const NO = { code: 403, error: 'Only an Owner or Admin sends these invites.' };
/* the card opened: the subs as they are now */
async function open(who, jobId){
  if (!(await BR().isAdmin(who))) return NO; const id = s(jobId), c = (await cards())[id], j = await jobOf(id); if (!j) return { code: 404, error: 'That job is not on the bid portal.' };
  if (c && c.state === 'sent') return { ok: true, jobId: id, title: s(j.title), sent: { at: s(c.sentAt), by: s(c.sentName), n: +c.sentN || 0, wait: +c.waitN || 0 } };
  if (!on(j)) return { code: 409, error: 'This job is not open to subs now, so there is nobody to invite.' };
  if ((await PUB().check(j)).state === 'none') { await away(id); return { code: 409, error: NO_PLANS }; }
  const m = await _D.fit(j); return { ok: true, jobId: id, title: s(j.title), first: first(), due: s(j.bidDueDate).slice(0, 10), place: m.place, trades: m.trades, unknown: m.unknown, left: m.left, unsorted: m.unsorted, n: m.n, fit: m.fit, sendsAt: await _D.hold(), max: SEND_MAX };
}
/* "Send invites": b.picks = { <trade id>: [e-mails] }. Only somebody the list shows right now, each once, with that sub's own trades */
async function send(who, b, ctx){
  if (!(await BR().isAdmin(who))) return NO; const id = s(b && b.jobId), j = await jobOf(id); if (!on(j)) return { code: 409, error: 'This job is not open to subs now. Nothing was sent.' };
  const p = await PUB().check(j); if (p.state !== 'ok') return { code: 409, error: p.state === 'none' ? NO_PLANS : PUB().MSG_BUSY };
  const m = await _D.fit(j), picks = obj(b.picks), by = {}; m.trades.forEach(t => { const w = arr(picks[t.id]).map(low); t.rows.forEach(r => { if (w.indexOf(r.email) > -1) (by[r.email] = by[r.email] || []).push(t.label); }); });
  const emails = Object.keys(by); const was = (await cards())[id]; if (was && was.state === 'sent') return { ok: true, already: true, invited: 0 }; if (!emails.length) return { code: 400, error: 'Nobody is ticked.' }; if (emails.length > SEND_MAX) return { code: 400, error: 'At most ' + SEND_MAX + ' at once. Untick some.' };
  const claim = crypto.randomBytes(6).toString('hex'), mine = await setCard(id, x => { if (x && !/^(open|no|none|gone)$/.test(s(x.state))) return null; return Object.assign({ at: iso(_D.now()) }, x || {}, sum(j, m), { state: 'sending', claim, claimAt: iso(_D.now()) }); });
  if (!mine || mine.claim !== claim) return { ok: true, already: true, invited: 0 };   /* the other tap has it */
  const back = why => setCard(id, x => x && x.claim === claim ? Object.assign(x, { state: 'open', error: s(why).slice(0, 200) }) : null); let r = null, held = 0;
  try { const w = await _D.person(() => ctx.invite(Object.assign({}, who, { ok: true, admin: true, canInvite: true, canInviteSubs: true }), { jobId: id, emails, tradesBy: by, tradeNames: m.trades.map(t => t.label) })); r = w && w.result; held = +(w && w.held) || 0; } catch (e) { await back(e && e.message); return { code: 503, error: 'The invites did not go out. Try again.' }; }
  if (!r || r.code) { await back(r && r.error); return r || { code: 503, error: 'The invites did not go out. Try again.' }; }
  await setCard(id, x => x && x.claim === claim ? Object.assign(x, { state: 'sent', sentAt: iso(_D.now()), sentBy: low(who.email), sentName: s(who.name) || low(who.email), sentN: Math.max(0, (+r.invited || 0) - held), waitN: held }) : null);
  return { ok: true, invited: Math.max(0, (+r.invited || 0) - held), queued: +r.queued || 0, mailed: +r.mailed || 0, held, sendsAt: s(r.sendsAt) };
}
async function notNow(who, jobId){ if (!(await BR().isAdmin(who))) return NO; const c = await setCard(s(jobId), x => x && x.state === 'open' ? Object.assign(x, { state: 'no', noAt: iso(_D.now()), noBy: low(who.email) }) : null); return { ok: true, gone: !!c }; }
module.exports = { KEY, make, sweep, list, states, open, send, notNow, on, _D };
