// test_SENDAGAIN.mjs <build-dir> [pictures] — ten times: a Send that does not go, then Send again (12/25). Made-up people, real server code.
//   the mail company answers after 0 to 6 seconds, the second press comes after 1.5 to 6 seconds: each time it goes, once, and never "changed on another computer"
//   (the first press had counted a due date; its late save put that date on the cloud's copy after the screen had taken it back)
process.env.MASS_GUARD_OFF = '1';   /* ten invoices to ten people in two minutes: that limit is not what is tested here */
import { H, P, SENT, part, ok, open, rows, until, sleep, sentTo, iso, day } from './wholepath_world.mjs';
await part('SENDAGAIN', '', async () => {
  const N = 10, id = n => 'INV-Q-' + n, ml = n => 'cust' + n + '@example.test', at = i => rows('invs').find(x => x.id === i);
  H.cset('projects', Array.from({ length: N }, (_, n) => ({ id: 'PRJ_Q_' + n, name: 'Cust ' + n, client: 'Cust ' + n, clientEmail: ml(n), clientPhone: '90155505' + (10 + n), address: n + '4 Sample Ave, Memphis, TN 38104', autoPO: 'B59' + (10 + n), status: 'active', type: 'Residential Reno', contract: 6000, pm: P.pm[1], startDate: day(0), createdAt: iso(-1), updatedAt: iso(-1) })));
  H.cset('invs', Array.from({ length: N }, (_, n) => ({ id: id(n), pid: 'PRJ_Q_' + n, type: 'client', drawType: 'Draw 1', desc: 'Part ' + n, amt: 1000 + n, date: day(-1), terms: 'Net 30', status: 'draft', po: 'B59' + (10 + n), client: 'Cust ' + n, createdAt: iso(-2), updatedAt: iso(-2) })));
  const c = await open('office'); await c.view('invoices'); await sleep(3000); let good = 0; const K0 = {}; 
  for (let n = 0; n < N; n++) { globalThis.GC_MAIL_DOWN = [1, 400, 800, 1200, 1600, 2000, 2500, 3000, 4000, 6000][n]; await c.act(i => window._gcInvSend.ask(i), id(n)); await sleep(600); await c.act(() => document.querySelector('#gc-is [data-is="send"]').click());
    await until(async () => c.ev(() => { const x = document.querySelector('#gc-is [data-is-msg]'); return x && !x.hidden && /Not sent/.test(x.innerText); }), 40000);
    await sleep([6000, 6000, 1500, 6000, 1500, 6000, 3000, 6000, 3000, 6000][n]); globalThis.GC_MAIL_DOWN = false;
    const b = [at(id(n)), await c.ev(i => window._crm.invoices.find(y => y.id === i), id(n))], g = await c.ev(i => window._gcInvSend.go(i), id(n)); if (g.ok && sentTo(ml(n)).length === 1) good++;
    const df = [...new Set(Object.keys(b[0]).concat(Object.keys(b[1])))].filter(k => JSON.stringify(b[0][k]) !== JSON.stringify(b[1][k])).map(k => k + ':' + JSON.stringify(b[0][k]) + '/' + JSON.stringify(b[1][k]));
    console.log('  ·', n + 1, g.ok, g.error || g.say, sentTo(ml(n)).length, df.join(' ')); await c.act(() => { const x = document.querySelector('#gc-is [data-is="x"]'); if (x) x.click(); }); }
  ok('ten presses again after a failed Send', good === N, good); await c.done(); });
