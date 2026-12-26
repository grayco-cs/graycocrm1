// test_MKTCONNECT_fn.mjs — patch MKTCONNECT (owner 12/25: "I need to make sure my auto marketing is on"; "Make sure I can connect my Facebook
// Gmail YouTube etc very easily in my CRM … pull up YouTube videos and see our YouTube"). Made-up people, a made-up YouTube / Facebook / Google;
// every outside call is caught here.  Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MKTCONNECT_fn.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import * as W from './custportal_world.mjs';
const require = createRequire(import.meta.url), F = W.FNDIR + '/';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
process.on('unhandledRejection', e => { console.log('  FAIL unhandled ' + (e && e.stack || e)); process.exit(1); });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'META_APP_ID', 'META_APP_SECRET', 'GBP_ACCOUNT_ID', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'ANTHROPIC_API_KEY', 'AYRSHARE_API_KEY'].forEach(k => delete process.env[k]);
W.seedSample();
const ADM = { authorization: 'Bearer good-admin', origin: 'https://crm.grayco-cs.com' }, PM = { authorization: 'Bearer good-pm', origin: 'https://crm.grayco-cs.com' }, MMH = { authorization: 'Bearer good-mm', origin: 'https://crm.grayco-cs.com' };
W.STAFF_TOKENS['Bearer good-mm'] = 'max.sample@grayco-cs.com';
W.TABLES.gc_staff.push({ email: 'max.sample@grayco-cs.com', name: 'Max Marketer', role: 'staff', active: false, profile: 'marketing', mkt_active: true });
W.put('users', [{ id: 'u1', name: 'Avery Admin', email: 'admin.sample@grayco-cs.com', role: 'Admin' }, { id: 'u2', name: W.S.pm.name, email: W.S.pm.email, role: 'Project Manager' }]);
W.put('gc_automation_pause', { on: false });

/* ── the made-up outside world ── */
const OUT = [], base = globalThis.fetch; let web = () => null;
const R = (st, b, h) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: st, headers: h || {} });
globalThis.fetch = async (u, o) => { u = String(u && u.url || u); const h = new URL(u).hostname; if (h === W.SB_HOST) return base(u, o); OUT.push({ u, m: (o && o.method) || 'GET', b: String((o && o.body) || '') }); const r = web(new URL(u), o || {}); if (r) return r; return R(404, {}); };
const call = (b, h) => W.handlerCall('mkt-connect', b, h);
const M = require(F + '_lib/mkt.js'), SOC = require(F + '_lib/soc.js'), AUTO = require(F + '_lib/automations.js'), YT = require(F + '_lib/ytube.js');
const doc = () => W.get('gc_mkt_v1') || {}, setMain = m => { const d = doc(); d.cfg = { main: Object.assign({ id: 'main', at: '2026-10-01T00:00:00Z' }, m) }; W.put('gc_mkt_v1', d); };
const waiting = () => (W.get('gc_approval_queue') || []).filter(x => x.status === 'waiting');

console.log('1. auto marketing is on by default');
ok(AUTO.defaults().mkt_autopilot === true, 'the switch in Admin, Automations is on by default');
ok(M.autoCfg({}).on && M.planOn({}), 'nothing saved → on, the week plan too');
ok(!M.autoCfg({}).monthlyEmail && !M.autoCfg({}).neighbor && M.autoCfg({}).gbpWeekly && M.autoCfg({}).reviewThanks, 'the customer e-mail and the door-hanger lists stay off');
const C = a => ({ cfg: { main: { id: 'main', autopilot: a } } });
ok(M.autoCfg(C({ on: false, monthlyEmail: true, neighbor: true })).on && !M.autoCfg(C({ monthlyEmail: true })).monthlyEmail, 'an old saved default (no name, no time) does not decide');
ok(!M.autoCfg(C({ on: false, onBy: 'Avery Admin', onAt: '2026-12-01T00:00:00Z' })).on, 'a person who switched it off: stays off');
ok(M.autoCfg(C({ ticked: { monthlyEmail: { on: true } } })).monthlyEmail && !M.autoCfg(C({ ticked: { monthlyEmail: { on: true } } })).neighbor, 'the e-mail only when an admin ticked it');
let v = AUTO.migrate({ mkt_autopilot: false, _log: [{ key: 'mkt_autopilot', on: false, op: '_gcAutoMig_x' }] }, '2026-12-26T00:00:00Z'); v = v && v.row || v;
ok(v && v.mkt_autopilot === true, 'a saved "off" that was the old default turns on', v && v.mkt_autopilot);
v = AUTO.migrate({ mkt_autopilot: false, _log: [{ key: 'mkt_autopilot', on: false, op: 'set', by: 'admin.sample@grayco-cs.com' }] }, '2026-12-26T00:00:00Z'); v = v && v.row || v;
ok(!v || v.mkt_autopilot === false, 'one switched off by hand stays off', v && v.mkt_autopilot);

console.log('2. the week: one card, nothing goes out, nothing for customers');
const clock = iso => { W.setAt(iso); M._setNow(() => Date.now()); SOC._setNow(() => Date.now()); };
clock('2026-11-08T15:00:00Z');   /* Sunday 9 AM Central */
setMain({ apprStage: 3 });   /* even the most automatic stage */
{ const d = doc(); d.reviews = { r1: { id: 'r1', author: 'Pat', rating: 5, text: 'Very clean work and nice people.', at: '2026-11-06T00:00:00Z' } }; W.put('gc_mkt_v1', d); }
const mail0 = W.RESEND.length; OUT.length = 0;
await SOC.scheduled({}); await M.autopilot({}); await SOC.scheduled({}); await M.autopilot({});
let q = waiting();
ok(q.length === 1 && q[0].kind === 'soc_week', 'Sunday: one card for the whole week, a second run makes nothing new', q.map(x => [x.kind, x.title]));
let posts = Object.values(doc().posts || {});
ok(posts.length === 3 && posts.some(p => p.reviewId === 'r1' || /testimonial/.test(p.socType || '')) && posts.every(p => p.networks.includes('gbp') && !p.networks.includes('tiktok') && !p.networks.includes('linkedin')), 'three posts, one is the thank-you, all for Google Business too, none for TikTok / LinkedIn (not connected)', posts.map(p => [p.socType, p.reviewId, p.networks]));
ok(posts.every(p => p.status === 'waiting' || p.status === 'draft'), 'stage 3 does not approve what the CRM made by itself', posts.map(p => p.status));
ok(!Object.keys(doc().campaigns || {}).length && !Object.keys(doc().neighbors || {}).length, 'no customer e-mail and no door-hanger list');
ok(W.RESEND.length === mail0 && !OUT.some(x => /facebook|instagram|ayrshare|mybusiness/.test(x.u)), 'nothing was sent or posted', OUT.map(x => x.u));
let r = await W.handlerCall('mkt', { op: 'status' }, ADM);
ok(r.data.ok && r.data.auto && r.data.auto.on && r.data.auto.waiting === 1 && r.data.auto.plan && !r.data.auto.email && r.data.places && r.data.places.facebook === false, 'the front page gets: on, 1 waiting, no place connected', r.data.auto);
W.put('gc_approval_queue', []); W.put('gc_mkt_v1', {}); setMain({ autopilot: { on: false, onBy: 'Avery Admin', onAt: '2026-11-01T00:00:00Z' } });
await SOC.scheduled({}); await M.autopilot({});
ok(waiting().length === 0 && !Object.keys(doc().posts || {}).length, 'switched off by a person: no card at all');
r = await W.handlerCall('mkt', { op: 'status' }, ADM); ok(r.data.auto && !r.data.auto.on && r.data.auto.offBy === 'Avery Admin', 'the front page says who switched it off', r.data.auto);

console.log('3. the Marketing Manager cannot switch it');
const MMl = require(F + '_lib/mm.js');
{ const mw = MMl.mergeWrite || (MMl._ && MMl._.mergeWrite); if (mw) { const cur = { cfg: { main: { id: 'main', at: '2026-01-01', autopilot: { on: false, onBy: 'A', onAt: 'x' } } } }; mw(cur, { cfg: { main: { id: 'main', at: '2026-12-01T00:00:00Z', autopilot: { on: true, onAt: 'y', ticked: { monthlyEmail: { on: true } }, postsPerWeek: 2 } } } }, { email: 'max.sample@grayco-cs.com', role: 'marketing' }); const a = JSON.stringify(cur); ok(/"on":false/.test(a) && /"postsPerWeek":2/.test(a) && !/ticked/.test(a), 'on / off and the customer e-mail stay as the admin left them', a.slice(0, 400)); } else ok(false, 'mergeWrite found', Object.keys(MMl)); }

console.log('4. YouTube without a key');
W.setDay(); W.put('gc_mkt_v1', {});
const ID = 'UC' + 'a1B2'.repeat(5) + 'zz', VID1 = 'abcDEF12345', VID2 = 'zyx-_987654';
const feed = (n) => `<?xml version="1.0"?><feed xmlns:yt="x" xmlns:media="y"><title>Sample Builders &amp; Co</title><entry><yt:videoId>${VID1}</yt:videoId><title>Roof &lt;b&gt;day&lt;/b&gt;</title><published>2026-10-01T00:00:00+00:00</published><media:group><media:community><media:statistics views="1200"/></media:community></media:group></entry><entry><yt:videoId>bad id</yt:videoId><title>x</title></entry><entry><yt:videoId>${VID2}</yt:videoId><title>Kitchen ${n || ''}</title><published>2026-09-01T00:00:00+00:00</published></entry></feed>`;
let asked = 0, mode = 'ok';
const yt = u => { if (!/youtube\.com$/.test(u.hostname)) return null; asked++; if (mode === 'down') return R(500, 'x'); if (mode === 'away') return R(302, '', { location: 'https://evil.example/x' }); if (mode === 'local') return R(302, '', { location: 'http://169.254.169.254/' }); if (mode === 'big') return R(200, 'x'.repeat(4 * 1024 * 1024)); if (u.pathname === '/feeds/videos.xml') return mode === 'junk' ? R(200, '<html>sorry</html>') : u.searchParams.get('channel_id') === ID ? R(200, feed(asked)) : R(404, ''); if (/^\/(@sample|c\/sample|user\/sample)$/.test(u.pathname)) return R(200, `<html><link rel="canonical" href="https://www.youtube.com/channel/${ID}"></html>`); return R(404, ''); };
web = yt;
r = await call({ op: 'yt_get' }, MMH); ok(r.data.ok && r.data.channel === null && r.data.canSet === false, 'no channel yet; the Marketing Manager sees it but cannot set it', r.data);
r = await call({ op: 'yt_get' }, PM); ok(r.status === 403, 'a PM: no');
r = await call({ op: 'yt_get' }, {}); ok(r.status === 401, 'nobody signed in: no');
r = await call({ op: 'yt_set', link: 'youtube.com/@sample' }, MMH); ok(r.status === 403, 'the Marketing Manager cannot change the channel');
for (const l of ['https://evil.example/@sample', 'https://youtube.com.evil.example/@sample', 'javascript:alert(1)', 'http://127.0.0.1/channel/' + ID, '']) { asked = 0; const n = OUT.length; r = await call({ op: 'yt_set', link: l }, ADM); if (l) ok(!r.data.ok && OUT.length === n, 'refused without asking anyone: ' + l, r.data); }
for (const [m, w] of [['away', 'a redirect to another host'], ['local', 'a redirect to an inside address'], ['big', 'a page that is too big'], ['down', 'YouTube down']]) { mode = m; const n = OUT.length; r = await call({ op: 'yt_set', link: 'youtube.com/@sample' }, ADM); ok(!r.data.ok && s(r.data.error) && OUT.slice(n).every(x => /^https:\/\/www\.youtube\.com\//.test(x.u)), w + ' → refused in plain words: ' + r.data.error, r.data); }
function s(x){ return String(x == null ? '' : x); }
mode = 'ok';
for (const l of ['https://www.youtube.com/@sample', 'youtube.com/c/sample', 'https://m.youtube.com/channel/' + ID + '/videos', ID]) { r = await call({ op: 'yt_set', link: l }, ADM); ok(r.data.ok && r.data.channel && r.data.channel.id === ID && r.data.videos.length === 2, 'the channel is found: ' + l, r.data); }
ok(r.data.channel.name === 'Sample Builders & Co' && r.data.videos[0].id === VID1 && r.data.videos[0].views === 1200, 'name, newest first, views; the broken entry is skipped', r.data);
asked = 0; await call({ op: 'yt_get' }, ADM); await call({ op: 'yt_get' }, MMH); ok(asked === 0, 'the list is kept: two more people open the page, YouTube is not asked');
{ const now = Date.now(); YT._D.now = () => now + 31 * 60e3; r = await call({ op: 'yt_get' }, ADM); ok(asked === 1 && r.data.videos.length === 2, 'after half an hour it is asked once more', asked);
  mode = 'junk'; YT._D.now = () => now + 70 * 60e3; r = await call({ op: 'yt_get' }, ADM); ok(r.data.ok && r.data.videos.length === 2 && /last list/.test(r.data.note), 'a broken list: the last good one stays, with a note', r.data);
  asked = 0; await call({ op: 'yt_get' }, ADM); ok(asked === 0, 'and it does not ask again right away'); YT._D.now = () => Date.now(); mode = 'ok'; }
r = await call({ op: 'yt_set', link: '' }, ADM); ok(r.data.ok && r.data.channel === null, 'an admin can take the channel off');

console.log('5. ready to post');
r = await call({ op: 'ready' }, MMH);
ok(r.data.ok && r.data.items.length > 10 && r.data.items.every(x => x.group === 'Holidays' && /^\/img\/holiday\//.test(x.jpg) && fs.existsSync(path.join(W.ROOT, x.jpg)) && (!x.mp4 || fs.existsSync(path.join(W.ROOT, x.mp4))) && x.words[0]), 'the holiday pictures and videos exist and have words', r.data.items && r.data.items.length);
ok(r.data.items.some(x => x.mp4), 'some are videos'); r = await call({ op: 'ready' }, PM); ok(r.status === 403, 'a PM: no');
const list = JSON.parse(fs.readFileSync(path.join(W.ROOT, 'img/posts/list.json'), 'utf8')), CT = require(F + '_lib/mkt-content.js');
ok(Array.isArray(list) && list.every(x => x.id && ['Holidays', 'Fire', 'Water', 'Storm and trees', 'Construction', 'Awareness'].includes(x.group) && x.words.length === 2 && x.computerPicture === true && fs.existsSync(path.join(W.ROOT, x.jpg)) && (!x.mp4 || fs.existsSync(path.join(W.ROOT, x.mp4))) && x.words.every(w => !CT.guard(w, []).length)), 'img/posts/list.json: every picture and video exists, two texts each, the words pass the marketing guard');
{ const d = {}; d.posts = { post_x1: { id: 'post_x1', title: 'Winter', kind: 'ready', ready: 'x', caption: list[0].words[0], photoRef: 'https://crm.grayco-cs.com' + list[0].jpg, videoRef: 'https://crm.grayco-cs.com' + list[0].mp4, networks: ['facebook', 'instagram'], status: 'draft', at: new Date().toISOString() } }; W.put('gc_mkt_v1', d); W.put('gc_approval_queue', []); }
r = await W.handlerCall('portal', { action: 'approval', op: 'queue', kind: 'social_post', recId: 'post_x1' }, ADM);
q = waiting(); ok(r.data.ok && q.length === 1 && q[0].meta && /\.mp4$/.test(q[0].meta.video || ''), 'Use this → one approval card that shows the video', { r: r.data, q: q.map(x => x.meta) });
//PART-B
console.log((fail ? 'FAIL ' : 'PASS ') + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
