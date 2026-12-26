/* A text, a push or an e-mail held overnight is not lost when the text / mail service does not answer at 7 AM: tried again (4 and 30 minutes later),
   never sent twice, and after three tries the office gets a To-Do. Real code (_lib/smsalert.js flushHeld, _lib/staffquiet.js flush), made-up people.
   run: TZ=America/Chicago node tools/tests/test_HELDKEEP_fn.mjs */
import path from 'path'; import { fileURLToPath } from 'url'; import { world } from './mailsafe_world.mjs';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), say = console.log; console.log = console.error = console.warn = () => {};
const w = world(R, { at: '2026-12-29T14:10:00Z', phones: true }), F = R + '/netlify/functions/_lib/', SA = w.req(F + 'smsalert.js'), SQ = w.req(F + 'staffquiet.js');
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; say((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
const E = 'pm.one@grayco-cs.com', M = 60e3, K = 'gc_sms_alerts_state', T = 'gc_lead_inbox_kv', HK = SQ.HELD, t0 = Date.now(); let add = 0;
SA._D.now = () => t0 + add; SQ.D.now = () => t0 + add;
w.put('users', [{ id: 'U1', name: 'PM One', email: E, role: 'Project Manager', active: true, phone: '9015550111' }]);
let up = false; const sent = []; SA._D.send = async (ph, b) => { if (up) sent.push(b); return up ? { ok: true } : { ok: false, status: 503 }; };
const item = (text, x) => Object.assign({ at: new Date().toISOString(), text, body: 'GrayCo: ' + text, kind: 'staff', from: 'alert', sq: true, nw: true, ph: '9015550111' }, x || {});
const hold = l => w.put(K, { held: { [E]: l } }, T), held = () => ((w.get(K, T) || {}).held || {})[E] || [], todo = () => { const v = w.get('gc_office_tasks') || []; return (Array.isArray(v) ? v : []).filter(x => /overnight/.test(x.label)); };

hold([item('Follow up: call Ann Lake')]);
await SA.flushHeld(); ok(held().length === 1, 'the text service is busy at 7 AM: the text is still held', w.get(K, T));
up = true; await SA.flushHeld(); ok(sent.length === 0, 'not hammered: the next try comes a few minutes later');
add = 5 * M; await SA.flushHeld(); ok(sent.length === 1 && /Ann Lake/.test(sent[0]) && held().length === 0, 'five minutes later the service is back: it goes', [sent, held()]);
add = 40 * M; await SA.flushHeld(); await SA.flushHeld(); ok(sent.length === 1, 'and only once', sent.length);

up = false; hold([item('Bob Hill wants a call')]); for (const m of [41, 46, 80, 120]) { add = m * M; await SA.flushHeld(); }
ok(held().length === 0 && todo().length === 1 && /PM One/.test(todo()[0].label) && /Bob Hill/.test(todo()[0].note), 'three tries, never an answer: one Office To-Do says what and who', [held(), todo()]);

/* half way: one of two goes, the other does not */
let k = 0; const s0 = SA._D.send; sent.length = 0; SA._D.send = async (ph, b) => { if (++k === 1) { sent.push(b); return { ok: true }; } return { ok: false, status: 503 }; };
hold([item('first text'), item('second text')]); add = 130 * M; await SA.flushHeld(); ok(held().length === 1 && /second/.test(held()[0].text), 'two texts, the second fails: only the second stays held', held());
up = true; SA._D.send = s0; add = 135 * M; await SA.flushHeld(); ok(sent.length === 2 && /second/.test(sent[1]), 'each one went once', sent);

/* the run is cut off while it sends */
sent.length = 0; SA._D.send = async () => { throw new Promise(() => {}); }; hold([item('cut off')]); w.put(K, { held: {}, going: [{ e: E, at: t0 + 100 * M, x: item('cut off', { hid: 'T1' }) }] }, T);
SA._D.send = s0; add = 140 * M; await SA.flushHeld(); ok(sent.length === 1 && /cut off/.test(sent[0]) && !(w.get(K, T) || {}).going, 'a run that was cut off: the text is found and goes', [sent, w.get(K, T)]);

/* the switch is off */
const AU = w.req(F + 'automations.js'), on0 = AU.isOn; AU.isOn = async id => id === 'staff_text_alerts' ? false : on0(id); hold([item('waits')]); await SA.flushHeld(); ok(held().length === 1, 'staff texts are switched off: nothing leaves the list', held()); AU.isOn = on0; hold([]);

/* staff texts were off for weeks: the old ones do not go out in a pile when they are turned on again */
const ago = (d, x) => item('old ' + d, Object.assign({ at: new Date(t0 + add - d * 864e5).toISOString() }, x)); sent.length = 0; add += 60 * M;
hold([ago(20), ago(4), ago(2.6)]); await SA.flushHeld(); ok(sent.length === 1 && /old 2\.6/.test(sent[0]) && !held().length && !todo().some(x => /old/.test(x.note)), 'texts held more than 3 days are dropped, one from a long weekend goes', [sent, held()]);
hold([ago(4, { from: 'lead', nw: undefined, sq: undefined }), ago(6, { from: 'lead', nw: undefined, sq: undefined })]); await SA.flushHeld(); ok(!sent.concat(held().map(x => x.text)).some(x => /old 6/.test(x)) && sent.concat(held().map(x => x.text)).some(x => /old 4/.test(x)), 'a lead text held over a holiday weekend (the office was closed) is kept, 5 days at most', [sent, held()]); hold([]);

/* e-mail held overnight */
let down = true, mails = 0; const f0 = globalThis.fetch; globalThis.fetch = async (u, i = {}) => { if (String(u) === 'https://api.resend.com/emails') { if (!down) mails++; return new Response(JSON.stringify(down ? {} : { id: 'x' }), { status: down ? 429 : 200 }); } return f0(u, i); };
const mh = () => w.put(HK, [{ id: 'H1', email: E, kind: 'mail', title: 'Sub bid came in', subject: 'Sub bid came in', html: '<p>x</p>', at: new Date(t0 + add).toISOString() }]);
mh(); await SQ.flush({ now: t0 + add }); ok((w.get(HK) || []).length === 1, 'the mail service is busy at 7 AM: the e-mail is still held', w.get(HK));
down = false; add += 5 * M; await SQ.flush({ now: t0 + add }); ok(mails === 1 && (w.get(HK) || []).length === 0, 'five minutes later it goes', [mails, w.get(HK)]);
add += 40 * M; await SQ.flush({ now: t0 + add }); ok(mails === 1, 'and only once', mails);
down = true; mh(); for (const m of [1, 6, 40, 80]) { add += m * M; await SQ.flush({ now: t0 + add }); }
ok((w.get(HK) || []).length === 0 && todo().some(x => /Sub bid came in/.test(x.note)), 'three tries, never an answer: an Office To-Do', [w.get(HK), todo()]);
say(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
