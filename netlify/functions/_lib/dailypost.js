/* netlify/functions/_lib/dailypost.js — patch POSTCAL: a ready post for GrayCo's own pages, every day, two weeks ahead.

   Owner (12/23): "i want daily posts made for grayco so i can add drag drop in the calendar for it to post."

   * make(): run by the 15-minute job (mkt-scheduled.js). For each of the next 14 days without one, a DRAFT is made: record id dp_<day>,
     status "draft". A draft never posts and never goes on ✅ Approvals by itself; it waits in Marketing → Content calendar → "Ready to use"
     until a person drops it on a day (_lib/postcal.js). A day that has a holiday post (_lib/holpost.js) gets none.
   * What it says: the hand-written words in dailypost-lib.js (tips for the season in the Mid-South, roofing, remodel, commercial, our team), a
     post around a job photo that is marked for marketing (before / after, finished, in progress), or a customer's words when that customer gave
     permission (first name only). No repeats: the same words or picture are not used again for 60 days.
   * The picture: a finished job photo a person marked for marketing (⭐, or its job turned on for marketing) of the same kind of work, or
     GrayCo's logo for a team post. Nothing fits → "needs a picture"; the person picks one on the calendar.
   * Words are checked by the same guards as every other post (addresses, names, insurance companies, phones, prices, claims).
   * A draft nobody used is put away (status "expired", words out, kept) once its day has passed. One that a person changed stays 30 days.
   * No AI, no texts, no e-mails. Off switch: ⚙ Admin → Automations → "Daily posts" (mkt_dailyposts). */
'use strict';
const C = require('./mkt-content.js'), SC = require('./soc-content.js'), HOL = require('./holpost.js'), L = require('./dailypost-lib.js');
const DAYS_AHEAD = 14, GAP_DAYS = 60, KEEP_TOUCHED = 30;
const LOGO = 'https://crm.grayco-cs.com/grayco-logo.jpg';
const LAST = { E: 'Water, fire or storm emergency? We answer 24/7: (901) 582-8255', O: 'Questions? Call our office at (901) 585-0944.' };   /* E: word for word the line of the holiday posts */
const SVC = { roofing: ['roofing'], storm: ['roofing', 'restoration'], water: ['restoration'], fire: ['restoration'], remodel: ['remodel'], commercial: ['commercial'], home: ['remodel', 'roofing'], team: ['remodel', 'roofing', 'commercial'] };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function M(){ return require('./mkt.js'); }
function MP(){ return require('./mktplan.js'); }
function p2(n){ return ('0' + n).slice(-2); }
function dayOf(ms){ const p = C.ctParts(ms); return p.y + '-' + p2(p.mo) + '-' + p2(p.d); }
function addDays(day, n){ const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function gap(a, b){ return Math.abs(Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5)); }
function hash(t){ let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function idOf(day){ return 'dp_' + day; }

/* the words, checked. Our own two phone lines are taken out before the "no phone numbers" rule reads it. */
function wordsProblems(text, ctx){
  const t = s(text).replace(LAST.E, '').replace(LAST.O, '');
  return MP().truthProblems(t, ctx || {}).concat(SC.postProblems({ caption: s(text), jobAddresses: arr((ctx || {}).addresses), names: arr((ctx || {}).names), nameOk: !!(ctx || {}).nameOk }).map(function(p){ return p.l; }));
}
function tipText(r){ return [r[4], LAST[r[5]] || '', '#GrayCo #MidSouth ' + r[6]].filter(Boolean).join('\n\n'); }

/* the day a post counts for: the day it went out, else the day it is set for, else the day it was made for */
function dayFor(p){ const t = Date.parse(p.postedAt || p.scheduleAt || '') || 0; return t ? dayOf(t) : s(p.forDay); }
/* what was used when: the words, the pictures, the customers' words */
function usedMap(posts){
  const u = { words: {}, pics: {}, testi: {}, topics: {} };
  const add = function(m, k, d){ if (k && d) (m[k] = m[k] || []).push(d); };
  arr(posts).forEach(function(p){
    const d = dayFor(p) || dayOf(Date.parse(p.createdAt || p.at || '') || 0);
    add(u.words, s(p.lib), d); add(u.testi, s(p.testimonialId), d); if (p.daily && s(p.topic)) u.topics[s(p.forDay) || d] = s(p.topic);
    [s(p.photoRef), s(p.picWas)].concat(arr(p.photoRefs).map(s)).forEach(function(x){ add(u.pics, x, d); });
  });
  return u;
}
function freeOn(m, k, day){ return !arr(m[k]).some(function(d){ return gap(d, day) < GAP_DAYS; }); }
function lastOn(m, k){ return arr(m[k]).slice().sort().pop() || ''; }

/* the photos a draft may take by itself: ⭐ by a person, or the job itself was turned on for marketing. (The picker on the calendar shows the whole
   marketing list; those need a person's tap.) */
function autoPhotos(P){
  const jobs = {}; arr(P.data && P.data.projects).forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  const can = function(x, q){ if (!x.jobOk || !jobs[x.jobId]) return false; const j = MP().jobPhotoOk(P.doc, jobs[x.jobId]); return j.ok && (x.starred || (j.explicit && q(x.mk))); };
  const ok = function(x){ return can(x, MP().qualityOk); };
  const okBefore = function(x){ return can(x, function(m){ return !!m && !m.faces && !m.plates && m.sharp !== false; }); };   /* a "before" is not pretty; it only has to be clear, with nobody and no car plate in it */
  const tag = function(x){ const j = jobs[x.jobId]; return Object.assign({}, x, { job: j, svc: SC.serviceOf(j) || '', city: MP().cityOf(j) || '' }); };
  const all = Object.keys(P.pool.byId || {}).map(function(k){ return P.pool.byId[k]; }).filter(ok);
  return { done: arr(P.pool.eligible).filter(ok).map(tag), before: arr(P.pool.before).filter(okBefore).map(tag), prog: all.filter(function(x){ return x.inProgress && !x.damage; }).map(tag) };
}
function pickPhoto(list, svcs, u, day){
  return arr(list).filter(function(x){ return (!svcs || svcs.indexOf(x.svc) >= 0) && freeOn(u.pics, x.ref, day); })
    .sort(function(a, b){ const la = lastOn(u.pics, a.ref), lb = lastOn(u.pics, b.ref); return la < lb ? -1 : la > lb ? 1 : 0; })[0] || null;
}
function jobFields(x){ const j = x.job || {}; return { jobId: s(j.id), jobName: s(j.name), jobAddresses: [s(j.address), s(j.jobAddress)].filter(Boolean), names: [s(j.client || j.customer || j.clientName)].filter(Boolean) }; }
function photoFields(x){ return { photoRef: x.ref, thumbRef: x.thumbRef || x.ref, photoId: x.photoId, picJob: s(x.jobId), picWhat: [x.svc ? (L.TOPICS[x.svc] || 'Repair') : 'Job', x.city].filter(Boolean).join(', ') }; }

function jobPost(day, ph, u){
  const turn = hash('kind' + day) % 3, order = [['ba', 'done', 'prog'], ['done', 'ba', 'prog'], ['prog', 'done', 'ba']][turn];
  for (const kind of order) {
    const pool = kind === 'prog' ? ph.prog : ph.done;
    const x = pickPhoto(pool.filter(function(p){ return kind !== 'ba' || ph.before.some(function(b){ return b.jobId === p.jobId; }); }), null, u, day); if (!x) continue;
    const t = L.JOBS.filter(function(r){ return r[1] === kind && (!r[2].length || r[2].indexOf(x.svc) >= 0) && freeOn(u.words, r[0], day); }).sort(function(a, b){ return (b[2].length - a[2].length) || (lastOn(u.words, a[0]) < lastOn(u.words, b[0]) ? -1 : 1); })[0]; if (!t) continue;
    const city = x.city || 'the Memphis area', put = function(v){ return v.replace(/\{city\}/g, city); };
    const rec = Object.assign({ title: put(t[3]), topic: kind === 'done' ? 'finished' : kind === 'ba' ? 'beforeafter' : 'progress', topicL: { done: 'Finished work', ba: 'Before and after', prog: 'In progress' }[kind], lib: t[0], caption: put(t[4]) + '\n\n#GrayCo #MidSouth ' + ({ roofing: '#Roofing', remodel: '#Remodel', commercial: '#CommercialConstruction', restoration: '#Restoration' }[x.svc] || '#Construction') }, photoFields(x), jobFields(x));
    if (kind === 'ba') { const b = ph.before.filter(function(q){ return q.jobId === x.jobId; })[0]; rec.photoRefs = [b.ref, x.ref]; rec.nets = ['facebook', 'instagram']; }   /* Google Business takes one picture only */
    if (wordsProblems(rec.caption, { addresses: rec.jobAddresses, names: rec.names }).length) continue;
    return rec;
  }
  return null;
}
function testiPost(day, testi, projects, u, ph){
  const t = arr(testi).filter(function(x){ return x && !x.deleted && x.permission === true && s(x.status) === 'approved' && s(x.text).length >= 30 && s(x.text).length <= 600 && s(x.id) && freeOn(u.testi, s(x.id), day); })
    .sort(function(a, b){ return lastOn(u.testi, s(a.id)) < lastOn(u.testi, s(b.id)) ? -1 : 1; });
  for (const x of t) {
    const p = arr(projects).filter(function(j){ return j && s(j.id) === s(x.pid); })[0] || {}, first = C.firstName(x.name), city = MP().cityOf(p);
    const ctx = { addresses: [s(p.address), s(p.jobAddress)].filter(Boolean), names: [s(x.name), s(p.client)].filter(Boolean), nameOk: true };
    const cap = 'In a customer’s own words:\n\n“' + s(x.text).replace(/^["“]+|["”]+$/g, '') + '”\n\n' + (first ? first : 'A GrayCo customer') + (city ? ', ' + city : '') + '\n\nThank you for trusting us with your home, and for letting us share this.\n\n#GrayCo #MidSouth #ThankYou';
    if (SC.postProblems({ caption: cap, jobAddresses: ctx.addresses, names: ctx.names, nameOk: true }).length || /\$\s?\d/.test(cap)) continue;   /* a customer's words are never changed: one with an address, a last name or a price is not used */
    const pic = pickPhoto(ph.done.filter(function(q){ return !s(x.pid) || q.jobId === s(x.pid); }), null, u, day) || pickPhoto(ph.done, null, u, day);
    return Object.assign({ title: 'In a customer’s words' + (first ? ': ' + first : ''), topic: 'customer', topicL: 'Customer words', lib: 'testi_' + s(x.id), testimonialId: s(x.id), nameOk: true, caption: cap }, pic ? photoFields(pic) : {}, { jobId: s(p.id), jobName: s(p.name), jobAddresses: ctx.addresses, names: ctx.names });
  }
  return null;
}
function tipPost(day, u, ph){
  const mo = +day.slice(5, 7), near = [1, 2, 3].map(function(n){ return u.topics[addDays(day, -n)]; }).concat([u.topics[addDays(day, 1)]]);
  const wd = new Date(day + 'T12:00:00Z').getUTCDay();
  const list = L.LIB.filter(function(r){ return (!r[2].length || r[2].indexOf(mo) >= 0) && freeOn(u.words, r[0], day); });
  const score = function(r){
    const last = lastOn(u.words, r[0]);
    return (near[0] === r[1] || near[3] === r[1] ? 60 : 0) + (near[1] === r[1] ? 25 : 0) + (near[2] === r[1] ? 10 : 0)   /* not the same topic day after day */
      + (r[2].length ? ((wd === 1 || wd === 4) ? -40 : 8) : 0)   /* the season: Mondays and Thursdays first */
      + (r[1] === 'team' ? (wd === 5 ? -8 : 14) : 0) + (last ? 20 - Math.min(20, gap(last, day) / 30) : 0)
      + (hash(day + r[0]) % 24);
  };
  const r = list.map(function(x){ return [score(x), x]; }).sort(function(a, b){ return a[0] - b[0]; }).map(function(x){ return x[1]; })[0]; if (!r) return null;
  const x = pickPhoto(ph.done, SVC[r[1]], u, day);
  const pic = x ? Object.assign(photoFields(x), { jobAddresses: jobFields(x).jobAddresses }) : (r[1] === 'team' && freeOn(u.pics, LOGO, day) ? { photoRef: LOGO, thumbRef: LOGO, picWhat: 'GrayCo logo' } : {});
  return Object.assign({ title: r[3], topic: r[1], topicL: L.TOPICS[r[1]], lib: r[0], season: r[2].length ? mo : 0, caption: tipText(r) }, pic);
}

/* the drafts that are missing for the next two weeks (pure: nothing is written). P = mktplan loadPool() */
function plan(o){
  const now = o.now, today = dayOf(now), posts = arr(o.posts), u = usedMap(posts), have = {}, out = [];
  posts.forEach(function(p){ have[s(p.id)] = 1; });
  const hol = {}; HOL.due(now, DAYS_AHEAD + 2).forEach(function(h){ hol[h.day] = 1; });
  const ph = o.P ? autoPhotos(o.P) : { done: [], before: [], prog: [] };
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i); if (have[idOf(day)] || arr(o.gone).indexOf(idOf(day)) >= 0 || hol[day]) continue;
    const wd = new Date(day + 'T12:00:00Z').getUTCDay();
    const x = (wd === 0 && testiPost(day, o.testi, o.P && o.P.data && o.P.data.projects, u, ph)) || ((wd === 3 || wd === 6) && jobPost(day, ph, u)) || tipPost(day, u, ph); if (!x) continue;
    const nets = arr(o.nets).filter(function(n){ return !x.nets || x.nets.indexOf(n) >= 0; }); delete x.nets;
    const rec = Object.assign({ id: idOf(day), kind: 'daily', daily: true, forDay: day, networks: nets.length ? nets : ['facebook'], status: 'draft', results: {}, needsPicture: !s(x.photoRef), createdAt: new Date(now).toISOString() }, x);
    out.push(rec); arr([rec]).forEach(function(p){ const m = usedMap([p]); ['words', 'pics', 'testi'].forEach(function(k){ Object.keys(m[k]).forEach(function(z){ u[k][z] = arr(u[k][z]).concat(m[k][z]); }); }); u.topics[day] = p.topic; });
  }
  return out;
}
/* put away: a draft whose day has passed. The words and the job link go out of the record; what was used stays (for the 60 days). */
function stale(p, today){ return !!(p && p.daily && s(p.status) === 'draft' && !s(p.scheduleAt) && s(p.forDay) < (p.touched ? addDays(today, -KEEP_TOUCHED) : today)); }
function slim(p, nowIso){ const r = { id: p.id, kind: 'daily', daily: true, forDay: p.forDay, status: 'expired', title: s(p.title), topic: s(p.topic), lib: s(p.lib), picWas: s(p.photoRef), testimonialId: s(p.testimonialId), createdAt: s(p.createdAt), putAwayAt: nowIso, at: p.at }; return r; }

async function make(o){
  o = o || {}; const now = o.now || Date.now(), today = dayOf(now), m = M(), doc = await m.readDoc();
  const posts = m._recs(doc, 'posts'), gone = Object.keys(doc.posts || {}).filter(function(k){ return doc.posts[k] && doc.posts[k].del; });
  const old = posts.filter(function(p){ return stale(p, today); }).map(function(p){ return p.id; });
  const hol = {}; HOL.due(now, DAYS_AHEAD + 2).forEach(function(h){ hol[h.day] = 1; });
  let miss = 0; for (let i = 0; i < DAYS_AHEAD; i++) { const d = addDays(today, i); if (!hol[d] && !(doc.posts && doc.posts[idOf(d)])) miss++; }
  if (!miss && !old.length) return { ok: true, made: 0, away: 0 };
  let made = [];
  if (miss) {
    let P = null; try { P = await MP().loadPool(); } catch (e) {}   /* the photos could not be read → words only; the person picks a picture */
    let testi = []; try { testi = arr(await require('../bid-inbox.js')._lib.kvGet('gc_x10_testimonials')); } catch (e) {}   /* kept in the lead-inbox table (x10.js) */
    const nets = arr((m._cfg(doc).autopilot || {}).networks).filter(function(n){ return /^(facebook|instagram|gbp)$/.test(n); });
    made = plan({ now: now, posts: posts, gone: gone, P: P, testi: testi, nets: nets.length ? nets : ['facebook', 'instagram', 'gbp'] });
  }
  const w = await m.update(function(d){
    const ch = [];
    made.forEach(function(r){ if (d.posts && d.posts[r.id]) return; ch.push(m._put(d, 'posts', Object.assign({}, r))); });
    old.forEach(function(id){ const p = m._get(d, 'posts', id); if (!stale(p, today)) return; d.posts[id] = slim(p, new Date(now).toISOString()); ch.push(['posts', id]); });
    return ch;
  });
  return { ok: w.ok, made: w.ok ? made.length : 0, away: w.ok ? old.length : 0 };
}
module.exports = { make: make, plan: plan, wordsProblems: wordsProblems, tipText: tipText, usedMap: usedMap, autoPhotos: autoPhotos, stale: stale, dayOf: dayOf, addDays: addDays, gap: gap, idOf: idOf, dayFor: dayFor, LOGO: LOGO, LAST: LAST, DAYS_AHEAD: DAYS_AHEAD, GAP_DAYS: GAP_DAYS };
