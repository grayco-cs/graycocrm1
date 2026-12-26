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
/* ════ the Connect page ════ */
const KEYS = require(F + '_lib/mktkeys.js'), GT = require(F + '_lib/gtok.js'), GP = require(F + '_lib/gperson.js');
const get = async (fn, q) => { const r = await require(F + fn + '.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: q }); return { st: r.statusCode, to: (r.headers || {}).Location || '', body: String(r.body || '') }; };
const goog = async (op, b, h) => { const r = await require(F + 'gcal-oauth.js').handler({ httpMethod: 'POST', headers: h || {}, queryStringParameters: { op }, body: JSON.stringify(b || {}) }); let d = {}; try { d = JSON.parse(r.body || '{}'); } catch (e) {} return { status: r.statusCode, data: d }; };
const APPSEC = 'fbSecret-1234567890', GSEC = 'gSecret-1234567890', PT1 = 'PAGEKEY-' + 'a'.repeat(50), PT2 = 'PAGEKEY-' + 'b'.repeat(50), LONG = 'USERLONG-' + 'c'.repeat(50);
const SECRETS = [APPSEC, GSEC, PT1, PT2, LONG, 'SHORTKEY', 'ya29.', '1//']; let SEEN = [];
const clean = (x, w) => { const t = JSON.stringify(x); SEEN.push(t); ok(!SECRETS.some(k => t.includes(k)), w || 'no key in the answer', t.slice(0, 300)); };
console.log('6. first time only: the app keys');
web = () => null;
r = await call({ op: 'status' }, ADM); ok(r.data.ok && r.data.admin && !r.data.rows.facebook.on && !r.data.rows.facebook.can && !r.data.rows.business.can && /mkt-connect$/.test(r.data.back.facebook), 'nothing set up: no row can connect yet; the admin gets the return addresses', r.data);
r = await call({ op: 'status' }, MMH); ok(r.data.ok && !r.data.admin && !r.data.back, 'the Marketing Manager sees who is connected, nothing to set up'); r = await call({ op: 'status' }, PM); ok(r.status === 403, 'a PM: no');
r = await call({ op: 'fb_start' }, ADM); ok(!r.data.ok && /First time only/.test(r.data.error), 'Connect before the setup says what is missing', r.data);
for (const o of ['fb_start', 'fb_pick', 'biz_pick', 'biz_check', 'setup', 'off']) { r = await call({ op: o, app: 'facebook', id: '123456789', secret: APPSEC, which: 'facebook' }, MMH); ok(r.status === 403, 'only an admin: ' + o, r.data); }
r = await call({ op: 'setup', app: 'facebook', id: 'abc', secret: APPSEC }, ADM); ok(!r.data.ok, 'a wrong App ID is refused: ' + r.data.error); r = await call({ op: 'setup', app: 'facebook', id: '1234567890', secret: 'short' }, ADM); ok(!r.data.ok, 'a wrong secret is refused: ' + r.data.error);
r = await call({ op: 'setup', app: 'facebook', id: '1234567890', secret: APPSEC }, ADM); ok(r.data.ok, 'the Facebook keys are saved'); clean(r.data);
r = await call({ op: 'setup', app: 'google', id: '1234567890-abc.apps.googleusercontent.com', secret: GSEC }, ADM); ok(r.data.ok, 'the Google keys are saved');
ok(!JSON.stringify([W.KV, W.TABLES]).includes(APPSEC) && !JSON.stringify([W.KV, W.TABLES]).includes(GSEC), 'they are stored sealed, not readable'); r = await call({ op: 'status' }, ADM); ok(r.data.rows.facebook.can && r.data.rows.business.can, 'now the buttons can work'); clean(r.data);

console.log('7. Continue with Facebook');
let fbMode = { pages: 1, ig: true, perm: true, code: true }; const fbAsk = [];
const PG = [{ id: '111', name: 'Sample Builders', access_token: PT1, instagram_business_account: { id: '900', username: 'samplebuilders' } }, { id: '222', name: 'Second Page', access_token: PT2 }];
const fbw = (u, o) => { if (u.hostname !== 'graph.facebook.com') return null; fbAsk.push([o.method || 'GET', u.pathname, u.searchParams.get('grant_type') || '']);
  if (/oauth\/access_token$/.test(u.pathname)) { if (u.searchParams.get('client_secret') !== APPSEC) return R(400, { error: { message: 'bad secret' } }); if (u.searchParams.get('grant_type') === 'fb_exchange_token') return u.searchParams.get('fb_exchange_token') === 'SHORTKEY' ? R(200, { access_token: LONG, expires_in: 5184000 }) : R(400, { error: { message: 'x' } }); return fbMode.code && u.searchParams.get('code') === 'goodcode' && /mkt-connect$/.test(u.searchParams.get('redirect_uri')) ? R(200, { access_token: 'SHORTKEY' }) : R(400, { error: { message: 'code used' } }); }
  if (/me\/accounts$/.test(u.pathname)) return R(200, { data: PG.slice(0, fbMode.pages).map(p => fbMode.ig ? p : Object.assign({}, p, { instagram_business_account: undefined })) });
  if (/debug_token$/.test(u.pathname)) return R(200, { data: { scopes: fbMode.perm ? ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish'] : ['pages_show_list'], expires_at: Math.floor(Date.now() / 1000) + 5184000 } });
  return R(200, { data: [] }); };
web = fbw;
const X2 = require(F + '_lib/mkt2.js');
r = await call({ op: 'fb_start' }, ADM); const fu = new URL(r.data.url), fst = fu.searchParams.get('state');
ok(fu.hostname === 'www.facebook.com' && /dialog\/oauth$/.test(fu.pathname) && /pages_manage_posts/.test(fu.searchParams.get('scope')) && /instagram_content_publish/.test(fu.searchParams.get('scope')) && !r.data.url.includes(APPSEC), 'the link goes to Facebook, asks for posting, holds no secret', r.data.url.slice(0, 200));
let g = await get('mkt-connect', { code: 'goodcode', state: fst.slice(0, -2) + 'xx' }); ok(/fb-old$/.test(g.to) && !fbAsk.length, 'a forged state: refused, Facebook is not even asked', g);
{ const now = Date.now; Date.now = () => now() + 16 * 60e3; g = await get('mkt-connect', { code: 'goodcode', state: fst }); Date.now = now; ok(/fb-old$/.test(g.to), 'an expired state: refused', g); }
g = await get('mkt-connect', { code: 'goodcode', state: X2.makeState('soc-tiktok', 'admin.sample@grayco-cs.com') }); ok(/fb-old$/.test(g.to), 'a state made for something else: refused');
g = await get('mkt-connect', { code: 'goodcode', state: X2.makeState('fb-connect', W.S.pm.email) }); ok(/fb-old$/.test(g.to), 'somebody who is not an admin (any more): refused', g);
g = await get('mkt-connect', { error: 'access_denied', error_reason: 'user_denied', error_description: '<script>x</script>', state: fst }); ok(/fb-cancel$/.test(g.to) && !g.body && !/script/.test(g.to), 'Cancel on Facebook: a short word, never Facebook’s text', g);
g = await get('mkt-connect', { code: 'badcode', state: fst }); ok(/fb-fail$/.test(g.to), 'a wrong code: fails'); fbMode.perm = false; g = await get('mkt-connect', { code: 'goodcode', state: fst }); ok(/fb-perm$/.test(g.to), 'posting not allowed on Facebook: says so', g); fbMode.perm = true;
fbMode.pages = 0; g = await get('mkt-connect', { code: 'goodcode', state: fst }); ok(/fb-nopage$/.test(g.to), 'no Page: says so', g); fbMode.pages = 1; ok(!(await KEYS.read('meta')).pageToken, 'nothing was saved so far');
g = await get('mkt-connect', { code: 'goodcode', state: fst }); let mk = await KEYS.read('meta'); ok(g.st === 302 && g.to === 'https://crm.grayco-cs.com/#gc-connect=fb-ok' && mk.pageId === '111' && mk.pageToken === PT1 && mk.igUserId === '900', 'one Page: connected with its own key, Instagram found by itself', { g, id: mk.pageId, ig: mk.igUserId });
ok(fbAsk.every(x => x[0] === 'GET') && !OUT.filter(x => /facebook/.test(x.u)).some(x => /feed|photos|videos/.test(x.u)), 'only questions were asked, nothing was posted');
r = await call({ op: 'status' }, MMH); ok(r.data.rows.facebook.on && r.data.rows.facebook.name === 'Sample Builders' && r.data.rows.facebook.igName === 'samplebuilders', 'the row says Connected as the Page and the Instagram name', r.data.rows.facebook); clean(r.data);
r = await call({ op: 'off', which: 'facebook' }, ADM); r = await call({ op: 'status' }, ADM); ok(!r.data.rows.facebook.on && !process.env.META_PAGE_TOKEN && r.data.rows.facebook.can, 'Disconnect: off, can be connected again', r.data.rows.facebook);
fbMode.pages = 2; g = await get('mkt-connect', { code: 'goodcode', state: fst }); r = await call({ op: 'status' }, ADM); ok(/fb-pick$/.test(g.to) && r.data.rows.facebook.pick.length === 2 && !r.data.rows.facebook.on, 'two Pages: the admin picks, nothing is connected yet', r.data.rows.facebook); clean(r.data, 'the choice shows names only');
ok(!JSON.stringify([W.KV, W.TABLES]).includes(PT2), 'the waiting keys are sealed'); r = await call({ op: 'status' }, MMH); ok(!r.data.rows.facebook.pick, 'the Marketing Manager does not get the choice');
r = await call({ op: 'fb_pick', id: '999' }, ADM); ok(!r.data.ok, 'a Page that is not on the list: refused'); r = await call({ op: 'fb_pick', id: '222' }, ADM); mk = await KEYS.read('meta'); ok(r.data.ok && mk.pageId === '222' && mk.pageToken === PT2 && !mk.igUserId, 'the picked Page is connected (no Instagram on it)', r.data); clean(r.data);
r = await call({ op: 'fb_pick', id: '111' }, ADM); ok(!r.data.ok && /too long/.test(r.data.error), 'the choice works once');

console.log('8. Connect Google: each person his own');
const jwt = e => 'h.' + Buffer.from(JSON.stringify({ email: e, email_verified: true })).toString('base64url') + '.s', S0 = 'https://www.googleapis.com/auth/', ask8 = [];
let gm = {}; const gw = (u, o) => { if (u.hostname === 'oauth2.googleapis.com') { const b = new URLSearchParams(String(o.body)); ask8.push(b.get('grant_type')); if (b.get('grant_type') === 'refresh_token') return gm.dead ? R(400, { error: 'invalid_grant' }) : R(200, { access_token: 'ya29.new' + ask8.length, expires_in: 3600 }); return R(200, { access_token: 'ya29.first', refresh_token: gm.norefresh ? undefined : '1//' + gm.who, expires_in: 3600, scope: 'openid email ' + (gm.scope || []).map(x => S0 + x).join(' '), id_token: jwt(gm.who) }); }
  if (u.hostname === 'mybusinessaccountmanagement.googleapis.com') return gm.wait ? R(429, { error: { status: 'RESOURCE_EXHAUSTED' } }) : R(200, { accounts: [{ name: 'accounts/55', accountName: 'x' }] });
  if (u.hostname === 'mybusinessbusinessinformation.googleapis.com') return R(200, { locations: [{ name: 'locations/77', title: 'Sample Builders Memphis' }, { name: 'locations/78', title: 'Second place' }].slice(0, gm.places || 1) });
  if (u.hostname === 'www.googleapis.com' && /youtube/.test(u.pathname)) return /search/.test(u.pathname) ? R(200, { items: [{ id: { videoId: VID1 }, snippet: { title: 'A &amp; B', channelTitle: 'Chan', publishedAt: '2026-01-01T00:00:00Z' } }] }) : /channels/.test(u.pathname) ? R(200, { items: [{ statistics: { subscriberCount: '321', viewCount: '9' } }] }) : R(200, { items: [{ id: VID1, statistics: { viewCount: '4444' } }] });
  return yt(u); };
web = gw; const PMAIL = W.S.pm.email;
r = await goog('start', { want: ['mail'] }, {}); ok(r.status === 401, 'nobody signed in: no'); r = await goog('start', { want: ['youtube'] }, PM); ok(r.status === 403, 'a PM cannot ask for YouTube'); r = await goog('start', { want: ['business'] }, PM); ok(r.status === 403, 'nor for the business'); r = await goog('start', { want: ['mail'] }, MMH); ok(r.status === 403, 'the Marketing Manager gets YouTube, not mail');
r = await goog('start', { want: ['mail'] }, PM); let u1 = new URL(r.data.url), sc = u1.searchParams.get('scope'); ok(/gmail\.readonly/.test(sc) && /gmail\.send/.test(sc) && !/drive|youtube|business|gmail\.modify|mail\.google/.test(sc) && u1.searchParams.get('login_hint') === PMAIL && u1.searchParams.get('include_granted_scopes') === 'true', 'a PM is asked for his mail only', sc);
const pst = u1.searchParams.get('state'); r = await goog('start', {}, PM); ok(/drive\.readonly/.test(new URL(r.data.url).searchParams.get('scope')) && /gmail\.settings\.basic/.test(r.data.url), 'the old Connect Google (Drive, auto-reply) asks what it asked before');
g = await get('gcal-oauth', { code: 'c', state: pst.slice(0, -3) + 'abc' }); ok(g.st === 400 && !ask8.length, 'a forged state: refused'); { const now = Date.now; Date.now = () => now() + 11 * 60e3; g = await get('gcal-oauth', { code: 'c', state: pst }); Date.now = now; ok(g.st === 400, 'an expired state: refused'); }
gm = { who: 'admin.sample@grayco-cs.com', scope: ['gmail.readonly', 'gmail.send'] }; g = await get('gcal-oauth', { code: 'c', state: pst }); ok(/google-other$/.test(g.to) && !(await GP.find({ email: PMAIL, name: W.S.pm.name })), 'another person’s mailbox was picked at Google: refused, nothing saved', g);
gm = { who: PMAIL, scope: ['gmail.readonly'] }; g = await get('gcal-oauth', { code: 'c', state: pst }); ok(/google-less$/.test(g.to), 'a box left empty at Google: says so', g); ok((await GP.tokenFor({ email: PMAIL, name: W.S.pm.name }, 'mail')).why === 'missing', 'and mail stays off');
gm.scope.push('gmail.send'); g = await get('gcal-oauth', { code: 'c', state: pst }); ok(g.to === 'https://crm.grayco-cs.com/#gc-connect=google-ok', 'connected; back in the CRM', g);
r = await goog('status', {}, PM); ok(r.data.connected && r.data.mail && !r.data.youtube && r.data.as === PMAIL, 'his own status', r.data); clean(r.data); r = await goog('status', {}, ADM); ok(!r.data.connected && !JSON.stringify(r.data).includes(PMAIL), 'an admin does not see or get it', r.data);
ok(!(await GP.tokenFor({ email: 'admin.sample@grayco-cs.com', name: W.S.pm.name }, 'mail')).ok, 'another person with the same name does not get it either');
{ const t = await require(F + '_lib/gdocs.js').tokenFor({ email: PMAIL, name: W.S.pm.name }); ok(!t.ok, 'a mail-only connection is not used for Drive', t); }
{ const row = await GT.get(W.S.pm.name); await GT.set(W.S.pm.name, Object.assign({}, row, { expiry: 1 })); let t = await GP.tokenFor({ email: PMAIL, name: W.S.pm.name }, 'mail'); ok(t.ok && /^ya29\.new/.test(t.token), 'it renews by itself'); await GT.set(W.S.pm.name, Object.assign({}, row, { expiry: 1 })); gm.dead = true; t = await GP.tokenFor({ email: PMAIL, name: W.S.pm.name }, 'mail'); r = await goog('status', {}, PM); ok(t.why === 'reconnect' && r.data.lost && !r.data.connected, 'ended at Google: asks to connect again', [t, r.data]); gm.dead = false; }
{ await GT.set('Avery Admin', { access_token: 'ya29.old', refresh_token: '1//old', scope: S0 + 'drive.readonly', expiry: Date.now() + 9e5, user: 'Avery Admin', email: 'admin.sample@grayco-cs.com' }); r = await goog('status', {}, ADM); ok(r.data.connected && r.data.drive && !r.data.mail && !r.data.youtube, 'connected before for Drive: still connected, mail is asked only now', r.data);
  r = await goog('start', { want: ['mail', 'youtube'] }, ADM); gm = { who: 'admin.sample@grayco-cs.com', scope: ['gmail.readonly', 'gmail.send', 'youtube.readonly', 'drive.readonly'], norefresh: true }; g = await get('gcal-oauth', { code: 'c', state: new URL(r.data.url).searchParams.get('state') }); const row = await GT.get('Avery Admin'); ok(/google-ok$/.test(g.to) && row.refresh_token === '1//old' && /drive\.readonly/.test(row.scope), 'an admin adds mail and YouTube, Drive keeps working', g); }
r = await call({ op: 'yt_set', link: ID }, ADM); ok(r.data.subscribers === 321 && r.data.views[VID1] === 4444, 'with Google connected: subscribers and views', r.data); clean(r.data); r = await call({ op: 'yt_search', q: 'metal roof' }, ADM); ok(r.data.ok && r.data.videos[0].id === VID1 && r.data.videos[0].title === 'A & B', 'and a search inside the CRM', r.data); r = await call({ op: 'yt_search', q: 'metal roof' }, MMH); ok(!r.data.ok && r.data.connect, 'without a connection of his own: not');
r = await goog('off', {}, PM); r = await goog('status', {}, PM); ok(!r.data.connected && !r.data.lost, 'a person can disconnect himself');

console.log('9. Google Business Profile');
const biz = async () => { const a = await goog('start', { want: ['business'] }, ADM); return get('gcal-oauth', { code: 'c', state: new URL(a.data.url).searchParams.get('state') }); };
gm = { who: 'other.owner@example.test', scope: ['business.manage'], wait: true }; g = await biz(); r = await call({ op: 'status' }, ADM); ok(/biz-wait$/.test(g.to) && r.data.rows.business.wait && !r.data.rows.business.on, 'Google has not approved the app yet: says so and keeps the sign-in', r.data.rows.business); clean(r.data);
r = await call({ op: 'biz_check' }, ADM); ok(r.data.note === 'biz-wait', 'Check again: still waiting', r.data); gm.wait = false; gm.places = 2; r = await call({ op: 'biz_check' }, ADM); ok(r.data.note === 'biz-pick', 'approved: two places to pick from', r.data); r = await call({ op: 'status' }, ADM); ok(r.data.rows.business.pick.length === 2, 'they are shown by name'); clean(r.data);
r = await call({ op: 'biz_pick', id: '55/78' }, ADM); mk = await KEYS.read('gbp'); r = await call({ op: 'status' }, ADM); ok(mk.accountId === '55' && mk.locationId === '78' && r.data.rows.business.on && r.data.rows.business.name === 'Second place' && mk.clientSecret === GSEC, 'connected; the app keys stay', r.data.rows.business);
gm.places = 1; g = await biz(); mk = await KEYS.read('gbp'); ok(/biz-ok$/.test(g.to) && mk.locationId === '77', 'one place: done by itself', g); ok(!(await GP.find({ email: 'other.owner@example.test' })), 'the business sign-in is not kept as a person’s mail');
gm.scope = []; g = await biz(); ok(/google-less$/.test(g.to), 'the box left empty: says so', g); r = await call({ op: 'off', which: 'business' }, ADM); r = await call({ op: 'status' }, ADM); ok(!r.data.rows.business.on && r.data.rows.business.can, 'Disconnect');
ok(!SEEN.some(t => SECRETS.some(k => t.includes(k))), 'no answer ever held a key');
console.log((fail ? 'FAIL ' : 'PASS ') + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
