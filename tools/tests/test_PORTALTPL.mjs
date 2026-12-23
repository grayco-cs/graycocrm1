// test_PORTALTPL.mjs <build-dir> [shot-dir] — patch FIELDDOCS part 2 + patch ESTFLOW: the estimate / contract template "GrayCo — Residential"
// (by role and by the job's type since patch ESTFLOW: every PM / estimator / office / admin gets the same — never by a name).
// Offline harness, made-up people / jobs / estimates; nothing leaves this computer, nothing is sent to a customer.
//   1. the template exists (built in); "default for" = the user record named in its title (one match) — not a name in the code
//   2. the template's HTML: the GrayCo proposal (logo / company header, scope, total, terms, signatures) + PROPOSAL & CONTRACT +
//      "Your GrayCo customer portal: sign in at portal.grayco-cs.com …" + the job's portal link + its QR code, above the signatures
//   3. the default: Steven's NEW estimates → the template (📤 Send's PDF design pre-selected); another estimator's → the GrayCo
//      standard; Steven's estimate from BEFORE the template → unchanged; the estimate's own choice wins (std / template)
//   4. the old template is unchanged: the GrayCo standard proposal (patch ESTIN) is byte-for-byte what it was for the same
//      estimate; gc_proposal_template untouched; no template saved until an admin saves one
//   5. a job with no portal link: making the PDF makes the link (portal.js create — link only, never send-link) and the PDF has it
//   6. the editor (admin): "default for" changed to another person → their estimates default to it, Steven's no longer; saved
//      in gc_kv gc_estimate_templates (a person's edit wins over the built-in)
//   7. Steven on his phone: GrayCo Field → 📐 New estimate → the builder with "📄 Proposal template" = his template; a save
//      stamps estimate.proposalTemplate
//   8. the PDF (html2pdf, like the real send) → page 1 + the portal section rendered with pdf.js → screenshots
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
/* the libraries from the test folder's vendored copies (tools/tests/lib/slice3/vendor), not an old session folder; GC_VENDOR = the old npm layout */
const VENDOR = process.env.GC_VENDOR || '';
const LIBV = path.join(path.dirname(new URL(import.meta.url).pathname), 'lib/slice3/vendor');
const H2P = VENDOR ? path.join(VENDOR, 'html2pdf.js-0.10.1/package/dist/html2pdf.bundle.min.js') : path.join(LIBV, 'html2pdf.bundle.min.js');
const PDFJS = VENDOR ? path.join(VENDOR, 'pdfjs-dist-3.11.174/package/build') : path.join(LIBV, 'pdfjs-3.11.174');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ADM = 'wjohnson@grayco-cs.com', ST = 'sbiffle@grayco-cs.com', OTH = 'pm@grayco-cs.com';
const T43 = 'A'.repeat(20) + 'b'.repeat(23), URL1 = 'https://crm.grayco-cs.com/portal.html#t=' + T43, URL2 = 'https://crm.grayco-cs.com/portal.html#t=' + 'Z'.repeat(43);
const STRIP = 'portal.grayco-cs.com — sign in with your job address';
const TEXT = 'Your GrayCo customer portal: sign in at portal.grayco-cs.com to see all your documents in one place — your contract, change orders, invoices and payments, schedule, photos and warranty.';
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-st', name: 'Steven Sample', email: ST, role: 'Project Manager', phone: '9015550142', active: true },
    { id: 'u-oth', name: 'Other Estimator', email: OTH, role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-2001', autoPO: 'PO-2001', name: 'Sample Bath Remodel', client: 'Sample Homeowner', address: '12 Sample Ln, Bartlett TN', pm: 'Steven Sample', status: 'Estimate', type: 'Remodel', portalUrl: URL1, portalAt: ago(2), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-2002', autoPO: 'PO-2002', name: 'Sample Roof', client: 'Sample Owner Two', address: '14 Sample Ln, Bartlett TN', pm: 'Steven Sample', status: 'Estimate', type: 'Roofing', updatedAt: ago(1) },
    { id: 'P3', po: 'PO-2003', autoPO: 'PO-2003', name: 'Other Kitchen', client: 'Sample Owner Three', address: '16 Sample Ln', pm: 'Other Estimator', status: 'Estimate', type: 'Remodel', portalUrl: URL1.replace('A', 'C'), updatedAt: ago(1) }]);
  const lines = [{ cat: 'Demolition', desc: 'Remove tub and tile', qty: 1, cost: 500, charge: 1800, type: 'labor' }, { cat: 'Tile', desc: 'Porcelain tile walls -- 120 SF', qty: 120, cost: 6, charge: 4200, type: 'labor' }];
  H.cset('estimates', [
    { id: 'E1', pid: 'P1', name: 'Bath remodel', estimator: 'Steven Sample', client: 'Sample Homeowner', address: '12 Sample Ln, Bartlett TN', status: 'Draft', lines, totalCharge: 6000, firstSavedAt: new Date().toISOString(), savedAt: new Date().toISOString() },
    { id: 'E2', pid: 'P3', name: 'Kitchen', estimator: 'Other Estimator', client: 'Sample Owner Three', status: 'Draft', lines, totalCharge: 6000, firstSavedAt: new Date().toISOString(), savedAt: new Date().toISOString() },
    { id: 'E3', pid: 'P1', name: 'Bath (old)', estimator: 'Steven Sample', status: 'sent', lines, totalCharge: 5500, firstSavedAt: '2026-11-01T15:00:00.000Z', savedAt: '2026-11-01T15:00:00.000Z' },
    { id: 'E4', pid: 'P2', name: 'Roof replacement', estimator: 'Steven Sample', client: 'Sample Owner Two', address: '14 Sample Ln, Bartlett TN', status: 'Draft', lines, totalCharge: 6000, firstSavedAt: new Date().toISOString(), savedAt: new Date().toISOString() }]);
  H.cset('projectDocs', []); H.cset('leads', []); H.cset('invs', []); H.cset('cos', []);
  H.cset('gc_proposal_template', { autoSend: false, notes: [], exclusions: [], validDays: 30 });
}
const PORTAL = [];
H.onFn('portal', ({ body }) => { PORTAL.push(body); if (body && body.action === 'create') return { ok: true, url: URL2 }; return { ok: true }; });
H.onFn('portal-sign', () => ({ ok: true, items: [] }));
async function comp(name, email, mobile, dir){
  const A = await H.computer(name, { build: dir || build, mobile, viewport: mobile ? undefined : { width: 1280, height: 900 }, init: mobile ? [() => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone estimate door; this suite keeps checking PHONEEST's sheet / the phone builder behind QUICKEST's kill switch (test_QUICKEST covers the quick form) */ }] : [] });
  await A.ctx.route(/html2pdf/, r => fs.existsSync(H2P) ? r.fulfill({ path: H2P, contentType: 'text/javascript' }) : r.abort());
  await H.signIn(A, email, 9000);
  await H.waitFor(A, d => !!((window._gcEstTpl || d) && window._gcEstPdf && window._gcEstin && (window._crm && window._crm.projects || []).length >= 3 && (window._crm.users || []).length >= 3), !!dir, 60000);
  await sleep(3000);
  return A;
}
const W = [];
try {
  world();
  const A = await comp('ADMIN', ADM, false); W.push(A);
  console.log('1. the template');
  const t1 = await A.ev(() => { const T = window._gcEstTpl, t = T.get('grayco-resi-portal'); return t && { name: t.name, ids: T.defaultIds(t), kind: t.kind, n: T.list().length }; });
  ok(t1 && t1.name === 'GrayCo — Residential', 'the template "GrayCo — Residential" is there', t1);
  ok(t1 && t1.ids.length === 0 && t1.kind === 'residential' && t1.n === 8, '"default for" = by role (no person named) on residential jobs; one built-in per job type, commercial as sub or GC, roofing (8)', t1);
  const est = id => A.ev(id => (window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === id) || null, id);
  await H.waitFor(A, () => (window._gcEstimatesState || window._crm.estimates || []).length >= 4, null, 20000);
  const E = { E1: await est('E1'), E2: await est('E2'), E3: await est('E3'), E4: await est('E4') };
  ok(E.E1 && E.E2 && E.E3 && E.E4, 'the estimates are loaded', Object.keys(E).filter(k => !E[k]));

  console.log('2. the template\'s paper');
  const h1 = await A.ev(e => window._gcEstTpl.html(e), E.E1);
  const pi = h1.indexOf('data-gc-tpl-portal'), si = h1.indexOf('<div class="sig">');
  ok(h1.replace(/<\/?b>/g, '').indexOf(STRIP) >= 0, 'the portal line, word for word', h1.slice(pi, pi + 500));
  ok(h1.indexOf(URL1) < 0 && !/crm\.grayco-cs\.com/.test(h1) && !/data-gc-tpl-nolink/.test(h1) && /<img data-gc-tpl-qr="1" src="data:image\/svg\+xml;base64,/.test(h1) && !/#t=/.test(h1.replace(/src="[^"]*"/g, '')), 'the job\'s own portal link in the QR (crisp SVG; the long link not printed, never crm)');
  ok((h1.match(/data-gc-tpl-portal="1"/g) || []).length === 1 && /data-gc-qr-label="portal"[^>]*>Your GrayCo portal</.test(h1) && /data-gc-qr-label="review"[^>]*>Review us on Google</.test(h1) && (h1.match(/data-gc-review="1"/g) || []).length === 1, 'ONE strip: the portal QR "Your GrayCo portal" + the review QR "Review us on Google"');
  ok(/data-gc-tpl-clause="1"/.test(h1) && h1.indexOf('data-gc-tpl-clause') < h1.indexOf('data-gc-tpl-portal'), 'the portal / documents clause is with the clauses, not in the strip');
  ok(pi > 0 && si > pi, 'the portal section is in the contract, above the signatures', { pi, si });
  ok(/<div class="ptitle">PROPOSAL &amp; CONTRACT<\/div>/.test(h1) && /data-gc-tpl-team/.test(h1) && /Steven Sample/.test(h1) && /\(901\) 555-0142/.test(h1), 'PROPOSAL & CONTRACT; "Your GrayCo team" (estimator + his phone, office, license, review link)');
  ok(/data-gc-logo/.test(h1) && /Scope of Work and Pricing/.test(h1) && /Customer Signature/.test(h1) && /The total amount of this Proposal is: \$6,000\.00/.test(h1), 'the GrayCo proposal under it: logo header, scope, total, signatures');
  ok(!/GC\/Ownership|GC\/owner/.test(h1) && /the Owner/.test(h1) && !/gc-portal-box/.test(h1), 'homeowner wording; the short portal note replaced by the full section');

  console.log('3. who gets it by default');
  const dd = await A.ev(E => { const P = window._gcEstPdf, pj = id => window._crm.projects.find(p => p.id === id); return { e1: P.designDefault(pj('P1'), E.E1), e2: P.designDefault(pj('P3'), E.E2), e3: P.designDefault(pj('P1'), E.E3), e4: P.designDefault(pj('P2'), E.E4),
    std: P.designDefault(pj('P1'), Object.assign({}, E.E1, { proposalTemplate: 'std' })), pick: P.designDefault(pj('P3'), Object.assign({}, E.E2, { proposalTemplate: 'grayco-resi-portal' })) }; }, E);
  ok(dd.e1 === 'tpl:grayco-resi-portal' && dd.e4 === 'tpl:grayco-roofing', 'Steven\'s new residential estimate → GrayCo — Residential; his roof job\'s → GrayCo — Roofing (patch ROOFTPL)', dd);
  ok(dd.e2 === dd.e1, 'another PM\'s residential estimate → the same template (by role, not by name)', dd);
  ok(!/^tpl:/.test(dd.e3), 'Steven\'s estimate from before the template → unchanged', dd);
  ok(!/^tpl:/.test(dd.std) && dd.pick === 'tpl:grayco-resi-portal', 'the estimate\'s own choice wins (standard / the template — available to everyone)', dd);

  /* patch ROOFTPL (owner 12/7: "I need a template for roofing specifically not just residential") */
  console.log('3b. GrayCo — Roofing (residential and commercial roof jobs)');
  const rf = await A.ev(E => { const T = window._gcEstTpl, P = window._gcPropTerms, t = T.get('grayco-roofing'), k = p => T.kindOf(p, null);
    const CP = { id: 'PRC', po: 'PO-RC', autoPO: 'PO-RC', name: 'Sample Warehouse Roof', client: 'Sample Property Co', address: '20 Sample Ln, Bartlett TN', status: 'Estimate', type: 'Roofing', isCommercial: true };
    const RL = [{ cat: 'Roofing', desc: 'Tear-off and architectural shingles', qty: 23, unit: 'SQ', unitPrice: 420, charge: 9660 }, { cat: 'Roofing', desc: 'Underlayment', qty: 23, unit: 'SQ', unitPrice: 40, charge: 920 }];
    const re = Object.assign({}, E.E4, { lines: RL, totalCharge: 10580 }), ce = Object.assign({}, re, { id: 'ERC', pid: 'PRC', client: 'Sample Property Co' });
    const pl = window._crm.projects; window._crm.projects = pl.concat([CP]);
    try {
      const sr = P.state(re), sc = P.state(ce), on = st => st.items.filter(x => x.on);
      const opts = (() => { const s = document.createElement('select'); s.innerHTML = T.optsHtml(''); return [...s.options].map(o => [o.value, o.text]); })();
      return { t: t && { name: t.name, title: t.title, kind: t.kind, portal: !!(t.portal && t.portal.on), byRole: T.byRole(t), ids: T.defaultIds(t) },
        kinds: { roof: k({ type: 'Roofing' }), reroof: k({ type: 'Re-roof' }), shingle: k({ type: 'Shingle replacement' }), comRoof: k(CP), comRoofType: k({ type: 'Commercial Roofing' }),
          insClaim: k({ type: 'Insurance Claim', isInsurance: true, name: 'Storm roof' }), insRoof: k({ type: 'Roofing', isInsurance: true }), stormRoof: k({ type: 'Storm roof' }),
          kitchen: k({ type: 'Kitchen remodel' }), resi: k({ type: 'Residential Reno' }), comTi: k({ type: 'Commercial TI', isCommercial: true }), water: k({ type: 'Water Damage' }), env: k({ type: 'Environmental' }) },
        com: T.forEst(ce) && T.forEst(ce).id,
        r: { key: sr.key, kind: sr.kind, cust: sr.cust, plan: sr.plan.key, notes: on(sr).filter(x => x.sect === 'note').map(x => x.id), excl: on(sr).filter(x => x.sect === 'excl').map(x => x.id), cls: on(sr).filter(x => x.sect === 'clause').map(x => x.id), texts: on(sr).filter(x => x.sect !== 'clause').map(x => x.text) },
        c: { key: sc.key, cust: sc.cust, plan: sc.plan.key },
        label: (() => { const ov = P.editor(); try { const c = ov && ov.querySelector('[data-pr-item="rf_x_struct"] [data-pr-tpl="grayco-roofing"]'), d = ov && ov.querySelector('[data-pr-item="p_n_due"] [data-pr-tpl="grayco-roofing"]'); return c && d ? { text: c.parentNode.textContent.trim(), on: c.checked && d.checked } : null; } finally { if (ov) ov.remove(); } })(), opts };
    } finally { window._crm.projects = pl; }
  }, E);
  ok(rf.t && rf.t.name === 'GrayCo — Roofing' && rf.t.title === 'PROPOSAL & CONTRACT' && rf.t.kind === 'roofing' && rf.t.portal && rf.t.byRole && rf.t.ids.length === 0, 'the built-in "GrayCo — Roofing": PROPOSAL & CONTRACT, the portal section, default by role (no person named)', rf.t);
  ok(rf.kinds.roof === 'roofing' && rf.kinds.reroof === 'roofing' && rf.kinds.shingle === 'roofing' && rf.kinds.comRoof === 'roofing' && rf.kinds.comRoofType === 'roofing', 'roof / re-roof / shingle jobs → roofing — residential AND commercial', rf.kinds);
  ok(rf.kinds.insClaim === 'insurance' && rf.kinds.insRoof === 'insurance' && rf.kinds.stormRoof === 'insurance' && rf.kinds.water === 'mitigation' && rf.kinds.env === 'environmental', 'an insurance roof claim stays insurance (mitigation / environmental keep theirs)', rf.kinds);
  ok(rf.kinds.kitchen === 'residential' && rf.kinds.resi === 'residential' && rf.kinds.comTi === 'commercial', 'a kitchen remodel stays residential; a commercial TI stays commercial', rf.kinds);
  ok(rf.com === 'grayco-roofing' && rf.c.key === 'grayco-roofing', 'a commercial roof job\'s estimate → GrayCo — Roofing', rf);
  const RN = ['p_n_due', 'p_n_draws', 'p_n_pause', 'p_n_methods', 'n_warranty', 'r_n_weather', 'r_n_colors', 'rf_n_attic'], RX = ['r_x_scope', 'r_x_hidden', 'rf_x_deck', 'rf_x_drip', 'rf_x_layers', 'r_x_gutters', 'r_x_landscape', 'rf_x_struct'];
  ok(rf.r.key === 'grayco-roofing' && rf.r.kind === 'roofing' && RN.every(id => rf.r.notes.includes(id)) && RX.every(id => rf.r.excl.includes(id)) && rf.r.cls.includes('c_draw_due'), 'its lines: the payment notes, the roofing notes / exclusions (warranty with the roofing years), scope / hidden conditions', rf.r);
  ok(!rf.r.excl.includes('r_x_moving') && !rf.r.excl.includes('r_x_deck') && !rf.r.texts.some(x => /\$\s?\d|per sheet/.test(x)) && rf.r.texts.some(x => /roofing work: five \(5\) years/.test(x)), 'no $ in its notes / exclusions (decking without a price); no interior-only lines', rf.r.texts);
  ok(rf.r.cust === 'homeowner' && rf.r.plan === 'dep5050' && rf.c.cust === 'commercial' && rf.c.plan === 'c1040', 'draws: a home\'s roof → the residential plan; a commercial roof → commercial 10 / 40 / 40 / 10', { r: rf.r.plan, c: rf.c });
  ok(rf.label && rf.label.text === 'Roofing' && rf.label.on && rf.opts.some(o => o[0] === 'grayco-roofing' && /GrayCo — Roofing/.test(o[1])), 'the 📄 Proposal template select and the ⚙ Rules list it', { label: rf.label, opts: rf.opts.map(o => o[0]) });

  console.log('4. the standard choice; a proposal already sent is unchanged');
  const std = await A.ev(E => { const I = window._gcEstin; return { a: I.proposalHtml(E.E2), c: I.proposalHtml(E.E3), s1: I.proposalHtml(E.E1, { tpl: 'std' }) }; }, E);
  ok(/data-gc-tpl="grayco-resi-portal"/.test(std.a), 'another PM\'s residential proposal = GrayCo — Residential (same as Steven\'s)');
  ok(!/data-gc-tpl=/.test(std.s1) && /portal\.grayco-cs\.com/.test(std.s1) && /<div class="ptitle">PROPOSAL<\/div>/.test(std.s1), 'the "standard" choice: the standard paper, now with the portal section');
  ok(!/data-gc-tpl=/.test(std.c) && !/data-gc-pt=/.test(std.c), 'the old, already-sent estimate: not re-rendered with the new terms');
  if (process.env.GC_MAIN) {   /* a sent estimate's paper = main's, byte for byte */
    const M = await comp('MAIN', ADM, false, path.resolve(process.env.GC_MAIN)); W.push(M);
    const mainH = await M.ev(e => window._gcEstin.proposalHtml(e), E.E3);
    const brH = await A.ev(e => window._gcEstin.proposalHtml(e), E.E3);
    ok(mainH === brH, 'the sent estimate\'s proposal = main\'s, byte for byte', { main: mainH.length, br: brH.length });
    await M.close();
  }
  ok(JSON.stringify(H.cget('gc_proposal_template')) === JSON.stringify({ autoSend: false, notes: [], exclusions: [], validDays: 30 }) && H.cget('gc_estimate_templates') === undefined, 'gc_proposal_template untouched; no template written by itself');

  console.log('5. a job with no portal link: the PDF makes it (link only)');
  PORTAL.length = 0;
  const r5 = await A.ev(async e => { const r = await window._gcEstPdf.makePdf(e, 'tpl:grayco-resi-portal'); const p = window._crm.projects.find(x => x.id === 'P2');
    let b64 = ''; if (r && r.blob) { const ab = new Uint8Array(await r.blob.arrayBuffer()); let s = ''; for (let i = 0; i < ab.length; i++) s += String.fromCharCode(ab[i]); b64 = btoa(s); }
    return { ok: !!(r && r.blob), how: r && r.how, size: r && r.blob && r.blob.size, url: p.portalUrl || '', html: !/data-gc-tpl-nolink/.test(window._gcEstTpl.html(e)) && /data-gc-tpl-qr/.test(window._gcEstTpl.html(e)), b64 }; }, E.E4);
  ok(PORTAL.some(b => b.action === 'create' && b.projectId === 'P2') && !PORTAL.some(b => /send/.test(b.action || '')), 'the portal link is made (create) — nothing sent (no send-link)', PORTAL);
  ok(r5.url === URL2 && r5.html, 'the job keeps its new link; the paper has it', { url: r5.url });
  ok(r5.ok && r5.how === 'GrayCo — Residential' && /^JVBERi0/.test(r5.b64), 'the send\'s PDF maker takes the template (design tpl:…) and returns a PDF', { how: r5.how, size: r5.size, h2p: fs.existsSync(H2P) });
  /* the paper drawn to PDF on a clean page with the same html2pdf settings (inside the offline harness the CRM page's own html2pdf
     draws blank pages for every design — see the report), then shown with pdf.js */
  const tplHtml = await A.ev(e => window._gcEstTpl.html(e), E.E4);
  let pdfB64 = '';
  { const ctx0 = await A.b.newContext({ viewport: { width: 1000, height: 1200 } }); const pg0 = await ctx0.newPage();
    await pg0.setContent(tplHtml.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' }); await pg0.addScriptTag({ path: H2P });
    pdfB64 = await pg0.evaluate(async () => { document.body.style.boxSizing = 'border-box'; document.body.style.width = '8.5in'; document.body.style.margin = '0'; const pdf = await window.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.92 }, html2canvas: { scale: 2, backgroundColor: '#ffffff' }, pagebreak: { mode: ['css'] }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } }).from(document.body).toPdf().get('pdf');
      const b = new Uint8Array(await pdf.output('blob').arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); });
    await ctx0.close(); }
  ok(pdfB64.length > 40000, 'the template as a PDF (html2pdf): ' + Math.round(pdfB64.length * 0.75 / 1024) + ' KB');
  if (pdfB64 && SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, 'template_sample.pdf'), Buffer.from(pdfB64, 'base64')); }

  console.log('6. the editor: "default for" moved to another person');
  await A.ev(() => window._gcEstTpl.editor('grayco-resi-portal')); await sleep(500);
  const ed = await A.ev(() => { const o = document.querySelector('.gcpt-ov'); return o && { br: o.querySelector('#gcpt-byrole').checked, st: o.querySelector('[data-pt-user="u-st"]').checked, oth: o.querySelector('[data-pt-user="u-oth"]').checked, txt: o.querySelector('#gcpt-text').value }; });
  ok(ed && ed.br && !ed.st && !ed.oth && ed.txt === TEXT, 'the editor shows "by role" ticked (no person) and the portal sentence', ed);
  await A.page().locator('.gcpt-ov [data-pt-user="u-oth"]').check();
  await A.page().locator('.gcpt-ov [data-pt-save]').click();
  await H.waitFor(A, () => /Saved/.test((document.querySelector('.gcpt-ov [data-pt-msg]') || {}).textContent || ''), null, 8000);
  const sv = H.cget('gc_estimate_templates');
  ok(sv && sv.list.length === 1 && JSON.stringify(sv.list[0].defaultFor) === '["u-oth"]' && !!sv.list[0].editedBy && sv.list[0].since === '2026-12-01T06:00:00.000Z', 'saved in gc_kv gc_estimate_templates (user ids, who, when; the start date kept)', sv && sv.list && sv.list.map(x => ({ d: x.defaultFor, by: x.editedBy, since: x.since, n: sv.list.length })));
  const d6 = await A.ev(E => { const P = window._gcEstPdf, pj = id => window._crm.projects.find(p => p.id === id); return { e1: P.designDefault(pj('P1'), E.E1), e2: P.designDefault(pj('P3'), E.E2) }; }, E);
  ok(d6.e2 === 'tpl:grayco-resi-portal' && !/^tpl:/.test(d6.e1), 'now the other person\'s estimates default to it, Steven\'s do not', d6);
  /* put it back */
  await A.ev(() => window._gcEstTpl.editor('grayco-resi-portal')); await sleep(300);
  await A.page().locator('.gcpt-ov [data-pt-user="u-oth"]').uncheck(); await A.page().locator('.gcpt-ov #gcpt-byrole').check();
  await A.page().locator('.gcpt-ov [data-pt-save]').click(); await H.waitFor(A, () => /Saved/.test((document.querySelector('.gcpt-ov [data-pt-msg]') || {}).textContent || ''), null, 8000);
  ok(H.cget('gc_estimate_templates').list[0].defaultFor === null, 'and back to by role');
  await A.ev(() => document.querySelectorAll('.gcpt-ov').forEach(o => o.remove()));
  /* the send sheet's PDF design: the template is offered and pre-selected for Steven's estimate */
  const dh = await A.ev(() => { const s = document.createElement('select'); s.innerHTML = window._gcEstTpl.optsHtml(''); return [...s.options].map(o => o.value); });
  ok(dh.includes('std') && dh.includes('grayco-resi-portal'), 'everyone can pick it (builder / send list)', dh);
  /* patch ROOFTPL part 2 (owner 12/7: "Each PM can do their own default in the estimate cuz some do more roofs or more commercial etc.") */
  console.log('6b. my own default template (per person, by user id)');
  const oldAt = new Date(Date.now() - 60e3).toISOString();
  const my1 = await A.ev(async oldAt => { const T = window._gcEstTpl, base = { pid: 'P1', estimator: 'Demo Owner', client: 'Sample Homeowner', status: 'Draft', lines: [], totalCharge: 1000 };
    const before = T.forEst(Object.assign({ id: 'EM0', firstSavedAt: new Date().toISOString() }, base));
    const can = T.mine.can(), saved = await T.mine.set('grayco-roofing');
    await new Promise(r => setTimeout(r, 30)); const nowAt = new Date().toISOString(), id = x => x ? x.id : 'std';
    return { before: id(before), can, saved, now: T.mine.now('u-own') && T.mine.now('u-own').id, newEst: id(T.forEst(Object.assign({ id: 'EM1', firstSavedAt: nowAt }, base))),
      oldEst: id(T.forEst(Object.assign({ id: 'EM2', firstSavedAt: oldAt }, base))), own: id(T.forEst(Object.assign({ id: 'EM3', firstSavedAt: nowAt, proposalTemplate: 'grayco-resi-portal' }, base))),
      other: id(T.forEst(Object.assign({ id: 'EM4', firstSavedAt: nowAt }, base, { estimator: 'Steven Sample' }))), builder: T.mine.newDefault(''), steven: T.mine.now('u-st') };
  }, oldAt);
  ok(my1.before === 'grayco-resi-portal' && my1.can && my1.saved && my1.now === 'grayco-roofing', 'an admin / PM sets their OWN default (☆ Make this my default) — saved by user id', my1);
  ok(my1.newEst === 'grayco-roofing' && my1.builder === 'grayco-roofing', 'my NEW estimate (residential job) starts with my default, over the job-kind template', my1);
  ok(my1.oldEst === 'grayco-resi-portal' && my1.own === 'grayco-resi-portal', 'an estimate made before I set it is unchanged; an estimate\'s own saved choice wins', my1);
  ok(my1.other === 'grayco-resi-portal' && my1.steven === null, 'another person\'s estimates are not affected (by role / job kind as before)', my1);
  const kv1 = H.cget('gc_estimate_templates');
  ok(kv1 && kv1.personal && kv1.personal['u-own'] && kv1.personal['u-own'].tpl === 'grayco-roofing' && Array.isArray(kv1.list) && kv1.list.length >= 1 && kv1.list[0].id === 'grayco-resi-portal', 'stored in gc_kv gc_estimate_templates .personal[userId]; the saved templates kept', kv1 && { personal: kv1.personal, list: (kv1.list || []).map(x => x.id) });
  const ml = await A.ev(() => { const o = window._gcEstTpl.editor(); const c = o && o.querySelector('[data-pt-mine-list]'); const r = c ? c.textContent : ''; if (o) o.remove(); return r; });
  ok(/Personal defaults/.test(ml) && /Demo Owner — GrayCo — Roofing/.test(ml) && !/Steven Sample —/.test(ml), 'the admin template list shows who has which personal default (names from the users list)', ml);
  /* the template is deleted → back to the job-kind default */
  H.cset('gc_estimate_templates', Object.assign({}, kv1, { list: kv1.list.concat([{ id: 'grayco-roofing', deleted: true }]) }));
  const my2 = await A.ev(async () => { const T = window._gcEstTpl; await T.load(); const nowAt = new Date().toISOString(), x = T.forEst({ id: 'EM5', pid: 'P1', estimator: 'Demo Owner', status: 'Draft', lines: [], firstSavedAt: nowAt });
    return { est: x ? x.id : 'std', now: T.mine.now('u-own'), builder: T.mine.newDefault('') }; });
  ok(my2.est === 'grayco-resi-portal' && my2.now === null && my2.builder !== 'grayco-roofing', 'my default\'s template deleted → the job-kind default', my2);
  H.cset('gc_estimate_templates', kv1); await A.ev(() => window._gcEstTpl.load());
  ok(!A.errs.length && !A.dialogs.length, 'desk: no page errors, no dialogs', [A.errs.slice(0, 3), A.dialogs]);

  console.log('8. the PDF: page 1 + the portal section');
  if (SHOTS && pdfB64) {
    const ctx = await A.b.newContext({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 });
    const pg = await ctx.newPage();
    await pg.route(/^http:\/\/pdf\.local\//, r => { const f = r.request().url().replace('http://pdf.local/', ''); const fp = f === 'doc.pdf' ? path.join(SHOTS, 'template_sample.pdf') : path.join(PDFJS, f); return fs.existsSync(fp) ? r.fulfill({ path: fp }) : r.fulfill({ status: 404, body: '' }); });
    await pg.route(/^http:\/\/pdf\.local\/$/, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;background:#e5e7eb"><div id="v"></div><script src="http://pdf.local/pdf.min.js"></script></body></html>' }));
    await pg.goto('http://pdf.local/');
    const pages = await pg.evaluate(async () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'http://pdf.local/pdf.worker.min.js'; const doc = await pdfjsLib.getDocument('http://pdf.local/doc.pdf').promise; const out = [];
      for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i), vp = p.getViewport({ scale: 1.4 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.id = 'pg' + i; c.style.cssText = 'display:block;margin:0 0 10px;background:#fff'; document.getElementById('v').appendChild(c); await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; out.push(vp.height); }
      return out; });
    ok(pages.length >= 2, 'the PDF has ' + pages.length + ' pages', pages);
    await pg.locator('#pg1').screenshot({ path: path.join(SHOTS, 'template_pdf_page1.png') });
    /* the page with the portal section: its gold left border (#d4a017) found on the drawn pages */
    const hit = await pg.evaluate(() => { for (const c of document.querySelectorAll('canvas')) { const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let first = -1, last = -1;
        for (let y = 0; y < c.height; y++) { let n = 0; for (let xx = 0; xx < c.width * 0.2; xx++) { const i = (y * c.width + xx) * 4; if (Math.abs(d[i] - 212) < 18 && Math.abs(d[i + 1] - 160) < 22 && d[i + 2] < 70) n++; } if (n >= 3) { if (first < 0) first = y; last = y; } }
        if (first >= 0) return { id: c.id, first, last, h: c.height }; } return null; });
    ok(!!hit, 'the portal section is on page ' + (hit && hit.id.slice(2)), hit);
    if (hit) { const box = await pg.locator('#' + hit.id).boundingBox(); const top = Math.max(0, hit.first - 260), bot = Math.min(hit.h, hit.last + 200);
      await pg.screenshot({ fullPage: true, path: path.join(SHOTS, 'template_pdf_portal_section.png'), clip: { x: box.x, y: box.y + top, width: box.width, height: bot - top } }); }
    console.log('  (screenshots: ' + SHOTS + ')');
    await ctx.close();
  }
  await A.close(); W.length = 0;

  console.log('7. Steven on his phone: 📐 New estimate → his template');
  const S = await comp('STEVEN', ST, true); W.push(S);
  await S.ev(() => { if (window._gcField && window._gcField.open) window._gcField.open(); }); await sleep(2000);
  const tile = await H.waitFor(S, () => { const b = document.querySelector('[data-gcne="home"]'); return b && b.getClientRects().length ? 1 : 0; }, null, 20000);
  ok(tile, 'GrayCo Field home: 📐 New estimate');
  if (tile) await S.page().locator('[data-gcne="home"]').tap();
  /* patch PHONEEST (owner 12/4): a PM's phone opens the SIMPLE estimate with the templates; the builder's select is tested by opening it directly */
  const ph7 = await H.waitFor(S, () => { const o = document.getElementById('gc-phest'); return o ? [...o.querySelectorAll('[data-pe-tpl]')].map(b => b.getAttribute('data-pe-tpl')) : null; }, null, 6000);
  if (ph7) { ok(ph7.includes('grayco-resi-portal') && ph7.includes('std'), 'PHONEEST: the PM\'s phone estimate lists the templates (GrayCo — Residential, the standard)', ph7);
    await S.ev(() => { window._gcPhoneEst.close(); try { if (window._gcField && window._gcField.close) window._gcField.close(); } catch (e) {} window._gcEST3.newEst('', { full: true }); setTimeout(() => { try { window._gcEstTpl.mountBuilder(); } catch (e) {} }, 1500); }); }
  const bv = await H.waitFor(S, () => { const s = document.getElementById('ej-ptpl'); return s && s.options.length > 1 ? { v: s.value, txt: s.options[s.selectedIndex].text } : null; }, null, 20000);
  ok(bv && bv.v === '' && /Automatic \(by the job's type\)/.test(bv.txt), 'the builder opens with 📄 Proposal template = Automatic (by the job\'s type)', bv);
  await S.page().locator('#ej-ptpl').selectOption('grayco-resi-portal');
  const sv7 = await S.ev(() => { const e = {}; window._gcEstTpl.onSave(e); return e; });
  ok(sv7.proposalTemplate === 'grayco-resi-portal', 'a PM\'s switch is saved on the estimate (estimate.proposalTemplate)', sv7);
  /* ROOFTPL part 2: the ☆ / ★ toggle next to the select — Steven's own default, only his */
  const tg0 = await S.ev(() => { const b = document.getElementById('ej-ptpl-my'); return b ? { shown: b.style.display !== 'none', txt: b.textContent, r: b.getBoundingClientRect().right <= window.innerWidth + 1 } : null; });
  ok(tg0 && tg0.shown && /☆ Make this my default/.test(tg0.txt) && tg0.r, 'the builder shows "☆ Make this my default" next to 📄 Proposal template (fits the phone)', tg0);
  await S.page().locator('#ej-ptpl-my').tap();
  const tg1 = await H.waitFor(S, () => { const b = document.getElementById('ej-ptpl-my'); return b && /★ My default/.test(b.textContent) ? { txt: b.textContent, pressed: b.getAttribute('aria-pressed') } : null; }, null, 8000);
  const kv2 = H.cget('gc_estimate_templates');
  ok(tg1 && tg1.pressed === 'true' && kv2 && kv2.personal && kv2.personal['u-st'] && kv2.personal['u-st'].tpl === 'grayco-resi-portal' && kv2.personal['u-own'] && kv2.personal['u-own'].tpl === 'grayco-roofing', 'tapped → "★ My default", saved for Steven only (the admin\'s own default kept)', { tg1, personal: kv2 && kv2.personal });
  ok(await S.ev(() => { const s = document.getElementById('ej-ptpl'); const r = s.getBoundingClientRect(); return r.width > 100 && r.right <= window.innerWidth + 1; }), 'the select fits the phone');
  ok(!S.errs.length && !S.dialogs.length, 'phone: no page errors, no dialogs', [S.errs.slice(0, 3), S.dialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of W) await c.close().catch(() => {});
console.log(`PORTALTPL ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
