// test_CODOCS.mjs <build-dir> — patch CODOCS (owner 12/3: "some of these are company documents overhead etc certifications").
//   A (node): the server rules (netlify/functions/_lib/gcp.js) — the new folders / kinds, staff vs office, never to GCs.
//   B (browser, the offline harness — GC_HARNESS): 📦 Import ZIP with the owner's three files (ApprovalCertificate_…,
//     LetterApproval_…, Logo_Use_GuideLines_…) + job files:
//     · automatic: the three → 🏢 Company documents (Certifications & approvals ×2, Brand & marketing); job files unchanged;
//     · the per-file / per-folder / "Where do the files go?" pulldowns offer 🏢 Company documents; a company row has the
//       company categories and no portal box; the footer says "3 to company documents";
//     · Import → three documents in the company library (gc-portal docs-add, answered by the same rules), none on a job, none in
//       ✅ Approvals' needs-a-job card, none in the GC view, none in the job documents (customer portal);
//     · 🏢 Open Company documents → the 🏅 Certifications & approvals folder lists them;
//     · the office on a phone: 📥 Place offers 🏢 Company documents; the preview fits the phone; a PM gets no company choice;
//     · 📂 Unsorted "Put in →" 🏢 Company documents files it and archives the job copy;
//     · no alert / confirm / prompt, no page errors.
// Usage: node test_CODOCS.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist/jszip.min.js)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || process.cwd() + '/vendor/jszip-3.10.1.min.js'   /* the repo's vendored jszip 3.10.1 */;
const build = path.resolve(process.argv[2] || '.');
const FN = path.join(build, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ── A. server rules ─────────────────────────────────────────────────────────── */
const kv = {};
const fakeLib = { kvGet: async k => kv[k], kvCas: async (k, fn) => { const nv = fn(kv[k] === undefined ? undefined : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { value: kv[k] }; }, alertsApi: () => ({ recipients: async () => [] }), sb: async () => ({ ok: false }) };
require.cache[require.resolve(path.join(FN, 'bid-inbox.js'))] = { id: 'bi', filename: 'bi', loaded: true, exports: { _lib: fakeLib } };
require.cache[require.resolve(path.join(FN, 'portal.js'))] = { id: 'po', filename: 'po', loaded: true, exports: { _core: { signRefs: async r => ({}) } } };
const G = require(path.join(FN, '_lib/gcp.js'));
console.log('A. server rules');
{
  const ref = 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', who = { email: 'office@example.test' };
  const c1 = (await G.docAdd({}, { kind: 'cert', folder: 'certs', title: 'ApprovalCertificate_NAT-F354731-1', ref, name: 'ApprovalCertificate_NAT-F354731-1.pdf', access: 'all', shareGc: false, from: 'zip-import' }, who)).out;
  const o1 = (await G.docAdd({}, { kind: 'overhead', folder: 'overhead', title: 'Office lease 2027', ref, name: 'Office lease 2027.pdf', access: 'office', shareGc: false }, who)).out;
  const all = await G.companyDocs(true), rc = all.find(d => d.id === c1.doc.id), ro = all.find(d => d.id === o1.doc.id);
  ok(c1.ok && rc.folder === 'certs' && rc.kind === 'cert' && rc.from === 'zip-import' && G.docFolder(rc) === 'certs', 'docs-add keeps the new folder "certs", kind "cert" and where it came from', rc);
  ok(G.docFolder(ro) === 'overhead' && G.DOC_FOLDERS.certs === 'Certifications & approvals' && G.DOC_FOLDERS.overhead === 'Overhead' && G.docFolder({ kind: 'cert' }) === 'certs', 'the new folders / kinds are known to the server', G.DOC_FOLDERS);
  const staff = G.docsForStaff(await G.companyDocs(false), 'staff').map(d => d.title), office = G.docsForStaff(await G.companyDocs(true), 'office').map(d => d.title);
  ok(staff.includes('ApprovalCertificate_NAT-F354731-1') && !staff.includes('Office lease 2027') && office.includes('Office lease 2027'), 'staff see the certification; an overhead lease is admin + office only', { staff, office });
  ok(!G.docsForGc(await G.companyDocs()).length, 'nothing filed here reaches a GC link (shareGc false)');
}

/* ── B. browser ──────────────────────────────────────────────────────────────── */
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), OFFICE = acct('Office Demo'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
const P = (id, name, client, address, po) => ({ id, name, client, address, po, pm: 'Demo PM', status: 'Active', updatedAt: ago(1) });
H.cset('projects', [P('P1', 'Kitchen - Maple', 'Sample Homeowner A', '123 Demo St, Memphis, TN', 'H138'), P('P2', 'Roof - Sample', 'Sample Homeowner B', '202 Demo Ave, Memphis, TN', 'K791')]);
const UREF = 'sb:crm-files/' + 'c'.repeat(64) + '.pdf';
H.cset('projectDocs', [{ id: 'UNS1', pid: 'P2', name: 'Contractor License TN 2027.pdf', cat: '📂 Unsorted', unsorted: true, type: 'application/pdf', ref: UREF, size: 900, uploaded: ago(1).slice(0, 10), uploadedAt: ago(1), docRead: { at: ago(1), by: 'CRM', via: 'intake', kind: 'unsorted' }, portalShare: false }]);
H.cset('schedule', []); H.cset('leads', []);

function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const OWNER3 = ['ApprovalCertificate_NAT-F354731-1.pdf', 'LetterApproval_NAT-F354731-1.pdf', 'Logo_Use_GuideLines_NAT-F354731-1.pdf'];
const z = new JSZip();
z.file(OWNER3[0], pdf('Approval certificate number F354731'));
z.file(OWNER3[1], pdf('Letter of approval'));
z.file(OWNER3[2], pdf('How to use the mark'));
z.file('123 Demo St/contract.pdf', pdf('Construction contract'));
z.file('misc/random.pdf', pdf('Nothing in here names a job'));
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });

/* the gc-portal docs-* actions, answered by the same server rules (level by the harness account's role) */
const SRV = { list: [], n: 0, adds: [] };
async function mockPortal(c){
  await c.ctx.route('**/.netlify/functions/gc-portal', async r => {
    const req = r.request(); const tok = (req.headers()['authorization'] || '').replace(/^Bearer /, '');
    const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(tok); const em = m && Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === m[1]);
    const role = em ? H.ACCOUNTS[em].role : ''; const lvl = role === 'admin' ? 'admin' : role === 'office' ? 'office' : role ? 'staff' : '';
    const J = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (!lvl) return J(401, { ok: false, error: 'Sign in' });
    let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) {}
    if (b.action === 'docs-list') return J(200, { ok: true, level: lvl, docs: G.docsForStaff(lvl === 'staff' ? SRV.list.filter(G.docLive) : SRV.list, lvl), kinds: G.DOC_KINDS, folders: G.DOC_FOLDERS, cfg: G.cfgClean({}) });
    if (/^docs-(add|flags|remove|cfg)$/.test(b.action) && lvl === 'staff') return J(403, { ok: false, error: 'Only an admin or the office can change the company documents.' });
    if (b.action === 'docs-add') {
      const kind = G.DOC_KINDS[b.kind] ? b.kind : 'other';
      const rec = { id: 'CDOC_' + (++SRV.n), kind, title: b.title, ref: b.ref, name: b.name, type: b.type, expires: '', at: new Date().toISOString(), by: em, current: true };
      if (G.DOC_FOLDERS[b.folder]) rec.folder = b.folder; if (b.access === 'all' || b.access === 'office') rec.access = b.access; if (typeof b.shareGc === 'boolean') rec.shareGc = b.shareGc; if (b.from) rec.from = b.from;
      G.docApplyAdd(SRV.list, rec, b); SRV.adds.push(b);
      return J(200, { ok: true, doc: G.docOut(rec), replaced: [], coiQueued: 0 });
    }
    return J(200, { ok: true });
  });
}
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await c.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await mockPortal(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcZipImport && !!window._gcCompanyLib, null, 45000);
  await sleep(1500);
  return c;
}
const st = c => c.ev(() => window._gcZipImport.state());
const byName = (S, n) => S.rows.find(r => r.name === n) || {};
async function loadZip(c, buf){
  await c.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'owner.zip', mimeType: 'application/zip', buffer: buf });
  return H.waitFor(c, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 20000);
}

try {
  console.log('B. 📦 Import ZIP — admin, desktop');
  const a = await computer(NICK, 'nick');
  await a.ev(() => window._gcCompanyLib.refresh());
  await a.ev(() => window._gcZipImport.open());
  await H.waitFor(a, () => !!document.querySelector('#gczi-ov [data-zi="mode"]'), null, 8000);
  const modeOpts = await a.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi="mode"] option')].map(o => o.value + '|' + o.textContent));
  ok(modeOpts.some(t => /^__co\|🏢 All to company documents/.test(t)), '"Where do the files go?" offers 🏢 All to company documents', modeOpts.slice(0, 3));
  const S = await loadZip(a, ZIPBUF);
  const co = OWNER3.map(n => byName(S, n));
  ok(co.every(r => r.pid === '__co' && r.auto && r.auto.pid === '__co'), 'automatic: the three owner files → 🏢 Company documents', co.map(r => [r.name, r.pid, r.auto]));
  ok(co[0].coCat === 'certs' && co[1].coCat === 'certs' && co[2].coCat === 'brand', 'categories: ApprovalCertificate / LetterApproval → Certifications & approvals; Logo guidelines → Brand & marketing', co.map(r => r.coCat));
  ok(byName(S, 'contract.pdf').pid === 'P1' && byName(S, 'contract.pdf').cat === 'Contracts' && byName(S, 'contract.pdf').portal === true && byName(S, 'random.pdf').pid === '', 'job files unchanged: contract.pdf → P1 (Contracts, portal on); random.pdf → needs a job', S.rows.map(r => [r.name, r.pid, r.cat, r.portal]));
  const dom = await a.ev(names => names.map(n => {
    const row = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => x.querySelector('.fn').textContent.startsWith(n)); if (!row) return null;
    const js = row.querySelector('[data-zi-job]'), cs = row.querySelector('[data-zi-cocat]');
    return { job: js && js.value, jobOpt: js && [...js.options].some(o => o.value === '__co' && /🏢 Company documents \(not a job\)/.test(o.textContent)), portal: !!row.querySelector('[data-zi-portal]'), cat: cs && cs.options[cs.selectedIndex].textContent, cats: cs && [...cs.options].map(o => o.textContent), how: row.querySelector('.tag') && row.querySelector('.tag').textContent, txt: row.innerText };
  }), OWNER3);
  ok(dom.every(d => d && d.job === '__co' && d.jobOpt), 'each file\'s job pulldown offers and shows 🏢 Company documents (not a job)', dom);
  ok(dom.every(d => d && !d.portal && !/Show in the customer/.test(d.txt)), 'a company row has no "Show in the customer\'s portal" box', dom.map(d => d && d.txt));
  ok(dom[0].cat === 'Certifications & approvals' && dom[2].cat === 'Brand & marketing' && dom[0].cats.join('|') === 'Certifications & approvals|Licenses|Insurance & bonding|Tax & W-9|Brand & marketing|Overhead (bills, contracts, leases, subscriptions)|Policies & safety|Résumé / hiring|Other' /* STALE: patch DOCNAMES added Résumé / hiring (Admin / Owner + Office Manager) */, 'the category pulldown switches to the company categories', dom.map(d => d && d.cat));
  ok(/company document/.test(dom[0].how) && !/needs a job/.test(dom[0].how), 'the row says why (company document — …), not "needs a job"', dom[0].how);
  const fold = await a.ev(() => { const g = [...document.querySelectorAll('#gczi-ov .grp')].find(x => /top level/.test(x.querySelector('.gh b').textContent)); const sel = g && g.querySelector('[data-zi-fold]'); return sel && { v: sel.value, has: [...sel.options].some(o => o.value === '__co') }; });
  ok(fold && fold.v === '__co' && fold.has, 'the "(top level)" folder pulldown shows 🏢 Company documents', fold);
  const foot = await a.ev(() => document.querySelector('#gczi-ov .foot').innerText);
  ok(/Import 5 files/.test(foot) && /1 to jobs · 3 to company documents · 1 need a job/.test(foot), 'footer: "1 to jobs · 3 to company documents · 1 need a job"', foot);
  /* a person can always change it: logo → Other and back; the contract → company and back */
  const lid = await a.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => /Logo_Use/.test(x.textContent)).getAttribute('data-zi-row'));
  await a.page().selectOption('#gczi-ov [data-zi-cocat="' + lid + '"]', 'other'); await sleep(200);
  ok(byName(await st(a), OWNER3[2]).coCat === 'other', 'the category can be changed');
  await a.page().selectOption('#gczi-ov [data-zi-cocat="' + lid + '"]', 'brand'); await sleep(200);
  const cid = await a.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => /contract\.pdf/.test(x.textContent)).getAttribute('data-zi-row'));
  await a.page().selectOption('#gczi-ov [data-zi-job="' + cid + '"]', '__co'); await sleep(250);
  const cRow = await a.ev(id => { const r = document.querySelector('#gczi-ov [data-zi-row="' + id + '"]'); return { portal: !!r.querySelector('[data-zi-portal]'), co: !!r.querySelector('[data-zi-cocat]') }; }, cid);
  ok(!cRow.portal && cRow.co, 'picking 🏢 for a job file hides its portal box and shows the company categories', cRow);
  await a.page().selectOption('#gczi-ov [data-zi-job="' + cid + '"]', 'P1'); await sleep(250);
  const cRow2 = await a.ev(id => { const r = document.querySelector('#gczi-ov [data-zi-row="' + id + '"]'); return { portal: !!r.querySelector('[data-zi-portal]'), cat: r.querySelector('[data-zi-cat]') && r.querySelector('[data-zi-cat]').value }; }, cid);
  ok(cRow2.portal && cRow2.cat === 'Contracts', 'back to the job: the portal box and the job categories return', cRow2);

  const errs0 = a.errs.length;
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  const sum = await H.waitFor(a, () => window._gcZipImport.state().done ? document.querySelector('#gczi-ov .sum').innerText : null, null, 60000);
  console.log('    ' + String(sum).replace(/\n/g, ' | '));
  ok(/1 file put on 1 job/.test(sum) && /3 files filed in Company documents/.test(sum) && /1 file need/.test(sum), 'Import: 1 on a job, 3 filed in Company documents, 1 to the office', sum);
  const adds = SRV.adds.map(b => [b.name, b.folder, b.kind, b.access, b.shareGc, b.from, /^sb:crm-files\/[0-9a-f]{64}\./.test(b.ref)]);
  ok(SRV.adds.length === 3 && SRV.adds.every(b => b.shareGc === false && b.sendToGcs === false && b.from === 'zip-import' && /^sb:crm-files\/[0-9a-f]{64}\./.test(b.ref)), 'three docs-add calls — file-store refs, shareGc false, from zip-import', adds);
  ok(adds.filter(x => x[1] === 'certs').length === 2 && adds.some(x => /Logo/.test(x[0]) && x[1] === 'marketing'), 'folders: 🏅 Certifications & approvals ×2, Marketing (brand) ×1', adds);
  const pdocs = await a.ev(async () => (await window.idbGet('projectDocs')) || []);
  ok(!pdocs.some(d => OWNER3.includes(d.name)) && pdocs.some(d => d.name === 'contract.pdf' && d.pid === 'P1'), 'none of the company files is on a job (job documents / customer portal); the contract is on P1', pdocs.map(d => [d.name, d.pid]));
  ok(!G.docsForGc(SRV.list).length, 'none is in the GC view');
  await sleep(3000);
  const LOG = (H.cget('gc_zip_import') || [])[0] || { files: [] };
  const lf = LOG.files.filter(f => OWNER3.includes(f.name));
  ok(lf.length === 3 && lf.every(f => f.company && !f.ref && !f.pid && !f.queued && f.companyDocId) && LOG.counts && LOG.counts.company === 3 && LOG.counts.waiting === 1, 'the import log: each company file with its category + library id, no job, not queued', { lf, c: LOG.counts });
  await a.ev(() => window._gcZipImport.refresh());
  const items = await a.ev(() => window._gcZipImport.items().map(i => i.b.files.filter(f => f.ref && !f.pid && !f.company).map(f => f.name)));
  ok(items.length === 1 && items[0].length === 1 && items[0][0] === 'random.pdf', '✅ Approvals\' needs-a-job card has only random.pdf (never the company files)', items);
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="codocs"]').click());
  const lib = await H.waitFor(a, () => { const b = document.getElementById('gc-cl-ov'); if (!b) return null; const t = b.innerText; return /ApprovalCertificate_NAT-F354731-1/.test(t) ? (document.getElementById('gczi-ov') ? 'ZIP SHEET STILL OPEN ' : '') + t : null; }, null, 15000);
  ok(!!lib && /🏅 Certifications & approvals/.test(lib) && /LetterApproval_NAT-F354731-1/.test(lib) && !/Logo_Use/.test(lib) && !/^ZIP SHEET/.test(lib), '🏢 Open Company documents → 🏅 Certifications & approvals lists the two papers', lib && lib.slice(0, 400));
  await a.ev(() => { const b = [...document.querySelectorAll('#gc-cl [data-cl="folder"]')].find(x => x.getAttribute('data-id') === 'marketing'); b.click(); });
  ok(/Logo_Use_GuideLines_NAT-F354731-1/.test(await a.ev(() => document.getElementById('gc-cl-ov').innerText)), 'Marketing folder lists the logo guidelines');
  await a.ev(() => document.getElementById('gc-cl-x').click());
  ok(a.errs.length === errs0, 'admin: no page errors', a.errs.slice(errs0, errs0 + 3));

  console.log('C. 📂 Unsorted "Put in →" 🏢 Company documents');
  await a.ev(() => { window._gcOpenProject = { id: 'P2' }; window._gcDocUnify.place(); });   /* the job page of P2 (openPid) */
  const uo = await H.waitFor(a, () => { const h = window._gcDocUnify.host('P2'); const sel = h.querySelector('[data-gcdu-u="UNS1"] [data-gcdu-put]'); return sel ? [...sel.options].map(o => o.value + '|' + o.textContent) : null; }, null, 15000);
  ok(uo && uo.some(t => t === 'co|🏢 Company documents (not a job)'), 'Put in → offers 🏢 Company documents (not a job)', uo && uo.slice(-4));
  await a.ev(() => window._gcDocUnify.putIn(window._gcDocUnify._docs().find(d => d.id === 'UNS1'), 'co'));
  const ud = await H.waitFor(a, () => { const d = window._gcDocUnify._docs().find(x => x.id === 'UNS1'); return d && d.archived ? d : null; }, null, 15000);
  const ua = SRV.adds[SRV.adds.length - 1];
  ok(ud && ud.archived === true && ud.unsorted === false && ud.movedToCompany && ud.movedToCompany.folder === 'licenses' && ua.ref === UREF && ua.folder === 'licenses' && ua.from === 'unsorted', 'filed in Company documents › Licenses; the job copy archived (kept)', { ud: ud && { a: ud.archived, m: ud.movedToCompany }, ua });

  console.log('D. the office on a phone; a PM');
  const o = await computer(OFFICE, 'office', true);
  await o.ev(() => window._gcZipImport.refresh());
  const it = await H.waitFor(o, () => window._gcZipImport.items().length ? window._gcZipImport.items()[0].b.id : null, null, 20000);
  await o.ev(id => window._gcZipImport.openPlace(id), it);
  const popts = await H.waitFor(o, () => { const s = document.querySelector('#gczi-place [data-zp-job]'); return s ? [...s.options].map(x => x.value) : null; }, null, 8000);
  ok(popts && popts.includes('__co'), 'office: 📥 Place offers 🏢 Company documents too', popts);
  await o.ev(() => { document.getElementById('gczi-place').remove(); window._gcZipImport.open(); });
  await loadZip(o, ZIPBUF);
  const ph = await o.ev(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, ov: document.getElementById('gczi-ov').scrollWidth, ovw: document.getElementById('gczi-ov').clientWidth, co: document.querySelectorAll('#gczi-ov [data-zi-cocat]').length, portalCo: [...document.querySelectorAll('#gczi-ov [data-zi-row]')].filter(r => r.querySelector('[data-zi-cocat]') && r.querySelector('[data-zi-portal]')).length }));
  ok(ph.sw <= ph.iw + 1 && ph.ov <= ph.ovw + 1 && ph.co === 3 && ph.portalCo === 0, 'phone: the preview fits, 3 company rows, no portal box on them', ph);
  ok(o.errs.length === 0, 'office: no page errors', o.errs.slice(0, 3));
  const p = await computer(PM, 'pm');
  await p.ev(() => window._gcZipImport.open());
  const pmMode = await p.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi="mode"] option')].some(o => o.value === '__co'));
  const SP = await loadZip(p, ZIPBUF);
  const pmRow = await p.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-job]')].some(s => [...s.options].some(o => o.value === '__co')));
  ok(!pmMode && !pmRow && OWNER3.every(n => byName(SP, n).pid === ''), 'PM: no company choice (admins + office only) — the files wait for the office', { pmMode, pmRow, p: OWNER3.map(n => byName(SP, n).pid) });
  ok(p.errs.length === 0, 'PM: no page errors', p.errs.slice(0, 3));
  ok(a.dialogs.length === 0 && o.dialogs.length === 0 && p.dialogs.length === 0, 'no alert / confirm / prompt anywhere', a.dialogs.concat(o.dialogs, p.dialogs));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`CODOCS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
