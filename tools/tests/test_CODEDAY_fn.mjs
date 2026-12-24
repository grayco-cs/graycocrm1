// test_CODEDAY_fn.mjs [repo] — patch CODEDAY (12/24): the code is how a customer gets in, so it must come. Before, the 4th code of a day to one person
// never went out (the "3 automatic messages a day" count) while the page said it was sent. The real sign-in and the real send guard, made-up people.
import { HITS, say, ok, R, tick, T, MAIL, TEXT, tk, world, acc, view, pw, kv } from './portalsec_world.mjs';
import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url), MG = require(path.resolve(process.argv[2] || '.') + '/netlify/functions/_lib/mailguard.js');
require(path.resolve(process.argv[2] || '.') + '/netlify/functions/_lib/evenpace.js').cfg.on = false;   /* the even answer time has its own test (EVENTIME) */
HITS.on = true; const H = 3600e3, auto = (to, n) => MG.outGuard('email', { body: JSON.stringify({ to: [to], subject: 'Reminder ' + n, html: 'x' }) }, { auto: { kind: 'test_reminder' } });
try {
  world(); for (let i = 0; i < 6; i++) { await (i % 2 ? pw('pat@example.com', 'pat') : acc({ action: 'signin-start', who: 'pat@example.com' })); tick(H / 2); }
  ok('1 six codes asked for in three hours: six e-mails', MAIL.length === 6, MAIL.length);
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACmadeup', TWILIO_AUTH_TOKEN: 'made-up', TWILIO_FROM: '+19015550100' });
  world(); for (let i = 0; i < 5; i++) { await pw('901-555-0160', 'quinn'); tick(H / 2); } ok('2 the same by text', TEXT.length === 5, TEXT.length);
  ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'].forEach(x => delete process.env[x]);
  world(); const a = []; for (let i = 0; i < 4; i++) a.push(await auto('pat@example.com', i)); await pw('pat@example.com', 'pat');
  ok('3 reminders: still 3 a day, the 4th is stopped; the code comes all the same', a.map(x => x ? 0 : 1).join('') === '1110' && MAIL.length === 1, [a.map(x => x && x.why), MAIL.length]);
  world(); for (let i = 0; i < 4; i++) { await pw('pat@example.com', 'pat'); tick(60e3); } ok('4 four codes do not use up the reminders', !(await auto('pat@example.com', 9)) && MAIL.length === 4, MAIL.length);
  // the 11th ask of a day: the page is told "no more today", in the same words for a real customer and for a stranger; the office gets one To-Do
  const todos = () => JSON.stringify(T).split('has used up the portal codes').length - 1, eleven = async f => { let last = null, tenth = null; for (let i = 0; i < 14; i++) { if (i === 10) tenth = last; last = await f(); tick(H / 3); } return { tenth: tenth.d, last: last.d }; };
  const ways = [['first word', () => pw('pat@example.com', 'pat'), () => pw('nobody@example.com', 'pat')], ['forgot password', () => acc({ action: 'signin-start', who: 'pat@example.com' }), () => acc({ action: 'signin-start', who: 'nobody@example.com' })]];
  for (const [n, real, none] of ways) { world(); const a1 = await eleven(real), sent = MAIL.length; await new Promise(r => setTimeout(r, 400)); const td = todos(); world(); const b1 = await eleven(none); await new Promise(r => setTimeout(r, 400));   /* the To-Do is written a moment after the answer */
    const forgot = n[0] === 'f' && n[1] === 'o';
    ok('5 ' + n + ': 10 codes to the customer, then none; the page says no more today, or only "if it matches"', sent === 10 && !a1.tenth.noMore && (forgot ? !a1.last.noMore : a1.last.noMore === 'day' && a1.last.sent === false && /No more codes can be sent today/.test(a1.last.error) && /901-585-0944/.test(a1.last.error)), [sent, a1]);
    ok('6 ' + n + ': a stranger gets exactly the same answers and nothing is sent', JSON.stringify(a1) === JSON.stringify(b1) && !MAIL.some(m => /code/i.test(m.subject || '')), [a1.last, b1.last, MAIL.length]);
    ok('7 ' + n + ': one To-Do for the office, none for a stranger', td > 0 && todos() === 0, [td, todos()]); }
  world(); await eleven(ways[0][1]); ok('8 the link still opens when the codes are used up', (await view('P1', '', tk('L0'))).d.ok);
  // someone impatient: 11 taps in 8 minutes = 5 codes (the hourly limit); that must not use up the day
  for (const [n, real, none] of ways) { world(); const go = async f => { const w = []; for (let i = 0; i < 11; i++) { w.push((await f()).d.noMore || 'sent'); tick(45e3); } return w.join(); }; const a1 = await go(real), n1 = MAIL.length; tick(3 * H); const l = (await real()).d, n2 = MAIL.length; world(); const b1 = await go(none);
    ok('12 ' + n + ': 11 taps in 8 minutes → 5 codes, then "wait an hour", never "sent" or "no more today"; three hours later a code comes', n1 === 5 && a1 === [...Array(5).fill('sent'), ...Array(6).fill('hour')].join() && !l.noMore && n2 === 6 && a1 === b1, [a1, b1, n1, n2, l]); }
  // a sub has no daily limit: the code still goes out at the 14th ask, and the page's words are true for him and the same as for a stranger
  { const f = 'sub@example.com'; world(); kv('subs', [{ id: 'SUBX', name: 'Sample Roofing Sub', email: f, phone: '9015550170', trade: 'Roofing' }]); T.gc_sub_link = [{ token: 'S'.repeat(43), sub_id: 'SUBX', sub_name: 'Sample Roofing Sub', revoked: false, created_at: '2026-10-02T00:00:00Z' }]; const sb = await eleven(() => acc({ action: 'signin-start', who: f })), n = MAIL.filter(m => [].concat(m.to).join() === f).length; world(); const no = await eleven(() => acc({ action: 'signin-start', who: 'nobody@example.com' }));
    ok('10 a sub: no daily limit, every one of the 14 codes goes out', n === 14 && !sb.last.noMore, [n, sb.last]); ok('10 …word for word what a stranger gets', JSON.stringify(sb) === JSON.stringify(no), [sb.last, no.last]); }
  // ONE PERSON, all six ways together, 420 asks in a day: 10 codes at most, never more than 5 in an hour; a refused ask never stops the code already sent
  { world(); kv('projects', T.gc_kv.find(r => r.key === 'projects').value.map((p, i) => ({ ...p, address: (i + 1) + '0 Sample St, Memphis' }))); const W = [() => acc({ action: 'signin-start', who: 'pat@example.com' }), () => acc({ action: 'signin-start', who: '901-555-0142' }), () => pw('pat@example.com', 'pat'), () => pw('901-555-0142', 'pat'), () => acc({ action: 'addr-signin', address: '10 Sample St', last4: '0142' }), () => acc({ action: 'addr-code-start', address: '10 Sample St' })];
    const n = () => MAIL.filter(m => /code/i.test(m.subject || '')).length + TEXT.length, per = []; let asked = 0; for (let h = 0; h < 10; h++) { const a = n(); for (let i = 0; i < 7; i++) for (const w of W) { asked++; await w(); tick(10e3); } per.push(n() - a); tick(H); }
    await new Promise(r => setTimeout(r, 400)); ok('11 one person, all six ways, ' + asked + ' asks in a day: 10 codes at most, never more than 5 in an hour, and the office hears of it', n() === 10 && Math.max(...per) <= 5 && todos() > 0, [per, todos()]); }
  // a stranger uses up the day; the newest code the customer got still signs in; after that: the link, or the own password
  for (const [n, ask, ver] of [['forgot password', () => acc({ action: 'signin-start', who: 'pat@example.com' }), c => acc({ action: 'signin-verify', who: 'pat@example.com', code: c })], ['first word', () => pw('pat@example.com', 'pat'), c => acc({ action: 'signin-verify', who: 'pat@example.com', code: c, first: true })]]) {
    world(); for (let i = 0; i < 10; i++) { await ask(); if (i < 9) tick(H / 3); } const code = (/\b(\d{6})\b/.exec(MAIL[MAIL.length - 1].html || MAIL[MAIL.length - 1].text || '') || [])[1]; for (let i = 0; i < 8; i++) { await ask(); tick(20e3); }
    const v = await ver(code); ok('13 ' + n + ': the day is used up and asked 8 times more: no new code, and the newest one still opens the portal', MAIL.length === 10 && v.d.ok && !!v.d.session && (await view('P1', '', tk('L0'))).d.ok, [MAIL.length, !!code, v.d]); }
  world(); for (let i = 0; i < 11; i++) { await pw('pat@example.com', 'pat'); tick(H / 3); }
  tick(24 * H); const nx = await pw('pat@example.com', 'pat'); ok('9 the next day codes are sent again', !nx.d.noMore, nx.d);
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('CODEDAY ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
