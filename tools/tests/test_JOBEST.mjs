// test_JOBEST.mjs <build-dir> [shots-dir] — patch JOBEST (owner 12/15): the job page's 📐 Estimate on the phone → the job's estimates and
// signed contracts in their original form + ＋ New (new version / added estimate / change order). Offline harness, made-up people / jobs /
// numbers; nothing leaves this computer, nothing is sent to a customer.
//   0. node: the block is in index.html word for word (tools/jobest.js), no pop-ups / timers to the cloud / navy / model names
//   1. an admin on a phone: the job page's 📐 Estimate → the sheet: 2 estimates (signed with its stored PDF, a draft) + the uploaded
//      signed contract; name, version, status, date, total
//   2. the signed one opens the exact PDF that was sent; the draft opens its paper view read-only; the contract opens the file itself
//   3. ＋ New → New version of the signed estimate: a held draft v2 (linked), the original record unchanged
//   4. ＋ New → Added estimate: the 📐 New estimate form for this job; ＋ New → Change order: the job's change order form
//   5. role gates: an estimator gets it; a crew member does not (the tile's old door, no list); a job with nothing on file: the old door
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ACC = H.ACCOUNTS;
const ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), EST = 'sbiffle@grayco-cs.com', CREW = 'crew@grayco-cs.com';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const PDF_SENT = Buffer.from('%PDF-1.4\n% sent estimate base bid (made up)\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const PDF_SIGNED = Buffer.from('%PDF-1.4\n% signed contract upload (made up)\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const REF_SENT = 'sb:crm-files/' + sha(PDF_SENT) + '.pdf', REF_SIGNED = 'sb:crm-files/' + sha(PDF_SIGNED) + '.pdf';

console.log('0. node');
{
  const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const m = T.match(/<script id="gc-patch-jobest">\n([\s\S]*?)<\/script>/);
  const J = fs.readFileSync(path.join(ROOT, 'tools/jobest.js'), 'utf8');
  ok(!!m && m[1] === J, 'gc-patch-jobest = tools/jobest.js word for word');
  ok(T.indexOf('<script id="gc-patch-estpdf">') < T.indexOf('<script id="gc-patch-jobest">') && T.indexOf('<script id="gc-patch-jobest">') < T.indexOf('<script id="gc-patch-docopen">'), 'the block sits right after ESTPDF\'s');
  ok(/W\._gcJobEst && W\._gcJobEst\.want\(pid\)/.test(T) && /W\._gcJobEst && W\._gcJobEst\.want\(pid\)/.test(fs.readFileSync(path.join(ROOT, 'tools/fieldsimple.js'), 'utf8')), 'FIELDSIMPLE\'s 📐 Estimate button asks JOBEST first (index + tools/fieldsimple.js)');
  const code = J.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(code), 'no blocking pop-ups (alert / confirm / prompt)');
  ok(!/setInterval\s*\(|fetch\s*\(|_gcCloudGet|kvRead/.test(code), 'no repeating timers, nothing read from the cloud by itself');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(J), 'no model names');
  ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d/i.test(J), 'no navy');
  ok(!/\.(name|email)\s*===?\s*['"][A-Z]/.test(code), 'gated by role, never by a person\'s name');
}

function world(){
  H.resetCloud();
  H.storage.set('crm-files/' + sha(PDF_SENT) + '.pdf', { body: PDF_SENT, type: 'application/pdf', at: Date.now() });
  H.storage.set('crm-files/' + sha(PDF_SIGNED) + '.pdf', { body: PDF_SIGNED, type: 'application/pdf', at: Date.now() });
  H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-est', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u-crew', name: 'Demo Crew', email: CREW, role: 'Crew', payType: 'hourly', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Commercial Owner', phone: '9015550100', type: 'Commercial' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Commercial Owner', clientPhone: '(901) 555-0100', pm: 'Demo PM', status: 'active', type: 'Commercial', isCommercial: true, updatedAt: now, createdAt: now }, o);
  H.cset('projects', [pj('P1', { name: 'Sample Tenant — CDI', address: '100 Sample Ave, Memphis TN 38103' }), pj('P2', { name: 'Sample Empty Job', address: '200 Sample Ave, Memphis TN 38103' }), pj('P3', { name: 'Sample Draft Job', address: '300 Sample Ave, Memphis TN 38103' })]);
  const lines = [{ id: 'L1', desc: 'Demo and haul off', cat: 'General', qty: 1, unit: 'LS', cost: 12000, charge: 12000, mult: '1' }, { id: 'L2', desc: 'Framing and drywall', cat: 'General', qty: 1, unit: 'LS', cost: 36250, charge: 36250, mult: '1' }];
  H.cset('estimates', [
    { id: 'E1', pid: 'P1', name: 'Sample Tenant — Base bid', num: '1041', status: 'Signed', signedAt: '2026-11-20T15:00:00.000Z', customerSigned: true, date: '2026-11-10', totalCharge: 48250, lines,
      sentPdfs: [{ id: 'sp1', ref: REF_SENT, sha256: sha(PDF_SENT), version: 1, status: 'sent', via: 'crm-email', sentAt: '2026-11-12T16:00:00.000Z', sentTo: 'owner@example.com', name: 'Estimate — Base bid.pdf' }],
      sentPdf: { ref: REF_SENT, version: 1, sentAt: '2026-11-12T16:00:00.000Z' }, portalShare: true, savedAt: '2026-11-20T15:00:00.000Z', updatedAt: '2026-11-20T15:00:00.000Z' },
    { id: 'E2', pid: 'P1', name: 'Sample Tenant — Alt 1 canopy', num: '1042', status: 'Draft', date: '2026-12-01', totalCharge: 7800, lines: [{ id: 'L3', desc: 'Entry canopy', cat: 'General', qty: 1, unit: 'LS', cost: 7800, charge: 7800, mult: '1' }],
      scope: { text: 'Add an entry canopy at the storefront.' }, savedAt: '2026-12-01T15:00:00.000Z', updatedAt: '2026-12-01T15:00:00.000Z' },
    { id: 'E3', pid: 'P3', name: 'Sample Draft Job', status: 'Draft', date: '2026-12-02', totalCharge: 1200, lines: [{ id: 'L4', desc: 'Patch and paint', cat: 'General', qty: 1, unit: 'LS', cost: 1200, charge: 1200, mult: '1' }], savedAt: '2026-12-02T15:00:00.000Z', updatedAt: '2026-12-02T15:00:00.000Z' }
  ]);
  H.cset('projectDocs', [{ id: 'DSIGN_UP1', pid: 'P1', projectId: 'P1', cat: 'Contracts', name: 'Signed contract — Sample Tenant.pdf', ref: REF_SIGNED, type: 'application/pdf', uploadedAt: '2026-11-21T15:00:00.000Z', uploaded: '2026-11-21', by: 'Office Demo', source: 'estin-signed', signed: true, customerSigned: true, contractAmount: 48250, confirmed: true }]);
  for (const k of ['leads', 'cos', 'invs', 'changeOrders']) H.cset(k, []);
}
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
async function comp(name, who){
  const A = await H.computer(name, { build, mobile: true, init: IPHONE, deviceScaleFactor: 2 });
  await H.signIn(A, who, 9000);
  await H.waitFor(A, () => !!(window._gcJobEst && window._gcFieldTools && window._gcEstPdf && window._gcFieldDocs && typeof window._gcJobDashboard === 'function' && (window._crm && window._crm.projects || []).length >= 2 && (window._crm.estimates || []).length >= 3), null, 60000);
  await sleep(2500);
  return A;
}
const est = (A, id) => A.ev(id => { for (const l of [window._gcEstimatesState, window._crm && window._crm.estimates]) { const x = (l || []).find(e => e && e.id === id); if (x) return x; } return null; }, id);
const shot = async (A, f) => { if (!SHOTS) return; try { fs.mkdirSync(SHOTS, { recursive: true }); await A.page().screenshot({ path: path.join(SHOTS, f) }); } catch (e) { console.log('  (screenshot ' + f + ': ' + e.message + ')'); } };
const sheetInfo = A => A.ev(() => { const o = document.getElementById('gc-jobest'); if (!o) return null; const cs = getComputedStyle(o.querySelector('.in'));
  return { ests: [...o.querySelectorAll('[data-je-est]')].map(x => ({ id: x.getAttribute('data-je-est'), t: x.textContent.replace(/\s+/g, ' ').trim() })), docs: [...o.querySelectorAll('[data-je-doc]')].map(x => x.textContent.replace(/\s+/g, ' ').trim()),
    sw: document.documentElement.scrollWidth, bg: cs.backgroundColor, small: [...o.querySelectorAll('button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.outerHTML.slice(0, 80)) }; });
const tapNew = async (A, sel) => { const pg = A.page(); if (!(await A.ev(() => { const c = document.querySelector('#gc-jobest [data-je-ch]'); return c && !c.hidden; }))) await pg.locator('#gc-jobest [data-je="new"]').tap(); await sleep(300); await pg.locator('#gc-jobest [data-je-ch] ' + sel).first().tap(); };
const CS = [];
try {
  world();
  console.log('1. an admin on a phone: the job page\'s 📐 Estimate → the sheet');
  const M = await comp('ADMIN-PHONE', ADM); CS.push(M);
  const pg = M.page();
  ok(await M.ev(() => window._gcJobEst.state().hooked), 'the 📐 Estimate tool goes through JOBEST', await M.ev(() => window._gcJobEst.state()));
  ok(await M.ev(() => window._gcJobEst.want('P1')) === true, 'an admin, a job with estimates on file: the sheet is his');
  await M.ev(() => { document.querySelectorAll('#_gcJobPick,._gcSheetOv,.gc-fh-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await sleep(1800);
  const door = await M.ev(() => { const d = document.getElementById('_gcJobDash'); if (!d) return ''; const fs = d.querySelector('[data-fs-j="est"]'); if (fs && fs.offsetParent) return 'fs'; const b = d.querySelector('[data-fm="est"]'); if (b && b.offsetParent) return 'fm'; return b ? 'fm-hidden' : ''; });
  if (door === 'fs' || door === 'fm') await pg.locator('#_gcJobDash ' + (door === 'fs' ? '[data-fs-j="est"]' : '[data-fm="est"]')).first().tap();
  else if (door === 'fm-hidden') await M.ev(() => document.querySelector('#_gcJobDash [data-fm="est"]').click());
  else await M.ev(() => window._gcFieldTools.run('est', 'P1'));
  await H.waitFor(M, () => !!document.getElementById('gc-jobest'), null, 8000);
  const sh = await sheetInfo(M);
  ok(!!sh, 'the job page\'s 📐 Estimate opens the estimates & contracts sheet (' + (door || 'tool') + ')', door);
  const e1 = sh && sh.ests.find(x => x.id === 'E1'), e2 = sh && sh.ests.find(x => x.id === 'E2');
  ok(!!e1 && /Base bid/.test(e1.t) && /Signed/.test(e1.t) && /v1/.test(e1.t) && /#1041/.test(e1.t) && /\$48,250\.00/.test(e1.t) && /Nov 20, 2026/.test(e1.t) && /PDF that was sent/.test(e1.t), 'the signed estimate: name, #, v1, Signed, date, total, "PDF that was sent"', e1);
  ok(!!e2 && /Alt 1 canopy/.test(e2.t) && /Draft/.test(e2.t) && /\$7,800\.00/.test(e2.t) && /Paper view/.test(e2.t) && /Edit/.test(e2.t), 'the draft: Draft, total, "Paper view (not sent yet)", ✏ Edit', e2);
  ok(sh && sh.docs.length === 1 && /Signed contract — Sample Tenant/.test(sh.docs[0]) && /\$48,250\.00/.test(sh.docs[0]), 'Signed contracts: the uploaded signed contract', sh && sh.docs);
  ok(sh && sh.sw <= 392 && sh.bg === 'rgb(255, 255, 255)' && !sh.small.length, 'fits the phone, light sheet, every button ≥ 44 px', sh && { sw: sh.sw, bg: sh.bg, small: sh.small });
  await shot(M, 'jobest-1-sheet.png');

  console.log('2. the originals');
  await pg.locator('#gc-jobest [data-je="orig"][data-id="E1"]').tap();
  const v1 = await H.waitFor(M, () => { const o = document.getElementById('gc-estpdf-view'); return o && o.getAttribute('data-ready') === '1' ? { line: o.querySelector('[data-line]').textContent, src: o.querySelector('iframe').src } : null; }, null, 12000);
  ok(!!v1 && /^blob:/.test(v1.src) && /v1/.test(v1.line), 'the signed estimate opens the exact PDF that was sent (ESTPDF\'s stored copy)', v1);
  if (v1) { const bytes = await M.ev(async u => { const r = await fetch(u); return (await r.text()).slice(0, 60); }, v1.src); ok(/sent estimate base bid/.test(bytes), 'the bytes are the stored PDF\'s', bytes); }
  await shot(M, 'jobest-2-sent-pdf.png');
  await M.ev(() => { const o = document.getElementById('gc-estpdf-view'); if (o) o.remove(); });
  ok(await M.ev(() => !!document.getElementById('gc-jobest')), 'back: the sheet is still there');
  await pg.locator('#gc-jobest [data-je="orig"][data-id="E2"]').tap();
  const pv = await H.waitFor(M, () => { const v = document.getElementById('gc-viewer'); return v ? { t: v.textContent.slice(0, 200), edit: !!v.querySelector('[data-gv="edit"]'), fr: !!v.querySelector('iframe') } : null; }, null, 8000);
  ok(!!pv && pv.edit, 'the draft opens its paper view in the CRM\'s viewer (✏ Edit there)', pv);
  await sleep(800); await shot(M, 'jobest-3-paper-view.png');
  await M.ev(() => { if (window._gcViewer) window._gcViewer.close(); });
  await pg.locator('#gc-jobest [data-je="doc"]').first().tap();
  const dv = await H.waitFor(M, () => { const v = document.getElementById('gc-viewer'); return v ? v.textContent.slice(0, 200) : null; }, null, 8000);
  ok(!!dv && /Signed contract — Sample Tenant/.test(dv), 'the signed contract opens as the file itself', dv);
  await M.ev(() => { if (window._gcViewer) window._gcViewer.close(); });
  ok(await M.ev(() => window._gcJobEst.state().last) === 'paper', 'nothing made up: a draft with no stored paper is its paper view');

  console.log('3. ＋ New → New version');
  const before = JSON.stringify(await est(M, 'E1'));
  await pg.locator('#gc-jobest [data-je="new"]').tap(); await sleep(300);
  const ch = await M.ev(() => [...document.querySelectorAll('#gc-jobest [data-je-ch] button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  ok(ch.some(t => /New version of Sample Tenant — Base bid/.test(t) && /v2/.test(t)) && ch.some(t => /New version of Sample Tenant — Alt 1 canopy/.test(t)) && ch.some(t => /^📐 ?Added estimate/.test(t)) && ch.some(t => /^🔁 ?Change order/.test(t)), 'the three choices: New version of <estimate> (each), Added estimate, Change order', ch);
  await shot(M, 'jobest-4-new-menu.png');
  await M.ev(() => { window.__jeEdit = []; const f = window._gcJumpToEstimates; window._gcJumpToEstimates = function(pid, id){ window.__jeEdit.push([pid, id]); }; window.__jeEditOrig = f; });
  await tapNew(M, '[data-je="ver"][data-id="E1"]');
  await sleep(800);
  const st3 = await M.ev(() => window._gcJobEst.state());
  const vid = st3.versions.length ? st3.versions[st3.versions.length - 1].id : '';
  const nv = vid ? await est(M, vid) : null;
  ok(!!nv && nv.version === 2 && nv.versionOf === 'E1' && nv.versionFrom === 'E1' && nv.pid === 'P1' && /Draft/.test(nv.status) && nv.estinHold === true, 'a new draft v2 linked to the original (versionOf / versionFrom), held', nv && { v: nv.version, of: nv.versionOf, st: nv.status, hold: nv.estinHold });
  ok(!!nv && !nv.sentPdfs && !nv.sentPdf && !nv.signedAt && !nv.customerSigned && nv.portalShare === false && nv.totalCharge === 48250 && (nv.lines || []).length === 2 && /— v2$/.test(nv.name), 'the copy: same lines and total, nothing sent / signed / in the portal, named "— v2"', nv && { n: nv.name, t: nv.totalCharge });
  ok(JSON.stringify(await est(M, 'E1')) === before, 'the original signed estimate is unchanged (byte for byte)');
  ok(await M.ev(id => (window.__jeEdit || []).some(x => x[0] === 'P1' && x[1] === id), vid), 'the new version opens in the estimate editor', await M.ev(() => window.__jeEdit));
  await M.ev(() => { if (window.__jeEditOrig) window._gcJumpToEstimates = window.__jeEditOrig; });
  await M.ev(() => window._gcJobEst.open('P1')); await sleep(400);
  const sh3 = await sheetInfo(M);
  const r2 = sh3 && sh3.ests.find(x => x.id === vid);
  ok(!!r2 && /v2/.test(r2.t) && /Draft/.test(r2.t) && sh3.ests.length === 3 && sh3.ests[0].id === vid && sh3.ests[1].id === 'E1', 'the list: v2 (draft) on top of v1 (signed), 3 estimates', sh3 && sh3.ests.map(x => x.id + ' ' + x.t.slice(0, 60)));
  await shot(M, 'jobest-5-after-version.png');
  const ch3 = await M.ev(() => { document.querySelector('#gc-jobest [data-je="new"]').click(); return [...document.querySelectorAll('#gc-jobest [data-je-ch] [data-je="ver"]')].map(b => b.textContent.replace(/\s+/g, ' ').trim()); });
  ok(ch3.some(t => /Base bid/.test(t) && /as v3/.test(t)), 'the next one would be v3', ch3);

  console.log('4. ＋ New → Added estimate · Change order');
  await M.ev(() => { window.__jeNE = []; const fd = window._gcFieldDocs, f = fd.newEstimate; fd.newEstimate = function(pid){ window.__jeNE.push(pid); return f.apply(this, arguments); }; });
  await tapNew(M, '[data-je="add"]');
  const qe = await H.waitFor(M, () => { const o = document.getElementById('gc-qe') || document.getElementById('gc-phest'); if (!o) return null; const sel = o.querySelector('#gc-qe-job'); return { id: o.id, job: sel ? sel.value : '', head: (o.querySelector('[data-pe-job],.job') || {}).textContent || '' }; }, null, 8000);
  ok((await M.ev(() => window.__jeNE)).join() === 'P1' && !!qe && (qe.job === 'p:P1' || /Sample Tenant/.test(qe.head)) && !(await M.ev(() => !!document.getElementById('gc-jobest'))), 'Added estimate: the 📐 New estimate form, pre-filled with this job', qe);
  await shot(M, 'jobest-6-added-estimate.png');
  await M.ev(() => { ['gc-qe', 'gc-qe-pv', 'gc-phest'].forEach(id => { const o = document.getElementById(id); if (o) o.remove(); }); });
  await M.ev(() => window._gcJobEst.open('P1')); await sleep(300);
  await M.ev(() => { window.__jeCO = []; const C = window.gcAddCO, f = C.open; C.open = function(){ window.__jeCO.push([].slice.call(arguments)); return f.apply(this, arguments); }; });
  await tapNew(M, '[data-je="co"]');
  await sleep(1200);
  const co = await M.ev(() => ({ calls: window.__jeCO, form: !!document.getElementById('gc-co-amt') || !!document.getElementById('gc-co-desc') }));
  ok(co.calls.length === 1 && co.calls[0][0] === 'P1' && co.form, 'Change order: the existing change order form for this job (gcAddCO.open)', co);
  await shot(M, 'jobest-7-change-order.png');
  ok(!M.dialogs.length, 'no pop-up dialogs', M.dialogs);
  const errs = M.errs.filter(e => !/ResizeObserver|Script error|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await M.close();

  console.log('5. role gates');
  world();
  const E = await comp('EST-PHONE', EST); CS.push(E);
  ok(await E.ev(() => window._gcJobEst.want('P1')) === true, 'an estimator: the sheet is his');
  await E.ev(() => window._gcFieldTools.run('est', 'P1')); await sleep(600);
  const se = await sheetInfo(E);
  ok(!!se && se.ests.length === 2 && /\$48,250\.00/.test(se.ests.map(x => x.t).join(' ')), 'an estimator sees the job\'s estimates with their totals', se && se.ests.length);
  await E.ev(() => window._gcJobEst.close());
  ok(await E.ev(() => window._gcJobEst.want('P2')) === false, 'a job with nothing on file: no sheet (the 📐 New estimate door as before)');
  await E.ev(() => window._gcFieldTools.run('est', 'P2')); await sleep(800);
  ok(await E.ev(() => !document.getElementById('gc-jobest') && !!(document.getElementById('gc-qe') || document.getElementById('gc-phest') || document.querySelector('.gc-fh-sheet,[data-e="upload"]'))), 'P2 → the old 📐 Estimate door opens instead');
  ok(await E.ev(() => window._gcJobEst.want('P3')) === false, 'a job with only one unsent draft: the old door (it resumes the draft)');
  await E.close();
  world();
  const W = await comp('CREW-PHONE', CREW); CS.push(W);
  ok(await W.ev(() => window._gcJobEst.want('P1')) === false, 'a crew member: not his (by role)');
  await W.ev(() => { window._gcJobEst.open('P1'); }); await sleep(400);
  ok(await W.ev(() => !document.getElementById('gc-jobest')), 'a crew member cannot open the list (no prices, no papers)');
  await W.ev(() => window._gcFieldTools.run('est', 'P1')); await sleep(500);
  ok(await W.ev(() => !document.getElementById('gc-jobest')), 'the tool keeps its old door for him');
  ok(await W.ev(() => { try { localStorage.setItem('gc_jobest_off', '1'); } catch (e) {} return window._gcJobEst.want('P1') === false; }), 'kill switch: gc_jobest_off');
  await W.close();
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const A of CS) { try { await A.close(); } catch (e) {} } }
console.log('\nJOBEST: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
