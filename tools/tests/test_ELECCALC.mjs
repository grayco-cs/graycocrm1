// test_ELECCALC.mjs [build] — patch ELECCALC, the page side (offline harness; made-up people / jobs; the code-ask server is stubbed):
//   the ⚡ Electrical takeoff opens from the Estimate Builder's Calculators tab, calculates a made-up house, shows the results table, adds to
//   the estimate; it fits a 390 px phone; the top search bar turns a question into "📘 Ask: …" (first) and opens the Ask box with a stubbed
//   answer ("confirm with <place> inspector"); a plain name search has no Ask row. Screenshots → $GC_SHOTS.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const build = path.resolve(process.argv[2] || ROOT);
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/eleccalc';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); } };

console.log('A. the files');
const SRC = ['eleccalc-core.js', 'eleccalc-ui.js', 'codeask-ui.js', 'codeprofiles-core.js'].map(f => fs.readFileSync(path.join(build, f), 'utf8')).join('\n');
ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(SRC) && !/navy|#0b1f3a|#1e3a8a|#0f1d2f|#0c1a2a/i.test(SRC) && !/claude|opus|sonnet|haiku|gpt-/i.test(SRC), 'no alert / confirm / prompt, no navy, no model names');
ok(!/setInterval\([^)]*fetch/.test(SRC) && (SRC.match(/fetch\(/g) || []).length <= 3, 'no timer reaches the cloud (fetch only on open / Ask)');
const { execFileSync } = await import('child_process');
const tmp = path.join(SHOTS, 'idem.html'); fs.copyFileSync(path.join(build, 'index.html'), tmp);
ok(/already patched/.test(execFileSync('python3', [path.join(ROOT, 'tools/patch_ELECCALC.py'), tmp]).toString()), 'patch_ELECCALC.py is idempotent'); fs.unlinkSync(tmp);

console.log('B. the CRM page');
const HN = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } = HN;
ACCOUNTS['owner@grayco-cs.com'] = { id: 'u-owner', name: 'Owner Demo', role: 'admin' };
resetCloud();
const ASKED = [];
onFn('code-ask', ({ query, body }) => {
  const q = query || {}; let b = body; try { if (typeof b === 'string') b = JSON.parse(b); } catch (e) {}
  if (q.profiles) return { ok: true, store: {} };
  if (q.history) return { ok: true, items: [] };
  if (b && b.action === 'ask') { ASKED.push(b); return { ok: true, answer: { answer: 'Sample answer: kitchens need AFCI protection under the model code.', citations: [{ code: 'NEC', section: '210.12', layer: 'model code', link: 'https://www.nfpa.org/', confirmed: false }], confirmLocal: 'AFCI scope', whoToCall: 'the county electrical inspector', lines: ['model code — confirm with Shelby County inspector where a value is not confirmed for this place'], place: 'Shelby County, TN · residential (IRC)', trade: 'electrical', tradeLabel: 'Electrical', confirmWith: 'Shelby County' } }; }
  return { ok: false };
});
const iso = '2026-12-14T10:00:00Z';
cset('users', [{ id: 'u1', name: 'Owner Demo', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [{ id: 'pe', name: 'Sample House Rewire', type: 'Residential remodel', status: 'Estimating', address: '12 Sample Cv, Bartlett, TN 38133', autoPO: 'S700', created: '2026-12-01', createdAt: iso, updatedAt: iso },
  { id: 'ps', name: 'Smith Sample Job', type: 'Reroof', status: 'Estimating', address: '3 Sample St, Memphis, TN', autoPO: 'S701', created: '2026-12-01', createdAt: iso, updatedAt: iso }]);
const A = await computer('owner@grayco-cs.com', { build });
await signIn(A, 'owner@grayco-cs.com', 15000); await sleep(5000);
const p = A.page(); await p.setViewportSize({ width: 1440, height: 1000 });
await waitFor(A, () => document.readyState !== 'loading' && !document.getElementById('gc-boot-cover') && !!window._crm && !!window._gcEST3 && !!window.GElecCalcUI && !!window._gcCodeAsk && ((window._crm.projects || []).length >= 2), null, 240000);
ok(await A.ev(() => !!(window.GElecCalc && window.GCCodeProfiles && window.GElecCalcUI && window._gcCodeAsk)), 'the four files load');
let opened = false;
for (let k = 0; k < 4 && !opened; k++) { await A.ev(() => window._gcEST3.newEst('pe')).catch(() => null); opened = !!(await waitFor(A, () => typeof lines !== 'undefined' && !!document.getElementById('gut-res') && !!document.getElementById('est-summary'), null, 45000)); }
ok(opened, 'the Estimate Builder opens for the made-up job');
await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /calc/i.test(x.textContent)); t && t.click(); });
let card = null;
for (let k = 0; k < 4 && !card; k++) { await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /calc/i.test(x.textContent)); t && t.click(); }); card = await waitFor(A, () => { const c = document.getElementById('gc-elec-card'); return c && c.offsetParent !== null ? c.textContent : null; }, null, 8000); }
ok(card && /Electrical takeoff/.test(card), 'Calculators tab: the ⚡ Electrical takeoff card is there', await A.ev(() => ({ can: window.GElecCalcUI.canUse(), adm: window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin(), card: !!document.getElementById('gc-elec-card'), gut: !!document.getElementById('gut-res'), vis: document.getElementById('gc-elec-card') && document.getElementById('gc-elec-card').offsetParent !== null })));
if (!card) process.exit(1);
await A.ev(() => document.querySelector('#gc-elec-card [data-elec-open]').click());
const sh = await waitFor(A, () => { const e = document.getElementById('gc-elec'); return e && e.getBoundingClientRect().height > 100 ? e.textContent : null; }, null, 8000);
ok(sh && /Job & code profile/.test(sh) && /Bartlett, TN/.test(sh) && /confirm with Bartlett/.test(sh), 'the calculator opens from the builder; the job address picks Bartlett (city); unconfirmed rules labeled "confirm with Bartlett"', (sh || '').slice(0, 300));
ok(await A.ev(() => /Wire waste \(%\)/.test(document.getElementById('gc-elec').textContent) && /NEC 334\.30/.test(document.getElementById('gc-elec').textContent)), 'every setting shown with its rule');
/* a made-up house (counts as if from a plan) */
await A.ev(() => window.GElecCalcUI.open({ input: { wiring: 'NM', ceilingFt: 9, serviceAmps: 200, panel: { x: 0, y: 0 }, workType: 'new',
  rooms: [{ name: 'Bedroom 1', type: 'bedroom', x: 0, y: 20, w: 12, l: 12, devices: { recep: 5, switch1: 1, light: 1, smoke: 1 } }, { name: 'Kitchen', type: 'kitchen', x: 18, y: 0, w: 14, l: 12, devices: { recep: 6, switch1: 2, light: 6 } },
    { name: 'Bath', type: 'bath', x: 34, y: 20, w: 8, l: 6, devices: { recep: 1, switch1: 2, light: 1, bathfan: 1 } }, { name: 'Living', type: 'living', x: 0, y: 0, w: 18, l: 16, devices: { recep: 8, switch1: 2, light: 4, fan: 1 } }],
  appliances: [{ kind: 'range', room: 'Kitchen' }, { kind: 'dryer', room: 'Laundry', homeRunFt: 40 }], boxChecks: [{ name: 'Field box', volume: 18, gauge: 12, cables2: 3, devices: 1 }] } }));
await A.ev(() => document.querySelector('#gc-elec [data-act="calc"]').click()); await sleep(400);
const res = await A.ev(() => { const t = document.querySelector('#gc-elec [data-ec-table]'); return t ? [...t.querySelectorAll('tbody tr')].map(r => r.getAttribute('data-status') + '|' + r.children[1].textContent + '|' + r.children[2].textContent) : null; });
ok(res && res.some(x => /12\/2 NM-B/.test(x)) && res.some(x => /Double-pole 50 A breaker/.test(x)) && res.some(x => /OVERFILLED: Field box/.test(x)) && res.some(x => /Sub needed/.test(x)), 'results table: wire by gauge, breakers, box-fill warning, labor "Sub needed"', res && res.slice(0, 6));
ok(res && res.some(x => /^ok\|.*price needed/.test(x)), 'no matching price → "price needed" (nothing invented)');
await A.ev(() => document.querySelector('#gc-elec [data-ec-res]').scrollIntoView()); await sleep(200);
await p.screenshot({ path: SHOTS + '/eleccalc_desktop.png' });
await A.ev(() => document.querySelector('#gc-elec [data-act="add"]').click()); await sleep(800);
const added = await A.ev(() => ({ msg: document.querySelector('#gc-elec [data-ec-msg]').textContent, n: lines.filter(l => l.cat === 'Electrical').length, sub: lines.some(l => /Sub needed/.test(l.desc) && l.type === 'sub' && !l.cost) }));
ok(added.n > 5 && added.sub && /lines added to the estimate/.test(added.msg), '＋ Add to estimate → Electrical lines in the estimate (labor "Sub needed", $0)', added);
/* 390 px */
await p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
const fit = await A.ev(() => { const e = document.getElementById('gc-elec'), b = e.querySelector('.ec-body'); return { sw: b.scrollWidth, cw: b.clientWidth, doc: document.documentElement.scrollWidth, vw: window.innerWidth }; });
ok(fit.sw <= fit.cw + 1 && fit.vw <= 390, '390 px: the calculator fits (no sideways scroll)', fit);
await A.ev(() => document.querySelector('#gc-elec [data-ec-res]').scrollIntoView()); await sleep(200);
await p.screenshot({ path: SHOTS + '/eleccalc_phone.png' });
await A.ev(() => document.querySelector('#gc-elec [data-act="checklist"]') ? 1 : 0).then(n => ok(n === 0, 'residential job: no ADA & fire checklist button'));
await A.ev(() => window.GElecCalcUI.close());
await A.ev(() => window.gcEstBuilder && window.gcEstBuilder.close()); await sleep(1500);
await p.setViewportSize({ width: 1440, height: 1000 }); await sleep(500);
/* the top search bar */
const search = async q => { await A.ev(q => { const i = document.querySelector('#_masterSearch input'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await sleep(600);
  return A.ev(() => [...document.querySelectorAll('#_masterSearchResults [data-idx]')].map(x => x.textContent.trim().slice(0, 90))); };
let hits = await search('Do I need AFCI breakers in a kitchen?');
ok(hits.length && /^📘\s*Ask: Do I need AFCI breakers in a kitchen\?/.test(hits[0]), 'a question in the search bar → "📘 Ask: …" first', hits.slice(0, 3));
ok(ASKED.length === 0, 'no AI call while typing');
await A.ev(() => { const i = document.querySelector('#_masterSearch input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(800);
const box = await A.ev(() => { const e = document.getElementById('gc-ca'); return e ? { q: e.querySelector('#ca-q').value, t: e.querySelector('#ca-t').value, where: !!e.querySelector('#ca-w'), txt: e.textContent } : null; });
ok(box && /AFCI/.test(box.q) && box.t === 'electrical' && box.where && /Which job or city\?/.test(box.txt) && /Shelby County, TN/.test(box.txt), 'Enter opens the Ask box: the question, topic auto-picked (Electrical), "Which job or city?" (default home county)', box && { q: box.q, t: box.t });
await A.ev(() => document.querySelector('#gc-ca [data-ca="ask"]').click());
const ans = await waitFor(A, () => { const a = document.querySelector('#gc-ca [data-ca-answer]'); return a ? a.textContent : null; }, null, 10000);
ok(ans && /Sample answer/.test(ans) && /confirm with Shelby County inspector/.test(ans) && ASKED.length === 1 && ASKED[0].layerId === 'co-shelby' && ASKED[0].trade === 'electrical', 'Ask → the stubbed answer with the "confirm with Shelby County inspector" line; sent with the place + topic', { ans: (ans || '').slice(0, 200), sent: ASKED[0] });
await p.screenshot({ path: SHOTS + '/codeask_desktop.png' });
await p.setViewportSize({ width: 390, height: 844 }); await sleep(400);
const fit2 = await A.ev(() => { const e = document.querySelector('#gc-ca .ca-p'); return { sw: e.scrollWidth, cw: e.clientWidth }; });
ok(fit2.sw <= fit2.cw + 1, '390 px: the Ask box fits', fit2);
await p.screenshot({ path: SHOTS + '/codeask_phone.png' });
await A.ev(() => window._gcCodeAsk.close()); await p.setViewportSize({ width: 1440, height: 1000 }); await sleep(300);
hits = await search('Smith');
ok(!hits.some(h => /Ask:/.test(h)), 'a plain search ("Smith") → no Ask row', hits.slice(0, 3));
ok(!A.errs || !A.errs.some(e => /eleccalc|codeask|codeprofiles/i.test(String(e))), 'no page errors from the new files', A.errs && A.errs.slice(-5));
console.log('\nRESULT ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
