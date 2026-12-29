/* netlify/functions/_lib/postcal.js — patch POSTCAL: the post calendar's server side (Marketing → Content calendar).

   Owner (12/23): "add drag drop in the calendar for it to post. i need data to post at the correct times". "if we press approve it'll post for us".

   * An admin's or the office's drop IS the approval: the post becomes "approved" with that person's name, and the existing 15-minute job
     (_lib/mkt.js runDue) posts it at its time, once, in data-entry mode too (a person approved it).
   * The Marketing Manager's drop goes on ✅ Approvals as before and posts only after a yes. So does any change he makes to an approved post.
   * The time: for each network the best hour of that weekday — from our own posts' likes / comments / clicks when there are enough, else from
     when people contact us (_lib/mkttrends.js bestPostTimes), else the usual best time below. The person can type another one.
     Two posts are never closer than 3 hours: an automatic time moves to the nearest open one; a typed one is refused with the nearest open time.
   * Every drop, move and take-off can be undone by the person who made it, for 30 minutes.
   * Called by mkt.js ops cal_view / cal_drop / cal_off / cal_undo / cal_edit / cal_pics. Nothing here posts anything.

   USUAL BEST TIMES (Central). There is no public study for home-service companies alone, so these are where the big general ones agree:
   - Sprout Social, "Best times to post on social media" (31 Mar 2026): Facebook Mon 12–1 PM, Tue–Wed 12–8 PM, Thu 12–2 PM; Instagram Mon 2–4 PM,
     Tue 1–7 PM, Wed 12–9 PM, Thu 12–2 PM; weekends weakest, Sunday last.  https://sproutsocial.com/insights/best-times-to-post-on-social-media/
   - Buffer, "The best time to post on social media in 2026" (25 Mar 2026): Facebook weekdays 8 AM–noon, Wed and Thu best, Saturday quietest;
     Instagram Wed and Thu best, Friday weakest.  https://buffer.com/resources/best-time-to-post-social-media/
   - Google Business: Google publishes nothing; scheduling tools' own numbers say weekday mornings, 8–11 AM.
     https://socialk.it/en/best-time-to-post/google-business · https://recurpost.com/schedule-google-business-profile-posts/best-time-to-post-on-google-business-profile/ */
'use strict';
const C = require('./mkt-content.js'), SC = require('./soc-content.js'), DP = require('./dailypost.js');
/*            Sun   Mon   Tue   Wed   Thu   Fri   Sat   (hours, Central) */
const USUAL = {
  facebook:  [12,   12,   12,   12,   12,   11,   10],
  instagram: [12,   14,   13,   13,   12,   12,   11],
  gbp:       [10,    9,    9,    9,    9,    9,   10]
};
const FIRST = 7 * 60, LASTM = 20 * 60, GAP = 3 * 36e5, STEP = 15, UNDO_MS = 30 * 60e3;
const MIN_POSTS = 12, MIN_HOUR = 3;   /* "enough" of our own: 12 posts with numbers on that network, and two hours with 3 or more posts each */
const NETL = { facebook: 'Facebook', instagram: 'Instagram', gbp: 'Google' };
const LIVE = /^(waiting|approved|paused|posting|posted)$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function M(){ return require('./mkt.js'); }
function MP(){ return require('./mktplan.js'); }
function core(){ return require('../portal.js')._core; }
let nowFn = function(){ return Date.now(); };
function iso(ms){ return new Date(ms).toISOString(); }
function ms(v){ return Date.parse(s(v)) || 0; }
function at(day, min){ const q = day.split('-').map(Number); return C.ctToMs(q[0], q[1], q[2], Math.floor(min / 60), min % 60); }
function clock(t){ const p = C.ctParts(t); return (p.h % 12 || 12) + ':' + ('0' + p.mi).slice(-2) + (p.h < 12 ? ' AM' : ' PM'); }
function weekday(day){ return new Date(day + 'T12:00:00Z').getUTCDay(); }

/* ── which posts a person may drag: the daily drafts and single posts. A holiday post stays on its day; a week / monthly plan has its own approval. ── */
function movable(p){ return !!p && !p.holiday && !s(p.socWeek) && !s(p.fromPlan) && !/^(mp_|hol_)/.test(s(p.id)); }

/* ── the times a post goes out: one per network (netAt), or its one time ── */
function timesOf(p){
  const r = p.results || {}, done = Object.keys(r).filter(function(n){ return r[n] && r[n].ok; }).map(function(n){ return ms(r[n].at); }).filter(Boolean);
  if (s(p.status) === 'posted') return done.length ? done : [ms(p.postedAt)].filter(Boolean);
  const n = netAt(p); if (n) return done.concat(Object.keys(n).map(function(k){ return ms(n[k]); })).filter(Boolean);
  return [ms(p.scheduleAt)].filter(Boolean);
}
/* the per-network times count only while they still belong to the post's time (someone changed the time elsewhere → that one time) */
function netAt(p){ const n = p && p.netAt; if (!n || typeof n !== 'object' || !Object.keys(n).length || !s(p.scheduleAt)) return null; const lo = Math.min.apply(null, Object.keys(n).map(function(k){ return ms(n[k]); })); return lo === ms(p.scheduleAt) ? n : null; }
function busyTimes(posts, exceptId){ let out = []; arr(posts).forEach(function(p){ if (p && s(p.id) !== exceptId && LIVE.test(s(p.status))) out = out.concat(timesOf(p)); }); return out; }

/* ── the best hour ── */
function score(x){ return (+x.likes || 0) + 2 * (+x.comments || 0) + 3 * (+x.shares || 0) + 2 * (+x.clicks || 0) + (+x.reach || 0) / 50; }
/* our own numbers: { facebook: { wk: { h, n }, we: { h, n } }, … } — only what there is enough of */
function ownBest(posts){
  const by = {};
  arr(posts).forEach(function(p){ if (!p || s(p.status) !== 'posted' || !p.insights) return; const r = p.results || {};
    Object.keys(r).forEach(function(n){ const i = p.insights[n], t = r[n] && r[n].ok ? ms(r[n].at) || ms(p.postedAt) : 0; if (!i || !t) return; const q = C.ctParts(t), wd = new Date(Date.UTC(q.y, q.mo - 1, q.d)).getUTCDay(); (by[n] = by[n] || []).push({ h: q.h, we: wd === 0 || wd === 6, v: score(i) }); }); });
  const out = {}, best = function(l){ if (l.length < MIN_POSTS) return null; const g = {}; l.forEach(function(x){ (g[x.h] = g[x.h] || []).push(x.v); });
    const c = Object.keys(g).filter(function(h){ return g[h].length >= MIN_HOUR; }).map(function(h){ return { h: +h, n: l.length, v: g[h].reduce(function(a, b){ return a + b; }, 0) / g[h].length }; }); if (c.length < 2) return null; c.sort(function(a, b){ return b.v - a.v || a.h - b.h; }); return c[0].v > 0 ? c[0] : null; };
  Object.keys(by).forEach(function(n){ out[n] = { wk: best(by[n].filter(function(x){ return !x.we; })), we: best(by[n].filter(function(x){ return x.we; })), all: best(by[n]) }; });
  return out;
}
/* → { h, why } why: own | leads | usual */
function bestHour(net, day, own, trend){
  const wd = weekday(day), o = own[net] || {}, b = (wd === 0 || wd === 6 ? o.we : o.wk) || o.all;
  if (b) return { h: b.h, why: 'own' };
  if (trend && trend.on !== false && trend.days && trend.days[wd] != null) return { h: +trend.days[wd], why: 'leads' };
  return { h: (USUAL[net] || USUAL.facebook)[wd], why: 'usual' };
}
/* the free minute of the day nearest to the wish (3 hours from every other post, still ahead) — null: none left */
function openNear(day, wish, busy, now){
  let best = null;
  for (let m = FIRST; m <= LASTM; m += STEP) { const t = at(day, m); if (t < now + 5 * 60e3) continue; if (busy.some(function(b){ return Math.abs(b - t) < GAP; })) continue; if (best == null || Math.abs(m - wish) < Math.abs(best - wish)) best = m; }
  return best;
}
/* → { ok, scheduleAt, netAt, whyAt } or { ok: false, error, open } */
function slot(o){
  const day = s(o.day), now = o.now, busy = busyTimes(o.posts, s(o.id)), nets = arr(o.networks).length ? arr(o.networks) : ['facebook'], own = ownBest(o.posts), n = {}, why = {};
  if (s(o.time)) {
    const q = /^(\d{1,2}):(\d\d)$/.exec(s(o.time)); if (!q || +q[1] > 23 || +q[2] > 59) return { ok: false, error: 'That time does not look right.' };
    const m = +q[1] * 60 + +q[2], t = at(day, m); if (t < now) return { ok: false, error: 'That time has already passed.' };
    const near = busy.filter(function(b){ return Math.abs(b - t) < GAP; }).sort(function(a, b){ return Math.abs(a - t) - Math.abs(b - t); })[0];
    if (near) { const op = openNear(day, m, busy, now); return { ok: false, error: 'Another post goes out at ' + clock(near) + ', and posts stay 3 hours apart.' + (op != null ? ' ' + clock(at(day, op)) + ' is open.' : ' That day is full.'), open: op == null ? '' : ('0' + Math.floor(op / 60)).slice(-2) + ':' + ('0' + op % 60).slice(-2) }; }
    nets.forEach(function(k){ n[k] = iso(t); why[k] = 'typed'; }); return { ok: true, scheduleAt: iso(t), netAt: n, whyAt: why };
  }
  let lo = 0;
  for (const k of nets) {
    const b = bestHour(k, day, own, o.trend), m = openNear(day, b.h * 60, busy, now);
    if (m == null) return { ok: false, full: true, error: day === DP.dayOf(now) ? 'No open time left today. Pick another day.' : 'That day is full: posts stay 3 hours apart. Pick another day.' };
    const t = at(day, m); n[k] = iso(t); why[k] = m === b.h * 60 ? b.why : 'moved'; if (!lo || t < lo) lo = t;
  }
  return { ok: true, scheduleAt: iso(lo), netAt: n, whyAt: why };
}
const WHY = { own: 'when our posts did best', leads: 'when people contact us most', usual: 'usual best time until we have our own numbers', typed: 'the time you picked', moved: 'nearest open time, 3 hours from the next post' };

/* ── undo ── */
const KEEP = ['status', 'scheduleAt', 'netAt', 'whyAt', 'approvedBy', 'approvedEmail', 'approvedAt', 'apprId', 'cal', 'needsManual', 'lastError', 'reason'];
function content(p){ return JSON.stringify([s(p.caption), s(p.photoRef), arr(p.photoRefs), s(p.videoRef), arr(p.networks), p.versions || null]); }
function snap(p, who, now){ const x = {}; KEEP.forEach(function(k){ x[k] = p[k] === undefined ? null : p[k]; }); return { at: iso(now), by: low(who.email), was: x, sig: require('crypto').createHash('sha256').update(content(p)).digest('hex').slice(0, 20) }; }

/* a card on ✅ Approvals that no longer counts leaves the list (kept, with the reason) */
async function closeCard(id, how, who, why){
  if (!s(id) || /^(edited:|plan:)/.test(s(id))) return;
  const t = iso(nowFn());
  await core().kvListUpdate('gc_approval_queue', function(l){ let n = 0; arr(l).forEach(function(x){ if (!x || s(x.id) !== s(id) || x.status !== 'waiting') return; n++; x.updatedAt = t; x.note = why;
    if (how === 'sent') { x.status = 'sent'; x.sentAt = t; x.sentBy = s(who.name) || s(who.email); x.approvals = arr(x.approvals).concat([{ by: s(who.name) || s(who.email), email: low(who.email), role: who.calRole || '', at: t }]); } else { x.status = 'expired'; x.expiredAt = t; } }); return n ? { list: l } : null; });
}
function okd(role){ return role === 'admin' || role === 'office'; }
function stamp(r, who, now){ r.status = 'approved'; r.approvedBy = s(who.name) || s(who.email); r.approvedEmail = low(who.email); r.approvedAt = iso(now); r.apprId = ''; r.autoApproved = false; r.vetoUntil = ''; }
function clean(r){ r.needsManual = false; r.lastError = ''; r.heldPause = ''; r.reason = ''; r.claim = ''; r.expireAt = ''; const x = r.results || {}, y = {}; Object.keys(x).forEach(function(n){ if (x[n] && x[n].ok) y[n] = x[n]; }); r.results = y; }
function R(status, out){ return { status: status, out: out }; }
function bad(msg, more){ return R(409, Object.assign({ ok: false, error: msg }, more || {})); }

/* may this post go out at all? the words */
async function checks(doc, p){
  const pr = C.guard(p.caption, p.jobAddresses || []).concat(SC.postProblems(p)); if (pr.length) return pr[0].l;
  if (!s(p.caption)) return 'This post has no words yet.';
  return '';   /* patch MKTEITHER (owner 12/28): the photos and videos of every job may be posted */
}
/* after a Marketing Manager's change: onto ✅ Approvals, as any post of his */
async function queue(id, who, o){ return M().queueForApproval({ kind: 'social_post', recId: id, again: true }, who, o.core || { queueApproval: core().queueApproval, officeTodo: core().officeTodo }); }
async function done(id, more, code){ const d = await M().readDoc(), p = M()._get(d, 'posts', id); return R(code || 200, Object.assign({ ok: true, posts: p ? [p] : [] }, more || {})); }

/* drop / move / approve on its day: { id, day, time?, keep? } */
async function drop(b, who, role, o){
  const now = nowFn(), id = s(b.id), m = M(), doc = await m.readDoc(), p = m._get(doc, 'posts', id);
  if (!p) return R(404, { ok: false, error: 'That post is not there any more. Open the calendar again.' });
  if (!movable(p)) return bad(p.holiday ? 'A holiday post stays on its day.' : 'This post belongs to a plan with its own approval, so it stays on its day.');
  if (/^(posted|posting|sending)$/.test(s(p.status))) return bad('This one has already been posted.');
  if (s(p.status) === 'expired') return bad('This draft was put away. Pick another one.');
  const done0 = p.results && Object.keys(p.results).some(function(n){ return p.results[n] && p.results[n].ok; }); if (done0) return bad('Part of this post is already out, so it cannot move.');
  const day = s(b.day); if (!/^\d{4}-\d\d-\d\d$/.test(day)) return R(400, { ok: false, error: 'Pick a day.' });
  if (day < DP.dayOf(now)) return bad('That day has passed. Pick today or later.');
  if (DP.gap(day, DP.dayOf(now)) > 120) return bad('Pick a day in the next four months.');
  if (!s(p.photoRef) && !s(p.videoRef)) return bad('This post needs a picture first.', { needsPicture: true });
  const why = await checks(doc, p); if (why) return bad(why);
  const keep = b.keep === true && ms(p.scheduleAt) > now && DP.dayOf(ms(p.scheduleAt)) === day;
  const trend = m._cfg(doc).trendTimes, wasCard = s(p.status) === 'waiting' ? s(p.apprId) : '';
  let sl = null, stop = null;
  const w = await m.update(function(d){
    const r = m._get(d, 'posts', id); sl = null; stop = null; if (!r || /^(posted|posting)$/.test(s(r.status))) { stop = bad('This one has already been posted.'); return null; }
    if (content(r) !== content(p)) { stop = bad('Someone just changed this post. Look at it again first.', { again: true }); return null; }
    sl = keep ? { ok: true, scheduleAt: r.scheduleAt, netAt: netAt(r), whyAt: r.whyAt } : slot({ id: id, day: day, time: b.time, networks: r.networks, posts: m._recs(d, 'posts'), trend: trend, now: now });
    if (!sl.ok) { stop = bad(sl.error, { open: sl.open || '', full: !!sl.full }); return null; }
    r.calPrev = snap(r, who, now); clean(r); r.cal = true; r.scheduleAt = sl.scheduleAt; r.netAt = sl.netAt; r.whyAt = sl.whyAt; r.droppedBy = s(who.name) || low(who.email);
    if (okd(role)) stamp(r, who, now); else { r.status = 'draft'; r.approvedBy = ''; r.approvedEmail = ''; r.approvedAt = ''; }
    return [['posts', id]];
  });
  if (stop) return stop; if (!w.ok) return R(503, { ok: false, error: 'Busy. Try again in a moment.' });
  if (okd(role)) { if (wasCard) await closeCard(wasCard, 'sent', Object.assign({ calRole: role }, who), 'Approved on the post calendar.'); return done(id, { approved: true, day: day }); }
  if (wasCard) await closeCard(wasCard, 'expired', who, 'Moved on the post calendar. The new day has its own card.');
  const q = await queue(id, who, o); if (!q || q.status !== 200) { await back(id, who, true); return R((q && q.status) || 502, { ok: false, error: (q && q.out && q.out.error) || 'Could not put it on Approvals. Try again.' }); }
  return done(id, { waiting: true, day: day });
}
/* off the calendar → a draft again under "Ready to use" */
async function off(b, who, role){
  const now = nowFn(), id = s(b.id), m = M(); let stop = null, card = '';
  const w = await m.update(function(d){ const r = m._get(d, 'posts', id); stop = null; card = ''; if (!r) { stop = R(404, { ok: false, error: 'That post is not there any more.' }); return null; }
    if (!movable(r)) { stop = bad(r.holiday ? 'A holiday post stays on its day.' : 'This post belongs to a plan, so take it out there.'); return null; }
    if (!/^(waiting|approved|paused|failed|rejected|draft)$/.test(s(r.status)) || (r.results && Object.keys(r.results).some(function(n){ return r.results[n] && r.results[n].ok; }))) { stop = bad('This one has already been posted.'); return null; }
    if (s(r.status) === 'waiting') card = s(r.apprId);
    r.calPrev = snap(r, who, now); clean(r); r.status = 'draft'; r.scheduleAt = ''; r.netAt = null; r.whyAt = null; r.approvedBy = ''; r.approvedEmail = ''; r.approvedAt = ''; r.apprId = ''; if (r.daily && s(r.forDay) < DP.dayOf(now)) r.touched = true; return [['posts', id]]; });
  if (stop) return stop; if (!w.ok) return R(503, { ok: false, error: 'Busy. Try again in a moment.' });
  if (card) await closeCard(card, 'expired', who, 'Taken off the post calendar.');
  return done(id, { off: true });
}
/* put it back the way it was before this person's last drop / move / take-off */
async function back(id, who, quiet){
  const now = nowFn(), m = M(); let stop = null, card = '', again = false;
  const w = await m.update(function(d){ const r = m._get(d, 'posts', id), v = r && r.calPrev; stop = null; card = ''; again = false;
    if (!r || !v || !v.was) { stop = bad('Nothing to undo.'); return null; }
    if (v.by !== low(who.email) || now - ms(v.at) > UNDO_MS) { stop = bad('It is too late to undo that. Move it by hand.'); return null; }
    if (/^(posted|posting)$/.test(s(r.status)) || (r.results && Object.keys(r.results).some(function(n){ return r.results[n] && r.results[n].ok; }))) { stop = bad('It has already been posted.'); return null; }
    if (s(r.status) === 'waiting') card = s(r.apprId);
    const x = v.was, same = require('crypto').createHash('sha256').update(content(r)).digest('hex').slice(0, 20) === v.sig, t = ms(x.scheduleAt);
    KEEP.forEach(function(k){ if (x[k] == null) delete r[k]; else r[k] = x[k]; }); delete r.calPrev;
    if (/^(approved|paused|waiting)$/.test(s(x.status)) && t && t < now) { r.status = 'draft'; r.scheduleAt = ''; r.netAt = null; r.apprId = ''; r.approvedBy = ''; r.approvedEmail = ''; r.approvedAt = ''; }   /* its old time has passed: back to the list */
    else if (/^(approved|paused)$/.test(s(x.status)) && !same) { r.status = 'draft'; again = true; r.approvedBy = ''; r.approvedEmail = ''; r.approvedAt = ''; r.apprId = ''; }   /* never an old yes on new words */
    else if (s(x.status) === 'waiting') { r.status = 'draft'; r.apprId = ''; again = true; }
    return [['posts', id]]; });
  if (stop) return quiet ? null : stop; if (!w.ok) return R(503, { ok: false, error: 'Busy. Try again in a moment.' });
  if (card) await closeCard(card, 'expired', who, 'Undone on the post calendar.');
  return { again: again };
}
async function undo(b, who, role, o){ const r = await back(s(b.id), who); if (r && r.status) return r; if (r && r.again) await queue(s(b.id), who, o); return done(s(b.id), { undone: true }); }

/* a picture for a post: any job's photo (owner 12/28), or one the person just uploaded. Never a damage photo. */
async function pictureFor(ref){
  if (ref === DP.LOGO) return { ok: true, f: { photoRef: ref, thumbRef: ref, photoId: '', picJob: '', picWhat: 'GrayCo logo', photoRefs: [] } };
  if (!/^sb:crm-files\/[\w./-]+$/.test(ref) && !/^https:\/\//.test(ref)) return { ok: false, error: 'That picture could not be used.' };
  let P; try { P = await MP().loadPool(); } catch (e) { return { ok: false, error: 'Could not check that picture. Try again.' }; }
  const x = Object.keys(P.pool.byId).map(function(k){ return P.pool.byId[k]; }).filter(function(q){ return q.ref === ref; })[0];
  if (x && s(x.tag) === 'Damage') return { ok: false, error: 'That is a damage photo. Pick another picture.' };
  if (x) { const j = arr(P.data.projects).filter(function(q){ return q && s(q.id) === x.jobId; })[0] || {}, city = MP().cityOf(j), svc = SC.serviceOf(j);
    return { ok: true, f: { photoRef: ref, thumbRef: x.thumbRef || ref, photoId: x.photoId, picJob: x.jobId, picWhat: [({ roofing: 'Roofing', remodel: 'Remodel', commercial: 'Commercial', restoration: 'Repair' })[svc] || 'Job', city].filter(Boolean).join(', '), photoRefs: [], jobAddresses: [s(j.address), s(j.jobAddress)].filter(Boolean) } }; }
  if (/^https:/.test(ref) || arr(P.data.gc_photos).some(function(q){ return q && (s(q.ref) === ref || s(q.thumbRef) === ref); })) return { ok: false, error: 'That picture is not on the marketing list.' };
  return { ok: true, f: { photoRef: ref, thumbRef: ref, photoId: '', picJob: '', picWhat: 'Your picture', photoRefs: [] } };
}
/* change the words / the picture: { id, caption?, photoRef? } */
async function edit(b, who, role, o){
  const now = nowFn(), id = s(b.id), m = M(), doc = await m.readDoc(), p = m._get(doc, 'posts', id);
  if (!p) return R(404, { ok: false, error: 'That post is not there any more.' });
  if (!movable(p)) return bad('This post is changed where it was made (Approvals or its plan).');
  if (!/^(draft|waiting|approved|paused|rejected|failed)$/.test(s(p.status) || 'draft') || (p.results && Object.keys(p.results).some(function(n){ return p.results[n] && p.results[n].ok; }))) return bad('This one has already been posted.');
  const ch = {};
  if (b.caption != null) { const t = String(b.caption).replace(/\r/g, '').trim().slice(0, 2100); if (!t) return bad('The post needs some words.'); const pr = C.guard(t, p.jobAddresses || []).concat(SC.postProblems(Object.assign({}, p, { caption: t }))); if (pr.length) return bad(pr[0].l); ch.caption = t; }
  if (b.photoRef != null) { const x = await pictureFor(s(b.photoRef)); if (!x.ok) return bad(x.error); Object.assign(ch, x.f, { needsPicture: false }); ch.jobAddresses = arr(p.jobAddresses).concat(arr(x.f.jobAddresses)).filter(function(v, i, a){ return a.indexOf(v) === i; }); }
  if (!Object.keys(ch).length) return done(id, {});
  const live = /^(waiting|approved|paused)$/.test(s(p.status)), card = s(p.status) === 'waiting' ? s(p.apprId) : ''; let requeue = false;
  const w = await m.update(function(d){ const r = m._get(d, 'posts', id); if (!r || /^(posted|posting)$/.test(s(r.status))) return null; Object.assign(r, ch); r.touched = true; r.editedBy = s(who.name) || low(who.email); if (r.versions && ch.caption) delete r.versions; delete r.calPrev;
    requeue = false; if (live) { if (okd(role) && /^(approved|paused)$/.test(s(r.status))) { const st = r.status; stamp(r, who, now); r.status = st; } else { r.status = 'draft'; r.approvedBy = ''; r.approvedEmail = ''; r.approvedAt = ''; r.apprId = ''; requeue = true; } } return [['posts', id]]; });
  if (!w.ok) return R(503, { ok: false, error: 'Busy. Try again in a moment.' });
  if (card) await closeCard(card, 'expired', who, 'Changed on the post calendar. The new version has its own card.');
  if (requeue) await queue(id, who, o);
  return done(id, { waiting: requeue });
}
async function signAll(refs){ const out = {}, l = refs.filter(function(r, i){ return /^sb:/.test(r) && refs.indexOf(r) === i; }).slice(0, 60); await Promise.all(l.map(async function(r){ const u = await M().signRef(r, 6 * 3600); if (u) out[r] = u; })); return out; }
/* what the page needs on opening: what is linked, the time rules in words, picture links */
async function view(role){
  const doc = await M().readDoc(), now = nowFn(), st = require('./social.js').status();
  const refs = M()._recs(doc, 'posts').filter(function(p){ return s(p.status) !== 'expired' && ((s(p.status) === 'draft' && !s(p.scheduleAt)) || Math.abs(ms(p.scheduleAt || p.postedAt) - now) < 45 * 864e5); }).map(function(p){ return s(p.thumbRef || p.photoRef); }).filter(Boolean);
  return R(200, { ok: true, role: role, linked: { facebook: !!st.facebook, instagram: !!st.instagram, gbp: !!st.gbp }, today: DP.dayOf(now), why: WHY, urls: await signAll(refs) });
}
/* o.all: every job's photos after the best ones; o.q finds a town or a kind of job; o.skip for "More" */
async function pics(o){
  o = o || {};
  const P = await MP().loadPool(), jobs = {}; arr(P.data.projects).forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  const used = DP.usedMap(M()._recs(P.doc, 'posts')), today = DP.dayOf(nowFn());
  let all = P.pool.eligible.concat(P.pool.candidates); const what = function(x){ const j = jobs[x.jobId] || {}; return [({ roofing: 'Roofing', remodel: 'Remodel', commercial: 'Commercial', restoration: 'Repair' })[SC.serviceOf(j)] || 'Job', MP().cityOf(j)].filter(Boolean).join(', '); };
  if (o.all) { const have = {}; all.forEach(function(x){ have[x.id] = 1; }); all = all.concat(Object.keys(P.pool.byId).map(function(k){ return P.pool.byId[k]; }).filter(function(x){ return !have[x.id] && !x.damage; }).sort(function(a, b){ return a.at < b.at ? 1 : -1; })); }
  const q = low(o.q).slice(0, 60).split(/\s+/).filter(Boolean); if (q.length) all = all.filter(function(x){ const j = jobs[x.jobId] || {}, t = low([what(x), j.name, j.type, x.stage, x.tag].join(' ')); return q.every(function(w){ return t.indexOf(w) >= 0; }); });
  const skip = Math.max(0, +o.skip || 0), l = all.slice(skip, skip + 48), urls = await signAll(l.map(function(x){ return x.thumbRef; }));
  return R(200, { ok: true, pics: l.map(function(x){ return { ref: x.ref, url: /^https:/.test(x.thumbRef) ? x.thumbRef : urls[x.thumbRef] || '', what: what(x), asked: !!x.asked, used: !(used.pics[x.ref] || []).every(function(d){ return DP.gap(d, today) >= DP.GAP_DAYS; }) }; }).filter(function(x){ return x.url; }), more: all.length > skip + 48 });
}
/* patch MKTEITHER: a yes after the post's time sends it now — by day (7 AM to 8 PM), and not within 3 hours of another post */
function nowOk(r, posts, now){ const h = C.ctParts(now).h; return h >= 7 && h < 20 && !busyTimes(posts, s(r.id)).some(function(b){ return Math.abs(b - now) < GAP; }); }
/* a post approved on ✅ Approvals after its time (or its day) went by gets the next good time — never at midnight, never on top of another post */
function late(d, r, now){
  if (!r.cal || !ms(r.scheduleAt) || ms(r.scheduleAt) > now) return false;
  for (let i = 0; i < 14; i++) { const x = slot({ id: r.id, day: DP.addDays(DP.dayOf(now), i), networks: r.networks, posts: M()._recs(d, 'posts'), trend: M()._cfg(d).trendTimes, now: now }); if (x.ok) { r.scheduleAt = x.scheduleAt; r.netAt = x.netAt; r.whyAt = x.whyAt; return true; } }
  return false;
}
/* patch POSTCARDS: the next open time for a post whose day has passed: the same rule (by day, 3 hours from every other post), from today on, never on
   a day with a holiday post → { scheduleAt } or null */
function nextFree(o){ for (let i = 0; i < 21; i++) { const day = DP.addDays(DP.dayOf(o.now), i); if (require('./soc.js').isHoliday(Date.parse(day + 'T12:00:00Z'))) continue; const x = slot({ id: o.id, day: day, networks: o.networks, posts: o.posts, trend: o.trend, now: o.now }); if (x.ok) return x; } return null; }
/* the networks of a calendar post whose own time has come and that were not tried yet (null: not a calendar post with its own times) */
function dueNets(p, now){ if (!p.cal) return null; const n = netAt(p), r = p.results || {}; return arr(p.networks).filter(function(k){ return !r[k] && (!n || !n[k] || ms(n[k]) <= now); }); }
/* another post went out less than 3 hours ago (only asked before the first network of a calendar post) */
function tooSoon(p, posts, now){ if (!p.cal || Object.keys(p.results || {}).length) return false; return arr(posts).some(function(q){ if (!q || q.id === p.id) return false; const r = q.results || {}; return Object.keys(r).some(function(n){ return r[n] && r[n].ok && ms(r[n].at) <= now && now - ms(r[n].at) < GAP - 10 * 60e3; }); }); }

async function op(name, body, who, role, o){
  o = o || {}; if (!/^(admin|office|marketing)$/.test(role)) return R(403, { ok: false, error: 'The post calendar is for the office, the admins and the Marketing Manager.' });
  if (name === 'cal_view') return view(role); if (name === 'cal_pics') return pics({ all: true, q: body.q, skip: body.skip });
  if (name === 'cal_drop') return drop(body, who, role, o); if (name === 'cal_off') return off(body, who, role);
  if (name === 'cal_undo') return undo(body, who, role, o); if (name === 'cal_edit') return edit(body, who, role, o);
  return R(400, { ok: false, error: 'Unknown op' });
}
module.exports = { op: op, slot: slot, ownBest: ownBest, bestHour: bestHour, movable: movable, netAt: netAt, timesOf: timesOf, dueNets: dueNets, tooSoon: tooSoon, late: late, nextFree: nextFree, nowOk: nowOk, pictureFor: pictureFor, pics: pics, USUAL: USUAL, WHY: WHY, NETL: NETL, GAP: GAP, _setNow: function(f){ nowFn = f || function(){ return Date.now(); }; } };
