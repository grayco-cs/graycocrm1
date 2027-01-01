/* test_PAYAPPINV.mjs <build-dir> [shots] — owner 12/28: "some commercial jobs we have to do application for payments, those are technically the invoices for those
   jobs, be able to accept those as our invoices" and "only commercial jobs will have the pay app option, dont even show that button for insurance or residential jobs".
   Offline harness, made-up people, companies and amounts. GC_PART = rule | money | two | roles | phone runs one part (a slow machine).
   Usage: node tools/tests/test_PAYAPPINV.mjs <build> [folder for pictures] */
import { pathToFileURL, fileURLToPath } from 'url'; import path from 'path'; import { createRequire } from 'module'; import crypto from 'crypto';
const HERE = path.dirname(fileURLToPath(import.meta.url)), H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib/wN/harness_demo.mjs')).href), PDF = await import(pathToFileURL(path.join(HERE, 'lib/payapp_pdf.mjs')).href);
const { computer, sleep, waitFor, resetCloud, cset, cget, signIn, onFn, ACCOUNTS } = H, rq = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '', PART = process.env.GC_PART || '', on = p => !PART || PART.split(',').includes(p);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); return !!c; };
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), near = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.006, r2 = x => Math.round((+x || 0) * 100) / 100;
const PAWORDS = 'pay\\s?app(?!r|l[yi])|pay application|payment application|application for payment|schedule of values|\\bAIA\\b|G70[23]|continuation sheet', GOV = 'Commercial (Government / School)', ADM = 'demo_29@example.com';
const Y26 = a => Object.assign({}, a, { from: a.from.replace('2027', '2026'), to: a.to.replace('2027', '2026') }), YEAR = PDF.YEAR.map(Y26);

/* ── the made-up company ── */
const PEOPLE = { pm: ['Demo Pm', 'Project Manager'], pm2: ['Demo Other', 'Project Manager'], super: ['Demo Super', 'Superintendent'], mk: ['Demo Marketing', 'Marketing Manager'], office: ['Demo Office', 'Office'] };
for (const [k, v] of Object.entries(PEOPLE)) ACCOUNTS['demo.' + k + '@example.com'] = { id: 'uid-' + k, name: v[0], role: k === 'office' ? 'office' : 'staff' };
const OLDP = [{ id: 'OA1', n: 1, status: 'sent', completed: 20000, retainage: 2000, due: 18000, periodTo: '2026-06-30', sentAt: '2026-07-01' }, { id: 'OA2', n: 2, status: 'sent', completed: 30000, retainage: 3000, due: 9000, periodTo: '2026-07-31', sentAt: '2026-08-01' }];
const job = (id, name, o) => Object.assign({ id, name, client: name + ' Customer', clientEmail: 'billing.' + id.toLowerCase() + '@example.com', autoPO: 'S-' + id, address: '10 Sample St, Memphis, TN', status: 'active', pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', superintendent: 'Demo Super', superEmail: 'demo.super@example.com', super: 'Demo Super', companyId: 'construction', contractStatus: 'signed', contractSignedAt: D(-300), startDate: D(-290), pct: 30, contract: 100000, createdAt: D(-300), created: D(-300), updatedAt: D(-1) }, o);
const SCHED = { drawSchedule: '50/50', drawMode: 'plan', drawPlan: { key: 'deposit', rows: [{ id: 'a', label: 'Deposit', pct: 50, when: 'signing' }, { id: 'b', label: 'Completion', pct: 50, when: 'done' }] } };
function world(){
  resetCloud();
  cset('users', [{ id: 'u1', name: ACCOUNTS[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }].concat(Object.entries(PEOPLE).map(([k, v]) => ({ id: 'u-' + k, name: v[0], email: 'demo.' + k + '@example.com', role: v[1], payType: 'salary', active: true }))));
  cset('projects', [job('PUB', 'Sample School Gym', { type: GOV, client: 'Sample County Schools' }), job('PRI', 'Sample Tenant Finish', { type: 'Commercial TI' }), job('PRES', 'Sample Kitchen', Object.assign({ type: 'Residential Reno', sector: 'Residential' }, SCHED)),
    job('PNEW', 'Sample New Home', { type: 'New Construction', sector: 'Residential', gcJob: true }), job('PINS', 'Sample Store Claim', { type: 'Commercial Reno', sector: 'Commercial', isInsurance: true, insuranceCo: 'Sample Mutual', claimNumber: 'TEST-1' }),
    job('PNOT', 'Sample Job Without Type', { type: '' }), job('POLD', 'Sample Old House Job', Object.assign({ type: 'Residential Reno', payApps: OLDP, sov: [{ id: 'x', desc: 'Work', value: 100000 }] }, SCHED)), job('PCHG', 'Sample Changed Job', { type: 'Commercial Reno', payApps: OLDP.map(a => Object.assign({}, a, { id: 'C' + a.id })) }),
    job('PSCH', 'Sample Shop', Object.assign({ type: 'Commercial Reno' }, SCHED)), job('PGCP', 'Sample Clinic', { type: 'Commercial TI', gcJob: true, client: 'Sample Builders', contract: 100000 })]);
  cset('invs', [{ id: 'OI1', pid: 'POLD', type: 'client', client: 'Sample Old House Job Customer', amt: 18000, status: 'sent', date: '2026-07-01', sentDate: '2026-07-01', due: '2026-07-31', payAppId: 'OA1', payApp: '1', source: 'pay-app', drawType: 'Pay application 1', desc: 'Pay application 1', companyId: 'construction', updatedAt: D(-100) }]);
  ['invoices', 'cos', 'schedule', 'leads', 'gc_portal_payments', 'estimates', 'gcAcctRegister', 'expenses', 'projectPayments', 'subs', 'customers'].forEach(k => cset(k, [])); cset('invoicePayments', {});
  cset('gc_approval_queue', [{ id: 'appr_gcdocs_sov_PRES', kind: 'gcp_sov', jobId: 'PRES', jobName: 'Sample Kitchen', status: 'waiting', step: 'pm', title: 'Schedule of values draft — Sample Kitchen', pm: { email: 'demo.pm@example.com', name: 'Demo Pm' }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), approvals: [] },
    { id: 'appr_gcdocs_sov_PUB', kind: 'gcp_sov', jobId: 'PUB', jobName: 'Sample School Gym', status: 'waiting', step: 'admin', title: 'Schedule of values draft — Sample School Gym', pm: { email: 'demo.pm@example.com', name: 'Demo Pm' }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), approvals: [] }]);
}
/* the server's own answers, small */
let GCS = [], SENT = [];
const card = (id, f) => { const l = cget('gc_approval_queue') || [], i = l.findIndex(x => x.id === id); if (i < 0) l.push(Object.assign({ id }, f)); else l[i] = Object.assign({}, l[i], f, { updatedAt: new Date().toISOString() }); cset('gc_approval_queue', l); };
onFn('field-ops', ({ body: b }) => { if (!b || b.action !== 'queue_doc') return { ok: true }; const id = 'appr_payapp_' + b.projectId + '_' + b.number + (+b.rev ? '_r' + b.rev : ''); if (b.replaces) card(b.replaces, { status: 'rejected' }); if (!(cget('gc_approval_queue') || []).some(x => x.id === id)) card(id, { kind: 'pay_app', jobId: b.projectId, status: 'waiting', step: 'pm', title: b.title, subject: b.subject, html: b.html, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), approvals: [], meta: { amount: b.amount } }); SENT.push(id); return { ok: true, id, queued: true }; });
onFn('gc-portal', ({ body: b }) => { b = b || {}; if (b.action === 'gcp-state') return { ok: true, state: { payapps: b.projectId === 'PGCP' ? GCS : [], cos: [], rfis: [], log: [] }, contacts: [], links: [], company: 'Sample Builders' }; if (b.action === 'gcp-payapp-add') { const x = { id: b.id || 'G' + (GCS.length + 1), number: String(b.number), amount: +b.amount, retainage: +b.retainage || 0, ref: b.ref, fileName: b.fileName, status: b.already ? 'sent' : 'waiting', sentAt: b.already || '' }; GCS.push(x); return { ok: true, payapp: x, queued: !b.already }; } return { ok: true }; });
onFn('doc-post', ({ body: b }) => b && b.action === 'text' ? { ok: true, items: (b.items || []).map(x => ({ ref: x.ref, ok: false, text: '' })) } : { ok: true });

let c; const pg = () => c.page(), ev = (f, a) => c.ev(f, a);
const ready = n => waitFor(c, n => (window._crm && window._crm.projects || []).length >= n && window._gcPayApps && window._gcMoneyReview && window._gcBillMethods && window._openJobDetail && document.querySelector('main') && ![...document.querySelectorAll('div,b,p')].some(x => !x.children.length && /^Loading the CRM/.test(x.textContent) && x.getClientRects().length), n, 100000);
const open = async id => { await ev(() => { document.querySelectorAll('.gc-note-sheet,#gc-pap').forEach(x => x.remove()); window._setView('projects'); }); await sleep(700); await ev(i => window._openJobDetail(window._crm.projects.find(x => x && x.id === i)), id); await waitFor(c, i => { const p = window._crm.projects.find(x => x.id === i); return (document.querySelector('main') || {}).textContent.includes(p.name) && document.querySelector('.gc-a8-bar'); }, id, 20000); await sleep(1200); };
const invTab = async () => { await ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /Invoices/.test(x.textContent) && /Payments|\(\d+\)|^\W*Invoices/.test(x.textContent.trim()) && x.getClientRects().length); if (b) b.click(); }); await waitFor(c, () => (document.getElementById('gc-projinv-mount') || {}).firstElementChild, null, 8000); };
const shot = async n => { if (SHOTS) { await sleep(250); await pg().screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {}); } };
const words = sel => ev(([s, w]) => { const rx = new RegExp('.{0,40}(' + w + ').{0,30}', 'ig'), o = []; document.querySelectorAll(s).forEach(e => { if (e.closest('[data-pap-host]') || e.closest('script,style')) return; const t = (() => { const k = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? 2 : 1 }); let r = '', n; while ((n = k.nextNode())) r += n.nodeValue + ' '; return r.replace(/\s+/g, ' '); })(); (t.match(rx) || []).forEach(x => o.push(x)); }); return o.slice(0, 8); }, [sel, PAWORDS]);
const inBox = f => ev(f || (() => (document.getElementById('gc-pap') || {}).innerText || ''));
const press = async k => { await ev(k => { const b = document.querySelector('#gc-pap [data-pa="' + k + '"]'); if (b) b.click(); }, k); await sleep(250); };
const type = (n, v) => ev(([n, v]) => { const i = document.querySelector('#gc-pap [name="' + n + '"]'); if (!i) return false; if (i.type === 'checkbox') i.checked = !!v; else i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [n, v]);
const pick = (n, v) => ev(([n, v]) => { const i = document.querySelector('#gc-pap [name="' + n + '"][value="' + v + '"]'); if (!i) return false; i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [n, v]);
const read = () => ev(() => { const o = {}; document.querySelectorAll('#gc-pap .g input').forEach(i => { o[i.name] = i.value; }); ['un', 'bad', 'ok', 'dup', 'note'].forEach(k => { const e = document.querySelector('#gc-pap [data-pa-' + k + ']'); o['_' + k] = e ? e.innerText : ''; }); o._e = (document.querySelector('#gc-pap .e') || {}).innerText || ''; return o; });
const mime = n => /pdf$/.test(n) ? 'application/pdf' : /xlsx$/.test(n) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'image/png';
const upload = async (pid, buf, name) => { await ev(p => window._gcPayApps.start(p), pid); await pg().setInputFiles('#gc-pap [data-pa-file]', { name, mimeType: mime(name), buffer: buf }); await waitFor(c, () => document.querySelector('#gc-pap [name=due]') || /already here/.test((document.getElementById('gc-pap') || {}).innerText || ''), null, 25000); await sleep(200); };
const apps = pid => ev(p => (window._crm.projects.find(x => x.id === p).payApps || []).map(a => ({ id: a.id, n: a.n, st: a.status, due: a.due, ret: a.retainage, rm: !!a.removed, appr: a.approvalId || '' })), pid);
const invs = pid => ev(p => window._crm.invoices.filter(x => x.pid === p).map(x => ({ id: x.id, amt: x.amt, st: x.status, pa: x.payAppId || '', d: x.drawType, desc: x.desc, due: x.due, date: x.date, got: window.GCOneSrc.inv.got(x), dead: window.GCOneSrc.inv.isDead(x), src: x.source, ref: x.fileRef || '' })), pid);
const live = async pid => (await invs(pid)).filter(x => !x.dead);
const saved = async (pid, n) => { await waitFor(c, () => !document.getElementById('gc-pap'), null, 20000); if (n != null) await waitFor(c, ([p, n]) => window._crm.invoices.filter(x => x.pid === p && !window.GCOneSrc.inv.isDead(x)).length === n, [pid, n], 12000); await sleep(400); };
const approve = async id => { card(id, { status: 'sent', sentAt: new Date().toISOString() }); await ev(() => window._gcApprovalsRefresh()); await sleep(500); await ev(() => window._gcMoneyReview.sync()); await sleep(500); };

/* every place that shows a job's money, read the way the screen reads it (as in test_MONEYFLOW) */
async function places(pid){
  return ev(async pid => {
    const p = window._crm.projects.find(x => x.id === pid), o = {}, cos = (window._crm.changeOrders || []).filter(x => x.pid === pid && /approved|signed/i.test(x.status || ''));
    const pl = window._gcExp2 && window._gcExp2.jobPL(pid); if (pl) o['job P&L box'] = { billed: pl.invoiced, paid: pl.paid };
    const jp = await window._gcJobPnL(pid); o['job profit report'] = { billed: jp.revenue, paid: jp.collected, owed: jp.stillOwed };
    const fc = await window._gcJobFullyCollected(pid); o['commission'] = { billed: fc.billed, paid: fc.paid, owed: fc.owing, full: fc.ok };
    o['job collected'] = { paid: window._gcJobCollected(pid) }; if (window._gcJobBilled) o['billed total'] = { billed: window._gcJobBilled(pid) };
    const m = window._gcAcctModel({ basis: 'accrual', jobsPeriod: 'all', pm: '' }); if (m) { const j = m.jobs.rows.find(x => x.pid === pid); if (j) o['Accounting jobs'] = { billed: j.billedAll, paid: j.collected }; o['Money owed'] = { owed: m.ar.rows.filter(x => x.pid === pid).reduce((t, x) => t + x.balance, 0) }; }
    const s = window._gcBillCore.summary(p, window._crm.invoices, { cos }); o['billing summary'] = { billed: s.billed, paid: s.paid, owed: s.balance, held: s.retainageHeld }; o['pay apps'] = { held: window._gcPayAppCore.held(p) };
    const cp = await window._gcCompanyPnL(), row = cp && (cp.rows || cp.jobs || []).find(x => x.pid === pid); if (row) o['company P&L'] = { billed: row.revenue, paid: row.collected, owed: row.stillOwed };
    return o; }, pid);
}
async function same(step, pid, want){
  let r, bad; for (let i = 0; i < 6; i++) { if (i) await sleep(1200); r = await places(pid); bad = []; for (const [k, v] of Object.entries(r)) for (const f of Object.keys(want)) if (v[f] !== undefined && (f === 'full' ? v[f] !== want[f] : !near(v[f], want[f]))) bad.push(k + ' ' + f + ' ' + v[f]); if (!bad.length) break; }
  ok(!bad.length, step + ': ' + Object.keys(r).length + ' places say ' + Object.entries(want).map(([k, v]) => k + ' ' + v).join(', '), bad);
}
const boot = async (nm, who, opt) => { c = await computer(nm, Object.assign({ build }, opt || {})); await signIn(c, who, 40000); return ready(who === ADM ? 10 : 1); };
const errs = () => c.errs.filter(x => /payapp|_gcPayApp|gc-pap/i.test(String(x)));

try {
  /* ════ 1. the rule on every screen (Admin, computer) ════ */
  if (on('rule')) {
    world(); ok(await boot('PAR', ADM), 'signed in, the jobs are there'); await sleep(1500);
    const T = await ev(() => { const S = window._gcPayApps.show, b = { id: 'zz', name: 'Test', client: 'Somebody' }, o = {}, types = ['Residential Reno', 'Commercial Reno', 'Commercial TI', 'Commercial (Government / School)', 'Commercial', 'Roofing', 'New Construction', 'Kitchen', 'Bathroom', 'Insurance', 'Fire Restoration', 'Water Damage', 'Mitigation', 'Whole-Home Reno', 'Addition', '']; types.forEach(t => { o[t] = [S(Object.assign({ type: t }, b)), S(Object.assign({ type: t, sector: 'Commercial' }, b)), S(Object.assign({ type: t, sector: 'Residential' }, b)), S(Object.assign({ type: t, isInsurance: true, sector: 'Commercial' }, b)), S(Object.assign({ type: t, claimNumber: 'TEST-1', sector: 'Commercial' }, b))]; }); return o; });
    const C5 = [true, true, true, false, false], bad = Object.keys(T).filter(t => { const w = /^Commercial/.test(t) ? C5 : /^(Roofing|New Construction|Kitchen|Bathroom|Addition)$/.test(t) ? [false, true, false, false, false] : [false, false, false, false, false]; return JSON.stringify(T[t]) !== JSON.stringify(w); });
    ok(!bad.length, 'the rule: every job type, with and without a commercial or residential mark, an insurance mark and a claim number', bad.map(t => [t, T[t]]));
    for (const [id, btn] of [['PUB', /🏗 Pay apps/], ['PRI', /🏗 Pay apps/], ['PRES', null], ['PNEW', null], ['PINS', null], ['PNOT', null]]) {
      await open(id); const bar = await ev(() => (document.querySelector('.gc-a8-bar') || {}).innerText || ''), w = await (async () => { let v; for (let q = 0; q < 6; q++) { v = await words('main'); if (btn || !v.length) break; await sleep(1000); } return v; })(), off = await ev(i => window._gcPayApps.offer(i), id);
      if (btn) ok(btn.test(bar) && off.show && off.first === (id === 'PUB'), id + ': Pay apps is in the job tools' + (id === 'PUB' ? ', and it is the first way to bill (public job)' : ', the normal invoice stays the first choice'), [bar, off]);
      else ok(!/pay app/i.test(bar) && !w.length, id + ': nothing about pay applications on the job page', [bar, w]);
      if (/PUB|PRI|RES|INS/.test(id)) { await ev(() => { const b = document.querySelector('.gc-a8-bar'); b && b.scrollIntoView({ block: 'center' }); }); await shot('jobtools_' + id); }
      await ev(i => window._gcBillMethods.open(i), id); await sleep(400); const bw = await words('#gcbm'), opts = await ev(() => [...document.querySelectorAll('#gcbm [data-bm=method] option')].map(o => o.text)); await ev(() => window._gcBillMethods.close());
      ok(btn ? bw.length > 0 : !bw.length, id + ': Billing ' + (btn ? 'has' : 'has no') + ' pay application choice', [bw, opts]);
      const L = await ev(i => ((window._gcJobDocs.want(window._crm.projects.find(p => p.id === i)) || {}).items || []).map(x => x.doc), id); ok(btn ? L.includes('gcb_pay_app') : !L.some(x => /gcb_(sov|pay_app)/.test(x)), id + ': the job’s papers ' + (btn ? 'have it' : 'do not ask for one'), L);
    }
    /* the New invoice window: the choice comes with the job and goes with it */
    await ev(() => window._gcInvoiceEditor()); await waitFor(c, () => document.querySelector('#_ie_pid'), null, 8000);
    const ch = v => ev(v => { const s = document.querySelector('#_ie_pid'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return [...document.querySelectorAll('#_gcInvEditOv [data-pa-choice]')].map(x => x.getAttribute('data-pa-choice') + ': ' + x.innerText.replace(/\s+/g, ' ')); }, v), ie = {};
    for (const id of ['', 'PRES', 'PRI', 'PINS', 'PUB', 'PNOT', 'PRES']) { const v = await ch(id); ie[id] = v; if (id === 'PUB') await shot('new_invoice_public'); if (id === 'PRI') await shot('new_invoice_private'); }
    ok(!ie[''].length && !ie.PRES.length && !ie.PINS.length && !ie.PNOT.length && /^also:.*Use a pay application/.test(ie.PRI[0]) && /^first:.*Use a pay application/.test(ie.PUB[0]), 'New invoice: the choice is there after a commercial job is picked and goes away with another job', ie);
    await ev(() => document.getElementById('_gcInvEditOv').remove());
    await ev(() => window._setView('invoices')); await sleep(2500); await ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /New Client Invoice/i.test(x.textContent)); if (b) b.click(); }); await sleep(700);
    const rm = async v => { const r = await ev(v => { const s = [...document.querySelectorAll('select')].find(x => x.getClientRects().length && [...x.options].some(o => o.value === 'PRI')); if (!s) return 'no list'; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); return ''; }, v); await sleep(350); return r || ev(() => [...document.querySelectorAll('[data-pa-choice]')].map(x => x.innerText.replace(/\s+/g, ' ')).join('|')); };
    const m1 = await rm('PRI'), m2 = await rm('PRES'); ok((/Use a pay application/.test(m1) && !m2) || m1 === 'no list', 'the other New Client Invoice window: the same', [m1, m2]);
    /* approvals */
    const A = await ev(() => { const x = window._gcCustApprovals(); return { all: x.all.map(y => y.id), mine: x.mine.map(y => y.id), n: x.count }; }); ok(!A.all.includes('appr_gcdocs_sov_PRES') && A.all.includes('appr_gcdocs_sov_PUB'), 'Approvals: no schedule of values card for a homeowner’s job, the school’s is there', A);
    /* a house job that already has pay applications: to read, with the money still to come in */
    await open('POLD'); const ob = await ev(() => (document.querySelector('.gc-a8-bar') || {}).innerText || ''); ok(/Earlier pay apps \(2\) · ret\. \$3,000/.test(ob) && !/🏗 Pay apps/.test(ob), 'an old house job with pay applications: they stay to read', ob);
    await ev(() => window._gcA8.payApp.open('POLD')); await sleep(400); const rec = await inBox(), rb = await ev(() => [...document.querySelectorAll('#gc-pap button')].map(b => b.innerText)); await shot('old_records_house_job');
    ok(/Pay application 1/.test(rec) && /Retainage still held · \$3,000/.test(rec) && /Sent, not paid yet/.test(rec) && !rb.some(b => /new|make|upload|draft/i.test(b)) && rb.includes('Record a payment') && !(await ev(() => !!document.getElementById('gc-a8-payapps'))), 'its window: what was sent, what is open, the retainage held, no way to start a new one', [rec, rb]); await press('x');
    const sched0 = await ev(() => [String(window._gcPayTerms.contractWins(window._crm.projects.find(x => x.id === 'POLD'))), (document.getElementById('gc-payterms-job') || {}).innerText || '']);
    ok(/pay app/.test(sched0[0]) && !/pay app|G70/i.test(sched0[1]) && (!sched0[1] || /Use the payment schedule/.test(sched0[1])), 'its payment schedule makes no invoices as before, and one button lets it bill again', sched0);
    await ev(() => window._gcPayApps.setWay('POLD', 'schedule')); await waitFor(c, () => window._crm.projects.find(x => x.id === 'POLD').billBy === 'schedule', null, 8000); await sleep(400);
    const s1 = await ev(() => { const p = window._crm.projects.find(x => x.id === 'POLD'); return [window._gcPayTerms.contractWins(p), window._gcBillCore.usesPayApps(window._gcBillCore.setupOf(p)), p.payApps.length, p.sov.length]; }); ok(s1[0] === false && s1[1] === false && s1[2] === 2 && s1[3] === 1, 'picked: the payment schedule bills again, nothing old is lost', s1);
    /* a commercial job whose type is changed to a house job */
    await ev(() => window._gcAut.saveProject('PCHG', q => { q.type = 'Residential Reno'; }, { fresh: true })); await waitFor(c, () => /Resid/.test(window._crm.projects.find(x => x.id === 'PCHG').type), null, 8000); await open('PCHG'); const cb = await ev(() => (document.querySelector('.gc-a8-bar') || {}).innerText || ''); ok(/Earlier pay apps \(2\)/.test(cb) && !/🏗/.test((cb.match(/.{3}Pay apps/i) || [''])[0]), 'type changed to a house job: the same, its records stay', cb);
    const nope = await ev(() => { window._gcPayApps.start('PRES'); const t = (document.getElementById('gc-pap-toast') || {}).innerText || ''; return [!!document.getElementById('gc-pap'), t]; }); ok(!nope[0] && /only for commercial jobs/.test(nope[1]), 'asked for in any other way on a house job: refused in plain words', nope);
    ok(!errs().length, 'no page errors from it', errs()); await c.close();
  }

  /* ════ 2. a year of pay applications: the money, both ways, once ════ */
  if (on('money')) {
    world(); ok(await boot('PAM', ADM), 'signed in'); await sleep(1500); await open('PUB'); GCS = []; SENT = [];
    await same('before', 'PUB', { paid: 0, owed: 0, held: 0 });   /* nothing billed yet: the two profit reports show the contract on purpose (patch CONTRACTAMT) */
    await invTab(); await sleep(600); const strip = await ev(() => { const e = document.querySelector('.gc-pap-s[data-pap-pid=PUB]'); return e ? e.innerText : ''; }); ok(/Use a pay application/.test(strip), 'the job’s invoices: the pay application line is there at once', strip); console.log('    the job’s line: ' + strip.replace(/\s+/g, ' '));
    /* number 1: our own PDF, it went out by their website already */
    await upload('PUB', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); let f = await read(); await shot('check_figures');
    ok(f.n === '1' && f.periodTo === '2026-02-28' && f.contract === '100,000.00' && f.completed === '20,000.00' && f.retainage === '2,000.00' && f.previous === '0.00' && f.due === '18,000.00' && /adds up/.test(f._ok), 'number 1 is read: every figure is in its box, and it adds up', f);
    await press('save'); ok(/went out already/.test((await read())._e) && !(await apps('PUB')).length, 'nothing is saved before a person answers', (await read())._e);
    await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01'); await press('save'); await press('save'); await saved('PUB', 1); let L = await live('PUB');
    ok(L.length === 1 && L[0].amt === 18000 && L[0].d === 'Pay application 1' && L[0].date === '2026-03-01' && L[0].due > '2026-03-01' && L[0].ref && !SENT.length && !c.fn.some(x => x.name === 'field-ops' && x.body.action === 'queue_doc'), 'saved twice in a row: ONE invoice for 18,000, dated the day it went out, with a due date; nothing was sent', [L, SENT]);
    await same('number 1', 'PUB', { billed: 18000, paid: 0, owed: 18000, held: 2000, full: false });
    /* the same paper again, and the same size again */
    await upload('PUB', PDF.payAppPdf(YEAR[0]), 'copy of Pay App 1.pdf'); ok(/already here/.test(await inBox()) && (await live('PUB')).length === 1, 'the same paper again: it says so, no second invoice', await inBox()); await press('x');
    await upload('PUB', PDF.payAppPdf(YEAR[1]), 'Pay App 2.pdf'); await pick('pa-out', 'no'); await press('save'); await saved('PUB'); await sleep(600);
    ok(SENT.length === 1 && (await live('PUB')).length === 1 && (await apps('PUB'))[1].st === 'queued', 'number 2 goes to Approvals: no invoice before it is approved', [SENT, await apps('PUB')]);
    await approve(SENT[0]); await saved('PUB', 2); L = await live('PUB'); ok(L.length === 2 && L.filter(x => x.amt === 18000).length === 2, 'approved: the second invoice, also 18,000 (two of the same size are two)', L); ok(L.every(x => x.date <= D(0)), 'its date is the day here, not tomorrow (after 6 PM)', L.map(x => x.date));
    await same('number 2', 'PUB', { billed: 36000, paid: 0, owed: 36000, held: 4000 });
    /* a paper that does not add up, then the right version */
    const wrong = Object.assign({}, YEAR[2], { due: 14500 }); await upload('PUB', PDF.payAppPdf(wrong), 'Pay App 3.pdf'); f = await read(); ok(/does not add up/i.test(f._bad) && /13,500/.test(f._bad), 'number 3 does not add up: it says what the lines give', f); await shot('check_does_not_add_up');
    await pick('pa-out', 'yes'); await type('pa-day', '2026-07-01'); await press('save'); ok(/does not add up/i.test((await read())._e) && (await live('PUB')).length === 2, 'it is not saved until a person corrects it or ticks it'); await type('pa-asis', 1); await press('save'); await saved('PUB', 3);
    await upload('PUB', PDF.payAppPdf(YEAR[2]), 'Pay App 3 corrected.pdf'); f = await read(); ok(/already on this job/.test(f._dup), 'the corrected number 3: it asks if it takes the place of the first', f); await pick('pa-out', 'yes'); await type('pa-day', '2026-07-02'); await press('save'); ok(/new version/.test((await read())._e), 'not without a yes'); await type('pa-rep', 1); await press('save'); await waitFor(c, () => window._crm.invoices.some(x => x.pid === 'PUB' && x.amt === 13500), null, 15000); await saved('PUB', 3);
    L = await live('PUB'); ok(L.length === 3 && L.filter(x => x.amt === 13500).length === 1 && !L.some(x => x.amt === 14500), 'the same invoice has the new figures', L); await same('number 3 replaced', 'PUB', { billed: 49500, owed: 49500, held: 5500 });
    /* number 4 has the change order in it */
    await ev(() => window._setInvoices && window._crm && window._setChangeOrders ? 0 : 0); await upload('PUB', PDF.payAppPdf(YEAR[3]), 'Pay App 4.pdf'); f = await read(); ok(f.changeOrders === '10,000.00', 'number 4: the change order is read', f); await pick('pa-out', 'yes'); await type('pa-day', '2026-09-01'); await press('save'); await saved('PUB', 4);
    /* paid: a part on the pay app list, the rest on the invoice */
    const A3 = (await apps('PUB')).find(a => a.n === 3); await ev(id => window._gcPayApps.payApp('PUB', id), A3.id); await type('a', '99999'); await press('pay'); ok(/Only \$13,500/.test((await read())._e), 'more than is open is not taken', (await read())._e); await type('a', '10000'); await press('pay'); await sleep(900);
    L = await live('PUB'); ok(L.find(x => x.amt === 13500).got === 10000 && !/^paid$/.test(L.find(x => x.amt === 13500).st), 'number 3 paid short: 10,000 in, 3,500 stays open', L); await same('one paid short', 'PUB', { billed: 72000, paid: 10000, owed: 62000, held: 8000 });
    const A1 = L.find(x => x.pa === 'PAN_1'); await ev(id => window._gcBillMethods.recordPayment(id, { amount: 18000, method: 'Check', ref: 'T-55' }), A1.id); await sleep(900); ok((await apps('PUB'))[0].st === 'paid', 'a payment on the invoice: the pay application says paid', await apps('PUB')); await ev(() => window._gcPayApps.payApp('PUB', 'PAN_1')); ok(!(await ev(() => !!document.querySelector('#gc-pap [name=a]'))), 'pressed again on the other side: it is already paid, not taken twice'); await same('number 1 paid once', 'PUB', { billed: 72000, paid: 28000, owed: 44000 });
    /* void its invoice, upload again */
    await ev(() => { const v = window._crm.invoices.find(x => x.pid === 'PUB' && x.payAppId === 'PAN_4'); window._setInvoices(l => l.map(x => x.id === v.id ? Object.assign({}, x, { status: 'void', voidedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : x)); window._gcPayApps.together(); }); await waitFor(c, () => window._crm.projects.find(x => x.id === 'PUB').payApps.some(a => a.id === 'PAN_4' && a.removed), null, 10000);
    ok((await apps('PUB')).some(a => a.id === 'PAN_4' && a.rm) && (await invs('PUB')).some(x => x.pa === 'PAN_4' && x.dead), 'its invoice voided: the pay application is voided too, both are kept', await apps('PUB')); await same('number 4 voided', 'PUB', { billed: 49500, held: 5500 });
    await upload('PUB', PDF.payAppPdf(YEAR[3]), 'Pay App 4.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-09-01'); await press('save'); await saved('PUB', 4); await same('uploaded again', 'PUB', { billed: 72000, held: 8000 });
    /* a scan nobody can read */
    await upload('PUB', PDF.pdf([]), 'scan0005.pdf'); f = await read(); ok(!f.due && !f.completed && /could not be read/.test(f._un), 'a scan: nothing is guessed, "Type the figures in"', f); await shot('check_scan');
    await press('save'); ok(/Still missing/.test((await read())._e), 'and it is not saved empty', (await read())._e); for (const k of ['n', 'completed', 'retainage', 'previous', 'due']) await type(k, String(YEAR[4][k])); await pick('pa-out', 'yes'); await type('pa-day', '2026-11-01'); await press('save'); await saved('PUB', 5);
    await upload('PUB', PDF.payAppPdf(YEAR[5]), 'Pay App 6.pdf'); await pick('pa-out', 'yes'); await type('pa-day', D(0)); await press('save'); await saved('PUB', 6); await same('the year', 'PUB', { billed: 110000, paid: 28000, owed: 82000, held: 0, full: false });
    /* edit: pay application and invoice together */
    await ev(() => window._gcPayApps.edit('PUB', 'PAN_5')); await type('completed', '109000'); await type('retainage', '10900'); await type('due', '26100'); await press('save'); await waitFor(c, () => window._crm.invoices.some(x => x.payAppId === 'PAN_5' && x.amt === 26100), null, 12000); ok((await live('PUB')).filter(x => x.amt === 26100).length === 1 && (await apps('PUB')).find(a => a.id === 'PAN_5').due === 26100, 'a figure corrected: the pay application and its invoice say the same', await live('PUB'));
    await open('PUB'); await sleep(800); await ev(() => { const e = document.querySelector('.gc-pap-s[data-pap-pid=PUB]') || document.querySelector('.gc-a8-bar'); e && e.scrollIntoView({ block: 'start' }); }); await shot('job_money');
    await ev(() => window._setView('invoices')); await sleep(2500); const mk = await ev(() => document.querySelectorAll('main [data-pa-mark]').length); ok(mk >= 6, 'the Invoices list marks them "Pay app"', mk); await ev(() => { const e = document.querySelector('main [data-pa-mark]'); e && e.scrollIntoView({ block: 'center' }); }); await shot('invoices_list');
    /* a job with a payment schedule: which one bills */
    await upload('PSCH', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01'); await press('save'); ok(/Pick what bills this job/.test((await read())._e), 'a job with a payment schedule: it asks which one bills', (await read())._e); await pick('pa-way', 'payapps'); await press('save'); await saved('PSCH', 1);
    ok(await ev(() => /pay app/.test(window._gcPayTerms.contractWins(window._crm.projects.find(x => x.id === 'PSCH')))) && (await live('PSCH')).length === 1, 'then the schedule makes no second invoice', await live('PSCH'));
    /* one that was put on the GC's page before: it says it has no invoice, a person makes it one */
    GCS = [{ id: 'G1', number: '1', amount: 18000, retainage: 2000, period: 'Feb 1-28', status: 'sent', sentAt: '2026-03-01T15:00:00Z', ref: '', at: '2026-03-01T15:00:00Z' }]; const before = JSON.stringify([await apps('PGCP'), await invs('PGCP')]); await open('PGCP'); await invTab(); await waitFor(c, () => /has no invoice yet/.test((document.querySelector('.gc-pap-s[data-pap-pid=PGCP]') || {}).innerText || ''), null, 15000); await sleep(500);
    const gs = await ev(() => (document.querySelector('.gc-pap-s[data-pap-pid=PGCP]') || {}).innerText || ''); ok(/Pay application 1 has no invoice yet/.test(gs) && /Make it the invoice/.test(gs) && /already on invoice/.test(gs) && JSON.stringify([await apps('PGCP'), await invs('PGCP')]) === before, 'an old one on the GC’s page: one line, two choices, nothing changed by itself', gs); await ev(() => { const e = document.querySelector('.gc-pap-s[data-pap-pid=PGCP]'); e && e.scrollIntoView({ block: 'center' }); }); await shot('job_line_no_invoice');
    await ev(() => document.querySelector('.gc-pap-s[data-pap-pid=PGCP] [data-pas="mk:gc"]').click()); await waitFor(c, () => document.querySelector('#gc-pap [name=due]'), null, 8000); f = await read(); ok(f.due === '18,000.00' && !f.completed && f.retainage === '2,000.00', 'what is known is filled in, the rest is empty', f); await type('completed', '20000'); await type('previous', '0'); await type('periodTo', '2026-02-28'); await press('save'); await saved('PGCP', 1); ok((await live('PGCP'))[0].amt === 18000, 'Make it the invoice: one invoice for 18,000', await live('PGCP'));
    /* no signal: it stays on the computer and goes up later */
    H.failFor(6000, { table: /./ }); await upload('PRI', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01'); await press('save'); await sleep(9000); const stuck = await inBox(); if (stuck) { await press('save'); } await saved('PRI', 1); await sleep(4000); const cl = (cget('projects') || []).find(p => p.id === 'PRI') || {}; ok((await live('PRI')).length === 1 && (await apps('PRI')).filter(a => !a.rm).length === 1, 'a weak signal: one pay application, one invoice', [stuck, await live('PRI'), (cl.payApps || []).length]);
    ok(!SENT.some(x => /_PRI_|_PSCH_|_PGCP_/.test(x)), 'nothing marked "already sent" went to anyone', SENT); ok(!c.dialogs.length, 'no browser pop-ups', c.dialogs); ok(!errs().length, 'no page errors from it', errs()); await c.close();
  }

  /* ════ 2b. two people at once ════ */
  if (on('two')) {
    world(); ok(await boot('PA1', ADM), 'the first computer is in'); const one = c; ok(await boot('PA2', 'demo.pm@example.com'), 'the second one too'); const two = c, use = x => { c = x; }; await sleep(1500);
    use(one); await upload('PUB', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01');
    use(two); await upload('PUB', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01');
    await Promise.all([one, two].map(x => x.ev(() => document.querySelector('#gc-pap [data-pa=save]').click()))); await sleep(12000);
    const cl = () => { const p = cget('projects').find(x => x.id === 'PUB'), I = cget('invs').filter(x => x.pid === 'PUB' && !/void|deleted/.test(x.status)); return { apps: (p.payApps || []).filter(a => !a.removed).map(a => [a.id, a.due]), inv: I.map(x => [x.id, x.amt]) }; }, r1 = cl();
    ok(r1.apps.length === 1 && r1.inv.length === 1 && r1.inv[0][1] === 18000, 'the same paper saved by two people at the same moment: one pay application, one invoice', r1);
    use(one); await upload('PUB', PDF.payAppPdf(YEAR[1]), 'Pay App 2.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-05-01'); use(two); await upload('PUB', PDF.payAppPdf(YEAR[2]), 'Pay App 3.pdf'); await pick('pa-out', 'yes'); await type('pa-day', '2026-07-01');
    await Promise.all([one, two].map(x => x.ev(() => document.querySelector('#gc-pap [data-pa=save]').click()))); await sleep(15000); const r2_ = cl();
    ok(r2_.apps.length === 3 && r2_.inv.length === 3 && r2_.inv.reduce((t, x) => t + x[1], 0) === 49500, 'number 2 and number 3 saved at the same moment: both are there, each with its invoice', r2_);
    await two.close(); await one.close();
  }

  /* ════ 3. who sees it ════ */
  if (on('roles')) {
    world(); for (const [k, may, sees] of [['pm', true, true], ['office', true, true], ['pm2', false, null], ['super', false, false], ['mk', false, false]]) {
      const up = await boot('PA' + k, 'demo.' + k + '@example.com'); ok(up, k + ' is in'); if (!up) { await c.close(); continue; } await sleep(1500);
      const r = await ev(() => { const g = i => window._crm.projects.find(x => x.id === i), A = window._gcPayApps, o = {}; ['PUB', 'PRI', 'PRES', 'PINS'].forEach(i => { const p = g(i); o[i] = p ? [A.may(p), A.bar(p), A.choiceFor(i)] : null; }); return o; });
      for (const i of ['PRES', 'PINS']) ok(!r[i] || (r[i][1] === '' && !r[i][2]), k + ' on ' + i + ': nothing', r[i]);
      if (may) ok(r.PUB && r.PUB[0] && r.PUB[1] === 'make' && r.PUB[2] && r.PRI[1] === 'make', k + ' can make one on a commercial job', r); else ok(!r.PUB || !r.PUB[0], k + ' cannot make one', r); if (sees === false) ok(!r.PUB || r.PUB[1] === '', k + ' has no button and no amounts', r);
      const w = await ev(() => { try { window._gcPayApps.start('PUB'); } catch (e) { return String(e); } const o = document.getElementById('gc-pap'), t = o ? 'open' : 'no'; o && o.remove(); return t; }); ok(w === (may ? 'open' : 'no'), k + ': the window ' + (may ? 'opens' : 'does not open'), w); ok(!errs().length, k + ': no page errors', errs()); await c.close(); }
  }

  /* ════ 4. the phone ════ */
  if (on('phone')) {
    world(); ok(await boot('PAP', 'demo.pm@example.com', { mobile: true, viewport: { width: 390, height: 844 } }), 'phone: signed in'); await sleep(3000);
    const sheet = async id => { await ev(i => { window._gcPmJob.open('inv', i); }, id); await sleep(900); return ev(() => (document.getElementById('gc-pj-sh') || {}).innerText || ''); };
    const has = await ev(() => !!window._gcPmJob); const a = await sheet('PRI'); ok(/Pay application/i.test(a) && /Use a pay application/.test(a), 'phone, a commercial job, Invoices & draws: a pay application can be used', [has, a.slice(0, 300)]); await shot('phone_invoices');
    const b = await sheet('PRES'), w = await words('#gc-pj-sh'); ok(b && !w.length && !/pay application/i.test(b), 'phone, a house job: nothing about it', [b.slice(0, 200), w]); await shot('phone_house_job'); await ev(() => { const x = document.getElementById('gc-pj-sh'); x && x.remove(); });
    await upload('PRI', PDF.payAppPdf(YEAR[0]), 'Pay App 1.pdf'); const f = await read(); ok(f.due === '18,000.00' && /adds up/.test(f._ok), 'phone: the paper is read', f); await shot('phone_check');
    const fit = await ev(() => { const o = document.querySelector('#gc-pap > div'), r = o.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth + 1, [...o.querySelectorAll('button,input:not([type=radio]):not([type=checkbox])')].filter(x => x.getClientRects().length).every(x => x.getBoundingClientRect().right <= innerWidth + 1)]; }); ok(fit.every(Boolean), 'phone: it fits the screen', fit);
    await pick('pa-out', 'yes'); await type('pa-day', '2026-03-01'); await press('save'); await saved('PRI', 1); ok((await live('PRI'))[0] && (await live('PRI'))[0].amt === 18000, 'phone: saved, one invoice for 18,000', await live('PRI')); const e2 = await sheet('PRI'); await shot('phone_after'); ok(!/Ask for (this|a) draw|Next draw/.test(e2), 'phone: billed with pay applications, the schedule does not ask for a draw too', e2.slice(0, 300)); ok(/Pay app(lication)? #?1/.test(e2) && /18,000/.test(e2), 'phone: the job shows it', e2.slice(0, 300));
    ok(!errs().length, 'phone: no page errors', errs()); await c.close();
  }
} catch (e) { ok(false, 'ran to the end', String(e && e.stack || e)); if (SHOTS) await pg().screenshot({ path: path.join(SHOTS, 'fail.png') }).catch(() => {}); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
