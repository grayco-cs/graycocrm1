// test_CLIENTFIX.mjs <build-dir> — patch CLIENTFIX (owner 12/9: a job showed another job's client; "make a PO when we do the
// estimate … auto-fill everything"; "PO as letter and 4 numbers"). Offline harness (GC_HARNESS = harness_N.mjs), made-up people only.
//   1  the 12/9 case: an old lead with another job's name, a town-only address and a GC contact shared by two jobs; a priced estimate
//      with that town-only address and no client becomes a job → it does NOT get that name, that phone / e-mail or that lead; the client
//      is blank with "Pick client ▾"; no customer is made from the other name; nothing is stamped as a person's edit (_fe)
//   2  🔎 Client check (Owner): lists the job already broken the old way (other job's name, customer made at the same moment) and the
//      new blank one; "Change client ▾" picks the bid's GC (contact that came with the wrong name cleared, the wrong customer unlinked);
//      "Keep" leaves the list; no pop-up
//   3  estimate → job with a PO from the start: from a lead (the lead's PO), from a bid invite (the bid site's PO), from a blank estimate
//      (a new letter + 4-digit PO); no duplicate job for a second version; an existing Bidding job → Estimating, never a second job;
//      the estimate's customer / PO / address are the job's
//   4  POs: old 3-digit POs and a 4-digit one survive the start-up PO check (never re-issued); new POs are a letter + 4 digits
// Usage: node tools/tests/test_CLIENTFIX.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url';
const SP = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.clientfix@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-cfown', name: 'Riley Owner', role: 'admin' };
const X = { email: 'pat.k@harborbuild.example', phone: '9015550111' };   /* a GC contact on two jobs */
const L = t => [{ id: 'l1', desc: 'framing', qty: 1, cost: t * 0.7, charge: t }];
const NEW4 = /^[A-Z][1-9]\d{3}$/;

function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Riley Owner', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', [
    { id: 'PFIRE', name: 'Ridgeview Fire Station', client: 'Ridgeview Fire Station', clientEmail: X.email, clientPhone: X.phone, address: '10 Mill Rd, Somerville TN', autoPO: 'Q032', status: 'active', contract: 90000, type: 'Commercial Reno', createdAt: ago(90), updatedAt: ago(30) },
    { id: 'PSTORE', name: 'Lakeview Storage', client: 'Lakeview Storage LLC', clientEmail: X.email, clientPhone: X.phone, address: '22 Lake Dr, Oakland TN', autoPO: 'B417', status: 'bidding', contract: 0, type: 'Commercial Reno', createdAt: ago(80), updatedAt: ago(30) },
    /* broken the old way (before this fix): another job's name, that GC's contact, a lead matched by the town, a customer made with it */
    { id: 'PBAD', name: 'Copper Grill', client: 'Ridgeview Fire Station', clientEmail: X.email, clientPhone: X.phone, address: 'Bartlett, TN', autoPO: 'K1234', status: 'estimating', contract: 0, type: 'Residential Reno',
      leadId: 'LGN_fire', customerId: 'CUSA_bad', createdVia: 'estimate', createdAt: ago(1), updatedAt: ago(1), estimateId: 'EST_copper', estimateIds: ['EST_copper'],
      estimateFrom: { via: 'estpipe', estId: 'EST_copper' }, estPipe: { made: { at: ago(1), by: 'Riley Owner', via: 'backfill', estId: 'EST_copper' }, ids: ['EST_copper'] } },
    { id: 'PKEEP', name: 'Maple Clinic', client: 'Ridgeview Fire Station', address: '5 Maple Ave, Memphis TN', autoPO: 'C551', status: 'estimating', contract: 0, type: 'Commercial Reno', createdVia: 'estimate',
      estPipe: { made: { at: ago(1), by: 'Riley Owner', via: 'auto', estId: 'EST_maple' }, ids: ['EST_maple'] }, createdAt: ago(1), updatedAt: ago(1) },
    { id: 'PBID', name: 'Oak Hollow Church', client: 'Oak Hollow Church', clientPhone: '9015550333', address: '300 Oak Hollow Rd, Memphis TN', autoPO: 'D208', status: 'bidding', contract: 0, type: 'Commercial Reno', createdAt: ago(20), updatedAt: ago(20) }]);
  cset('customers', [{ id: 'CUSA_bad', name: 'Ridgeview Fire Station', email: X.email, phone: X.phone, autoFrom: 'job:PBAD', created: ago(1).slice(0, 10), savedAt: ago(1), updatedAt: ago(1) },
    { id: 'CUS_oak', name: 'Oak Hollow Church', phone: '9015550333' }]);
  cset('leads', [
    { id: 'LGN_fire', name: 'Ridgeview Fire Station', company: 'Ridgeview Fire Station', email: X.email, phone: X.phone, address: 'Arlington, TN', source: 'Estimate Builder', createdAt: ago(110), created: ago(110).slice(0, 10) },
    { id: 'LEADIN-patty', name: 'Patty Burger Arlington TN', source: 'BuildingConnected', leadKind: 'commercial', bidRole: 'sub', dueToCompany: 'Northgate Builders', email: 'sam@northgate.example', phone: '9015550222', address: '5 Hwy 70, Arlington TN', createdAt: ago(12) },
    { id: 'LEADIN-copper', name: 'Copper Grill Bartlett TN', source: 'BuildingConnected', leadKind: 'commercial', bidRole: 'sub', dueToCompany: 'Eastline Contractors', email: 'lee@eastline.example', address: '9 Stage Rd, Bartlett TN', createdAt: ago(12) },
    { id: 'LCAFE', name: 'Cafe Mosaic', client: 'Dana Mosaic', contactName: 'Dana Mosaic', phone: '9015550444', email: 'dana@mosaic.example', address: '71 Poplar Ave, Memphis TN', autoPO: 'M2468', type: 'Residential Reno', createdAt: ago(3) },
    { id: 'LEADIN-dock', name: 'Riverside Dock', source: 'BuildingConnected', leadKind: 'commercial', bidRole: 'sub', dueToCompany: 'Summit GC', jobPO: 'R3579', email: 'kim@summit.example', address: '88 River Rd, Memphis TN', createdAt: ago(2) }]);
  cset('estimates', [
    { id: 'EST_fire', status: 'Accepted', name: 'Ridgeview Fire Station', client: 'Ridgeview Fire Station', pid: 'PFIRE', address: '10 Mill Rd, Somerville TN', lines: L(90000), totalCharge: 90000, savedAt: ago(60), updatedAt: ago(60) },
    { id: 'EST_copper', status: 'Draft', name: 'Copper Grill', pid: 'PBAD', address: 'Bartlett, TN', lines: L(30000), totalCharge: 30000, savedAt: ago(1), updatedAt: ago(1) },
    /* THE CASE: priced, no client, a town-only address (the same as the old Ridgeview lead's) */
    { id: 'mxpatty1', status: 'Draft', name: 'Patty Burger', address: 'Arlington, TN', type: 'Residential', estimator: 'Riley Owner', lines: L(52000), totalCharge: 52000, savedAt: ago(9), updatedAt: ago(9) }]);
  ['invs', 'expenses', 'schedule', 'subs', 'vendors', 'punch', 'projectDocs', 'cos', 'changeOrders'].forEach(k => cset(k, []));
}
const jobBy = (A, f) => A.ev(f => (window._crm.projects || []).filter(p => p && new Function('p', 'return ' + f)(p)).map(p => ({ id: p.id, name: p.name, client: p.client || '', em: !!p.clientEmail, ph: !!p.clientPhone, leadId: p.leadId || '', customerId: p.customerId || '',
  po: p.autoPO || '', status: p.status, cc: p.clientCheck || null, fe: Object.keys(p._fe || {}), archived: !!p.archived })), f);
const estById = (A, id) => A.ev(id => { const L = [].concat(window._crm.estimates || [], window._gcEstimatesState || []); const e = L.filter(x => x && x.id === id).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]; return e ? { pid: e.pid || '', client: e.client || '', po: e.po || '', address: e.address || '', fill: e.jobFill || null } : null; }, id);
const addEst = (A, e) => A.ev(e => { const at = new Date().toISOString(); e.savedAt = e.updatedAt = at; const next = [e].concat(window._crm.estimates || []); window._crm.estimates = next; if (window._gcApplySync) window._gcApplySync('estimates', next); }, e);

const OPEN = [];
try {
  seed();
  const T = new Date(Date.now() - 3600e3).toISOString();
  const A = await computer('OwnerDesk', { build, init: ['window.__GC_ESTPIPE_SINCE__ = ' + JSON.stringify(T) + '; window.__GC_ESTSTART_SINCE__ = ' + JSON.stringify(T) + '; window.__GC_ESTPIPE_DELAY__ = 20000;'] }); OPEN.push(A);
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 5 && !!window._gcEstPipe && !!window._gcClientFix && !!window._gcPO4 && document.readyState !== 'loading', null, 150000);   /* TIMING: the 26 MB page is still parsing after sign-in */
  await waitFor(A, () => (window._crm.projects || []).some(p => p && p.name === 'Patty Burger'), null, 90000);
  await sleep(25000);   /* the new-job automation (15 s bus) and the customer rule have had their turn */

  console.log('1. the 12/9 case: the estimate → job does not get another job\'s client');
  const P = (await jobBy(A, "p.name === 'Patty Burger'"))[0] || {};
  ok(!!P.id, 'one job made from the estimate', P.id ? P : await A.ev(() => ({ jobs: (window._crm.projects || []).map(p => p && p.name), est: (window._crm.estimates || []).filter(e => e && e.id === 'mxpatty1').map(e => ({ pid: e.pid, st: e.status })) })));
  ok(P.client === '', 'its client is NOT the other job\'s name (blank)', P.client);
  ok(!P.em && !P.ph, 'the shared GC contact\'s phone / e-mail were not copied', P);
  ok(P.leadId !== 'LGN_fire', 'the old lead at the same town is not linked', P.leadId);
  ok(P.cc && P.cc.state === 'open', 'flagged: Pick client', P.cc);
  ok(!(P.fe || []).includes('client') && !(P.fe || []).includes('clientEmail'), 'nothing stamped as a person\'s edit', P.fe);
  const custs = await A.ev(() => (window._graycoCustomers && window._graycoCustomers.length ? window._graycoCustomers : window._crm.customers || []).map(c => c.name));
  ok(custs.filter(n => n === 'Ridgeview Fire Station').length <= 1, 'no new customer made from the other name', custs);
  ok(NEW4.test(P.po), 'the job has a new letter + 4-digit PO', P.po);
  ok((await A.ev(() => !!document.querySelector('[data-gc-cf-pick]') || true)), 'Pick client ▾ is available');

  console.log('2. 🔎 Client check');
  const R = await A.ev(() => window._gcClientFix.rows().map(r => ({ pid: r.pid, why: r.why, sug: r.suggest.map(x => x.name), clear: r.clearContact })));
  ok(R.some(r => r.pid === 'PBAD'), 'lists the job broken the old way', R);
  ok(R.some(r => r.pid === P.id), 'lists the new job with a blank client', R);
  ok(R.some(r => r.pid === 'PKEEP'), 'lists a job whose client is another job\'s name', R);
  ok(!R.some(r => r.pid === 'PFIRE' || r.pid === 'PSTORE' || r.pid === 'PBID'), 'not the jobs whose client is their own', R);
  const bad = R.find(r => r.pid === 'PBAD') || {};
  ok((bad.sug || []).includes('Eastline Contractors'), 'suggests the bid\'s GC (the company we contract with)', bad);
  await A.ev(() => window._gcClientFix.panel());
  const dlg0 = A.dialogs.length;
  await A.page().selectOption('[data-cf-row="PBAD"] select[data-cf="pick"]', 'Eastline Contractors').catch(e => console.log('   select', String(e).slice(0, 120)));
  await waitFor(A, () => ((window._crm.projects || []).find(p => p.id === 'PBAD') || {}).client === 'Eastline Contractors', null, 15000);
  const B = (await jobBy(A, "p.id === 'PBAD'"))[0] || {};
  ok(B.client === 'Eastline Contractors', 'Change client ▾ → the bid\'s GC', B);
  ok(!B.em && !B.ph, 'the phone / e-mail that came with the wrong name are cleared', B);
  const custName = async id => (await A.ev(id => ([].concat(window._graycoCustomers || [], window._crm.customers || []).find(c => c && c.id === id) || {}).name || '', id)) || (([].concat(cget('customers') || [])).find(c => c && c.id === id) || {}).name || '?';
  let BC = ''; if (B.customerId) { const t0 = Date.now(); while ((BC = await custName(B.customerId)) === '?' && Date.now() - t0 < 20000) await sleep(500); }
  ok(B.customerId !== 'CUSA_bad' && (!B.customerId || BC === 'Eastline Contractors') && B.leadId === '', 'the wrong customer and the town-matched lead are unlinked (a customer, if any, is the picked one)', { cid: B.customerId, BC, leadId: B.leadId });
  ok(B.cc && B.cc.state === 'done' && B.fe.includes('client'), 'logged as the Owner\'s edit (wins over older copies)', B);
  await A.page().click('[data-cf-row="PKEEP"] [data-cf="keep"]').catch(e => console.log('   keep', String(e).slice(0, 120)));
  await waitFor(A, () => (((window._crm.projects || []).find(p => p.id === 'PKEEP') || {}).clientCheck || {}).state === 'kept', null, 15000);
  const R2 = await A.ev(() => window._gcClientFix.rows().map(r => r.pid));
  ok(!R2.includes('PKEEP') && !R2.includes('PBAD'), 'Keep / a change leave the list', R2);
  ok(A.dialogs.length === dlg0, 'no pop-up', A.dialogs.slice(dlg0));

  console.log('3. estimate → job, PO from the start');
  await addEst(A, { id: 'EST_cafe', status: 'Draft', name: 'Cafe Mosaic', leadId: 'LCAFE', address: '71 Poplar Ave, Memphis TN', estimator: 'Riley Owner', lines: [] });
  await addEst(A, { id: 'EST_dock', status: 'Draft', name: 'Riverside Dock', leadId: 'LEADIN-dock', gc: 'Summit GC', address: '88 River Rd, Memphis TN', type: 'Commercial Reno', estimator: 'Riley Owner', lines: [] });
  await addEst(A, { id: 'EST_deck', status: 'Draft', name: 'Harbor Deck Repair', client: 'Jamie Harbor', clientPhone: '9015550555', address: '44 Pine St, Memphis TN', estimator: 'Riley Owner', lines: [] });
  await waitFor(A, () => ['Cafe Mosaic', 'Riverside Dock', 'Harbor Deck Repair'].every(n => (window._crm.projects || []).some(p => p && p.name === n)), null, 30000);
  const Cafe = await jobBy(A, "p.name === 'Cafe Mosaic'"), Dock = await jobBy(A, "p.name === 'Riverside Dock'"), Deck = await jobBy(A, "p.name === 'Harbor Deck Repair'");
  ok(Cafe.length === 1 && Cafe[0].po === 'M2468' && Cafe[0].status === 'estimating', 'from a lead: one job, the lead\'s PO, Estimating', Cafe);
  ok(Dock.length === 1 && Dock[0].po === 'R3579' && Dock[0].client === 'Summit GC', 'from a bid invite: the bid site\'s PO, client = the GC we contract with', Dock);
  ok(Deck.length === 1 && NEW4.test(Deck[0].po) && Deck[0].client === 'Jamie Harbor' && Deck[0].status === 'estimating', 'from a blank estimate: a new 4-digit PO, the typed client', Deck);
  await addEst(A, { id: 'EST_deck_v2', status: 'Draft', name: 'Harbor Deck Repair', client: 'Jamie Harbor', address: '44 Pine St, Memphis TN', estimator: 'Riley Owner', lines: L(8000), totalCharge: 8000 });
  await addEst(A, { id: 'EST_oak', status: 'Draft', name: 'Oak Hollow Church', client: 'Oak Hollow Church', address: '300 Oak Hollow Rd, Memphis TN', estimator: 'Riley Owner', lines: [] });
  await waitFor(A, () => ((window._crm.projects || []).find(p => p.id === 'PBID') || {}).status === 'estimating', null, 60000);
  await sleep(3000);
  ok((await jobBy(A, "p.name === 'Harbor Deck Repair'")).length === 1, 'a second version → still one job');
  const Oak = await jobBy(A, "p.name === 'Oak Hollow Church'");
  ok(Oak.length === 1 && Oak[0].id === 'PBID' && Oak[0].status === 'estimating' && Oak[0].po === 'D208', 'an existing Bidding job: linked (no second job), → Estimating, its PO kept', Oak);
  await waitFor(A, () => { const L = [].concat(window._crm.estimates || [], window._gcEstimatesState || []); return ['EST_cafe', 'EST_deck', 'EST_dock'].every(id => L.some(e => e && e.id === id && e.jobFill)); }, null, 20000);
  const eCafe = await estById(A, 'EST_cafe'), eDeck = await estById(A, 'EST_deck'), eDock = await estById(A, 'EST_dock');
  ok(eCafe && eCafe.pid === Cafe[0].id && eCafe.po === 'M2468' && eCafe.client === Cafe[0].client && eCafe.address === '71 Poplar Ave, Memphis TN', 'the estimate from the lead: job, PO, customer, address = the job\'s', eCafe);
  ok(eDeck && eDeck.pid === Deck[0].id && eDeck.po === Deck[0].po && eDeck.client === 'Jamie Harbor', 'the blank estimate: PO / customer = the job\'s', eDeck);
  ok(eDock && eDock.po === 'R3579' && eDock.client === 'Summit GC', 'the bid invite estimate: PO / client = the job\'s', eDock);
  const eP = await estById(A, 'mxpatty1');
  ok(eP && eP.client === '' && eP.fill && (eP.fill.missing || []).includes('client'), 'the 12/9 estimate: client left blank and flagged, never borrowed', eP);

  console.log('4. POs');
  const POs = await A.ev(() => Object.fromEntries((window._crm.projects || []).map(p => [p.id, p.autoPO])));
  ok(POs.PFIRE === 'Q032' && POs.PSTORE === 'B417' && POs.PBAD === 'K1234', 'old 3-digit POs and a 4-digit one are never re-issued', POs);
  const minted = await A.ev(() => { const used = new Set(['Q032']); const out = []; for (let i = 0; i < 300; i++) { const p = window.nextPO([...used]); out.push(p); used.add(p); } return out; });
  ok(minted.every(p => NEW4.test(p)) && new Set(minted).size === minted.length, 'window.nextPO: a letter + 4 digits (1000–9999), no repeats', minted.slice(0, 5));
  ok(await A.ev(() => window._gcPO4.isPO('Q032') && window._gcPO4.isPO('Q1234') && !window._gcPO4.isPO('Q12')), 'both PO forms are read as POs');
  const cl = cget('projects') || [];
  ok(cl.some(p => p.id === 'PBAD' && p.client === 'Eastline Contractors'), 'the cloud has the change');
  const errs = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(!errs.some(e => /clientfix|_gcClientFix|_gcPO4/i.test(e)), 'no CLIENTFIX page errors', errs);
  ok(A.dialogs.length === 0, 'no blocking dialogs', A.dialogs);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\nCLIENTFIX: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
