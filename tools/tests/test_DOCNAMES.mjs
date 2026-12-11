// test_DOCNAMES.mjs <build-dir> — patch DOCNAMES (owner 12/11): "every document the CRM makes (and that Claude makes for us) must be
// NAMED so that when it is imported / posted again it lands in the right spot every time".
//   A  docname-core.js: every type in the vocabulary → gcDocName → parse → the same job (PO), type, category, portal rule, sub, SIGNED,
//      version / date; the importer's rules agree (docsuper-core moneyClass / custNever / scopeFor), 📄 Post job files agrees
//      (_lib/docpost.js: the job, the audience, the sub), company files agree (_lib/cofiles.js); names are clean and < 120 characters;
//      the version groups: Rev 2 → Rev 3 (signed wins), weekly payroll / Pay App 2 vs 3 never versions of each other.
//   B  generators: GrayCo's dated W-9 (server), the estimate PDF and the quick change order paper (the CRM page) make standard names.
//   C  the CRM (harness_N, index.html): 📦 Import with a batch of standard-named files — each to its job by PO (a second "Brinkley" job
//      does not confuse it), its category, its portal choice, the sub; "Company - …" → 🏢 Company documents; imported records stamped.
// Usage: node tools/tests/test_DOCNAMES.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/docnames';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SUBS = [{ id: 's1', company: 'ABC Drywall LLC', name: 'Al Brown' }, { id: 's3', company: 'Ridgeline Framing' }];
const JOB = { id: 'HS6', name: 'Brinkley - CDI', client: 'Head Start', address: '606 Sample Rd, Brinkley, AR 72021', po: 'H206' };
const JOB2 = { id: 'HS7', name: 'Brinkley - Annex', client: 'Head Start', address: '610 Sample Rd, Brinkley, AR 72021', po: 'H207' };
const JOB3 = { id: 'CL1', name: 'Clarendon - CSI', client: 'Head Start', address: '12 Main St, Clarendon, AR 72029', autoPO: 'K4521' };

/* ══ A. the standard, every type ══ */
console.log('A. docname-core.js: every type round-trips');
const DN = require(path.join(build, 'docname-core.js'));
const DS = require(path.join(build, 'docsuper-core.js'));
const DP = require(path.join(build, 'netlify/functions/_lib/docpost.js'));
const CF = require(path.join(build, 'netlify/functions/_lib/cofiles.js'));
{
  const want = ['Contract', 'Change Order', 'Pay App', 'Invoice', 'Estimate', 'Scope of Work', 'Sub Scope', 'Sub Invoice', 'Sub Pay App', 'Sub Lien Waiver', 'Lien Waiver', 'Sub Contract', 'Sub Quote', 'PO',
    'Certified Payroll', 'Payroll', 'Permit', 'Inspection', 'Schedule', 'Daily Log', 'Photos', 'Plans', 'Specs', 'Submittal', 'RFI', 'Warranty', 'Closeout', 'COI', 'W-9', 'Résumé', 'Company Contract', 'License', 'Policy', 'Other'];
  ok(want.every(w => DN.TYPES.some(t => t.label === w)) && DN.TYPES.length === want.length, 'the fixed vocabulary: ' + want.length + ' types', DN.TYPES.map(t => t.label));
  ok(DN.type('Proposal').key === 'estimate' && DN.type('Resume').key === 'resume' && DN.type('Payroll (internal)').key === 'payroll' && DN.type('Lien Waiver (ours)').key === 'lien', 'aliases: Proposal → Estimate, Resume → Résumé, Payroll (internal), Lien Waiver (ours)');
  const data = { projects: [JOB, JOB2, JOB3], subs: SUBS };
  const bad = [];
  for (const t of DN.TYPES) {
    for (const signed of [false, true]) {
      const company = t.rule === 'company';
      const o = { job: company ? 'Company' : JOB, type: t.label, date: '2027-03-05', signed };
      if (t.party === 'sub') o.sub = 'ABC Drywall LLC';
      if (t.party === 'person') o.person = 'Firstname Lastname';
      if (t.party === 'company') o.company = 'GrayCo';
      if (t.party === 'holder') o.holder = 'Sample Builders Inc';
      if (t.key === 'pay_app') { o.n = 3; o.form = 'G702 G703'; }
      if (t.key === 'change_order') o.n = 2;
      if (t.key === 'sub_invoice') o.ref = '1043';
      if (t.key === 'schedule') { o.variant = signed ? 'super' : 'customer'; o.version = 2; }
      const nm = DN.name(o), p = DN.parse(nm);
      const rule = t.key === 'schedule' && signed ? 'crm' : t.rule;
      const cond = p && p.key === t.key && p.cat === t.cat && p.rule === rule && p.signed === signed && p.date === '2027-03-05' && (company ? p.company : p.po === 'H206' && p.jobName === 'Brinkley') &&
        (t.party === 'sub' ? p.sub === 'ABC Drywall LLC' : !p.sub) && nm.length <= 120 && !/[\/\\:*?"<>|]/.test(nm);
      /* the importer's money rule, the portal server's refusal, the scope rule */
      const mc = DS.moneyClass(nm, nm, '', { subs: ['ABC Drywall LLC'] }), cn = DS.custNever({ name: nm }), sc = DS.scopeFor(nm, '', '', {});
      const moneyOk = mc === t.money && cn === (t.money === 'submoney' || t.money === 'payroll' || t.money === 'subscope' ? t.money : '') &&
        (t.key === 'sub_scope' ? sc.k === 'subscope' && sc.sub === 'ABC Drywall LLC' : t.key === 'scope' ? sc.k === 'custscope' : sc.k === '');
      /* 📄 Post job files */
      const P = DP.parse('', nm), M = DP.match(P, data, { text: nm });
      const postOk = company ? true : M.job.pid === 'HS6' && M.job.certain && M.kind === t.post.kind && M.audience === (rule === 'crm' && t.key === 'schedule' ? 'office' : t.post.audience) && (t.post.audience === 'sub' && t.party === 'sub' ? M.sub.id === 's1' : true) && !!M.signed === signed;
      /* company files */
      const g = CF.guess(nm, ''), coOk = company ? !!g && g.cat === t.coCat && g.sure : g === null;
      /* the job lookup */
      const jobOk = company ? DN.findJob(p, data.projects) === null : (DN.findJob(p, data.projects) || {}).id === 'HS6';
      if (!(cond && moneyOk && postOk && coOk && jobOk)) bad.push({ nm, p: p && { key: p.key, rule: p.rule, sub: p.sub, po: p.po, signed: p.signed }, mc, cn, sc, post: { pid: M.job.pid, kind: M.kind, aud: M.audience, sub: M.sub.id }, g, cond, moneyOk, postOk, coOk, jobOk });
    }
  }
  ok(!bad.length, 'all ' + DN.TYPES.length * 2 + ' names (each type, signed and not) → parse → the same job, type, category, portal rule, sub, SIGNED, date; docsuper / docpost / cofiles / the job lookup agree', bad.slice(0, 3));
  const ex = [
    [{ job: JOB, type: 'Pay App', n: 3, form: 'G702 G703', date: '2027-03-01' }, 'H206 Brinkley - Pay App 3 - G702 G703 - 2027-03-01.pdf'],
    [{ job: JOB, type: 'Change Order', n: 2, signed: true, date: '2027-02-10' }, 'H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf'],
    [{ job: JOB, type: 'Scope of Work', date: '2027-01-15' }, 'H206 Brinkley - Scope of Work - 2027-01-15.pdf'],
    [{ job: JOB, type: 'Sub Scope', sub: 'ABC Drywall LLC', date: '2027-01-15' }, 'H206 Brinkley - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf'],
    [{ job: JOB, type: 'Sub Invoice', sub: 'ABC Drywall LLC', ref: '1043', date: '2027-03-05' }, 'H206 Brinkley - Sub Invoice - ABC Drywall LLC - INV 1043 - 2027-03-05.pdf'],
    [{ job: JOB, type: 'Certified Payroll', date: '2027-03-05' }, 'H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf'],
    [{ job: JOB, type: 'Schedule', variant: 'customer', version: 2, date: '2027-02-26' }, 'H206 Brinkley - Schedule - Customer - Rev 2 - 2027-02-26.pdf'],
    [{ job: JOB, type: 'Schedule', variant: 'super', version: 2, date: '2027-02-26' }, 'H206 Brinkley - Schedule - Super - Rev 2 - 2027-02-26.pdf'],
    [{ type: 'Résumé', person: 'Firstname Lastname', date: '2027-01-04' }, 'Company - Résumé - Firstname Lastname - 2027-01-04.pdf'],
    [{ type: 'W-9', company: 'GrayCo', date: '2026-12-11' }, 'Company - W-9 - GrayCo - 2026-12-11.pdf'],
    [{ type: 'COI', holder: 'Sample Builders Inc', date: '2026-12-11' }, 'Company - COI - Sample Builders Inc - 2026-12-11.pdf']];
  const exBad = ex.filter(([o, n]) => DN.name(o) !== n).map(([o, n]) => [DN.name(o), n]);
  ok(!exBad.length, 'the owner\'s examples come out exactly', exBad);
  const dirty = DN.name({ job: { name: 'Main St: "Annex" / Phase 2 - Head Start', po: 'H206' }, type: 'Sub Quote', sub: 'Smith - Jones <Roofing> | Co?', date: '2027-01-02' });
  ok(!/[\/\\:*?"<>|]/.test(dirty) && DN.parse(dirty).sub === 'Smith Jones Roofing Co' && DN.parse(dirty).key === 'sub_quote', 'sanitized: no / \\ : * ? " < > |, a " - " inside a name never splits it', dirty);
  const long = DN.name({ job: { name: 'An Extremely Long Job Name That Keeps Going - Customer', po: 'K1234' }, type: 'Sub Pay App', sub: 'X'.repeat(30) + ' Very Long Subcontractor Company Name Incorporated Of Arkansas LLC', ref: '99', signed: true, version: 4, date: '2027-01-02' });
  ok(long.length <= 120 && DN.parse(long) && DN.parse(long).key === 'sub_pay_app' && DN.parse(long).signed && DN.parse(long).po === 'K1234', 'kept under 120 characters and still exact (' + long.length + ')', long);
  ok(DN.parse('Scope of Work - Phillips.pdf') === null && DN.parse('Drywall scope - ABC Drywall LLC.pdf') === null && DN.parse('Contract - 2027-01-01.pdf') === null && DN.parse('H206 Brinkley - Brochure - 2027-01-01.pdf') === null,
    'only a real standard name counts (old names fall back to the guessing, as before)');
  ok(DN.parse('H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10 (1).pdf').key === 'change_order' && DN.parse('H206_Brinkley_-_Invoice_-_2027-02-10.pdf').key === 'invoice', 'a browser\'s " (1)" and spaces turned to _ still read');
  ok(DS.scopeFor('Scope of Work - Phillips.pdf', '', '', { subs: ['ABC Drywall LLC'] }).k === 'custscope' && DS.moneyClass('Drywall scope - ABC Drywall LLC.pdf', '', '', { subs: ['ABC Drywall LLC'] }) === 'subscope', 'old names: the SCOPERULE guessing is unchanged');
  /* the version groups */
  const it = (id, name, x) => Object.assign({ id, pid: 'HS6', name, path: name }, x || {});
  const G = DS.plan([it('a', 'H206 Brinkley - Schedule - Customer - Rev 2 - 2027-02-26.pdf'), it('b', 'H206 Brinkley - Schedule - Customer - Rev 3 - 2027-03-04.pdf'), it('c', 'H206 Brinkley - Schedule - Super - Rev 3 - 2027-03-04.pdf'),
    it('d', 'H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf'), it('e', 'H206 Brinkley - Certified Payroll - WE 2027-03-12.pdf'), it('f', 'H206 Brinkley - Pay App 2 - G702 G703 - 2027-02-01.pdf'), it('g', 'H206 Brinkley - Pay App 3 - G702 G703 - 2027-03-01.pdf'),
    it('h', 'H206 Brinkley - Contract - SIGNED - 2027-01-10.pdf'), it('i', 'H206 Brinkley - Contract - 2027-01-20.pdf', { existing: true }), it('j', 'H206 Brinkley - Change Order 1 - 2027-02-01.pdf'), it('k', 'H206 Brinkley - Change Order 2 - 2027-02-10.pdf')], {});
  const grp = id => G.find(g => g.members.some(m => m.id === id));
  ok(grp('a') && grp('a') === grp('b') && grp('a').win === 'b' && grp('a').members.find(m => m.id === 'a').status === 'archive', 'Schedule - Customer Rev 2 → Rev 3: one paper, Rev 3 kept, Rev 2 archived', grp('a'));
  ok(!grp('c'), 'the Super schedule is a different paper from the Customer one');
  ok(DS.plan([it('p1', 'H206 Brinkley - Payroll - WE 2027-03-05.pdf'), it('p2', 'H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf')], {}).length === 0, 'Payroll and Certified Payroll of the same week are two papers');
  ok(!grp('d') && !grp('e') && !grp('f') && !grp('g') && !grp('j') && !grp('k'), 'each week\'s certified payroll, Pay App 2 vs 3, Change Order 1 vs 2 — never versions of each other', G.map(g => g.label));
  ok(grp('h') && grp('h').win === 'h', 'the SIGNED contract wins over a newer unsigned one', grp('h'));
}

/* ══ B. generators ══ */
console.log('B. generators make standard names');
{
  const W9 = require(path.join(build, 'netlify/functions/_lib/w9auto.js'));
  const n = W9.fileName('2026-12-11'), p = DN.parse(n);
  ok(n === 'Company - W-9 - GrayCo - 2026-12-11.pdf' && p && p.company && p.key === 'w9' && CF.guess(n).cat === 'tax', 'GrayCo\'s dated W-9 (server) → "' + n + '" → Company › Tax / W-9', n);
}

/* ══ C. the CRM ══ */
console.log('C. the CRM: 📦 Import sorts standard names');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/jsz/package/dist/jszip.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }]);
const T0 = { pm: 'Nick Gray', status: 'Active', updatedAt: '2026-12-10T15:00:00Z', createdAt: '2026-10-02T15:00:00Z' };
H.cset('projects', [Object.assign({}, JOB, T0, { clientEmail: 'cust.hs6@example.com' }), Object.assign({}, JOB2, T0), Object.assign({}, JOB3, T0)]);
H.cset('subs', SUBS); H.cset('vendors', []); H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_automation_pause', { on: false });
const CO_ADDS = [];
H.onFn('gc-portal', ({ body }) => { if (body && body.action === 'docs-add') { CO_ADDS.push(body); return { ok: true, doc: { id: 'cd' + CO_ADDS.length, title: body.title, folder: body.folder, access: body.access } }; } return { ok: true, docs: [] }; });
const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await H.signIn(a, NICK, 9000);
  await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 3 && (window._crm.subs || []).length >= 2 && !!window._gcZipImport && !!window.GCDocSuper && !!window.GCDocName && !!window._gcCompanyLib, null, 45000);
  await sleep(1200);
  ok(await a.ev(() => typeof window.gcDocName === 'function' && window.gcDocName({ job: 'Company', type: 'Policy', date: '2027-01-01' }) === 'Company - Policy - 2027-01-01.pdf'), 'the page has window.gcDocName (for the schedule branch and the generators)');

  const pdf = t => Buffer.from('%PDF-1.4\n% ' + t + '\n%%EOF\n', 'latin1');
  const FILES = [
    'H206 Brinkley - Pay App 3 - G702 G703 - 2027-03-01.pdf',
    'H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf',
    'H206 Brinkley - Scope of Work - 2027-01-15.pdf',
    'H206 Brinkley - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf',
    'H206 Brinkley - Sub Invoice - ABC Drywall LLC - INV 1043 - 2027-03-05.pdf',
    'H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf',
    'H206 Brinkley - Payroll - WE 2027-03-05.pdf',
    'H207 Brinkley - Permit - 2027-01-20.pdf',
    'K4521 Clarendon - Schedule - Customer - Rev 2 - 2027-02-26.pdf',
    'K4521 Clarendon - Schedule - Super - Rev 2 - 2027-02-26.pdf',
    'Company - Résumé - Firstname Lastname - 2027-01-04.pdf',
    'Company - W-9 - GrayCo - 2026-12-11.pdf'];
  const z = new JSZip();
  FILES.forEach((n, i) => z.file('Brinkley closeout/' + n, pdf('f' + i)));   /* one folder that names "Brinkley" (two jobs) — the PO in each name decides */
  const ZB = await z.generateAsync({ type: 'nodebuffer' });
  await a.ev(() => window._gcZipImport.open());
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'standard-names.zip', mimeType: 'application/zip', buffer: ZB });
  const ZS = await H.waitFor(a, n => { const s = window._gcZipImport.state(); return s && s.rows.length === n && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, FILES.length, 30000);
  const row = n => (ZS && ZS.rows.find(r => r.name === n)) || {};
  const R = FILES.map(row);
  const exp = [
    ['HS6', 'Invoices', false, 'pay_app'], ['HS6', 'Change Orders', false, 'change_order'], ['HS6', 'Contracts', true, 'scope'], ['HS6', 'Sub Docs', false, 'sub_scope'], ['HS6', 'Sub Docs', false, 'sub_invoice'],
    ['HS6', 'Certified Payroll', true, 'certpay'], ['HS6', 'Other', false, 'payroll'], ['HS7', 'Permits', true, 'permit'], ['CL1', 'Other', true, 'schedule'], ['CL1', 'Other', false, 'schedule'], ['__co', null, null, 'resume'], ['__co', null, null, 'w9']];
  const off = R.map((r, i) => ({ r, e: exp[i] })).filter(({ r, e }) => r.pid !== e[0] || r.std !== e[3] || (e[1] && r.cat !== e[1]) || (e[2] !== null && r.portal !== e[2]));
  ok(!off.length, 'preview: all ' + FILES.length + ' files → their job by PO (H206 / H207 / K4521), category, portal choice; "Company - …" → 🏢', off.map(x => ({ n: x.r.name, pid: x.r.pid, cat: x.r.cat, portal: x.r.portal, std: x.r.std, want: x.e })));
  ok(R[3].subs === true && R[3].scopeSub === 'ABC Drywall LLC' && R[3].share === 'crm' && R[3].stdRule === 'subs', 'the Sub Scope → ABC Drywall\'s sub portal only, 🔒 for the customer', R[3]);
  ok(R[4].subMoney === true && R[4].share === 'crm' && R[6].share === 'crm' && R[6].stdRule === 'never', 'the Sub Invoice → sub money; the internal Payroll → never the customer', [R[4], R[6]]);
  ok(R[5].certPay === true && R[5].share === 'portal' && R[2].share === 'portal' && R[8].share === 'portal' && R[9].share === 'crm', 'Certified Payroll, the Scope of Work, the Customer schedule → 👁 the portal; the Super schedule → 🔒 CRM only', [R[5].share, R[2].share, R[8].share, R[9].share]);
  ok(R.every(r => !r.ds), 'no false "same document" groups (Payroll vs Certified Payroll, the two schedules, the two jobs)', R.filter(r => r.ds).map(r => r.name + ':' + r.ds));
  ok(R[10].coCat === 'resume' && R[11].coCat === 'tax', '🏢 the Résumé → Résumé / hiring; GrayCo\'s W-9 → Tax & W-9', [R[10].coCat, R[11].coCat]);
  const how = await a.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-row]')].map(x => x.textContent).join(' | '));
  ok(/standard name: H206 · Pay App 3/.test(how) && /PO H206/.test(how), 'each row says why ("standard name: H206 · Pay App 3 … → PO H206")', how.slice(0, 400));
  /* the screenshot (deviceScaleFactor 2) */
  try {
    const cdp = await a.ctx.newCDPSession(a.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 2, mobile: false });
    await sleep(500);
    await a.page().screenshot({ path: path.join(SHOTS, '1_import_standard_names.png') });
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  } catch (e) { console.log('  (screenshot: ' + e.message + ')'); }
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  await H.waitFor(a, () => window._gcZipImport.state().done, null, 60000); await sleep(1500);
  const zd = await a.ev(async () => ((await window.idbGet('projectDocs')) || []).filter(d => d.source === 'zip-import'));
  const zg = n => zd.find(d => d.name === n) || {};
  const D = FILES.map(zg);
  ok(D[0].pid === 'HS6' && D[0].cat === 'Invoices' && D[0].portalShare === false && D[0].docType === 'pay_app' && D[0].docStd === true, 'imported: the Pay App on H206 · Invoices · CRM only · stamped as a standard name', D[0]);
  ok(D[2].pid === 'HS6' && D[2].portalShare === true && !D[2].internal, 'imported: the Scope of Work on the customer\'s portal', D[2]);
  ok(D[3].pid === 'HS6' && D[3].portalShare === false && D[3].shareSubs === true && D[3].hideFromCustomer === true && D[3].subOnly === 's1' && D[3].scopeFor === 'subs', 'imported: the Sub Scope → ABC Drywall only (shareSubs, subOnly s1), never the customer', D[3]);
  ok(D[4].pid === 'HS6' && D[4].portalShare === false && D[4].subMoney === true, 'imported: the Sub Invoice is sub money, off the customer\'s portal', D[4]);
  ok(D[7].pid === 'HS7' && D[7].cat === 'Permits' && D[8].pid === 'CL1' && D[8].portalShare === true && D[9].pid === 'CL1' && D[9].portalShare === false, 'imported: the H207 permit on H207; the K4521 schedules — Customer on the portal, Super not', [D[7].pid, D[8].portalShare, D[9].portalShare]);
  ok(!zd.some(d => /^Company - /.test(d.name)) && CO_ADDS.length === 2 && CO_ADDS.some(b => b.folder === 'hr' && b.access === 'hiring') && CO_ADDS.some(b => b.folder === 'tax'), 'the two company papers → 📁 Company documents (the résumé hiring-only), never on a job', CO_ADDS.map(b => [b.name, b.folder, b.access]));
  /* B (page, after the import so its toast stays out of the screenshot): the estimate PDF and the quick change order paper — a stand-in jsPDF records the name each one saves */
  const gen = await a.ev(async () => {
    window.__dnSaved = [];
    function Stub(){
      var self = this; this.internal = { pageSize: { getWidth: function(){ return 612; }, getHeight: function(){ return 792; }, width: 612, height: 792 }, getNumberOfPages: function(){ return 1; } };
      return new Proxy(this, { get: function(t, k, rcv){
        if (k in t) return t[k];
        if (typeof k === 'symbol' || k === 'then') return undefined;
        return function(){ if (k === 'splitTextToSize') return String(arguments[0] || '').split('\n'); if (/^get(Text|String)Width$/.test(k)) return 40; if (k === 'getTextDimensions') return { w: 40, h: 10 }; if (/^get/.test(k)) return 10; return rcv; };
      } });
    }
    Stub.prototype.save = function(n){ window.__dnSaved.push(n); return this; };
    Stub.prototype.output = function(t){ return t === 'blob' ? new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }) : t === 'datauristring' || t === 'dataurlstring' ? 'data:application/pdf;base64,JVBERi0xLjQK' : t === 'arraybuffer' ? new ArrayBuffer(8) : '%PDF-1.4'; };
    var keep = window.jspdf; window.jspdf = { jsPDF: Stub };
    var out = {};
    try { var r = await window._gcBuildEstimatePDF({ id: 'E1', pid: 'HS6', name: 'Kitchen', num: '1043', mats: [{ name: 'Drywall', qty: 2, uc: 10 }] }); out.est = r && r.name; } catch (e) { out.estErr = String(e && e.message || e); }
    try { window._gcGenJobDoc((window._crm.projects || []).find(p => p.id === 'HS6'), 'change_order'); await new Promise(r => setTimeout(r, 400)); out.co = window.__dnSaved.slice(-1)[0]; } catch (e) { out.coErr = String(e && e.message || e); }
    window.jspdf = keep;
    return out;
  });
  const pe = DN.parse(gen.est || ''), pc = DN.parse(gen.co || '');
  ok(pe && pe.key === 'estimate' && pe.po === 'H206' && pe.n === '1043', 'the estimate PDF (page) → "' + gen.est + '"', gen);
  ok(pc && pc.key === 'change_order' && pc.po === 'H206' && pc.rule === 'custmoney', 'the quick change order paper (page) → "' + gen.co + '"', gen);

  const E = a.errs.concat(a.dialogs.map(d => 'dialog ' + d.type)).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed|net::ERR/.test(e));
  ok(!E.length, 'no page errors, no pop-ups', E);
} finally { for (const x of OPEN) { try { await x.close(); } catch (e) {} } }
console.log('\nDOCNAMES: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
