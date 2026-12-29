// test_DAILYPOST_fn.mjs [worktree] — patch POSTCAL (owner 12/23: "i want daily posts made for grayco so i can add drag drop in the calendar for it
// to post. i need data to post at the correct times"). Made-up people, jobs and pictures only; every outside call is caught here, nothing real is
// called or posted. Data-entry mode is ON the whole time (as it is now).
//   1. the drafts: one for every day of two weeks (none on a holiday-post day), good words, a picture or "needs a picture"; no card, no post
//   2. two years of days: the same words or picture never again within 60 days; every post passes the guards
//   3. pictures: only of a job marked for marketing; a customer's words only with that customer's permission
//   4. an admin's drop is the yes: approved, posted once, each network at its own time; the office too; a PM cannot
//   5. the times: usual → people contact us → our own posts; 3 hours apart; a typed time; today after hours
//   6. the Marketing Manager's drop waits on ✅ Approvals; his change to an approved post waits again
//   7. move, take off, undo; the card that no longer counts leaves the list
//   8. not linked → never a false "posted", no To-Do; linked later → today's goes, an old one does not
//   9. results come back for every post, not only the oldest 25
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', RESEND_API_KEY: 're-test' });
const LINK = { META_PAGE_ID: '111', META_PAGE_TOKEN: 'tok-test', META_IG_USER_ID: '222', GBP_ACCOUNT_ID: '1', GBP_LOCATION_ID: '2', GBP_REFRESH_TOKEN: 'r', GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's' };
const link = on => Object.keys(LINK).forEach(k => { if (on) process.env[k] = LINK[k]; else delete process.env[k]; });
['AYRSHARE_API_KEY', 'ANTHROPIC_API_KEY', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF'].forEach(k => delete process.env[k]); link(true);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const users = [{ id: 'u1', name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }, { id: 'u3', name: 'Olive Office', email: 'office@grayco-cs.com', role: 'Office Manager' }, { id: 'u4', name: 'Pat Manager', email: 'pm@grayco-cs.com', role: 'Project Manager' }];
const staff = [{ email: 'owner1@grayco-cs.com', name: 'Ann Owner', role: 'admin', active: true }, { email: 'office@grayco-cs.com', name: 'Olive Office', role: 'office', active: true }, { email: 'pm@grayco-cs.com', name: 'Pat Manager', role: 'pm', active: true }, { email: 'mia@example.test', name: 'Mia Market', role: 'staff', active: false, profile: 'marketing', mkt_active: true }];
const good = { sharp: true, lit: true, faces: false, plates: false, showcase: 0.9 };
const projects = [
  { id: 'R1', name: 'Roof R1', type: 'Roofing', status: 'Completed', address: '4021 Testwood Cove, Bartlett, TN 38133', client: 'Dana Testcase', marketingOk: true },
  { id: 'K1', name: 'Kitchen K1', type: 'Kitchen remodel', status: 'Completed', address: '88 Sample Trail, Collierville, TN 38017', client: 'Will Madeup' },
  { id: 'N1', name: 'Roof N1', type: 'Roofing', status: 'Completed', address: '9 Nope Street, Memphis, TN 38118', client: 'Nora Nope', marketingOk: false },
  { id: 'D1', name: 'Roof D1', type: 'Roofing', status: 'Completed', address: '17 Quiet Lane, Arlington, TN 38002', client: 'Quin Quiet' }];
const ph = (id, jobId, tag) => ({ id, jobId, ref: 'sb:crm-files/' + id + '.jpg', thumbRef: 'sb:crm-files/' + id + '_t.jpg', tag, at: '2026-11-0' + (1 + id.length % 8) + 'T12:00:00Z', source: 'grayco' });
const gc_photos = [ph('r1a', 'R1', 'After'), ph('r1b', 'R1', 'Before'), ph('k1a', 'K1', 'After'), ph('n1a', 'N1', 'After'), ph('d1a', 'D1', 'After')];
const tags = { r1a: { stage: 'final', mk: good }, r1b: { stage: 'before', mk: Object.assign({}, good, { showcase: 0.2 }) }, k1a: { stage: 'final', mk: good }, n1a: { stage: 'final', mk: good }, d1a: { stage: 'final', mk: good } };
const testi = [{ id: 't1', pid: 'R1', name: 'Dana Testcase', text: 'They showed up when they said they would and explained every step of the job to us.', permission: true, status: 'approved' }, { id: 't2', pid: 'K1', name: 'Will Madeup', text: 'I did not say yes to sharing this one with anybody at all, please.', permission: false, status: 'approved' }];
let KV, OUT, tick = 0;
const fresh = (more) => { KV = Object.assign({ gc_mkt_v1: { media: { ph_k1a: { id: 'ph_k1a', best: true, jobId: 'K1', at: '2026-12-01T00:00:00Z' } } }, projects: clone(projects), customers: [], users: clone(users), gc_photos: clone(gc_photos), gc_photo_ai: { map: clone(tags) }, gc_x10_testimonials: clone(testi), gc_deleted_projects: [], gc_automation_pause: { on: true }, gc_approval_queue: [], gc_office_tasks: [] }, more || {}); OUT = []; };
let AUTHED = null;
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
  if (/sb\.test\/auth\/v1\/user/.test(u)) return J(AUTHED ? { id: 'a', email: AUTHED } : {});
  if (/sb\.test\/storage\/v1\/object\/sign/.test(u)) return J({ signedURL: '/object/sign/' + u.split('/sign/')[1] + '?token=t' });
  if (/gc_lead_inbox_kv/.test(u)) { const k = new URL(u).searchParams.get('key'); const v = k === 'eq.gc_x10_testimonials' ? KV.gc_x10_testimonials : null; return J(v ? [{ value: v, updated_at: '2026-12-01T00:00:00Z' }] : []); }
  if (/sb\.test/.test(u)) return J([]);
  OUT.push({ u, m, b: String(o.body || ''), at: Date.now() });
  if (/oauth2/.test(u)) return J({ access_token: 'x' });
  if (/graph\.facebook\.com.*insights/.test(u)) return J({ data: [{ name: 'reach', values: [{ value: 100 }] }] });
  if (/graph\.facebook/.test(u)) return J({ id: 'm' + OUT.length, post_id: '111_' + OUT.length, status_code: 'FINISHED', permalink_url: 'https://facebook.test/1', permalink: 'https://instagram.test/1', likes: { summary: { total_count: 3 } }, comments: { summary: { total_count: 1 } }, like_count: 3, comments_count: 1 });
  if (/mybusiness/.test(u)) return J({ name: 'accounts/1/locations/2/localPosts/3', searchUrl: 'https://google.test/1' });
  return J({ id: 'x' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), M = L('mkt.js'), DP = L('dailypost.js'), PC = L('postcal.js'), HOL = L('holpost.js'), C = L('mkt-content.js'), PAUSE = L('pause.js'), MM = L('mm.js'), FN = require(path.join(SRC, 'mkt.js'));
let NOW = Date.parse('2026-12-23T16:30:00Z');   /* Wed Dec 23, 10:30 AM Central */
Date.now = () => NOW; M._setNow(() => NOW); PC._setNow(() => NOW);
const at = t => { NOW = Date.parse(t); };
const who = i => ({ ok: true, email: staff[i].email, name: staff[i].name, role: staff[i].role, marketing: staff[i].profile === 'marketing' });
const cal = async (i, op, b) => { const w = who(i), role = M.roleOf(w, { users }); const r = await PC.op(op, b, w, role); return Object.assign({ st: r.status }, r.out); };
const posts = () => KV.gc_mkt_v1.posts || {}, post = id => posts()[id], q = () => KV.gc_approval_queue, wait = () => q().filter(x => x.status === 'waiting');
const outs = () => OUT.filter(x => /graph\.facebook|mybusiness/.test(x.u) && x.m === 'POST'), fb = () => outs().filter(x => /graph\.facebook\.com\/[^/]+\/111\//.test(x.u)), ig = () => outs().filter(x => /222\/media_publish/.test(x.u)), gb = () => outs().filter(x => /mybusiness.*localPosts/.test(x.u));
const ct = iso => C.ctLabel(iso);

console.log('1. two weeks of drafts');
await HOL.scheduled({ now: NOW }); const cards0 = q().length;
let r = await DP.make({ now: NOW }); const D = Object.values(posts()).filter(p => p.daily).sort((a, b) => a.forDay < b.forDay ? -1 : 1);
const hol = new Set(HOL.due(NOW, 16).map(h => h.day)), want = []; for (let i = 0; i < 14; i++) { const d = DP.addDays('2026-12-23', i); if (!hol.has(d)) want.push(d); }
ok(r.ok && D.length === want.length && D.every((p, i) => p.forDay === want[i] && p.id === 'dp_' + want[i]) && !post('dp_2026-12-25'), 'a ready post for every day of two weeks, none on a day with a holiday post', { r, d: D.map(p => p.forDay) });
ok(D.every(p => p.status === 'draft' && !p.scheduleAt && !p.apprId) && q().length === cards0 && !outs().length, 'they are drafts only: no card on ✅ Approvals, nothing posted');
ok(D.every(p => (p.photoRef && !p.needsPicture) || (!p.photoRef && p.needsPicture === true)) && D.some(p => p.photoRef), 'each has a picture, or says it needs one', D.map(p => p.photoRef));
ok(new Set(D.map(p => p.caption)).size === D.length && new Set(D.map(p => p.topic)).size >= 5 && D.every(p => p.testimonialId || p.caption.length > 250), 'all different, at least five kinds, real detail', D.map(p => p.topic));
ok(D.every(p => !/585-0944[^]*24\/7|24\/7[^\n]*585/.test(p.caption)) && D.some(p => /Emergency\? Call or text \(901\) 582-8255, day or night/.test(p.caption)), 'day or night is only ever the 582 number');   /* patch MKTNUMS: the owner's new wording */
r = await DP.make({ now: NOW }); ok(r.made === 0 && Object.values(posts()).filter(p => p.daily).length === D.length, 'a second run makes nothing new', r);
at('2026-12-24T16:30:00Z'); r = await DP.make({ now: NOW }); ok(r.made === 1 && r.away === 1 && post('dp_2026-12-23').status === 'expired' && !post('dp_2026-12-23').caption && post('dp_2027-01-06'), 'next day: one new, yesterday\'s unused one is put away (kept, not deleted)', r);
const st = await MM.settings && 1; ok(st && !JSON.stringify(q()).includes('dp_'), 'still no card for them');

console.log('2. two years of days');
{ let all = [], bad = [], miss = 0; const t0 = Date.parse('2026-12-24T16:00:00Z'); for (let i = 0; i < 730; i++) { const x = DP.plan({ now: t0 + i * 864e5, posts: all.slice(-150), P: null, testi: [], nets: ['facebook'] }); all = all.concat(x); }
  const by = {}; all.forEach(p => (by[p.lib] = by[p.lib] || []).push(p.forDay)); Object.keys(by).forEach(k => by[k].sort().forEach((d, i, a) => { if (i && DP.gap(d, a[i - 1]) < 60) bad.push(k + ' ' + a[i - 1] + ' ' + d); }));
  const days = new Set(all.map(p => p.forDay)); for (let i = 0; i < 730; i++) { const d = DP.addDays('2026-12-24', i); if (!days.has(d) && !HOL.due(Date.parse(d + 'T06:00:00Z') - 864e5, 3).some(h => h.day === d)) miss++; }
  ok(!bad.length && !miss, 'two years: a post for every day and never the same words within 60 days', { bad: bad.slice(0, 5), miss });
  const pr = all.filter(p => DP.wordsProblems(p.caption).length); ok(!pr.length, 'every one passes the guard: no price, claim, address, insurance company or other phone', pr.slice(0, 3).map(p => [p.lib, DP.wordsProblems(p.caption)]));
  const LB = L('dailypost-lib.js').LIB; ok(LB.every(x => !x[2].length || all.filter(p => p.lib === x[0]).every(p => x[2].includes(+p.forDay.slice(5, 7)))), 'a season tip only comes in its season');
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], odd = LB.filter(x => MN.some((n, i) => new RegExp('(week|day|time|look|problem) in ' + n + '\\b').test(x[4]) && (x[2].length !== 1 || x[2][0] !== i + 1)));
  ok(!odd.length, 'no post talks about "a week in November" on a day in December (seen on a picture 12/23)', odd.map(x => x[0])); }

console.log('3. pictures and customers');
{ const pool = await L('mktplan.js').loadPool(); let all = []; const t0 = Date.parse('2027-01-04T16:00:00Z'); for (let i = 0; i < 200; i++) all = all.concat(DP.plan({ now: t0 + i * 864e5, posts: all.slice(-150), P: pool, testi, nets: ['facebook', 'instagram', 'gbp'] }));
  const refs = all.map(p => p.photoRef).filter(x => /^sb:/.test(x)); ok(refs.includes('sb:crm-files/r1a.jpg') && refs.includes('sb:crm-files/k1a.jpg') && !refs.some(x => /n1a/.test(x)), 'a good picture of any job (owner 12/28: no customer OK needed); by itself never the job that asked us not to', [...new Set(refs)]);
  const when = {}; all.forEach(p => { if (/^sb:/.test(p.photoRef)) (when[p.photoRef] = when[p.photoRef] || []).push(p.forDay); }); ok(Object.values(when).every(a => a.sort().every((d, i) => !i || DP.gap(d, a[i - 1]) >= 60)), 'the same picture never again within 60 days', when);
  const cw = all.filter(p => p.testimonialId); ok(cw.length > 0 && cw.every(p => p.testimonialId === 't1' && /Dana/.test(p.caption) && !/Testcase|Testwood/.test(p.caption)), 'a customer\'s words only with permission, first name only', cw.map(p => p.caption).slice(0, 1));
  const jobs = all.filter(p => p.jobId && !p.testimonialId); ok(jobs.length && jobs.every(p => !/Testcase|Madeup|Testwood|Sample/.test(p.caption)) && jobs.some(p => p.photoRefs && p.photoRefs.length === 2), 'finished and before / after posts name the city only', jobs.map(p => p.title)); }

console.log('4. an admin drops a post on a day');
fresh(); PAUSE.reset(); at('2026-12-28T14:00:00Z'); await DP.make({ now: NOW });   /* Mon Dec 28, 8 AM */
const setPic = id => { const p = post(id); if (!p.photoRef) { p.photoRef = DP.LOGO; p.needsPicture = false; } };
Object.keys(posts()).forEach(setPic);
ok(await PAUSE.isPaused() === true, 'data-entry mode is on');
r = await cal(2, 'cal_drop', { id: 'dp_2026-12-31', day: '2027-01-05' }); ok(r.st === 403 && post('dp_2026-12-31').status === 'draft', 'a PM cannot', r);
r = await cal(0, 'cal_drop', { id: 'dp_2026-12-31', day: '2027-01-05' }); let p = post('dp_2026-12-31');
ok(r.ok && r.approved && p.status === 'approved' && p.approvedEmail === 'owner1@grayco-cs.com' && r.posts[0].id === p.id, 'an admin\'s drop is the yes: approved, his name on it', r);
ok(!q().length, 'and no card on ✅ Approvals');
ok(ct(p.netAt.gbp).includes('9:00 AM') && ct(p.netAt.facebook).includes('12:00 PM') && ct(p.netAt.instagram).includes('1:00 PM') && Object.values(p.whyAt).every(x => x === 'usual') && p.scheduleAt === p.netAt.gbp, 'Tuesday: Google 9 AM, Facebook noon, Instagram 1 PM, "usual best time"', p.netAt);
at('2027-01-05T14:50:00Z'); await M.runDue({}); ok(!outs().length, '8:50 AM: nothing yet');
at('2027-01-05T15:05:00Z'); await M.runDue({}); ok(gb().length === 1 && !fb().length && !ig().length && post(p.id).status === 'approved', '9:05: Google only', outs().map(x => x.u));
at('2027-01-05T18:05:00Z'); await M.runDue({}); ok(fb().length === 1 && !ig().length && gb().length === 1, '12:05: Facebook only', outs().map(x => x.u));
at('2027-01-05T19:05:00Z'); await M.runDue({}); ok(ig().length === 1 && fb().length === 1 && gb().length === 1 && post(p.id).status === 'posted', '1:05: Instagram, and it is marked posted', post(p.id));
await M.runDue({}); at('2027-01-06T15:05:00Z'); await M.runDue({}); ok(outs().filter(x => /222\/media_publish|111\/|localPosts/.test(x.u)).length === 3, 'each network once, never twice', outs().map(x => x.u));
ok(!KV.gc_office_tasks.length && !OUT.some(x => /resend|twilio/.test(x.u)), 'no To-Do, no e-mail, no text');

console.log('5. the times');
fresh(); PAUSE.reset(); at('2026-12-28T14:00:00Z'); await DP.make({ now: NOW }); Object.keys(posts()).forEach(setPic);
r = await cal(1, 'cal_drop', { id: 'dp_2026-12-29', day: '2027-01-06', time: '10:15' }); p = post('dp_2026-12-29'); ok(r.ok && p.status === 'approved' && ct(p.scheduleAt).includes('10:15 AM') && p.whyAt.facebook === 'typed', 'the office drops one and types 10:15', p.netAt);
r = await cal(0, 'cal_drop', { id: 'dp_2026-12-30', day: '2027-01-06', time: '12:00' }); ok(r.st === 409 && /3 hours apart/.test(r.error) && r.open === '13:15' && post('dp_2026-12-30').status === 'draft', 'noon the same day is refused in plain words, with the open time', r);
r = await cal(0, 'cal_drop', { id: 'dp_2026-12-30', day: '2027-01-06' }); p = post('dp_2026-12-30'); ok(r.ok && Object.values(p.netAt).every(t => Math.abs(Date.parse(t) - Date.parse(post('dp_2026-12-29').scheduleAt)) >= 3 * 36e5) && Object.values(p.whyAt).includes('moved'), 'without a typed time it moves to the nearest open time', { n: p.netAt, w: p.whyAt });
at('2026-12-28T20:20:00Z'); r = await cal(0, 'cal_drop', { id: 'dp_2026-12-31', day: '2026-12-28' }); ok(r.ok && ct(post('dp_2026-12-31').scheduleAt).includes('2:30 PM'), 'dropped on today at 2:20 PM: the next open quarter hour', post('dp_2026-12-31').netAt);
at('2026-12-29T03:00:00Z'); r = await cal(0, 'cal_drop', { id: 'dp_2027-01-02', day: '2026-12-28' }); ok(r.st === 409 && /left today/.test(r.error), 'at 9 PM today is over', r);
r = await cal(0, 'cal_drop', { id: 'dp_2027-01-02', day: '2026-12-27' }); ok(r.st === 409 && /has passed/.test(r.error), 'a past day is refused', r);
{ const T = { on: true, days: { 2: 16 } }; ok(PC.bestHour('facebook', '2027-01-12', {}, T).h === 16 && PC.bestHour('facebook', '2027-01-12', {}, T).why === 'leads' && PC.bestHour('facebook', '2027-01-13', {}, T).why === 'usual', 'when there are enough leads: the hour people contact us that weekday');
  const mk = (i, h, likes) => ({ id: 'o' + i, status: 'posted', results: { facebook: { ok: true, at: new Date(C.ctToMs(2026, 11, 2 + i % 5, h, 5)).toISOString() } }, insights: { facebook: { likes, comments: 0, reach: 0 } } });
  const few = [0, 1, 2, 3, 4, 5].map(i => mk(i, 17, 30)), many = few.concat([6, 7, 8, 9, 10, 11].map(i => mk(i, 11, 5)));
  ok(!PC.bestHour('facebook', '2027-01-12', PC.ownBest(few), T).why.includes('own') && PC.bestHour('facebook', '2027-01-12', PC.ownBest(many), T).h === 17 && PC.bestHour('facebook', '2027-01-12', PC.ownBest(many), T).why === 'own' && PC.bestHour('instagram', '2027-01-12', PC.ownBest(many), null).why === 'usual', 'with 12 posts of our own on Facebook: the hour our posts did best (Facebook only), before that not');
  const TT = L('mkttrends.js'), rows = []; for (let d = 0; d < 7; d++) for (let i = 0; i < 12; i++) rows.push({ dow: d, hour: 10 + (i % 3) }); const b = TT.bestPostTimes(rows); ok(b.enough && Object.keys(b.days).length === 7 && b.days[2] === 10 && b.soc.mon === '10:00', 'the weekly job now gives every weekday, not only Mon / Wed / Fri', b); }

console.log('6. the Marketing Manager');
fresh(); PAUSE.reset(); at('2026-12-28T14:00:00Z'); await DP.make({ now: NOW }); Object.keys(posts()).forEach(setPic);
r = await cal(3, 'cal_drop', { id: 'dp_2026-12-30', day: '2027-01-05' }); p = post('dp_2026-12-30'); ok(r.ok && r.waiting && !r.approved && p.status === 'waiting' && wait().length === 1 && wait()[0].kind === 'social_post' && wait()[0].officeOk === true && !p.approvedBy, 'his drop goes on ✅ Approvals', { r, q: wait().map(x => x.title) });
at('2027-01-05T19:30:00Z'); await M.runDue({}); ok(!outs().length, 'its time comes with no yes: nothing posts');
KV.gc_mkt_v1.posts.near = { id: 'near', status: 'posted', networks: ['facebook'], postedAt: '2027-01-05T19:00:00Z', results: { facebook: { ok: true, at: '2027-01-05T19:00:00Z' } } };
r = await P._core.approvalAction({ op: 'approve', id: wait()[0].id }, who(0)); delete KV.gc_mkt_v1.posts.near; p = post('dp_2026-12-30'); ok(r.status === 200 && p.status === 'approved' && Date.parse(p.scheduleAt) > NOW && ct(p.scheduleAt).includes('4:00 PM'), 'an admin says yes at 1:30 PM that day, another post went out at 1: it gets the next open time (else it goes out now: MKTEITHER)', { r: r.out, n: p.netAt });
r = await cal(3, 'cal_edit', { id: p.id, caption: 'New words from the Marketing Manager about roofs in Bartlett.' }); p = post(p.id); ok(r.ok && p.status === 'waiting' && !p.approvedBy && wait().length === 1, 'he changes the words of an approved post: it waits for a yes again', p.status);
at('2027-01-05T20:30:00Z'); await M.runDue({}); ok(!outs().length, 'and does not post');
r = await cal(0, 'cal_drop', { id: p.id, day: '2027-01-07', keep: true }); ok(r.ok && post(p.id).status === 'approved' && !wait().length && q().filter(x => x.status === 'sent').length === 2, 'an admin drops the waiting post himself: approved, and its card leaves the list', q().map(x => x.status));
{ const mine = MM.redactDoc(clone(KV.gc_mkt_v1)); const x = mine.posts[p.id]; x.status = 'approved'; x.scheduleAt = '2027-01-09T18:00:00Z'; x.approvedBy = 'Ann Owner'; x.netAt = {}; x.at = '2027-06-01T00:00:00Z'; const real = clone(KV.gc_mkt_v1); MM.mergeWrite(real, mine, { name: 'Mia Market' }); ok(real.posts[p.id].status === 'draft', 'a page of his that writes a new time straight into an approved post makes it a draft', real.posts[p.id].status); }
{ AUTHED = 'mia@example.test'; let a = await FN.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ op: 'cal_view' }) }); const v = JSON.parse(a.body); a = await FN.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ op: 'cal_drop', id: 'dp_2026-12-31', day: '2027-01-12' }) }); const d = JSON.parse(a.body);
  ok(v.ok && v.role === 'marketing' && v.linked.facebook === true && d.ok && d.waiting && !/Testwood|Testcase|Sample Trail/.test(a.body), 'over the real call: he may use the calendar, and gets no customer name or address', { v: v.error, d: d.error });
  a = await FN.handler({ httpMethod: 'POST', headers: {}, body: '{"op":"cal_view"}' }); ok(a.statusCode === 401, 'not signed in → refused'); AUTHED = null; }

console.log('7. move, take off, undo');
fresh(); PAUSE.reset(); at('2026-12-28T14:00:00Z'); await DP.make({ now: NOW }); Object.keys(posts()).forEach(setPic); const X = 'dp_2027-01-02';
await cal(0, 'cal_drop', { id: X, day: '2027-01-04' }); const t1 = post(X).scheduleAt;
r = await cal(0, 'cal_drop', { id: X, day: '2027-01-08' }); ok(r.ok && ct(post(X).scheduleAt).startsWith('Fri') && post(X).status === 'approved', 'moved to Friday', ct(post(X).scheduleAt));
r = await cal(1, 'cal_undo', { id: X }); ok(r.st === 409, 'someone else cannot undo it', r);
r = await cal(0, 'cal_undo', { id: X }); ok(r.ok && post(X).scheduleAt === t1 && post(X).status === 'approved', 'Undo puts it back on Monday');
r = await cal(0, 'cal_off', { id: X }); ok(r.ok && post(X).status === 'draft' && !post(X).scheduleAt && !post(X).approvedBy, 'dragged off: a ready draft again');
at('2027-01-04T18:30:00Z'); await M.runDue({}); ok(!outs().length, 'and it does not post');
at('2026-12-28T14:05:00Z'); r = await cal(0, 'cal_undo', { id: X }); ok(r.ok && post(X).status === 'approved' && post(X).scheduleAt === t1, 'Undo puts it back on the calendar');
await cal(0, 'cal_off', { id: X }); await cal(0, 'cal_drop', { id: X, day: '2027-01-09' }); r = await cal(0, 'cal_undo', { id: X }); ok(r.ok && post(X).status === 'draft' && !post(X).scheduleAt && !post(X).approvedBy, 'Undo of a first drop: back in the list, no yes left on it');
await cal(3, 'cal_drop', { id: X, day: '2027-01-09' }); await cal(3, 'cal_drop', { id: X, day: '2027-01-10' }); ok(wait().length === 1, 'the Marketing Manager moves a waiting post: one card, not two', q().map(x => x.status)); await cal(3, 'cal_off', { id: X }); ok(!wait().length, 'he takes it off: the card leaves ✅ Approvals');
await HOL.scheduled({ now: NOW }); r = await cal(0, 'cal_drop', { id: 'hol_2027_newyear', day: '2027-01-02' }); ok(r.st === 409 && /holiday post stays/.test(r.error), 'a holiday post stays on its day', r);
{ const n = Object.values(posts()).find(z => z.daily && z.id !== X && z.status === 'draft'); n.photoRef = ''; n.needsPicture = true; r = await cal(0, 'cal_drop', { id: n.id, day: '2027-01-11' }); ok(r.st === 409 && r.needsPicture === true && post(n.id).status === 'draft', 'no picture yet → it asks for one first', r);
  const pk = await cal(0, 'cal_pics', {}); ok(pk.ok && pk.pics.some(z => /r1a/.test(z.ref)) && pk.pics.some(z => /n1a/.test(z.ref) && z.asked === true) && pk.pics.every(z => /^https/.test(z.url)), 'the picker shows every job\'s photos; the one that asked us not to is marked', pk.pics);
  r = await cal(0, 'cal_edit', { id: n.id, photoRef: 'sb:crm-files/n1a.jpg' }); ok(r.ok, 'and a person may still pick it (owner 12/28)', r);
  r = await cal(0, 'cal_edit', { id: n.id, photoRef: 'sb:crm-files/r1a.jpg' }); ok(r.ok && post(n.id).photoRef === 'sb:crm-files/r1a.jpg' && !post(n.id).needsPicture, 'a marked one can'); r = await cal(0, 'cal_edit', { id: n.id, photoRef: 'sb:crm-files/newupload.jpg' }); ok(r.ok && post(n.id).photoRef === 'sb:crm-files/newupload.jpg', 'or his own picture');
  r = await cal(0, 'cal_drop', { id: n.id, day: '2027-01-11' }); ok(r.ok && post(n.id).status === 'approved', 'then it goes on the day', r);
  r = await cal(0, 'cal_edit', { id: n.id, caption: 'Call us at 901-555-0100 for a visit to 4021 Testwood Cove.' }); ok(r.st === 409, 'words with an address or another phone are refused', r.error); r = await cal(0, 'cal_edit', { id: n.id, caption: 'Words the owner typed himself.' }); ok(r.ok && post(n.id).status === 'approved' && post(n.id).caption === 'Words the owner typed himself.', 'his own new words stay approved'); }

console.log('8. not linked');
fresh(); PAUSE.reset(); link(false); at('2026-12-28T14:00:00Z'); await DP.make({ now: NOW }); Object.keys(posts()).forEach(setPic);
r = await cal(0, 'cal_view', {}); ok(r.ok && !r.linked.facebook && !r.linked.instagram && !r.linked.gbp, 'the calendar is told nothing is linked', r.linked);
await cal(0, 'cal_drop', { id: 'dp_2026-12-29', day: '2026-12-29' }); await cal(0, 'cal_drop', { id: 'dp_2026-12-30', day: '2027-01-05' });
at('2026-12-29T19:10:00Z'); await M.runDue({}); await M.runDue({}); p = post('dp_2026-12-29'); ok(p.status === 'approved' && p.needsManual === true && /not linked/.test(p.lastError) && !outs().length && !(KV.gc_office_tasks || []).length, 'its time comes: it says "not posted, not linked", no false "posted", no To-Do', { s: p.status, e: p.lastError, t: KV.gc_office_tasks });
link(true); at('2027-01-05T18:10:00Z'); await M.runDue({}); ok(post('dp_2026-12-29').status === 'approved' && fb().length === 1 && post('dp_2026-12-30').results.facebook.ok, 'Facebook linked on Jan 5: that day\'s post goes; the week-old one does not jump out', { a: post('dp_2026-12-29').status, n: fb().length });
delete process.env.META_IG_USER_ID; at('2027-01-05T19:10:00Z'); await M.runDue({}); p = post('dp_2026-12-30'); ok(p.status === 'posted' && p.results.instagram.notLinked === true && !p.results.instagram.ok, 'Instagram alone not linked: the others count as posted, Instagram says not linked', p.results); link(true);
r = await cal(0, 'cal_drop', { id: 'dp_2026-12-29', day: '2027-01-08' }); ok(r.ok && !post('dp_2026-12-29').needsManual, 'the missed one can be dropped on a new day');
{ /* two late posts in one run: 3 hours stay between them */ const a = post('dp_2026-12-29'); fresh(); const mk = id => Object.assign(clone(a), { id, results: {}, scheduleAt: '2027-01-04T15:00:00Z', netAt: { facebook: '2027-01-04T15:00:00Z' }, networks: ['facebook'], caption: 'Post ' + id }); KV.gc_mkt_v1.posts = { a1: mk('a1'), a2: mk('a2') }; at('2027-01-04T15:05:00Z'); await M.runDue({}); const n1 = fb().length; at('2027-01-04T17:00:00Z'); await M.runDue({}); const n2 = fb().length; at('2027-01-04T18:10:00Z'); await M.runDue({}); ok(n1 === 1 && n2 === 1 && fb().length === 2, 'two posts due at once: the second waits its 3 hours', [n1, n2, fb().length]); }

console.log('9. results');
fresh(); at('2027-02-10T12:05:00Z'); KV.gc_mkt_v1.posts = {}; for (let i = 0; i < 40; i++) KV.gc_mkt_v1.posts['z' + i] = { id: 'z' + i, status: 'posted', networks: ['facebook'], postedAt: new Date(NOW - (41 - i) * 864e5).toISOString(), results: { facebook: { ok: true, id: '111_' + i, at: new Date(NOW - (41 - i) * 864e5).toISOString() } }, at: '2027-01-01T00:00:00Z' };
await M.refreshInsights(); const n1 = Object.values(posts()).filter(x => x.insights || x.insightsTry).length; at('2027-02-11T12:05:00Z'); await M.refreshInsights(); const n2 = Object.values(posts()).filter(x => x.insights || x.insightsTry).length;
ok(n1 === 25 && n2 === 40 && posts().z39.insights && posts().z39.insights.facebook.likes != null, '40 posts: all have their likes / comments / reach after two mornings', [n1, n2, posts().z39]);
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
