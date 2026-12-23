// test_DUPGROUP.mjs <build-dir> — patch DUPGROUP (owner 12/10, "Why so many notifs?": one job and three leads at one house showed as
// six "Keep … and add …" pair cards and counted as six). Made-up people / addresses only; nothing leaves this computer; accounts by ROLE.
//   1. 4 records at one address (a job + 3 leads) → ONE card with 3 items, the job kept ("earliest"), all ticked
//   2. the count = clusters (panel heading, the count line, the ⚙ Admin card and its ✕ content), not pairs
//   3. two separate clusters → 2 cards
//   4. no repeat: the count line names the duplicates the first time; after a reload (the same clusters) it does not; a NEW cluster → once
//   5. Merge selected (all ticked) → every record merged into the keeper (archived "merged into", never deleted, the history kept)
//   6. unticking one keeps it out of the merge (it stays on the card)
//   7. "Not the same" on one item → that pair remembered (notDup), the item off the card
//   8. "None are the same" → the cluster gone, every pair remembered
//   9. one merge failing never stops the others; the card says which one failed
//  10. no pop-ups, no page errors
// SHOTS=<dir> → a screenshot of the grouped card (dupgroup_card.png).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office');
const at = d => d + 'T18:00:00.000Z';
const ADDR = '742 Demo Light Dr, Demo City, TN 38000';
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Admin', active: true }]);
const job = o => Object.assign({ status: 'bidding', contract: 0, type: 'Residential Reno', updatedAt: at('2026-12-01'), commissionSource: 'company' }, o);
const lead = o => Object.assign({ stage: 'New Lead', updatedAt: at('2026-12-01'), commissionSource: 'company' }, o);
H.cset('projects', [job({ id: 'PRJ_F673', autoPO: 'F673', name: 'Water damage Kitchen', client: 'Alex Demo', address: ADDR, createdAt: at('2026-03-01') })]);
H.cset('leads', [
  lead({ id: 'L1110', name: 'Alex Demo', client: 'Alex Demo', address: ADDR, createdAt: at('2026-11-10'), createdBy: 'Office Demo' }),
  lead({ id: 'L1028', name: 'Alex Demo', client: 'Alex Demo', address: '742 Demo Light Drive', createdAt: at('2026-10-28'), createdBy: 'Office Demo' }),
  lead({ id: 'L1022', name: 'Alex Demo', client: 'Alex Demo', address: ADDR, createdAt: at('2026-10-22'), createdBy: 'Office Demo' }),
  lead({ id: 'LR1', name: 'Pat Sample', client: 'Pat Sample', address: '15 Sample Ct', phone: '901-555-0141', createdAt: at('2026-09-01') }),
  lead({ id: 'LR2', name: 'Pat Sample', client: 'Pat Sample', address: '15 Sample Court', createdAt: at('2026-11-01') }),
  lead({ id: 'LSOLO', name: 'Lone Person', client: 'Lone Person', address: '9 Nowhere Rd', createdAt: at('2026-11-02') })]);

const A = await H.computer('owner', { build: BUILD });
ok('0 signed in as the Owner (an admin)', await H.signIn(A, ADMIN, 25000));
const ready = async () => { for (let i = 0; i < 2; i++) { await H.waitFor(A, () => { const L = window.__gcLeadsLive || []; return !!(window._gcLeadSrc2 && window._crm && (window._crm.projects || []).length >= 1 && L.length >= 6 && window._gcLeadSrc2.me().admin); }, null, 40000); await H.sleep(3000); } };
await ready();
const leadOf = id => A.ev(id => { let L = null; window._setLeads(p => { L = p; return p; }); const l = (L || window.__gcLeadsLive || []).find(x => x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const jobOf = id => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
const clusters = () => A.ev(() => window._gcLeadSrc2.dupClusters().map(c => ({ key: c.key, keep: c.keep.rec.id, items: c.items.map(x => x.rec.id) })));
const card = key => `#gc-ls2-panel [data-dg="${key}"]`;
const barText = () => A.ev(() => { localStorage.setItem('grayco_view', 'leads'); /* patch QUIETPAGES: the Leads page only */ window._gcLeadSrc2.bar(); return (document.querySelector('#gc-ls2-bar [data-gcls2-count]') || {}).textContent || ''; });

/* 1–3 */
const nPairs = await A.ev(() => window._gcLeadSrc2.dupPairs().length);
let CL = await clusters();
const c1 = CL.find(c => c.keep === 'PRJ_F673');
ok('1 a job + 3 leads at one address → ONE cluster: the job kept, the 3 leads (earliest first)', c1 && JSON.stringify(c1.items) === JSON.stringify(['L1022', 'L1028', 'L1110']), CL);
ok('3 two separate clusters (the second: two leads, the earlier kept); the lone lead in none', CL.length === 2 && CL.some(c => c.keep === 'LR1' && c.items.join() === 'LR2') && !CL.some(c => c.items.includes('LSOLO')), CL);
const cnt = await A.ev(() => window._gcLeadSrc2.counts());
const W1 = await A.ev(() => [].concat(...(window._gcAdmExtraWarnings || []).map(f => { try { return f() || []; } catch (e) { return []; } })).filter(w => w.id === 'leadsrc2-dups').map(w => ({ t: w.title, items: w.items })));
ok('2 the count = clusters (2), not pairs (' + nPairs + '): counts(), the ⚙ Admin card title and its ✕ content (one item per cluster)', nPairs === 7 && cnt.dups === 2 && W1.length === 1 && /\(2\)/.test(W1[0].t) && W1[0].items.length === 2, { nPairs, cnt, W1 });
const b1 = await barText();
ok('4a the count line, the first time: "🔗 2 possible duplicates" (one line)', /🔗 2 possible duplicates/.test(b1), b1);
await A.ev(() => window._gcLeadSrc2.open()); await H.sleep(400);
const P1 = await A.ev(k => { const p = document.getElementById('gc-ls2-panel'); const h = [...p.querySelectorAll('h3')].find(x => x.getAttribute('data-h') === 'dups'); const c = p.querySelector(`[data-dg="${k}"]`);
  return { h: h && h.textContent, cards: p.querySelectorAll('[data-dg]').length, t: c && c.innerText, boxes: c ? [...c.querySelectorAll('input[data-dg-i]')].map(b => b.checked) : [], btn: c ? [...c.querySelectorAll('button')].map(b => b.textContent) : [] }; }, c1.key);
ok('1b the card: "Keep job F673 “Water damage Kitchen” (earliest) — merge 3 leads into it: Alex Demo 10/22, 10/28, 11/10"', /Keep job F673 “Water damage Kitchen” \(earliest\) — merge 3 leads into it: Alex Demo 10\/22, 10\/28, 11\/10/.test(P1.t), P1.t);
ok('1c …a tick beside each (all ticked), "Not the same" per item, one "Merge selected", "None are the same"', P1.boxes.length === 3 && P1.boxes.every(Boolean) && P1.btn.filter(t => t === 'Not the same').length === 3 && P1.btn.filter(t => t === 'Merge selected').length === 1 && P1.btn.includes('None are the same'), P1);
ok('2b the panel heading counts clusters: "🔗 Possible duplicates (2)", 2 cards', /🔗 Possible duplicates \(2\)/.test(P1.h) && P1.cards === 2, P1);
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const el = await A.page().$(card(c1.key)); if (el) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, 'dupgroup_card.png') }); } await A.page().screenshot({ path: path.join(SHOTS, 'dupgroup_panel.png') }); console.log('  shots → ' + SHOTS); }

/* 4. no repeat after a reload (the same clusters) */
await A.goto(); await H.waitFor(A, () => !!(window._crm && !document.getElementById('gc-auth-gate')), null, 30000); await ready();
const b2 = await barText(), n2 = await A.ev(() => window._gcLeadSrc2.counts().dups);
ok('4b reload, the same clusters still there → the count line does not name them again', n2 === 2 && !/🔗/.test(b2), { b2, n2 });

/* 5. Merge selected, all ticked: a third cluster (job + 3 leads) */
await A.ev(() => { const t = '2026-08-01T18:00:00.000Z';
  window._setProjects(p => p.concat([{ id: 'PRJ_K9', autoPO: 'K9', name: 'Roof leak', client: 'Sam Demo', address: '88 Test Ave', status: 'bidding', createdAt: t, updatedAt: t }]));
  window._setLeads(p => [['LK1', '2026-09-03'], ['LK2', '2026-09-09'], ['LK3', '2026-10-01']].map(([id, d]) => ({ id, name: 'Sam Demo', client: 'Sam Demo', address: '88 Test Ave', stage: 'New Lead', createdAt: d + 'T18:00:00.000Z', updatedAt: d + 'T18:00:00.000Z' })).concat(p)); });
await H.sleep(1500);
const b3 = await barText();
ok('4c a NEW cluster → the count line names the duplicates once more ("🔗 3 possible duplicates")', /🔗 3 possible duplicates/.test(b3), b3);
CL = await clusters(); const c3 = CL.find(c => c.keep === 'PRJ_K9');
await A.ev(() => window._gcLeadSrc2.open()); await H.sleep(400);
await A.ev(k => document.querySelector(`#gc-ls2-panel [data-dg="${k}"] [data-a="merge"]`).click(), c3 && c3.key); await H.sleep(1500);
const k9 = await jobOf('PRJ_K9'), lk = await Promise.all(['LK1', 'LK2', 'LK3'].map(leadOf));
ok('5 Merge selected → all 3 merged into the keeper job K9 (archived "merged into", never deleted), the job lists them', c3 && lk.every(l => l && l.mergedInto === 'PRJ_K9' && l.archived === true && !l.deleted) && ['LK1', 'LK2', 'LK3'].every(id => (k9.mergedFrom || []).includes(id)) && (k9.alsoCameIn || []).length === 3, { c3, lk: lk.map(l => l && [l.mergedInto, l.archived]), mf: k9.mergedFrom });
ok('5b …the history kept: each lead keeps what it was (mergedWas, who / when), the job lists each one (who / when / how)', lk.every(l => l.mergedWas && l.mergedAt && l.mergedBy === 'Demo Owner') && (k9.alsoCameIn || []).every(e => e.mergedAt && e.mergedBy === 'Demo Owner' && /one card/.test(e.how)), { lk: lk.map(l => [l.mergedWas, l.mergedBy]), a: k9.alsoCameIn });
ok('5c …that card is gone, the count is 2 again', (await clusters()).length === 2 && !(await clusters()).some(c => c.keep === 'PRJ_K9'));

/* 6. untick one: L1028 stays out */
await A.ev(k => { const c = document.querySelector(`#gc-ls2-panel [data-dg="${k}"]`); c.querySelector('input[data-dg-i="1"]').click(); c.querySelector('[data-a="merge"]').click(); }, c1.key); await H.sleep(4000);
let l22 = await leadOf('L1022'), l28 = await leadOf('L1028'), l10 = await leadOf('L1110');
ok('6 unticked 10/28 → 10/22 and 11/10 merged into F673; 10/28 NOT merged, still on the card (alone with the job)', l22.mergedInto === 'PRJ_F673' && l10.mergedInto === 'PRJ_F673' && !l28.mergedInto && !l28.archived
  && (await clusters()).some(c => c.keep === 'PRJ_F673' && c.items.join() === 'L1028'), { l22: l22.mergedInto, l10: l10.mergedInto, l28: l28.mergedInto });
const again = await A.ev(() => { const c = window._gcLeadSrc2.dupClusters().find(x => x.keep.rec.id === 'PRJ_F673'); return window._gcLeadSrc2.mergeCluster({ keep: c.keep, items: c.items.concat([{ kind: 'lead', rec: { id: 'L1022' } }]) }, ['L1022']); });
ok('6b merging an already-merged record again changes nothing (idempotent: counted done, not merged twice)', again.ok && again.results[0].ok && ((await jobOf('PRJ_F673')).mergedFrom || []).filter(x => x === 'L1022').length === 1, again);

/* 7. "Not the same" on the last one */
await A.ev(() => window._gcLeadSrc2.open()); await H.sleep(300);
await A.ev(k => document.querySelector(`#gc-ls2-panel [data-dg="${k}"] [data-a="notsame"][data-i="0"]`).click(), c1.key); await H.sleep(1200);
const f673 = await jobOf('PRJ_F673'); l28 = await leadOf('L1028');
ok('7 "Not the same" → that pair remembered (notDup) and the item off the card; it is NOT merged or archived', (f673.notDup || []).includes('L1028') && !l28.mergedInto && !l28.archived && !(await clusters()).some(c => c.keep === 'PRJ_F673'), { nd: f673.notDup });

/* 8. "None are the same" on the Pat Sample card */
const cR = (await clusters()).find(c => c.keep === 'LR1');
await A.ev(k => document.querySelector(`#gc-ls2-panel [data-dg="${k}"] [data-a="none"]`).click(), cR.key); await H.sleep(1500);
const r1 = await leadOf('LR1'), r2 = await leadOf('LR2');
ok('8 "None are the same" → the cluster gone, the pair remembered on both, nothing merged', !(await clusters()).some(c => c.keep === 'LR1') && (r1.notDup || []).includes('LR2') && (r2.notDup || []).includes('LR1') && !r1.mergedInto && !r2.mergedInto, { r1: r1.notDup, r2: r2.notDup });

/* 9. one failing: a fourth cluster, one of its leads merged elsewhere after the card was drawn */
await A.ev(() => { const t = d => d + 'T18:00:00.000Z';
  window._setProjects(p => p.concat([{ id: 'PRJ_Q5', autoPO: 'Q5', name: 'Deck', client: 'Kim Demo', address: '5 Quiet Ln', status: 'bidding', createdAt: t('2026-07-01'), updatedAt: t('2026-07-01') }]));
  window._setLeads(p => [{ id: 'LQ1', name: 'Kim Demo', client: 'Kim Demo', address: '5 Quiet Ln', stage: 'New Lead', createdAt: t('2026-09-01'), updatedAt: t('2026-09-01') }, { id: 'LQ2', name: 'Kim Demo', client: 'Kim Demo', address: '5 Quiet Ln', stage: 'New Lead', createdAt: t('2026-09-02'), updatedAt: t('2026-09-02') }].concat(p)); });
await H.sleep(1200);
const cQ = (await clusters()).find(c => c.keep === 'PRJ_Q5');
await A.ev(() => window._gcLeadSrc2.open()); await H.sleep(300);
await A.ev(() => window._setLeads(p => p.map(l => l.id === 'LQ1' ? Object.assign({}, l, { mergedInto: 'PRJ_ELSEWHERE', mergedIntoPO: 'Z1' }) : l))); await H.sleep(600);
await A.ev(k => document.querySelector(`#gc-ls2-panel [data-dg="${k}"] [data-a="merge"]`).click(), cQ && cQ.key); await H.sleep(1500);
const q2 = await leadOf('LQ2'), fail = await A.ev(() => [...document.querySelectorAll('#gc-ls2-panel [data-dg-fail]')].map(x => x.textContent));
ok('9 one failing (already merged into another job) → the other still merged; the panel says which one failed', cQ && q2.mergedInto === 'PRJ_Q5' && fail.some(t => /not merged: lead “Kim Demo” 9\/1 — already merged into Z1/.test(t) && /1 merged/.test(t)), { q2: q2.mergedInto, fail });

/* 10 */
const B = await A.ev(() => window._gcLeadSrc2.dupSeen());
ok('10 nothing named twice: every cluster shown is remembered (this person, this computer)', Object.keys(B).filter(k => /^dupg:/.test(k)).length >= 4, Object.keys(B));
ok('10b no pop-ups (alert / confirm), no page errors', !A.errs.length && !A.dialogs.length, { e: A.errs.slice(0, 3), d: A.dialogs });
await A.close();
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'DUPGROUP OK ' : 'DUPGROUP FAILED ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
