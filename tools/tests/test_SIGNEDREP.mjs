// test_SIGNEDREP.mjs <build-dir> — patch SIGNEDREP (owner 12/16): "When I send in documents that are now signed that replaces the ones
// that aren't in portals and our documents and deleted the ones that are not signed because there is a signed to take its place. Don't
// delete the unsigned documents that don't have a signed replacement." + (12/16) "So when I get signatures on documents in portal they
// always supersede non signed documents keep unsigned paperwork in portals and in system. Delete unsigned paperwork if returned a different
// way and doubled up the document but it has a signed twin keep that one".
//   A  the REAL portal.js (custportal_world, offline): the customer's list shows the signed copies, never their unsigned twins; a paper
//      signed in the portal hides its unsigned original at once (before the CRM did anything); unsigned papers with no signed twin stay.
//   B  the sub portal (portal-access subDocPick): the signed copy took over the sub sharing; a sub's portal signature hides the unsigned paper.
//   C  the CRM (harness_N, index.html): on load a portal signature's unsigned original is archived ("Replaced by signed copy on …", the
//      job's "✍ Signed copies" box, ↩ Restore); 📎 Upload Files → the "✍ Signed copies?" card — "✍ This is the signed copy" auto-ticked
//      for "GrayCo_Signed_…", ticked by hand for the same-name RRP; each replaces ONLY its twin (Des Arc, not Brinkley; Phillips, not
//      Clarendon); two candidates → "Which unsigned copy does this replace?" → a pick; ↩ Restore; unticking brings the unsigned one back;
//      unsigned papers with no signed twin untouched; nothing deleted, nothing sent; no pop-ups from this patch; by role (a field tech: no).
// Made-up data only; nothing leaves the machine. Screenshots → GC_SHOTS (default the scratchpad's strayshots/signedrep folder).
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/signedrep');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SR = require(path.join(build, 'signedrep-core.js'));
const DV = require(path.join(build, 'docver-core.js'));
const N = {
  rrpDA: '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', rrpBR: '05_GrayCo_RRP_PreRenovation_Acknowledgment_Brinkley.pdf',
  cPh: 'GrayCo_CDI_Contract_Phillips.pdf', cPhS: 'GrayCo_Signed_CDI_Contract_Phillips.pdf', cCl: 'GrayCo_CDI_Contract_Clarendon.pdf',
  site: '12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization.pdf', sov: '01_GrayCo_CDI_Schedule_of_Values_Approval.pdf', sov2: '01 GrayCo CDI Schedule of Values Approval.pdf',
  sovS: '01_GrayCo_CDI_Schedule_of_Values_Approval (1).pdf', pam: '09_GrayCo_Lead_Safe_Pamphlet_Receipt.pdf'
};

/* ══ A. the real portal.js ══ */
console.log('A. portal.js: the customer\'s list');
const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const PS = Wd.S;
Wd.seedSample({ photos: 5, crmDocs: false }); Wd.resetCaches();
const R = n => Wd.storeFile(Wd.pdfOf(n.replace(/\.pdf$/, ''), [n]), 'pdf', 'application/pdf');
const PD = (id, name, day, extra) => Object.assign({ id, pid: PS.pid, name, ref: R(name + id), type: 'application/pdf', size: 3000, uploadedAt: '2026-12-' + day + 'T15:00:00Z', portalShare: true, portalLive: true, portalLiveAt: '2026-12-' + day + 'T15:00:00Z', source: 'zip-import' }, extra || {});
{
  const site = PD('a6', N.site, '01');
  const base = [PD('a1', N.cPh, '01', { shareSubs: true }), PD('a2', N.cCl, '01'), PD('a3', N.rrpDA, '01'), PD('a4', N.rrpBR, '01'), PD('a5', N.pam, '01'), site,
    PD('a7', N.cPhS, '15', { portalShare: false, portalLive: false, portalLiveAt: '' }), PD('a8', N.rrpDA, '15', { signedCopy: true, portalShare: false, portalLive: false, portalLiveAt: '' }),
    { id: 'esdoc_SR1', pid: PS.pid, name: 'Signed document.pdf', cat: 'Customer portal', type: 'application/pdf', ref: R('signed site access'), uploadedAt: '2026-12-14T10:00:00Z', portalShare: true, source: 'portal-signature', signedBy: 'Sample Customer', signedAt: '2026-12-14T10:00:00Z', signRequestId: 'SR1' }];
  const sw = SR.sweep(base, { at: '2026-12-16T15:00:00Z', by: 'Demo PM' });   /* what the CRM saves (the portal signature is left to the server: no signedFromRef, no request here) */
  ok(sw.replaced.length === 2 && sw.list.find(d => d.id === 'a1').docArchived && sw.list.find(d => d.id === 'a3').docArchived && !sw.list.find(d => d.id === 'a6').docArchived, 'the CRM\'s records: the unsigned Contract Phillips and RRP Des Arc archived', sw.replaced.map(x => x.targets.map(t => t.name)));
  Wd.put('projectDocs', (Wd.get('projectDocs') || []).concat(sw.list));
  Wd.put('gc_sign_requests', (Wd.get('gc_sign_requests') || []).concat([{ id: 'SR1', pid: PS.pid, kind: 'document', status: 'signed', title: 'Site Access Authorization', docRef: site.ref, docName: N.site, sentAt: '2026-12-10T15:00:00Z', createdAt: '2026-12-10T15:00:00Z', signed: { at: '2026-12-14T10:00:00Z', name: 'Sample Customer' } }]));
  Wd.resetCaches();
  const v = (await Wd.handlerCall('portal', { action: 'view' }, { 'x-portal-token': PS.link })).data;
  const L = v.docs || [], T = L.map(d => (d.file || d.title) + ' [' + (d.sign ? d.sign.state : '') + ']');
  const has = n => L.some(d => s(d.file) === n || s(d.title) === n);
  function s(x){ return x == null ? '' : String(x); }
  ok(has(N.cPhS) && !has(N.cPh), 'the signed "GrayCo_Signed_CDI_Contract_Phillips" is on the portal; the unsigned Contract Phillips is not', T);
  ok(L.filter(d => s(d.file) === N.rrpDA).length === 1, 'RRP Des Arc: only one (the signed copy) — the unsigned twin is off', T);
  ok(has(N.cCl) && has(N.rrpBR) && has(N.pam), 'unsigned papers with no signed twin stay: Contract Clarendon, RRP Brinkley, the pamphlet receipt', T);
  ok(!has(N.site) && L.some(d => s(d.file) === 'Signed document.pdf'), 'signed in the portal: the signed copy is there, the unsigned Site Access original is off at once (the CRM has not archived it yet)', T);
  const st = (await Wd.handlerCall('portal', { action: 'portal-docs', projectId: PS.pid }, { authorization: 'Bearer good-pm' })).data;
  ok(st.ok && !st.docs.some(d => s(d.file) === N.cPh || s(d.file) === N.site), 'the CRM\'s "📄 Portal documents" (what the customer sees) matches', st.error);

  /* B. the sub portal */
  console.log('B. the sub portal');
  const PA = require(path.join(build, 'netlify/functions/portal-access.js'))._docver;
  const names = docs => PA.subDocPick({ projectDocs: docs }, { id: PS.pid }, { id: 'SUB1' }).map(d => d.name);
  const n1 = names(sw.list);
  ok(n1.includes(N.cPhS) && !n1.includes(N.cPh), 'the signed contract took over the sub sharing; the unsigned one is off the sub portal', n1);
  const subL = [PD('x1', 'Sub agreement - Ridge Drywall.pdf', '01', { shareSubs: true, subOnly: 'SUB1', portalShare: false }),
    { id: 'ssd_X', pid: PS.pid, name: 'Sub agreement - Ridge Drywall - signed.pdf', ref: R('ssdx'), type: 'application/pdf', source: 'portal-signature-sub', signedFromRef: '', shareSubs: true, subOnly: 'SUB1', portalShare: false, signedAt: '2026-12-14T10:00:00Z', uploadedAt: '2026-12-14T10:00:00Z' }];
  subL[1].signedFromRef = subL[0].ref;
  const n2 = names(subL);
  ok(n2.length === 1 && /signed/.test(n2[0]), 'a sub signed in the sub portal: only the signed copy is on their portal', n2);
}

/* ══ C. the CRM ══ */
console.log('C. the CRM');
const HARNESS = process.env.GC_HARNESS || build + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
{
  const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
  const { chromium } = require(path.join(NM, 'playwright'));
  const b0 = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const proto = Object.getPrototypeOf(b0); await b0.close();
  if (!proto.__dsf2) { const orig = proto.newContext; proto.newContext = function(o){ return orig.call(this, Object.assign({ deviceScaleFactor: 2 }, o || {})); }; proto.__dsf2 = true; }
}
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Center - Des Arc', client: 'Sample Agency', address: '1 Demo Rd, Memphis, TN', po: 'C2001', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'P2', name: 'Roof - Sample', client: 'Sample Homeowner B', address: '202 Demo Ave, Memphis, TN', po: 'K791', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }]);
const REFX = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const OD = (id, name, c, extra) => Object.assign({ id, pid: 'P1', name, cat: 'Contracts', ref: REFX(c), hash: c.repeat(64), size: 2100, type: 'application/pdf', uploadedAt: ago(10), uploaded: ago(10).slice(0, 10), portalShare: true, portalLive: true, portalLiveAt: ago(10) }, extra || {});
const OLD = [OD('u1', N.rrpDA, '1'), OD('u2', N.rrpBR, '2'), OD('u4', N.cPh, '3', { shareSubs: true }), OD('u5', N.cCl, '4'), OD('u8', N.pam, '5'), OD('m1', N.sov, '6'), OD('m2', N.sov2, '7'),
  OD('o1', N.site, '8'), OD('q1', N.cPh, '9', { pid: 'P2' }),
  { id: 'esdoc_SR9', pid: 'P1', name: 'Signed document.pdf', cat: 'Customer portal', type: 'application/pdf', ref: REFX('a'), hash: 'a'.repeat(64), uploaded: ago(2).slice(0, 10), uploadedAt: ago(2), by: 'Sample Customer (customer portal)', portalShare: true, source: 'portal-signature', signedBy: 'Sample Customer', signedAt: ago(2), signRequestId: 'SR9', signedFromRef: REFX('8') }];
H.cset('projectDocs', OLD); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_sign_requests', []);
function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcSignedRep && !!window.GCSignedRep && !!window._gcZipImport, null, 45000);
  /* patch DOCTRUTH: an unsigned copy goes only when the signed file opens from the storage, so the made-up files open here */
  await c.ev(() => { window._gcFileUrl = async () => 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK'; });
  await H.sleep(1500);
  return c;
}
const docs = c => c.ev(async () => (await window.idbGet('projectDocs')) || []);
async function toFiles(c){
  /* a fresh phone: patch SIGNIN's late match reloads the tab once ("Opening the CRM as …") a moment after the company
     sign-in — an evaluate that lands on that reload is lost, so wait for the CRM again and try again */
  const ready = () => H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && typeof window._navToJob === 'function' && typeof window._setView === 'function' || null, null, 30000).catch(() => null);
  const lost = e => /context was destroyed|navigation|Target closed/i.test(String(e && e.message));
  for (let i = 0; i < 6; i++) {
    try {
      await c.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
      if (await H.waitFor(c, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
    } catch (e) { if (!lost(e)) throw e; await H.sleep(1500); await ready(); }
  }
  for (let i = 0; i < 3; i++) {
    try { await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); }); break; }
    catch (e) { if (!lost(e)) throw e; await H.sleep(1500); await ready(); }
  }
}
try {
  const a = await computer(NICK, 'nick');
  const fn0 = a.fn.length, CW = [];
  a.page().on('console', m => { if (/signed copies/.test(m.text())) CW.push(m.text()); });
  /* 1. signed in the portal: the original is archived on load */
  await a.ev(() => window._gcSignedRep.tick(true));
  const o1 = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'o1'); return d && d.docArchived === true ? d : null; }, null, 15000);
  ok(o1 && o1.signedReplacedBy === 'esdoc_SR9' && o1.deleted !== true && /^Replaced by signed copy on [A-Z][a-z]{2} \d{1,2}, 20\d\d$/.test(await a.ev(d => window.GCSignedRep.line(d), o1)),
    'signed in the portal: the unsigned Site Access original is archived on its own — "Replaced by signed copy on <date>", never deleted', o1);
  const D0 = await docs(a);
  ok(['u1', 'u2', 'u4', 'u5', 'u8', 'm1', 'm2', 'q1'].every(id => D0.find(d => d.id === id).docArchived !== true), 'every other unsigned paper is untouched (no signed twin yet)');
  await toFiles(a);
  const jb = await H.waitFor(a, () => { const h = document.getElementById('gcsr-job'); return h ? h.innerText : null; }, null, 12000);
  ok(jb && /✍ Signed copies/.test(jb) && /12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization\.pdf/.test(jb) && /Replaced by signed copy on/.test(jb) && /↩ Restore/.test(jb), 'the job\'s Files & Docs: "✍ Signed copies" — the replaced paper, its line, ↩ Restore', jb);
  await a.page().evaluate(() => document.getElementById('gcsr-job').scrollIntoView({ block: 'center' }));
  await (await a.page().$('#gcsr-job')).screenshot({ path: path.join(SHOTS, '1_job_signed_copies.png') });

  /* 2. 📎 Upload Files: the card */
  const inp = await a.page().$$('main input[type=file]:not([data-bp-pick])');
  ok(inp.length >= 1, 'the job\'s 📎 Upload Files picker is there');
  await inp[0].setInputFiles([{ name: N.cPhS, mimeType: 'application/pdf', buffer: pdf('contract signed') }, { name: N.rrpDA, mimeType: 'application/pdf', buffer: pdf('rrp des arc signed') }, { name: N.sovS, mimeType: 'application/pdf', buffer: pdf('sov signed') }]);
  /* 📎 Upload Files asks each file's question on the page's own sheet (patch PMJAN: no window.prompt) — answered with no label, as the old prompt was in this harness */
  for (let i = 0; i < 3; i++) await H.waitFor(a, () => { const b = document.querySelector('#gc-sheet [data-gc-sheet="Upload"]'); if (b) { const i = document.querySelector('#gc-sheet [data-gc-sheet-input]'); if (i) i.value = ''; b.click(); return true; } return null; }, null, 8000);
  const card0 = await H.waitFor(a, () => { const h = document.getElementById('gcsr-up'); return h && h.querySelectorAll('[data-sr-tick]').length === 3 ? [...h.querySelectorAll('[data-sr-file]')].map(x => ({ n: x.querySelector('.n').textContent, on: x.querySelector('[data-sr-tick]').checked })) : null; }, null, 8000);
  ok(card0 && card0.find(x => x.n === N.cPhS).on === true && card0.find(x => x.n === N.rrpDA).on === false && card0.find(x => x.n === N.sovS).on === false, 'the card "✍ Signed copies?": "GrayCo_Signed_…" ticked by itself; the same-name RRP and the "(1)" not', card0);
  const landed = await H.waitFor(a, () => { const st = window._gcSignedRep.state(); return st.pend.length && st.pend[0].files.every(f => f.docId) ? st.pend[0].files : null; }, null, 30000);
  ok(landed && landed.length === 3, 'the three uploads are saved on the job', landed);
  const u4a = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'u4'); return d && d.docArchived === true ? d : null; }, null, 15000);
  const sid = id => landed.find(f => f.name === id).docId;
  ok(u4a && u4a.signedReplacedBy === sid(N.cPhS), 'the auto-ticked signed contract replaced the unsigned Contract Phillips', u4a);
  /* tick the other two */
  const tickRow = n => a.ev(n => { const row = () => [...document.querySelectorAll('#gcsr-up [data-sr-file]')].find(x => x.querySelector('.n').textContent === n); const r = row(), was = r.querySelector('[data-sr-tick]').checked; r.querySelector('[data-sr-tick]').click(); const r2 = row(); return { was, box: !!r2 && r2.querySelector('[data-sr-tick]').checked, st: r2 ? r2.querySelector('.gcsr-st').textContent : '', guard: !!(window._gcFormGuardOn && window._gcFormGuardOn()) }; }, n);   /* the card is drawn again after each tick: find the row each time */
  const tk1 = await tickRow(N.rrpDA);
  /* the card draws itself from its own state at once: the click is the person's word, never "held" as typing (patch SIGNEDREPDRAW) */
  ok(tk1 && tk1.was === false && tk1.box === true && !/Not the signed copy/.test(tk1.st) && tk1.guard === false, 'a hand-tick redraws the card at once (the box on, its line no longer "Not the signed copy"; the typing guard is not holding the card)', tk1);
  await H.sleep(300); await tickRow(N.sovS);
  const u1a = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'u1'); return d && d.docArchived === true ? d : null; }, null, 15000);
  ok(u1a && u1a.signedReplacedBy === sid(N.rrpDA), '✍ ticked by hand: the same-name signed RRP Des Arc replaced the unsigned one', u1a || { docs: (await docs(a)).filter(d => d.name === N.rrpDA).map(d => { const o = Object.assign({}, d); delete o.data; return o; }), st: await a.ev(() => window._gcSignedRep.state()) });
  const D1 = await docs(a);
  ok(['u2', 'u5', 'u8', 'q1'].every(id => D1.find(d => d.id === id).docArchived !== true), 'only the twins: RRP Brinkley, Contract Clarendon, the pamphlet receipt and the other job\'s Contract Phillips stay', ['u2', 'u5', 'u8', 'q1'].map(id => D1.find(d => d.id === id).docArchived));
  ok(D1.find(d => d.id === sid(N.cPhS)).portalShare === true && D1.find(d => d.id === sid(N.cPhS)).shareSubs === true && D1.find(d => d.id === sid(N.cPhS)).signedCopy === true, 'the signed contract takes over the portal + sub sharing', D1.find(d => d.id === sid(N.cPhS)));
  const card1 = await H.waitFor(a, () => { const h = document.getElementById('gcsr-up'); return h && /Which unsigned copy does this replace\?/.test(h.innerText) && (h.innerText.match(/Replaced the unsigned/g) || []).length === 2 ? h.innerText : null; }, null, 12000);
  ok(card1 && /Replaced the unsigned “GrayCo_CDI_Contract_Phillips\.pdf”/.test(card1) && /Replaced the unsigned “05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc\.pdf”/.test(card1) && /None — keep them all/.test(card1), 'the card: "✅ Replaced the unsigned …" for both + "Which unsigned copy does this replace?" for the Schedule of Values (two candidates, no guess)', card1 || await a.ev(() => [window._gcSignedRep.state().log.slice(-12).join(' ; '), (document.getElementById('gcsr-up') || {}).innerText]));
  ok(D1.find(d => d.id === 'm1').docArchived !== true && D1.find(d => d.id === 'm2').docArchived !== true, '…nothing archived for it until someone answers');
  await (await a.page().$('#gcsr-up')).screenshot({ path: path.join(SHOTS, '2_upload_card.png') });
  /* the answer */
  await a.ev(() => document.querySelector('#gcsr-up [data-sr-to="m1"]').click());
  const m1a = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'm1'); return d && d.docArchived === true ? d : null; }, null, 12000);
  ok(m1a && m1a.signedReplacedBy === sid(N.sovS) && (await docs(a)).find(d => d.id === 'm2').docArchived !== true, 'picking "01_GrayCo_CDI_Schedule_of_Values_Approval.pdf" archives that one only', m1a);
  /* ↩ Restore on the card */
  await a.ev(() => document.querySelector('#gcsr-up [data-sr-restore="u1"]').click());
  const u1b = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'u1'); return d && d.docArchived === false ? d : null; }, null, 12000);
  ok(u1b && u1b.signedTwinKeep === true && u1b.restoredBy === 'Nick Gray' && u1b.portalShare === true, '↩ Restore (no confirm): the unsigned RRP Des Arc is current again, kept for good', u1b);
  /* untick the contract → the unsigned contract is back */
  await tickRow(N.cPhS);
  const u4b = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'u4'); return d && d.docArchived === false ? d : null; }, null, 12000);
  const sc = (await docs(a)).find(d => d.id === sid(N.cPhS));
  ok(u4b && sc.signedCopy === false && sc.shareSubs !== true, 'unticking "✍ This is the signed copy": the unsigned Contract Phillips is back, the upload is not marked signed', { u4b: !!u4b, sc: { signedCopy: sc.signedCopy, shareSubs: sc.shareSubs, portalShare: sc.portalShare, inh: sc.signedRepInherit, rep: sc.signedRepAt } });
  await tickRow(N.cPhS);
  const u4c = await H.waitFor(a, async () => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === 'u4'); return d && d.docArchived === true ? d : null; }, null, 12000);
  ok(!!u4c, '…ticked again: replaced again');
  /* saved to the cloud, what the portals will show */
  let CL = [];
  for (let i = 0; i < 40; i++) { CL = H.cget('projectDocs') || []; const g = id => CL.find(d => d.id === id) || {}; if (g('u4').docArchived === true && g('m1').docArchived === true && g('u1').docArchived === false) break; await H.sleep(1500); }
  const cu = id => CL.find(d => d.id === id) || {};
  ok(cu('u4').docArchived === true && cu('o1').docArchived === true && cu('m1').docArchived === true && cu('u1').docArchived === false && CL.length >= OLD.length + 3 && OLD.every(o => CL.some(d => d.id === o.id && d.deleted !== true)), 'saved to the cloud: archived, never deleted (every paper still there)', CL.map(d => d.id + ':' + d.docArchived));
  const res = DV.resolve(CL.filter(d => d.pid === 'P1' && d.portalShare === true));
  ok(DV.hidden(res, 'u4') && DV.hidden(res, 'o1') && DV.hidden(res, 'm1') && !DV.hidden(res, 'u1') && !DV.hidden(res, 'u2') && !DV.hidden(res, 'u5') && !DV.hidden(res, 'm2') && !DV.hidden(res, sid(N.cPhS)), 'the portal rule on those records: the replaced ones off, the restored one + the unsigned ones without a twin on');
  /* the screen's copy of the list catches up with the save a moment later (a sync can redraw it in between) — wait for it */
  const archNow = () => (window._crm.projectDocs || window._gcProjectDocs || []).filter(d => d.pid === 'P1' && d.docArchived === true).map(d => window.GCDocSuper.archLine(d));
  const allArch = (await H.waitFor(a, () => { const l = (window._crm.projectDocs || window._gcProjectDocs || []).filter(d => d.pid === 'P1' && d.docArchived === true).map(d => window.GCDocSuper.archLine(d)); return l.length === 3 && l.every(t => /^🗄 Replaced by signed copy on /.test(t)) ? l : null; }, null, 20000).catch(() => null)) || await a.ev(archNow);
  ok(allArch.length === 3 && allArch.every(t => /^🗄 Replaced by signed copy on /.test(t)), '🗄 Show archived lines: "🗄 Replaced by signed copy on <date> · <signed copy>"', allArch);
  const sent = a.fn.slice(fn0).filter(x => x.method !== 'GET' && /mail|sms|text|notify|comms|portal-sign|resend|push/i.test(x.name) && !/^(list|view|status)$/.test(String(x.body && x.body.action))).map(x => x.name + ' ' + x.method + ' ' + JSON.stringify(x.body).slice(0, 160));
  ok(!sent.length, 'nothing is sent to anyone', sent);
  const myDialogs = a.dialogs.filter(d => !/What is this document\?/.test(String(d && (d.message || d.text || d))));
  ok(!myDialogs.length, 'no alert / confirm / prompt from this patch', a.dialogs);
  const E = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR/.test(e));
  ok(!E.length, 'no page errors', E);
  const navy = await a.ev(() => [...document.querySelectorAll('#gcsr-up, #gcsr-up *, #gcsr-job, #gcsr-job *')].some(e => /rgb\(0, 0, 128\)|rgb\(30, 58, 95\)|rgb\(15, 29, 47\)/.test(getComputedStyle(e).backgroundColor)));
  ok(!navy, 'no navy');
  /* the PM, on a computer (owner 12/9: a phone never shows the desk job page — GrayCo Field is the phone's own screen) */
  const p = await computer(PM, 'pm');
  const box = () => H.waitFor(p, () => { const h = document.getElementById('gcsr-job'); return h ? { t: h.innerText, wide: document.documentElement.scrollWidth <= innerWidth + 1 } : null; }, null, 15000).catch(() => null);
  await toFiles(p);
  let pj = await box();
  if (!pj) { await toFiles(p); pj = await box(); }   /* the late-match reload can land after the first visit */
  ok(pj && /Replaced by signed copy/.test(pj.t) && pj.wide, 'the PM sees the job\'s "✍ Signed copies" box; no sideways scrolling', pj);
  await p.page().evaluate(() => document.getElementById('gcsr-job').scrollIntoView({ block: 'center' }));
  await p.page().screenshot({ path: path.join(SHOTS, '3_pm_job_signed_copies.png') });
  /* by role: a field tech gets no card */
  const noRole = await p.ev(() => { const r = window._gcRP; const orig = r && r.role; if (r) r.role = () => 'Field Tech'; const u = (window._crm.users || []).find(x => x.name === 'Demo PM'); const ur = u && u.role; if (u) u.role = 'Field Tech'; const can = window._gcSignedRep.state().canUse; if (r) r.role = orig; if (u) u.role = ur; return can; });
  ok(noRole === false, 'a field tech (no file-filing role) does not get it');
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
