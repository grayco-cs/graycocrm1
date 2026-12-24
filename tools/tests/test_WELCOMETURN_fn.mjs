/* An approved welcome that meets "one automatic message a day" waits for the next day 9 AM and then really goes, also in data-entry mode (it was dropped without a word). Offline, made-up people. */
import { createRequire } from 'module'; import path from 'path'; const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs'), FN = path.resolve('netlify/functions');
const L = f => require(path.join(FN, '_lib', f)), CQ = L('custquiet.js'), P = L('pause.js'); P.install(); L('newcust.js')._t.set({ off: true });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
W.setAt('2026-12-28T16:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false }); W.resetCaches(); W.put('gc_automation_pause', { on: true }); P.reset(); W.RESEND.length = 0;
const mail = (sub, id) => CQ.run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify({ from: 'GrayCo <office@grayco-cs.com>', to: ['nora.new@example.test'], subject: sub, html: '<p>Hi</p>' }) }), { apptWelcome: id });
await mail('First notice', 'w:1'); await mail('Welcome to GrayCo!', 'w:2');
const subs = () => W.RESEND.map(m => m.subject);
ok(subs().join() === 'First notice', 'the second one the same day waits', subs());
W.setAt('2026-12-29T15:10:00Z'); P.reset(); ok(await P.isPaused({ fresh: true }), 'data-entry mode is on');
const r = await CQ.release({}); W.setAt('2026-12-29T15:40:00Z'); await CQ.release({});
ok(subs().join() === 'First notice,Welcome to GrayCo!', 'the next day after 9 AM it goes, once', [subs(), r, await CQ.list()]);
process.exit(bad ? 1 : 0);
