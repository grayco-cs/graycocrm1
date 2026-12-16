// test_CONTRACTAMT.mjs <build-dir> — patch CONTRACTAMT (owner 12/4: the Projects list with Contract $0.00 / Profit $0.00 on job after job;
// "these jobs haven't been reading the contracts and prices in them to then make that the contract number on project here").
// Made-up jobs, people and papers only. Offline: the CRM in the harness (GC_HARNESS = harness_N.mjs) and the REAL customer portal (the
// custportal world: the site + the real functions on a local server), each driven in a browser, desktop and iPhone width.
//   0  the reader (node): a contract sum next to "corporate" / "limited" (the old reader dropped it), a proposal "TOTAL:", two different
//      contract sums → not sure, an empty (scanned) file → not sure, a signature on the paper
//   1  an estimate on a job → the estimating colour, "preliminary", grey "Est. $X", Contract "—", not in the P&L / accounting
//   2  the customer signs and returns the estimate in the real portal (iPhone) → the job turns green by itself, Contract = the signed
//      total, in the P&L
//   3  a PM (iPhone width) posts a signed contract PDF on a job still estimating → green, Contract = the PDF's total, in the P&L
//   4  a change order signed in the real portal (desktop) adds to the contract and the P&L; an unsigned one does not
//   5  bid numbers (our bid, a typed number on a bidding job) never count
//   6  a typed contract wins; the signed papers saying more → "📄 Signed total $X — use it?" → ✅ Use
//   7  a signed PDF with no readable amount → "❓ Scanned paper …" (patch CAMT2: the reason on screen)
//   8  old data on staff load: a signed job not green → green + Contract; only an estimate → Est.; lost / cancelled / archived
//      untouched; running it again changes nothing
//   9  admin ↩ Undo → the previous stage and value come back (and stay)
//  10  a cancelled job drops out of the P&L
//  11  every leak where a bidding / estimating number fed money totals: one assertion each
//      + no page errors, no blocking dialogs, no sideways scroll on the iPhone width
// Usage: node tools/tests/test_CONTRACTAMT.mjs <dir with index.html>
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const FN = path.join(build, 'netlify/functions');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ── 0. the reader, in node (the same file the page runs) ── */
console.log('0. the reader');
const tailSrc = (() => { const a = INDEX.indexOf('<script id="gc-patch-contractamt">'); return a < 0 ? '' : INDEX.slice(a + 34, INDEX.indexOf('\n</script>', a)); })();
ok(!!tailSrc, 'the CONTRACTAMT script is in the page');
const RD = (() => { if (!tailSrc) return () => ({}); const w = { setTimeout: () => 0, _crm: {} }; new Function('window', 'document', tailSrc)(w, {}); return w._gcCAmt.read; })();
const r1 = RD('ARTICLE 4 CONTRACT SUM\nThe Owner shall pay the Contractor, a separate corporate entity with limited liability, the Contract Sum of One Hundred Twenty Three Thousand Four Hundred Fifty Six Dollars ($123,456.00), subject to additions and deductions.\nInsurance: general liability limit $1,000,000 per occurrence');
ok(r1.amount === 123456 && r1.conf === 3, 'a contract sum next to "separate corporate … limited" is read ($123,456.00) — the old reader threw it away', r1);
const r2 = RD('PROPOSAL\nKitchen remodel\nSubtotal $40,000.00\nTax $3,000.00\nTOTAL: $43,000.00\nAccepted by: Sam Sample');
ok(r2.amount === 43000 && r2.sig === true, 'a proposal "TOTAL: $43,000.00" (not the subtotal / tax) + its signature line', r2);
const r3 = RD('Contract Sum: $10,000.00\nContract Sum: $12,000.00');
ok(r3.unsure === true && !r3.amount, 'two different contract sums → not sure (❓), never a guess', r3);
const r4 = RD('');
ok(r4.unsure === true && /no text/.test(r4.why), 'an empty (scanned) file → not sure', r4);

/* ── the papers ── */
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdfOf = (title, lines) => sel.buildPdf([{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const BLANK = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
const FILES = new Map(); const GETS = {};
const ref = (buf, ext) => { const h = crypto.createHash('sha256').update(buf).digest('hex'); FILES.set(h, buf); return 'sb:crm-files/' + h + '.' + (ext || 'pdf'); };
const doc = (id, pid, cat, name, buf, extra) => Object.assign({ id, pid, cat, name, ref: ref(buf), type: 'application/pdf', size: buf.length, uploaded: '2026-11-20', uploadedAt: '2026-11-20T15:00:00.000Z', by: 'Nick Gray' }, extra || {});
const UPLOAD = pdfOf('Construction Contract', ['Client: Sample Client Three', 'Property address: 303 Sample Rd, Memphis, TN 38103', 'Contract sum: $75,000.00', 'Signed by: Sample Client Three']);

/* ── the CRM's data (made up) ── */
resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
const NOW = new Date().toISOString(), T0 = Date.now() - 60000;   /* the release moment for this run (window.__GC_CAMT_SINCE__) */
const J = (id, name, status, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address: id + ' Sample Rd, Memphis, TN 38103', autoPO: 'Q' + id, po: 'Q' + id, type: 'Residential Reno', pm: 'Demo PM', status, contract: '', created: NOW.slice(0, 10), createdAt: NOW, updatedAt: NOW, savedAt: NOW }, extra || {});
const PAST = { created: '2026-11-01', createdAt: '2026-11-01T15:00:00.000Z', updatedAt: ago(3), savedAt: ago(3) };   /* jobs made before the release */
const PAST_IDS = ['O8', 'O9', 'O5', 'J10', 'J11', 'J12', 'B1', 'B2', 'B3', 'B4'];   /* B5's signed estimate needs no reading: it is filled on load (checked in 12) */
cset('projects', [
  J('J1', 'Sample Estimate Job', 'estimating'),
  J('PSAMPLE1', 'Sample Portal Job', 'estimating'),
  J('J3', 'Sample Upload Job', 'estimating'),
  J('J4', 'Sample CO Job', 'active', { contract: 50000 }),
  J('J5', 'Sample Bid Job', 'bidding', { contract: 30000, bidAmount: 99000 }),
  J('J6', 'Sample Typed Job', 'active', { contract: 100000, contractTypedAt: NOW, _fe: { contract: { v: 100000, at: NOW, by: 'Nick Gray', was: [] } } }),
  J('J7', 'Sample Scan Job', 'estimating'),
  J('J13', 'Sample Proposal Job', 'estimating'),
  J('J14', 'Sample Counted Job', 'active', { contract: 40000 }),
  J('J15', 'Sample Green Empty Job', 'active'),
  J('J16', 'Sample Override Job', 'estimating'),
  J('J17', 'Sample Held Job', 'estimating'),
  J('O8', 'Sample Old Active Job', 'active', PAST),
  J('O9', 'Sample Old Bidding Job', 'bidding', PAST),
  J('O5', 'Sample Old Typed Bid Job', 'bidding', Object.assign({ contract: 25000 }, PAST)),
  J('J10', 'Sample Lost Job', 'lost', PAST),
  J('J11', 'Sample Archived Job', 'active', Object.assign({ archived: true, archivedAt: ago(5) }, PAST)),
  J('J12', 'Sample Cancelled Job', 'cancelled', PAST),
  /* BACKFILL: past real-work jobs and their papers */
  J('B1', 'Sample Old Typed Job', 'completed', Object.assign({ contract: 50000 }, PAST)),
  J('B2', 'Sample Old Unsigned Job', 'on_hold', PAST),
  J('B3', 'Sample Old Scan Job', 'active', PAST),
  J('B4', 'Head Start - Sample Center', 'approved', Object.assign({ client: 'Sample CDI Head Start', autoPO: 'QB4', po: 'QB4' }, PAST)),
  J('B5', 'Sample Old Estimate Job', 'active', PAST)]);
const ESTS = [
  { id: 'EST1', pid: 'J1', name: 'Sample kitchen', num: '1001', status: 'bidding', totalCharge: 48250, savedAt: NOW, date: NOW.slice(0, 10), lines: [] },
  { id: 'EST_PS', pid: 'PSAMPLE1', name: 'Sample portal kitchen', num: '1002', status: 'bidding', totalCharge: 61000, savedAt: NOW, date: NOW.slice(0, 10), lines: [] },
  { id: 'EST16', pid: 'J16', name: 'Sample override', num: '1016', status: 'bidding', totalCharge: 70000, savedAt: NOW, date: NOW.slice(0, 10), lines: [] },
  { id: 'ESTB5', pid: 'B5', name: 'Sample old signed', num: '0505', status: 'signed', signedAt: '2026-10-20T15:00:00.000Z', totalCharge: 33000, savedAt: '2026-10-20T15:00:00.000Z', date: '2026-10-20', lines: [] },
  { id: 'ESTO9', pid: 'O9', name: 'Sample old bid', num: '0909', status: 'bidding', totalCharge: 15000, savedAt: '2026-11-02T15:00:00.000Z', date: '2026-11-02', lines: [] }];
cset('estimates', ESTS);
cset('cos', [
  { id: 'COB5', pid: 'B5', num: 'CO-1', desc: 'Sample old extra', amt: 2000, status: 'approved', customerSigned: true, date: '2026-10-25' },
  { id: 'CO4A', pid: 'J4', num: 'CO-1', desc: 'Extra outlets', amt: 5000, status: 'approved', customerSigned: true, date: '2026-11-20' },
  { id: 'CO4B', pid: 'J4', num: 'CO-2', desc: 'Upgrade tile', amt: 2000, status: 'pending', date: '2026-11-21' },
  { id: 'CO_PS1', pid: 'PSAMPLE1', num: 'CO-1', desc: 'Sample pantry shelves', amt: 3500, status: 'pending', date: '2026-11-25', createdAt: '2026-11-25T15:00:00.000Z' },
  { id: 'CO_PS2', pid: 'PSAMPLE1', num: 'CO-2', desc: 'Sample extra lights', amt: 1200, status: 'pending', date: '2026-11-25', createdAt: '2026-11-25T15:00:00.000Z' }]);
const HELD = pdfOf('Construction Contract', ['Contract Sum: $42,000.00', 'Signed by: Sample Client J17']);
const NEWDOC = { uploaded: NOW.slice(0, 10), uploadedAt: NOW };
cset('projectDocs', [
  doc('D6', 'J6', 'Contracts', 'Sample Typed Contract - SIGNED.pdf', pdfOf('Construction Contract', ['Contract Sum: $123,456.00', 'Signed by: Sample Client J6']), NEWDOC),
  doc('D7', 'J7', 'Contracts', 'Sample Scan Contract - signed.pdf', BLANK, NEWDOC),
  doc('D13', 'J13', 'Proposals', 'Sample Proposal.pdf', pdfOf('Proposal', ['Proposal total: $9,900.00']), NEWDOC),
  doc('D5', 'J5', 'Sub Docs', 'Sample Sub Bid - Drywall.pdf', pdfOf('Subcontractor bid', ['Total bid: $14,000.00']), NEWDOC),
  doc('D8', 'O8', 'Contracts', 'Executed Agreement - Sample.pdf', pdfOf('Agreement', ['Contract Sum: $88,000.00'])),
  doc('D9', 'O9', 'Contracts', 'Sample Bid Contract SIGNED.pdf', pdfOf('Construction Contract', ['Contract price: $66,000.00'])),
  doc('D10', 'J10', 'Contracts', 'Sample Lost Contract SIGNED.pdf', pdfOf('Construction Contract', ['Contract Sum: $11,000.00'])),
  doc('D11', 'J11', 'Contracts', 'Sample Archived Contract SIGNED.pdf', pdfOf('Construction Contract', ['Contract Sum: $12,000.00'])),
  doc('D12', 'J12', 'Contracts', 'Sample Cancelled Contract SIGNED.pdf', pdfOf('Construction Contract', ['Contract Sum: $13,000.00'])),
  doc('DB1', 'B1', 'Contracts', 'Signed Contract - Sample B1.pdf', pdfOf('Construction Contract', ['Contract Sum: $52,000.00'])),
  doc('DB2', 'B2', 'Contracts', 'Proposal - Sample B2.pdf', pdfOf('Proposal', ['Proposal total: $30,000.00'])),
  doc('DB3', 'B3', 'Contracts', 'Agreement - Sample B3 - signed.pdf', BLANK),
  doc('DB4', 'B4', 'Contracts', 'CDI Contract - Sample Center - SIGNED BY GRAYCO.pdf', pdfOf('AIA Document A101 - Standard Form of Agreement Between Owner and Contractor', ['ARTICLE 4 CONTRACT SUM',
    '§ 4.1 The Owner shall pay the Contractor the Contract Sum in current funds for the Contractor\'s performance of the Contract. The Contract Sum shall be Two Hundred Ten Thousand Dollars and Zero Cents ($ 210,000.00 ), subject to additions and deductions as provided in the Contract Documents.',
    '§ 4.2.1 Alternates, if any, included in the Contract Sum: Alt 1 Playground fence $4,500.00', '§ 4.3 Allowances, if any, included in the Contract Sum: Electrical $5,000.00',
    'Insurance: general liability limit $1,000,000 per occurrence, $2,000,000 aggregate']))]);
const PAST_F = ['id', 'contract', 'contractAmount', 'estValue', 'contractFrom', 'estimateFrom', 'contractLog', 'contractDocReads', 'contractSigned', 'contractSignedAt', 'contractOverride', 'soldAt'];   /* what CONTRACTAMT writes (other modules may move a stage or archive a lost job) */
const GREEN_RX = /^(approved|active|on_hold)$/;
const notGreened = L => L.filter(p => ['O9', 'O5'].includes(p.id)).every(p => !GREEN_RX.test(p.status)) && L.filter(p => PAST_IDS.includes(p.id)).every(p => !(p.statusLog || []).some(x => /^signed|admin override/.test(x.why || '')));
const pastOf = L => JSON.stringify(L.filter(p => PAST_IDS.includes(p.id)).map(p => PAST_F.map(f => [f, p[f] === undefined ? null : p[f]])));
const PAST_SEED = pastOf(cget('projects'));
cset('schedule', []); cset('leads', []); cset('invs', []); cset('invoices', []); cset('expenses', []); cset('gc_sign_requests', []);

/* 📄 Post job files: the REAL read path (doc-post.js readOne → _lib/docpost.js) */
const DOCPOST = require(path.join(FN, 'doc-post.js'));
onFn('doc-post', async ({ body, A }) => {
  if (body && body.action === 'read') {
    let crm = { projects: [], subs: [], vendors: [] };
    for (let i = 0; i < 5; i++) { try { crm = await A.page().evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: [], vendors: [] })); break; } catch (e) { await sleep(1000); } }   /* the page may be reloading (sign-in) */
    const items = [];
    for (const it of (body.items || [])) items.push(await DOCPOST._t.readOne(it, body, crm, async r => { const h = /crm-files\/([0-9a-f]{64})/.exec(r); const b = h && FILES.get(h[1]); return b ? { buf: b, ext: 'pdf' } : null; }));
    return { ok: true, items };
  }
  return { ok: true, items: [] };
});

async function boot(name, email, mobile, bfDelay){
  const A = await computer(name, { build, mobile, init: ['window.__GC_CAMT_SINCE__ = ' + T0 + '; window.__GC_CAMT_BF_DELAY__ = ' + (bfDelay || 1e9) + ';'] });
  await A.ctx.route(/\/storage\/v1\/object\/(authenticated\/)?crm-files\/([0-9a-f]{64})\.[a-z]+/, r => {
    const h = /crm-files\/([0-9a-f]{64})/.exec(r.request().url())[1]; GETS[h] = (GETS[h] || 0) + 1;
    const b = FILES.get(h); if (!b) return r.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } });
    return r.fulfill({ status: 200, body: b, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' } });
  });
  await A.page().exposeFunction('nodeStore', async (b64, nm) => { const buf = Buffer.from(b64, 'base64'); return { ref: ref(buf), type: 'application/pdf', size: buf.length }; });
  await signIn(A, email, 20000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 18 && !!window._gcCAmt && typeof window._gcxPatchJob === 'function', null, 60000);
  await A.ev(() => { window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); }; });
  return A;
}
const job = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id) || {}; return { status: p.status, contract: p.contract, estValue: p.estValue, from: p.contractFrom && p.contractFrom.file, log: (p.contractLog || []).map(x => x.how + (x.undone ? ':undone' : '')), signed: p.contractSigned && p.contractSigned.amount }; }, id);
const pnl = A => A.ev(async () => { const d = await window._gcCompanyPnL(); const by = {}; d.jobs.forEach(j => { by[j.pid] = j.revenue; }); return { revenue: d.totals.revenue, by }; });
const cellOf = (A, id) => A.ev(id => { const c = document.querySelector('[data-gc-ca="' + id + '"]'); if (!c) return null; const tr = c.closest('tr'); const pf = tr && tr.querySelector('[data-gc-ca-profit]');
  return { t: c.innerText.replace(/\s+/g, ' ').trim(), profit: pf ? pf.innerText.trim() : null, profitOn: pf ? pf.getAttribute('data-gc-ca-profit') : null, color: (tr && tr.querySelector('select, [style*="background"]') ? '' : ''), est: !!c.querySelector('[data-gc-ca-est]'), pre: !!c.querySelector('[data-gc-ca-pre]') }; }, id);
async function projectsList(A){
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 5, null, 20000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(800);
}
const until = async (A, fn, arg, ms) => (await waitFor(A, fn, arg, ms || 40000));
const dollars = v => '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let A = null, P = null, BFH = [];   /* the papers the backfill downloaded */
try {
  /* ── the admin's CRM on a desktop: the old-data fill on load ── */
  A = await boot('Nick', NICK, false);
  console.log('8. past jobs: untouched on staff load');
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J13'); return p && +p.estValue === 9900 ? 1 : 0; });   /* a new paper: read */
  const s13 = await job(A, 'J13');
  ok(+s13.estValue === 9900 && !+s13.contract && s13.status === 'estimating', 'J13 (an unsigned proposal posted after the release): Estimate $9,900.00, Contract stays empty, still estimating', s13);
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J1'); return p && +p.estValue === 48250 ? 1 : 0; });
  const s1 = await job(A, 'J1');
  ok(+s1.estValue === 48250 && !+s1.contract && s1.status === 'estimating', '1 J1 (an estimate entered on the job): Estimate $48,250.00, no contract', s1);
  await A.ev(() => window._gcCAmt.run()); await sleep(4000);
  const pastNow = pastOf(cget('projects'));
  if (pastNow !== PAST_SEED) { const a = JSON.parse(pastNow), b = JSON.parse(PAST_SEED); a.forEach((j, i) => j.forEach((f, k) => { if (JSON.stringify(f) !== JSON.stringify(b[i][k])) console.log('DBGpast', JSON.stringify(f).slice(0, 300), '<-', JSON.stringify(b[i][k]).slice(0, 300)); })); }
  ok(pastNow === PAST_SEED && notGreened(cget('projects')), '8 past jobs (made before the release: an active $0 job with an executed agreement, a bidding job with a SIGNED contract, a bidding job with a typed number, lost, archived, cancelled): exactly as they were — no stage, Contract or Est. change', [pastNow.length, PAST_SEED.length]);
  const pastLocal = await A.ev(ids => window._crm.projects.filter(p => ids.includes(p.id)).map(p => ({ id: p.id, st: p.status, c: p.contract, est: p.estValue, log: (p.contractLog || []).length, reads: !!p.contractDocReads })), PAST_IDS);
  ok(pastLocal.every(x => !x.log && !x.reads && x.est === undefined) && !GREEN_RX.test(pastLocal.find(x => x.id === 'O9').st) && pastLocal.find(x => x.id === 'O8').st === 'active', '8 and on the page: nothing logged, no paper of a past job read', pastLocal);
  ok(!GETS[crypto.createHash('sha256').update(pdfOf('Agreement', ['Contract Sum: $88,000.00'])).digest('hex')], '8 a past job\'s paper is not even downloaded');
  await A.ev(() => { window.__GC_CAMT2_OFF__ = true; });   /* the server reader (CAMT2, its own test) still has papers queued a few per run: not this check */
  const projBefore = JSON.stringify(cget('projects')), again = await A.ev(() => window._gcCAmt.run());
  await A.ev(() => { window.__GC_CAMT2_OFF__ = false; });
  await sleep(2500);
  ok(Array.isArray(again) && again.length === 0 && JSON.stringify(cget('projects')) === projBefore, 'running it again changes nothing (no job written)', again);
  const g0 = JSON.stringify(GETS); await A.ev(() => window._gcCAmt.run()); ok(JSON.stringify(GETS) === g0, 'and fetches no file again (each paper read once, kept on the job)');
  ok(await A.ev(() => window._gcAcctContract('O5') === 0 && +window._crm.projects.find(p => p.id === 'O5').contract === 25000), '8 a past bidding job: its $25,000 stays on file but is not counted — an estimate until active with a signed contract (patch PROJCLEAN, owner 12/9)');

  console.log('1/5. the Projects list (desktop)');
  await projectsList(A);
  const c1 = await cellOf(A, 'J1');
  ok(c1 && c1.pre && c1.est && /—/.test(c1.t) && /preliminary/.test(c1.t) && /Est\. \$48,250\.00/.test(c1.t) && c1.profitOn === '0', '1 J1: Contract "—", "preliminary", grey "Est. $48,250.00", no Profit', c1);
  const col1 = await A.ev(() => { const tr = document.querySelector('[data-gc-ca="J1"]').closest('tr'); return [...tr.querySelectorAll('*')].map(e => getComputedStyle(e).color + '|' + getComputedStyle(e).backgroundColor).join(' '); });
  const colG = await A.ev(() => { const tr = document.querySelector('[data-gc-ca="J4"]').closest('tr'); return [...tr.querySelectorAll('*')].map(e => getComputedStyle(e).color + '|' + getComputedStyle(e).backgroundColor).join(' '); });
  ok(col1 !== colG, '1 J1 keeps its estimating stage colour (different from a green job\'s row)');
  const c5 = await cellOf(A, 'J5');
  ok(c5 && /—/.test(c5.t) && /Est\. \$99,000\.00/.test(c5.t) && c5.profitOn === '0' && !/30,000/.test(c5.t), '5 J5 (bidding: our bid $99,000, a $30,000 number typed on it, a sub bid): Contract "—", grey "Est. $99,000.00", no Profit', c5);
  const c8 = await cellOf(A, 'O8');
  ok(c8 && /❓ add contract amount/.test(c8.t) && /📄 Upload/.test(c8.t) && /✏️ Type it/.test(c8.t) && !+(await job(A, 'O8')).contract, '8 a past green job at $0: only the hint "❓ add contract amount" + 📄 Upload + ✏️ Type it (nothing changed)', c8);
  const c15 = await cellOf(A, 'J15');
  ok(c15 && /❓ add contract amount/.test(c15.t), 'a green job with no signed paper and no typed contract: "❓ add contract amount"', c15);
  const c9 = await cellOf(A, 'O9');
  ok(c9 && /Est\. \$15,000\.00/.test(c9.t) && /preliminary/.test(c9.t), 'a past bidding job shows its estimate in grey (display only)', c9);
  console.log('7. an unreadable signed paper');
  const c7 = await until(A, () => { const c = document.querySelector('[data-gc-ca="J7"]'); return c && /❓ Scanned paper/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
  ok(!!c7, '7 J7 (a signed contract with no text): "❓ Scanned paper …" (patch CAMT2: the reason on screen), no number guessed', c7 || await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'J7'); const o = window._gcCAmt.plan(p); const c = document.querySelector('[data-gc-ca="J7"]'); return { st: p.status, reads: p.contractDocReads, act: o.act, unsure: o.unsure, sig: o.signed, cell: c && c.innerText, view: !!document.querySelector('[data-gc-ca]') }; }));
  ok(!+(await job(A, 'J7')).contract, '7 J7: Contract not set');

  console.log('6. a typed contract wins');
  const c6 = await until(A, () => { const c = document.querySelector('[data-gc-ca="J6"]'); return c && c.querySelector('[data-gc-ca-ask]') ? c.innerText.replace(/\s+/g, ' ') : null; });
  if (!c6) console.log('    J6', JSON.stringify(await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'J6'); const o = window._gcCAmt.plan(p); const c = document.querySelector('[data-gc-ca="J6"]'); return { st: p.status, reads: p.contractDocReads, act: o.act, typed: o.typed, top: o.top, cell: c && c.innerText }; })));
  ok(c6 && /\$100,000\.00/.test(c6) && /📄 Signed total \$123,456\.00 — use it\?/.test(c6) && /✅ Use/.test(c6) && /Keep/.test(c6), '6 J6 (typed $100,000): still $100,000.00, "📄 Signed total $123,456.00 — use it?" ✅ Use · Keep', c6);
  ok(+(await job(A, 'J6')).contract === 100000, '6 J6: the typed value was not changed by the reader');
  await A.ev(() => document.querySelector('[data-gc-ca="J6"] [data-gc-ca-use]').click());
  ok(await until(A, () => +(window._crm.projects.find(x => x.id === 'J6') || {}).contract === 123456 ? 1 : 0, null, 15000), '6 ✅ Use → $123,456.00');

  console.log('4. change orders');
  const c4 = await cellOf(A, 'J4');
  ok(c4 && /\$55,000\.00/.test(c4.t) && /incl\. \$5,000\.00 in change orders/.test(c4.t), '4 J4: $50,000 + the signed CO $5,000 = $55,000.00 (the unsigned $2,000 not counted)', c4);

  console.log('11/10. the P&L and the leaks');
  let PL = await pnl(A);
  ok(PL.by.J1 === undefined && PL.by.J5 === undefined && PL.by.J13 === undefined && PL.by.PSAMPLE1 === undefined, '1/5 P&L: no estimating / bidding job (J1, J5, J13, the portal job before signing)', PL.by);
  ok(PL.by.J4 === 55000 && PL.by.J14 === 40000 && PL.by.O8 === 0, 'P&L: J4 $55,000 (with its signed CO), J14 $40,000; the past job O8 as before ($0)', PL.by);
  await A.ev(() => { window._gcStatusIntent && window._gcStatusIntent(); return window._gcxPatchJob('J14', { status: 'cancelled' }, 'test: cancelled'); });
  PL = await pnl(A);
  ok(PL.by.J14 === undefined, '10 J14 cancelled → out of the P&L', PL.by);
  ok(await A.ev(() => window._gcAcctContract('J14') === 0 && window._gcAcctContract('J5') === 0 && window._gcAcctContract('J4') === 50000), 'the accounting gate: cancelled 0, bidding 0, green $50,000');
  const L = await A.ev(async () => {
    const out = {};
    const r = await window._gcJobPnL('J5'); out.jobPnl = r && r.revenue;
    out.cc = window._gcRouteCCInfo ? window._gcRouteCCInfo({ estimateTotal: 7777 }) : null;
    try { window._gcDataHealthCheck(); await new Promise(r => setTimeout(r, 400)); const t = document.body.innerText; const m = /Revenue \(this device\)\s*\$([\d,\.]+)/.exec(t); out.health = m ? m[1] : null; [...document.querySelectorAll('div')].filter(d => /Revenue \(this device\)/.test(d.innerText) && getComputedStyle(d).position === 'fixed').forEach(d => d.remove()); } catch (e) { out.healthErr = String(e); }
    return out;
  });
  ok(L.jobPnl === 0, 'leak 7 (job P&L): the bidding job\'s typed $30,000 is not revenue', L);
  ok(L.cc && L.cc.estValue === 7777 && !('contract' in L.cc), 'leak 6 (CompanyCam info): an estimate total goes to the estimate, never the contract', L.cc);
  const healthWant = await A.ev(() => window._crm.projects.reduce((a, p) => a + window._gcAcctContract(p), 0));
  ok(L.health != null && Number(L.health.replace(/,/g, '')) === healthWant && healthWant === 50000 + 123456 + 50000 + 33000, 'leak 1 (data health revenue): the bidding jobs\' $30,000 and $25,000 (patch PROJCLEAN) and the cancelled $40,000 are out', [L.health, healthWant]);
  const SITES = [
    ['leak 2 (a person\'s contract total, PM cards)', 'patch CONTRACTAMT leak 2'], ['leak 3 (campaign revenue)', 'patch CONTRACTAMT leak 3'],
    ['leak 4 (lead platform revenue)', 'patch CONTRACTAMT leak 4'], ['leak 5 (payments page contract total)', 'patch CONTRACTAMT leak 5'],
    ['leak 8 (PM workload contract)', 'patch CONTRACTAMT leak 8'], ['leak 9 (PM scorecard revenue)', 'patch CONTRACTAMT leak 9'],
    ['the Projects list totals map (contract / profit / sort)', 'a contract counts only on a real-work job']];
  for (const [m, k] of SITES) { const i = INDEX.indexOf(k); ok(i > 0 && /_gcAcct(Contract|Counts)/.test(INDEX.slice(Math.max(0, i - 400), i)), m + ': summed through window._gcAcctContract (bidding / estimating / lost / cancelled → 0)'); }

  /* ── the admin's override (by role) ── */
  /* ── BACKFILL (owner 12/4 later): the signed papers already on past real-work jobs ── */
  console.log('12. backfill: signed papers on past active / approved / on-hold / completed jobs');
  ok(await A.ev(() => !window._gcCAmt.bf().started), '12 not run before the admin asks (or the first-load delay)');
  await A.ev(() => { const p = document.createElement('div'); p.className = 'gc-hub-panel'; document.body.appendChild(p); document.dispatchEvent(new CustomEvent('gc-hub-open', { detail: { panel: p } })); });
  const hub = await until(A, () => { const h = document.querySelector('#gc-ca-bf-hub'); return h ? h.innerText : null; }, null, 5000);
  ok(hub && /Fill contracts from signed papers/.test(hub), '12 💎 menu (admin): "📄 Fill contracts from signed papers"', hub);
  const gBefore = JSON.stringify(GETS);
  await A.ev(() => { document.querySelector('#gc-ca-bf-hub').click(); document.querySelectorAll('.gc-hub-panel').forEach(x => x.remove()); });
  const prog = await until(A, () => { const e = document.querySelector('#gc-ca-bf [data-bf-line]'); return e && /Reading|Done/.test(e.innerText) ? e.innerText : null; }, null, 20000);
  ok(!!prog, '12 the panel shows a progress line (no pop-up)', prog);
  const bfd = await until(A, () => { const b = window._gcCAmt.bf(); return b.started && !b.running && b.at ? b : null; }, null, 180000);
  await sleep(1500);
  const ptxt = await A.ev(() => (document.getElementById('gc-ca-bf') || {}).innerText || '');
  const cnt = bfd && bfd.counts;
  ok(bfd && /✓ Done/.test(ptxt) && cnt && ptxt.includes(cnt.filled + ' filled · ' + cnt.unsure + ' ❓ unreadable · ' + cnt.typed + ' typed kept') && cnt.filled >= 3 && cnt.unsure >= 1 && cnt.typed >= 1, '12 the summary: "N filled · N ❓ unreadable · N typed kept"', [ptxt, cnt]);
  const o8 = await job(A, 'O8'), b4 = await job(A, 'B4'), b5 = await job(A, 'B5'), b1 = await job(A, 'B1'), b2 = await job(A, 'B2'), b3 = await job(A, 'B3');
  const why8 = await A.ev(() => (window._crm.projects.find(x => x.id === 'O8').contractLog || []).map(x => [x.how, x.why, x.by, !!x.at]));
  ok(+o8.contract === 88000 && o8.status === 'active' && /Executed Agreement/.test(o8.from) && why8.some(x => x[0] === 'backfill' && x[1] === 'auto: past signed paper' && x[2] && x[3]), '12 a past active job: Contract $88,000.00 from its executed agreement, logged "auto: past signed paper" (who, when); the stage stays', [o8, why8]);
  ok(+b4.contract === 210000 && b4.status === 'approved', '12 Head Start (AIA A101 "Contract Sum … ($ 210,000.00)", next to alternates / allowances / insurance limits): $210,000.00', b4);
  ok(+b5.contract === 33000, '12 a signed estimate on a past job: Contract $33,000.00', b5);
  PL = await pnl(A);
  ok(PL.by.B5 === 35000 && PL.by.B4 === 210000 && PL.by.O8 === 88000, '12 in the P&L: B5 $33,000 + its signed CO $2,000 = $35,000; B4 $210,000; O8 $88,000', PL.by);
  const cb1 = await cellOf(A, 'B1');
  ok(+b1.contract === 50000 && cb1 && /Signed total \$52,000\.00 — use it\?/.test(cb1.t), '12 a typed $50,000 is kept; the signed $52,000 paper asks "Signed total $52,000.00 — use it?"', [b1, cb1]);
  ok(!+b2.contract && !b2.from, '12 an unsigned proposal on a past job is never the contract', b2);
  const cb3 = await cellOf(A, 'B3');
  ok(!+b3.contract && cb3 && /❓ Scanned paper/.test(cb3.t), '12 a signed scan with no text: "❓ Scanned paper …" (patch CAMT2)', [b3, cb3]);
  const pastLeft = JSON.stringify(cget('projects').filter(p => ['O9', 'O5', 'J10', 'J11', 'J12'].includes(p.id)).map(p => [p.id, p.contract, p.estValue, (p.contractLog || []).length]));
  ok(pastLeft === JSON.stringify(JSON.parse(PAST_SEED).filter(j => ['O9', 'O5', 'J10', 'J11', 'J12'].includes(j[0][1])).map(j => { const o = Object.fromEntries(j); return [o.id, o.contract === null ? undefined : o.contract, o.estValue === null ? undefined : o.estValue, (o.contractLog || []).length]; })), '12 bids (bidding), lost, archived and cancelled jobs are untouched', pastLeft);
  ok(notGreened(cget('projects')), '12 and no bid was turned green');
  ok(!GETS[crypto.createHash('sha256').update(pdfOf('Construction Contract', ['Contract price: $66,000.00'])).digest('hex')], '12 a bidding job\'s signed paper is not even downloaded');
  const g1 = JSON.stringify(GETS); BFH = Object.keys(GETS).filter(h => GETS[h] !== (JSON.parse(gBefore)[h])); await A.ev(() => window._gcCAmt.backfill()); await sleep(1500);
  ok(JSON.stringify(GETS) === g1 && gBefore !== g1, '12 ▶ Fill now again: each paper was read once (nothing downloaded again)');
  await A.ev(() => window._gcCAmt.undo('O8'));
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'O8'); return p && !+p.contract ? 1 : 0; }, null, 15000);
  await A.ev(() => window._gcCAmt.backfill()); await sleep(2000);
  const o8u = await job(A, 'O8');
  ok(!+o8u.contract && o8u.status === 'active', '12 admin ↩ Undo: O8 back to $0 (still active) and the paper is not used again by itself', o8u);
  await A.ev(() => window._gcCAmt.undo('B1'));   /* nothing of the backfill to undo on a typed job */
  ok(+(await job(A, 'B1')).contract === 50000, '12 the typed job keeps $50,000');
  await A.ev(() => document.getElementById('gc-ca-bf') && document.getElementById('gc-ca-bf').remove());

  console.log('10. admin override');
  await projectsList(A);
  await A.ev(() => document.querySelector('[data-gc-ca="J16"] [data-gc-ca-ov]').click());
  ok(await A.ev(() => !!document.getElementById('gc-ca-ov')), '10 an admin sees ⚙ on the Contract cell; it opens a small panel (no pop-up)');
  await A.ev(() => document.querySelector('#gc-ca-ov [data-ov="signed"]').click());
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J16'); return p && /^(approved|active)$/.test(p.status) ? 1 : 0; }, null, 15000);
  await A.ev(() => document.querySelector('[data-gc-ca="J16"] [data-gc-ca-ov]').click());
  await A.ev(() => { const i = document.querySelector('#gc-ca-ov [data-ov-amt]'); i.value = '70000'; document.querySelector('#gc-ca-ov [data-ov="amt"]').click(); });
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J16'); return p && +p.contract === 70000 ? 1 : 0; }, null, 15000);
  let o16 = await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'J16'); return { st: p.status, c: +p.contract, ov: p.contractOverride && p.contractOverride.state, by: p.contractOverride && p.contractOverride.by, log: (p.contractLog || []).filter(x => x.how === 'override').map(x => [x.by, !!x.at, x.was, x.now]) }; });
  ok(o16.st === 'active' && o16.c === 70000 && o16.ov === 'signed' && o16.log.length === 2 && o16.log.every(x => x[0] && x[1] && x[2] && x[3]), '10 admin → signed/contract: J16 green, Contract $70,000.00, each change logged (who, when, before → after)', o16);
  PL = await pnl(A);
  ok(PL.by.J16 === 70000, '10 and J16 is in the P&L', PL.by);
  const c16 = await cellOf(A, 'J16');
  ok(c16 && /\$70,000\.00/.test(c16.t) && /admin/i.test(c16.t), '10 the cell shows the amount and an "admin override" badge', c16);
  await A.ev(() => window._gcCAmt.override('J16', { state: 'preliminary' }));
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J16'); return p && p.status === 'estimating' ? 1 : 0; }, null, 15000);
  PL = await pnl(A);
  ok(PL.by.J16 === undefined || PL.by.J16 === 0, '10 admin → unsigned/preliminary: J16 back to estimating and out of the P&L', PL.by);
  ok(await A.ev(() => window._gcAcctContract('J16') === 0 && window._gcAcctCounts('J16') === false), '10 the accounting gate agrees (0, not counted)');

  console.log('10b. an override holds through a new signing');
  await A.ev(() => window._gcCAmt.override('J17', { state: 'preliminary' }));
  await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J17'); return p && p.contractOverride ? 1 : 0; }, null, 15000);
  await A.ev(() => window._gcPostDoc.open({ pid: 'J17' }));
  await A.ev(b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); window._gcPostDoc.files([new File([u], 'Sample Held Contract - SIGNED.pdf', { type: 'application/pdf' })]); }, HELD.toString('base64'));
  await until(A, () => (window._crm.projectDocs || []).some(d => d.pid === 'J17' && /Held Contract/.test(d.name)) ? 1 : 0, null, 40000);
  await A.ev(() => document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()));
  await A.ev(() => window._gcCAmt.run()); await sleep(5000);
  const h17 = await job(A, 'J17');
  ok(h17.status === 'estimating' && !+h17.contract, '10b the admin\'s "unsigned" override holds: a newly posted SIGNED contract does not turn J17 green or set its contract', h17);
  await A.ev(() => window._gcCAmt.override('J17', { clear: true }));
  const r17 = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J17'); return p && /^(approved|active)$/.test(p.status) && +p.contract === 42000 ? 1 : 0; }, null, 60000);
  if (!r17) console.log('DBG17', JSON.stringify(await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'J17'); const D = (window._gcCAmt.state().docs || []); const pl = window._gcCAmt.plan(p, D); const st = window._gcCAmt.state(); return { pl, reads: p.contractDocReads, ov: p.contractOverride, runs: st.runs, last: st.last, errs: st.errs, d17: D.filter(d => d.pid === 'J17').map(d => ({ n: d.name, at: d.uploadedAt, src: d.source, cat: d.category })) }; })).slice(0, 3000));
  ok(!!r17, '10b override cleared → the signed paper applies: J17 green, Contract $42,000.00', await job(A, 'J17'));

  /* ── the PM on an iPhone width: posts a signed contract on a job still estimating ── */
  console.log('3. a PM posts a signed contract (iPhone width)');
  P = await boot('PM', PM, true);
  ok(await P.ev(async () => (await window._gcCAmt.backfill()) === null && !window._gcCAmt.bf().started), '12 a PM\'s computer never runs the backfill (admin only, by role)');
  ok(await P.ev(async () => (await window._gcCAmt.override('J1', { state: 'signed' })) === false && window._crm.projects.find(x => x.id === 'J1').status === 'estimating'), '10 a PM is refused: override() does nothing for a non-admin');
  await P.ev(() => window._gcPostDoc.open({ pid: 'J3' }));
  await P.page().mouse.click(5, 300); await P.page().keyboard.press('Shift');   /* the person's own tap (the field guard sends what a person changed) */
  await P.ev(b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); window._gcPostDoc.files([new File([u], 'Sample Upload Contract - SIGNED.pdf', { type: 'application/pdf' })]); }, UPLOAD.toString('base64'));
  const up = await until(P, () => (window._crm.projectDocs || []).some(d => d.pid === 'J3' && /Upload Contract/.test(d.name)) ? 1 : 0, null, 40000);
  ok(!!up, '3 the signed contract is on J3\'s documents');
  await P.ev(() => document.querySelectorAll('#gcpd-sheet').forEach(o => o.remove()));
  await projectsList(P);
  const j3 = await until(P, () => { const p = window._crm.projects.find(x => x.id === 'J3'); return p && +p.contract === 75000 && /^(approved|active)$/.test(p.status) ? 1 : 0; }, null, 60000);
  const s3 = await job(P, 'J3');
  ok(j3 && /Upload Contract - SIGNED/.test(s3.from) && s3.log.includes('signed'), '3 J3 turned green by itself, Contract $75,000.00 from the PDF, logged (who, when, which paper)', s3);
  const c3 = await until(P, () => { const c = document.querySelector('[data-gc-ca="J3"]'); const v = c && c.querySelector('[data-gc-ca-v="1"]'); return c && /\$75,000\.00/.test(c.innerText) && v && /Upload Contract/.test(v.getAttribute('title') || '') ? c.innerText.replace(/\s+/g, ' ') + ' | title: ' + v.getAttribute('title') : null; });   /* patch PROJCLEAN: the paper in the title, not on the list */
  ok(c3 && /title: .*Sample Upload Contract - SIGNED\.pdf/.test(c3) && !/from Sample Upload/.test(c3.split(' | ')[0]), '3 iPhone Projects list: $75,000.00, "Sample Upload Contract - SIGNED.pdf" in its title (no "from" line — patch PROJCLEAN)', c3);
  ok(!(await P.ev(() => !!document.querySelector('[data-gc-ca-undo]'))), 'a PM sees no ↩ Undo (admin only)');
  const sw = await P.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1 || !!document.querySelector('[data-gc-ca]').closest('[style*="overflow"]'));
  ok(sw, 'iPhone width: the page does not scroll sideways (the list scrolls inside its own box)');
  const c1m = await cellOf(P, 'J1');
  ok(c1m && /preliminary/.test(c1m.t) && /Est\. \$48,250\.00/.test(c1m.t), '1 iPhone: J1 "preliminary" + grey "Est. $48,250.00"', c1m);
  /* a PM's phone sends only what the person changed (the field guard): the signed paper goes up with the post, and the admin's computer makes the same fill from it */
  const a3 = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J3'); return p && +p.contract === 75000 && /^(approved|active)$/.test(p.status) ? 1 : 0; }, null, 90000);
  if (!a3) console.log('DBG3', JSON.stringify(await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'J3'); const D = window._gcCAmt.state().docs || []; return { st: p.status, c: p.contract, pl: window._gcCAmt.plan(p, D), d3: D.filter(d => d.pid === 'J3').map(d => d.name), runs: window._gcCAmt.state().runs }; })).slice(0, 2000), JSON.stringify((cget('projectDocs') || []).filter(d => d && d.pid === 'J3').map(d => d.name)));
  ok(!!a3, '3 the admin\'s computer turned J3 green with Contract $75,000.00 from the same signed paper (a PM\'s phone sends only what the person changed)');
  PL = await pnl(A);
  ok(PL.by.J3 === 75000, '3 J3 is in the P&L ($75,000.00) on the admin\'s computer too', PL.by);
  await A.ev(() => window._setView('projects'));
  await sleep(1500);
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }

/* ── 2 + 4: the REAL customer portal: the customer signs and returns the estimate (iPhone) and a change order (desktop) ── */
try {
  console.log('2/4. the customer portal');
  const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
  W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
  const pm = { authorization: 'Bearer good-pm' };
  const estDoc = W.get('projectDocs').find(d => /Estimate/.test(d.name));
  const q1 = await W.handlerCall('portal-sign', { action: 'request', projectId: W.S.pid, kind: 'estimate', refId: 'EST_PS', title: 'Estimate — Sample portal kitchen', amount: 61000, docRef: estDoc.ref, docName: estDoc.name }, pm);
  const q2 = await W.handlerCall('portal-sign', { action: 'request', projectId: W.S.pid, kind: 'change_order', refId: 'CO_PS1', title: 'Change order — Sample pantry shelves', amount: 3500 }, pm);
  ok(q1.data.ok && q2.data.ok, 'the PM asked for the two signatures (estimate $61,000, change order $3,500)', [q1.data, q2.data]);
  const srv = await W.startServer(), browser = await W.launch(), ERR = [];
  async function signIn(kind, id){
    const ctx = await W.context(browser, kind), pg = await ctx.newPage(); pg.on('pageerror', e => ERR.push(kind + ': ' + e.message));
    await pg.goto(srv.ORIGIN + '/#t=' + W.S.link); await pg.waitForSelector('#track', { timeout: 20000 });
    const sl = '#gcesign .es-item[data-id="' + id + '"]'; await pg.waitForSelector(sl, { timeout: 15000 });
    await pg.evaluate(s => document.querySelector(s).scrollIntoView(), sl);
    for (const c of await pg.$$(sl + ' input[type=checkbox]')) if (!(await c.isChecked())) await c.check();
    for (const r of await pg.$$(sl + ' input[type=radio]')) { try { if (!(await r.isChecked())) await r.check(); } catch (e) {} }
    await pg.fill(sl + ' input.sel-name', 'Sample Customer');
    const bb = await (await pg.$(sl + ' canvas')).boundingBox(); await pg.mouse.move(bb.x + 20, bb.y + 40); await pg.mouse.down(); for (let i = 1; i < 15; i++) await pg.mouse.move(bb.x + 20 + i * 12, bb.y + 40 + (i % 3) * 8); await pg.mouse.up();
    await pg.click(sl + ' .es-sign');
    await pg.waitForFunction(s => { const e = document.querySelector(s); return e && e.getAttribute('data-status') === 'signed'; }, sl, { timeout: 20000 });
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await ctx.close(); return sw;
  }
  const sw1 = await signIn('phone', q1.data.id);
  ok(W.get('gc_sign_requests').find(x => x.id === q1.data.id).status === 'signed', '2 iPhone: the customer signed and returned the estimate in the portal');
  ok(sw1, '2 iPhone: the portal page does not scroll sideways');
  const sw2 = await signIn('desktop', q2.data.id);
  ok(W.get('gc_sign_requests').find(x => x.id === q2.data.id).status === 'signed', '4 desktop: the customer signed the change order in the portal');
  ok(!ERR.length, 'the portal: no page errors', ERR);
  await browser.close(); await srv.close();
  /* the portal's answer reaches the CRM the way it does in production: the shared gc_sign_requests list */
  cset('gc_sign_requests', W.get('gc_sign_requests').filter(x => x.id === q1.data.id || x.id === q2.data.id));   /* the two this run asked for (the portal world's own older signed sample stays in the portal) */
  if (A) {
    await A.ev(() => window._gcAuto5 && window._gcAuto5.pull(true));
    const g = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'PSAMPLE1'); return p && /^(approved|active)$/.test(p.status) && +p.contract === 61000 ? 1 : 0; }, null, 60000);
    const sp = await job(A, 'PSAMPLE1');
    ok(g && sp.signed === 61000, '2 the job turned green by itself, Contract = the signed total $61,000.00 (no prompt)', sp);
    await until(A, () => (window._crm.projects.find(x => x.id === 'PSAMPLE1').contractLog || []).some(x => x.how === 'signed') ? 1 : 0, null, 30000);
    ok((await job(A, 'PSAMPLE1')).log.includes('signed'), '2 logged on the job (who, when, which paper)');
    const co = await until(A, () => { const c = (window._crm.changeOrders || []).find(x => x.id === 'CO_PS1'); return c && c.status === 'approved' ? 1 : 0; }, null, 30000);
    ok(!!co, '4 the signed change order is approved on the CRM');
    const PL = await pnl(A);
    ok(PL.by.PSAMPLE1 === 64500, '2/4 in the P&L: $61,000 + the signed CO $3,500 = $64,500.00 (the unsigned $1,200 not counted)', PL.by);
    await projectsList(A);
    const cp = await until(A, () => { const c = document.querySelector('[data-gc-ca="PSAMPLE1"]'); return c && /\$64,500\.00/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : null; });
    ok(cp && /incl\. \$3,500\.00 in change orders/.test(cp), '4 Projects list: $64,500.00 incl. $3,500.00 in change orders', cp);
    const bd = await A.ev(() => window._gcCAmt.breakdown(window._crm.projects.find(x => x.id === 'PSAMPLE1')));
    ok(/^Contract \$61,000\.00 \(📄 .+\) \+ CO#1 \$3,500\.00 = \$64,500\.00/.test(bd), 'the breakdown: "Contract $61,000.00 (📄 …) + CO#1 $3,500.00 = $64,500.00"', bd);

    console.log('9. admin ↩ Undo');
    await until(A, () => document.querySelector('[data-gc-ca="J3"] [data-gc-ca-undo]') ? 1 : 0, null, 30000);
    await A.ev(() => document.querySelector('[data-gc-ca="J3"] [data-gc-ca-undo]').click());
    const u3 = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'J3'); return p && p.status === 'estimating' && !+p.contract ? 1 : 0; }, null, 15000);
    ok(!!u3, '9 J3: ↩ Undo → back to estimating, Contract empty');
    await A.ev(() => document.querySelector('[data-gc-ca="PSAMPLE1"] [data-gc-ca-undo]').click());
    const u2 = await until(A, () => { const p = window._crm.projects.find(x => x.id === 'PSAMPLE1'); return p && p.status === 'estimating' && !+p.contract ? 1 : 0; }, null, 15000);
    ok(!!u2, '9 the portal job: ↩ Undo → back to estimating (the stage before the signature), Contract empty');
    await A.ev(() => window._gcCAmt.run()); await sleep(3000);
    const after = [await job(A, 'J3'), await job(A, 'PSAMPLE1')];
    ok(after[0].status === 'estimating' && !+after[0].contract && after[1].status === 'estimating' && !+after[1].contract, '9 the undone fills stay undone (the paper is not used again by itself)', after);
    const PL2 = await pnl(A);
    ok(PL2.by.J3 === undefined && PL2.by.PSAMPLE1 === undefined, '9 and they left the P&L', PL2.by);
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }

/* the first admin load: the backfill runs by itself (here after 2 s) and has nothing left to read */
let N2 = null;
try {
  console.log('12b. a second admin computer, first load');
  const g2 = JSON.stringify(BFH.map(h => GETS[h])), before = JSON.stringify(cget('projects').map(p => [p.id, p.contract, p.status]));
  N2 = await boot('Nick2', NICK, false, 2000);
  const b2r = await until(N2, () => { const b = window._gcCAmt.bf(); return b.started && !b.running && b.at ? b : null; }, null, 60000);
  ok(b2r && b2r.read === 0 && BFH.length >= 4 && JSON.stringify(BFH.map(h => GETS[h])) === g2, '12b the admin\'s first load runs the backfill by itself — every paper already read, nothing downloaded again', b2r);
  await sleep(2000);
  const after12 = cget('projects').map(p => [p.id, p.contract, p.status]), b12 = JSON.parse(before);
  ok(JSON.stringify(after12) === before, '12b and no job changed', after12.filter((x, i) => JSON.stringify(x) !== JSON.stringify(b12[i])).concat(['was'], b12.filter((x, i) => JSON.stringify(x) !== JSON.stringify(after12[i]))));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }

for (const X of [A, P, N2]) if (X) {
  ok(X.errs.length === 0, X.name + ': no page errors', X.errs);
  ok(X.dialogs.length === 0, X.name + ': no blocking dialogs', X.dialogs);
}
try { if (A) await A.close(); if (P) await P.close(); if (N2) await N2.close(); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
