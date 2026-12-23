/* test_DAVIS_crm.mjs <build-dir> — patch DAVIS in the CRM page (offline harness, made-up data): the setup in ✏️ Edit Project. */
import { pathToFileURL } from 'url'; import path from 'path';
const { computer, sleep, waitFor, resetCloud, cset, cget, signIn, onFn } = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SHOTS = process.env.GC_SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
resetCloud();
const base = { address: '100 Demo St, Bartlett TN', pm: 'Demo PM', contract: 12000, status: 'active', startDate: '2026-12-01', endDate: '2027-03-01', type: 'Commercial Reno', sector: 'Commercial', source: 'grayco', created: new Date().toISOString() };
cset('users', [{ id: 'u1', name: 'Demo Admin', email: 'demo_29@example.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: 'office@example.com', role: 'Office', active: true }, { id: 'u3', name: 'Demo PM', email: 'demo_548@example.com', role: 'Project Manager', active: true }]);
cset('projects', [Object.assign({}, base, { id: 'P1', name: 'Demo Center Repairs', client: 'City of Demo', autoPO: 'D101' }), Object.assign({}, base, { id: 'P2', name: 'Demo Cafe Repairs', client: 'Demo Cafe LLC', autoPO: 'D102' })]);
const calls = [], PK = { id: 'P1|S1|2026-12-19', pid: 'P1', subId: 'S1', sub: 'Demo Sub LLC', week: '2026-12-19', status: 'signed', at: '2026-12-19T18:00:00Z', v: 1, payrollNo: '1', note: '', by: '', upload: false, released: null };
const FILE = { id: 'davis_demo_v1', packet: PK.id, pid: 'P1', name: 'D101 - Certified Payroll - Demo Sub LLC - SIGNED - WE 2026-12-19.pdf', type: 'application/pdf', size: 1000, ref: 'sb:crm-files/' + 'ab'.repeat(32) + '.pdf', at: PK.at, by: 'Demo Sub LLC (sub portal)', archived: false, week: PK.week };
const ROW = (name, last4, cls, rate) => ({ name, last4, kind: 'w2', cls, st: [0, 8, 8, 8, 8, 8, 0], ot: [0, 2, 0, 0, 0, 0, 0], stHours: 40, otHours: 2, hours: 42, weekHours: 42, rate, otRate: rate * 1.5, gross: rate * 43, grossAll: rate * 43, ded: 100, net: rate * 43 - 100, min: 18.35 });
onFn('davis-bacon', ({ body }) => { const b = typeof body === 'string' ? JSON.parse(body) : body || {}; calls.push(b); return b.op === 'state' ? { ok: true, on: true, admin: true, today: '2026-12-22', jobs: !b.pid || b.pid === 'P1' ? [{ pid: 'P1', name: 'Demo Center Repairs', why: 'the customer is public', first: PK.week, needs: [], subs: [{ id: 'S1', name: PK.sub }], packets: [PK], files: [FILE] }] : [] }
  : b.op === 'packet' ? Object.assign({ ok: true, rows: [ROW('Worker One', '1234', 'Laborer: common', 20), ROW('Worker Two', '5678', 'Laborer: common', 17)], fringe: 'cash', plan: '', remarks: '', exceptions: '', waiverAmt: 1800, signer: 'Dana Example, Owner', files: [FILE], older: 0, admin: true }, PK) : { ok: true, status: b.op }; });
const c = await computer('DB', { build });
const openJob = async id => { await c.ev(() => window._setView('projects')); await sleep(1200); await c.ev(i => window._openJobDetail(window._crm.projects.find(x => x && x.id === i)), id); await sleep(1800);
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /Edit Project/.test(x.textContent)); b && b.click(); }); return waitFor(c, () => { const f = document.querySelector('[data-gc-davis-field]'); return f ? f.innerText : ''; }, null, 8000); };
const type = (sel, v) => c.ev(([sel, v]) => { const i = document.querySelector(sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
const click = sel => c.ev(sel => { const b = document.querySelector(sel); b && b.click(); return !!b; }, sel);
try {
  await signIn(c, 'demo_29@example.com', 15000); await c.page().setViewportSize({ width: 1366, height: 900 }); await sleep(3500);
  let t = await openJob('P1');
  ok(/On by itself — the customer is public/.test(t) && /Needs info: .*contract/.test(t), 'a city job: Davis-Bacon is on by itself and says what it needs', t);
  await type('[data-db=contractNo]', 'DEMO-77'); await sleep(150); await type('[data-db=wdNo]', 'WD-DEMO-1'); await sleep(150); await click('[data-db-cadd]'); await sleep(250);
  await type('[data-db-class="0"] [data-db=cname]', 'Laborer: common'); await sleep(200);
  t = await c.ev(() => document.querySelector('[data-gc-davis-field]').innerText); ok(/Laborer: common: rate and fringe/.test(t), 'a blank rate is Needs info', t);
  await type('[data-db-class="0"] [data-db=crate]', '15.25'); await sleep(150); await type('[data-db-class="0"] [data-db=cfringe]', '3.10'); await sleep(200);
  if (SHOTS) await (await c.page().$('[data-gc-davis-field]')).screenshot({ path: path.join(SHOTS, 'office_setup.png') });
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Save'); b && b.click(); });
  const saved = await waitFor(c, () => { const p = window._crm.projects.find(x => x.id === 'P1'); return p && p.davisBacon && p.davisBacon.classes ? p.davisBacon : null; }, null, 6000);
  ok(saved && saved.contractNo === 'DEMO-77' && saved.classes[0].rate === '15.25' && saved.on === undefined, 'Save keeps the setup on the job; nobody picked On, so it stays automatic', saved);
  t = await openJob('P2'); ok(/Off by itself — not public work/.test(t), 'a private job: off', t);
  await click('[data-db-on="1"]'); await sleep(300); t = await c.ev(() => document.querySelector('[data-gc-davis-field]').innerText); ok(/turned on by Demo Admin/.test(t), 'a person can turn it on (their name is kept)', t);
  /* a sub's signed week: the job page, the check, OK / Send back; the PDF is filed on the job behind a stand-in address */
  await c.ev(() => window._openJobDetail(window._crm.projects.find(x => x && x.id === 'P1'))); 
  t = await waitFor(c, () => { const b = document.querySelector('.gcdb-box'); return b && b.innerText || ''; }, null, 15000); ok(/Demo Sub LLC/.test(t) && /Check it/.test(t) && /Week ending 12\/19\/2026/.test(t), 'the job page lists the week and where it stands', t);
  const doc = await waitFor(c, () => (window._crm.projectDocs || []).find(d => d.id === 'davis_demo_v1') || null, null, 8000); ok(doc && doc.cat === 'Certified Payroll' && doc.pid === 'P1' && doc.portalShare === false, 'the PDF is on the job under Certified Payroll, not shared', doc);
  await c.ev(() => { location.hash = '#davis=' + encodeURIComponent('P1|S1|2026-12-19'); }); t = await waitFor(c, () => { const b = document.querySelector('[data-gcdb-modal] [data-ok]'); return b ? b.closest('[data-gcdb-modal]').innerText : ''; }, null, 8000);
  ok(/Worker One/.test(t) && /Worker Two is paid less than the required \$18\.35/.test(t), 'the Approvals link opens the check; a low rate is named', t); if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'office_review.png') });
  await click('[data-gcdb-modal] [data-back]'); await sleep(200); ok(calls.every(x => x.op !== 'back') && /Write what to fix/.test(await c.ev(() => document.querySelector('[data-gcdb-modal]').innerText)), 'sending back needs a note');
  await c.ev(() => { document.querySelector('[data-gcdb-modal] [data-note]').value = 'Fix the rate for Worker Two'; }); await click('[data-gcdb-modal] [data-back]'); await sleep(900); ok(calls.some(x => x.op === 'back' && x.v === 1 && /Worker Two/.test(x.note)) && !(await c.ev(() => !!document.querySelector('[data-gcdb-modal]'))), 'sent back with the note', calls.map(x => x.op));
} catch (e) { ok(false, 'ran to the end', String(e && e.stack || e)); }
await c.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
