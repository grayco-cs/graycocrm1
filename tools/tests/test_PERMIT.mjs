// test_PERMIT.mjs [build-dir] [shot-dir] — patch PERMIT (owner 12/4: "when permits are created and prices are made from the permit we
// update crm and once we enter it will go into portal"). Owner rules: residential / environmental / new construction — at cost, paid
// directly by the homeowner, no markup; insurance / mitigation — billed at cost to the insurance claim.
// Offline, made-up data only: the CRM (index.html) in Chromium on the harness (harness_N), the REAL portal.js on the in-memory Supabase
// of custportal_world.mjs, portal.html in Chromium.
//
//  A. node: _lib/jobpermits.js — who pays by job type, what reaches the portal (number or cost), nothing internal, invoiceable.
//  B. a PM on the desk, RESIDENTIAL job: 🏛 Permits on the job bar → ＋ Add a permit (type, number, office, dates, cost, card, internal
//     notes) → "Visible to the customer … No e-mail or text" → saved on the job: homeowner pays; no "➕ Add to invoice"; invoices untouched.
//  C. INSURANCE job: who pays defaults to the insurance claim; ➕ Add to invoice at cost (a click) → one line, no markup, on the next
//     open draw (the sent one untouched); once only. 📋 Schedule its inspection → patch INSPECT2's list, tied to the permit; a pass
//     records as before. A crew member gets no permits (by role).
//  D. the customer portal: both permits (type, number, office, status, cost, who pays, the card); the insurance one says "billed to your
//     insurance claim at cost"; never the internal notes; the portal page shows 🏛 Permits.
//  E. no e-mail or text anywhere: no Resend mail, no send / notify function asked by the CRM, the "new in your portal" notice lists no
//     permit; no blocking dialogs.
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const W = await import(pathToFileURL(path.join(BUILD, 'tools/tests/custportal_world.mjs')).href);   /* the fake Supabase (global fetch) + the REAL functions */
W.setAt(new Date(W.realNow()).toISOString());
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return v; };
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const JP = require(path.join(BUILD, 'netlify/functions/_lib/jobpermits.js'));
const PM_E = 'pm' + '@grayco-cs.com', CREW_E = 'crew' + '@grayco-cs.com';
H.ACCOUNTS[CREW_E] = { id: 'u-crew', name: 'Demo Crew', role: 'staff' };
const SEND_FN = /mail|sms|text|twilio|resend|comms|msg-route|job-notify|notify|send|welcome|cust-care/i;

/* ═════ A. the rules ═════ */
{
  const kinds = { 'Residential Reno': 'owner', 'Whole-Home Reno': 'owner', 'Environmental': 'owner', 'New Construction': 'owner', 'Insurance Claim': 'claim', 'Water Damage': 'claim', 'Fire Damage': 'claim', 'Mitigation': 'claim', 'Commercial TI': 'contract', 'Industrial': 'contract' };
  const got = Object.fromEntries(Object.keys(kinds).map(t => [t, JP.payerDefault({ type: t })]));
  ok('A1 who pays by job type: residential / environmental / new construction → homeowner; insurance / mitigation → the claim; commercial → per contract', Object.keys(kinds).every(t => got[t] === kinds[t]), got);
  ok('A1 … an insurance flag on a residential job → the claim; a mitigation-company job → the claim', JP.payerDefault({ type: 'Residential Reno', isInsurance: true }) === 'claim' && JP.payerDefault({ type: 'Other', companyId: 'mitigation' }) === 'claim' && JP.payerDefault({ type: 'Insurance Claim', isInsurance: false }) === 'owner');
  const P = { id: 'PX', type: 'Water Damage', permits: [
    { id: 'p1', kind: 'building', number: 'B-1', office: 'City of Bartlett', cost: 300, notes: 'INTERNAL gate 4411', applied: '2026-11-01', issued: '2026-11-05', card: { ref: 'sb:crm-files/abc.pdf', name: 'card.pdf', type: 'application/pdf' } },
    { id: 'p2', kind: 'electrical', number: '', cost: 0, notes: 'INTERNAL' },
    { id: 'p3', kind: 'plumbing', number: 'P-9', archived: true },
    { id: 'p4', kind: 'mechanical', number: 'M-3', portal: false },
    { id: 'p5', type: 'Fence', kind: 'other', cost: 75, payer: 'owner' }] };
  const v = JP.custView(P, { PX: [{ id: 'i1', type: 'building', date: '2026-11-10', status: 'passed', permitId: 'p1', notes: 'INTERNAL insp' }] }, { 'sb:crm-files/abc.pdf': 'https://x.test/abc.pdf' }, '2026-11-20');
  const js = JSON.stringify(v);
  ok('A2 the portal gets a permit once it has a number or a cost (not archived, not hidden): type, number, office, status, cost, who pays, the card, its inspections',
    v.length === 2 && v[0].type === 'Building permit' && v[0].number === 'B-1' && v[0].status === 'Issued' && v[0].cost === 300 && v[0].payerText === 'Billed to your insurance claim at cost' && v[0].card.url === 'https://x.test/abc.pdf' &&
    v[0].inspections.length === 1 && v[0].inspections[0].result === 'Passed' && v[1].type === 'Fence permit' && v[1].payer === 'owner' && /directly/.test(v[1].payerText), v);
  ok('A2 … never the notes', !/INTERNAL|4411/.test(js), js);
  ok('A3 invoiceable: the claim / GrayCo pass-through with a cost; never homeowner-paid or per contract', JP.invoiceable({ cost: 10 }, P) && JP.invoiceable({ cost: 10, payer: 'gc' }, { type: 'Residential Reno' }) && !JP.invoiceable({ cost: 10 }, { type: 'Residential Reno' }) && !JP.invoiceable({ cost: 10, payer: 'contract' }, P) && !JP.invoiceable({ cost: 0 }, P));
  ok('A4 status from the dates: Needed → Applied → Issued → Expired; Closed when set', JP.statusOf({}, '2026-11-20') === 'Needed' && JP.statusOf({ applied: '2026-11-01' }, '2026-11-20') === 'Applied' && JP.statusOf({ issued: '2026-11-02', expires: '2027-11-02' }, '2026-11-20') === 'Issued' && JP.statusOf({ issued: '2025-01-01', expires: '2026-01-01' }, '2026-11-20') === 'Expired' && JP.statusOf({ status: 'Closed' }, '2026-11-20') === 'Closed');
}

/* ═════ the made-up company ═════ */
const now = () => new Date().toISOString();
const USERS = [{ id: 'u2', name: 'Demo PM', email: PM_E, role: 'Project Manager', phone: '901-555-0110', active: true }, { id: 'u7', name: 'Demo Crew', email: CREW_E, role: 'Crew', active: true }];
const PR = { id: 'PPRM1', name: 'Demo Bath Remodel', client: 'Ria Demo', clientEmail: 'ria@demo.test', clientPhone: '901-555-0101', address: '12 Demo St, Bartlett, TN 38134', pm: 'Demo PM', status: 'Active', type: 'Residential Reno',
  contract: 30000, contractSigned: true, autoPO: 'T901', createdAt: now(), updatedAt: now() };
const PI = { id: 'PPRM2', name: 'Demo Water Loss Rebuild', client: 'Ian Demo', clientEmail: 'ian@demo.test', clientPhone: '901-555-0102', address: '40 Demo Rd, Memphis, TN 38117', pm: 'Demo PM', status: 'Active', type: 'Water Damage', isInsurance: true,
  contract: 52000, contractSigned: true, autoPO: 'T902', createdAt: now(), updatedAt: now() };
const INVS = [{ id: 'INVPI1', pid: PI.id, po: 'T902', invNum: '3001', type: 'client', drawType: 'Draw 1', desc: 'Draw 1 — Demo Water Loss Rebuild', amt: 15600, status: 'Sent', date: day(-20), sentDate: day(-20) },
  { id: 'INVPI2', pid: PI.id, po: 'T902', invNum: '3002', type: 'client', drawType: 'progress', desc: 'Progress billing - Draw #2 (40%) - Demo Water Loss Rebuild', amt: 20800, amount: 20800, status: 'draft', date: day(-1), _autoDrafted: true },
  { id: 'INVPI3', pid: PI.id, type: 'sub', sub: 'Demo Sub LLC', amt: 4000, status: 'draft' }];
H.resetCloud();
H.cset('users', USERS); H.cset('projects', [PR, PI]); H.cset('invs', INVS); H.cset('schedule', []); H.cset('punch', []); H.cset('gc_office_tasks', '[]');
const cloudJson = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
const cloudJob = id => (cloudJson('projects') || []).find(p => p.id === id) || {};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

async function toJob(A, pid){
  for (let i = 0; i < 4; i++) { try { return await toJob1(A, pid); } catch (e) { await sleep(3000); } }   /* the CRM may reload once after sign-in */
  return toJob1(A, pid);
}
async function toJob1(A, pid){
  await H.waitFor(A, () => typeof window._navToJob === 'function' && !!window._gcPermit2 && (window._crm && window._crm.projects || []).length >= 2, null, 30000);
  await A.ev(() => { ['gp2-panel', 'gp2-form', 'gi2-panel', 'gi2-form'].forEach(id => { const o = document.getElementById(id); if (o) o.remove(); }); try { window._setView('projects'); } catch (e) {} }); await sleep(900);
  await A.ev(id => window._navToJob(id), pid);
  return H.waitFor(A, id => { const b = document.querySelector('.gcx10-jobbar[data-pid="' + id + '"] [data-x10="permits"]'); return b && b.offsetParent !== null ? b.textContent.trim() : null; }, pid, 20000);
}
async function addPermit(A, pid, f){
  const p = A.page();
  await p.click('#gp2-panel [data-gp2-a="new"]'); await p.waitForSelector('#gp2-kind');
  const pre = await A.ev(() => ({ payer: document.getElementById('gp2-payer').value, office: document.getElementById('gp2-office').value }));
  await p.selectOption('#gp2-kind', f.kind); await p.fill('#gp2-num', f.number); await p.fill('#gp2-office', f.office);
  await p.fill('#gp2-applied', f.applied); await p.fill('#gp2-issued', f.issued); await p.fill('#gp2-expires', f.expires); await p.fill('#gp2-cost', f.cost); await p.fill('#gp2-notes', f.notes);
  if (f.card) await p.setInputFiles('#gp2-file', { name: 'permit-card.pdf', mimeType: 'application/pdf', buffer: PDF });
  const see = await A.ev(() => document.getElementById('gp2-see').innerText);
  return { pre, see };
}

/* ═════ B + C. the PM on the desk ═════ */
const pm = await H.computer('PM', { build: BUILD }); const pp = pm.page();
let RROW = null, IROW = null, INSID = null;
try {
  await H.signIn(pm, PM_E, 12000);
  await sleep(3000);
  const btn = await toJob(pm, PR.id);
  ok('B1 the residential job\'s bar has "🏛 Permits" for the PM', !!btn && /Permits/.test(btn), btn);
  await pp.click('.gcx10-jobbar[data-pid="' + PR.id + '"] [data-x10="permits"]');
  const pan = await H.waitFor(pm, () => { const o = document.getElementById('gp2-panel'); return o ? o.innerText : null; }, null, 8000);
  ok('B1 … the panel: "residential job — permits default to: Homeowner pays the permit office directly (at cost, no markup)"', !!pan && /Permits — Demo Bath Remodel/.test(pan) && /residential job/.test(pan) && /Homeowner pays the permit office directly \(at cost, no markup\)/.test(pan), pan);
  const fn0 = pm.fn.length;
  const a = await addPermit(pm, PR.id, { kind: 'building', number: 'BLD-26-0412', office: 'City of Bartlett — Code Enforcement', applied: day(-6), issued: day(-2), expires: day(178), cost: '450', notes: 'INTERNAL gate code 7310', card: true });
  ok('B2 the new permit\'s "who pays" starts at the homeowner; the office is filled from the job\'s city', a.pre.payer === 'owner' && /Bartlett/.test(a.pre.office), a.pre);
  ok('B2 before saving it says what the customer will see — and "No e-mail or text is sent"; never invoiced', /Visible to the customer/.test(a.see) && /No e-mail or text is sent/.test(a.see) && /Paid by you directly/.test(a.see) && /never invoiced/.test(a.see) && !/7310/.test(a.see), a.see);
  const kinds = await pm.ev(() => [...document.querySelectorAll('#gp2-kind option')].map(o => o.textContent));
  ok('B2 the types: building, roofing, electrical, plumbing, mechanical, demolition, other', ['Building', 'Roofing', 'Electrical', 'Plumbing', 'Mechanical', 'Demolition', 'Other'].every(x => kinds.includes(x)), kinds);
  await shot(pp, 'permit_b2_form');
  await pp.click('#gp2-save');
  RROW = await until(() => { const r = (cloudJob(PR.id).permits || []).find(x => x.number === 'BLD-26-0412'); return r && r.card && r.card.ref ? r : null; }, 25000);
  ok('B3 saved on the job (the cloud copy): building, number, office, dates, $450 at cost, homeowner pays, the card, the internal notes, on the portal', !!RROW && RROW.kind === 'building' && RROW.cost === 450 && RROW.payer === 'owner' && RROW.applied === day(-6) && RROW.issued === day(-2) && RROW.expires === day(178) &&
    /^sb:crm-files\//.test(RROW.card.ref) && RROW.notes === 'INTERNAL gate code 7310' && RROW.portal === true && !!RROW.postedAt, RROW || cloudJob(PR.id).permits);
  const row = await H.waitFor(pm, () => { const r = document.querySelector('#gp2-panel [data-gp2-row]'); return r ? { t: r.innerText, inv: !!r.querySelector('[data-gp2-a="invoice"]') } : null; }, null, 8000);
  ok('B4 the row: Issued, "👤 In the customer\'s portal (portal only — no e-mail or text)", no "➕ Add to invoice" (homeowner pays)', !!row && /Issued/.test(row.t) && /In the customer's portal/.test(row.t) && !row.inv, row);
  const key = l => JSON.stringify((l || []).map(x => [x.id, x.pid, x.amt, x.status, x.lines || null]));
  const invB = key(cloudJson('invs'));
  const ti = await pm.ev(([pid, id]) => window._gcPermit2.toInvoice(pid, id), [PR.id, RROW && RROW.id]);
  await sleep(1500);
  const invR = cloudJson('invs') || [];
  ok('B5 a homeowner-paid permit is never invoiced (asked anyway: refused; no invoice made or changed)', !!ti.error && /never invoiced/.test(ti.error) && !invR.some(x => x.pid === PR.id) && key(invR) === invB, { ti, invR });
  await shot(pp, 'permit_b4_residential_row');

  /* ═════ C. the insurance job ═════ */
  await toJob(pm, PI.id);
  await pp.click('.gcx10-jobbar[data-pid="' + PI.id + '"] [data-x10="permits"]');
  const pan2 = await H.waitFor(pm, () => { const o = document.getElementById('gp2-panel'); return o && /Water Loss/.test(o.innerText) ? o.innerText : null; }, null, 8000);
  ok('C1 the insurance job: permits default to "Billed to the insurance claim at cost"', !!pan2 && /insurance job/.test(pan2) && /Billed to the insurance claim at cost/.test(pan2), pan2);
  const c = await addPermit(pm, PI.id, { kind: 'electrical', number: 'EL-26-7781', office: 'Memphis & Shelby County Construction Code Enforcement', applied: day(-3), issued: '', expires: '', cost: '312.50', notes: 'INTERNAL inspector likes mornings' });
  ok('C2 who pays starts at the insurance claim; the preview says the claim and the invoice step', c.pre.payer === 'claim' && /Billed to your insurance claim at cost/.test(c.see) && /Add to invoice at cost/.test(c.see), c);
  await pp.click('#gp2-save');
  IROW = await until(() => (cloudJob(PI.id).permits || []).find(x => x.number === 'EL-26-7781') || null, 20000);
  ok('C2 saved: electrical, $312.50, the claim pays, Applied', !!IROW && IROW.payer === 'claim' && IROW.cost === 312.5 && IROW.kind === 'electrical', IROW);
  const invBtn = await H.waitFor(pm, id => !!document.querySelector('#gp2-panel [data-gp2-row="' + id + '"] [data-gp2-a="invoice"]'), IROW && IROW.id, 8000);
  ok('C3 the row offers "➕ Add to invoice at cost"', !!invBtn);
  const invBefore = JSON.stringify(cloudJson('invs'));
  await sleep(1200);
  ok('C3 … and nothing is invoiced before the click', JSON.stringify(cloudJson('invs')) === invBefore && !(cloudJson('invs') || []).some(x => (x.lines || []).some(l => l.permitId)), cloudJson('invs'));
  await shot(pp, 'permit_c3_insurance_row');
  await pp.click('#gp2-panel [data-gp2-row="' + IROW.id + '"] [data-gp2-a="invoice"]');
  const inv2 = await until(() => { const x = (cloudJson('invs') || []).find(i => i.id === 'INVPI2'); return x && (x.lines || []).some(l => l.permitId === IROW.id) ? x : null; }, 20000);
  const pl = inv2 && inv2.lines.find(l => l.permitId === IROW.id);
  ok('C4 one click → one line on the next open draw (the draft #3002): $312.50 at cost, no markup; the total grows by exactly the cost',
    !!inv2 && pl.amt === 312.5 && /Electrical permit #EL-26-7781/.test(pl.desc) && /at cost, no markup/.test(pl.desc) && inv2.amt === 21112.5 && inv2.lines.length === 2 && inv2.lines[0].amt === 20800, inv2);
  const allInv = cloudJson('invs') || [];
  ok('C4 … the sent draw (#3001) and the sub\'s bill are untouched; no new invoice', ['INVPI1', 'INVPI3'].every(id => { const a = allInv.find(x => x.id === id), b = INVS.find(x => x.id === id); return a && a.amt === b.amt && a.status === b.status && !a.lines; }) && allInv.length === 3, allInv.map(x => [x.id, x.amt]));
  const r2 = await until(() => { const r = (cloudJob(PI.id).permits || []).find(x => x.id === IROW.id); return r && r.invoiced ? r : null; }, 15000);
  ok('C5 the permit remembers it (invoice #3002, $312.50); the button is gone; asking again is refused — once only', !!r2 && r2.invoiced.invId === 'INVPI2' && r2.invoiced.amt === 312.5 &&
    await pm.ev(id => !document.querySelector('#gp2-panel [data-gp2-row="' + id + '"] [data-gp2-a="invoice"]') && /On invoice 3002/.test(document.querySelector('#gp2-panel [data-gp2-row="' + id + '"]').innerText), IROW.id) &&
    !!(await pm.ev(([pid, id]) => window._gcPermit2.toInvoice(pid, id), [PI.id, IROW.id])).error, r2);
  /* 📋 its inspection — patch INSPECT2's one list */
  await pp.click('#gp2-panel [data-gp2-row="' + IROW.id + '"] [data-gp2-a="insp"]'); await pp.waitForSelector('#gp2-itype');
  const it0 = await pm.ev(() => document.getElementById('gp2-itype').value);
  await pp.fill('#gp2-idate', day(4)); await pp.click('#gp2-isave');
  const ins = await H.waitFor(pm, ([pid, id]) => (JSON.parse(localStorage.getItem('gc_job_inspections') || '{}')[pid] || []).find(r => r.permitId === id) || null, [PI.id, IROW.id], 8000);
  INSID = ins && ins.id;
  ok('C6 📋 Schedule its inspection → an electrical inspection on the job\'s 📋 Inspections, tied to the permit', it0 === 'electrical' && !!ins && ins.type === 'electrical' && ins.date === day(4) && ins.status === 'scheduled', { it0, ins });
  const res = await pm.ev(([pid, id]) => window._gcInsp2.result(pid, id, { result: 'pass', note: 'INTERNAL green tag' }), [PI.id, INSID]);
  const passed = await H.waitFor(pm, ([pid, id]) => { const r = (JSON.parse(localStorage.getItem('gc_job_inspections') || '{}')[pid] || []).find(x => x.id === id); return r && r.status === 'passed' ? r : null; }, [PI.id, INSID], 8000);
  ok('C6 … a pass records as before (Passed, the result history) and keeps the permit tie', !!res.ok && !!passed && passed.permitId === IROW.id && passed.result === 'Passed' && passed.history.some(h => h.what === 'result'), { res, passed });
  const pan3 = await H.waitFor(pm, id => { const r = document.querySelector('#gp2-panel [data-gp2-row="' + id + '"] [data-gp2-insp]'); return r && /Passed/.test(r.innerText) ? r.innerText : null; }, IROW.id, 8000);
  ok('C6 … the permit row lists its inspection (Passed)', !!pan3 && /Electrical inspection/.test(pan3) && /Passed/.test(pan3), pan3);
  /* 🗄 archive (never delete): two taps, no dialog */
  const tmp = await pm.ev(pid => window._gcPermit2.save(pid, { kind: 'demolition', number: 'TMP-1' }), PI.id);
  await sleep(800);
  await pp.click('#gp2-panel [data-gp2-row="' + tmp.row.id + '"] [data-gp2-a="archive"]');
  await pp.click('#gp2-panel [data-gp2-row="' + tmp.row.id + '"] [data-gp2-a="archive"]');
  const arch = await until(() => { const r = (cloudJob(PI.id).permits || []).find(x => x.id === tmp.row.id); return r && r.archived ? r : null; }, 15000);
  ok('C7 🗄 Archive (tap twice, no pop-up) keeps the permit on file (archived, who / when) — never deleted', !!arch && arch.archivedBy === 'Demo PM' && !!arch.archivedAt, arch);
  const sends = pm.fn.slice(fn0).filter(x => x.method !== 'GET' && (SEND_FN.test(x.name) || /send|notify|text|mail/i.test(String(x.body && (x.body.action || x.body.op) || ''))));   /* reads (the job page's message history) are not sends */
  ok('E1 the CRM asked for no e-mail or text while permits were saved / invoiced (no send / notify call)', sends.length === 0, sends.map(x => x.method + ' ' + x.name + ':' + (x.body && (x.body.action || x.body.op))));
  ok('E1 … and no blocking pop-up (alert / confirm / prompt)', pm.dialogs.length === 0, pm.dialogs);
  ok('B/C no page errors (PM)', pm.errs.length === 0, pm.errs.slice(0, 5));
} catch (e) { ok('B/C crashed: ' + (e && e.stack || e), false); }

/* a crew member: no permits (by role) */
const crew = await H.computer('CREW', { build: BUILD });
try {
  await H.signIn(crew, CREW_E, 12000); await sleep(3000);
  let cr = null, sv = null;
  for (let i = 0; i < 4 && !sv; i++) { try {   /* the CRM may reload once after sign-in */
    await H.waitFor(crew, () => !!window._gcPermit2 && (window._crm && window._crm.projects || []).length >= 1, null, 30000);
    cr = await crew.ev(pid => ({ can: window._gcPermit2.can(pid), open: !!window._gcPermit2.open(pid), save: null }), PR.id);
    sv = await crew.ev(pid => window._gcPermit2.save(pid, { kind: 'building', number: 'X-1' }), PR.id);
  } catch (e) { await sleep(3000); } }
  ok('C8 a crew member (role Crew) gets no permits: no panel, saving refused', cr.can === false && cr.open === false && !!sv.error && !sv.ok, { cr, sv });
} catch (e) { ok('C8 crashed: ' + (e && e.stack || e), false); }

/* ═════ D. the customer portal (the cloud → the portal world) ═════ */
const LINK_R = W.tok(), LINK_I = W.tok();
async function toWorld(){
  await sleep(2500);
  ['projects', 'users', 'invs', 'schedule', 'punch', 'gc_job_inspections', 'gc_office_tasks'].forEach(k => { const v = H.cget(k); if (v !== undefined) W.put(k, v); });
  W.put('gc_portal_gate', [{ id: '_meta', since: '2026-10-24T00:00:00Z', gf: {} }]); W.put('customers', []); W.put('projectDocs', []); W.put('estimates', []); W.put('cos', []);
  W.TABLES.gc_portal = [{ token: LINK_R, project_id: PR.id, revoked: false, created_at: now() }, { token: LINK_I, project_id: PI.id, revoked: false, created_at: now() }];
  W.resetCaches();
}
const srv = await W.startServer();
const browser = await W.launch();
const perrs = [];
const BASE = 'http://' + W.HOST + ':' + srv.PORT;
const mails0 = W.RESEND.length;
try {
  await toWorld();
  const vr = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': LINK_R })).data;
  const P = (vr && vr.permits) || [], pr = P[0] || {};
  ok('D1 residential portal: the building permit — type, number, office, status, $450, "Paid by you directly to the permit office — at cost, no markup", the card link',
    P.length === 1 && pr.type === 'Building permit' && pr.number === 'BLD-26-0412' && /Bartlett/.test(pr.office) && pr.status === 'Issued' && pr.cost === 450 && pr.payerText === 'Paid by you directly to the permit office — at cost, no markup' &&
    !!pr.card && /^https:\/\//.test(pr.card.url) && pr.card.kind === 'pdf', vr && (vr.permits || vr.error));
  ok('D1 … never the internal notes (or who saved it, or history)', !/7310|INTERNAL|Demo PM|history|notes/.test(JSON.stringify(P)), P);
  const vi = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': LINK_I })).data;
  const Q = (vi && vi.permits) || [], q0 = Q[0] || {};
  ok('D2 insurance portal: the electrical permit "Billed to your insurance claim at cost", $312.50, its inspection (Passed); the archived one is not shown',
    Q.length === 1 && q0.number === 'EL-26-7781' && q0.payerText === 'Billed to your insurance claim at cost' && q0.cost === 312.5 && (q0.inspections || []).some(x => x.type === 'Electrical inspection' && x.result === 'Passed') && !JSON.stringify(Q).includes('TMP-1'), vi && (vi.permits || vi.error));
  ok('D2 … nothing internal (notes, the inspector note, the invoice)', !/INTERNAL|mornings|green tag|INVPI|3002|invoiced/.test(JSON.stringify(Q)), Q);
  /* the "new in your portal" notice: papers only — a permit is never listed */
  const C = require(path.join(BUILD, 'netlify/functions/portal.js'))._core;
  let items = null; try { const data = await C.crmData(true); items = C.noticeItems ? C.noticeItems(data, C.findProject(data, PI.id)).concat(C.noticeItems(data, C.findProject(data, PR.id))) : null; } catch (e) { items = String(e); }
  ok('E2 the "new in your portal" e-mail never lists a permit (it lists papers only)', items === null || (Array.isArray(items) && !items.some(x => /permit/i.test(x.title + ' ' + x.key))), items);
  ok('E2 no e-mail went out (Resend untouched)', W.RESEND.length === mails0, W.RESEND.slice(mails0).map(m => m && m.subject));
  for (const [lk, want, nm] of [[LINK_I, /billed to your insurance claim at cost/i, 'insurance'], [LINK_R, /Paid by you directly to the permit office/, 'residential']]) {
    const ctx = await W.context(browser, 'phone'); const p = await ctx.newPage(); p.on('pageerror', e => perrs.push(String(e.message).slice(0, 200)));
    await p.goto(BASE + '/#t=' + lk, { waitUntil: 'domcontentloaded' });
    const card = await until(() => p.evaluate(() => { const c = document.getElementById('gcPermits'); return c ? { t: c.innerText, a: !!c.querySelector('a[data-permit-card]') } : null; }), 30000);
    ok('D3 the customer\'s page (' + nm + ') shows "🏛 Permits" with the number, cost and who pays', !!card && /Permits/.test(card.t) && want.test(card.t) && /(BLD-26-0412|EL-26-7781)/.test(card.t) && /\$(450\.00|312\.50)/.test(card.t) && (nm !== 'residential' || card.a), card || await p.evaluate(() => document.body.innerText.slice(0, 300)));
    const body = await p.evaluate(() => document.body.innerText);
    ok('D3 … no internal notes anywhere on the page (' + nm + ')', !/7310|INTERNAL|mornings|green tag/.test(body), body.slice(0, 300));
    if (nm === 'insurance') { await p.evaluate(() => { const c = document.getElementById('gcPermits'); if (c) c.scrollIntoView({ block: 'start' }); }); await shot(p, 'permit_d3_customer_portal'); }
    await ctx.close();
  }
  ok('E2 still no e-mail after the customer opened the portal', W.RESEND.length === mails0, W.RESEND.slice(mails0).map(m => m && m.subject));
} catch (e) { ok('D crashed: ' + (e && e.stack || e), false); }

ok('no page errors (portal)', perrs.length === 0, perrs.slice(0, 5));
ok('no page errors (CRM)', pm.errs.length === 0 && crew.errs.length === 0, pm.errs.concat(crew.errs).slice(0, 6));
try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} try { await pm.b.close(); } catch (e) {}
const n = R.filter(Boolean).length;
console.log('\nPERMIT ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
