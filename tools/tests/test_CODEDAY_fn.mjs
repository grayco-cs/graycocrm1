// test_CODEDAY_fn.mjs [repo] — patch CODEDAY (12/24): the code is how a customer gets in, so it must come. Before, the 4th code of a day to one person
// never went out (the "3 automatic messages a day" count) while the page said it was sent. The real sign-in and the real send guard, made-up people.
import { HITS, say, ok, R, tick, T, MAIL, TEXT, tk, world, acc, view, pw } from './portalsec_world.mjs';
import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url), MG = require(path.resolve(process.argv[2] || '.') + '/netlify/functions/_lib/mailguard.js');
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
  const todos = () => JSON.stringify(T).split('has used up the 10 portal codes').length - 1, eleven = async f => { let last = null, tenth = null; for (let i = 0; i < 14; i++) { if (i === 10) tenth = last; last = await f(); tick(H / 3); } return { tenth: tenth.d, last: last.d }; };
  const ways = [['first word', () => pw('pat@example.com', 'pat'), () => pw('nobody@example.com', 'pat')], ['forgot password', () => acc({ action: 'signin-start', who: 'pat@example.com' }), () => acc({ action: 'signin-start', who: 'nobody@example.com' })]];
  for (const [n, real, none] of ways) { world(); const a1 = await eleven(real), sent = MAIL.length, td = todos(); world(); const b1 = await eleven(none);
    ok('5 ' + n + ': 10 codes, then "no more today", never "sent"', sent === 10 && !a1.tenth.noMore && a1.last.noMore === true && a1.last.sent === false && /No more codes can be sent today/.test(a1.last.error) && /901-585-0944/.test(a1.last.error), [sent, a1]);
    ok('6 ' + n + ': a stranger gets exactly the same answers and nothing is sent', JSON.stringify(a1) === JSON.stringify(b1) && !MAIL.some(m => /code/i.test(m.subject || '')), [a1.last, b1.last, MAIL.length]);
    ok('7 ' + n + ': one To-Do for the office, none for a stranger', td > 0 && todos() === 0, [td, todos()]); }
  world(); await eleven(ways[0][1]); ok('8 the link still opens when the codes are used up', (await view('P1', '', tk('L0'))).d.ok);
  tick(24 * H); const nx = await pw('pat@example.com', 'pat'); ok('9 the next day codes are sent again', !nx.d.noMore, nx.d);
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('CODEDAY ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
