// test_HOLDREMIND_fn.mjs [repo] — patch HOLDREMIND (owner 12/24: "No old messages or texts are going out"; start Monday January 4, 9 AM Central):
// the three reminders nobody presses (paper unsigned 7 days, invoice due in 3 / 1 days, thank-you + review) do not go before the start, and what
// happened before it is not caught up later. The invoice-sent text (a person sent the invoice) still goes. Offline, made-up people.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' }); ['CUST_QUIET_OFF', 'MAIN5_AUTO_OFF'].forEach(k => delete process.env[k]);
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), FN = W.FNDIR, S = W.S, SMS = [], wf = globalThis.fetch;
globalThis.fetch = async (url, o) => { const u = new URL(String(url)); if (u.hostname === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(String((o || {}).body || '')))); return { ok: true, status: 201, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}', headers: { get: () => 'application/json' } }; } return wf(url, o); };
const L = f => require(path.join(FN, f)), P = L('_lib/pause.js'); P.install(); const clock = () => Date.now(), CQ = L('_lib/custquiet.js'), CT = L('_lib/custtext3.js'), AUTO = L('_lib/automations.js');
try { L('_lib/smsalert.js')._D.now = clock; } catch (e) {} try { CQ._t.setNow(clock); } catch (e) {} P._clock.now = clock;
const at = s => W.setAt(new Date(Date.parse(s + ':00Z') + 6 * 3600e3).toISOString());
const sweep = async () => { W.resetCaches(); P.reset(); try { AUTO._t.reset(); } catch (e) {} try { L('_lib/custmsg.js')._t.reset(); } catch (e) {} try { L('_lib/nocommtext.js')._t.reset(); } catch (e) {} return CT.sweep({}); };
const to = n => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(n)), base = { pm: S.pm.name, status: 'active', contract: 5000, created: '2026-12-01' };
at('2026-12-20 10:00'); W.seedSample({ photos: 0 }); W.put('invs', []); W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' }); await sweep(); SMS.length = 0;
const job = (id, ph, o) => Object.assign({ id, name: id + ' Deck', client: 'Jo ' + id, clientPhone: ph }, base, o);
W.put('projects', W.get('projects').concat([job('PDUE', '901-555-0401'), job('PSIGN', '901-555-0402'), job('PTHX', '901-555-0403', { status: 'completed', completedAt: '2026-12-28T15:00:00.000Z' }), job('PSENT', '901-555-0404'),
  job('PDUE2', '901-555-0405'), job('PSIGN2', '901-555-0406'), job('PEVE', '901-555-0407', { status: 'completed', completedAt: '2027-01-03T18:00:00.000Z' })]));
const inv = (id, pid, d, due, o) => Object.assign({ id, pid, invNum: id, type: 'client', amt: 1000, status: 'Sent', date: d, sentDate: d, emailedAt: d + 'T16:00:00.000Z', dueDate: due }, o);
W.put('invs', [inv('7001', 'PDUE', '2026-12-10', '2026-12-31'), inv('7002', 'PTHX', '2026-12-01', '2026-12-15', { amt: 5000, status: 'Paid', paidDate: '2026-12-27' }), inv('7005', 'PDUE2', '2026-12-21', '2027-01-08'), inv('7007', 'PEVE', '2026-12-01', '2026-12-15', { amt: 5000, status: 'Paid', paidDate: '2027-01-02' })]);
const paper = (id, pid, d) => ({ id, pid, kind: 'estimate', refId: id, title: 'Estimate ' + id, status: 'pending', sentAt: d + 'T16:00:00.000Z', createdAt: d + 'T16:00:00.000Z' });
W.put('gc_sign_requests', [paper('s1', 'PSIGN', '2026-12-21'), paper('s2', 'PSIGN2', '2026-12-30')]);
let r; for (const d of ['2026-12-28 11:00', '2026-12-29 11:00', '2026-12-30 11:00', '2027-01-03 11:00']) { at(d); r = await sweep(); }
ok(!SMS.length, 'December 28 to January 3: no due, unsigned or thank-you text to anybody', SMS.map(x => x.Body)); ok(/January|Jan 4/.test(r.kinds.ctext_due) && /Jan 4/.test(r.kinds.ctext_sign7) && /Jan 4/.test(r.kinds.thank_you_queue), 'the run says they wait until January 4', r.kinds);
at('2026-12-29 11:30'); W.put('invs', W.get('invs').concat([inv('7004', 'PSENT', '2026-12-29', '2027-01-29')])); await sweep(); ok(to('9015550404').length === 1, 'an invoice a person sent today: its one text still goes', to('9015550404').length);
at('2026-12-29 12:00'); SMS.length = 0; for (const [k, n] of [['ctext_due:x', 0], ['ctext_sign7:x', 0], ['thank_you_queue:x', 0], ['ctext_invoice:x', 1], ['welcome:x', 1]]) { let got = false; await CQ.run('customer', async () => { got = P.portalInvitePass(); }, { mainFive: k }); ok(got === !!n, k.split(':')[0] + (n ? ' passes' : ' does not pass') + ' data-entry mode before the start (also one held overnight)', got); }
at('2027-01-04 08:59'); await sweep(); ok(!SMS.length, 'January 4, 8:59 AM: nothing', SMS.length);
W.put('gc_automation_pause', { on: false, at: '2027-01-04T15:00:00Z', by: 'go-live' });
at('2027-01-04 10:00'); await sweep(); ok(!to('9015550401').length && !to('9015550402').length && !to('9015550403').length && !to('9015550407').length, 'January 4, 10 AM: what came due, was unsigned or finished before the start is not caught up', SMS.map(x => x.Body));
at('2027-01-05 10:00'); await sweep(); at('2027-01-06 10:00'); await sweep(); console.log('  (after the start: ' + SMS.length + ' new ones; who may get them is NEWONLY\'s rule)'); ok(to('9015550405').length <= 1 && to('9015550406').length <= 1 && !to('9015550402').length && !to('9015550407').length, 'after the start: only what happens after it, once each', SMS.map(x => x.Body));
console.log('HOLDREMIND ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
