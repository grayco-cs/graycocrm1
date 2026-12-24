/* test_REFAUTO.mjs [repo] [shot-dir] — an admin in the CRM: the line "Credit added by itself" has "Take it back"; Admin → Referral program has
   "Add the credit by itself". Offline, made-up people; the server part is test_REFTEXT_fn.mjs. */
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '/tmp/refauto'; fs.mkdirSync(SHOTS, { recursive: true });
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(build, 'tools/tests/lib/wN/harness_N.mjs')).href), { computer, signIn, sleep, cset, resetCloud, onFn } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const ADMIN = 'ada.admin@example.test', now = new Date().toISOString(), CALLS = []; let ST = { tiers: [{ upTo: 10000, amount: 100 }, { upTo: 25000, amount: 250 }, { upTo: 50000, amount: 400 }, { upTo: 0, amount: 1000 }], auto: 'on', trigger: 'signed_active', siteUrl: 'https://grayco-cs.com' };
resetCloud(); cset('users', [{ id: 'u1', name: 'Ada Admin', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Client', status: 'Active', phase: 'In Progress', createdAt: now }]);
cset('gc_office_tasks', [{ id: 'refauto_L1', label: '🎁 Credit added by itself: $400 for Ann Example', note: 'For referring Sam Friendly', kind: 'ref_autocredit', ledgerId: 'L1', assignees: [ADMIN], addedBy: 'Customer portal', addedAt: now, updatedAt: now, done: false }, { id: 'refafter_RR2_step_1', label: '⚠️ Demo Job: the referral credit for Ben Example would be $1,000 now, not $400', note: 'The contract is $62,000 now.', kind: 'ref_restep', ledgerId: 'L2', assignees: [ADMIN], prio: 'high', addedBy: 'Customer portal', addedAt: now, updatedAt: now, done: false }]);
onFn('referral', ({ body, query, method }) => { if (method === 'POST') CALLS.push({ query, body }); if (query.settings) { if (method === 'POST') ST = Object.assign({}, ST, body); return { ok: true, settings: ST }; }
  if (query.act === 'restep') return { ok: true, message: 'Changed to $1,000 for Ben Example.' }; if (query.act === 'takeback') return { ok: true, message: 'Taken back: $400 from Ann Example.' }; return { ok: true, admin: true, members: [], referrals: [], ledger: [], cards: [], settings: ST, totals: { members: 0, liability: 0 } }; });
const A = await computer('REFAUTO', { build });
try {
  await signIn(A, ADMIN, 30000); await sleep(3000); await A.ev(() => window._setView('todo'));
  const find = () => A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Take it back$/.test(x.textContent.trim()) && x.offsetParent); if (!b) return ''; let e = b; while (e && !/Credit added/.test(e.innerText)) e = e.parentElement; b.scrollIntoView({ block: 'center' }); return e ? e.innerText.slice(0, 400) : 'button only'; });
  let t = ''; for (let i = 0; i < 40 && !t; i++) { t = await find(); if (!t) await sleep(500); }
  ok(/Credit added by itself: \$400 for Ann Example/.test(t), 'the To-Do line with "Take it back"', t || await A.ev(() => document.body.innerText.slice(0, 600)));
  await A.page().screenshot({ path: path.join(SHOTS, 'admin_takeback.png') });
  if (t) { await A.ev(() => { [...document.querySelectorAll('button')].find(x => /^Take it back$/.test(x.textContent.trim()) && x.offsetParent).click(); }); for (let i = 0; i < 20 && await find(); i++) await sleep(300); }
  const c = CALLS.filter(x => x.query.act === 'takeback'), left = await find(); ok(c.length === 1 && c[0].body.ledgerId === 'L1' && !left, 'pressed: the server is asked once, and the line is done', { c, left });
  const chg = () => A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Change it$/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); return !!b; }); const had = await chg(); await sleep(1500);
  const c2 = CALLS.filter(x => x.query.act === 'restep'); ok(had && c2.length === 1 && c2[0].body.ledgerId === 'L2' && !(await chg()), 'another step: "Change it" asks the server once, and the line is done', { had, c2 });
  await A.ev(() => { window._setView('admin'); if (window._gcAdm && window._gcAdm.open) window._gcAdm.open('referral'); }); let v = null; const get = () => A.ev(() => { const e = document.querySelector('#gc-ref-adm [data-ra="auto"]'); if (e) e.scrollIntoView({ block: 'center' }); return e && { v: e.value, o: [...e.options].map(y => y.text), seen: !!e.offsetParent }; });
  for (let i = 0; i < 30 && !v; i++) { v = await get(); if (!v) await sleep(500); } await sleep(1200); v = await get();
  ok(!!v && v.v === 'on' && v.seen && /Ask first/.test(v.o[1]), 'Admin → Referral program: "Add the credit by itself" is On', v || await A.ev(() => Object.keys(window._gcAdm || {}))); await A.page().screenshot({ path: path.join(SHOTS, 'admin_setting.png') });
  if (v) { await A.ev(() => { document.querySelector('#gc-ref-adm [data-ra="auto"]').value = 'ask'; document.querySelector('#gc-ref-adm [data-ra-act="save"]').click(); }); await sleep(1500); }
  ok(await A.ev(() => { const e = document.querySelector('#gc-ref-adm [data-ra="trigger"]'); return e.selectedOptions[0].text === 'When the contract is signed and the job is active' && e.options.length === 2 && !/first payment/i.test(document.getElementById('gc-ref-adm').innerText); }), 'the owner\'s rule in the owner\'s words; nothing says first payment');
  ok(ST.auto === 'ask' && ST.trigger === 'signed_active' && ST.tiers.length === 4 && ((await get()) || {}).v === 'ask', 'Ask first is saved, the four steps stay', ST);
} catch (e) { ok(false, 'ran to the end', String((e && e.stack) || e)); } finally { await A.close(); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
