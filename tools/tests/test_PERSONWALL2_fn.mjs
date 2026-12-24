// test_PERSONWALL2_fn.mjs [repo] — patch PERSONWALL, what the security test found on 1a17eeb1 (12/24):
//   1 two e-mails and two mobiles of one person joined only by a lead: still 5 codes, over the customer sign-in and a sub's "this device" page
//   2 the limit stops a text → the automation is NOT switched off for everybody, nothing says "sent", the message waits for the next day
//   3 a waiting message goes on a job's portal page only when it was meant for that job's customer, else the office gets a To-Do
import { HITS, say, ok, R, tick, T, MAIL, TEXT, tk, world, acc, kv, call } from './portalsec_world.mjs';
import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url), F = path.resolve(process.argv[2] || '.') + '/netlify/functions/', MG = require(F + '_lib/mailguard.js'), CQ = require(F + '_lib/custquiet.js'), GL = require(F + '_lib/golive.js'), SA = require(F + '_lib/smsalert.js');
require(F + '_lib/evenpace.js').cfg.on = false; HITS.on = true; const H = 3600e3, N = 'abcdefghijklmnopqrst';
const texting = on => ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'].forEach((k, i) => { if (on) process.env[k] = ['ACmadeup', 'made-up', '+19015550100'][i]; else delete process.env[k]; });
const clock = h => { const h0 = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date()) % 24; tick(((h - h0 + 24) % 24) * H); };
const val = k => { const r = Object.values(T).flat().find(x => x && x.key === k); return r ? (typeof r.value === 'string' ? JSON.parse(r.value) : r.value) : null; }, todos = () => val('gc_office_tasks') || [];
const n = who => TEXT.filter(b => String(new URLSearchParams(b).get('To')).replace(/\D/g, '').endsWith(who)).length, fresh = () => { world(); kv('gc_automation_pause', { on: false }); };
try {
  tick(-19 * 24 * H);   // the test runs for made-up days: start on 12/10, so it never reaches January (automatic messages become approval cards then)
  // 1 — the sign-in page
  texting(false); fresh(); kv('customers', [{ id: 'c1', name: 'Pat Sample', email: 'pat@example.com', phone: '901-555-0142' }]); kv('leads', [{ id: 'l1', name: 'Pat Sample', email: 'pat@example.com', phone: '901-555-0143' }]);
  kv('projects', [{ id: 'P1', name: 'J', client: 'P. Sample', address: '1 Sample St', status: 'Active', clientEmail: 'pat.work@example.com', clientPhone: '901-555-0143' }, { id: 'P2', name: 'K', client: 'Pat Sample', address: '2 Sample St', status: 'Active', clientEmail: 'pat@example.com', clientPhone: '901-555-0142' }]); T.gc_portal = ['P1', 'P2'].map((p, i) => ({ token: tk('L' + i), project_id: p, revoked: false }));
  for (let i = 0; i < 40; i++) { await acc({ action: 'signin-start', who: ['901-555-0142', 'pat@example.com', 'pat.work@example.com', '901-555-0143'][i % 4] }); tick(H / 2); }
  ok('1 two e-mails and two mobiles joined only by a lead, 40 asks in 20 hours: 5 codes in all', MAIL.length === 5, MAIL.map(m => String(m.to)));
  // 1 — the same with a sub whose second address is only on a lead: the "this device" page and the sign-in page
  fresh(); const S = 'S'.repeat(43), S2 = 'Z'.repeat(43); kv('subs', [{ id: 'SUBX', name: 'Sample Roofing Sub', email: 'sub@example.com', phone: '901-555-0170', trade: 'Roofing' }, { id: 'SUBY', name: 'Sample Siding Sub', email: 'sub.two@example.com', phone: '901-555-0171', trade: 'Siding' }]); kv('leads', [{ id: 'l2', name: 'Sample Sub', email: 'sub@example.com', phone: '901-555-0171' }]);
  T.gc_sub_link = [['SUBX', S], ['SUBY', S2]].map(([id, token]) => ({ token, sub_id: id, sub_name: id, revoked: false, created_at: new Date().toISOString() })); const A = require(F + 'portal-access.js').handler, said = [];
  for (let i = 0; i < 24; i++) { said.push(JSON.stringify((await call(A, { action: 'device-start' }, { t: i % 2 ? S : S2 })).d)); tick(H / 2); }
  ok('1 the "this device" page of a sub, two records joined only by a lead: 5 codes in all', MAIL.length === 5, [MAIL.map(m => String(m.to)), said[0]]);
  // 2 — the first text after a website request: one phone asks 6 times, then four other people ask
  texting(true); fresh(); clock(11); const go = async (i, ph) => { const id = 'W' + i + ph, l = { id, title: 'Name' + N[i] + ' Test', contact: { name: 'Name' + N[i] + ' Test', phone: ph }, status: 'New', scope: 'roof', source: 'Website', sourceRef: 'Website lead', createdAt: new Date().toISOString() }; kv('leads', [l]); kv('gc_lead_inbox', [l]); const b = n(ph), r = await SA.leads([l]); tick(120e3); const w = JSON.stringify(r).match(/"webAsk":(\{[^}]*\})/); return { went: n(ph) - b, says: w ? JSON.parse(w[1]) : null }; };
  const one = []; for (let i = 0; i < 9; i++) one.push(await go(i, '9015550188')); const others = []; for (let i = 0; i < 4; i++) others.push(await go(i, '901555017' + i));
  ok('2 one phone asks 9 times: 3 texts at most, and what did not go does not say "sent"', n('9015550188') <= 3 && one.every(x => !x.says || !x.says.sent || x.went === 1), one);
  const lg = (val('gc_text_log') || []).filter(x => x.dir === 'out' && x.phone === '9015550188'); ok('2 …the leads show 3 texts, the ones that wait say "planned for"', lg.filter(x => !/^\(planned for /.test(x.text)).length === n('9015550188') && lg.length > 3, lg.map(x => x.text.slice(0, 40)));
  ok('2 …then four other people ask: every one gets the first text (the automation is not switched off)', others.every(x => x.went === 1) && !Object.keys((await MG.state(true)).autoPaused || {}).length, [others, (await MG.state(true)).autoPaused]);
  // 2 — an automatic text the limit stops waits and goes the next day
  fresh(); clock(10); const auto = (k, i) => GL.auto(k, () => CQ.run('customer', () => fetch('https://api.twilio.com/2010-04-01/Accounts/ACmadeup/Messages.json', { method: 'POST', headers: {}, body: new URLSearchParams({ To: '+19015550160', From: '+19015550100', Body: 'Thank you note ' + N[i] }).toString() })));
  const a = []; for (let i = 0; i < 5; i++) { const r = await auto('lead_qualify_text', i); a.push(r.headers.get('x-gc-held') ? 'waits' : r.ok ? 'went' : 'no'); tick(5 * 60e3); }
  const d1 = n('9015550160'); for (let d = 0; d < 2; d++) { tick(12 * H); clock(10); for (let i = 0; i < 4; i++) { await CQ.release({}); tick(10 * 60e3); } }
  ok('2 five texts on one day: 3 go, 2 wait ("waits", not "sent") and go the next day', a.join() === 'went,went,went,waits,waits' && d1 === 3 && n('9015550160') === 5, [a, d1, n('9015550160')]);
  const sl = JSON.stringify(val(Object.values(T).flat().map(r => r && r.key).find(k => /^gc_mail_index__crm__/.test(k || '')) || 'x') || ''); ok('2 …the message list says they wait', /waits: daily limit reached/.test(sl), sl.slice(0, 200));
  // 2 — switched off by an old limit stop (r328 and before): it runs again; a stop because of many bounces: nothing says "sent", it waits
  fresh(); clock(10); await MG.D.cas('mg_state', () => ({ autoPaused: { lead_qualify_text: { at: new Date().toISOString(), why: 'hit the per-address cap 3 times in an hour (a loop?)' } } })); await MG.state(true); const r1 = await auto('lead_qualify_text', 7);
  ok('2 an automation that an old limit stop switched off runs again', r1.ok && n('9015550160') === 1, [r1.status, n('9015550160')]);
  fresh(); clock(10); await MG.D.cas('mg_state', () => ({ outPaused: { at: new Date().toISOString(), why: '30 bounces / complaints in one hour' } })); await MG.state(true); const r2 = await auto('lead_qualify_text', 8), w2 = r2.headers.get('x-gc-held'); const n2 = n('9015550160'); for (let i = 0; i < 3; i++) { tick(12 * H); clock(10); await CQ.release({}); } const n3 = n('9015550160'); await MG.D.cas('mg_state', () => ({})); await MG.state(true); tick(12 * H); clock(10); await CQ.release({});
  ok('2 many bounces stopped the automatic messages: the text waits, also over the next days, and goes when an Admin resumes', w2 === '1' && n2 === 0 && n3 === 0 && n('9015550160') === 1, [r2.status, w2, n2, n3, n('9015550160')]);
  fresh(); clock(10); await MG.D.cas('mg_state', () => ({})); await MG.state(true); for (let i = 0; i < 40; i++) await MG.onDelivery({ type: 'email.bounced' }); const st4 = todos().filter(x => /^auto_stopped_/.test(x.id));
  ok('2 40 e-mails come back in one hour: automatic messages stop, and ONE To-Do tells the office at once', !!(await MG.state(true)).outPaused && st4.length === 1, [st4.length, todos().map(x => x.id)]); await MG.D.cas('mg_state', () => ({})); await MG.state(true);
  // 3 — the portal page after 3 days
  texting(false); fresh(); kv('customers', [{ id: 'c1', name: 'Pat Sample', email: 'pat@example.com', phone: '901-555-0142' }]); kv('projects', [{ id: 'P1', name: 'J', client: 'Pat Sample', customerId: 'c1', address: '1 Sample St', status: 'Active', clientEmail: 'home@example.com' }]);
  const drop = require(F + 'cust-release.js')._t.onDropped, it = (id, to, pid) => ({ id, kind: 'email', to, auto: true, key: 'job_update:' + id, heldAt: new Date().toISOString(), meta: { pid }, payload: { to: [to], subject: 'Update ' + id, html: '<p>Words of ' + id + '</p>' } }), W3 = 'it waited more than 3 days';
  await drop(it('own1', 'home@example.com', 'P1'), W3); await drop(it('own2', 'PAT@example.com', 'P1'), W3); await drop(it('other', 'stranger@example.com', 'P1'), W3); await drop(it('nojob', 'pat@example.com', ''), W3); await drop(it('gone', 'pat@example.com', 'P9'), W3);
  const posts = (val('gc_portal_auto_posts') || []).map(p => p.text).join('|'), td = todos().map(x => x.id).join();
  ok('3 only the messages meant for the customer of that job are on its page; the others are office To-Dos', /own1/.test(posts) && /own2/.test(posts) && !/other|nojob|gone/.test(posts) && ['other', 'nojob', 'gone'].every(x => td.includes('cust_missed_' + x)) && !/own/.test(td), [posts, td]);
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('PERSONWALL2 ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
