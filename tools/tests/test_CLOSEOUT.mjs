// test_CLOSEOUT.mjs <build-dir> — patch CLOSEOUT (📦 closeout documents on the job) + patch WARRANTY (one warranty per job type,
// replacing the old warranty papers). Offline harness, made-up data, no real names / e-mails / amounts.
//   A. node: the blocks + edits are in index.html; the old warranty ids are only archived / aliased.
//   B. warranty (desk, admin): every type renders its own wording with the core terms (paid in full, exclusions, remedy cap, notice);
//      Work covered = the estimate's lines in words, never a price; contract term vs "contract silent — 1 year"; mitigation never
//      promises dry / mold-free; an unknown type → the general template; commercial names the GC / owner and both POs; 📚 Documents
//      offers one warranty (the old three under Old versions, an uploaded warranty superseded), gcb_warranty → the new paper;
//      AUT3's warrantyOf follows it; the template editor (owner) saves + archives the version it replaces; the attorney note is in the
//      editor only. Screenshots warranty_<type>.png.
//   C. closeout (desk): the sheet lists the closeout papers with a status; upload; ✨ make the warranty; nothing is sent without a
//      click; send → send-email jobshare (mocked) with the ticked papers to the ticked contact, logged on the job; a sub's invoice is
//      never listed. Screenshots closeout.png, closeout_send.png.
//   D. phone: the sheet fits a phone (no sideways scroll).
// Usage: node test_CLOSEOUT.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs; GC_SHOTS = screenshots dir)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/';
const build = process.argv[2];
if (!build) { console.error('usage: node test_CLOSEOUT.mjs <dir with index.html>'); process.exit(2); }
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. node');
const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(t.includes('<script id="gc-patch-closeout">') && t.includes('<script id="gc-patch-warranty">'), 'the CLOSEOUT and WARRANTY blocks are in index.html');
ok((t.match(/patch WARRANTY/g) || []).length >= 12, 'the warranty edits are in (gcDocLib, DOCS3, _gcDocLib, AUT3)', (t.match(/patch WARRANTY/g) || []).length);
ok(!/\['warranty_res', 'Residential Warranty/.test(t) && /\['warranty_res_v1', 'Old version/.test(t), '📚 Documents no longer offers the old residential warranty (it is under Old versions)');
ok(/case 'warranty_res_v1':/.test(t) && /ARCHIVED VERSION/.test(t), 'the old generators are kept, marked ARCHIVED');

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const PDF = 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK';
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', role: 'Project Manager', active: true }]);
  const base = { pm: 'Demo PM', status: 'Complete', pct: 100, completedAt: '2026-11-02', contract: 1000, updatedAt: ago(2) };
  H.cset('projects', [
    Object.assign({}, base, { id: 'J1', autoPO: 'H393', name: 'Sample Ceilings', client: 'Sample GC LLC', clientEmail: 'billing@example.com', address: '1 Demo Way, Memphis, TN 38103', type: 'Commercial', isCommercial: true, gcJob: true, gcName: 'Sample GC LLC', ownerName: 'Sample Owner Co',
      gcContacts: [{ name: 'GC Project Manager', email: 'gcpm@example.com', role: 'PM' }], customerPO: '4500-778', customerJobNo: 'GC-22-118', estId: 'E1', warrantyTerm: { months: 24, note: 'Subcontract §12' } }),
    Object.assign({}, base, { id: 'J2', autoPO: 'H394', name: 'Sample Kitchen', client: 'Sample Homeowner', clientEmail: 'home@example.com', address: '2 Demo St, Olive Branch, MS 38654', type: 'Residential Reno', estId: 'E2' }),
    Object.assign({}, base, { id: 'J3', autoPO: 'H395', name: 'Sample Water Loss', client: 'Sample Family', address: '3 Demo Ln, Memphis, TN', type: 'Mitigation', companyId: 'mitigation', scope: 'Water extraction\nDrying equipment for 3 days\nRemove wet drywall 2 ft flood cut' }),
    Object.assign({}, base, { id: 'J4', autoPO: 'H396', name: 'Sample Abatement', client: 'Sample School', address: '4 Demo Rd, West Memphis, AR', type: 'Environmental', companyId: 'environmental', scope: 'Asbestos floor tile removal' }),
    Object.assign({}, base, { id: 'J5', autoPO: 'H397', name: 'Sample Roof', client: 'Sample Homeowner Two', address: '5 Demo Ct, Bartlett, TN', type: 'Roofing', scope: 'Tear off and replace shingles' }),
    Object.assign({}, base, { id: 'J6', autoPO: 'H398', name: 'Sample Paint', client: 'Sample Owner Three', address: '6 Demo Ave', type: 'Painting' }),
    Object.assign({}, base, { id: 'J7', autoPO: 'H399', name: 'Sample Odd Job', client: 'Sample Owner Four', address: '7 Demo Pl', type: 'Zzz' }),
    Object.assign({}, base, { id: 'J8', autoPO: 'H400', name: 'Sample Claim Rebuild', client: 'Sample Owner Five', address: '8 Demo Way, Memphis, TN', type: 'Insurance claim', isInsurance: true, scope: 'Replace kitchen cabinets' })]);
  H.cset('estimates', [
    { id: 'E1', pid: 'J1', name: 'Sample Ceilings', lines: [{ cat: 'Ceilings', desc: 'Install 2x4 acoustical ceiling grid and tile', qty: 4000, unit: 'sf', price: 3.25, total: 13000 }, { cat: 'Drywall', desc: 'Hang and finish drywall soffits $2,400', qty: 1, price: 2400 }] },
    { id: 'E2', pid: 'J2', name: 'Sample Kitchen', lines: [{ cat: 'Cabinets', desc: 'Install base and wall cabinets', price: 5500 }, { cat: 'Tile', desc: 'Backsplash tile @ 18.50 / sf', price: 900 }] }]);
  H.cset('projectDocs', [
    { id: 'D1', projectId: 'J1', pid: 'J1', name: 'O&M Manual - ceilings.pdf', category: 'Closeout', fileName: 'O&M Manual - ceilings.pdf', fileType: 'application/pdf', data: PDF, uploaded: '2026-11-03' },
    { id: 'D2', projectId: 'J1', pid: 'J1', name: 'Sub invoice - Sample Drywall Sub.pdf', category: 'Sub Invoices', type: 'sub', fileName: 'Sub invoice - Sample Drywall Sub.pdf', fileType: 'application/pdf', data: PDF, uploaded: '2026-11-03' },
    { id: 'D4', projectId: 'J1', pid: 'J1', name: 'Sub lien waiver - final - Sample Drywall Sub.pdf', category: 'Lien Waivers', fileName: 'Sub lien waiver - final - Sample Drywall Sub.pdf', fileType: 'application/pdf', data: PDF, uploaded: '2026-11-03' },
    { id: 'D5', projectId: 'J2', pid: 'J2', name: 'Sub lien waiver - final - Sample Tile Sub.pdf', category: 'Lien Waivers', fileName: 'Sub lien waiver - final - Sample Tile Sub.pdf', fileType: 'application/pdf', data: PDF, uploaded: '2026-11-03' },
    { id: 'D3', projectId: 'J1', pid: 'J1', name: 'Ceiling tile manufacturer warranty.pdf', category: 'Closeout', fileName: 'Ceiling tile manufacturer warranty.pdf', fileType: 'application/pdf', data: PDF, uploaded: '2026-11-03' }]);
  H.cset('gc_doc_uploads', { list: [{ id: 'up1', name: 'Warranty Letter 2024', group: 'Closeout', fileName: 'warranty2024.pdf', fileType: 'application/pdf', data: PDF, jobTypes: ['residential', 'commercial', 'insurance'] }, { id: 'up2', name: 'Warranty Registration Card (mine)', group: 'Closeout', fileName: 'reg.pdf', fileType: 'application/pdf', data: PDF }] });
  H.cset('customers', []); H.cset('subs', []); H.cset('vendors', []); H.cset('leads', []); H.cset('invs', []); H.cset('invoices', []); H.cset('expenses', []); H.cset('schedule', []);
}
/* html2pdf stand-in (the CDN is offline here) */
const FAKEH2P = `(() => { window.html2pdf = function(){ var c = { set: function(){ return c; }, from: function(){ return c; }, toPdf: function(){ return c; }, get: function(){ return Promise.resolve({ output: function(){ return new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }); } }); } }; return c; }; })()`;
const OPEN = [];
async function shotHtml(A, html, file){
  const pg = await A.ctx.newPage(); try { await pg.setViewportSize({ width: 860, height: 1100 }); await pg.setContent(html, { waitUntil: 'domcontentloaded', timeout: 10000 }); await pg.screenshot({ path: path.join(SHOTS, file), fullPage: true, scale: 'device' }); } catch (e) { console.log('   (shot ' + file + ': ' + e.message + ')'); } finally { await pg.close().catch(() => {}); }
}
try {
  seed();
  H.onFn('send-email', ({ body }) => ({ ok: true, share: { id: 'sh_' + Math.random().toString(36).slice(2, 8) } }));
  console.log('B. warranty (desk, admin)');
  const A = await H.computer('desk', { build, init: [FAKEH2P] }); OPEN.push(A);
  ok(await H.signIn(A, ADMIN, 60000), 'signed in');
  ok(await H.waitFor(A, () => !!(window._gcWarranty && window._gcCloseout && window._gcDocs3 && (window._crm.projects || []).length >= 8), null, 90000), 'the CRM is up (WARRANTY + CLOSEOUT)');
  await A.ev(() => window._gcWarranty.ready().then(() => 1));
  await H.waitFor(A, () => { window._gcWarranty.prefetch('J1').then(L => { window.__wyL = L; }); return (window.__wyL || []).some(n => /manufacturer/i.test(n)); }, null, 60000);   /* the job's papers have loaded */
  const W8 = await A.ev(() => { const Wy = window._gcWarranty, P = id => window._crm.projects.find(p => p.id === id); const o = {};
    ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8'].forEach(id => { const m = Wy.model(P(id)); o[id] = { k: m.k, html: Wy.html(P(id)), term: m.term, scope: m.scope, intro: m.intro, excl: m.typeExcl }; });
    o.all = Wy.TYPES.map(k => { const m = Wy.model(Object.assign({}, P('J7'), { warrantyType: k })); return { k, intro: m.intro, excl: m.typeExcl.join('|'), html: Wy.html(Object.assign({}, P('J7'), { warrantyType: k })) }; });
    o.legacy5 = Wy.legacyOf(P('J5')); o.aut = window._gcAut3 && window._gcAut3.warrantyOf ? window._gcAut3.warrantyOf(P('J5')) : null;
    return o; });
  ok(W8.J1.k === 'gc_sub' && W8.J2.k === 'residential' && W8.J3.k === 'mitigation' && W8.J4.k === 'environmental' && W8.J5.k === 'roofing' && W8.J6.k === 'painting' && W8.J7.k === 'general' && W8.J8.k === 'insurance', 'the template is picked from the job (GC sub, residential, mitigation, environmental, roofing, painting, unknown → general, insurance)', ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8'].map(k => W8[k].k));
  const intros = new Set(W8.all.map(x => x.intro)), excls = new Set(W8.all.filter(x => x.k !== 'general').map(x => x.excl));
  ok(W8.all.length === 12 && intros.size === 12 && excls.size === 11, 'each of the 12 types has its own wording and its own exclusions', W8.all.map(x => x.k));
  const core = h => /paid in full/i.test(h) && /change orders/.test(h) && /retainage/.test(h) && /Misuse, abuse or neglect/.test(h) && /settlement or structural movement/.test(h) && /Acts of God and natural events are not covered/.test(h) && /Normal wear and tear/.test(h) && /supplied by the owner/.test(h) && /altered, added to or repaired by anyone other than GrayCo/.test(h) && /O&amp;M/.test(h) && /existed before/.test(h) &&
    /repair or replace the defective work, at GrayCo&#39;s option/.test(h) && /consequential, incidental or indirect/.test(h) && /lost profits/.test(h) && /limited to the amount paid to GrayCo for the warranted work/.test(h) &&
    /written notice/.test(h) && /reasonable access to inspect/.test(h) && /back-charges/.test(h) && /not transferable/.test(h) && /void/.test(h) && /Manufacturer warranties/.test(h);
  ok(W8.all.every(x => core(x.html)), 'every type carries paid-in-full, the exclusions, repair-or-replace with the liability cap, and the notice terms', W8.all.filter(x => !core(x.html)).map(x => x.k));
  const ACTS = /Acts of God and natural events are not covered, including but not limited to storms, wind, hail, lightning, tornado, hurricane, flood, earthquake, fire not caused by GrayCo, and other events beyond GrayCo&#39;s control\./;
  ok(W8.all.every(x => ACTS.test(x.html)) && ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8'].every(id => ACTS.test(W8[id].html)), 'every type (and every sample job) excludes Acts of God and natural events, in the owner\'s words', W8.all.filter(x => !ACTS.test(x.html)).map(x => x.k));
  ok(W8.all.every(x => !/attorney/i.test(x.html)), 'no "have your attorney review" on the customer\'s paper');
  ok(W8.J1.scope.length === 2 && /acoustical ceiling grid/.test(W8.J1.scope.join()) && /Hang and finish drywall soffits/.test(W8.J1.scope.join()) && !/\$|13000|2,400|2400|3\.25/.test(W8.J1.scope.join()) && !/\$\s?\d|13,000|2,400|18\.50/.test(W8.J1.html + W8.J2.html), 'Work covered = the estimate\'s lines in words — no price anywhere', W8.J1.scope.concat(W8.J2.scope));
  ok(/Anything not listed is not covered/.test(W8.J1.html), '"anything not listed is not covered"');
  ok(W8.J1.term.source === 'contract' && W8.J1.term.months === 24 && /Two \(2\) years/.test(W8.J1.html) && /from contract — Subcontract §12/.test(W8.J1.term.note), 'contract term on the job → 2 years, "from contract"', W8.J1.term);
  ok(W8.J2.term.source === 'fallback' && W8.J2.term.months === 12 && W8.J2.term.note === 'contract silent — 1 year' && /One \(1\) year/.test(W8.J2.html), 'no contract term → "contract silent — 1 year"', W8.J2.term);
  ok(W8.J5.term.months === 60 && W8.J5.term.source === 'standard' && W8.legacy5.years === 5 && W8.aut && W8.aut.years === 5, 'roofing on GrayCo\'s own contract: the 5 years GrayCo\'s contract states (AUT3 warrantyOf follows)', [W8.J5.term, W8.aut]);
  ok(/General Contractor/.test(W8.J1.html) && /Sample GC LLC/.test(W8.J1.html) && /Sample Owner Co/.test(W8.J1.html) && /Our PO: H393 · Their PO: 4500-778 · Their job #: GC-22-118/.test(W8.J1.html) && /GrayCo&#39;s scope/.test(W8.J1.html), 'the GC version names the GC, the owner and both POs, and starts at completion of our scope');
  ok(/Ceiling tile manufacturer warranty/.test(W8.J1.html), 'the manufacturer warranty on file is listed (passed through)');
  const mit = W8.J3.html.replace(/<[^>]+>/g, ' ');
  ok(/does not warrant that the property will stay dry/.test(mit) && !/(GrayCo|We) (warrants?|guarantees?) (that )?the (property|home|building) (is|will be|will stay|stays) (dry|mold)/i.test(mit) && !/\bmold[- ]free\b/i.test(mit) && /drying logs/.test(mit) && /new water event/.test(mit) && /follow-up/.test(mit), 'mitigation: no promise of dry / mold-free; work as logged; recurrence excluded; follow-up recommended');
  ok(/clearance/.test(W8.J4.html) && /State of Arkansas/.test(W8.J4.html), 'environmental: clearance-date wording; the job\'s state (AR) governs');
  ok(/hail/.test(W8.J5.html) && /Foot traffic/.test(W8.J5.html) && /Ponding/.test(W8.J5.html), 'roofing: storm / hail / wind, foot traffic, ponding');
  ok(/substrate/.test(W8.J6.html) && /touch-ups/.test(W8.J6.html), 'painting: substrate and touch-up variance');
  ok(/carrier did not approve/.test(W8.J8.html) && /adjuster are not parties/.test(W8.J8.html), 'insurance: our repair only; carrier / adjuster not parties');
  ok(/WORKMANSHIP WARRANTY/.test(W8.J7.html) && /State of Tennessee|state where the work is located/.test(W8.J7.html), 'an unknown type → the general template');
  for (const [k, id] of [['commercial', 'J1'], ['residential', 'J2'], ['mitigation', 'J3'], ['roofing', 'J5']]) await shotHtml(A, k === 'commercial' ? W8.J1.html : W8[id].html, 'warranty_' + k + '.png');

  // 📚 Documents: one warranty, the old ones archived, uploads superseded, gcb_warranty → new
  const DL = await A.ev(async () => { const l = await window._gcDocs3.list(); const w = l.filter(e => /warrant/i.test(e.title)); const h1 = await window._gcDocs3.html('gen:warranty_res', 'J2', true); const h2 = await window._gcDocs3.html('gcb_warranty', 'J5', true);
    let lib = null; try { lib = window._gcDocLib && window._gcDocLib.render ? await window._gcDocLib.render('gcb_warranty', 'J2') : null; } catch (e) { lib = { err: e.message }; }
    return { w: w.map(e => ({ uid: e.uid, t: e.title, g: e.group, cf: e.clientFacing })), h1: String(h1 || ''), h2: String(h2 || ''), lib: lib && (lib.page || lib.err) || '' }; });
  const live = DL.w.filter(e => e.g !== 'Old versions');
  ok(live.some(e => e.uid === 'gen:warranty') && !live.some(e => /^gen:warranty_(res|ins|com)/.test(e.uid)) && !live.some(e => e.uid === 'up:up1'), '📚 Documents offers one warranty (per job type) — no old one outside Old versions', DL.w);
  ok(['gen:warranty_res_v1', 'gen:warranty_ins_v1', 'gen:warranty_com_v1', 'up:up1'].every(u => DL.w.some(e => e.uid === u && e.g === 'Old versions')) && DL.w.some(e => e.uid === 'up:up2' && e.g !== 'Old versions'), 'the old three + the uploaded "Warranty Letter" are under Old versions (a registration card is not)', DL.w);
  ok(/data-gc-warranty="residential"/.test(DL.h1) && /data-gc-warranty="roofing"/.test(DL.h2), 'an old id (gen:warranty_res / gcb_warranty) makes the new paper for the job\'s type');
  ok(/data-gc-warranty="residential"/.test(DL.lib), 'the library\'s gcb_warranty renders the new paper', String(DL.lib).slice(0, 200));

  // the template editor (owner / admin)
  await A.ev(() => window._gcWarranty.editor('residential'));
  ok(await H.waitFor(A, () => !!document.querySelector('#gcwy-ed [data-wy-t="intro"]'), null, 10000), '✏️ Warranty templates opens for an admin');
  ok(await A.ev(() => /have your attorney review before relying on it/.test(document.getElementById('gcwy-ed').textContent)), 'the editor says "Template — have your attorney review before relying on it"');
  await A.page().locator('#gcwy-ed [data-wy-t="intro"]').fill('We stand behind the work we did in your home (edited intro).');
  await A.page().locator('#gcwy-ed [data-wy-a="esave"]').click();
  ok(await (async () => { for (let i = 0; i < 30; i++) { const v = H.cget('gc_warranty_tpls'); if (v && v.types && v.types.residential && /edited intro/.test(v.types.residential.intro) && (v.old || []).length === 1 && /Thank you for choosing GrayCo/.test(v.old[0].tpl.intro)) return true; await sleep(300); } return false; })(), 'saved in gc_warranty_tpls; the replaced wording is kept under old (archived)', H.cget('gc_warranty_tpls'));
  ok(await A.ev(() => /edited intro/.test(window._gcWarranty.html(window._crm.projects.find(p => p.id === 'J2')))), 'new residential warranties use the edited template');
  await A.ev(() => { const o = document.getElementById('gcwy-ed'); if (o) o.remove(); });

  // the staff preview (type override + term source)
  await A.ev(() => window._gcWarranty.open('J1'));
  ok(await H.waitFor(A, () => { const o = document.getElementById('gcwy-ov'); return o && /from contract/.test(o.textContent) && o.querySelector('[data-wy-pv]'); }, null, 10000), '👁 preview shows the term and where it came from ("from contract")');
  await sleep(600);
  await A.page().screenshot({ path: path.join(SHOTS, 'warranty_preview.png'), scale: 'device' }).catch(() => {});
  await A.page().selectOption('#gcwy-ov [data-wy-f="type"]', 'commercial');
  await A.page().locator('#gcwy-ov [data-wy-a="save"]').click();
  ok(await (async () => { for (let i = 0; i < 80; i++) { const p = (H.cget('projects') || []).find(x => x.id === 'J1') || {}; if (p.warrantyType === 'commercial') return true; await sleep(300); } return false; })(), 'staff override of the type → saved on the job', [await A.ev(() => (document.querySelector('#gcwy-ov [data-wy-st]') || {}).textContent), ((H.cget('projects') || []).find(x => x.id === 'J1') || {}).warrantyType, await A.ev(() => (window._crm.projects.find(p => p.id === 'J1') || {}).warrantyType)]);
  await A.ev(() => { const o = document.getElementById('gcwy-ov'); if (o) o.remove(); });

  console.log('C. closeout (desk)');
  await A.ev(() => window._gcCloseout.open('J1'));
  ok(await H.waitFor(A, () => document.querySelectorAll('#gccl-ov .gccl-row[data-status]').length >= 8, null, 20000), 'the 📦 Closeout sheet lists the closeout papers');
  const rows = await A.ev(() => [...document.querySelectorAll('#gccl-ov .gccl-row')].map(r => ({ k: r.getAttribute('data-row'), st: r.getAttribute('data-status'), txt: r.textContent.slice(0, 600) })));
  ok(rows.find(r => r.k === 'om' && r.st === 'on') && rows.find(r => r.k === 'warranty' && r.st === 'gen') && /manufacturer warranty/.test(rows.find(r => r.k === 'om').txt + '')  && rows.some(r => r.st === 'missing'), 'each with a status: on file (O&M) / can be made (warranty) / missing', rows.map(r => r.k + ':' + r.st));
  ok(!(await A.ev(() => /Sub invoice/.test(document.getElementById('gccl-ov').textContent))), 'a sub\'s invoice is never listed');
  await A.page().screenshot({ path: path.join(SHOTS, 'closeout.png'), scale: 'device' }).catch(() => {});
  // upload
  await A.page().setInputFiles('#gccl-ov [data-cl-up="asbuilt"]', { name: 'As-built drawings.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  ok(await H.waitFor(A, () => { const r = document.querySelector('#gccl-ov .gccl-row[data-row="asbuilt"]'); return r && r.getAttribute('data-status') === 'on'; }, null, 20000), '⬆ Upload puts the as-built on file');
  // make the warranty
  await A.ev(() => document.querySelector('#gccl-ov [data-cl-a="gen"][data-row="warranty"]').click());
  ok(await H.waitFor(A, () => { const r = document.querySelector('#gccl-ov .gccl-row[data-row="warranty"]'); return r && r.getAttribute('data-status') === 'on'; }, null, 25000), '✨ Make warranty → saved on the job (on file)', await A.ev(() => (document.querySelector('[data-cl-st]') || {}).textContent));
  // send
  ok(A.fn.filter(f => f.name === 'send-email').length === 0, 'nothing sent by opening / making / uploading');
  ok(await A.ev(() => [...document.querySelectorAll('#gccl-ov [data-cl-ck]')].length >= 3 && [...document.querySelectorAll('#gccl-ov [data-cl-ck]')].every(c => !c.checked)), 'no paper is ticked for you');
  ok(await A.ev(() => { const r = document.querySelector('#gccl-ov .gccl-row[data-row="lien_subs"]'); return !!r && /Sample Drywall Sub/.test(r.textContent) && !r.querySelector('[data-cl-ck]').checked; }), 'the sub\'s lien waiver is listed, not ticked');
  await A.ev(() => { const om = [...document.querySelectorAll('#gccl-ov [data-cl-ck]')].find(c => /O&M/.test(c.closest('li').textContent)); om.click(); const w = document.querySelector('#gccl-ov .gccl-row[data-row="warranty"] [data-cl-ck]'); if (w) w.click();
    document.querySelector('#gccl-ov .gccl-row[data-row="lien_subs"] [data-cl-ck]').click(); });
  await A.ev(() => document.querySelector('#gccl-ov [data-cl-a="send"]').click());
  ok(await H.waitFor(A, () => !!document.querySelector('#gccl-ov [data-cl-send]:not([hidden]) [data-cl-to]'), null, 8000), '✉️ Send closeout package opens the picker');
  ok(await A.ev(() => [...document.querySelectorAll('#gccl-ov [data-cl-to]')].length >= 2 && [...document.querySelectorAll('#gccl-ov [data-cl-to]')].every(c => !c.checked)), 'no recipient is ticked for you (the job\'s contacts are listed)');
  await A.ev(() => { const gc = [...document.querySelectorAll('#gccl-ov [data-cl-to]')].find(c => /gcpm@example\.com/.test(c.closest('label').textContent)); gc.click(); });
  await sleep(300);
  await A.page().screenshot({ path: path.join(SHOTS, 'closeout_send.png'), scale: 'device' }).catch(() => {});
  ok(A.fn.filter(f => f.name === 'send-email').length === 0, 'still nothing sent before the Send click');
  await A.ev(() => document.querySelector('#gccl-ov [data-cl-a="go"]').click());
  ok(await H.waitFor(A, () => /Sent to/.test((document.querySelector('#gccl-ov [data-cl-st]') || {}).textContent || ''), null, 15000), 'sent (staff click)', await A.ev(() => (document.querySelector('#gccl-ov [data-cl-st]') || {}).textContent));
  const se = A.fn.filter(f => f.name === 'send-email');
  ok(se.length === 1 && se[0].body.mode === 'jobshare' && se[0].body.to === 'gcpm@example.com' && se[0].body.pid === 'J1' && se[0].body.closeout === true && se[0].body.items.length === 3 && se[0].body.items.some(i => /O&M/.test(i.name)) && se[0].body.items.some(i => /Sub lien waiver/.test(i.name)) && !se[0].body.items.some(i => /Sub invoice/i.test(i.name)), 'through send-email jobshare (closeout): the ticked papers — the sub lien waiver included, to the GC — never a sub invoice', se.map(f => f.body));
  ok(await (async () => { for (let i = 0; i < 30; i++) { const p = (H.cget('projects') || []).find(x => x.id === 'J1') || {}; if ((p.shareLog || []).some(x => x.closeout === true && x.to === 'gcpm@example.com')) return true; await sleep(300); } return false; })(), 'the send is logged on the job (shareLog, closeout)');
  // a homeowner never gets a sub's lien waiver
  await A.ev(() => { const o = document.getElementById('gccl-ov'); if (o) o.remove(); window._gcCloseout.open('J2'); });
  ok(await H.waitFor(A, () => !!document.querySelector('#gccl-ov .gccl-row[data-row="lien_subs"] [data-cl-ck]'), null, 20000), 'J2 (homeowner): the sub waiver is listed for staff');
  await A.ev(() => document.querySelector('#gccl-ov .gccl-row[data-row="lien_subs"] [data-cl-ck]').click());
  await A.ev(() => document.querySelector('#gccl-ov [data-cl-a="send"]').click());
  await H.waitFor(A, () => !!document.querySelector('#gccl-ov [data-cl-send]:not([hidden]) [data-cl-to]'), null, 8000);
  await A.ev(() => { document.querySelector('#gccl-ov [data-cl-to]').click(); document.querySelector('#gccl-ov [data-cl-a="go"]').click(); });
  ok(await H.waitFor(A, () => /Not sent/.test((document.querySelector('#gccl-ov [data-cl-st]') || {}).textContent || ''), null, 8000) && A.fn.filter(f => f.name === 'send-email').length === 1, 'to the homeowner: not sent (a sub paper never goes to a homeowner)', await A.ev(() => (document.querySelector('#gccl-ov [data-cl-st]') || {}).textContent));
  ok(A.dialogs.filter(d => d.type === 'alert' || d.type === 'confirm').length === 0, 'no alert / confirm', A.dialogs);
  ok(A.errs.length === 0, 'no page errors (desk)', A.errs.slice(0, 5));

  console.log('D. phone');
  const B = await H.computer('phone', { build, init: [FAKEH2P], mobile: true }); OPEN.push(B);
  ok(await H.signIn(B, ADMIN, 60000), 'signed in on a phone');
  ok(await H.waitFor(B, () => !!(window._gcCloseout && (window._crm.projects || []).length >= 8), null, 90000), 'up');
  await B.ev(() => window._gcCloseout.open('J2'));
  ok(await H.waitFor(B, () => document.querySelectorAll('#gccl-ov .gccl-row').length >= 8, null, 20000), 'the sheet opens on a phone');
  ok(await B.ev(() => { const o = document.querySelector('#gccl-ov .gccl-in') || document.getElementById('gccl-ov'); return o.scrollWidth <= o.clientWidth + 2 && document.documentElement.scrollWidth <= window.innerWidth + 2; }), 'phone width: no sideways scroll');
  await B.ev(() => window._gcWarranty.open('J2'));
  ok(await H.waitFor(B, () => { const o = document.querySelector('#gcwy-ov .gcwy-in'); return o && o.scrollWidth <= o.clientWidth + 2; }, null, 10000), 'the warranty preview fits a phone');
  ok(B.errs.length === 0, 'no page errors (phone)', B.errs.slice(0, 5));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
