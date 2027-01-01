/* netlify/functions/_lib/holpost.js — patch HOLPOST: 🎄 holiday posts for GrayCo's own pages (Facebook, Instagram, Google Business).

   Owner (12/23): "do we have something creating marketing posts for GrayCo … it's holidays time and we should have it. We should be getting
   approvals for marketing to admin for these posts and if we press approve it'll post for us. That's part of the admin and office approvals."

   * draft(): 10 days before each day in LIST, one post (picture + words) is made and put on ✅ Approvals for the admins and the office. Once
     per holiday per year (the record id is hol_<year>_<key>): a rejected or deleted one never comes back.
   * Nothing posts by itself: _lib/mkt.js posts it at 9 AM Central on its day only after a person pressed ✅ Approve (never stage 3).
     Approved later that day → it goes out within 15 minutes, until 8 PM. After that the draft closes by itself; a late greeting never posts.
   * sweep(): a holiday that passed with nobody approving → its card leaves ✅ Approvals (kept, marked expired).
   * The words are greetings and plain home-care tips only: no prices, offers, reviews, names or addresses. Pictures: /img/holiday/<key>.jpg.
   * Public posts on GrayCo's own pages only. Never an e-mail, a text or an app notification to a customer.
   * Off switch: ⚙ Admin → Automations → "Holiday posts" (mkt_holposts). */
'use strict';
const C = require('./mkt-content.js');
const LATER = 6 * 36e5;   /* if a person approves both designs, the second goes out the same afternoon */
const LEAD_DAYS = 10, HOUR = 9, END_HOUR = 20;
const IMG = 'https://crm.grayco-cs.com/img/holiday/';
/* patch HOLVID (owner 12/23: "short videos animating our designs but not long, couple seconds"): the days that also have /img/holiday/<key>.mp4.
   Facebook and Instagram get the video; Google Business takes pictures only and gets the picture. */
const VIDEO = { christmas: 1, wintertravel: 1, newyear: 1, easter: 1, mothersday: 1, memorialday: 1, fathersday: 1, july4: 1, laborday: 1, halloween: 1, veteransday: 1, thanksgiving: 1 };   /* all twelve days: owner OK 12/25 */
/* patch HOLTWO (owner 12/23: "give me a couple different designs, posts, videos for each holiday to approve too"): the days that also have a
   second design, /img/holiday/<key>_b.jpg (+ .mp4), with its own words. Each design is its own card; once one is approved the other goes away. */
const SECOND = { christmas: { v: 1 }, wintertravel: { v: 1 }, newyear: { v: 1 }, easter: { v: 1 }, mothersday: { v: 1 }, memorialday: { v: 1 }, fathersday: { v: 1 }, july4: { v: 1 }, laborday: { v: 1 }, halloween: { v: 1 }, veteransday: { v: 1 }, thanksgiving: { v: 1 } };   /* key: { v: 1 when there is a video } */
const LINE = require('./mktphone.js').EMERG;   /* the emergency line (owner 12/23: "we answer 24/7 is the 582 number not 585"); 585 is the office */
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(y, m, d){ return y + '-' + p2(m) + '-' + p2(d); }
function nth(y, m, wd, n){ const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return ymd(y, m, 1 + ((wd - f + 7) % 7) + (n - 1) * 7); }
function last(y, m, wd){ const e = new Date(Date.UTC(y, m, 0)); return ymd(y, m, e.getUTCDate() - ((e.getUTCDay() - wd + 7) % 7)); }
function easter(y){ const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4,
  l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return ymd(y, Math.floor(n / 31), (n % 31) + 1); }

/* key, title, the day of a year, days it may still go out after its day, the words */
const LIST = [
  ['newyear', 'New Year', function(y){ return ymd(y, 1, 1); }, 0, function(y){ return 'Happy New Year from all of us at GrayCo! 🎉\n\nThank you to every neighbor who trusted us with their home or business. We’re ready to build with you in ' + y + '.'; }],
  ['easter', 'Easter', easter, 0, function(){ return 'Happy Easter from the GrayCo family to yours. 🌷\n\nWe hope your day is full of good food and the people you love.'; }],
  ['mothersday', 'Mother’s Day', function(y){ return nth(y, 5, 0, 2); }, 0, function(){ return 'Happy Mother’s Day to the moms who make a house a home. 💐\n\nFrom all of us at GrayCo, thank you.'; }],
  ['memorialday', 'Memorial Day', function(y){ return last(y, 5, 1); }, 0, function(){ return 'Today we remember the men and women who gave their lives for our country. 🇺🇸\n\nFrom all of us at GrayCo, we are grateful.'; }],
  ['fathersday', 'Father’s Day', function(y){ return nth(y, 6, 0, 3); }, 0, function(){ return 'Happy Father’s Day to the dads who can fix anything, and the ones who say they can. 🔨\n\nFrom all of us at GrayCo.'; }],
  ['july4', 'Independence Day', function(y){ return ymd(y, 7, 4); }, 0, function(){ return 'Happy 4th of July from GrayCo! 🎆\n\nEnjoy the cookout, keep the fireworks away from the roof, and have a safe day with your family.'; }],
  ['laborday', 'Labor Day', function(y){ return nth(y, 9, 1, 1); }, 0, function(){ return 'Happy Labor Day to everyone who works with their hands. 👷\n\nTo our crews and trade partners: thank you for the work you do.'; }],
  ['halloween', 'Halloween', function(y){ return ymd(y, 10, 31); }, 0, function(){ return 'Happy Halloween from GrayCo! 🎃\n\nPorch lights on, walkways clear, and have a safe night, Mid-South.'; }],
  ['veteransday', 'Veterans Day', function(y){ return ymd(y, 11, 11); }, 0, function(){ return 'To every veteran and military family: thank you for your service. 🇺🇸\n\nFrom all of us at GrayCo.'; }],
  ['thanksgiving', 'Thanksgiving', function(y){ return nth(y, 11, 4, 4); }, 0, function(){ return 'Happy Thanksgiving from GrayCo. 🦃\n\nWe’re thankful for our neighbors, our customers and the crews who show up every day.'; }],
  ['christmas', 'Christmas', function(y){ return ymd(y, 12, 25); }, 0, function(){ return 'Merry Christmas from all of us at GrayCo! 🎄\n\nWe hope your home is warm and full of the people you love.\n\n' + LINE; }],
  ['wintertravel', 'Holiday travel tip', function(y){ return ymd(y, 12, 27); }, 3, function(){ return 'Leaving town for the holidays? 🧳 Three things to do first:\n\n1. Know where your main water shut-off is, and turn it off if nobody will be home.\n2. Leave the heat on so the pipes don’t freeze.\n3. Unhook the garden hoses.\n\n' + LINE; }]
];
const WORDS_B = {
  newyear: function(y){ return 'Cheers to a new year, Mid-South! 🥂\n\nWhatever ' + y + ' brings to your home or business, GrayCo is here to help build it, fix it or make it right.'; },
  easter: function(){ return 'Wishing you a bright and peaceful Easter. 🐣\n\nFrom our GrayCo family to yours.'; },
  mothersday: function(){ return 'To every mom, grandma and mom at heart: happy Mother’s Day. 🌸\n\nThank you for all the love you build at home.'; },
  memorialday: function(){ return 'Home of the free because of the brave. 🇺🇸\n\nThis Memorial Day, GrayCo remembers those who never came home.'; },
  fathersday: function(){ return 'Here’s to the dads: the coaches, the grill masters and the weekend builders. 🧰\n\nHappy Father’s Day from GrayCo.'; },
  july4: function(){ return 'Red, white and blue skies over the Mid-South. 🇺🇸\n\nHappy Independence Day from everyone at GrayCo. Celebrate safely!'; },
  laborday: function(){ return 'Today we put the tools down. 🛠\n\nHappy Labor Day to the hard-working people who build and care for our community.'; },
  halloween: function(){ return 'The only thing that should be haunted this week is the house on the corner. 👻\n\nHappy Halloween from GrayCo!'; },
  veteransday: function(){ return 'Your service built more than we ever could. 🇺🇸\n\nThank you, veterans, from all of us at GrayCo.'; },
  thanksgiving: function(){ return 'A full table, a warm house and good people around it. 🍂\n\nHappy Thanksgiving from the GrayCo family.'; },
  christmas: function(){ return 'From our family to yours: warm lights, good food and a very merry Christmas. 🎁\n\nThank you for letting GrayCo be part of your home this year.\n\n' + LINE; },
  wintertravel: function(){ return 'Going out of town while it’s cold? ❄️ Before you lock up:\n\n1. Set the heat no lower than 55.\n2. Open the cabinet doors under the sinks.\n3. Ask a neighbor to look in on the house.\n\n' + LINE; }
};
function day0(iso){ const q = iso.split('-').map(Number); return q; }
/* every post whose window touches now … now + days: [{ key, id, title, day, at (ms), end (ms), caption, image }] */
function due(nowMs, days){
  const y0 = C.ctParts(nowMs).y, out = [];
  [y0, y0 + 1].forEach(function(y){ LIST.forEach(function(h){
    if (SKIP['hol_' + y + '_' + h[0]]) return;
    const d = h[2](y), q = day0(d), at = C.ctToMs(q[0], q[1], q[2], HOUR, 0), e = new Date(Date.UTC(q[0], q[1] - 1, q[2] + h[3])), end = C.ctToMs(e.getUTCFullYear(), e.getUTCMonth() + 1, e.getUTCDate(), END_HOUR, 0);
    if (end <= nowMs || at - nowMs > (days == null ? LEAD_DAYS : days) * 864e5) return;
    out.push({ key: h[0], id: 'hol_' + y + '_' + h[0], title: h[1], day: d, at: at, end: end, caption: h[4](y) + '\n\n#GrayCo #MidSouth #BartlettTN', image: IMG + h[0] + '.jpg', video: VIDEO[h[0]] ? IMG + h[0] + '.mp4' : '' });
    if (SECOND[h[0]]) out.push({ key: h[0], b: true, id: 'hol_' + y + '_' + h[0] + '_b', title: h[1] + ' (design 2)', day: d, at: at + LATER, end: end, caption: WORDS_B[h[0]](y) + '\n\n#GrayCo #MidSouth #BartlettTN', image: IMG + h[0] + '_b.jpg', video: SECOND[h[0]].v ? IMG + h[0] + '_b.mp4' : '' });
  }); });
  return out.sort(function(a, b){ return a.at - b.at; });
}
function M(){ return require('./mkt.js'); }
function core(){ return require('../portal.js')._core; }

async function draft(o){
  o = o || {}; const nowMs = o.now || Date.now(), m = M(), want = due(nowMs, LEAD_DAYS), made = [];
  const doc = await m.readDoc(), has = function(id){ return !!(doc.posts && doc.posts[id]); };   /* a deleted one counts: never made again */
  const nets = (function(){ const a = arr((m._cfg(doc).autopilot || {}).networks).filter(function(n){ return /^(facebook|instagram|gbp)$/.test(n); }); return a.length ? a : ['facebook', 'instagram', 'gbp']; })();
  /* no second design once the day's other one was approved */
  const other = function(x){ const r = (doc.posts || {})[x.b ? x.id.replace(/_b$/, '') : x.id + '_b']; return !!r && /^(approved|posting|posted)$/.test(s(r.status)); };
  const fresh = want.filter(function(x){ return !has(x.id) && !other(x); });
  /* patch BESTTIME: a greeting goes out at 9 AM; with enough numbers of our own at our best hour of that weekday, noon at the latest (design 2 follows six hours later) */
  const BT = require('./besttime.js'), T = BT.tableOf(doc, nowMs), tw = {};
  fresh.forEach(function(x){ const wd = new Date(x.day + 'T12:00:00Z').getUTCDay(), p = BT.pick(nets, wd, T, BT.trendOf(doc)); if (p.why !== 'own' || p.h > 12) return; x.at += (p.h - HOUR) * 36e5; if (!x.b) tw[x.id] = BT.stamp(new Date(x.at).toISOString(), p); });
  if (fresh.length) {
    const w = await m.update(function(d){ const ch = []; fresh.forEach(function(x){ if (d.posts && d.posts[x.id]) return;
      ch.push(m._put(d, 'posts', { id: x.id, title: x.title, kind: 'holiday', holiday: x.key, caption: x.caption, photoRef: x.image, videoRef: x.video, networks: nets, scheduleAt: new Date(x.at).toISOString(), timeWhy: tw[x.id] || { at: new Date(x.at).toISOString(), t: x.b ? 'The afternoon of the holiday' : 'The morning of the holiday' }, expireAt: new Date(x.end).toISOString(), status: 'draft', createdAt: new Date(nowMs).toISOString() })); }); return ch; });
    if (!w.ok) return { ok: false, error: 'busy' };
  }
  /* a draft that never reached ✅ Approvals (a busy save) is tried again on the next run */
  const now2 = fresh.length ? await m.readDoc() : doc;
  for (const x of want) {
    const r = m._get(now2, 'posts', x.id); if (!r || s(r.status) !== 'draft' || +r.submits > 0) continue;
    try { const q = await m.queueForApproval({ kind: 'social_post', recId: x.id, system: true }, { email: 'autopilot@grayco-cs.com', role: 'admin' }, o.core || core()); if (q && q.status === 200) made.push(x.id); } catch (e) {}
  }
  return { ok: true, made: made };
}
/* the owner posted this one himself (12/24): not made, and one already waiting or approved is closed, never posted */
const SKIP = { hol_2026_wintertravel: 1 };
function passed(rec, nowMs){ return !!(rec && rec.holiday && (Date.parse(rec.expireAt || 0) <= nowMs || SKIP[s(rec.id).replace(/_b$/, '')])); }
/* one design was approved: the other one of that day leaves ✅ Approvals (a person may still have approved both — then both stand) */
async function pickOne(o){
  const nowMs = o.now || Date.now(), m = M(), doc = await m.readDoc(), P = m._recs(doc, 'posts').filter(function(r){ return r && r.holiday && /^hol_\d{4}_/.test(s(r.id)); }), base = function(r){ return s(r.id).replace(/_b$/, ''); };
  const drop = P.filter(function(r){ return /^(draft|waiting)$/.test(s(r.status)) && P.some(function(x){ return x !== r && base(x) === base(r) && /^(approved|posting|posted)$/.test(s(x.status)); }); }); if (!drop.length) return 0;
  const ids = drop.map(function(r){ return s(r.apprId); }).filter(Boolean), at = new Date(nowMs).toISOString(), why = 'The other design was picked.';
  await m.update(function(d){ return drop.map(function(x){ const r = m._get(d, 'posts', x.id); if (!r || !/^(draft|waiting)$/.test(s(r.status))) return null; r.status = 'expired'; r.lastError = why; return ['posts', x.id]; }).filter(Boolean); });
  if (ids.length) await (o.core || core()).kvListUpdate('gc_approval_queue', function(l){ let n = 0; arr(l).forEach(function(x){ if (x && ids.indexOf(s(x.id)) >= 0 && x.status === 'waiting') { x.status = 'expired'; x.expiredAt = at; x.updatedAt = at; x.note = why; n++; } }); return n ? { list: l } : null; });
  return drop.length;
}
/* a post made before its video was ready gets the video while it still waits for a yes (never after) */
async function addVideos(o, want){
  const m = M(), doc = await m.readDoc(), w = want.filter(function(x){ const r = m._get(doc, 'posts', x.id); return x.video && r && !r.deleted && /^(draft|waiting)$/.test(s(r.status)) && !s(r.videoRef) && s(r.photoRef) === x.image; }); if (!w.length) return 0;
  await m.update(function(d){ return w.map(function(x){ const r = m._get(d, 'posts', x.id); if (!r || !/^(draft|waiting)$/.test(s(r.status)) || s(r.videoRef)) return null; r.videoRef = x.video; return ['posts', x.id]; }).filter(Boolean); });
  const by = {}; w.forEach(function(x){ const r = m._get(doc, 'posts', x.id); if (s(r.apprId)) by[s(r.apprId)] = x.video; });
  await (o.core || core()).kvListUpdate('gc_approval_queue', function(l){ let n = 0; arr(l).forEach(function(x){ if (x && by[s(x.id)] && x.status === 'waiting') { x.meta = Object.assign({}, x.meta, { video: by[s(x.id)] }); x.updatedAt = new Date(o.now || Date.now()).toISOString(); n++; } }); return n ? { list: l } : null; });
  return w.length;
}
async function sweep(o){
  o = o || {}; const nowMs = o.now || Date.now(), m = M(), doc = await m.readDoc();
  const old = m._recs(doc, 'posts').filter(function(r){ return passed(r, nowMs) && /^(draft|waiting|approved|failed)$/.test(s(r.status)); });
  if (!old.length) return { closed: 0 };
  const ids = old.map(function(r){ return s(r.apprId); }).filter(Boolean), at = new Date(nowMs).toISOString();
  await m.update(function(d){ return old.map(function(x){ const r = m._get(d, 'posts', x.id); if (!r) return null; r.status = 'expired'; r.lastError = SKIP[s(r.id).replace(/_b$/, '')] ? 'Skipped: GrayCo already posted this one.' : 'The day passed before it was posted.'; return ['posts', x.id]; }).filter(Boolean); });
  const K = o.core || core();
  if (ids.length) await K.kvListUpdate('gc_approval_queue', function(l){ let n = 0; arr(l).forEach(function(x){ if (x && ids.indexOf(s(x.id)) >= 0 && x.status === 'waiting') { x.status = 'expired'; x.expiredAt = at; x.updatedAt = at; x.note = 'The day passed — nothing was posted.'; n++; } }); return n ? { list: l } : null; });
  return { closed: old.length };
}
async function scheduled(o){ o = o || {}; const a = await sweep(o); await pickOne(o); const b = await draft(o); await addVideos(o, due(o.now || Date.now(), LEAD_DAYS)); return { closed: a.closed, made: b.made || [], error: b.error || '' }; }
module.exports = { SKIP: SKIP, LIST: LIST, SECOND: SECOND, VIDEO: VIDEO, WORDS_B: WORDS_B, IMG: IMG, pickOne: pickOne, LEAD_DAYS: LEAD_DAYS, due: due, draft: draft, sweep: sweep, scheduled: scheduled, passed: passed, easter: easter };
