// test_DOCCLASS.mjs [build-dir] — patch DOCCLASS (owner 12/14): "it's actually a document / contract but it was read as scope of work";
// a sub's company papers sat in "Documents that need a job"; the folder buttons were navy.
//   A  node: the REAL reader (netlify/functions/_lib/docpost.js + docclass-core.js) on made-up papers — a GrayCo proposal (the same
//      structure as the owner's file: letterhead, "Proposed scope of work:", "SCOPE OF WORK:", the proposal total, customer signature lines)
//      → Customer proposal → Contracts, 🔒 CRM only by default, not locked; a sub scope / a sub bid → Sub Docs (the sub); a customer-signed
//      contract → Contracts; a change order → Change Orders (the customer's); signs of both sides → "Not sure — Customer contract / Sub
//      scope / Other"; a scope with no side → asks; the person's answer is not asked again; a sub's company papers / generic names.
//   B  the CRM (a page with the real docsuper-core.js, docclass-core.js, docclass-ui.js and the real DOCSHARE block from index.html):
//      the done card's 📂 Folder (out of Sub Docs → 👁 / 📣 enabled; into Sub Docs → locked; ↩ Undo), the job's folders (Upload not navy,
//      Move to… logged + undo, 🔎 Re-check filing suggests, never moves by itself), Documents that need a home (File to <Sub>'s documents,
//      generic names read first with a thumbnail, File all N, the COI / W-9 reader called, Pick the job only for job papers).
// Usage: node tools/tests/test_DOCCLASS.mjs [dir]   Screenshots → GC_SHOTS. Made-up data only; nothing leaves the machine.
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/docclass';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ══ A. the reader ══ */
console.log('A. the reader: who a paper is from / to');
const DP = require(path.join(build, 'netlify/functions/_lib/docpost.js'));
const DC = require(path.join(build, 'docclass-core.js'));
const DSC = require(path.join(build, 'docsuper-core.js'));
const HEAD = 'GrayCo Construction Services, LLC\n100 Sample Rd.\nAnytown, TN 38000\n(555) 010-0000\nTN License # 00000\n\n';
const data = { projects: [{ id: 'p1', name: 'Maple Court Apartments', autoPO: 'T999', subs: [{ subId: 's1', name: 'Ridgeline Framing LLC' }] }], subs: [{ id: 's1', company: 'Ridgeline Framing LLC' }, { id: 's2', company: 'Bluebird Drywall Inc' }], vendors: [] };
const CAT = { lien: 'Lien Waivers', sub_agreement: 'Sub Docs', change_order: 'Change Orders', work_order: 'Sub Docs', scope: 'Sub Docs', coi: 'Insurance Certs', w9: 'Sub Docs', plans: 'Plans/Drawings', invoice: 'Invoices', contract: 'Contracts', proposal: 'Contracts', other: 'Other' };
const run = (name, text, opts) => { const P = DP.parse(text, name); if (opts && opts.kind) { P.kind = opts.kind; P.kinds = [P.kind]; P.label = DP.LABEL[P.kind]; } const M = DP.match(P, data, Object.assign({ pid: 'p1', text: text + '\n' + name }, opts || {})); M.cat = DC.catFor(M.kind, M.audience, CAT); return M; };
const FX = {
  proposal: ['GrayCo_Proposal_Maple_Court_Apartments_2.pdf', HEAD + 'Dec 08, 2026\nOVERVIEW:\nProject: Maple Court Apartments\nLocation: 12 Sample Ln Anytown, MS 38000\nProposed scope of work: Wood and siding repairs\nSCOPE OF WORK:\nReplace rotted wood and damaged siding; repair loose metal.\n\nThe total amount of this Proposal is: $1,234.00\nIf Project is accepted our payment terms are payment upon completion.\n\nCustomer print:____________\nDate:________\nCustomer Signature:____________\nDate:________'],
  subscope: ['Scope of Work - Ridgeline Framing.pdf', HEAD + 'SUBCONTRACT SCOPE OF WORK\nSubcontractor: Ridgeline Framing LLC\nProject: Maple Court Apartments PO T999\nScope of work: frame units 1-4 per plans.\nSubcontractor signature: ________'],
  subbid: ['Ridgeline Framing Bid Maple Court.pdf', 'Ridgeline Framing LLC\n55 Mill St\nTo: GrayCo Construction Services\nBid for Maple Court Apartments\nScope of work: framing labor\nTotal bid: $9,999.00'],
  contract: ['Maple Court Construction Contract SIGNED.pdf', HEAD + 'CONSTRUCTION CONTRACT\nOwner: Pat Sample\nProject: Maple Court Apartments\nScope of work: siding repairs per proposal.\nContract amount: $1,234.00\nAccepted by: Pat Sample /s/ Pat Sample\nOwner Signature: /s/ Pat Sample'],
  co: ['GrayCo_Change_Order_2_Maple_Court.pdf', HEAD + 'CHANGE ORDER #2\nProject: Maple Court Apartments\nDescription of change: add 3 sheets of siding.\nChange order amount: $150.00\nCustomer Signature:____________']
};
{
  let M = run(...FX.proposal);
  ok(M.kind === 'proposal' && M.label === 'Customer proposal' && M.side === 'gc' && M.audience === 'customer' && M.cat === 'Contracts', 'GrayCo proposal (with "scope of work" words inside) → Customer proposal → Contracts', { k: M.kind, l: M.label, a: M.audience, c: M.cat, why: M.sideWhy });
  ok(M.certain && !M.question && M.dest.customer === false && !M.dest.sub, '… posted with no question, 🔒 CRM only by default (never the sub portal)', { q: M.question, d: M.dest });
  ok(DSC.custNever({ name: FX.proposal[0], cat: M.cat }) === '', '… NOT locked: 👁 / 📣 can be picked (the GrayCo-offer exception)');
  ok(DSC.custNever({ name: FX.proposal[0], cat: 'Sub Docs' }) === 'submoney', '(the old filing — Sub Docs — was what locked it)');
  M = run(...FX.subscope);
  ok(M.kind === 'scope' && M.audience === 'sub' && M.cat === 'Sub Docs' && M.side === 'sub' && M.label === 'Sub scope' && M.sub.id === 's1' && M.dest.sub && !M.dest.customer, 'sub scope (GrayCo letterhead, "Subcontractor:") → Sub Docs, the sub (Ridgeline), never the customer', { k: M.kind, a: M.audience, c: M.cat, s: M.sub, l: M.label });
  M = run(...FX.subbid);
  ok(M.kind === 'scope' && M.audience === 'sub' && M.cat === 'Sub Docs' && M.label === 'Sub bid' && M.sub.id === 's1', 'sub bid (addressed TO GrayCo) → Sub bid → Sub Docs, the sub', { k: M.kind, a: M.audience, c: M.cat, l: M.label, s: M.sub });
  ok(DSC.custNever({ name: FX.subbid[0], cat: 'Sub Docs' }) === 'submoney', '… locked: sub money paperwork, never shown to customers');
  M = run(...FX.contract);
  ok(M.kind === 'contract' && M.audience === 'customer' && M.cat === 'Contracts' && M.side === 'gc' && M.certain, 'customer-signed contract → Customer contract → Contracts', { k: M.kind, a: M.audience, c: M.cat, s: M.side });
  M = run(...FX.co);
  ok(M.kind === 'change_order' && M.audience === 'customer' && M.cat === 'Change Orders' && M.certain, 'GrayCo change order → the customer’s Change Orders', { k: M.kind, a: M.audience, c: M.cat, q: M.question });
  M = run('GrayCo_Proposal Framing.pdf', HEAD + 'Subcontractor: Ridgeline Framing LLC\nProposed scope of work: framing\nCustomer Signature: ______');
  ok(M.question && M.question.kind === 'doctype' && /^Not sure/.test(M.question.ask) && M.question.choices.map(c => c.label).join('|') === 'Customer contract|Sub scope|Other' && !M.certain, 'signs of both sides → "Not sure — is this a: Customer contract / Sub scope / Other"', M.question);
  const M2 = run('GrayCo_Proposal Framing.pdf', HEAD + 'Subcontractor: Ridgeline Framing LLC\nProposed scope of work: framing\nCustomer Signature: ______', { kind: 'contract', audience: 'customer' });
  ok(!M2.question && M2.kind === 'contract' && M2.audience === 'customer', '… the one-tap answer (Customer contract) posts it — not asked again');
  const M3 = run('GrayCo_Proposal Framing.pdf', HEAD + 'Subcontractor: Ridgeline Framing LLC\nProposed scope of work: framing\nCustomer Signature: ______', { kind: 'other' });
  ok(!M3.question || M3.question.kind !== 'doctype', '… "Other" is not asked again');
  M = run('Scope of Work.pdf', 'Scope of work: patch the roof deck and replace 4 sheets.');
  ok(M.question && M.question.kind === 'doctype', 'a scope with no sign of who it is for → asks (not filed silently)', M.question);
  const subco = ['Subcontractor_Agreement_Ridgeline_Framing_Grayco.pdf', 'Biz license.jpg', 'Workers Comp 2026.pdf', 'W9 Ridgeline.pdf', 'ACORD 25 COI.pdf', 'Insurance card.jpg'].map(n => (DC.subCompany(n, '') || {}).kind);
  ok(subco.join(',') === 'agreement,license,wc,w9,coi,insurance', 'a sub’s company papers: agreement / license / workers’ comp / W-9 / COI / insurance card', subco);
  ok(DC.subCompany('T999 Maple - Sub Agreement - PO T999.pdf', 'Subcontract agreement PO T999') === null, 'a sub agreement for ONE job (PO on it) stays a job paper');
  const gen = ['image.jpg', 'image (3).jpg', 'PDFfiller.pdf', '3f2a9c1e-7b4d-4e2a-9c1e-7b4d4e2a9c1e.jpg', 'IMG_4411.JPG', 'Biz license.jpg', 'GrayCo_Proposal x.pdf'].map(n => DC.generic(n));
  ok(gen.join(',') === 'true,true,true,true,true,false,false', 'generic names (image.jpg, PDFfiller.pdf, a uuid, IMG_4411) are read before asking', gen);
  ok((DC.recheck({ cat: 'Sub Docs', name: FX.proposal[0] }, '') || {}).cat === 'Contracts' && DC.recheck({ cat: 'Sub Docs', name: FX.subscope[0] }, FX.subscope[1]) === null, 'Re-check: the proposal in Sub Docs → "move to Contracts?"; the real sub scope stays');
  const real = '/tmp/claude-0/s/056645135592/scratchpad/docclass/sample/p.pdf';
  if (fs.existsSync(real)) { try { const t = execFileSync('pdftotext', ['-layout', real, '-']).toString(); const R = run('GrayCo_Proposal_Cottonland_Apartments_2.pdf', t); ok(R.kind === 'proposal' && R.cat === 'Contracts' && R.audience === 'customer' && R.certain, '(local only) the owner’s real file now reads as Customer proposal → Contracts', { k: R.kind, c: R.cat }); } catch (e) { console.log('  (real file not read: ' + e.message + ')'); } }
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(/patch DOCCLASS/.test(html) && html.includes('"data-gcdc-up":vt') && html.includes('"data-gcdc-doc":ut.id') && html.includes("q.kind === 'doctype'") && html.includes('W._gcDocClass.cardFolder(card, rec)') && !html.includes('.gcdu-chip.on{background:#0F1D2F'), 'index.html carries the hooks (folder chip off navy, Upload marked, doctype answer, 📂 Folder)');
  const again = execFileSync('python3', [path.join(build, 'tools/patch_DOCCLASS.py'), path.join(build, 'index.html')]).toString();
  ok(/already patched/.test(again), 'the patch is idempotent');
}

/* ══ B. the CRM ══ */
console.log('B. the CRM: 📂 Folder, Move to…, 🔎 Re-check filing, a sub’s company papers');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-docsharepick">'), i1 = html.indexOf('</script>', i0);
const DOCSHARE = html.slice(html.indexOf('>', i0) + 1, i1);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const errs = [];
async function page(vp){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(String(e && e.message || e)));
  pg.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.route('**/*', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family:Inter,Arial;background:#f8fafc;margin:16px"></body></html>' }));
  await pg.goto('http://crm.test/');
  await pg.evaluate(() => {
    const docs = [
      { id: 'd1', pid: 'p1', cat: 'Sub Docs', name: 'GrayCo_Proposal_Maple_Court_Apartments_2.pdf', type: 'application/pdf', size: 90000, uploaded: '2026-12-12', by: 'Office' },
      { id: 'd2', pid: 'p1', cat: 'Sub Docs', name: 'T999 Maple - Sub Scope - Ridgeline Framing LLC - 2026-12-01.pdf', type: 'application/pdf', size: 50000, uploaded: '2026-12-01', by: 'Office', subMoney: true },
      { id: 'd3', pid: 'p1', cat: 'Contracts', name: 'Maple Court Construction Contract SIGNED.pdf', type: 'application/pdf', size: 70000, uploaded: '2026-12-02', by: 'Office' },
      { id: 'n1', pid: '', name: 'Subcontractor_Agreement_Ridgeline_Framing_Grayco.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', subId: 's1' },
      { id: 'n2', pid: '', name: 'Workers Comp 2026.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', subId: 's1' },
      { id: 'n3', pid: '', name: 'Biz license.jpg', type: 'image/jpeg', data: 'data:image/svg+xml;base64,', subId: 's1' },
      { id: 'n4', pid: '', name: 'image.jpg', type: 'image/jpeg', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.jpg', by: 'ridgeline.office@example.test' },
      { id: 'n5', pid: '', name: 'PDFfiller.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'd'.repeat(64) + '.pdf' },
      { id: 'n6', pid: '', name: 'T999 Maple Court - Sub Invoice 14.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'e'.repeat(64) + '.pdf' }
    ];
    window.__docs = docs;
    window._gcProjectDocs = docs;
    window._crm = { projects: [{ id: 'p1', name: 'Maple Court Apartments', autoPO: 'T999', clientEmail: 'pat@example.test' }], subs: [{ id: 's1', company: 'Ridgeline Framing LLC', email: 'ridgeline.office@example.test' }, { id: 's2', company: 'Bluebird Drywall Inc' }], vendors: [], users: [{ email: 'office@example.test', name: 'Office Sample', role: 'Admin' }], customers: [] };
    window.__GC_AUTH__ = { email: () => 'office@example.test', isAdmin: () => true };
    window._gcMeUser = () => ({ name: 'Office Sample', role: 'Admin' });
    window._gcOpenProject = { id: 'p1' };
    window._gcPostDoc = { _setDoc: (id, fn) => { const d = docs.find(x => x.id === id); if (!d) return Promise.resolve(null); fn(d); return Promise.resolve(d); } };
    window.__calls = [];
    window.fetch = (url, o) => { const b = JSON.parse((o && o.body) || '{}'); window.__calls.push({ url: String(url), body: b }); let j = { ok: true };
      if (/doc-post/.test(url) && b.action === 'read') { const n = b.items[0].name; j = { ok: true, items: [{ ok: true, read: { sub: /image/.test(n) ? 'Ridgeline Framing LLC' : '' }, match: /image/.test(n) ? { kind: 'coi', label: 'Certificate of insurance', sub: { id: 's1', why: 'Ridgeline Framing LLC is named on it' }, job: {} } : /PDFfiller/.test(n) ? { kind: 'w9', label: 'W-9', sub: {}, job: {} } : /Sub Invoice/.test(n) ? { kind: 'invoice', label: 'Invoice', job: { pid: 'p1', why: 'PO T999' } } : { kind: 'other', job: {} } }] }; }
      return Promise.resolve({ json: () => Promise.resolve(j), status: 200 }); };
  });
  return pg;
}
for (const f of ['docsuper-core.js', 'docclass-core.js']) { /* loaded per page below */ }
async function load(pg){
  await pg.addScriptTag({ path: path.join(build, 'docsuper-core.js') });
  await pg.addScriptTag({ path: path.join(build, 'docclass-core.js') });
  await pg.addScriptTag({ content: DOCSHARE });
  await pg.addScriptTag({ path: path.join(build, 'docclass-ui.js') });
}
const pg = await page({ width: 1440, height: 1000 });
await load(pg);
/* 1. the done card (the owner's case: the proposal had gone to Sub Docs, locked) */
await pg.evaluate(() => {
  const sh = document.createElement('div'); sh.id = 'gcpd-sheet'; sh.style.cssText = 'max-width:760px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px';
  sh.innerHTML = '<b>📄 Post job files</b><div class="gcpd-card ok" data-card1 style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:12px;padding:10px;margin-top:8px"><div data-gcpd-line>✅ Customer proposal → the job’s Sub Docs (PO T999)</div><div class="gcpd-mut">GrayCo_Proposal_Maple_Court_Apartments_2.pdf · posted from this job</div><div class="gcpd-row"><button type="button" class="gcpd-btn" data-gcpd-undo>↩ Undo (3 min)</button></div></div>';
  document.body.appendChild(sh);
  const rec = window.__docs[0]; rec.docShare = '';
  const m = { dest: { customer: false, sub: false }, audience: 'customer', kind: 'proposal' };
  window._gcDocShare.gcpdPre(rec, m, { name: rec.name });
  const card = sh.querySelector('[data-card1]');
  window._gcDocShare.gcpdCard(card, rec);
  window._gcDocClass.cardFolder(card, rec);
});
const dis = () => pg.evaluate(() => [...document.querySelectorAll('[data-card1] [data-gcsh-v]')].map(b => b.getAttribute('data-gcsh-v') + ':' + (b.disabled ? 'off' : 'on')).join(','));
ok((await dis()) === 'crm:on,portal:off,tell:off' && /Sub money paperwork/.test(await pg.textContent('[data-card1]')), 'in Sub Docs: 👁 / 📣 locked — "Sub money paperwork — never shown to customers"', await dis());
await pg.screenshot({ path: path.join(SHOTS, 'card-before-desktop.png') });
await pg.selectOption('[data-card1] [data-gcdc-cardsel]', 'Contracts');
await pg.waitForFunction(() => /Moved/.test(document.querySelector('[data-gcdc-cardmsg]').textContent));
ok((await dis()) === 'crm:on,portal:on,tell:on' && !/Sub money paperwork/.test(await pg.textContent('[data-card1] [data-gcsh-cardrow]')), '📂 Folder → Contracts: 👁 Show on portal / 📣 enabled again (default stays 🔒 CRM only)', await dis());
ok(await pg.evaluate(() => { const d = window.__docs[0]; return d.cat === 'Contracts' && d.docShare === 'crm' && d.docMoves.length === 1 && d.docMoves[0].from === 'Sub Docs' && d.docMoves[0].to === 'Contracts' && /Contracts/.test(document.querySelector('[data-card1] [data-gcpd-line]').textContent); }), '… the file is in Contracts, still CRM only, the move logged (from / to / who / when), the card line says Contracts');
await pg.screenshot({ path: path.join(SHOTS, 'card-after-desktop.png') });
await pg.click('[data-card1] [data-gcsh-v="portal"]');
await pg.waitForTimeout(50);
ok(await pg.evaluate(() => window.__docs[0].portalShare === true), '… 👁 Show on portal can now be tapped');
await pg.selectOption('[data-card1] [data-gcdc-cardsel]', 'Sub Docs');
await pg.waitForFunction(() => /🔒/.test(document.querySelector('[data-gcdc-cardmsg]').textContent));
ok((await dis()) === 'crm:on,portal:off,tell:off' && (await pg.evaluate(() => window.__docs[0].portalShare === false && window.__docs[0].subMoney === true)), 'moving INTO Sub Docs locks it again (off the portal)', await dis());
await pg.click('[data-gcdc-toast] [data-gcdc-undo]');
await pg.waitForFunction(() => window.__docs[0].cat === 'Contracts');
ok(await pg.evaluate(() => window.__docs[0].portalShare === true && window.__docs[0].subMoney === false), '↩ Undo puts it back (Contracts, as it was)');
/* 2. the job's folders */
await pg.evaluate(() => {
  document.getElementById('gcpd-sheet').remove();
  const docs = window.__docs; docs[0].cat = 'Sub Docs'; docs[0].portalShare = false; docs[0].docShare = 'crm'; docs[0].subMoney = false; docs[0].docMoves = [];
  const F = ['Plans/Drawings', 'Contracts', 'Permits', 'Sub Docs', 'Receipts', 'Change Orders', 'Invoices'];
  const w = document.createElement('div'); w.id = 'folders'; w.style.cssText = 'max-width:760px;background:#fff;border:1px solid #e5e7eb;border-radius:10px';
  w.innerHTML = '<div style="padding:8px 12px"><b>Documents (' + docs.filter(d => d.pid).length + ')</b></div>' + F.map(f => { const L = docs.filter(d => d.pid === 'p1' && d.cat === f);
    return '<div style="border-bottom:1px solid #e5e7eb"><div data-gcdc-folder="' + f + '" style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px"><div><span>' + (L.length ? '▼' : '▶') + '</span> <span style="font-size:12px">' + f + '</span></div><button data-gcdc-up="' + f + '" style="padding:3px 10px;font-size:10px;background:#fff;color:#1f2937;border:1px solid #d97706;border-radius:8px;font-weight:700">📎 Upload</button></div>' +
      (L.length ? '<div style="padding:6px 12px 10px 34px;background:#fafbfd">' + L.map(d => '<div data-gcdc-doc="' + d.id + '" style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:12px"><div style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>' + d.name + '</b></div><div style="display:flex;gap:4px"><button style="background:none;border:none">📥</button></div></div>').join('') + '</div>' : '') + '</div>'; }).join('');
  document.body.appendChild(w);
});
await pg.waitForSelector('[data-gcdc-mv="d1"]');
const upBg = await pg.evaluate(() => getComputedStyle(document.querySelector('[data-gcdc-up]')).backgroundColor);
ok(upBg === 'rgb(255, 255, 255)', 'folder Upload buttons are off navy (white with an amber edge)', upBg);
ok(await pg.evaluate(() => document.querySelectorAll('[data-gcdc-mv]').length === 3 && /may be misfiled/.test(document.querySelector('[data-gcdc-recheck]').textContent) && window.__docs[0].cat === 'Sub Docs'), 'each file row has "Move to…"; Sub Docs says "🔎 Re-check filing (1 may be misfiled)" — nothing moved by itself');
await pg.click('[data-gcdc-recheck]');
await pg.waitForSelector('[data-gcdc-sug="d1"]');
const sug = await pg.textContent('[data-gcdc-rcbox]');
ok(/looks like a Customer proposal — move to Contracts\?/.test(sug) && !/Ridgeline/.test(sug) && (await pg.evaluate(() => window.__docs[0].cat)) === 'Sub Docs', 'Re-check: "This looks like a Customer proposal — move to Contracts?" (the real sub scope is left alone; still nothing moved)', sug);
await pg.screenshot({ path: path.join(SHOTS, 'folders-recheck-desktop.png') });
await pg.click('[data-gcdc-sug="d1"] [data-gcdc-sugmove]');
await pg.waitForFunction(() => window.__docs[0].cat === 'Contracts');
ok(await pg.evaluate(() => window.__docs[0].docMoves.slice(-1)[0].to === 'Contracts' && /can be picked/.test(document.querySelector('[data-gcdc-rcbox]').textContent)), 'one tap → Contracts, logged; 👁 / 📣 can be picked');
await pg.click('[data-gcdc-toast] [data-gcdc-undo]');
await pg.waitForFunction(() => window.__docs[0].cat === 'Sub Docs');
ok(true, '↩ Undo → back in Sub Docs');
await pg.click('[data-gcdc-mv="d3"]');
await pg.waitForSelector('[data-gcdc-mvbox="d3"]');
await pg.selectOption('[data-gcdc-mvbox="d3"] [data-gcdc-mvsel]', 'Sub Docs');
ok(/🔒 After the move:/.test(await pg.textContent('[data-gcdc-mvbox="d3"]')), 'Move to… shows the lock BEFORE moving ("🔒 After the move: …")');
await pg.screenshot({ path: path.join(SHOTS, 'folders-moveto-desktop.png') });
await pg.click('[data-gcdc-mvbox="d3"] [data-gcdc-mvgo]');
await pg.waitForFunction(() => window.__docs[2].cat === 'Sub Docs');
ok(await pg.evaluate(() => window.__docs[2].portalShare === false && window.__docs[2].docShare === 'crm' && window.__docs[2].docMoves.length === 1), 'Move to… Sub Docs: locked (CRM only), logged');
await pg.click('[data-gcdc-toast] [data-gcdc-undo]');
await pg.waitForFunction(() => window.__docs[2].cat === 'Contracts');
ok(true, '↩ Undo → back in Contracts');
/* 3. Documents that need a home */
await pg.evaluate(() => {
  document.getElementById('folders').remove(); const t = document.querySelector('[data-gcdc-toast]'); if (t) t.remove();
  const body = document.createElement('div'); body.id = 'nj'; body.style.cssText = 'max-width:760px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px'; document.body.appendChild(body);
  window.__queued = [];
  window._gcDocClass.needsJob(body, window.__docs.filter(d => !d.pid), { jobs: '<option value="p1">Maple Court Apartments · PO T999</option>', setDoc: window._gcPostDoc._setDoc, queue: q => window.__queued.push(q.id), ensureRef: d => Promise.resolve(d.ref || ''), docName: d => d.name });
});
await pg.waitForFunction(() => !/Reading it first/.test(document.getElementById('nj').textContent));
const nj = await pg.evaluate(() => [...document.querySelectorAll('[data-gcdc-nj]')].map(r => r.getAttribute('data-gcdc-nj') + ':' + (r.querySelector('[data-gcdc-tosub]') ? 'sub' : '') + (r.querySelector('[data-gcdc-job]') && !r.querySelector('[data-gcdc-jobwrap]') ? 'job' : '')));
ok(nj.join(',') === 'n1:sub,n2:sub,n3:sub,n4:sub,n5:,n6:job', 'agreement / workers’ comp / license / image.jpg (read: a COI, Ridgeline) → "File to Ridgeline Framing LLC’s documents"; PDFfiller (a W-9, sub unknown) → Other…; the sub invoice (PO T999) → "Pick the job"', nj);
ok(/File all 4 to Ridgeline Framing LLC/.test(await pg.textContent('[data-gcdc-bulk]')), 'bulk: "File all 4 to Ridgeline Framing LLC’s documents"');
ok(await pg.evaluate(() => window.__calls.filter(c => /doc-post/.test(c.url)).map(c => c.body.items[0].name).sort().join('|') === 'PDFfiller.pdf|image.jpg' && !!document.querySelector('[data-gcdc-nj="n3"] img.gcdc-th') && /Certificate of insurance/.test(document.querySelector('[data-gcdc-nj="n4"]').textContent)), 'only the generic names were read first; a thumbnail + the guess are shown');
await pg.screenshot({ path: path.join(SHOTS, 'needs-home-desktop.png') });
await pg.click('[data-gcdc-all]');
await pg.waitForFunction(() => document.querySelectorAll('[data-gcdc-nj] .nm').length && [...document.querySelectorAll('[data-gcdc-nj]')].filter(r => /✅/.test(r.textContent)).length === 4);
const filed = await pg.evaluate(() => { const v = JSON.parse(localStorage.getItem('gc_sub_docs') || '{}'); const s1 = v.s1 || {}; return { keys: Object.keys(s1).sort().join(','), files: (s1.files || []).length, arch: window.__docs.filter(d => d.archived && d.movedToSub).map(d => d.id).sort().join(','), read: window.__calls.filter(c => /sub-doc-read/.test(c.url)).map(c => c.body.kind + ':' + c.body.subId).sort().join(',') }; });
ok(filed.keys === 'agreement,coi,files,license,wc' && filed.files === 4 && filed.arch === 'n1,n2,n3,n4' && filed.read === 'coi:s1,coi:s1', 'filed on the sub’s documents (agreement, COI, license, workers’ comp); the COI reader runs for the expiry; the job list copies are archived, not deleted', filed);
await pg.screenshot({ path: path.join(SHOTS, 'needs-home-filed-desktop.png') });
await pg.click('[data-gcdc-toast] [data-gcdc-undo]');
await pg.waitForFunction(() => !window.__docs.some(d => d.archived));
ok(await pg.evaluate(() => { const v = JSON.parse(localStorage.getItem('gc_sub_docs') || '{}'); return !(v.s1 && v.s1.files && v.s1.files.length); }), '↩ Undo: back in the list, off the sub');
await pg.selectOption('[data-gcdc-nj="n6"] [data-gcdc-job]', 'p1');
await pg.waitForFunction(() => window.__queued.length === 1);
ok(await pg.evaluate(() => window.__docs[8].pid === 'p1' && window.__queued[0] === 'n6'), 'Pick the job → the sub invoice goes to the job (read there as before)');
ok(errs.length === 0, 'no page errors, no pop-ups', errs);
/* phone */
const ph = await page({ width: 390, height: 844 });
await load(ph);
await ph.evaluate(() => {
  const body = document.createElement('div'); body.id = 'nj'; document.body.appendChild(body);
  window._gcDocClass.needsJob(body, window.__docs.filter(d => !d.pid), { jobs: '<option value="p1">Maple Court Apartments · PO T999</option>', setDoc: window._gcPostDoc._setDoc, queue: () => {}, ensureRef: d => Promise.resolve(d.ref || ''), docName: d => d.name });
});
await ph.waitForFunction(() => !/Reading it first/.test(document.getElementById('nj').textContent));
const sw = await ph.evaluate(() => document.documentElement.scrollWidth);
ok(sw <= 390, 'phone 390: no sideways scroll', sw);
await ph.screenshot({ path: path.join(SHOTS, 'needs-home-phone.png'), fullPage: true });
await ph.evaluate(() => {
  document.getElementById('nj').remove();
  const sh = document.createElement('div'); sh.id = 'gcpd-sheet';
  sh.innerHTML = '<div class="gcpd-card ok" data-card1 style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:12px;padding:10px"><div data-gcpd-line>✅ Customer proposal → the job’s Contracts (PO T999)</div></div>';
  document.body.appendChild(sh); const rec = window.__docs[0]; rec.cat = 'Contracts';
  window._gcDocShare.gcpdPre(rec, { dest: { customer: false }, audience: 'customer' }, { name: rec.name }); window._gcDocShare.gcpdCard(sh.firstChild, rec); window._gcDocClass.cardFolder(sh.firstChild, rec);
});
await ph.screenshot({ path: path.join(SHOTS, 'card-phone.png'), fullPage: true });
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
