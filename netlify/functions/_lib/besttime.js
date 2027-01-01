/* netlify/functions/_lib/besttime.js — patch BESTTIME: the one rule for "when does a post go out", and the numbers behind it.

   Owner (12/28): "when we post marketing posts we need the correct data when it's best to post for most impressions etc Google and Facebook data".

   WHO ASKS HERE: the post calendar (postcal.js), the week plan (soc.js slotsFor), the month plan (mktplan.js timeFor), the review thank-you
   (mkt.js autoCfg().times), the before / after draft (mktfeat.js), the holiday posts (holpost.js) and the time a new post starts with on the page.
   A time a person typed always stays. Ad money has its own rules (mkttrends.js, mktplan.js) and always an Admin's yes.

   THE RULE, for each network and weekday, 7 AM to 7 PM in Memphis:
     1 our own posts: views first (then people reached, then likes and comments), when there are enough: 12 posts, in 4 different weeks, and two
       hours that were each tried 3 times in 3 different weeks. The middle value of an hour counts, not the average, and few posts are pulled
       towards the usual time, so one lucky post never wins. Two posts within 15 minutes count as one.
     2 Instagram only: the hours our followers are online.
     3 the usual best time (the public studies named in postcal.js).
   Nearly the same result → likes and comments, followers online, then when people contact us (mkttrends.js), then the usual time.

   THE NUMBERS (read once a day by mkt2-scheduled.js; read only; counts and times, never a name; the key stays in the request header):
     Facebook Page  /{page}/published_posts of 180 days, also posts made by hand: post_media_view (views), post_total_media_view_unique (viewers),
                    post_clicks, reactions, comments, shares. The older post_impressions metrics ended on 15 Nov 2025, for every version. Facebook
                    has no "followers online" for a Page any more (page_fans_online ended in September 2024).
     Instagram      /{ig}/media: views, reach, total_interactions; /{ig}/insights online_followers (the last 30 days, from 100 followers on)
     Google         Business Profile Performance API, by day: how often we were seen on Maps and Search, calls, website clicks. Google has no
                    numbers by hour and none per post, so the hour for Google is the usual one, and it says so.
   A metric that is refused is left out quietly; no answer, or a sign-in that ended, keeps the numbers of the last good day. */
'use strict';
const C = require('./mkt-content.js');
const KEY = 'gc_mkt_besttime';                       /* service-only: gc_lead_inbox_kv */
const DAY = 864e5, LOOK = 180, FRESH = 2 * DAY;       /* a post younger than two days still collects views: not counted yet */
const H0 = 7, H1 = 18;                               /* the hours a post may start: 7 AM … 6 PM, over before 7 PM */
const MIN_POSTS = 12, MIN_WEEKS = 4, MIN_HOUR = 3, PULL = 4, NEAR = 0.05;
/*            Sun   Mon   Tue   Wed   Thu   Fri   Sat   (hours, Central; the sources are in postcal.js) */
const USUAL = {
  facebook:  [12,   12,   12,   12,   12,   11,   10],
  instagram: [12,   14,   13,   13,   12,   12,   11],
  gbp:       [10,    9,    9,    9,    9,    9,   10]
};
const NETL = { facebook: 'Facebook', instagram: 'Instagram', gbp: 'Google', tiktok: 'TikTok', linkedin: 'LinkedIn' };
const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MOST = { v: 'most views on our ', r: 'most people reached on our ', e: 'most likes and comments on our ' };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ const n = +v; return isFinite(n) ? n : 0; }
function ms(v){ return Date.parse(s(v)) || 0; }
function iso(t){ return new Date(t).toISOString(); }
const _D = { fetch: function(u, o){ return fetch(u, o); }, now: function(){ return Date.now(); }, M: function(){ return require('./mkt.js'); }, SO: function(){ return require('./social.js'); }, keys: function(){ return require('./mktkeys.js').loadEnv(); },
  kvGet: function(k){ return require('../bid-inbox.js')._lib.kvGet(k); }, kvPut: function(k, f){ return require('../bid-inbox.js')._lib.kvCas(k, f); } };
/* a time from Facebook / Instagram ("…T18:00:00+0000"); without a zone it is UTC, as their docs say */
function when(v){ v = s(v); if (!v) return 0; if (/T[\d:.]+$/.test(v)) v += 'Z'; return Date.parse(v.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) || 0; }
function hourL(h){ return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
function clock(t){ const p = C.ctParts(t); return (p.h % 12 || 12) + (p.mi ? ':' + ('0' + p.mi).slice(-2) : '') + (p.h < 12 ? ' AM' : ' PM'); }
/* the weekday and the nearest full hour, in Memphis (summer time and winter time each by its own day) */
function slotOf(t){ const p = C.ctParts(t + 30 * 60e3); return { h: p.h, wd: new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(), wk: Math.floor((Date.UTC(p.y, p.mo - 1, p.d) / DAY + 3) / 7) }; }
function mid(l){ if (!l.length) return 0; const a = l.slice().sort(function(x, y){ return x - y; }), i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; }
function weekend(wd){ return wd === 0 || wd === 6; }
function engaged(x){ return num(x.likes) + 2 * num(x.comments) + 3 * num(x.shares) + 2 * num(x.clicks); }

/* ══ 1. the rule ══ */
/* our posts in the CRM with their numbers → { net: [[time, views, reached, likes and comments], …] } */
function crmRows(posts){
  const out = {};
  arr(posts).forEach(function(p){ if (!p || s(p.status) !== 'posted' || !p.insights) return; const r = p.results || {};
    Object.keys(r).forEach(function(n){ const i = p.insights[n], t = r[n] && r[n].ok ? ms(r[n].at) || ms(p.postedAt) : 0; if (!i || !t || typeof i !== 'object') return; (out[n] = out[n] || []).push([t, num(i.views) > 0 ? num(i.views) : null, num(i.reach) > 0 ? num(i.reach) : null, engaged(i)]); }); });
  return out;
}
/* two posts at the same time are one: nobody can tell which of them the views belong to */
function counted(rows, now){
  const l = arr(rows).filter(function(r){ return Array.isArray(r) && r[0] > now - LOOK * DAY && r[0] < now - FRESH; }).sort(function(a, b){ return a[0] - b[0]; }), out = [];
  const avg = function(a, b){ return a == null ? b : b == null ? a : (a + b) / 2; };
  l.forEach(function(r){ const x = out[out.length - 1]; if (x && r[0] - x[0] <= 15 * 60e3) { x[1] = avg(x[1], r[1]); x[2] = avg(x[2], r[2]); x[3] = avg(x[3], r[3]); } else out.push(r.slice(0, 4)); });
  return out;
}
function usualHour(net, wd){ return (USUAL[net] || USUAL.facebook)[wd]; }
function lean(net, wd, h){ return 0.06 * (1 - Math.abs(h - usualHour(net, wd)) / 12); }
/* one network → { n, weeks, metric, days: [{ s: [score per hour], c: [posts per hour], l: [level per hour] }], enough, why } */
function learn(net, rows, now){
  const all = counted(rows, now), have = function(i){ return all.filter(function(r){ return r[i] != null; }); };
  const i = have(1).length >= MIN_POSTS ? 1 : have(2).length >= MIN_POSTS ? 2 : 3, use = have(i), out = { n: use.length, weeks: 0, metric: ['', 'v', 'r', 'e'][i], enough: false, why: '' };
  if (i === 3 && all.length > use.length) out.n = all.length;
  const med = mid(use.map(function(r){ return r[i]; })), em = mid(all.map(function(r){ return r[3] || 0; })), pts = use.map(function(r){ const q = slotOf(r[0]); return { h: q.h, wd: q.wd, wk: q.wk, x: Math.log((r[i] + 1) / (med + 1)), e: Math.log(((r[3] || 0) + 1) / (em + 1)) }; });
  const weeks = {}; pts.forEach(function(p){ weeks[p.wk] = 1; }); out.weeks = Object.keys(weeks).length;
  if (out.n < MIN_POSTS) { out.why = 'few'; return out; }
  if (out.weeks < MIN_WEEKS) { out.why = 'weeks'; return out; }
  if (!use.some(function(r){ return r[i] > 0; })) { out.why = 'flat'; return out; }
  const cell = function(f){ const g = {}; pts.forEach(function(p){ if (p.h < H0 || p.h > H1 || !f(p)) return; (g[p.h] = g[p.h] || []).push(p); }); const o = {}; Object.keys(g).forEach(function(h){ const w = {}; g[h].forEach(function(p){ w[p.wk] = 1; }); if (g[h].length >= MIN_HOUR && Object.keys(w).length >= MIN_HOUR) o[h] = { n: g[h].length, x: mid(g[h].map(function(p){ return p.x; })), e: mid(g[h].map(function(p){ return p.e; })) }; }); return o; };
  const any = cell(function(){ return true; }), grp = [cell(function(p){ return !weekend(p.wd); }), cell(function(p){ return weekend(p.wd); })], two = function(o){ return Object.keys(o).length >= 2; };
  out.days = [0, 1, 2, 3, 4, 5, 6].map(function(wd){
    const g = grp[weekend(wd) ? 1 : 0], base = two(g) ? g : two(any) ? any : null, lv = base === g ? 'group' : 'all', d = cell(function(p){ return p.wd === wd; }), r = { s: [], c: [], l: [], e: [] };
    for (let h = H0; h <= H1; h++) {
      const k = h - H0, b = base && base[h]; r.c[k] = pts.filter(function(p){ return p.wd === wd && p.h === h; }).length;
      let sc = b ? (b.n * b.x + PULL * lean(net, wd, h)) / (b.n + PULL) : null; r.l[k] = b ? lv : ''; r.e[k] = b ? b.e : 0;
      if (base && d[h]) { sc = (d[h].n * d[h].x + PULL * (sc == null ? lean(net, wd, h) : sc)) / (d[h].n + PULL); r.l[k] = 'day'; r.e[k] = d[h].e; }
      r.s[k] = sc == null ? null : Math.round(sc * 1000) / 1000;
    }
    return r; });
  out.enough = out.days.some(function(r){ return r.s.some(function(x){ return x != null; }); }); if (!out.enough) { delete out.days; out.why = 'hours'; }
  return out;
}
/* the hours our Instagram followers are online: { ymd: [24 counts] } → [7][12] (null: too few days) */
function onlineTable(days){
  const by = {}; Object.keys(obj(days)).forEach(function(d){ const wd = new Date(d + 'T12:00:00Z').getUTCDay(), v = arr(days[d]); if (v.length === 24 && v.some(function(x){ return x > 0; })) (by[wd] = by[wd] || []).push(v); });
  const out = [0, 1, 2, 3, 4, 5, 6].map(function(wd){ let l = by[wd] || [], day = true; if (l.length < 3) { day = false; l = []; Object.keys(by).forEach(function(k){ if (weekend(+k) === weekend(wd)) l = l.concat(by[k]); }); } if (l.length < (day ? 3 : 4)) return null; const o = []; for (let h = H0; h <= H1; h++) o.push(Math.round(mid(l.map(function(v){ return num(v[h]); })))); return { day: day, v: o }; });
  return out.some(Boolean) ? out : null;
}
function usualSay(net, L){
  if (net === 'gbp') return 'Usual best time. Google gives no numbers by hour';
  if (!USUAL[net]) return 'Usual best time';
  const n = L ? num(L.n) : 0, w = s(L && L.why);
  if (n < MIN_POSTS) return 'Usual best time. Not enough of our own numbers yet (' + n + ' of ' + MIN_POSTS + ' posts)';
  if (w === 'weeks') return 'Usual best time. Our ' + n + ' posts are from only ' + (L.weeks === 1 ? 'one week' : L.weeks + ' weeks') + ' so far';
  if (w === 'flat') return 'Usual best time. Our ' + n + ' posts have no views or likes to compare yet';
  return 'Usual best time. Our ' + n + ' posts went out at too few different hours to compare';
}
/* keep only the best of a list by one value; the small difference that still counts as equal is tol */
function keepBest(l, f, tol){ const m = Math.max.apply(null, l.map(f)); return l.filter(function(x){ return f(x) >= m - (tol || 0); }); }
/* nets: one network, or all of a post that goes out at one time · wd: 0 = Sunday · T: the table · trend: when people contact us (only breaks a tie)
   → { h, why: 'own' | 'online' | 'usual', d: 'Tuesday 12 PM' or '', t: 'most views on our Facebook (31 posts)' } */
function pick(nets, wd, T, trend){
  nets = arr(nets).length ? arr(nets) : ['facebook']; const N = obj(T && T.nets), leads = trend && trend.on !== false && trend.days && trend.days[wd] != null ? +trend.days[wd] : null, first = nets.filter(function(n){ return USUAL[n]; })[0] || nets[0];
  const own = nets.filter(function(n){ const d = N[n] && N[n].enough && arr(N[n].days)[wd]; return !!d && d.s.some(function(x){ return x != null; }); }), on = N.instagram && N.instagram.online && N.instagram.online[wd];
  if (own.length) {
    let l = []; for (let h = H0; h <= H1; h++) { const k = h - H0, got = own.filter(function(n){ return N[n].days[wd].s[k] != null; }); if (!got.length) continue; l.push({ h: h, k: k, got: got.length, x: own.reduce(function(a, n){ const v = N[n].days[wd].s[k]; return a + (v == null ? lean(n, wd, h) : v); }, 0) / own.length, e: got.reduce(function(a, n){ return a + num(N[n].days[wd].e[k]); }, 0) / got.length }); }
    l = keepBest(l, function(x){ return x.x; }, NEAR); if (l.length > 1) l = keepBest(l, function(x){ return x.e; }, NEAR);
    if (l.length > 1 && on && nets.indexOf('instagram') >= 0) { const top = Math.max.apply(null, on.v) || 1; l = keepBest(l, function(x){ return num(on.v[x.k]) / top; }, 0.05); }
    if (l.length > 1 && leads != null) l = keepBest(l, function(x){ return -Math.abs(x.h - leads); });
    if (l.length > 1) l = keepBest(l, function(x){ return -Math.abs(x.h - usualHour(first, wd)); });
    const b = l[0], lead = own.filter(function(n){ return N[n].days[wd].s[b.k] != null; }).sort(function(a, c){ return N[c].days[wd].s[b.k] - N[a].days[wd].s[b.k]; }), same = own.filter(function(n){ return lead.indexOf(n) >= 0 && N[n].metric === N[lead[0]].metric; }), lv = N[lead[0]].days[wd].l[b.k];
    const d = (lv === 'day' ? WDL[wd] + ' ' : lv === 'group' ? (weekend(wd) ? 'Weekends ' : 'Weekdays ') : '') + hourL(b.h), t = same.length > 1 ? MOST[N[same[0]].metric] + same.map(function(n){ return NETL[n]; }).join(' and ') + ' together (' + same.reduce(function(a, n){ return a + N[n].n; }, 0) + ' posts)' : MOST[N[lead[0]].metric] + NETL[lead[0]] + ' (' + N[lead[0]].n + ' posts)';
    return { h: b.h, why: 'own', d: d, t: t };
  }
  if (on && nets.indexOf('instagram') >= 0) { let k = 0; on.v.forEach(function(x, i){ if (x > on.v[k]) k = i; }); return { h: H0 + k, why: 'online', d: (on.day ? WDL[wd] : weekend(wd) ? 'Weekends' : 'Weekdays') + ' ' + hourL(H0 + k), t: 'when most of our Instagram followers are online' }; }
  const cnt = nets.filter(function(n){ return n === 'facebook' || n === 'instagram'; }).sort(function(a, b){ return num(N[b] && N[b].n) - num(N[a] && N[a].n); })[0] || first;
  return { h: usualHour(first, wd), why: 'usual', d: '', t: usualSay(cnt, N[cnt]) };
}
function say(p){ return p ? (p.d ? p.d + ': ' : '') + p.t : ''; }

/* ══ 2. the table everybody uses: written once a day; before the first day it comes from the posts in the CRM ══ */
function build(posts, st, now){
  now = now || _D.now(); st = obj(st); const crm = crmRows(posts), S = obj(st.nets), nets = {};
  ['facebook', 'instagram'].forEach(function(n){ const x = obj(S[n]), rows = arr(x.rows), L = learn(n, rows.length ? rows : crm[n], now); L.state = s(x.state); if (x.readAt) L.readAt = x.readAt; if (x.part) L.part = true; nets[n] = L; });
  const on = onlineTable(obj(S.instagram).online); if (on) nets.instagram.online = on;
  const g = obj(S.gbp), gd = arr(g.days), w = [0, 1, 2, 3, 4, 5, 6].map(function(){ return { n: 0, see: 0, calls: 0, clicks: 0 }; });
  gd.forEach(function(x){ const q = w[new Date(x[0] + 'T12:00:00Z').getUTCDay()]; q.n++; q.see += num(x[1]); q.calls += num(x[2]); q.clicks += num(x[3]); });
  nets.gbp = { n: 0, state: s(g.state) }; if (g.readAt) nets.gbp.readAt = g.readAt; if (gd.length >= 28) nets.gbp.week = w.map(function(q){ return q.n ? [Math.round(q.see / q.n), Math.round(q.calls / q.n * 10) / 10, Math.round(q.clicks / q.n * 10) / 10] : [0, 0, 0]; });
  return { id: 'best', v: 1, builtAt: iso(now), nets: nets };
}
function fromPosts(posts, now){ return build(posts, null, now); }
function tableOf(doc, now){ const b = doc && doc.cfg && doc.cfg.best; if (b && !b.del && b.v === 1 && b.nets) return b; const m = obj(doc && doc.posts); return build(Object.keys(m).map(function(k){ return m[k]; }).filter(function(p){ return p && !p.del; }), null, now); }
function trendOf(doc){ return obj(doc && doc.cfg && doc.cfg.main).trendTimes || null; }
/* the weekly times a draft is put on (review thank-you, before / after, the time a new post starts with): the days stay, the hour is the rule's. A
   person's own saved hours stay as long as there are no numbers of our own. */
function times(doc, nets, T){
  T = T || tableOf(doc); const a = arr(obj(obj(doc && doc.cfg && doc.cfg.main).autopilot).times), mine = a.length > 0;
  return (mine ? a : C.DEFAULT_TIMES).map(function(x){ const p = pick(nets || ['facebook'], +x.d, T, trendOf(doc)); return p.why === 'usual' && mine ? { d: +x.d, h: +x.h, m: +x.m || 0, why: 'set', t: '' } : { d: +x.d, h: p.h, m: 0, why: p.why, t: say(p) }; });
}
/* where the time of a post comes from, kept on the post; it counts only while the post still has that time */
function stamp(at, p){ return { at: s(at), t: say(p), why: p.why }; }
function wdOf(t){ const p = C.ctParts(t); return { wd: new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(), h: p.h, mi: p.mi }; }
/* the next of the weekly times → { at, timeWhy } */
function next(fromMs, doc, nets){ const T = times(doc, nets), at = C.nextSlots(fromMs, 1, T)[0] || ''; if (!at) return { at: '', timeWhy: null }; const q = wdOf(ms(at)), x = T.filter(function(y){ return y.d === q.wd && y.h === q.h; })[0]; return { at: at, timeWhy: x && x.t ? { at: at, t: x.t, why: x.why } : null, own: !!(x && /^(own|online)$/.test(x.why)) }; }
/* the words for a card: one line, or one line per network when they go out at different hours */
function whyOf(rec, doc, T){
  if (!rec || !ms(rec.scheduleAt)) return ''; const w = obj(rec.timeWhy), same = s(w.at) === s(rec.scheduleAt), by = obj(rec.whyAt), n = require('./postcal.js').netAt(rec);
  if (n) { const ks = Object.keys(n).sort(function(a, b){ return ms(n[a]) - ms(n[b]); }), typed = ks.length && ks.every(function(k){ return by[k] === 'typed'; }); if (typed) return 'Time picked by hand'; const b = same ? obj(w.by) : {}; return ks.map(function(k){ return NETL[k] + ' ' + clock(ms(n[k])) + (b[k] ? ': ' + b[k] : ''); }).join('\n'); }
  if (same && w.t) return s(w.t);
  const q = wdOf(ms(rec.scheduleAt)), p = pick(rec.networks, q.wd, T || tableOf(doc), trendOf(doc)); return p.h === q.h && !q.mi ? say(p) : '';
}

/* ══ 3. the numbers ══ */
const FB_SETS = [['post_media_view', 'post_total_media_view_unique', 'post_clicks'], ['post_media_view'], ['post_impressions', 'post_impressions_unique', 'post_clicks'], []];
const IG_SETS = [['views', 'reach', 'total_interactions'], ['reach', 'total_interactions'], ['reach'], []];
function graph(){ return 'https://graph.facebook.com/' + (s(process.env.META_GRAPH_VERSION) || 'v21.0'); }
/* what a refusal means (never the network's own text: it can carry an address or a key) */
function kind(r){
  if (r.ok) return 'ok'; const e = obj(obj(r.j).error), c = +e.code || 0, m = s(e.message).toLowerCase();
  if (c === 190 || c === 102 || c === 467) return 'expired'; if (c === 4 || c === 17 || c === 32 || c === 613 || c === 80001 || c === 80002 || r.status === 429) return 'limit';
  if (c === 1 && /reduce the amount/.test(m)) return 'size'; if (c === 10 || c === 3 || (c >= 200 && c <= 299) || /permission/.test(m)) return 'perm'; if (c === 100 || c === 12) return 'metric';
  return 'down';
}
async function get(url, tok, left){
  try { const r = await _D.fetch(url, { method: 'GET', headers: { Authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(Math.max(1500, Math.min(9000, left))) }); let j = {}; try { j = await r.json(); } catch (e) {} return { ok: !!r.ok && !obj(j).error, status: r.status, j: obj(j) }; } catch (e) { return { ok: false, status: 0, j: {} }; }
}
function vals(x){ const o = {}; arr(obj(x && x.insights).data || (x && x.data)).forEach(function(m){ let v = m && m.total_value ? m.total_value.value : arr(m && m.values)[0] && m.values[0].value; if (v != null && typeof v !== 'object' && isFinite(+v)) o[s(m.name)] = +v; }); return o; }
function first(o, ks){ for (const k of ks) if (o[k] != null) return o[k]; return null; }
function cnt(x){ return num(obj(obj(x).summary).total_count); }
/* newest first, page by page; an answer that stops half way keeps what the last good day had for the older posts */
function join(rows, old, whole, since){ const low = rows.length ? Math.min.apply(null, rows.map(function(r){ return r[0]; })) : Infinity; return rows.concat(whole ? [] : arr(old).filter(function(r){ return r[0] < low && r[0] > since; })).sort(function(a, b){ return b[0] - a[0]; }).slice(0, 1200); }

async function readFacebook(page, tok, was, end){
  const now = _D.now(), since = now - LOOK * DAY, rows = []; let set = 0, plain = false, noNums = false, lim = 50, after = '', pages = 0, whole = false, bad = '';
  while (pages < 40) {
    if (_D.now() > end) { bad = rows.length ? 'part' : 'down'; break; }
    const f = ['id', 'created_time'].concat(plain ? [] : ['shares', 'reactions.limit(0).summary(true)', 'comments.limit(0).summary(true)'], FB_SETS[set].length ? ['insights.metric(' + FB_SETS[set].join(',') + ')'] : []);
    const r = await get(graph() + '/' + encodeURIComponent(page) + '/published_posts?fields=' + encodeURIComponent(f.join(',')) + '&since=' + Math.floor(since / 1000) + '&limit=' + lim + (after ? '&after=' + encodeURIComponent(after) : ''), tok, end - _D.now()), k = kind(r);
    if (k === 'metric' && set < 3) { set++; continue; }
    if (k === 'perm' && set < 3) { set = 3; noNums = true; continue; }
    if (k === 'perm' && !plain) { plain = true; continue; }
    if (k === 'size' && lim > 10) { lim = Math.max(10, lim >> 1); continue; }
    if (k !== 'ok') { bad = k; break; }
    pages++; let old = false; arr(r.j.data).forEach(function(x){ const t = when(x && x.created_time); if (!t) return; if (t < since) { old = true; return; } const v = vals(x); rows.push([t, first(v, ['post_media_view', 'post_impressions']), first(v, ['post_total_media_view_unique', 'post_impressions_unique']), plain ? null : cnt(x.reactions) + 2 * cnt(x.comments) + 3 * num(obj(x.shares).count) + 2 * num(v.post_clicks)]); });
    after = s(obj(obj(r.j.paging).cursors).after); if (old || !after || !obj(r.j.paging).next) { whole = true; break; }
  }
  if (!whole && !rows.length) return Object.assign({}, was, { state: bad || 'down' });
  const all = join(rows, was.rows, whole, since), o = { state: noNums ? 'noperm' : all.length ? 'ok' : 'empty', readAt: iso(now), rows: all }; if (!whole) o.part = true; return o;
}
async function readInstagram(ig, tok, was, end){
  const now = _D.now(), since = now - LOOK * DAY, rows = [], todo = []; let set = 0, noNums = false, lim = 50, after = '', pages = 0, whole = false, bad = '';
  while (pages < 40) {
    if (_D.now() > end) { bad = rows.length ? 'part' : 'down'; break; }
    const f = ['id', 'timestamp', 'like_count', 'comments_count'].concat(IG_SETS[set].length ? ['insights.metric(' + IG_SETS[set].join(',') + ')'] : []);
    const r = await get(graph() + '/' + encodeURIComponent(ig) + '/media?fields=' + encodeURIComponent(f.join(',')) + '&limit=' + lim + (after ? '&after=' + encodeURIComponent(after) : ''), tok, end - _D.now()), k = kind(r);
    if (k === 'metric' && set < 3) { set = 3; continue; }   /* one old post without numbers refuses the whole page: then each post is asked by itself */
    if (k === 'perm' && set < 3) { set = 3; noNums = true; continue; }
    if (k === 'size' && lim > 10) { lim = Math.max(10, lim >> 1); continue; }
    if (k !== 'ok') { bad = k; break; }
    pages++; let old = false; arr(r.j.data).forEach(function(x){ const t = when(x && x.timestamp); if (!t) return; if (t < since) { old = true; return; } const v = vals(x), row = [t, first(v, ['views']), first(v, ['reach']), v.total_interactions != null ? v.total_interactions : num(x.like_count) + 2 * num(x.comments_count)]; rows.push(row); if (set === 3 && !noNums) todo.push([row, s(x.id)]); });
    after = s(obj(obj(r.j.paging).cursors).after); if (old || !after || !obj(r.j.paging).next) { whole = true; break; }
  }
  if (!whole && !rows.length) return Object.assign({}, was, { state: bad || 'down' });
  /* one by one, eight at a time: the ones never read first; a post older than a month keeps its number */
  const had = {}; arr(was.rows).forEach(function(r){ if (r[1] != null || r[2] != null) had[r[0]] = r; });
  let q = todo.filter(function(x){ const h = had[x[0][0]]; if (h) { x[0][1] = h[1]; x[0][2] = h[2]; x[0][3] = Math.max(num(x[0][3]), num(h[3])); } return !h || x[0][0] > now - 30 * DAY; }).sort(function(a, b){ return (had[a[0][0]] ? 1 : 0) - (had[b[0][0]] ? 1 : 0); }), one = 0;
  while (q.length && _D.now() < end && !noNums) { const part = q.slice(0, 8); q = q.slice(8); await Promise.all(part.map(async function(x){ let r = await get(graph() + '/' + encodeURIComponent(x[1]) + '/insights?metric=' + IG_SETS[one].join(','), tok, end - _D.now()), k = kind(r); if (k === 'metric' && one < 2) r = await get(graph() + '/' + encodeURIComponent(x[1]) + '/insights?metric=reach', tok, end - _D.now()); k = kind(r); if (k === 'perm') { noNums = true; return; } if (k !== 'ok') return; const v = vals(r.j); if (v.views != null) x[0][1] = v.views; if (v.reach != null) x[0][2] = v.reach; if (v.total_interactions != null) x[0][3] = v.total_interactions; })); }
  const all = join(rows, was.rows, whole, since), o = { state: noNums ? 'noperm' : all.length ? 'ok' : 'empty', readAt: iso(now), rows: all, online: obj(was.online) }; if (!whole) o.part = true;
  if (!noNums && _D.now() < end) { const r = await get(graph() + '/' + encodeURIComponent(ig) + '/insights?metric=online_followers&period=lifetime', tok, end - _D.now()); if (kind(r) === 'ok') o.online = Object.assign({}, o.online, onlineDays(r.j)); }
  const keep = Object.keys(o.online).sort().slice(-70), k2 = {}; keep.forEach(function(d){ k2[d] = o.online[d]; }); o.online = k2;
  return o;
}
/* the hours count from the start of the day the answer belongs to (its own end time minus a day), so no time zone is guessed */
function onlineDays(j){
  const by = {}; arr(j.data).forEach(function(m){ if (s(m && m.name) !== 'online_followers') return; arr(m.values).forEach(function(v){ const e = when(v && v.end_time), x = obj(v && v.value), ks = Object.keys(x); if (!e || ks.length < 12) return; ks.forEach(function(h){ if (!/^\d+$/.test(h) || +h > 23) return; const p = C.ctParts(e - DAY + (+h) * 36e5 + 60e3), d = p.y + '-' + ('0' + p.mo).slice(-2) + '-' + ('0' + p.d).slice(-2); (by[d] = by[d] || {})[p.h] = num(x[h]); }); }); });
  const out = {}; Object.keys(by).forEach(function(d){ let ok = 0; for (let h = H0; h <= H1; h++) if (by[d][h] != null) ok++; if (ok < H1 - H0 + 1) return; out[d] = []; for (let h = 0; h < 24; h++) out[d].push(num(by[d][h])); }); return out;   /* a day we only have a part of is left out */
}
const SEEN = ['BUSINESS_IMPRESSIONS_DESKTOP_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH'];
async function readGoogle(loc, was, end){
  let tok = ''; try { tok = await _D.SO().googleToken(); } catch (e) { return Object.assign({}, was, { state: 'expired' }); }
  const now = _D.now(), a = new Date(now - LOOK * DAY), b = new Date(now - 2 * DAY), d = function(k, x){ return '&dailyRange.' + k + '.year=' + x.getUTCFullYear() + '&dailyRange.' + k + '.month=' + (x.getUTCMonth() + 1) + '&dailyRange.' + k + '.day=' + x.getUTCDate(); };
  const r = await get('https://businessprofileperformance.googleapis.com/v1/locations/' + encodeURIComponent(loc) + ':fetchMultiDailyMetricsTimeSeries?' + SEEN.concat(['CALL_CLICKS', 'WEBSITE_CLICKS']).map(function(m){ return 'dailyMetrics=' + m; }).join('&') + d('start_date', a) + d('end_date', b), tok, end - _D.now());
  if (!r.ok) return Object.assign({}, was, { state: r.status === 401 ? 'expired' : r.status === 403 || r.status === 404 ? 'noperm' : r.status === 429 ? 'limit' : 'down' });
  const by = {}; arr(r.j.multiDailyMetricTimeSeries).forEach(function(x){ arr(x && x.dailyMetricTimeSeries).forEach(function(m){ const i = SEEN.indexOf(m.dailyMetric) >= 0 ? 1 : m.dailyMetric === 'CALL_CLICKS' ? 2 : m.dailyMetric === 'WEBSITE_CLICKS' ? 3 : 0; if (!i) return; arr(obj(m.timeSeries).datedValues).forEach(function(v){ const q = obj(v && v.date); if (!q.year || !q.month || !q.day) return; const k = q.year + '-' + ('0' + q.month).slice(-2) + '-' + ('0' + q.day).slice(-2); (by[k] = by[k] || [k, 0, 0, 0])[i] += num(v.value); }); }); });
  const days = Object.keys(by).sort().map(function(k){ return by[k]; }); return { state: days.some(function(x){ return x[1] || x[2] || x[3]; }) ? 'ok' : 'empty', readAt: iso(now), days: days };
}
function linked(){ const e = process.env; return { facebook: !!(s(e.META_PAGE_ID) && s(e.META_PAGE_TOKEN)), instagram: !!(s(e.META_IG_USER_ID) && s(e.META_PAGE_TOKEN)), gbp: _D.SO().status().direct.gbp }; }
/* what is connected, as a short mark: a new connection is read the same hour, not tomorrow */
function mark(L){ const e = process.env; return require('crypto').createHash('sha256').update(JSON.stringify([L, L.facebook ? s(e.META_PAGE_TOKEN) : '', L.gbp ? s(e.GBP_REFRESH_TOKEN) : ''])).digest('hex').slice(0, 12); }
/* once a day (o.force: now) */
async function daily(o){
  o = o || {}; const now = _D.now(), end = now + (o.budgetMs || 15000); try { await _D.keys(); } catch (e) {}
  const L = linked(), mk = mark(L); let st = null; try { st = obj(await _D.kvGet(KEY)); } catch (e) { return { ok: false, error: 'read' }; }
  if (!o.force && st.mark === mk && now - ms(st.triedAt) < 20 * 36e5) return { ok: true, fresh: true };
  const W = obj(st.nets), out = { mark: mk, triedAt: iso(now), nets: {} }, off = function(x){ return Object.assign({}, obj(x), { state: 'off' }); }, e = process.env;
  out.nets.facebook = L.facebook ? await readFacebook(s(e.META_PAGE_ID), s(e.META_PAGE_TOKEN), obj(W.facebook), Math.min(end, now + (o.budgetMs || 15000) * 0.5)) : off(W.facebook);
  out.nets.instagram = !L.instagram ? off(W.instagram) : out.nets.facebook.state === 'expired' && L.facebook ? Object.assign({}, obj(W.instagram), { state: 'expired' }) : await readInstagram(s(e.META_IG_USER_ID), s(e.META_PAGE_TOKEN), obj(W.instagram), end - 2500);
  out.nets.gbp = L.gbp ? await readGoogle(s(e.GBP_LOCATION_ID), obj(W.gbp), Math.max(end, _D.now() + 2500)) : off(W.gbp);
  const w = await _D.kvPut(KEY, function(cur){ const c = obj(obj(cur).nets); Object.keys(out.nets).forEach(function(n){ if (out.nets[n].readAt !== iso(now) && c[n]) out.nets[n] = Object.assign({}, c[n], { state: out.nets[n].state }); }); return out; }); if (w && w.ok === false) return { ok: false, error: 'save' };
  const m = _D.M(), r = await m.update(function(doc){ const T = build(m._recs(doc, 'posts'), out, now), cur = doc.cfg && doc.cfg.best; T.times = times(doc, ['facebook', 'instagram'], T).map(function(x){ return { d: x.d, h: x.h, m: x.m, t: x.t, own: /^(own|online)$/.test(x.why) }; }); if (cur && cur.at) T.at = cur.at; (doc.cfg = doc.cfg || {}).best = T; return [['cfg', 'best']]; });
  const say2 = {}; Object.keys(out.nets).forEach(function(n){ say2[n] = [out.nets[n].state, arr(out.nets[n].rows || out.nets[n].days).length]; }); return { ok: r.ok !== false, nets: say2 };
}
/* what the "Best times to post" row shows; no key, no address, no amount of money */
async function view(role){
  try { await _D.keys(); } catch (e) {} const doc = await _D.M().readDoc(), T = tableOf(doc), L = linked(), tr = trendOf(doc), ay = !!s(process.env.AYRSHARE_API_KEY), nets = {}, need = []; let last = '';
  ['facebook', 'instagram', 'gbp'].forEach(function(n){ const x = obj(T.nets[n]), st = !L[n] ? (ay ? 'other' : 'off') : s(x.state) === 'off' ? '' : s(x.state); if (s(x.readAt) > last) last = s(x.readAt);
    nets[n] = { l: NETL[n], state: st, n: num(x.n), need: MIN_POSTS, weeks: num(x.weeks), enough: !!x.enough, metric: s(x.metric), readAt: s(x.readAt), days: [0, 1, 2, 3, 4, 5, 6].map(function(wd){ const p = pick([n], wd, T, tr); return { h: p.h, why: p.why, t: say(p) }; }) };
    if (x.enough) nets[n].grid = x.days.map(function(d){ return d.s.map(function(v, i){ return v == null ? null : [Math.round((Math.exp(v) - 1) * 100), d.c[i]]; }); }); if (x.online) nets[n].online = x.online.map(function(d){ return d ? d.v : null; }); if (x.week) nets[n].week = x.week;
  });
  /* one plain line for each thing that is missing; Facebook and Instagram are one sign-in, so one line when both miss the same */
  const F = nets.facebook.state, I = nets.instagram.state, who = F === I ? 'Facebook and Instagram' : '', line = function(st, name, n){ const g = n === 'gbp', two = name.indexOf(' and ') > 0;
    if (st === 'off') need.push({ net: n, act: 'connect', t: name + (two ? ' are' : ' is') + ' not connected.' });
    if (st === 'noperm') need.push(g ? { net: n, act: 'google', t: 'Google Business is connected, but Google does not give the CRM its numbers yet.' } : { net: n, act: 'numbers', t: name + (two ? ' are' : ' is') + ' connected, but the CRM may not read the views yet.' });
    if (st === 'expired') need.push({ net: n, act: 'connect', t: 'The ' + name + ' sign-in ended. The numbers are from the last good day.' }); };
  if (who) line(F, who, 'facebook'); else { line(F, 'Facebook', 'facebook'); line(I, 'Instagram', 'instagram'); } line(nets.gbp.state, 'Google Business', 'gbp');
  return { ok: true, admin: role === 'admin', at: last, nets: nets, need: need, h0: H0 };
}
module.exports = { KEY: KEY, USUAL: USUAL, MIN_POSTS: MIN_POSTS, MIN_WEEKS: MIN_WEEKS, NETL: NETL, H0: H0, H1: H1, pick: pick, say: say, learn: learn, build: build, fromPosts: fromPosts, tableOf: tableOf, trendOf: trendOf, times: times, next: next, stamp: stamp, whyOf: whyOf, daily: daily, view: view, slotOf: slotOf, kind: kind, FB_SETS: FB_SETS, vals: vals, _D: _D };
