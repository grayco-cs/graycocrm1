// test_AWAYGOOGLE.mjs <build> [pictures] — owner 12/29: "that reconnect google button didn't work": the card opened behind the Away window.
// Phone and computer: tap the button in Away, the Connect Google card is in front and its own button can really be tapped. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))); };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id), ME = byId('u-wesley'), TWO = byId('u-nick'), day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ME, role: 'Admin', active: true }, { id: 'u2', name: 'Owner Two', email: TWO, role: 'Admin', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', status: 'active', pm: 'Owner One' }]);
const RECS = {}, OK = false; const started = [];
onFn('appr-away', ({ body, A }) => { let REC = RECS[A.__who] || null; if (body.op === 'set') { REC = RECS[A.__who] = { id: 'A1', email: ME, name: 'Owner One', from: day(0), to: body.to, cover: TWO, replyText: body.replyText, sentence: 'Owner One is away', vacation: OK ? { ok: true } : { ok: false, needReconnect: true, error: 'Reconnect Google to turn on the auto-reply.' } }; return { ok: true, away: REC, vacation: REC.vacation }; }
  return { ok: true, me: { email: ME, admin: true }, today: day(0), mine: REC, away: REC ? [REC] : [], admins: [{ email: ME, name: 'Owner One' }, { email: TWO, name: 'Owner Two' }], push: { ready: true, key: '', devices: 0, on: false, list: [] }, covered: {}, defaultText: 'I am away.' }; });
onFn('gcal-oauth', ({ body }) => { if (body && body.want) { started.push(body.want); return { ok: false, error: 'Test stops here.' }; } return { ok: true, can: true, connected: true, as: ME, want: ['mail'], drive: true, away: false }; });
const front = sel => { const b = document.querySelector(sel); if (!b) return 'missing'; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && (t === b || b.contains(t)) ? 'front' : 'covered by ' + (t && (t.id || t.className || t.tagName)); };
await Promise.all([['computer', { viewport: { width: 1440, height: 900 } }], ['phone', { mobile: true }]].map(async ([who, o]) => {
  const A = await computer('ag' + who, { build, ...o }), P = A.page(); A.__who = who; ok(await signIn(A, ME, 40000), who + ': signed in');
  await waitFor(A, () => !!(window._gcAway && window._gcAway.open && window._gcGoogle && window._crm && !document.getElementById('gc-boot-cover')), null, 60000); await sleep(3000);
  if (who === 'computer') {   /* before Away is on */
    await A.ev(() => { window._gcAway.open(); }); await waitFor(A, () => !!document.querySelector('[data-gcaway="on"]'), null, 15000); await sleep(400);
    ok(await A.ev(front, '[data-gcaway="google"]') === 'front', who + ': Connect Google is on the Away page before Away is on'); if (SHOTS) await P.screenshot({ path: SHOTS + '/' + who + '_1.jpg', type: 'jpeg', quality: 70 });
    await A.ev(() => document.querySelector('.gc-away-modal').remove()); }
  await A.ev(() => { window._gcAway.open(); }); await waitFor(A, () => !!document.querySelector('[data-gcaway="on"]'), null, 15000); await P.locator('[data-gcaway="on"]').click(); 
  await waitFor(A, () => !!document.querySelector('[data-gcaway-reconnect] [data-gcaway="google"]'), null, 15000); await sleep(1200);
  await P.locator('[data-gcaway-reconnect] [data-gcaway="google"]').click(); await waitFor(A, () => !!document.querySelector('#gc-mkl-sheet [data-mkl="g-go"]'), null, 15000); await sleep(400);
  const f = await A.ev(front, '#gc-mkl-sheet [data-mkl="g-go"]'); ok(f === 'front', who + ': Reconnect Google opens the card in front', f); if (SHOTS) await P.screenshot({ path: SHOTS + '/' + who + '_2.jpg', type: 'jpeg', quality: 70 });
  const n = started.length; if (f === 'front') await P.locator('#gc-mkl-sheet [data-mkl="g-go"]').click(); await sleep(1200); ok(started.length > n && started[n].join() === 'away', who + ': its button starts the Google sign-in for the auto-reply only', started);
  await A.close();
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
