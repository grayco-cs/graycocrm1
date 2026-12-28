/* Bid site on a phone: the sub signs in where the signal drops, so the job list never comes. The page said "No open jobs at this time. Check
   back soon." — not true, and a sub who believes it never bids. Now: "The jobs did not load" + Try again, and by itself when the signal is back.
   node test_BIDNOLOAD.mjs <repo> [shots] */
import path from 'path'; import { createRequire } from 'module'; import * as P3 from './lib/slice3/paths.mjs';
const require = createRequire(import.meta.url); const W = await import('./qaa_world.mjs'); const { DB, ACC, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; W.install(); const F = W.fns(BUILD);
let n = 0, bad = 0; const ok = (t, c, i) => { c ? n++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + t + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const now = new Date().toISOString(), DAY = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10), OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: OWN, role: 'Admin' }]); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('schedule', []);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_o', { id: 'st_o', email: OWN, name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_o', email: OWN });
for (const lang of ['en', 'es']) { const e = lang + '@demodrywall.test'; putRow('users', 'u_' + lang, { id: 'u_' + lang, email: e, name: 'Ann Board', company: 'Demo Drywall ' + lang, phone: '9015550111', role: 'sub', approved: true, trades: ['Drywall'], lang, authUserId: 'auth-u_' + lang, emailVerifiedAt: now, serviceArea: 'Shelby County', description: 'We hang and finish drywall on commercial jobs around Memphis, crew of six people.' }, { user_id: 'u_' + lang, email: e }); ACC[e] = { pw: 'Sub-Pass-1', id: 'auth-u_' + lang }; }
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Clinic Repaint', address: '1 Demo Rd', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), pmId: 'st_o', estimatorId: 'st_o', grayCoRole: 'gc', tradesSought: 'Drywall', createdAt: now }, { job_id: 'J1' });
const b = await require(P3.PLAYWRIGHT).chromium.launch(); const errs = [];
for (const lang of ['en', 'es']) {
  let down = true; const ctx = await W.bidsCtx(b, BUILD, F, 'phone');
  await ctx.route('**/.netlify/functions/subportal', r => { let a = ''; try { a = JSON.parse(r.request().postData() || '{}').action; } catch (e) {} return down && a === 'load' ? r.abort('internetdisconnected') : r.fallback(); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); const body = () => p.evaluate(() => document.body.innerText), J = 'h3:has-text("Demo Clinic Repaint")';
  await p.goto('https://bids.test/'); await p.waitForSelector('input[type=email]', { timeout: 30000 }); if (lang === 'es') await p.click('button:has-text("Español")');
  await W.bidsLogin(p, lang + '@demodrywall.test', 'Sub-Pass-1');
  await p.waitForSelector('main', { timeout: 30000 }); await p.waitForTimeout(1500); let t = await body();
  ok(lang + ' 1 no signal while the jobs load: never "no open jobs"', !/No open jobs|No hay trabajos/i.test(t), t.slice(0, 400));
  ok(lang + ' 2 … it says they did not load, with a button', (lang === 'es' ? /no cargaron/ : /did not load/).test(t) && !!(await p.$('#bids-noload button')), t.slice(0, 400));
  ok(lang + ' 2 … and no "this bid was NOT sent" when no bid was typed', !/NOT sent/i.test(t), t.slice(-300));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'noload_' + lang + '.png') });
  if (await p.$('#bids-noload button')) { await p.click('#bids-noload button'); await p.waitForTimeout(3000); }
  ok(lang + ' 3 Try again with still no signal: says so, the button is back', /Still no answer|Todavía no hay/.test(await body()) && await p.isEnabled('#bids-noload button').catch(() => false));
  down = false;
  if (lang === 'en') { if (await p.$('#bids-noload button')) await p.click('#bids-noload button'); } else await p.evaluate(() => window.dispatchEvent(new Event('online')));
  ok(lang + ' 4 signal back (' + (lang === 'en' ? 'Try again' : 'by itself') + '): the job is there, the message gone', !!(await p.waitForSelector(J, { timeout: 12000 }).catch(() => null)) && !(await p.$('#bids-noload')), (await body()).slice(0, 300));
  await ctx.close();
}
ok('no page errors', !errs.length, errs); await b.close(); console.log('BIDNOLOAD ' + n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
