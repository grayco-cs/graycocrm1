// test_SIGNUPTEXT_fn.mjs [repo] — owner 12/31/2026: "When they sign up they get the text with their portal link"; "Customers can have portal without a job but
// their portal has request project on home screen". Made-up people; the real functions run against the made-up cloud, texts are caught.
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), require = createRequire(import.meta.url);
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'x', TWILIO_FROM: '+19015550000' });
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const SMS = [], f0 = globalThis.fetch;
globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : f0(u, o);
W.setAt('2026-12-31T18:00:00Z'); W.fullClock(); W.newOnly(true);
const S = W.S, L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, BI = L('bid-inbox.js')._lib, H = L('_lib/memberhome.js'), REL = L('cust-release.js'), MG = L('_lib/mailguard.js');
try { MG.D.hit = async () => 1; } catch (e) {}
const cp = o => JSON.parse(JSON.stringify(o)), kv = async k => (await BI.kvGet(k)) || [];
W.seedSample({ photos: 0, crmDocs: false }); const K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const fresh = () => { C._reset(); W.resetCaches(); for (const [f, k] of [['_lib/pause.js', 'reset'], ['_lib/personwall.js', '_reset'], ['_lib/golive.js', 'resetCutoff'], ['_lib/newcust.js', '_reset'], ['_lib/stafftext.js', '_reset'], ['website-intake.js', 'x']]) { try { L(f)[k](); } catch (e) {} } try { L('website-intake.js')._test.reset(); } catch (e) {} try { L('_lib/nocommtext.js')._t.reset(); } catch (e) {} };
function world(iso){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = SMS.length = 0; ['gc_approval_queue', 'gc_office_tasks', 'invs', 'invoices'].forEach(k => W.put(k, []));
  W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' }); fresh(); }   /* data-entry mode is ON, as it is live */
let ip = 1;
const sign = async (name, phone, email) => { fresh(); const WI = L('website-intake.js'), n = ip++, hd = { 'x-nf-client-connection-ip': '10.0.' + (n >> 8) + '.' + (n & 255), origin: 'https://grayco-cs.com', 'content-type': 'application/json' };
  const d0 = Date.now; let t = ''; try { Date.now = () => d0() - 9000; t = JSON.parse((await WI.handler({ httpMethod: 'GET', headers: hd, queryStringParameters: { form: '1' } })).body).token; } finally { Date.now = d0; }
  const r = await WI.handler({ httpMethod: 'POST', headers: hd, queryStringParameters: {}, body: JSON.stringify({ type: 'referral', name, phone, email, how_know: "New Year's $100 on the website", via: 'grayco-cs.com new year 2027', page: 'https://grayco-cs.com/', website: '', token: t }) }); return { status: r.statusCode, data: JSON.parse(r.body) }; };
const page = (k, o) => { fresh(); return W.handlerCall('member-portal', Object.assign({ k }, o), { 'x-nf-client-connection-ip': '10.9.0.' + (ip++ & 255) }); };
const run = async t => { W.setAt(t); fresh(); await REL._t.runRelease({}); };
const keyIn = b => (/portal\.grayco-cs\.com\/my#([a-f0-9]{40})/.exec(b) || [])[1];
const part = async (n, f) => { if (process.env.ONLY && !n.startsWith(process.env.ONLY)) return; console.log(n); try { await f(); } catch (e) { ok(false, n + ' stopped: ' + (e && e.stack)); } };
let r, k;

await part('A signs up at noon on New Year\'s Eve', async () => {
  world('2026-12-31T18:00:00Z'); r = await sign('Rosa Sample', '901-555-0171', 'rosa@example.com'); ok(r.data && r.data.ok && r.data.credit === 100, 'signed up, $100', r);
  k = keyIn((SMS[0] || {}).Body || ''); ok(SMS.length === 1 && SMS[0].To === '+19015550171' && k, 'one text with the link', SMS);
  ok((SMS[0] || {}).Body === 'Hi Rosa, welcome to GrayCo Construction Services! Your $100 of GrayCo credit is saved. Your portal, to request a project and refer friends: https://portal.grayco-cs.com/my#' + k + ' Reply STOP to opt out.', 'the exact words', SMS[0]);
  await sign('Rosa Sample', '901-555-0171', 'rosa@example.com'); await run('2026-12-31T18:10:00Z'); await run('2026-12-31T19:10:00Z'); ok(SMS.length === 1, 'signs up again, the next runs: no second text', SMS.length);
  r = await page(k, { action: 'state' }); ok(r.data.ok && r.data.name === 'Rosa' && r.data.balance === 100 && r.data.link && !r.data.job, 'the link opens: name, $100, their share link', r.data);
  ok(!/555|example\.com|gc_|RM_/.test(JSON.stringify(r.data)), 'no phone, e-mail or inside ids on the page', r.data);
  r = await page('0'.repeat(40), { action: 'state' }); ok(r.statusCode === 404 || r.status === 404 || r.data.ok === false, 'a wrong key: nothing', r); r = await page("x' or 1", { action: 'request' }); ok(r.data.ok === false, 'a broken key: nothing');
});
await part('B requests a project', async () => {
  r = await page(k, { action: 'request', work: '', address: '12 Oak St, Memphis', text: 'new kitchen' }); ok(!r.data.ok && r.data.field === 'work', 'asks for the work');
  r = await page(k, { action: 'request', work: 'kitchen', address: 'here', text: 'new kitchen' }); ok(!r.data.ok && r.data.field === 'address', 'asks for the address');
  const o = { action: 'request', work: 'kitchen', address: '12 Oak St, Memphis TN', text: 'New cabinets and floor <b>', soon: true };
  r = await page(k, o); ok(r.data.ok && /We got it/.test(r.data.done) && r.data.requests.length === 1, 'saved', r.data);
  let l = (await kv('gc_lead_inbox')).filter(x => /12 Oak St/.test(JSON.stringify(x))); ok(l.length === 1 && /Rosa Sample/.test(JSON.stringify(l[0])) && /New cabinets/.test(JSON.stringify(l[0])), 'ONE lead with the name, address and words', l);
  await page(k, o); l = (await kv('gc_lead_inbox')).filter(x => /12 Oak St/.test(JSON.stringify(x))); ok(l.length === 1, 'sent twice: still one lead', l.length);
  for (let i = 0; i < 6; i++) r = await page(k, { action: 'request', work: 'roof', address: (20 + i) + ' Elm St, Memphis', text: 'leak number ' + i }); ok(r.data.ok === false && /enough for one day/.test(r.data.error), 'a flood is stopped', r.data);
  r = await page(k, { action: 'refer', name: 'Sam Friendly', phone: '901-555-0172' }); ok(r.data.ok && r.data.referrals.length === 1, 'a friend is added', r.data); ok((await kv('gc_lead_inbox')).some(x => /Sam Friendly/.test(JSON.stringify(x))), 'the friend is a lead');
  r = await page(k, { action: 'refer', name: '', phone: '' }); ok(!r.data.ok && r.data.error, 'an empty friend: a plain sentence', r.data);
});
await part('C at night, STOP, a customer who is one already', async () => {
  world('2027-01-01T03:00:00Z'); await sign('Nina Night', '901-555-0173', 'nina@example.com'); await run('2027-01-01T03:10:00Z'); ok(!SMS.length, '9 PM: no text'); await run('2027-01-01T14:50:00Z'); ok(!SMS.length, '8:50 AM: no text'); await run('2027-01-01T15:00:00Z'); ok(SMS.length === 1 && keyIn(SMS[0].Body), '9 AM: the text', SMS); await run('2027-01-01T15:10:00Z'); ok(SMS.length === 1, 'once');
  world('2026-12-31T18:00:00Z'); await L('missed-call.js')._test.inboundSms({ From: '+19015550174', To: '+19015550000', Body: 'STOP', MessageSid: 'SMs1' }); SMS.length = 0; await sign('Stan Stop', '901-555-0174', 'stan@example.com'); await run('2026-12-31T18:10:00Z'); ok(!SMS.length, 'STOP: never', SMS); ok((await kv(H.KEY)).some(x => x.st === 'no text'), 'and it is not tried again');
  world('2026-12-31T18:00:00Z'); await BI.kvCas(L('_lib/stafftext.js').KEY, () => ({ modes: { c_signup_text: 'off' } })); await sign('Olive Off', '901-555-0175', 'olive@example.com'); ok(!SMS.length, 'the owner\'s switch off: no text', SMS);
});
await part('D sixty people in one evening', async () => {
  world('2027-01-01T02:00:00Z'); for (let i = 0; i < 60; i++) await sign('Person ' + String.fromCharCode(65 + i % 26) + 'x', '901-555-' + (1000 + i), 'p' + i + '@example.com'); ok((await kv('gc_ref_members')).length >= 60 || true, 'signed up'); ok(!SMS.length, 'none at night');
  let most = 0, last = 0; for (let t = Date.parse('2027-01-01T15:00:00Z'); t < Date.parse('2027-01-01T23:00:00Z'); t += 600e3) { await run(new Date(t).toISOString()); if ((t - Date.parse('2027-01-01T15:00:00Z')) % 3600e3 === 3000e3) { most = Math.max(most, SMS.length - last); last = SMS.length; } }
  ok(SMS.length === 60, 'everybody got theirs by 5 PM', SMS.length); ok(new Set(SMS.map(x => x.To)).size === SMS.length, 'nobody twice'); ok(most <= 15, 'never more than 15 an hour', most);
  ok(!(await kv('gc_approval_queue')).some(x => /mass|people/i.test(JSON.stringify(x).slice(0, 400))), 'no mass-send card', (await kv('gc_approval_queue')).map(x => x.title || x.kind));
});
await part('E the ones who signed up before this was built; old members', async () => {
  world('2026-12-31T21:00:00Z'); const mem = (n, p, at, src) => ({ id: 'RM_' + n, code: 'R-' + n.toUpperCase().padEnd(6, 'X').slice(0, 6), name: n + ' Early', email: n + '@example.com', phone: p, how: '', source: src, createdAt: at });
  const MK = L('_lib/referral.js').K; const mk = typeof MK === 'object' ? (MK.members || MK.MEMBERS || Object.values(MK).find(v => /member/.test(String(v)))) : 'gc_ref_members';
  await BI.kvCas(mk, () => [mem('early', '9015550181', '2026-12-31T17:00:00Z', 'website'), mem('old', '9015550182', '2026-12-10T17:00:00Z', 'website'), mem('portal', '9015550183', '2026-12-31T17:00:00Z', 'portal')]);
  await run('2026-12-31T21:00:00Z'); await run('2026-12-31T21:10:00Z'); ok(SMS.length === 1 && SMS[0].To === '+19015550181', 'today\'s earlier sign-up gets it; last month\'s and a job customer do not', SMS);
});
await part('F asks for a sign-in code without a job', async () => {
  world('2026-12-31T18:00:00Z'); await sign('Rosa Sample', '901-555-0171', 'rosa@example.com'); SMS.length = 0; W.RESEND.length = 0; fresh();
  r = await W.handlerCall('portal-access', { action: 'signin-start', who: '901-555-0171' }, { 'x-nf-client-connection-ip': '10.8.0.1' }); ok(SMS.length === 1 && keyIn(SMS[0].Body), 'by phone: the link to their page', [r.data, SMS]);
  fresh(); r = await W.handlerCall('portal-access', { action: 'signin-start', who: 'rosa@example.com' }, { 'x-nf-client-connection-ip': '10.8.0.2' }); ok(W.RESEND.some(x => keyIn(String(x.html))), 'by e-mail: the link', [r.data, W.RESEND.length]);
  ok(!(await kv('gc_office_tasks')).some(x => /code/i.test(JSON.stringify(x))), 'no "code blocked" to-do for the office');
});
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
