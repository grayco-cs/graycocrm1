// test_HOLPOST_fn.mjs [worktree] — patch HOLPOST (owner 12/23: "it's holidays time and we should have it … approvals for marketing to admin for
// these posts and if we press approve it'll post for us … part of the admin and office approvals"). Made-up people only; every outside call is
// caught here, nothing real is called. Data-entry mode is ON the whole time (as it is now), so what passes is exactly what would pass today.
//   1. days: the right dates, each has a picture, the words pass the marketing guard (no price, claim, name)
//   2. drafts: Christmas, the travel tip and New Year go on ✅ Approvals once; a second run and a deleted one make nothing new; no e-mail / text
//   3. who sees it: an admin's own list and the office; a PM cannot approve
//   4. not approved → never posts, and the card closes after the day; a late Approve does not post
//   5. Approve (admin; office) → posts to Facebook + Instagram + Google at 9 AM on its day in data-entry mode, once, with the picture
//   6. rejected → never posts; Facebook not connected → a "copy it and open Facebook" step, not a false "posted"
//   7. the pass is for that one post only: an e-mail, a text, an ad change or an unapproved post is still held
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', AYRSHARE_API_KEY: 'ay-test', RESEND_API_KEY: 're-test' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GBP_ACCOUNT_ID', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const users = [{ id: 'u1', name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }, { id: 'u3', name: 'Olive Office', email: 'office@grayco-cs.com', role: 'Office Manager' }, { id: 'u4', name: 'Pat Manager', email: 'pm@grayco-cs.com', role: 'Project Manager' }];
const staff = [{ email: 'owner1@grayco-cs.com', name: 'Ann Owner', role: 'admin', active: true }, { email: 'office@grayco-cs.com', name: 'Olive Office', role: 'office', active: true }, { email: 'pm@grayco-cs.com', name: 'Pat Manager', role: 'pm', active: true }];
let KV, OUT, tick = 0;
const fresh = () => { KV = { gc_mkt_v1: {}, projects: [], customers: [], users: clone(users), gc_automation_pause: { on: true }, gc_approval_queue: [] }; OUT = []; };
global.fetch = async (u, o = {}) => {
  u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), J = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '';
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : [kp.replace(/^eq\./, '')]; return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: typeof KV[k] === 'string' ? KV[k] : JSON.stringify(KV[k]), updated_at: KV['@' + k] || '2026-12-01T00:00:00Z' }))); }
    if (m === 'DELETE') return J([]);
    const rows = [].concat(JSON.parse(o.body || '{}')); rows.forEach(b => { const k = b.key || kp.replace(/^eq\./, ''); let v = b.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } KV[k] = v; KV['@' + k] = new Date(Date.parse('2026-12-01T00:00:00Z') + ++tick * 1000).toISOString(); });
    return J(rows.map(b => ({ key: b.key, updated_at: KV['@' + b.key] })), m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test\/rest\/v1\/gc_staff/.test(u)) { const em = /email=(?:eq|ilike)\.([^&]+)/.exec(u); return J(em ? staff.filter(x => x.email === decodeURIComponent(em[1]).toLowerCase()) : staff); }
  if (/sb\.test/.test(u)) return J([]);
  OUT.push({ u, m, b: String(o.body || '') });
  if (/ayrshare/.test(u)) return J({ status: 'success', id: 'ay' + OUT.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1', postUrl: 'https://facebook.test/1' }, { platform: 'instagram', status: 'success', id: 'i1' }, { platform: 'gmb', status: 'success', id: 'g1' }] });
  return J({ id: 'x' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), H = L('holpost.js'), M = L('mkt.js'), C = L('mkt-content.js'), PAUSE = L('pause.js'), CQ = L('custquiet.js'), SLIM = L('apprslim.js');
const RD = Date.now; let NOW = Date.parse('2026-12-23T16:30:00Z');   /* Wed Dec 23, 10:30 AM Central */
Date.now = () => NOW; M._setNow(() => NOW);
const who = i => ({ ok: true, email: staff[i].email, name: staff[i].name, role: staff[i].role });
const act = (i, body) => P._core.approvalAction(body, who(i));
const q = () => KV.gc_approval_queue, post = id => (KV.gc_mkt_v1.posts || {})[id], social = () => OUT.filter(x => /ayrshare|graph\.facebook|mybusiness/.test(x.u) && x.m === 'POST'), sent = () => OUT.filter(x => /resend|twilio|googleads/.test(x.u) && x.m !== 'GET');
const at = t => { NOW = Date.parse(t); };

console.log('1. the days and the words');
const all = H.due(Date.parse('2027-01-02T00:00:00Z'), 366), day = k => (all.find(x => x.key === k) || {}).day;
ok(day('easter') === '2027-03-28' && day('mothersday') === '2027-05-09' && day('memorialday') === '2027-05-31' && day('fathersday') === '2027-06-20' && day('laborday') === '2027-09-06' && day('thanksgiving') === '2027-11-25' && day('christmas') === '2027-12-25', 'the 2027 dates are right', all.map(x => x.key + ' ' + x.day));
ok(H.LIST.every(h => fs.existsSync(path.join(ROOT, 'img', 'holiday', h[0] + '.jpg'))), 'every holiday has its picture');
ok(H.due(Date.parse('2026-12-23T18:00:00Z'), 20).every(x => !x.video || fs.existsSync(path.join(ROOT, 'img', 'holiday', x.key + '.mp4'))), 'a post that names a video has the video');
ok(all.every(x => !C.guard(x.caption, []).length && !L('soc-content.js').flagsOf('social_post', { caption: x.caption }, null, {}).some(f => f !== 'new-template')), 'the words pass the marketing guard: no price, insurance or customer', all.map(x => C.guard(x.caption, [])).filter(x => x.length));

console.log('2. the drafts');
ok(await PAUSE.isPaused() === true, 'data-entry mode is on in this test');
const SKIPS = Object.assign({}, H.SKIP); Object.keys(H.SKIP).forEach(k => delete H.SKIP[k]);   // parts 1 to 8: nothing skipped
const SHIP = Object.assign({}, H.SECOND); Object.keys(H.SECOND).forEach(k => delete H.SECOND[k]);   // parts 1 to 7: one design a day
let r = await H.scheduled({ now: NOW });
ok(r.made.join() === 'hol_2026_christmas,hol_2026_wintertravel,hol_2027_newyear' && q().length === 3, 'Christmas, the travel tip and New Year are on ✅ Approvals', { r, q: q().map(x => x.id) });
r = await H.scheduled({ now: NOW });
ok(!r.made.length && q().length === 3, 'a second run makes nothing new', r);
KV.gc_mkt_v1.posts.hol_2026_wintertravel.deleted = true; r = await H.scheduled({ now: NOW });
ok(!r.made.length && q().length === 3, 'a deleted one never comes back', r); delete KV.gc_mkt_v1.posts.hol_2026_wintertravel.deleted;
ok(!OUT.length, 'nothing left GrayCo: no post, e-mail or text', OUT.map(x => x.u));
const xm = q().find(x => /christmas/.test(x.id)), ny = q().find(x => /newyear/.test(x.id)), tip = q().find(x => /wintertravel/.test(x.id));
ok(/img\/holiday\/christmas\.jpg/.test(xm.html) && /Merry Christmas/.test(xm.html) && /12\/25 9:00 AM/.test(xm.title), 'the card shows the picture, the words and when it posts', xm.title);

console.log('3. who sees it');
const cls = SLIM.classOf(xm, {}); ok(cls.cls === 'owner' && (cls.also || []).includes('office'), 'it is on the admin\'s own list at once and shared with the office', cls);
r = await act(2, { op: 'approve', id: xm.id }); ok(r.status === 403 && post('hol_2026_christmas').status === 'waiting', 'a PM cannot approve it', r);

console.log('5. approve → it posts');
r = await act(0, { op: 'approve', id: xm.id }); ok(r.status === 200 && r.out.ok && post('hol_2026_christmas').status === 'approved', 'an admin presses Approve', r);
r = await act(1, { op: 'approve', id: ny.id }); ok(r.status === 200 && r.out.ok && post('hol_2027_newyear').status === 'approved', 'the office presses Approve on New Year', r);
await M.runDue({}); ok(!social().length, 'not before its day');
at('2026-12-25T14:50:00Z'); await M.runDue({}); ok(!social().length, 'not at 8:50 AM on Christmas');
at('2026-12-25T15:05:00Z'); await M.runDue({});
const bs = social().map(x => JSON.parse(x.b)), b = bs.find(x => x.isVideo) || {}, g = bs.find(x => !x.isVideo) || {};
ok(bs.length === 2 && bs.every(x => /Merry Christmas/.test(x.post)) && /christmas\.mp4/.test(JSON.stringify(b.mediaUrls)) && (b.platforms || []).join() === 'facebook,instagram', '9 AM Christmas, data-entry mode on: the short video goes to Facebook and Instagram, once', bs);
ok(/christmas\.jpg/.test(JSON.stringify(g.mediaUrls || '')) && !g.isVideo && (g.platforms || []).length === 1, 'and the picture to Google Business (it takes no video)', g);
ok(post('hol_2026_christmas').status === 'posted', 'marked posted', post('hol_2026_christmas'));
await M.runDue({}); ok(social().length === 2, 'never twice');

console.log('4. not approved');
at('2026-12-27T15:05:00Z'); await M.runDue({}); ok(social().length === 2, 'the travel tip nobody approved did not post');
at('2026-12-31T03:00:00Z'); r = await H.scheduled({ now: NOW });
ok(r.closed === 1 && q().find(x => x.id === tip.id).status === 'expired' && post('hol_2026_wintertravel').status === 'expired', 'after its days pass the card closes by itself (kept, not deleted)', r);
r = await act(0, { op: 'approve', id: tip.id }); await M.runDue({}); ok(r.status !== 200 && social().length === 2, 'a late Approve does not post it', r);
at('2027-01-01T15:01:00Z'); await M.runDue({}); ok(social().length === 4 && /Happy New Year/.test(social()[2].b), 'the office-approved New Year post goes out Jan 1 at 9 AM');

console.log('6. rejected / not connected');
fresh(); PAUSE.reset(); at('2026-12-23T16:30:00Z'); await H.scheduled({ now: NOW });
r = await act(0, { op: 'reject', id: q().find(x => /christmas/.test(x.id)).id, reason: 'not this one' }); at('2026-12-25T15:05:00Z'); await M.runDue({});
ok(r.status === 200 && post('hol_2026_christmas').status === 'rejected' && !social().length, 'rejected → never posts', r);
delete process.env.AYRSHARE_API_KEY; r = await act(0, { op: 'approve', id: q().find(x => /wintertravel/.test(x.id)).id }); at('2026-12-27T15:05:00Z'); await M.runDue({});
const t = post('hol_2026_wintertravel'); ok(!social().length && t.status !== 'posted' && t.needsManual === true, 'nothing connected → a copy-and-open step, never a false "posted"', t);
process.env.AYRSHARE_API_KEY = 'ay-test';

console.log('7. nothing else gets through');
fresh(); PAUSE.reset(); at('2026-12-23T16:30:00Z');
await CQ.run('approvedpost', async () => { await fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: ['pat@example.com'], subject: 'x' }) }); await fetch('https://api.twilio.com/2010-04-01/Accounts/A/Messages.json', { method: 'POST', body: 'To=%2B19015550100&Body=x' }); await fetch('https://googleads.googleapis.com/v1/customers/1/campaigns:mutate', { method: 'POST', body: '{}' }); }, { approvedPost: 'p1' });
ok(!sent().length, 'an e-mail, a text and an ad change are still held', sent());
ok(await PAUSE.isPaused() === true, 'data-entry mode is on here too');
await fetch('https://api.ayrshare.com/api/post', { method: 'POST', body: '{}' }); ok(!social().length, 'a post with no approval is still held');
KV.gc_mkt_v1 = { posts: { a: { id: 'a', caption: 'Self made', networks: ['facebook'], status: 'approved', approvedBy: 'Autopilot (stage 3)', autoApproved: true, scheduleAt: '2026-12-23T15:00:00Z' }, b: { id: 'b', caption: 'Old one', networks: ['facebook'], status: 'approved', approvedBy: 'Ann Owner', heldPause: '2026-12-10T00:00:00Z', scheduleAt: '2026-12-10T15:00:00Z' } } };
await M.runDue({}); ok(!social().length, 'a self-approved post, and an old post held weeks ago, stay held');
console.log('8. two designs a day (owner: "a couple different designs, posts, videos for each holiday to approve")');
const keepS = SHIP, keepV = Object.assign({}, H.VIDEO); Object.keys(H.SECOND).forEach(k => delete H.SECOND[k]); Object.assign(H.SECOND, { christmas: { v: 1 }, newyear: {} }); delete H.VIDEO.newyear;
fresh(); PAUSE.reset(); at('2026-12-23T16:30:00Z'); r = await H.scheduled({ now: NOW });
ok(r.made.includes('hol_2026_christmas') && r.made.includes('hol_2026_christmas_b') && q().length === 5, 'each design is its own card', r);
let ca = q().find(x => /christmas_1$/.test(x.id)), cb = q().find(x => /christmas_b_1$/.test(x.id));
ok(/christmas_b\.jpg/.test(cb.html) && /design 2/.test(cb.title) && /3:00 PM/.test(cb.title) && cb.meta.video && ca.html !== cb.html, 'design 2 has its own picture, video and words', cb.title);
r = await act(0, { op: 'approve', id: cb.id }); ok(r.status === 200, 'the owner picks design 2', r); at('2026-12-23T16:45:00Z'); await H.scheduled({ now: NOW });
ca = q().find(x => x.id === ca.id); ok(ca.status === 'expired' && post('hol_2026_christmas').status === 'expired' && q().filter(x => x.status === 'waiting').length === 3, 'design 1 leaves Approvals; the other days stay', ca);
await H.scheduled({ now: NOW }); ok(q().length === 5, 'and is not made again');
at('2026-12-25T15:05:00Z'); await M.runDue({}); ok(!social().length, 'design 1 does not post in the morning'); at('2026-12-25T21:05:00Z'); await M.runDue({}); ok(social().length === 2 && social().every(x => /christmas_b/.test(x.b)), 'design 2 posts on Christmas, once', social().map(x => x.b));
H.VIDEO.newyear = 1; at('2026-12-26T16:00:00Z'); await H.scheduled({ now: NOW }); const nv = q().find(x => /newyear_1$/.test(x.id)); ok(/newyear\.mp4/.test(post('hol_2027_newyear').videoRef) && /newyear\.mp4/.test(nv.meta.video || ''), 'a video that is ready later joins the waiting card', nv.meta);
ok(Object.keys(H.WORDS_B).length === H.LIST.length && H.LIST.every(h => !C.guard(H.WORDS_B[h[0]](2027), []).length), 'the second words of every day pass the marketing guard');
Object.keys(H.SECOND).forEach(k => delete H.SECOND[k]); Object.assign(H.SECOND, keepS); if (!keepV.newyear) delete H.VIDEO.newyear;
ok(Object.keys(H.SECOND).every(k => fs.existsSync(path.join(ROOT, 'img', 'holiday', k + '_b.jpg')) && (!H.SECOND[k].v || fs.existsSync(path.join(ROOT, 'img', 'holiday', k + '_b.mp4')))) && Object.keys(H.VIDEO).every(k => fs.existsSync(path.join(ROOT, 'img', 'holiday', k + '.mp4'))), 'every named picture and video is there');
ok(['christmas', 'newyear', 'wintertravel'].every(k => H.SECOND[k]) && H.due(Date.parse('2026-12-23T20:00:00Z'), 10).length === 6, 'Christmas, New Year and Leaving town each have two designs');
/* patch FBLINK: the day Facebook is linked, a copy-and-paste post from last week stays put; today's goes out */
const NM = id => ({ id, caption: 'Thank you Memphis ' + id, networks: ['facebook'], status: 'approved', approvedBy: 'Ann Owner', approvedEmail: 'owner1@grayco-cs.com', needsManual: true });
KV.gc_mkt_v1 = { posts: { oldnm: Object.assign(NM('oldnm'), { scheduleAt: new Date(NOW - 7 * 864e5).toISOString() }), newnm: Object.assign(NM('newnm'), { scheduleAt: new Date(NOW - 36e5).toISOString() }) } }; OUT = [];
await M.runDue({}); ok(social().length === 1 && /newnm/.test(social()[0].b), 'the day Facebook is linked, last week\'s waiting post does not jump out; today\'s does', social().map(x => x.b.slice(0, 80)));
/* owner 12/24: he posted "Leaving town" himself — the CRM's own one for Dec 27 is not made; one already approved or waiting is closed and never posts */
{ const W = (id, st) => ({ id, holiday: 'wintertravel', kind: 'holiday', caption: 'Leaving town', networks: ['facebook'], status: st, approvedBy: 'Ann Owner', approvedEmail: 'owner1@grayco-cs.com', scheduleAt: '2026-12-27T15:00:00Z', expireAt: '2026-12-31T02:00:00Z' });
  Object.assign(H.SKIP, SKIPS); at('2026-12-24T16:00:00Z'); KV.gc_approval_queue = []; KV.gc_mkt_v1 = { posts: { hol_2026_wintertravel: W('hol_2026_wintertravel', 'approved'), hol_2026_wintertravel_b: W('hol_2026_wintertravel_b', 'waiting') } }; OUT = [];
  await H.scheduled({ now: NOW }); ok(post('hol_2026_wintertravel').status === 'expired' && post('hol_2026_wintertravel_b').status === 'expired' && post('hol_2026_christmas'), 'the skipped post is closed (approved or waiting); Christmas is still made', KV.gc_mkt_v1.posts);
  at('2026-12-27T15:05:00Z'); await M.runDue({}); ok(!social().some(x => /Leaving town/.test(x.b)), 'and nothing about leaving town posts on Dec 27');
  ok(H.due(Date.parse('2027-12-20T16:00:00Z'), 10).some(x => x.id === 'hol_2027_wintertravel'), 'next year\'s is made as usual'); }
Date.now = RD; console.log('HOLPOST ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
