// test_MKTEITHER_fn.mjs [worktree] — patch MKTEITHER (owner 12/28: "I want to eventually auto post our marketing posts but for now admin reviews and so
// does marketing manager anyone that approves sends it in" · "The customers do not have to ok us posting pics. We will post pics").
// Made-up people and jobs only; every outside call is caught here. Data-entry mode is ON, as it is now.
//   1 every kind of post x every role: who sees it, who may approve, posted once        2 both at the same second   3 his own post, a warning flag
//   4 photos of every job (house, commercial, GC, no answer, asked not to)              5 changes, send back        6 failed / not connected / try again
//   7 posting by itself is off, whatever stage is saved; only an Admin turns it on      8 ad money, payouts, e-mail campaigns unchanged; public website
//   9 one bundled notice, no texts, no e-mails, quiet hours                            10 monthly plan, a holiday post after its day
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', AYRSHARE_API_KEY: 'ay-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GBP_ACCOUNT_ID', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v)), D0 = '@grayco-cs.com';
const PEOPLE = { admin: ['Ann Admin', 'ann' + D0, 'Admin', 'admin'], office: ['Olive Office', 'office' + D0, 'Office Manager', 'office'], mm1: ['Max Profile', 'max' + D0, 'Marketing Manager', 'staff'], mm2: ['Mia Position', 'mia' + D0, 'Marketing Manager', 'staff'], pm: ['Pat Manager', 'pm' + D0, 'Project Manager', 'pm'], tech: ['Tim Tech', 'tim' + D0, 'Technician', 'staff'] };
const users = Object.keys(PEOPLE).map(k => ({ id: 'u_' + k, name: PEOPLE[k][0], email: PEOPLE[k][1], role: PEOPLE[k][2] }));
const staff = Object.keys(PEOPLE).map(k => k === 'mm1' ? { email: PEOPLE[k][1], name: PEOPLE[k][0], role: 'staff', active: false, profile: 'marketing', mkt_active: true } : { email: PEOPLE[k][1], name: PEOPLE[k][0], role: PEOPLE[k][3], active: true, profile: null, mkt_active: false });
const J = (id, name, type, more) => Object.assign({ id, name, client: 'Dana ' + name, type, status: 'Completed', completedAt: '2026-12-10', address: '4021 ' + name.replace(/\s/g, '') + ' Cove, Bartlett, TN 38133' }, more || {});
const JOBS = [J('H1', 'House', 'Roofing'), J('C1', 'Shop', 'Commercial', { customerType: 'commercial' }), J('G1', 'Builder', 'Remodel', { customerType: 'General Contractor' }), J('N1', 'Nope', 'Remodel', { marketingOk: false }), J('N2', 'Opt', 'Roofing', { mktOptOut: true })];
const PIC = JOBS.flatMap(j => [{ id: 'b_' + j.id, jobId: j.id, ref: 'sb:crm-files/b_' + j.id + '.jpg', tag: 'Before', at: '2026-12-01T12:00:00Z', shared: true }, { id: 'a_' + j.id, jobId: j.id, ref: 'sb:crm-files/a_' + j.id + '.jpg', tag: 'After', at: '2026-12-09T12:00:00Z', shared: true }]);
let KV, OUT, tick = 0, NET = 'ok', NOW = 0; const RD = Date.now;
const fresh = o => { KV = Object.assign({ gc_mkt_v1: { posts: {}, cfg: { main: { id: 'main' } } }, projects: clone(JOBS), gc_photos: clone(PIC), customers: [{ id: 'c1', name: 'Dana House', email: 'dana@example.com' }], users: clone(users), gc_automation_pause: { on: true }, gc_approval_queue: [], gc_office_tasks: [] }, o || {}); OUT = []; NET = 'ok'; process.env.AYRSHARE_API_KEY = 'ay-test'; try { L('pause.js').reset(); L('office-access.js')._reset(); } catch (e) {} };
global.fetch = async (u, o = {}) => {
  u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), R = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/auth\/v1\/user/.test(u)) { const k = String((o.headers || {}).Authorization || '').replace('Bearer tok-', ''); return PEOPLE[k] ? R({ id: 'u_' + k, email: PEOPLE[k][1] }) : R({}, 401); }
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '', k0 = kp.replace(/^eq\./, '');
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : kp ? [k0] : Object.keys(KV).filter(k => k[0] !== '@'); return R(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: typeof KV[k] === 'string' ? KV[k] : JSON.stringify(KV[k]), updated_at: KV['@' + k] || '2026-12-01T00:00:00Z' }))); }
    if (m === 'DELETE') return R([]);
    const at = (q.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (m === 'PATCH' && at && at !== (KV['@' + k0] || '2026-12-01T00:00:00Z')) return R([]);   /* somebody saved first */
    const rows = [].concat(JSON.parse(o.body || '{}')); rows.forEach(b => { const k = b.key || k0; let v = b.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } KV[k] = v; KV['@' + k] = new Date(Date.parse('2026-12-01T00:00:00Z') + ++tick * 1000).toISOString(); });
    return R(rows.map(b => ({ key: b.key || k0, value: KV[b.key || k0], updated_at: KV['@' + (b.key || k0)] })), m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test\/rest\/v1\/gc_staff/.test(u)) { const em = /email=(?:eq|ilike)\.([^&]+)/.exec(u); return R(em ? staff.filter(x => x.email === decodeURIComponent(em[1]).toLowerCase()) : staff); }
  if (/sb\.test\/storage\/v1\/object\/sign/.test(u)) return R({ signedURL: '/object/sign/' + u.split('/sign/')[1] + '?token=t' });
  if (/gc_lead_inbox_kv/.test(u)) { const k = '~' + ((new URL(u).searchParams.get('key') || '').replace(/^eq\./, '') || [].concat(JSON.parse(o.body || '{}'))[0].key); if (m === 'GET') return R(KV[k] === undefined ? [] : [{ key: k.slice(1), value: KV[k], updated_at: '2026-12-01T00:00:00Z' }]); KV[k] = [].concat(JSON.parse(o.body || '{}'))[0].value; return R([{ key: k.slice(1), value: KV[k], updated_at: '2026-12-01T00:00:00Z' }], 201); }
  if (/sb\.test/.test(u)) return R([]);
  OUT.push({ u, m, b: String(o.body || '') });
  if (/ayrshare/.test(u)) { if (NET === 'down') return R({ status: 'error', message: 'Facebook says the sign-in has run out' }, 400); return R({ status: 'success', id: 'ay' + OUT.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1' }, { platform: 'instagram', status: 'success', id: 'i1' }, { platform: 'gmb', status: 'success', id: 'g1' }] }); }
  return R({ id: 'x' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), SOC = require(path.join(SRC, 'soc.js')), PLANFN = require(path.join(SRC, 'mkt-plan.js')), M = L('mkt.js'), MM = L('mm.js'), TT = L('mkttrends.js'), SC = L('soc-content.js'), SLIM = L('apprslim.js'), MP = L('mktplan.js'), PCAL = L('postcal.js');
const at = t => { NOW = Date.parse(t); }; at('2026-12-29T17:00:00Z');   /* Tue Dec 29, 11 AM Central */
Date.now = () => NOW; M._setNow(() => NOW); MM._setNow(() => NOW); PCAL._setNow(() => NOW); L('soc.js')._setNow(() => NOW);
const core = { queueApproval: P._core.queueApproval, officeTodo: P._core.officeTodo };
const whoOf = k => k === 'mm1' ? { ok: true, email: PEOPLE.mm1[1], name: PEOPLE.mm1[0], role: 'marketing', marketing: true } : { ok: true, email: PEOPLE[k][1], name: PEOPLE[k][0], role: PEOPLE[k][3] };
const call = async (mod, k, body) => { const r = await mod.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + k, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: {}, body: JSON.stringify(body) }); let out = {}; try { out = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, out }; };
/* each person the way their own app does it: the profile through the marketing function, everybody else through Approvals */
const act = (k, op, id, more) => k === 'mm1' ? call(SOC, k, Object.assign({ op: 'mm_approve', decision: op, id }, more || {})) : P._core.approvalAction(Object.assign({ op, id }, more || {}), whoOf(k));
const q = () => KV.gc_approval_queue, wait = () => q().filter(x => x.status === 'waiting'), card = id => q().find(x => x.id === id), post = id => ((KV.gc_mkt_v1 || {}).posts || {})[id];
const social = () => OUT.filter(x => /ayrshare|graph\.facebook|mybusiness/.test(x.u) && x.m === 'POST'), sent = () => OUT.filter(x => /resend|twilio|googleads/.test(x.u) && x.m !== 'GET');
const put = (id, o) => { KV.gc_mkt_v1.posts[id] = Object.assign({ id, title: 'Demo post', caption: 'A finished roof in Bartlett. Free estimates: 901-585-0944', networks: ['facebook', 'instagram'], photoRef: 'sb:crm-files/a_H1.jpg', jobId: 'H1', status: 'draft', createdAt: new Date(NOW).toISOString() }, o || {}); return id; };
const send = async (kind, id, k = 'admin', more = {}) => { const r = await M.queueForApproval(Object.assign({ kind, recId: id }, more), whoOf(k), core); return r.out && r.out.id ? r.out.id : r; };
const say = r => String((r.out && (r.out.say || r.out.error)) || '');

/* the seven kinds of post: how each gets onto Approvals */
const DUE = '2026-12-29T16:55:00Z';
const KINDS = {
  'a post somebody wrote': async () => send('social_post', put('p1', { scheduleAt: DUE })),
  'a post from the calendar': async () => send('social_post', put('p1', { cal: true, scheduleAt: '2026-12-29T17:00:00Z', netAt: { facebook: '2026-12-29T17:00:00Z', instagram: '2026-12-29T17:00:00Z' } }), 'admin'),
  'a holiday post': async () => send('social_post', put('p1', { holiday: 'newyear', kind: 'holiday', scheduleAt: DUE, expireAt: '2026-12-31T00:00:00Z' }), 'admin', { system: true }),
  'a review thank-you': async () => send('social_post', put('p1', { kind: 'review', reviewId: 'r1', autopilot: true, jobId: '', scheduleAt: DUE }), 'admin', { system: true }),
  'a post timed by Trends': async () => send('social_post', put('p1', { trendTimed: true, scheduleAt: DUE })),
  'the week of posts': async () => { ['w1', 'w2', 'w3'].forEach((x, i) => put(x, { socWeek: '2026-12-28', socDay: ['Mon', 'Wed', 'Fri'][i], socType: 'tip', socService: 'roofing', jobId: '', scheduleAt: i ? '2026-12-3' + (i - 1) + 'T17:00:00Z' : DUE })); KV.gc_mkt_v1.socweeks = { '2026-12-28': { id: '2026-12-28', week: '2026-12-28', postIds: ['w1', 'w2', 'w3'], status: 'draft' } }; return send('soc_week', '2026-12-28', 'admin', { system: true }); },
  'a post to try again': async () => { put('p1', { status: 'failed', approvedBy: 'Ann Admin', approvedEmail: PEOPLE.admin[1], claimAt: 'c1', lastError: 'Facebook said no', results: { facebook: { ok: false, error: 'Facebook said no' }, instagram: { ok: false, error: 'no' } }, scheduleAt: DUE }); await TT.surfaceFailures(); return (wait()[0] || {}).id; }
};
console.log('1. every kind of post, every role');
for (const kind of Object.keys(KINDS)) {
  const got = {}, bad = [];
  for (const k of ['admin', 'office', 'mm1', 'mm2', 'pm', 'tech']) {
    fresh(); const id = await KINDS[kind](), x = card(id); if (!x) { bad.push(k + ': no card ' + JSON.stringify(id)); continue; }
    if (k === 'admin') { const c = SLIM.classOf(x, { users }); if (!(c.cls === 'owner' && (c.also || []).includes('marketing') && (kind === 'a post to try again' || (c.also || []).includes('office')))) bad.push('not at once on the Admin\'s list: ' + JSON.stringify(c)); if (x.holder) bad.push('held by one person'); }
    if (/^mm/.test(k)) { const l = await call(SOC, k, { op: 'mm_approvals' }), it = (l.out.items || []).find(y => y.id === id); if (!(it && it.mine === true && it.status === 'waiting')) bad.push(k + ' does not have it with a button: ' + l.status + ' ' + JSON.stringify(it || l.out).slice(0, 120)); }
    const r = await act(k, 'approve', id); got[k] = r.status;
    const may = !/^(pm|tech)$/.test(k) && !(k === 'office' && kind === 'a post to try again') /* the office: what it could before */, n = social().length; if (may ? !(r.status === 200 && r.out.ok) : r.status !== 403) bad.push(k + ' ' + r.status + ' ' + say(r));
    if (may && n !== 1) bad.push(k + ': went out ' + n + ' times at the press'); if (!may && (n || card(id).status !== 'waiting')) bad.push(k + ' changed it');
    if (may) { await M.runDue({}); if (social().length !== 1) bad.push(k + ': the 15-minute job posted it again'); const a = (card(id).approvals || [])[0] || {}; if (!(a.by === PEOPLE[k][0] && a.at)) bad.push('history does not say who and when'); if (/^mm/.test(k) && a.role !== 'marketing') bad.push('role ' + a.role); if ((await act(k === 'admin' ? 'mm1' : 'admin', 'approve', id)).status !== 409) bad.push('a second yes was taken'); }
  }
  ok(!bad.length, kind + ': an Admin, the office and both marketing sign-ins see it at once and send it, once; a PM and a technician cannot', { got, bad });
}

console.log('2. both at the same second');
fresh(); let id = await KINDS['a post somebody wrote'](); let two = await Promise.all([act('admin', 'approve', id), act('mm1', 'approve', id), act('mm2', 'approve', id)]); await M.runDue({});
ok(social().length === 1 && two.filter(r => r.status === 200 && r.out.ok).length === 1 && two.filter(r => r.status === 409).length === 2, 'three yeses at once: it goes out one time, the others are told it was handled', two.map(r => [r.status, say(r)]));
ok(two.some(r => r.out.ok && /^Posted on Facebook and Instagram\.?$/.test(r.out.say || '')), 'after the yes it says "Posted on Facebook and Instagram"', two.map(say));

console.log('3. his own post, a warning, a later time');
for (const k of ['mm1']) { fresh(); put('own', { scheduleAt: '' }); let r = await call(SOC, k, { op: 'mm_queue', kind: 'social_post', recId: 'own' }); r = await act(k, 'approve', r.out.id); ok(r.status === 200 && post('own').status === 'posted' && social().length === 1, 'he approves a post he made himself (no time set: it goes out now)', r); }
fresh(); put('own2', { cal: true, status: 'draft', scheduleAt: '' }); { let r = await PCAL.op('cal_drop', { id: 'own2', day: '2027-01-05' }, whoOf('mm1'), 'marketing', { core }); r = await act('mm1', 'approve', (wait()[0] || {}).id); ok(r.status === 200 && post('own2').status === 'approved' && /Jan 5 at/.test(r.out.say), 'one he put on the calendar too: it posts at its time', r); }
fresh(); put('own3', { scheduleAt: DUE }); await M.queueForApproval({ kind: 'social_post', recId: 'own3' }, Object.assign(whoOf('admin'), { email: PEOPLE.mm2[1], name: PEOPLE.mm2[0] }), core); { const c = wait()[0]; c.enteredBy = PEOPLE.mm2[1]; const r = await act('mm2', 'approve', c.id); ok(r.status === 200 && post('own3').status === 'posted', 'the other sign-in too', r); }
for (const k of ['mm1', 'mm2']) { fresh(); id = await send('social_post', put('p1', { caption: 'New roofs, 10% off this month in Bartlett.', scheduleAt: '2027-01-04T15:00:00Z' })); const x = card(id), l = await call(SOC, k, { op: 'mm_approvals' }), it = (l.out.items || [])[0] || {}; const r = await act(k, 'approve', id);
  ok(x.flags.includes('price') && (it.warn || []).some(t => /price/i.test(t)) && r.status === 200 && post('p1').status === 'approved' && !social().length, k + ': a price in the words is said plainly and does not lock him out', { warn: it.warn, r });
  ok(/^Approved\. It posts (Mon, )?Jan 4 at 9 AM\.?$/.test(r.out.say || ''), '… and with a time set it says when it posts', r.out.say); }
at('2027-01-04T15:01:00Z'); await M.runDue({}); ok(social().length === 1 && post('p1').status === 'posted', 'it goes out at its time, once'); at('2026-12-29T17:00:00Z');

console.log('4. photos of every job');
fresh(); { const doc = KV.gc_mkt_v1, ph = MM.photos({ projects: JOBS, gc_photos: PIC }, doc).map(x => x.id), jb = MM.jobs({ projects: JOBS }, doc), pl = await MP.loadPool(), el = pl.pool.eligible.concat(pl.pool.candidates).map(x => x.jobId);
  ok(JOBS.every(j => ph.includes('a_' + j.id)), 'the post picker has the photos of every job: house, commercial, builder, and one that asked not to', ph);
  ok(jb.every(x => x.marketingOk === true) && JOBS.every(j => el.includes(j.id)), 'the monthly plan\'s list too', el);
  const ba = L('bapicks.js'), bp = await ba.load({ M }); ok(JOBS.every(j => (bp.jobs || []).some(x => x.jobId === j.id && x.ok === true)), 'before / after picks: every finished job', (bp.jobs || []).map(x => [x.jobId, x.ok]));
  ok(!TT.videoBlock(doc, JOBS, [{ videoRef: 'sb:crm-files/v.mp4', jobId: 'C1' }, { videoRef: 'sb:crm-files/v.mp4', jobId: 'N1' }]), 'a video of any job is not held back'); }
for (const j of ['C1', 'G1', 'H1']) { fresh(); put('p1', { photoRef: '', jobId: '', scheduleAt: DUE }); id = await send('social_post', 'p1'); let r = await act('mm1', 'editpost', id, { photoRef: 'sb:crm-files/a_' + j + '.jpg' }); const l = await call(SOC, 'mm1', { op: 'mm_approvals' }), it = (l.out.items || [])[0] || {}; const r2 = await act('mm1', 'approve', id);
  ok(r.status === 200 && r2.status === 200 && social().length === 1 && social()[0].b.includes('a_' + j) && it.view && !it.view.posts[0].asked, 'a picture of the ' + { C1: 'commercial', G1: 'builder\'s', H1: 'house' }[j] + ' job (no answer recorded): picked, approved, posted, no question', { r, r2, it: it.view }); }
for (const j of ['N1', 'N2']) { fresh(); id = await send('social_post', put('p1', { photoRef: 'sb:crm-files/a_' + j + '.jpg', jobId: j, scheduleAt: DUE })); const x = card(id), r = await act(j === 'N1' ? 'mm2' : 'admin', 'approve', id); ok(/This customer asked us not to post their job/.test(JSON.stringify(x && x.meta && x.meta.view || '')) && r.status === 200 && social().length === 1, 'a job whose customer asked us not to: the card says so, and the person decides', { v: x && x.meta && x.meta.view, r }); }
fresh(); KV.gc_mkt_v1.perms = { job_H1: { id: 'job_H1', jobId: 'H1', marketing: false }, job_C1: { id: 'job_C1', jobId: 'C1', marketing: true } }; { const PH = L('mktpost.js'); ok(PH.askedNot(KV.gc_mkt_v1, JOBS[0]) && !PH.askedNot(KV.gc_mkt_v1, JOBS[1]) && !PH.askedNot({}, JOBS[2]), 'the old records still count: a recorded no shows the line, a yes or nothing does not'); }
fresh(); id = await send('social_post', put('p1', { scheduleAt: DUE })); { const r = await act('mm1', 'editpost', id, { text: 'Thank you Dana House, 4021 House Cove looks great' }); ok(r.status !== 200 && !/Dana/.test(post('p1').caption), 'a customer\'s name or house number still cannot be put in the words', r); }

console.log('5. change it, send it back');
for (const k of ['mm1', 'mm2', 'admin']) { fresh(); id = await send('social_post', put('p1', { versions: { facebook: { caption: 'Old words fb' }, instagram: { caption: 'Old words ig', hashtags: '#a' } }, scheduleAt: DUE })); let r = await act(k, 'editpost', id, { text: 'New words from ' + k + ' about a roof in Bartlett.', photoRef: 'sb:crm-files/a_C1.jpg' }); const x = card(id); const r2 = await act(k === 'admin' ? 'mm1' : 'admin', 'approve', id);
  ok(r.status === 200 && x.status === 'waiting' && x.meta.view.posts[0].text === 'New words from ' + k + ' about a roof in Bartlett.' && r2.status === 200 && social().every(y => y.b.includes('New words from ' + k) && y.b.includes('a_C1')) && social().length === 1, k + ' changes the words and the picture; the other one approves; the new ones go out', { r, r2, s: social().map(y => y.b) }); }
fresh(); id = await KINDS['the week of posts'](); { const r = await act('mm2', 'editpost', id, { postId: 'w2', text: 'Wednesday: check your gutters.' }), v = card(id).meta.view.posts; ok(r.status === 200 && v.length === 3 && v[1].text === 'Wednesday: check your gutters.' && post('w2').caption === 'Wednesday: check your gutters.', 'one post of the week can be changed on its card', r); }
fresh(); id = await KINDS['a post somebody wrote'](); { const r = await act('mm2', 'reject', id, { reason: 'Use a brighter picture' }), l = await call(SOC, 'mm1', { op: 'mm_approvals' }); ok(r.status === 200 && post('p1').status === 'rejected' && post('p1').reason === 'Use a brighter picture' && !social().length && !(l.out.items || []).some(x => x.status === 'waiting'), 'send back with a reason: not posted, off everybody\'s list, the reason is kept', r); }

console.log('6. when it does not go out');
fresh(); NET = 'down'; id = await KINDS['a post somebody wrote'](); { let r = await act('mm1', 'approve', id); ok(r.out.ok && r.out.posted !== true && /^Not posted/.test(r.out.say || '') && /sign-in has run out/.test(r.out.say) && r.out.retry === true && post('p1').status === 'failed', 'Facebook refuses: it says so plainly, with Try again', r.out);
  r = await act('mm2', 'retrypost', id); ok(/^Not posted/.test(r.out.say || '') && post('p1').status !== 'posted', 'Try again while it still refuses: the same, never "posted"', r.out); NET = 'ok'; await TT.surfaceFailures(); r = await act('admin', 'retrypost', id); ok(r.status === 200 && /^Posted on Facebook and Instagram/.test(r.out.say || '') && post('p1').status === 'posted' && social().length === 3 && !wait().length, 'Try again when it is back: posted once, and its "try again" card leaves too', { r: r.out, n: social().length, w: wait().map(x => x.id) });
  r = await act('mm1', 'retrypost', id); ok(social().length === 3, 'once it is out, Try again does nothing', r.out); ok((await act('pm', 'retrypost', id)).status === 403, 'a PM cannot press it'); }
fresh(); delete process.env.AYRSHARE_API_KEY; id = await KINDS['a post somebody wrote'](); { const r = await act('mm2', 'approve', id); ok(r.out.ok && r.out.posted !== true && /^Not posted: Facebook and Instagram are not connected yet/.test(r.out.say || '') && r.out.retry === true && post('p1').status !== 'posted', 'not connected: said plainly', r.out); }

console.log('7. nothing posts by itself');
const stage3 = o => fresh(Object.assign({}, o || {})) || (KV.gc_mkt_v1.cfg.main.apprStage = { stage: 3, since: '2026-11-01', known: ['post:custom:', 'post:tip:roofing', 'email:custom'] });
stage3(); { put('p1', { scheduleAt: DUE }); const r = await M.queueForApproval({ kind: 'social_post', recId: 'p1' }, whoOf('admin'), core); at('2027-01-02T17:00:00Z'); await M.runDue({}); at('2026-12-29T17:00:00Z'); ok(!r.out.auto && wait().length === 1 && !social().length && post('p1').status === 'waiting', 'stage 3 is saved: a post still waits for a person', r); }
stage3({ gc_appr_trust: { mode: { social_post: { mode: 'auto', at: '2026-12-01' }, soc_week: { mode: 'auto', at: '2026-12-01' } }, pm: {} } }); KV.gc_automation_pause = { on: false }; id = await KINDS['a post somebody wrote'](); ok(wait().length === 1 && !social().length, '"Automatic" in the Trust settings does not post it either', q().map(x => [x.id, x.status]));
stage3(); KV.gc_automation_pause = { on: false }; L('pause.js').reset(); put('p1', { status: 'approved', approvedBy: 'Autopilot (stage 3)', autoApproved: true, vetoUntil: DUE, scheduleAt: DUE }); await M.runDue({}); ok(!social().length && post('p1').status === 'waiting' && wait().length === 1, 'one that was let through by itself before goes back to a person', [post('p1').status, social().length]);
{ const r = []; for (const k of ['mm1', 'mm2', 'office', 'pm']) r.push([(await call(SOC, k, { op: 'mm_settings', set: { autoPost: true } })).status, (await MM.settings()).autoPost]); ok(r.every(x => x[0] === 403 && x[1] === false), 'only an Admin can switch it on', r); }
stage3(); KV.gc_automation_pause = { on: false }; L('pause.js').reset(); { let r = await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); const on = r.out.mm && r.out.mm.autoPost; put('p1', { scheduleAt: '' }); put('p2', { scheduleAt: '', caption: 'Roofs, 10% off' }); r = await M.queueForApproval({ kind: 'social_post', recId: 'p1' }, whoOf('admin'), core); const f = await M.queueForApproval({ kind: 'social_post', recId: 'p2' }, whoOf('admin'), core); await M.runDue({}); const n0 = social().length; at('2026-12-30T18:00:00Z'); await M.runDue({}); at('2026-12-29T17:00:00Z');
  ok(on === true && r.out.auto === true && !n0 && social().length === 1 && f.out.queued && post('p2').status === 'waiting', 'later, when an Admin turns it on: an ordinary post goes out a day after it is made; one with a price still waits', { on, r, n0, n: social().length, f }); }

console.log('8. what stays as it was');
fresh(); { const bad = []; for (const k of ['mm1', 'mm2']) for (const [kind, coll] of [['mkt_ad', 'adchanges'], ['mkt_payout', 'payouts'], ['mkt_addraft', 'addrafts'], ['mkt_spend', '']]) { KV.gc_approval_queue = []; await P._core.queueApproval({ id: 'm1', kind, title: 'Money', pid: '', jobName: '', pm: null, to: '', subject: 'x', html: '<p>x</p>', attachments: [], meta: { recId: 'z', coll, amount: 100 }, mmOk: false }); const r = await act(k, 'approve', 'm1'); if (r.status !== 403 || card('m1').status !== 'waiting') bad.push([k, kind, r.status]); } ok(!bad.length, 'ad money and payouts: neither marketing sign-in can approve them', bad); }
for (const st of [1, 2]) { fresh(); KV.gc_automation_pause = { on: true }; KV.gc_mkt_v1.cfg.main.apprStage = { stage: st, known: ['email:custom'] }; KV.gc_mkt_v1.campaigns = { c1: { id: 'c1', title: 'Hello', subject: 'Hello', body: '<p>Hi</p>', aud: { type: 'all' }, status: 'draft' } }; const x = await M.queueForApproval({ kind: 'mkt_campaign', recId: 'c1' }, whoOf('admin'), core), cid = x.out.id, r2 = await act('mm2', 'approve', cid), l2 = await call(SOC, 'mm2', { op: 'mm_approvals' }); const c = card(cid) || {}; const was = c.mmOk === true, r1 = await act('mm1', 'approve', cid);
  ok(r2.status === 403 && !(l2.out.items || []).some(y => y.kind === 'mkt_campaign') && (r1.status === 200) === was && !sent().length, 'stage ' + st + ': an e-mail campaign keeps its own rule (' + (was ? 'the profile may, as before' : 'not his') + '; the position never)', { r1: r1.status, r2: r2.status, was }); }
{ const src = fs.readFileSync(path.join(SRC, '_lib', 'mkt2.js'), 'utf8'); ok(src.includes("(perm[p.id] || p.marketingOk === true || p.mktPhotoOk === true) && doneJob(p)"), 'the public website shows no more job photos than before'); }

console.log('9. notices');
fresh(); at('2026-12-29T17:00:00Z'); { const N = L('mktpost.js'); await send('social_post', put('p1', { scheduleAt: '2027-01-04T15:00:00Z' })); await send('social_post', put('p2', { scheduleAt: '2027-01-05T15:00:00Z' })); const T = KV.gc_office_tasks.filter(t => /appr/.test(t.id)); const pushes = []; const tell = async () => N.notice(NOW, { push: async (to, m) => { pushes.push([to, m]); return {}; } });
  await tell(); await tell(); const B = L('stafftext.js'), bell = JSON.stringify(KV['~' + B.BELL] || {}); ok(!T.length, 'no To-Do per post', T.map(t => t.label));
  ok(/2 posts are waiting for a yes/.test(bell) && ['admin', 'mm1', 'mm2'].every(k => bell.includes(PEOPLE[k][1])) && !bell.includes(PEOPLE.pm[1]) && bell.split('2 posts are waiting').length - 1 === 3 || false, 'one notice for both posts to each of them', bell.slice(0, 500));
  ok(pushes.length === 1 && !sent().length, 'one app notice, no text, no e-mail', { p: pushes, s: sent() });
  KV.gc_mkt_notice = undefined; at('2026-12-30T02:00:00Z'); const n0 = pushes.length; await tell(); ok(pushes.length === n0, 'nothing in quiet hours'); at('2026-12-29T17:00:00Z');
  const g = await L('auto-digest.js').collect(NOW).catch(e => ({ box: String(e) })); ok(!/ap2:appr_mkt_/.test(JSON.stringify(g.box)), 'and they are not in the approval texts and e-mails either', Object.keys(g.box || {})); }

console.log('10. the month, a day that passed');
{ const st = {}; for (const k of ['admin', 'mm1', 'mm2', 'pm']) { fresh(); KV.gc_automation_pause = { on: false }; KV['~gc_mkt_plan'] = { months: { '2027-01': { month: '2027-01', status: 'picked', days: { '2027-01-06': { date: '2027-01-06', time: '11:00', pick: 'o1', options: [{ id: 'o1', kind: 'showcase', photos: [{ id: 'ph_a_C1', photoId: 'a_C1', jobId: 'C1', ref: 'sb:crm-files/a_C1.jpg' }], caption: 'New storefront finished in Bartlett.', cta: '', hashtags: [] }] } } } }, tasks: {} }; KV.gc_mkt_v1.media = { ph_a_C1: { id: 'ph_a_C1', best: true, jobId: 'C1' } }; const r = await call(PLANFN, k, { op: 'approve', month: '2027-01' }); st[k] = [r.status, Object.values(KV.gc_mkt_v1.posts).filter(p => p.status === 'approved').length, r.out.error || (r.out.skipped || []).map(x => x.why).join()]; }
  ok(['admin', 'mm1', 'mm2'].every(k => st[k][0] === 200 && st[k][1] === 1) && st.pm[0] === 403, 'the monthly plan: an Admin or either marketing sign-in approves the month; a PM cannot', st); }
fresh(); id = await KINDS['a holiday post'](); KV.gc_mkt_v1.posts.p1.expireAt = '2026-12-29T06:00:00Z'; { const r = await act('mm1', 'approve', id); await M.runDue({}); ok(!social().length && post('p1').status !== 'posted' && /passed/.test(say(r)), 'a holiday post after its day is not posted, whoever presses it', r); }
Date.now = RD; console.log('MKTEITHER_fn ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
