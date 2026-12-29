// test_FINDAWAY.mjs <build> [pictures] — owner 12/29: he typed "away" in the top search on the computer and only leads came up ("not pulling up").
// Types it as he did, with leads that match, and opens Away from the first hit; the 💎 menu; a server that does not answer; a PM. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))); };
const mail = r => Object.keys(ACCOUNTS).find(k => ACCOUNTS[k].role === r), ME = mail('admin'), PM = Object.keys(ACCOUNTS).find(k => ACCOUNTS[k].id === 'u-pm');
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ME, role: 'Admin', active: true }].concat(PM ? [{ id: 'u3', name: 'Pat Manager', email: PM, role: 'Project Manager', active: true }] : []));
cset('leads', [1, 2, 3, 4, 5].map(n => ({ id: 'L' + n, name: 'Sample Away Roofing ' + n, client: 'Sample Away Roofing ' + n, address: n + ' Faraway Rd', status: 'New', stage: 'New', createdAt: new Date().toISOString() })));
let DOWN = false, asked = 0;
onFn('appr-away', ({ body, A }) => { asked++; if (DOWN) return { ok: false, error: 'No answer.' }; const adm = A.__adm; return { ok: true, me: { email: adm ? ME : PM, admin: adm }, today: day, away: [], admins: [{ email: ME, name: 'Owner One' }], push: { ready: true, key: '', devices: 0, on: false, list: [] }, covered: {}, defaultText: 'I am away.' }; });
const type = async (P, t) => { const i = P.locator('#_masterSearch input:visible, input[placeholder*="Search jobs"]:visible').first(); await i.click(); await i.fill(''); await i.pressSequentially(t, { delay: 40 }); await sleep(1500); };
const hits = A => A.ev(() => { const r = document.querySelector('#_masterSearchResults'); return ((r && r._gcHits) || []).map(h => (h.group || h.type) + ' | ' + h.label); });
const start = async (name, email, adm) => { const A = await computer(name, { build, viewport: { width: 1440, height: 900 } }); A.__adm = adm; ok(await signIn(A, email, 60000), name + ': signed in'); await waitFor(A, () => !!(window._gcAway && window._gcFeatSearch && window._crm && !document.getElementById('gc-boot-cover')), null, 60000); await sleep(4000); return A; };
const jobs = [async () => {
  const A = await start('owner', ME, true), P = A.page();
  await type(P, 'away'); let h = await hits(A); ok(/Away & phone/.test(h[0] || ''), 'typing "away": Away comes first', h.slice(0, 4)); if (SHOTS) await P.screenshot({ path: SHOTS + '/1_search.png' });
  await P.locator('#_masterSearchResults [data-idx="0"]').click(); ok(await waitFor(A, () => !!document.querySelector('.gc-away-modal [data-gcaway="on"]'), null, 15000), 'a click on it opens Away'); if (SHOTS) await P.screenshot({ path: SHOTS + '/2_away.png' });
  await A.ev(() => document.querySelectorAll('.gc-away-modal').forEach(x => x.remove()));
  for (const [q, want] of [['vacation', /^Features.*Away/], ['auto reply', /^Features.*Away/], ['out of office', /^Features.*Away/], ['connect google', /Connect Google/], ['connect my gmail', /Connect Google/], ['notifications', /Away & phone|otification/]]) { await type(P, q); h = await hits(A); ok(want.test(h[0] || ''), 'typing "' + q + '"', h.slice(0, 4)); }
  await type(P, 'connect google'); await P.locator('#_masterSearchResults [data-idx="0"]').click(); ok(await waitFor(A, () => !!document.querySelector('#gc-mkl-sheet'), null, 10000), 'Connect Google opens its card');
  await A.ev(() => document.querySelectorAll('#gc-mkl-sheet').forEach(x => x.remove())); await P.keyboard.press('Escape');
  await P.locator('button:has-text("💎"):visible').first().click(); await sleep(2500); const b = await A.ev(() => { const e = document.getElementById('gc-away-hub'); if (!e) return null; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + 60, r.top + r.height / 2); return { top: Math.round(r.top), front: e.contains(t) }; });
  ok(b && b.front && b.top < 400, '💎 on a computer: Away near the top, no scrolling', b); if (SHOTS) await P.screenshot({ path: SHOTS + '/3_menu.png' });
  await P.locator('#gc-away-hub').click(); ok(await waitFor(A, () => !!document.querySelector('.gc-away-modal [data-gcaway="on"]'), null, 15000), 'and it opens'); await A.close();
}, async () => { 
  const A = await start('pm', PM, false), P = A.page(); await type(P, 'away'); const h = await hits(A); ok(!h.some(x => /Away &|Connect Google/.test(x)), 'a PM does not get the owners\' Away', h.slice(0, 5)); await A.close();
}];
await Promise.all(jobs.map(f => f().catch(e => ok(false, 'stopped: ' + String(e.message).split('\n')[0]))));
DOWN = true; try { const A = await start('slow', ME, true), P = A.page(); await type(P, 'away'); await P.locator('#_masterSearchResults [data-idx="0"]').click(); const n = asked;
  ok(await waitFor(A, () => !!document.querySelector('[data-gcaway-again]'), null, 20000), 'server does not answer: Try again button'); DOWN = false; await P.locator('[data-gcaway-again]').click(); ok(await waitFor(A, () => !!document.querySelector('.gc-away-modal [data-gcaway="on"]'), null, 15000), 'Try again opens it'); await A.close(); } catch (e) { ok(false, 'slow stopped: ' + String(e.message).split('\n')[0]); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
