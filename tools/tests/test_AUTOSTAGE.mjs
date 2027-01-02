// test_AUTOSTAGE.mjs <build-dir> — patch AUTOSTAGE (owner 12/10). Offline harness (GC_HARNESS = harness_N.mjs), made-up people,
// jobs, estimates and schedule rows only.
//   1  estimate → Estimating · signed → Approved (the signed amount becomes the contract) · work scheduled → Active
//   2  never backward (active / completed stay) · lost untouched · imported / data-entry history untouched (QB_, dataEntry,
//      importedHistory) · a pre-bid meeting / an estimate appointment is not work
//   3  every move is in the job's activity and statusLog with its reason
//   4  the job page finds the job's estimate like the Projects list (job rows, the estimate the job names, the lead's estimate,
//      the amount entered on the job): an active unsigned job shows the price "from estimate" + "⚠ No signed contract on file",
//      and is NOT in Contracted; a signed job is counted (Contracted, _gcAcctContract, the server's contract-rule.js)
//   5  the change events: a schedule save and an estimate save move the job without a reload
//   6  no page errors, no pop-ups; STATUSAUTO hands over (its run() is this rule)
// Job ids start with PRJ like the CRM's own (the job page does not open a job whose id does not).
// Screenshot (deviceScaleFactor 2): AUTOSTAGE_SHOT=<file.png> saves the desktop job page of the active unsigned sample job.
// Usage: node tools/tests/test_AUTOSTAGE.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const SP = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const day = d => ago(d).slice(0, 10);
const OWNER = 'owner.autostage@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-asown', name: 'Demo Owner AS', role: 'admin' };

const J = (id, name, status, extra) => Object.assign({ id, name, client: name + ' Client', clientEmail: id.toLowerCase().replace(/[^a-z0-9]/g, '') + '@example.com' /* CONTACTGATE: its own contact */, address: id + ' Demo St, Memphis TN', autoPO: 'S' + id.replace(/\D/g, '').padStart(3, '0'), status, type: 'Roofing', pm: 'Demo Owner AS', createdAt: ago(60), updatedAt: ago(5) }, extra || {});
const PROJECTS = [
  J('PRJAS1', 'Demo Estimate Only', 'bidding', { contract: 0 }),                                                                   // estimate → estimating
  J('PRJAS2', 'Demo Signed Estimate', 'estimating', { contract: 0 }),                                                              // signed → approved, contract filled
  J('PRJAS3', 'Demo Approved Scheduled', 'approved', { contract: 50000, contractTypedAt: ago(9), contractSignedAt: ago(9), contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf' }),                                // work scheduled → active
  J('PRJAS4', 'Demo Prebid Meeting', 'bidding', { contract: 0 }),                                                                  // a pre-bid meeting is not work
  J('PRJAS5', 'Demo Active With Estimate', 'active', { contract: 30000, contractTypedAt: ago(20) }),                               // never backward
  J('PRJAS6', 'Demo Completed Signed', 'completed', { contract: 0, completionDate: day(3) }),                                      // never backward
  J('PRJAS7', 'Demo Lost Signed', 'lost', { contract: 0 }),                                                                        // lost untouched
  J('QB_1700000000000_asqb', 'Demo QB Import', 'bidding', { contract: 0, source: 'QuickBooks' }),                                // imported history
  J('PRJAS8', 'Demo Data Entry', 'bidding', { contract: 0, dataEntry: { via: 'invoice-entry', kind: 'old' } }),                    // data-entry history
  J('PRJAS9', 'Demo Imported History', 'bidding', { contract: 0, importedHistory: true }),                                      // imported history
  /* the owner's screenshot: an active job, a price entered when the PM made it, no estimate row, nothing signed */
  J('PRJASK1', 'Demo Laundry', 'active', { contract: 3300, createdAt: new Date().toISOString(), created: day(0), createdVia: 'field', dataEnteredAt: new Date().toISOString(), pm: 'Demo Owner AS', type: 'Roofing' }),
  /* active, the estimate is named on the job (estimateId) but its own pid is empty */
  J('PRJASK2', 'Demo Named Estimate', 'active', { contract: 0, estimateId: 'EASK2', createdAt: ago(2) }),
  /* active, the estimate was made on the lead the job came from */
  J('PRJASK3', 'Demo From Lead', 'active', { contract: 0, fromLeadId: 'LASK3', createdAt: ago(2) }),
  /* active, its estimate signed, no contract amount → the signed amount is the contract, counted */
  J('PRJASS1', 'Demo Signed Active', 'active', { contract: 0, createdAt: ago(2) }),
  /* estimating, its signed estimate named on the job (estimateId) with an empty pid — the contract reader cannot see it: this fills it */
  J('PRJASS2', 'Demo Linked Signed', 'estimating', { contract: 0, estimateId: 'EASS2', createdAt: ago(2) }),
  J('PRJAS10', 'Demo Saved Later', 'bidding', { contract: 0 })                                                                     // event: an estimate saved later
];
const E = (id, pid, total, extra) => Object.assign({ id, pid, name: 'Demo estimate ' + id, num: id.slice(-3), status: 'Draft', estimator: 'Demo Owner AS', lines: [{ id: 'l1', desc: 'Demo roof', qty: 1, cost: Math.round(total * 0.7), charge: total }], totalCost: Math.round(total * 0.7), totalCharge: total, savedAt: ago(1), updatedAt: ago(1) }, extra || {});
const SIGNED = { status: 'signed', customerSigned: true, signedAt: ago(0.2), contractSignedAt: ago(0.2) };
const ESTIMATES = [
  E('EAS1', 'PRJAS1', 8000, { status: 'Sent', sentAt: ago(0.5) }),   /* ESTLOOP (owner 12/14): a POSTED estimate → Estimating */
  E('EAS2', 'PRJAS2', 12000, SIGNED),
  E('EAS5', 'PRJAS5', 31000),
  E('EAS6', 'PRJAS6', 7000, SIGNED),
  E('EAS7', 'PRJAS7', 6000, SIGNED),
  E('EASQB', 'QB_1700000000000_asqb', 5000),
  E('EAS8', 'PRJAS8', 5000), E('EAS9', 'PRJAS9', 5000),
  E('EASK2', '', 4800),
  E('EASK3', '', 2750, { leadId: 'LASK3' }),
  E('EASS1', 'PRJASS1', 9000, SIGNED),
  E('EASS2', '', 7500, SIGNED)
];
const SCHED = [
  { id: 'SAS3', pid: 'PRJAS3', type: 'work', title: 'Demo crew — tear off', date: day(-3), endDateSch: day(-5), assignee: 'Demo Crew', savedAt: ago(1), updatedAt: ago(1) },
  { id: 'SAS4a', pid: 'PRJAS4', type: 'meeting', title: 'Pre-bid meeting', date: day(-2), assignee: 'Demo Owner AS', savedAt: ago(1), updatedAt: ago(1) },
  { id: 'SAS4b', pid: 'PRJAS4', type: 'appointment', title: 'Estimate', date: day(-4), savedAt: ago(1), updatedAt: ago(1) },
  { id: 'SAS7', pid: 'PRJAS7', type: 'work', title: 'Demo crew', date: day(-3), savedAt: ago(1), updatedAt: ago(1) },
  { id: 'SASQB', pid: 'QB_1700000000000_asqb', type: 'work', title: 'Demo crew', date: day(-3), savedAt: ago(1), updatedAt: ago(1) },
  { id: 'SAS5', pid: 'PRJAS5', type: 'work', title: 'Demo crew', date: day(-1), savedAt: ago(1), updatedAt: ago(1) }
];
function seed(){
  resetCloud();
  cset('users', [{ id: 'u-asown', name: 'Demo Owner AS', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', PROJECTS);
  cset('estimates', ESTIMATES);
  cset('schedule', SCHED);
  cset('leads', [{ id: 'LASK3', name: 'Demo From Lead', stage: 'Won', status: 'won', projectId: 'PRJASK3', createdAt: ago(10) }]);
  ['invs', 'expenses', 'subs', 'vendors', 'punch', 'customers', 'cos', 'changeOrders', 'projectDocs'].forEach(k => cset(k, []));
}
const hist = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); return p ? (p.statusLog || []).map(l => l.from + '>' + l.to + ':' + l.by + ':' + l.why) : null; }, id);
const job = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); return p ? { status: p.status, contract: p.contract, startDate: p.startDate || '', act: (p.activity || []).map(a => a.text), log: (p.statusLog || []).map(l => l.from + '>' + l.to + ':' + l.by + ':' + l.why), cf: p.contractFrom || null } : null; }, id);

const OPEN = [];
try {
  seed();
  console.log('1-3. the Owner on a desktop: the rule on load');
  const A = await computer('OwnerDesk', { build, init: ['window.__GC_CAMT_BF_DELAY__ = 1e9; window.__GC_ESTPIPE_DELAY__ = 1e9; window.__GC_AUTOSTAGE_DELAY__ = 2500; window.__GC_AUTOSTAGE_WAIT__ = 600;'] }); OPEN.push(A);
  await signIn(A, OWNER, 30000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 15 && !!window._gcAutoStage && (window._crm.estimates || []).length >= 5, null, 120000);
  ok(await A.ev(() => window._gcAutoStage.mayRun()), 'the Owner (admin, by role) runs the rule');
  await waitFor(A, () => { const g = id => (window._crm.projects.find(p => p.id === id) || {}).status; return g('PRJAS1') === 'estimating' && g('PRJAS2') === 'approved' && g('PRJAS3') === 'active' && +(window._crm.projects.find(p => p.id === 'PRJASS1') || {}).contract === 9000; }, null, 60000);
  await sleep(2500);
  const a1 = await job(A, 'PRJAS1'), a2 = await job(A, 'PRJAS2'), a3 = await job(A, 'PRJAS3');
  ok(a1 && a1.status === 'estimating', '1 posted estimate → Estimating', a1);
  ok(a2 && a2.status === 'approved', '1 signed estimate → Approved (not Active: no work scheduled)', a2);
  ok(a2 && +a2.contract === 12000, '1 signed, no contract amount → the signed estimate\'s amount is the contract', a2);
  ok(a3 && a3.status === 'active', '1 work scheduled → Active', a3);
  const b2 = await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PRJASS2'); return p && p.status === 'approved' && +p.contract === 7500 ? { st: p.status, c: +p.contract, act: (p.activity || []).map(x => x.text), cl: (p.contractLog || []).map(x => x.how + ':' + (x.was && x.was.status)), cf: p.contractFrom && p.contractFrom.via } : null; }, null, 30000);
  ok(b2 && b2.act.some(t => /Contract set automatically to \$7,500\.00 — the customer signed estimate/.test(t)) && b2.cl.includes('signed:estimating') && b2.cf === 'autostage', '1 a signed estimate linked by estimateId (no pid): Approved, Contract $7,500.00 set automatically, logged with ↩ Undo', b2);
  ok(a1 && (a1.act.some(t => /Stage moved automatically: Bidding → Estimating — an estimate was posted/.test(t)) || a1.log.some(l => /^bidding>estimating:auto:.*estimate/.test(l))), '3 the move is logged with its reason (AUTOSTAGE activity, or ESTPIPE\'s statusLog when it saw the posted estimate first)', a1);
  ok(a3 && a3.act.some(t => /→ Active — work is scheduled: Demo crew/.test(t)) && a3.log.some(l => /^approved>active:auto:work is scheduled/.test(l)), '3 Active: activity + statusLog (by auto) say which work', a3);
  ok(a2 && (a2.act.some(t => /→ Approved/.test(t)) || a2.log.some(l => />approved:auto:/.test(l))), '3 Approved: logged with its reason', a2);

  /* 2 */
  const st = await A.ev(() => { const r = {}; ['PRJAS4', 'PRJAS5', 'PRJAS6', 'PRJAS7', 'QB_1700000000000_asqb', 'PRJAS8', 'PRJAS9'].forEach(id => { const p = window._crm.projects.find(x => x.id === id); r[id] = p && { s: p.status, c: +p.contract || 0, act: (p.activity || []).length }; }); return r; });
  ok(st.PRJAS4.s === 'bidding', '2 a pre-bid meeting and an estimate appointment are not work: still Bidding', st.PRJAS4);
  ok(st.PRJAS5.s === 'active', '2 never backward: an active job with an estimate stays Active', st.PRJAS5);
  ok(st.PRJAS6.s === 'completed', '2 never backward: a completed job with a signed estimate stays Completed', st.PRJAS6);
  ok(st.PRJAS7.s === 'lost' && st.PRJAS7.c === 0 && st.PRJAS7.act === 0, '2 lost: untouched (signed estimate and work on it)', st.PRJAS7);
  ok(st.QB_1700000000000_asqb.s === 'bidding' && st.QB_1700000000000_asqb.act === 0, '2 QB_ import: untouched', [st.QB_1700000000000_asqb, await hist(A, 'QB_1700000000000_asqb')]);
  ok(st.PRJAS8.s === 'bidding' && st.PRJAS8.act === 0, '2 data entry (p.dataEntry): untouched', [st.PRJAS8, await hist(A, 'PRJAS8')]);
  ok(st.PRJAS9.s === 'bidding' && st.PRJAS9.c === 0 && st.PRJAS9.act === 0, '2 importedHistory: untouched', st.PRJAS9);
  const plans = await A.ev(() => ['PRJAS1', 'PRJAS2', 'PRJAS3', 'PRJAS5', 'PRJAS6', 'PRJAS7', 'PRJAS8'].map(id => window._gcAutoStage.plan(id)));
  ok(plans.every(x => !x), '2 nothing left to do (a second run changes nothing)', plans);

  /* 4: the estimate lookup, the price, the warning, Contracted */
  console.log('4. the job page and the money');
  const pr = await A.ev(() => { const r = {}; ['PRJASK1', 'PRJASK2', 'PRJASK3', 'PRJASS1', 'PRJAS2'].forEach(id => { const p = window._crm.projects.find(x => x.id === id); const b = window._gcJobBid(p); r[id] = { price: window._gcAutoStage.price(p), counts: window._gcCountsAsContract(p), acct: window._gcAcctContract(p), bid: b && b.amount, list: (window._gcEstJobList(id, window._crm.estimates || []) || []).map(e => e.id) }; }); return r; });
  ok(pr.PRJASK1.price.amount === 3300 && pr.PRJASK1.price.kind === 'estimate' && !pr.PRJASK1.counts && pr.PRJASK1.acct === 0, '4 Demo Laundry: price $3,300 (entered when made) — not a signed contract, not counted', pr.PRJASK1);
  ok(pr.PRJASK2.bid === 4800 && pr.PRJASK2.list.indexOf('EASK2') >= 0 && pr.PRJASK2.price.amount === 4800 && !pr.PRJASK2.counts, '4 the estimate the job names (its own pid empty) is found: $4,800, in the job\'s Estimates list', pr.PRJASK2);
  ok(pr.PRJASK3.bid === 2750 && pr.PRJASK3.list.indexOf('EASK3') >= 0 && !pr.PRJASK3.counts, '4 the lead\'s estimate carries over to the job: $2,750', pr.PRJASK3);
  ok(pr.PRJASS1.counts && pr.PRJASS1.acct === 9000, '4 a signed job is counted: $9,000', pr.PRJASS1);
  ok(pr.PRJAS2.counts && pr.PRJAS2.acct === 12000, '4 approved with a signed estimate: counted $12,000', pr.PRJAS2);
  const yr = new Date().getFullYear();
  const ct = await A.ev(yr => { const rows = window._gcDashMoney.contractedRows(window._crm.projects, yr); const ids = rows.map(r => r.id); return { ids, ass1: rows.filter(r => r.id === 'PRJASS1').map(r => r.amount), as2: rows.filter(r => r.id === 'PRJAS2').map(r => r.amount), total: window._gcDashMoney.contracted(window._crm.projects, yr), backlog: window._gcDashMoney.backlogRows(window._crm.projects, yr).map(r => r.id) }; }, yr);
  ok(ct.ass1[0] === 9000 && ct.as2[0] === 12000, '4 Contracted counts the signed jobs (the signed estimate\'s amount)', ct);
  ok(!['PRJASK1', 'PRJASK2', 'PRJASK3', 'PRJAS1', 'PRJAS4'].some(id => ct.ids.indexOf(id) >= 0), '4 Contracted leaves out the active unsigned jobs and the pipeline', ct.ids);
  ok(ct.backlog.indexOf('PRJASS1') >= 0 && ct.backlog.indexOf('PRJASK1') < 0, '4 Backlog: the signed job in, the unsigned one out', ct.backlog);
  const req = createRequire(import.meta.url);
  const R = req(path.join(build, 'netlify/functions/_lib/contract-rule.js'));
  const live = await A.ev(() => ['PRJASK1', 'PRJASS1', 'PRJAS2', 'PRJAS3', 'PRJAS5'].map(id => window._crm.projects.find(x => x.id === id)));
  const srv = live.map(p => [p.id, R.countsAsContract(p), R.acctContract(p)]);
  ok(srv[0][1] === false && srv[1][1] === true && srv[1][2] === 9000 && srv[2][2] === 12000 && srv[3][1] && srv[4][1], '4 the server rule (contract-rule.js) answers the same', srv);

  /* the Projects list, then the job page from its row */
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 1, null, 30000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(800);
  const cell = await waitFor(A, () => { const c = document.querySelector('[data-gc-ca="PRJASK1"]'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : null; }, null, 30000);
  ok(!!cell && /Est\. \$3,300\.00/.test(cell) && /preliminary — not counted/.test(cell), '4 the Projects list: "Est. $3,300.00 preliminary — not counted" — the same price as the job page', cell);
  for (let k = 0; k < 5; k++) {   /* the job page (as the other job-page tests open it) */
    await A.ev(id => { window._gcOpenProject = { id }; window._setView('projects'); window._navToJob(id); }, 'PRJASK1');
    if (await waitFor(A, id => window._gcOpenProject && window._gcOpenProject.id === id && /← All Projects/.test((document.querySelector('main') || {}).innerText || ''), 'PRJASK1', 4000)) break;
  }
  const tiles = await waitFor(A, () => { const t = [...document.querySelectorAll('div')].filter(d => d.children.length >= 2 && d.firstElementChild && /^(Contract \/ Bid|Contract status|Profit)$/.test(d.firstElementChild.textContent)); return t.length >= 2 ? t.map(d => d.innerText.replace(/\s+/g, ' ').trim()) : null; }, null, 30000);
  ok(tiles && tiles.some(x => /Contract \/ Bid \$3,300\.00 from estimate/i.test(x)), '4 job page: Contract / Bid $3,300.00 — from estimate', tiles);
  ok(tiles && tiles.some(x => /⚠ No signed contract on file/.test(x)), '4 job page: "⚠ No signed contract on file"', tiles);
  ok(tiles && tiles.some(x => /^Profit —/i.test(x)), '4 job page: no profit on an amount that is not a contract', tiles);
  const fin = await A.ev(() => [...document.querySelectorAll('div')].filter(d => d.children.length === 2 && d.firstElementChild.tagName === 'SPAN' && /^(Contract|Profit)$/.test(d.firstElementChild.textContent)).map(d => d.innerText.replace(/\s+/g, ' ').trim()));
  ok(fin.some(x => /^Contract \$3,300\.00 \(from estimate — not signed\)$/.test(x)) && fin.some(x => /^Profit —$/.test(x)) && !fin.some(x => /\$0\.00/.test(x)), '4 job page Financial Summary: the price from the estimate (not signed), no "Contract $0.00" / profit', fin);
  if (process.env.AUTOSTAGE_SHOT) {
    const cdp = await A.page().context().newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await sleep(900);
    await A.ev(() => { const t = [...document.querySelectorAll('div')].find(d => d.firstElementChild && d.firstElementChild.textContent === 'Contract / Bid'); if (t) { t.scrollIntoView({ block: 'center' }); } });
    await sleep(600);
    await A.page().screenshot({ path: process.env.AUTOSTAGE_SHOT });
    console.log('  📷 ' + process.env.AUTOSTAGE_SHOT);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  }
  /* the Projects list says the same as the job page */
  const tk = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PRJASK2'); return window._gcJobMoneyTiles(p, { contract: 0, spent: 0, cos: 0, profit: 0, margin: '0' }, v => '$' + Number(v).toFixed(2), {}, true).map(t => t.l + '=' + (typeof t.v === 'string' || typeof t.v === 'number' ? t.v : '[el]') + (t.h ? ' (' + t.h + ')' : '')); });
  ok(tk.some(x => /^Contract \/ Bid=\$4800\.00 \(from estimate/.test(x)) && tk.some(x => /No signed contract on file/.test(x)), '4 the named estimate shows on its job page too', tk);

  /* 5: the change events */
  console.log('5. the change events');
  /* patch SIGNFIRST: only a signed job starts by itself */ await A.ev(() => window._gcxPatchJob('PRJAS4', { contractSignedAt: new Date().toISOString(), contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf' }, 'signed paper'));
  await A.ev(() => { const it = { id: 'SAS4w', pid: 'PRJAS4', type: 'work', title: 'Demo sub — gutters', vendor: 'Demo Gutter Sub', date: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), savedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const L = (window._crm.schedule || []).concat([it]); window._crm.schedule = L; try { if (window._setSchedule) window._setSchedule(L); } catch (e) {} window.idbSet('schedule', L); });
  const s4 = await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PRJAS4'); return p && p.status === 'active' ? p : null; }, null, 30000);
  ok(s4 && s4.status === 'active' && (s4.statusLog || []).some(l => l.by === 'auto' && /work is scheduled: Demo sub/.test(l.why)), '5 a schedule save (sub work days) → Active at once', s4 && s4.statusLog);
  ok(s4 && /^\d{4}-\d\d-\d\d$/.test(s4.startDate || ''), '5 the start date comes from the scheduled work', s4 && s4.startDate);
  await A.ev(() => { const e = { id: 'EAS10', pid: 'PRJAS10', name: 'Demo estimate EAS10', num: 'S10', status: 'Draft', lines: [{ id: 'l1', desc: 'Demo', qty: 1, cost: 700, charge: 1000 }], totalCost: 700, totalCharge: 1000, savedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const L = (window._crm.estimates || []).concat([e]); window._crm.estimates = L; try { if (window._gcSetEstimates) window._gcSetEstimates(L); } catch (x) {} window.idbSet('estimates', L); });
  await sleep(4000);
  const s10d = await A.ev(() => (window._crm.projects.find(x => x.id === 'PRJAS10') || {}).status);
  ok(s10d === 'bidding', '5 a saved DRAFT estimate → still Bidding (ESTLOOP: Bidding until an estimate is posted)', s10d);
  await A.ev(() => { const at = new Date().toISOString(), seen = new Set(); [].concat(window._gcEST && window._gcEST.all ? window._gcEST.all() : [], window._gcEstimatesState || [], window._crm.estimates || []).forEach(e => { if (e && e.id === 'EAS10' && !seen.has(e)) { seen.add(e); Object.assign(e, { status: 'Sent', sentAt: at, updatedAt: at }); } });
    const L = (window._crm.estimates || []).slice(); window._crm.estimates = L; try { if (window._gcSetEstimates) window._gcSetEstimates(L); } catch (x) {} window.idbSet('estimates', L); });   /* the estimate is sent (every copy on the page) */
  const s10 = await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PRJAS10'); return p && p.status === 'estimating' ? p.status : null; }, null, 30000);
  ok(s10 === 'estimating', '5 the estimate posted → Estimating at once', s10 || await A.ev(() => { const w = window._gcAutoStage.why('PRJAS10'); const all = (window._gcEST && window._gcEST.all ? window._gcEST.all() : []).concat(window._gcEstimatesState || []).filter(e => e && e.id === 'EAS10').map(e => e.status); return { w, all }; }));

  /* 6 */
  ok(await A.ev(() => typeof window._gcStatusAuto.run === 'function' && /AutoStage/.test(String(window._gcStatusAuto.run))), '6 STATUSAUTO hands over: its run() is this rule');
  ok(A.dialogs.length === 0, '6 no pop-ups (alert / confirm)', A.dialogs);
  ok(!A.errs.length, '6 no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
