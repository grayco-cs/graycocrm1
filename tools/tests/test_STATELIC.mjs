// test_STATELIC.mjs <build-dir> [shots-dir] — patch STATELIC (owner 12/11: "when making estimate in CRM make sure we have the correct
// license number for the correct state we are doing work in and the auto 3.5% contractor tax for MS jobs"; "the template in CRM will have
// all 3" — every paper keeps TN / AR / MS, the job's state first).
//   A. node (statelic-core.js + netlify/functions/_lib/statetax.js): MS / TN / AR addresses, ZIP-only, "Ms." is not a state, the
//      license line (job state first, then the others), an override that disagrees, a state with no license (warning, nothing new
//      printed), an unknown state, the MS tax (3.5% on MS only) and the "only over $75,000" setting in both modes; the server lib agrees.
//   B. the page (offline harness, made-up jobs): the Estimate Builder opened for an MS job → MS + 3.5% in every line but man-hours,
//      the GrayCo proposal's header (Mississippi License #27769 first) and its tax line, the contract's "Mississippi Contractor's Tax
//      (3.5%), included in the contract price", the change order's tax row; a TN job → TN license, no MS tax; AR → AR license; a ZIP-only
//      address → MS; an override → "⚠ Job address is in TN"; an AL job → "No license on file" for staff, the paper keeps the three; an
//      unknown address → "Job state unknown" chips; the $75,000 setting both ways; ⚙ Licenses by state panel; no dialogs, no page errors.
// Usage: node tools/tests/test_STATELIC.mjs . [shots dir]   (GC_HARNESS = harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ══ A. the rules ══════════════════════════════════════════════════════════════════════════════════ */
console.log('A. statelic-core.js / _lib/statetax.js');
const C = require(path.join(BUILD, 'statelic-core.js'));
const ST = require(path.join(BUILD, 'netlify/functions/_lib/statetax.js'));
const MS_ADDR = '12 Demo Ln, Southaven, MS 38671', TN_ADDR = '4 Demo Rd, Bartlett, TN 38135', AR_ADDR = '9 Demo Ave, West Memphis, AR 72301';
ok(C.stateOfJob({ address: MS_ADDR }).state === 'MS' && C.stateOfJob({ address: TN_ADDR }).state === 'TN' && C.stateOfJob({ address: AR_ADDR }).state === 'AR', 'MS / TN / AR job addresses → their states');
ok(C.stateOfJob({ address: '500 Demo Dr 38654' }).state === 'MS' && C.stateOfJob({ address: '500 Demo Dr 38654' }).source === 'zip', 'ZIP only (38654) → MS, from the ZIP');
ok(C.stateOfJob({ address: '1 Demo St', zip: '72401' }).state === 'AR' && C.stateOfJob({ address: '1 Demo St', zip: '38117' }).state === 'TN', 'a separate ZIP field → AR / TN');
ok(C.stateOfJob({ address: '1 Demo St', state: 'Mississippi' }).state === 'MS' && C.stateOfJob({ address: '1 Demo St', state: 'open' }).state === '', 'a state field (name) counts; a field that is not a state does not');
ok(C.stateOfJob({ address: 'Ms. Demo house, 77 Pine' }).state === '' && C.stateOfJob({ address: '15 Demo Way' }).state === '' && C.stateOfJob({ address: '12345 Demo Hwy' }).state === '', '"Ms." / no state / a street number are not states → unknown (no silent TN)');
ok(C.stateOfJob({ address: '1 Mississippi Blvd, Memphis' }).state === 'TN', '"Mississippi Blvd, Memphis" is Tennessee');
const Lms = C.lineFor({ address: MS_ADDR }), Ltn = C.lineFor({ address: TN_ADDR }), Lar = C.lineFor({ address: AR_ADDR });
ok(Lms.text === 'Mississippi License #27769 · TN #85034 BCB · AR #0486990627' && /<b[^>]*>Mississippi License #27769<\/b>/.test(Lms.html) && !Lms.warning, 'MS job: "Mississippi License #27769" first (bold), then TN and AR', Lms.text);
ok(Ltn.text === 'Tennessee License #85034 BCB · AR #0486990627 · MS #27769' && !Ltn.warning, 'TN job: Tennessee License #85034 BCB first', Ltn.text);
ok(Lar.text === 'Arkansas License #0486990627 · TN #85034 BCB · MS #27769', 'AR job: Arkansas License #0486990627 first', Lar.text);
const OLD = '<div>TN License #85034 BCB · AR License #0486990627 · MS License #27769 · grayco-cs.com</div>';
const rw = C.rewrite(OLD, { address: MS_ADDR });
ok(/^<div><span data-gc-statelic="MS"><b[^>]*>Mississippi License #27769<\/b> · TN #85034 BCB · AR #0486990627<\/span> · grayco-cs\.com<\/div>$/.test(rw) && C.rewrite(rw, { address: MS_ADDR }) === rw, 'rewrite: the printed line becomes the MS-first line; running it again changes nothing', rw);
ok(C.rewrite('Sub license: TN #123456 · MS #22222', { address: MS_ADDR }) === 'Sub license: TN #123456 · MS #22222', 'rewrite leaves a sub’s own licenses alone');
ok(C.mismatch({ address: TN_ADDR }, 'MS') === '⚠ Job address is in TN (Tennessee)' && C.mismatch({ address: TN_ADDR }, 'TN') === '', 'override MS on a TN address → "⚠ Job address is in TN"; agreeing override → no warning');
const Lal = C.lineFor({ address: '7 Demo Ct, Huntsville, AL 35801' });
ok(!Lal.hasLicense && Lal.warning === 'No license on file for Alabama — check before bidding' && Lal.text === 'TN #85034 BCB · AR #0486990627 · MS #27769' && !/Alabama License/.test(Lal.html), 'AL job: no license → staff warning; the paper keeps the three, no Alabama number printed', Lal);
ok(C.rewrite(OLD, { address: '7 Demo Ct, Huntsville, AL 35801' }) === OLD, 'AL job: the printed line is left as it is');
const Lunk = C.lineFor({ address: '15 Demo Way' });
ok(!Lunk.hasLicense && Lunk.level === 'unknown' && /Job state unknown/.test(Lunk.warning), 'unknown state → "Job state unknown" warning, nothing new printed');
const Lmit = C.lineFor({ address: MS_ADDR }, { company: 'mitigation' });
ok(!Lmit.hasLicense && /No license on file for Mississippi \(mitigation\)/.test(Lmit.warning) && Lmit.text === '' && C.rewrite(OLD, { address: MS_ADDR }, { company: 'mitigation' }) === OLD, 'Mitigation starts with no licenses (never invented) → warning, no rewrite');
const T2 = C.normTable({ companies: { mitigation: [{ state: 'MS', number: 'M-1', cls: '', board: 'x' }] } });
ok(C.lineFor({ address: MS_ADDR }, { company: 'mitigation', table: T2 }).text === 'Mississippi License #M-1' && C.rowsFor('construction', T2).length === 3, 'an admin-entered Mitigation row prints for its jobs; Construction keeps its three');
ok(C.lineFor('MS', { today: '2027-02-01', table: C.normTable({ companies: { construction: [{ state: 'MS', number: '27769', expires: '2027-01-31' }] } }) }).level === 'expired', 'an expired license → staff warning');
/* the MS tax */
const t1 = C.msTax({ address: MS_ADDR }), t2 = C.msTax({ address: TN_ADDR }), t3 = C.msTax({ address: AR_ADDR }), t4 = C.msTax({ address: '15 Demo Way' });
ok(t1.applies && t1.msPct === 3.5 && !t2.applies && t2.msPct === 0 && !t3.applies && !t4.applies && t4.state === '', 'MS tax: MS 3.5%; TN / AR / unknown 0%');
ok(C.msTax('MS', { mode: 'all', amount: 20000 }).applies && C.msTax('MS', { mode: 'all', amount: 200000 }).applies, 'setting "every MS job" (default): $20k and $200k both carry it');
ok(!C.msTax('MS', { mode: 'over75k', amount: 75000 }).applies && !C.msTax('MS', { mode: 'over75k', amount: 20000 }).applies && C.msTax('MS', { mode: 'over75k', amount: 75000.01 }).applies && C.msTax('MS', { mode: 'over75k' }).applies, 'setting "only over $75,000": $20k / $75k none, $75,000.01 yes, amount unknown → kept on');
ok(!C.msTax('TN', { mode: 'over75k', amount: 200000 }).applies, 'a TN job never gets it, in either mode');
const sF = C.settingsFor({ msContractorTax: 3.5, jobState: 'TN' }, { address: MS_ADDR }), sU = C.settingsFor({ jobState: 'TN' }, { address: '15 Demo Way' }), sW = C.settingsFor({ jobState: '' }, { address: MS_ADDR }, { mode: 'over75k', amount: 10000 });
ok(sF.jobState === 'MS' && sF.msTaxWaived === false && sU.jobState === '' && sU.jobStateUnknown === true && sW.jobState === 'MS' && sW.msTaxWaived === true, 'settingsFor: a stale TN becomes MS from the address; unknown → "" (flagged); over75k under the line → waived');
/* follow-up: the third mode, "non-residential contracts over $10,000" (residential = _lib/bidkinds.js isResidential) */
const BK = require(path.join(BUILD, 'netlify/functions/_lib/bidkinds.js'));
ok(['residential', 'Insurance', 'commercial', '', 'Residential '].every(t => C.isResidential({ projectType: t }) === BK.isResidential({ projectType: t })), 'isResidential = _lib/bidkinds.js isResidential (residential / insurance)');
const MSC = { address: MS_ADDR, type: 'Commercial' }, MSR = { address: MS_ADDR, projectType: 'residential' }, MSI = { address: MS_ADDR, type: 'Insurance' };
ok(C.msTax(MSC, { mode: 'nonres10k', amount: 50000 }).applies && !C.msTax(MSR, { mode: 'nonres10k', amount: 50000 }).applies && !C.msTax(MSI, { mode: 'nonres10k', amount: 500000 }).applies
  && !C.msTax(MSC, { mode: 'nonres10k', amount: 10000 }).applies && C.msTax(MSC, { mode: 'nonres10k', amount: 10000.01 }).applies && C.msTax(MSC, { mode: 'nonres10k' }).applies && !C.msTax({ address: TN_ADDR, type: 'Commercial' }, { mode: 'nonres10k', amount: 90000 }).applies,
  'mode "non-residential over $10,000": commercial $50k yes; residential / insurance none; $10,000 none, $10,000.01 yes; TN never');
ok(C.msTax(MSR, { mode: 'all', amount: 50000 }).applies && C.normTable({ msTaxMode: 'nonres10k', companies: {} }).msTaxMode === 'nonres10k' && C.normTable({ msTaxMode: 'bogus', companies: {} }).msTaxMode === 'all', 'default "every MS job" still taxes a residential MS job; the mode saves; an unknown mode reads as the default');
ok(C.settingsFor({ jobState: 'TN' }, MSR, { mode: 'nonres10k', amount: 50000 }).msTaxWaived === true && C.settingsFor({}, MSC, { mode: 'nonres10k', amount: 50000 }).msTaxWaived === false && ST.forJob(MSR, { table: { msTaxMode: 'nonres10k', companies: {} }, amount: 50000 }).applies === false, 'settingsFor / server forJob honour the third mode');
const nA = C.contractNote(MSC, { mode: 'all' }), n7 = C.contractNote(MSC, { mode: 'over75k', amount: 50000 }), nN = C.contractNote(MSC, { mode: 'nonres10k', amount: 50000 }), nR = C.contractNote(MSR, { mode: 'nonres10k', amount: 50000 });
ok(/on every Mississippi job/.test(nA.included) && /applies to this contract over \$75,000/.test(n7.included) && /\$75,000 or less/.test(n7.notApplied) && !n7.applies
  && /non-residential construction where the total contract price exceeds \$10,000/.test(nN.included) && nN.applies && !nR.applies && /residential or sub-\$10,000/.test(nR.notApplied), 'contract wording per mode (every MS job / over $75,000 / non-residential over $10,000)');
ok(C.includedIn(103500, 3.5) === 3500, 'included tax in $103,500 at 3.5% = $3,500');
/* the server lib */
const sv = ST.forJob({ address: '500 Demo Dr 38654' }), sv2 = ST.forJob({ address: TN_ADDR }), sv3 = ST.forJob({ address: MS_ADDR }, { amount: 50000, table: { msTaxMode: 'over75k', companies: {} } });
ok(sv.state === 'MS' && sv.msPct === 3.5 && sv.applies === true && sv2.state === 'TN' && sv2.msPct === 0 && sv2.applies === false && sv3.applies === false && sv3.mode === 'over75k', 'server _lib/statetax.js forJob → { state, msPct, applies } — the same answers');
ok(ST.licenseLine({ address: MS_ADDR }).text === Lms.text && ST.KV_KEY === 'gc_state_licenses', 'server licenseLine = the page’s line; one gc_kv key');

/* ══ B. the page ═══════════════════════════════════════════════════════════════════════════════════ */
console.log('B. the page (offline harness)');
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep, ago = d => new Date(Date.now() - d * 864e5).toISOString();
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true }]);
const P = (id, name, address, extra) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, name, client: 'Demo Client ' + id, address, type: 'Commercial', pm: 'Wesley Johnson', status: 'Active', contract: 100000, createdAt: ago(10), updatedAt: ago(1) }, extra || {});
H.cset('projects', [P('PMS', 'Demo Southaven Office', MS_ADDR), P('PTN', 'Demo Bartlett Office', TN_ADDR), P('PAR', 'Demo West Memphis Shop', AR_ADDR),
  P('PZIP', 'Demo Zip Job', '500 Demo Dr 38654'), P('PMSR', 'Demo Hernando Home', '33 Demo Cv, Hernando, MS 38632', { type: 'Residential', contract: 50000 }), P('PAL', 'Demo Huntsville Job', '7 Demo Ct, Huntsville, AL 35801'), P('PUNK', 'Demo No-State Job', '15 Demo Way')]);
H.cset('leads', []); H.cset('estimates', []); H.cset('changeOrders', []);

/* the browser at device scale 2 for the pictures */
const A0 = await H.computer('probe', { build: BUILD }); const nc = A0.b.newContext.bind(A0.b); await A0.close();
A0.b.newContext = o => nc(Object.assign({}, o, { deviceScaleFactor: 2 }));
const A = await H.computer('admin', { build: BUILD, viewport: { width: 1400, height: 900 } });
const signed = await H.signIn(A, mail('u-wesley'), 30000);
await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 6 && window._gcStateLic && window._gcEST3 && window.gcEstBuilder), null, 90000);
ok(signed && await A.ev(() => !!(window._gcStateLic && window._gcMsTax && window.GCStateLic)), 'signed in; window._gcStateLic / _gcMsTax / GCStateLic loaded');
await A.ev(() => { window.gcEstBuilder.open(); });
await H.waitFor(A, () => { try { return !!document.getElementById('ej-address') && typeof settings !== 'undefined' && typeof lineBaseCost === 'function'; } catch (e) { return false; } }, null, 30000);
await sleep(1500);
const LINES = [{ id: 'a', desc: 'Demo framing sub', qty: 1, cost: 40000, type: 'sub', cat: 'Framing', mult: 'type' }, { id: 'b', desc: 'Demo hang labor', qty: 500, cost: 28, type: 'labor', cat: 'Drywall', mult: 'type' },
  { id: 'c', desc: 'Demo drywall sheets', qty: 500, cost: 20, type: 'material', cat: 'Drywall', mult: 'type' }, { id: 'd', desc: 'Demo finisher', qty: 40, cost: 44.44, type: 'mh', cat: 'Drywall', mult: 'type' }];
async function openFor(pid){
  await A.ev(id => window._gcEST3.newEst(id), pid);
  await H.waitFor(A, id => { try { var p = (window._crm.projects || []).find(x => x.id === id); return document.getElementById('ej-address').value && document.getElementById('ej-address').value.indexOf(p.address.split(',')[0]) === 0; } catch (e) { return false; } }, pid, 20000);
  await sleep(1600);
  return A.ev(L => { lines = JSON.parse(JSON.stringify(L)); try { openSlots[activeSlot].lines = [...lines]; } catch (e) {} renderLines(); renderSummary();
    var raw = l => (l.type === 'material' ? l.cost * l.qty * (1 + settings.tax / 100) : l.cost * l.qty);
    return { st: settings.jobState, hid: document.getElementById('ej-state').value, waived: !!settings.msTaxWaived, disp: document.getElementById('ej-state-display').innerText,
      ratio: lines.filter(l => l.type !== 'mh').map(l => lineBaseCost(l) / raw(l)), mh: lineBaseCost(lines[3]) / (40 * (settings.mhCost || 44.44)), total: lines.reduce((s, l) => s + lineCharge(l), 0) }; }, LINES);
}
/* the proposal / docs the page makes (captured, never opened or sent) */
const proposal = (pid) => A.ev(id => { var est = { id: 'T-' + id, name: 'Demo estimate', pid: id, address: document.getElementById('ej-address').value, settings: Object.assign({}, settings), msInLines: settings.jobState === 'MS' && !settings.msTaxWaived,
  lines: lines.map(l => Object.assign({}, l, { charge: lineCharge(l) })), totalCharge: lines.reduce((s, l) => s + lineCharge(l), 0) }; return window._gcBuildGrayCoProposal(est); }, pid);
await A.ev(() => { window.__docs = []; window._gcDocOverlay = h => window.__docs.push(h); window._gcOpenDocHTML = h => { window.__docs.push(Array.isArray(h) ? h.join('') : h); return true; }; window.open = () => null; });
const doc = (kind, pid) => A.ev(async a => { window.__docs = []; var p = (window._crm.projects || []).find(x => x.id === a[1]); if (a[0] === 'change_order') window._pendingCO = { amt: 10350, desc: 'Demo added wall', status: 'pending', date: '2026-12-11' }; await window.gcDocLib.generate(a[0], p, true); window._pendingCO = null; return window.__docs.join('\n'); }, [kind, pid]);

/* MS */
const ms = await openFor('PMS');
ok(ms.st === 'MS' && ms.hid === 'MS' && !ms.waived && /Mississippi — 3\.5% contractor tax added to all lines/.test(ms.disp) && /Mississippi License #27769/.test(ms.disp), 'MS job opened in the builder → state MS (from the job address), banner + "Mississippi License #27769"', ms);
ok(ms.ratio.every(r => Math.abs(r - 1.035) < 1e-9) && Math.abs(ms.mh - 1) < 1e-9, 'MS: 3.5% in every line’s cost (sub, labor, material); man-hours none', ms.ratio.concat([ms.mh]));
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); try { await A.ev(() => { var d = document.getElementById('ej-state-display'); if (d) d.scrollIntoView({ block: 'start' }); window.scrollBy(0, -140); }); await sleep(400); await A.page().screenshot({ path: path.join(SHOTS, '1_ms_estimate_builder.png') }); } catch (e) { console.log('  (shot 1: ' + e.message + ')'); } }
const pMS = await proposal('PMS');
ok(/data-gc-statelic="MS"><b[^>]*>Mississippi License #27769<\/b> · TN #85034 BCB · AR #0486990627/.test(pMS), 'MS proposal header: Mississippi License #27769 first, bold, then TN and AR');
ok(/Includes the Mississippi contractor’s tax \(3\.5%\): \$[\d,]+\.\d\d/.test(pMS) && !/Total with contractors tax/.test(pMS), 'MS proposal: the 3.5% shown once, included (no second charge)');
const cMS = await doc('contract', 'PMS');
ok(/Mississippi Contractor's Tax \(3\.5%\), included in the contract price/.test(cMS) && /data-gc-statelic="MS"><b[^>]*>Mississippi License #27769/.test(cMS), 'MS contract: "Mississippi Contractor’s Tax (3.5%), included in the contract price" + MS license first', cMS.length);
const coMS = await doc('change_order', 'PMS');
ok(/data-gc-co-ms="1"[\s\S]*Mississippi Contractor's Tax \(3\.5%\), included in the change order amount[\s\S]*\$350\.00/.test(coMS) && /Mississippi License #27769/.test(coMS), 'MS change order: the tax row ($350.00 of $10,350.00) + MS license first');
if (SHOTS) {
  try { const pg = await A.ctx.newPage(); await pg.setViewportSize({ width: 900, height: 1100 }); await pg.setContent(pMS, { waitUntil: 'domcontentloaded' }); await sleep(600);
    await pg.screenshot({ path: path.join(SHOTS, '2_ms_proposal_header.png'), clip: { x: 0, y: 0, width: 900, height: 330 } });
    const box = await pg.evaluate(() => { var e = document.querySelector('[data-gc-totals]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); var r = e.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top - 60), w: 900, h: r.height + 120 }; });
    if (box) await pg.screenshot({ path: path.join(SHOTS, '3_ms_proposal_tax_line.png'), clip: { x: box.x, y: box.y, width: box.w, height: Math.min(400, box.h) } });
    await pg.setContent(cMS, { waitUntil: 'domcontentloaded' }); await sleep(400);
    const cb = await pg.evaluate(() => { var e = [...document.querySelectorAll('.hdr')].find(x => /CONTRACTOR'S TAX/.test(x.textContent)); if (!e) return null; e.scrollIntoView({ block: 'center' }); var r = e.getBoundingClientRect(); return { y: Math.max(0, r.top - 20), h: 170 }; });
    if (cb) await pg.screenshot({ path: path.join(SHOTS, '4_ms_contract_tax_line.png'), clip: { x: 0, y: cb.y, width: 900, height: cb.h } });
    await pg.close(); } catch (e) { console.log('  (proposal shots: ' + e.message + ')'); }
}
/* TN */
const tn = await openFor('PTN');
ok(tn.st === 'TN' && !/contractor tax added/.test(tn.disp) && /Tennessee License #85034 BCB/.test(tn.disp) && tn.ratio.every(r => Math.abs(r - 1) < 1e-9), 'TN job → TN, no MS tax in any line, "Tennessee License #85034 BCB"', tn);
const pTN = await proposal('PTN'), cTN = await doc('contract', 'PTN');
ok(/data-gc-statelic="TN"><b[^>]*>Tennessee License #85034 BCB<\/b> · AR #0486990627 · MS #27769/.test(pTN) && !/Mississippi contractor/i.test(pTN), 'TN proposal: Tennessee first, no MS tax line');
ok(!/Mississippi Contractor's Tax/.test(cTN) && /Tennessee License #85034 BCB/.test(cTN), 'TN contract: no MS tax, Tennessee license first');
/* override → mismatch */
const ov = await A.ev(() => { window._gcStateLic.builder.pick('MS'); return { st: settings.jobState, disp: document.getElementById('ej-state-display').innerText, ratio: lineBaseCost(lines[0]) / lines[0].cost }; });
ok(ov.st === 'MS' && /⚠ Job address is in TN \(Tennessee\)/.test(ov.disp) && Math.abs(ov.ratio - 1.035) < 1e-9, 'override to MS on the TN job → MS math + "⚠ Job address is in TN"', ov);
if (SHOTS) { try { await A.page().screenshot({ path: path.join(SHOTS, '5_override_mismatch.png') }); } catch (e) {} }
const back = await A.ev(() => { window._gcStateLic.builder.pick(''); return { st: settings.jobState, disp: document.getElementById('ej-state-display').innerText }; });
ok(back.st === 'TN' && !/Job address is in/.test(back.disp), '"Use TN" / Auto → back to the job’s state');
/* AR */
const ar = await openFor('PAR'), pAR = await proposal('PAR');
ok(ar.st === 'AR' && /Arkansas License #0486990627/.test(ar.disp) && /data-gc-statelic="AR"><b[^>]*>Arkansas License #0486990627<\/b> · TN #85034 BCB · MS #27769/.test(pAR) && ar.ratio.every(r => Math.abs(r - 1) < 1e-9), 'AR job → AR license first, no MS tax', ar.disp);
/* ZIP only */
const zp = await openFor('PZIP');
ok(zp.st === 'MS' && /\(ZIP\)/.test(zp.disp) && zp.ratio.every(r => Math.abs(r - 1.035) < 1e-9), 'ZIP-only address (38654) → MS from the ZIP, 3.5% on', zp.disp);
/* no license (AL) */
const al = await openFor('PAL');
const warnBox = await A.ev(() => { var b = document.getElementById('gc-statelic-warn'); return b && b.style.display !== 'none' ? b.innerText : ''; });
ok(al.st === 'AL' && /No license on file for Alabama — check before bidding/.test(al.disp) && /No license on file for Alabama/.test(warnBox) && /Staff only/.test(warnBox), 'AL job → staff-only "No license on file for Alabama — check before bidding"', { disp: al.disp, warnBox });
const cAL = await doc('contract', 'PAL'), pAL = await proposal('PAL');
ok(!/Alabama License|AL #|No license on file/.test(cAL + pAL) && /TN #85034 BCB · AR #0486990627 · MS #27769/.test(pAL), 'AL papers: no Alabama number, no warning text printed; the three licenses stay');
/* unknown */
const un = await openFor('PUNK');
ok(un.st === '' && un.hid === '' && /Job state unknown — pick the state the work is in/.test(un.disp) && await A.ev(() => document.querySelectorAll('#ej-state-display [data-gcsl-pick]').length >= 3) && un.ratio.every(r => Math.abs(r - 1) < 1e-9), 'unknown address → no silent TN: "Job state unknown" + TN / MS / AR chips', un);
const picked = await A.ev(() => { document.querySelector('#ej-state-display [data-gcsl-pick="MS"]').click(); return { st: settings.jobState, disp: document.getElementById('ej-state-display').innerText }; });
ok(picked.st === 'MS' && /contractor tax added/.test(picked.disp), 'a chip picks the state (MS → tax on)');
/* the $75,000 setting */
const saveMode = m => A.ev(async mm => { var t = JSON.parse(JSON.stringify(window._gcStateLic.table())); t.msTaxMode = mm; return window._gcStateLic.save(t); }, m);
const sv1 = await saveMode('over75k');
await openFor('PMS');
const small = await A.ev(() => { lines[0].cost = 5000; renderLines(); renderSummary(); return { waived: !!settings.msTaxWaived, total: lines.reduce((s, l) => s + lineCharge(l), 0), ratio: lines.filter(l => l.type !== 'mh').map(l => lineBaseCost(l) / (l.type === 'material' ? l.cost * l.qty * (1 + settings.tax / 100) : l.cost * l.qty)), disp: document.getElementById('ej-state-display').innerText }; });   /* about $42k of work */
const big = await A.ev(() => { lines[0].cost = 90000; renderLines(); renderSummary(); return { waived: !!settings.msTaxWaived, ratio: lineBaseCost(lines[0]) / lines[0].cost, disp: document.getElementById('ej-state-display').innerText }; });
ok(sv1 && sv1.ok !== undefined && small.waived && small.ratio.every(r => Math.abs(r - 1) < 1e-9) && /under \$75,000/.test(small.disp) && !big.waived && Math.abs(big.ratio - 1.035) < 1e-9, 'setting "only over $75,000": a ~$42k MS estimate → no tax; raised over $75k → 3.5% back on', { small, big });
const pSmall = await A.ev(() => { lines[0].cost = 5000; renderLines(); renderSummary(); var est = { id: 'T-s', name: 'Demo', pid: 'PMS', address: document.getElementById('ej-address').value, settings: Object.assign({}, settings), msInLines: settings.jobState === 'MS' && !settings.msTaxWaived, lines: lines.map(l => Object.assign({}, l, { charge: lineCharge(l) })), totalCharge: lines.reduce((s, l) => s + lineCharge(l), 0) }; return window._gcBuildGrayCoProposal(est); });
ok(!/Mississippi contractor/i.test(pSmall), 'over75k mode, ~$42k: the proposal carries no MS tax line either');
/* the third mode */
const svN = await saveMode('nonres10k');
const resi = await openFor('PMSR'); const cRes = await doc('contract', 'PMSR');
const com = await openFor('PMS'); const cCom = await doc('contract', 'PMS');
ok(svN && resi.st === 'MS' && resi.waived && resi.ratio.every(r => Math.abs(r - 1) < 1e-9) && /residential Mississippi job/.test(resi.disp), 'mode "non-residential over $10,000": residential MS job → no tax in the lines, the box says why', resi.disp);
ok(!/Mississippi Contractor's Tax \(3\.5%\), included/.test(cRes) && /This is a residential or sub-\$10,000 Mississippi project/.test(cRes), 'residential MS contract in that mode: no tax line, the residential wording');
ok(!com.waived && com.ratio.every(r => Math.abs(r - 1.035) < 1e-9) && /Mississippi Contractor's Tax \(3\.5%\), included in the contract price/.test(cCom) && /non-residential construction where the total contract price exceeds \$10,000/.test(cCom), 'commercial MS job in that mode: 3.5% on, contract cites the $10,000 non-residential rule');
const r7 = await saveMode('over75k'); const c7 = await doc('contract', 'PMS');
ok(r7 && /applies to this contract over \$75,000/.test(c7), 'mode over $75,000: the $100k contract’s wording follows ("applies to this contract over $75,000")');
await saveMode('all');
const cAll = await doc('contract', 'PMSR');
ok(/on every Mississippi job/.test(cAll) && /Mississippi Contractor's Tax \(3\.5%\), included in the contract price/.test(cAll), 'default "every MS job": the residential MS contract carries the tax with the every-job wording');
const allAgain = await openFor('PMS');
ok(!allAgain.waived && allAgain.ratio.every(r => Math.abs(r - 1.035) < 1e-9), 'back to "every MS job" (default): an MS estimate carries 3.5% again');
ok(H.cget('gc_state_licenses') && H.cget('gc_state_licenses').msTaxMode === 'all' && H.cget('gc_state_licenses').companies.construction.length === 3, 'the setting is saved in gc_kv gc_state_licenses (the offline harness’s cloud)');
/* _gcMsTax for the other estimators */
const api = await A.ev(() => { var p = (window._crm.projects || []).find(x => x.id === 'PZIP'); return { f: window._gcMsTax.forJob(p), s: window._gcMsTax.settingsFor({ jobState: 'TN', msContractorTax: 3.5 }, p) }; });
ok(api.f.state === 'MS' && api.f.msPct === 3.5 && api.f.applies && api.s.jobState === 'MS', 'window._gcMsTax.forJob(job) / settingsFor() for PlanBuilder, plans-to-bid drafts, 3D estimates');
/* ⚙ Licenses by state */
await A.ev(() => window._gcStateLic.openSettings()); await sleep(800);
const panel = await A.ev(() => { var h = document.querySelector('[data-gcsl-settings]'); return h ? { t: h.innerText, inputs: h.querySelectorAll('input[data-gcsl-f="number"]').length, save: !!h.querySelector('[data-gcsl-save]') } : null; });
ok(panel && panel.inputs === 3 && /27769/.test(await A.ev(() => [...document.querySelectorAll('[data-gcsl-settings] input[data-gcsl-f="number"]')].map(i => i.value).join(','))) && /GrayCo Mitigation[\s\S]*No licenses entered yet[\s\S]*GrayCo Environmental[\s\S]*No licenses entered yet/.test(panel.t) && /only to contracts over \$75,000/.test(panel.t) && panel.save, '⚙ Licenses by state: GrayCo’s three, Mitigation / Environmental empty, the MS tax setting, Save (admin)', panel && panel.t.slice(0, 300));
if (SHOTS) { try { await A.page().screenshot({ path: path.join(SHOTS, '6_license_settings.png'), fullPage: false }); } catch (e) {} }
ok(!A.dialogs.length, 'no alert / confirm / prompt', A.dialogs);
const blockSrc = fs.readFileSync(path.join(BUILD, 'tools/statelic_block.js'), 'utf8') + fs.readFileSync(path.join(BUILD, 'statelic-core.js'), 'utf8');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(blockSrc.replace(/\/\*[\s\S]*?\*\//g, '')) && await A.ev(() => { var b = document.getElementById('gc-statelic-warn'); return !!b && b.tagName === 'DIV' && b.getAttribute('role') === 'status'; }), 'the staff notice is an in-page banner (div#gc-statelic-warn, role=status); no alert / confirm / prompt in the code');
const errs = A.errs.filter(e => !/ResizeObserver|Script error|net::|Failed to fetch|Load failed/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await A.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
