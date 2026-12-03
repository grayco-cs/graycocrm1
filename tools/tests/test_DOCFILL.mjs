// test_DOCFILL.mjs <build-dir> — patch DOCFILL (owner 12/3: "I thought if I upload all documents, contracts etc. it would read them and add
// contract value etc. in that job"). Offline harness (GC_HARNESS = harness_N.mjs), made-up jobs / people, fixture PDFs made here.
// The CRM runs in Chromium; 📄 Post job files reads each paper through the REAL doc-post.js read path (readOne → _lib/pdftext.js,
// _lib/docpost.js parse / match / extract) answered in this process; files are kept in memory here (nothing leaves this computer).
//   1. a contract PDF on a job with empty fields → contract value, PO #, start / completion dates, scope filled + "Contract value
//      $48,500 added from Contract.pdf" on the done card, the source kept on the job (file, version, who)
//   2. a job that already has $45,000 → not changed; one small question "Contract says $48,500 — job has $45,000. Use $48,500?"
//      (no popup) → Use sets it (who tapped it is kept)
//   3. a SIGNED change order → added as approved and counted in the contract total; an UNSIGNED one → pending, not counted
//   4. ↩ Undo → the earlier values are back (the record stays, marked undone; the added change order archived as void)
//   5. a lien waiver and a jobsite photo → no job field changes
//   6. the role gate (a crew role fills nothing), no page errors
// Usage: node tools/tests/test_DOCFILL.mjs <dir with index.html>
import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || SP + '/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const FN = path.join(build, 'netlify/functions');
const DOCPOST = require(path.join(FN, 'doc-post.js'));
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdfOf = (title, lines) => sel.buildPdf([{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' }]);
cset('projects', [
  { id: 'P1', name: 'Sample Roof', client: 'Test Client One', address: '101 Demo St, Memphis, TN 38103', type: 'Roofing', pm: 'Nick Gray', status: 'Active', subs: [{ id: 'PS1', subId: 'SUB1', name: 'Test Drywall LLC' }], updatedAt: ago(2) },
  { id: 'P2', name: 'Sample Porch', client: 'Test Client Two', address: '202 Demo Ave, Memphis, TN 38104', autoPO: 'S2002', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 45000, startDate: '2027-01-11', updatedAt: ago(2) },
  { id: 'P3', name: 'Sample Kitchen', client: 'Test Client Three', address: '303 Demo Rd, Memphis, TN 38105', autoPO: 'S3003', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 20000, updatedAt: ago(2) },
  { id: 'P4', name: 'Sample Deck', client: 'Test Client Four', address: '404 Demo Ln, Memphis, TN 38106', autoPO: 'S4004', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', updatedAt: ago(2) }]);
cset('subs', [{ id: 'SUB1', name: 'Test Drywall LLC', contact: 'Test Sub', email: 'sub@example.test' }]);
cset('changeOrders', []); cset('invoices', []); cset('projectDocs', []); cset('schedule', []); cset('leads', []);

/* the papers (made here) */
const FILES = new Map();   // ref → { buf, ext }
const ref = (buf, ext) => { const r = 'sb:crm-files/' + crypto.createHash('sha256').update(buf).digest('hex') + '.' + ext; FILES.set(r, { buf, ext }); return r; };
const CONTRACT = l => pdfOf('Construction Contract', l);
const P1C = CONTRACT(['Client: Test Client One', 'PO S1001', 'Property address: 101 Demo St, Memphis, TN 38103', 'Contract sum: $48,500.00', 'Deposit: $5,000.00', 'Start date: 01/05/2027',
  'Substantial completion date: March 1, 2027', 'Scope of work: Tear off and replace the roof,', 'new gutters and downspouts.', 'Signed by: Test Client One']);
const P2C = CONTRACT(['Client: Test Client Two', 'PO S2002', 'Property address: 202 Demo Ave, Memphis, TN 38104', 'Contract sum: $48,500.00', 'Start date: 01/11/2027']);
const CO1 = pdfOf('Change Order #1', ['Customer: Test Client Three', 'PO S3003', 'Property address: 303 Demo Rd, Memphis, TN 38105', 'Description of change: Add a skylight over the kitchen', 'Amount of this change order: $2,400.00', 'New contract sum: $22,400.00', 'Signed by: Test Client Three']);
const CO2 = pdfOf('Change Order #2', ['Customer: Test Client Three', 'PO S3003', 'Property address: 303 Demo Rd, Memphis, TN 38105', 'Description of change: Upgrade the cabinet hardware', 'Amount of this change order: $1,200.00']);
const P4C = CONTRACT(['Client: Test Client Four', 'PO S4004', 'Property address: 404 Demo Ln, Memphis, TN 38106', 'Contract sum: $12,750.00', 'Start date: 02/01/2027', 'Completion date: 02/20/2027']);
const LIEN = pdfOf('Conditional Waiver and Release on Progress Payment', ['Claimant: Test Drywall LLC', 'Project address: 101 Demo St, Memphis, TN 38103', 'Through date: 11/27/2026', 'Amount of this payment: $4,200.00']);

/* the functions the page calls: doc-post 'read' through the real read path; the rest answered plainly (nothing sent) */
let PAGE = null;
onFn('doc-post', async ({ body }) => {
  if (body && body.action === 'read') {
    const crm = await PAGE.evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: (window._crm && window._crm.subs) || [], vendors: [] }));
    const items = [];
    for (const it of (body.items || [])) items.push(await DOCPOST._t.readOne(it, body, crm, async r => FILES.get(r) || null));
    return { ok: true, items };
  }
  if (body && body.action === 'sign-post') return { ok: true, id: 'ss_' + Date.now(), mail: 'held_undo' };
  if (body && body.action === 'signed') return { ok: true, items: [] };
  return { ok: true };
});
onFn('portal-sign', async () => ({ ok: true, id: 'req_' + Date.now() }));

try {
  const A = await computer('Nick', { build });
  PAGE = A.page();
  await signIn(A, NICK, 20000);
  ok(!!(await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 4 && typeof window._gcSetCOs === 'function' && typeof window._gcxPatchJob === 'function' && !!window._gcDocFill && !!window._gcPostDoc, null, 60000)), 'the CRM is open with the jobs, Post job files and the DOCFILL helper');
  await PAGE.exposeFunction('nodeStore', async (b64, name) => { const buf = Buffer.from(b64, 'base64'); const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, 'pdf'])[1].toLowerCase(); return { ref: ref(buf, ext), type: ext === 'png' ? 'image/png' : 'application/pdf', size: buf.length }; });
  await A.ev(() => {
    window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); };
    window.__drop = (list) => { const fs = list.map(([b64, n, t]) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], n, { type: t || 'application/pdf' }); });
      if (!document.getElementById('gcpd-sheet')) window._gcPostDoc.open({}); return window._gcPostDoc.files(fs); };
  });
  const job = id => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
  const card = name => A.ev(n => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes(n)); return c ? { text: c.innerText, done: c.hasAttribute('data-gcpd-done'), html: c.innerHTML } : null; }, name);
  const drop = async (list) => { await A.ev(l => window.__drop(l), list.map(([b, n, t]) => [Buffer.from(b).toString('base64'), n, t])); };
  const waitCard = (name, rx, ms) => waitFor(A, ([n, r]) => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes(n)); return !!c && new RegExp(r).test(c.innerText); }, [name, rx.source], ms || 30000);

  /* the CRM gives every job without a PO its own auto PO a few seconds after it opens (_gcEnsurePOs): wait for it, so the run is the same
     on a fast or a busy computer — the paper's PO is then a DIFFERENT value on a job that has one (asked, never overwritten) */
  const autoPO1 = await waitFor(A, () => { const L = window._crm.projects || [], po = id => (L.find(x => x.id === id) || {}).autoPO;
    return po('P2') === 'S2002' && po('P3') === 'S3003' && po('P4') === 'S4004' && po('P1'); }, null, 60000).then(() => A.ev(() => ((window._crm.projects || []).find(x => x.id === 'P1') || {}).autoPO));
  console.log('1. a contract on a job with empty fields → filled, shown, recorded');
  await drop([[P1C, 'Contract.pdf']]);
  await waitCard('Contract.pdf', /added from Contract\.pdf/);
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && +p.contract === 48500 && p.startDate; }, null, 30000);
  const p1 = await job('P1'), c1 = await card('Contract.pdf');
  ok(p1 && +p1.contract === 48500 && p1.startDate === '2027-01-05' && p1.endDate === '2027-03-01', 'contract value $48,500, start Jan 5 and completion Mar 1, 2027 filled from the contract', p1 && { c: p1.contract, s: p1.startDate, e: p1.endDate });
  ok(!!autoPO1 && p1.autoPO === autoPO1, 'the PO the job already has (the CRM\'s auto PO ' + autoPO1 + ') is not overwritten by the paper\'s PO S1001', p1 && p1.autoPO);
  ok(p1 && /^Tear off and replace the roof, new gutters and downspouts\.$/.test(p1.scope || ''), 'the scope summary filled (the lines under "Scope of work:")', p1 && p1.scope);
  ok(p1 && p1.client === 'Test Client One', 'the client the job already had (the same name) is left as it is', p1 && p1.client);
  ok(c1 && /Contract value \$48,500 added from Contract\.pdf/.test(c1.text) && /Start date Jan 5, 2027 added/.test(c1.text) && /↩ Undo \(3 min\)/.test(c1.text), 'the done card: "Contract value $48,500 added from Contract.pdf" (+ dates, scope) and the same ↩ Undo (3 min)', c1 && c1.text);
  ok(c1 && new RegExp('Contract says PO # S1001 — job has ' + autoPO1 + '\\. Use S1001\\?').test(c1.text), 'the different PO is one Use / Keep question on the same card', c1 && c1.text);
  const log1 = (p1 && p1.docFill) || [];
  ok(log1.length >= 5 && log1.every(e => e.file === 'Contract.pdf' && e.version >= 1 && e.postedBy === 'Nick Gray' && e.docId) && log1.some(e => e.field === 'contract' && e.value === 48500 && e.how === 'filled') && log1.some(e => e.field === 'autoPO' && e.how === 'asked'), 'the job keeps where each value came from (file, version, who posted it, filled or asked)', log1);
  /* Use on the PO question (scoped to this paper's card) */
  await A.ev(() => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes('Contract.pdf') && !(x.textContent || '').includes('Porch')); c.querySelector('[data-gcdf-use]').click(); });
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && p.autoPO === 'S1001'; }, null, 30000);
  ok((await job('P1')).autoPO === 'S1001', 'Use → the job\'s PO is S1001');
  ok(p1 && p1.contractFrom && p1.contractFrom.file === 'Contract.pdf' && p1.contractFrom.via === 'post-job-files', 'the contract carries contractFrom (the CRM\'s own "where the contract came from")', p1 && p1.contractFrom);
  ok(p1 && p1._fe && p1._fe.contract && +p1._fe.contract.v === 48500, 'written through the job\'s person-edit save (stamped like an ✏️ Edit Project edit — an older copy never takes it back)', p1 && p1._fe);
  ok(!!(await waitFor(A, () => true, null, 100)) && await (async () => { for (let i = 0; i < 40; i++) { const c = (cget('projects') || []).find(x => x.id === 'P1'); if (c && +c.contract === 48500) return true; await sleep(500); } return false; })(), 'the filled job reaches the cloud');

  console.log('2. a job that already has a different value → asks, does not overwrite; Use applies it');
  await drop([[P2C, 'Porch contract.pdf']]);
  await waitCard('Porch contract.pdf', /Use \$48,500\?/);
  const p2a = await job('P2'), c2 = await card('Porch contract.pdf');
  ok(p2a && +p2a.contract === 45000, 'the job\'s $45,000 is not changed by itself', p2a && p2a.contract);
  ok(c2 && /Contract says \$48,500 — job has \$45,000\. Use \$48,500\?/.test(c2.text) && /data-gcdf-use/.test(c2.html) && /data-gcdf-keep/.test(c2.html), 'one small question on the result: "Contract says $48,500 — job has $45,000. Use $48,500?" with Use / Keep', c2 && c2.text);
  ok(!/added from Porch/.test(c2 && c2.text || '') && p2a.startDate === '2027-01-11', 'the same start date is left alone (nothing to ask)');
  ok(A.dialogs.length === 0 && !(await A.ev(() => !!document.querySelector('.gcx12-ov,[role=alertdialog]'))), 'no popup');
  await A.ev(() => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes('Porch contract.pdf')); c.querySelector('[data-gcdf-use]').click(); });
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P2'); return p && +p.contract === 48500; }, null, 30000);
  const p2b = await job('P2'), c2b = await card('Porch contract.pdf');
  const used = ((p2b && p2b.docFill) || []).find(e => e.field === 'contract');
  ok(p2b && +p2b.contract === 48500 && /Contract value set to \$48,500/.test(c2b.text), 'Use → the contract is $48,500', c2b && c2b.text);
  ok(used && used.how === 'used' && used.acceptedBy === 'Nick Gray' && used.was === 45000 && used.file === 'Porch contract.pdf', 'the record says who accepted it and what it was', used);

  console.log('3. change orders: signed → added and counted; unsigned → pending, not counted');
  await drop([[CO1, 'CO1.pdf'], [CO2, 'CO2.pdf']]);
  await waitCard('CO1.pdf', /Change order CO-1/); await waitCard('CO2.pdf', /Change order CO-2/);
  const cos = await A.ev(() => (window._crm.changeOrders || []).filter(c => c.pid === 'P3').map(c => ({ num: c.num, amt: c.amt, status: c.status, file: c.fileName, signed: c.customerSigned })));
  const tot = await A.ev(() => window._gcContractWithCOs('P3'));
  ok(cos.some(c => c.num === 'CO-1' && c.amt === 2400 && c.status === 'approved' && c.signed === true && c.file === 'CO1.pdf'), 'the signed change order #1 ($2,400) is on the job\'s change orders, approved', cos);
  ok(cos.some(c => c.num === 'CO-2' && c.amt === 1200 && c.status === 'pending' && !c.signed), 'the unsigned change order #2 ($1,200) is listed as pending', cos);
  ok(tot === 22400, 'the contract total with change orders counts only the signed one: $20,000 + $2,400 = $22,400', tot);
  const c3 = await card('CO1.pdf'), c4 = await card('CO2.pdf');
  ok(/Change order CO-1 \$2,400 \(signed\) added from CO1\.pdf — counted in the contract total/.test(c3.text) && /CO-2 \$1,200 added from CO2\.pdf as pending — not signed/.test(c4.text), 'the cards say which was counted and which waits', [c3.text, c4.text]);
  const p3 = await job('P3');
  ok(+p3.contract === 20000, 'the job\'s own contract is not touched by a change order');

  console.log('4. ↩ Undo restores the earlier values');
  const po4 = (await job('P4')).autoPO;
  await drop([[P4C, 'Deck contract.pdf']]);
  await waitCard('Deck contract.pdf', /added from Deck contract\.pdf/);
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P4'); return p && +p.contract === 12750; }, null, 30000);
  const p4a = await job('P4');
  ok(+p4a.contract === 12750 && p4a.startDate === '2027-02-01' && p4a.endDate === '2027-02-20' && p4a.autoPO === po4, 'filled first ($12,750, Feb 1 – Feb 20)', p4a && { c: p4a.contract, s: p4a.startDate, e: p4a.endDate });
  await A.ev(() => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes('Deck contract.pdf')); c.querySelector('[data-gcpd-undo]').click(); });
  await waitFor(A, () => !!document.querySelector('[data-gcdf-undone]'), null, 30000);
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P4'); return p && !(+p.contract > 0); }, null, 30000);
  const p4b = await job('P4');
  ok(!(+p4b.contract > 0) && !p4b.startDate && !p4b.endDate && p4b.autoPO === po4, 'Undo → the contract, start and completion are back as they were (empty); the PO it already had stays', p4b && { c: p4b.contract, s: p4b.startDate, e: p4b.endDate, po: p4b.autoPO });
  ok((p4b.docFill || []).length >= 3 && (p4b.docFill || []).every(e => e.undoneAt && e.undoneBy === 'Nick Gray'), 'the record is kept (archived as undone — never removed)', p4b.docFill);
  ok(/back as they were/.test((await card('Deck contract.pdf')).text), 'the card says the job\'s values are back');
  /* Undo of a signed change order: archived (void), no longer counted */
  await A.ev(() => { const c = [...document.querySelectorAll('[data-gcpd-card]')].find(x => (x.textContent || '').includes('CO1.pdf')); c.querySelector('[data-gcpd-undo]').click(); });
  await waitFor(A, () => (window._crm.changeOrders || []).some(c => c.pid === 'P3' && c.num === 'CO-1' && c.status === 'void'), null, 30000);
  const co1b = await A.ev(() => (window._crm.changeOrders || []).filter(c => c.pid === 'P3' && c.num === 'CO-1').map(c => ({ status: c.status, archived: c.archived })));
  ok(co1b.length === 1 && co1b[0].status === 'void' && co1b[0].archived === true && await A.ev(() => window._gcContractWithCOs('P3')) === 20000, 'Undo on the signed change order: archived as void (kept), the total is $20,000 again', co1b);

  console.log('5. a lien waiver and a photo change no job fields');
  const snap = id => job(id).then(p => JSON.stringify(['contract', 'autoPO', 'startDate', 'endDate', 'client', 'scope'].map(k => p[k])));
  const s1 = await snap('P1'), coN = await A.ev(() => (window._crm.changeOrders || []).length), log1n = (await job('P1')).docFill.length;
  await drop([[LIEN, 'waiver.pdf'], [PNG1, 'jobsite.png', 'image/png']]);
  await waitFor(A, () => [...document.querySelectorAll('[data-gcpd-card]')].filter(x => /waiver\.pdf|jobsite\.png/.test(x.textContent) && !/Reading…/.test(x.textContent)).length >= 2, null, 30000);
  await sleep(1500);
  const lw = await card('waiver.pdf');
  ok(lw && !/added from|Use \$|Change order/.test(lw.text), 'the lien waiver goes through Post job files as before (filed, or its one question) — nothing about job values on its card', lw && lw.text);
  ok(await snap('P1') === s1 && (await job('P1')).docFill.length === log1n && await A.ev(() => (window._crm.changeOrders || []).length) === coN, 'the job\'s fields, its record and the change orders are unchanged after the lien waiver and the photo');
  ok(!(await A.ev(() => !!document.querySelector('[data-gcdf]') && [...document.querySelectorAll('[data-gcpd-card]')].some(x => /jobsite\.png|waiver\.pdf/.test(x.textContent) && x.querySelector('[data-gcdf]')))), 'no DOCFILL lines on those cards');

  console.log('6. the role gate · page errors');
  const crew = await A.ev(() => { const keep = window._gcMeUser; window._gcMeUser = () => ({ name: 'Test Crew', role: 'Crew' }); const d = document.createElement('div'); d.innerHTML = '<div class="gcpd-row"><button data-gcpd-undo></button></div>';
    const r = window._gcDocFill.run({ card: d, it: { name: 'x.pdf' }, m: { job: { pid: 'P4' }, kind: 'contract', audience: 'customer', label: 'Contract' }, read: { fill: { contract: 99999 } }, p: {} }); window._gcMeUser = keep; return Promise.resolve(r).then(x => x === null && !d.querySelector('[data-gcdf]')); });
  ok(crew === true, 'a crew role (gated by role, not by name) fills nothing');

  console.log('7. a paper\'s value written while ✏️ Edit Project is open is kept when the form is saved (EDITMIX)');
  await A.ev(() => { document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()); window._setView('projects'); window._navToJob('P4'); });
  await waitFor(A, () => { const h = [...document.querySelectorAll('h1')].find(x => x.offsetParent); return h && h.textContent.trim() === 'Sample Deck'; }, null, 20000);
  const clickBtn = re => A.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && rx.test((x.textContent || '').trim())); if (b) { b.click(); return true; } return false; }, re.source);
  ok(await clickBtn(/^✏️ Edit Project$/), 'the Edit Project form is open on the job');
  await sleep(800);
  await drop([[P4C, 'Deck contract again.pdf']]);
  await waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P4'); return p && +p.contract === 12750; }, null, 30000);
  await A.ev(() => document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()));
  const cl = await A.page().evaluateHandle(() => [...document.querySelectorAll('input')].find(i => i.offsetParent && i.value === 'Test Client Four'));
  if (cl && cl.asElement()) await cl.asElement().fill('Test Client Four B');
  await sleep(300);
  ok(await clickBtn(/^(💾 )?Save( Changes)?$/), 'the form is saved (the client typed)');
  await sleep(2500);
  const p4c = await job('P4');
  ok(p4c.client === 'Test Client Four B' && +p4c.contract === 12750 && p4c.startDate === '2027-02-01' && p4c.endDate === '2027-02-20', 'the typed client is saved and the paper\'s contract / dates written while the form was open are kept', p4c && { cl: p4c.client, c: p4c.contract, s: p4c.startDate, e: p4c.endDate });
  ok(A.errs.length === 0, 'no page errors', A.errs);
  await A.close();
} catch (e) { ok(false, 'the test ran', String(e && e.stack || e).slice(0, 600)); }
console.log('DOCFILL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
