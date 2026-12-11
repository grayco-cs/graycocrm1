// test_SCOPERULE.mjs <build-dir> — patch SCOPERULE (owner 12/11): "a sub scope with subs' names is for subs, and a scope without sub
// names is for the portals for customers".
//   A  docsuper-core.js: "Drywall scope - ABC Drywall LLC.pdf" (ABC Drywall is a sub) → subscope; "Scope of Work - Phillips.pdf" → a
//      customer scope; "Show in Sub Portal/scope.pdf" → subscope; a sub quote / sub scope with prices → submoney; a "Subcontractor:" label
//      or a sub's name in the text the reader already has → subscope; generic trade words alone never count as a sub's name.
//   B  the REAL portal.js (custportal_world, offline): ticked on the job, the customer's list shows the customer scope and never the sub
//      scope / the sub quote.
//   C  _lib/docpost.js (📄 Post job files): a scope of work naming no sub → the customer; naming ABC Drywall → that sub.
//   D  the CRM (harness_N, index.html): a real ZIP through 📦 Import — the sub scope → 🔒 for the customer, the job's subs (that sub),
//      not internal; the customer scope → 👁 and on the portal; the Sub Portal folder scope → subs; the sub quote → sub money, CRM only.
// Usage: node tools/tests/test_SCOPERULE.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/scoperule';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SUBS = [{ id: 's1', company: 'ABC Drywall LLC', name: 'Al Brown' }, { id: 's2', company: 'Drywall Inc' }, { id: 's3', company: 'Ridgeline Framing' }];

/* ══ A. the rule ══ */
console.log('A. docsuper-core.js');
const DS = require(path.join(build, 'docsuper-core.js'));
{
  const names = DS.subNameList({ subs: SUBS, vendors: [{ name: 'Home Depot' }] });
  ok(names.includes('ABC Drywall LLC') && names.includes('Home Depot') && !names.includes('Drywall Inc'), 'the names: Subs + Vendors; a generic trade name alone ("Drywall Inc") is never used', names);
  const o = { subs: names };
  const k = (n, p, x) => DS.moneyClass(n, p || n, '', Object.assign({}, o, x || {}));
  ok(k('Drywall scope - ABC Drywall LLC.pdf') === 'subscope' && DS.scopeFor('Drywall scope - ABC Drywall LLC.pdf', '', '', o).sub === 'ABC Drywall LLC', '"Drywall scope - ABC Drywall LLC.pdf" → a sub scope (names ABC Drywall LLC)');
  ok(k('Drywall scope - ABC Drywall.pdf') === 'subscope', '…"ABC Drywall" without the LLC too');
  ok(k('Scope of Work - Phillips.pdf') === '' && DS.scopeFor('Scope of Work - Phillips.pdf', '', '', o).k === 'custscope' && DS.custNever({ name: 'Scope of Work - Phillips.pdf' }, o) === '', '"Scope of Work - Phillips.pdf" → a customer scope (allowed on the customer portal)');
  ok(k('Drywall scope.pdf') === '', '"Drywall scope.pdf" (no sub named) → a customer scope');
  ok(k('scope.pdf', '606 Sample Rd/Show in Sub Portal/scope.pdf') === 'subscope', '"Show in Sub Portal/scope.pdf" → still a sub scope');
  ok(k('ABC Drywall LLC - Quote.pdf') === 'submoney' && k('ABC Drywall scope - price $12,500.pdf') === 'submoney' && k('Sub scope with prices - Paint.pdf') === 'submoney', 'a sub quote / a sub scope with prices → sub money (never the customer)');
  ok(k('Scope of Work.pdf', '', { text: 'SCOPE OF WORK\nSubcontractor: XYZ Co\nInstall drywall' }) === 'subscope' && k('Scope of Work.pdf', '', { text: 'ABC DRYWALL LLC\n123 Main\nScope: hang board' }) === 'subscope', 'the text the reader has: a "Subcontractor:" label / a sub\'s letterhead → a sub scope');
  ok(k('Scope of Work.pdf', '', { text: 'ABC Drywall LLC\nTotal: $12,500' }) === 'submoney' && k('Scope of Work.pdf', '', { text: 'Customer: Phillips\nReplace ceilings' }) === '', '…with prices → sub money; no sub in the text → a customer scope');
  ok(DS.custNever({ name: 'Drywall scope - ABC Drywall LLC.pdf' }, o) === 'subscope' && DS.custNever({ name: 'x.pdf', scopeFor: 'subs' }) === 'subscope' && DS.custNever({ name: 'Drywall scope - ABC Drywall LLC.pdf' }) === '', 'custNever: the sub scope (by name, or stamped scopeFor subs) is never the customer\'s');
  ok(k('Phillips Plumbing scope.pdf', '', { subs: ['Phillips Plumbing'] }) === 'subscope' && k('Scope of Work - Phillips.pdf', '', { subs: ['Phillips Plumbing'] }) === '', 'a sub\'s name must be there whole ("Phillips" alone is the customer)');
}

/* ══ B. the customer's list ══ */
console.log('B. portal.js: the customer\'s list');
const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const PS = Wd.S;
Wd.seedSample({ photos: 5, crmDocs: false }); Wd.put('subs', SUBS); Wd.resetCaches();
{
  const R = n => Wd.storeFile(Wd.pdfOf(n.replace(/\.pdf$/, ''), [n]), 'pdf', 'application/pdf');
  const PD = (id, name, extra) => Object.assign({ id, pid: PS.pid, name, ref: R(name + id), type: 'application/pdf', size: 3000, uploadedAt: '2026-12-10T15:00:00Z', portalShare: true, portalLive: true, portalLiveAt: '2026-12-10T15:00:00Z', source: 'zip-import' }, extra || {});
  Wd.put('projectDocs', (Wd.get('projectDocs') || []).concat([PD('sr1', 'Drywall scope - ABC Drywall LLC.pdf'), PD('sr2', 'Scope of Work - Phillips.pdf'), PD('sr3', 'ABC Drywall LLC - Quote.pdf'), PD('sr4', 'Hang board scope.pdf', { scopeFor: 'subs' })])); Wd.resetCaches();
  const v = (await Wd.handlerCall('portal', { action: 'view' }, { 'x-portal-token': PS.link })).data;
  const T = (v.docs || []).map(d => d.title + ' ' + (d.file || ''));
  ok(T.some(t => /Scope of Work/.test(t)), 'the customer scope (no sub named) is on the customer\'s list', T);
  ok(!T.some(t => /ABC Drywall|Hang board/.test(t)), 'the sub scope, the sub quote and a scope stamped for subs never are — even ticked', T);
}

/* ══ C. 📄 Post job files ══ */
console.log('C. docpost.js: who a posted scope of work is for');
{
  const DP = require(path.join(build, 'netlify/functions/_lib/docpost.js'));
  const data = { projects: [{ id: 'p1', name: 'Phillips', autoPO: '1234', subs: [] }], subs: [SUBS[0], SUBS[2]] };
  const m1t = 'SCOPE OF WORK\nPO 1234\nReplace the ceilings', m1 = DP.match(DP.parse(m1t, 'Scope of Work - Phillips.pdf'), data, { text: m1t + '\nScope of Work - Phillips.pdf' });
  ok(m1.audience === 'customer' && m1.dest.customer && !m1.dest.sub, 'a scope of work naming no sub → the customer', m1.dest);
  const m2t = 'SCOPE OF WORK\nPO 1234\nABC Drywall LLC will hang board', m2 = DP.match(DP.parse(m2t, 'Scope of Work.pdf'), data, { text: m2t + '\nScope of Work.pdf' });
  ok(m2.audience === 'sub' && m2.dest.sub && !m2.dest.customer && (m2.sub.id === 's1' || (m2.sub.candidates[0] || {}).id === 's1'), 'naming ABC Drywall LLC → a sub paper (ABC Drywall first to pick, as before), never the customer', { d: m2.dest, s: m2.sub });
}

/* ══ D. the CRM ══ */
console.log('D. the CRM: 📦 Import');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/jsz/package/dist/jszip.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'HS6', name: 'Brinkley - CDI', client: 'Head Start', address: '606 Sample Rd, Brinkley, AR 72021', po: 'H206', pm: 'Nick Gray', status: 'Active', updatedAt: '2026-12-10T15:00:00Z', createdAt: '2026-10-02T15:00:00Z', clientEmail: 'cust.hs6@example.com' }]);
H.cset('subs', SUBS); H.cset('vendors', []); H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_automation_pause', { on: false });
const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await H.signIn(a, NICK, 9000);
  await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.subs || []).length >= 3 && !!window._gcZipImport && !!window.GCDocSuper, null, 45000);
  await sleep(1200);
  const pdf = t => Buffer.from('%PDF-1.4\n% ' + t + '\n%%EOF\n', 'latin1');
  const z = new JSZip();
  z.file('606 Sample Rd/Drywall scope - ABC Drywall LLC.pdf', pdf('a'));
  z.file('606 Sample Rd/Scope of Work - Phillips.pdf', pdf('b'));
  z.file('606 Sample Rd/Show in Sub Portal/scope.pdf', pdf('c'));
  z.file('606 Sample Rd/ABC Drywall LLC - Quote.pdf', pdf('d'));
  const ZB = await z.generateAsync({ type: 'nodebuffer' });
  await a.ev(() => window._gcZipImport.open());
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'scopes.zip', mimeType: 'application/zip', buffer: ZB });
  const ZS = await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length === 4 && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 20000);
  const row = n => (ZS && ZS.rows.find(r => r.name === n)) || {};
  const ss = row('Drywall scope - ABC Drywall LLC.pdf'), cs = row('Scope of Work - Phillips.pdf'), fs2 = row('scope.pdf'), qt = row('ABC Drywall LLC - Quote.pdf');
  ok(ss.portal === false && ss.subs === true && ss.share === 'crm' && /sub portal only/.test(ss.shareWhy) && ss.scopeSub === 'ABC Drywall LLC' && !ss.portalWhy, 'preview: the scope naming ABC Drywall → the job\'s subs, 🔒 for the customer ("the sub portal only"), not held back as internal', ss);
  ok(cs.portal === true && cs.share === 'portal' && !cs.portalWhy && !cs.shareWhy && !cs.subs, 'preview: "Scope of Work - Phillips.pdf" → 👁 Show on portal, like the other customer papers', cs);
  ok(fs2.portal === false && fs2.subs === true && fs2.portalRule === 'subs' && fs2.share === 'crm', 'preview: "Show in Sub Portal/scope.pdf" → still the subs', fs2);
  ok(qt.portal === false && qt.subMoney === true && qt.share === 'crm', 'preview: the sub quote → sub money, CRM only', qt);
  const dis = await a.ev(() => { const i = window._gcZipImport.state().rows.findIndex(x => /scope - ABC Drywall LLC\.pdf$/.test(x.name)); const pk = i > -1 && document.querySelector('#gczi-ov [data-gcsh-pick="r' + i + '"]'); return pk ? [...pk.querySelectorAll('[data-gcsh-v]')].map(b => b.getAttribute('data-gcsh-v') + ':' + b.disabled) : null; });
  ok(dis && dis.includes('portal:true') && dis.includes('tell:true'), 'its 👁 / 📣 choices are disabled', dis);
  await a.page().screenshot({ path: path.join(SHOTS, '1_import_scopes.png') }).catch(() => {});
  await a.ev(() => { const sel = document.querySelector('#gczi-ov [data-zi="mode"]'); sel.value = 'HS6'; sel.dispatchEvent(new Event('change')); });
  await sleep(400);
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  await H.waitFor(a, () => window._gcZipImport.state().done, null, 60000); await sleep(1500);
  const zd = await a.ev(async () => ((await window.idbGet('projectDocs')) || []).filter(d => d.source === 'zip-import' && d.pid === 'HS6'));
  const zg = n => zd.find(d => d.name === n) || {};
  const d1 = zg('Drywall scope - ABC Drywall LLC.pdf'), d2 = zg('Scope of Work - Phillips.pdf'), d3 = zg('scope.pdf'), d4 = zg('ABC Drywall LLC - Quote.pdf');
  ok(d1.portalShare === false && d1.shareSubs === true && d1.hideFromCustomer === true && !d1.internal && !d1.portalNever && d1.scopeFor === 'subs' && d1.subOnly === 's1', 'imported: the sub scope → ABC Drywall\'s sub portal (shareSubs, that sub), never the customer, not internal', d1);
  ok(d2.portalShare === true && !d2.internal && !d2.portalNever && !d2.hideFromCustomer, 'imported: the customer scope → on the customer\'s portal', d2);
  ok(d3.portalShare === false && d3.shareSubs === true && d3.hideFromCustomer === true && !d3.internal && !d3.portalNever, 'imported: the Sub Portal folder scope → the subs, not internal', d3);
  ok(d4.portalShare === false && d4.subMoney === true, 'imported: the sub quote stays off the customer\'s portal (sub money)', d4);
  const E = a.errs.concat(a.dialogs.map(d => 'dialog ' + d.type)).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed|net::ERR/.test(e));
  ok(!E.length, 'no page errors, no pop-ups', E);
} finally { for (const x of OPEN) { try { await x.close(); } catch (e) {} } }
console.log('\nSCOPERULE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
