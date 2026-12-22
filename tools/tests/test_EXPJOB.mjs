// EXPJOB (12/22, a PM's screenshot): in one job they tapped Approvals and got a $63 store expense of ANOTHER job — the card did not say which job, and there was
// no way to see how to move it. node test_EXPJOB.mjs [repo] [shots]   Made-up data, no network.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url), B = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', { chromium } = require('playwright');
let bad = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); if (!c) bad++; };
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.test';
const at = new Date(Date.now() - 13 * 864e5).toISOString(), ME = 'pat@grayco-cs.com';
const DB = { users: [{ id: 'u1', name: 'Pat Demo', email: ME, role: 'Project Manager', active: true }],
  projects: [{ id: 'PA', name: 'Alder House', autoPO: 'T501', pm: 'Pat Demo', status: 'active', address: '1 Demo St' }, { id: 'PK', name: 'Birch Laundry', autoPO: 'T502', pm: 'Pat Demo', status: 'active', address: '2 Demo St' }, { id: 'PO', name: 'Cedar Office', autoPO: 'T503', pm: 'Olly Other', status: 'active' }],
  gc_expense_approvals: [{ expId: 'E1', jobId: 'PA', pm: 'Pat Demo', amount: 63.09, payee: 'DEMO HARDWARE', desc: 'Materials', matched: true, status: 'pending_pm', enteredAt: at }, { expId: 'E2', jobId: '', pm: 'Pat Demo', amount: 12, payee: 'DEMO FUEL', desc: 'Fuel', status: 'pending_pm', enteredAt: at }],
  gc_sub_approvals: [{ id: 'S1', pid: 'PK', sub: 'Demo Drywall', amt: 900, pmName: 'Pat Demo', status: 'pending_pm', createdAt: at }], payrollRuns: [] };
globalThis.fetch = async (u) => { u = decodeURIComponent(String(u)); const ks = Object.keys(DB).filter(k => new RegExp('[(,."]' + k + '["),&]|eq\\.' + k + '(&|$)').test(u)); const j = ks.map(k => ({ key: k, value: DB[k], updated_at: at })); return { ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) }; };
const got = await require(path.join(B, 'netlify/functions/_lib/auto-digest.js')).collect(Date.now()), I = require(path.join(B, 'netlify/functions/_lib/apprinbox.js'));
const mine = ((got.box || got.boxes || got)[ME]) || [], toCard = I.toCard || (I._t && I._t.toCard), CARDS = mine.map(x => toCard(x, Date.now(), 'pm')), by = k => CARDS.find(c => c.key === k) || {};
ok(/Alder House/.test(by('exp:E1').sub || '') && /T501/.test(by('exp:E1').sub || ''), '1 the expense card says which job it is on (name + PO)', by('exp:E1'));
ok(/no job yet/i.test(by('exp:E2').sub || ''), '2 an expense with no job says so', by('exp:E2').sub);
ok(/Birch Laundry/.test(by('sub:S1').sub || ''), '3 a sub invoice card says the job too, not the PM\'s name', by('sub:S1').sub);
ok(by('exp:E1').pid === 'PA' && by('sub:S1').pid === 'PK', '4 the cards carry their job for "only this job"', CARDS.map(c => [c.key, c.pid]));

/* the page: the real apprinbox.js + the real job-setting code of index.html */
const html = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), a = html.indexOf('window._gcSetExpenseJob = function'), setJob = html.slice(a, html.indexOf('// PM (or admin) approves an expense', a));
const f = html.indexOf('function approvals(pid){'), appr = html.slice(f, html.indexOf('\nfunction ', f + 10)), tail = fs.readFileSync(path.join(B, 'tools/pmfield2_tail.js'), 'utf8');
ok(tail.includes(appr), '5 the job page\'s copy in tools/ is the same');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), errs = []; p.on('pageerror', e => errs.push(e.message)); let dlg = 0; p.on('dialog', d => { dlg++; d.dismiss(); });
const CALLS = [];
await p.route('**/*', r => { const u = r.request().url(); if (/x\.html/.test(u)) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"></body>' });
  if (/functions/.test(u)) { const q = JSON.parse(r.request().postData() || '{}'); CALLS.push(q); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(q.op === 'list' ? { ok: true, role: 'pm', roleLabel: 'Project Manager', cards: CARDS, counts: {} } : { ok: true }) }); } return r.fulfill({ status: 404, body: '' }); });
await p.goto('https://crm.local/x.html');
await p.evaluate(({ db, setJob, appr }) => { window._crm = { users: db.users, projects: db.projects.slice(0, 2), expenses: [{ id: 'E1', pid: 'PA', amt: 63.09 }] }; localStorage.setItem('gc_expense_approvals', JSON.stringify(db.gc_expense_approvals)); window.__sync = 0; window._gcApplySync = (k, v) => { window.__sync++; window._crm[k] = v; };
  (0, eval)('(function(){function loadQ(){return JSON.parse(localStorage.getItem("gc_expense_approvals")||"[]");}function saveQ(q){localStorage.setItem("gc_expense_approvals",JSON.stringify(q));}' + setJob + '})();');
  (0, eval)('(function(){var W=window,D=document,API={};function warn(){}function toast(){}function s(v){return v==null?"":String(v);}function proj(i){return window._crm.projects.filter(function(x){return x.id===i;})[0];}' + appr + ';window.__appr=approvals;})();'); }, { db: DB, setJob, appr });
await p.addScriptTag({ content: fs.readFileSync(path.join(B, 'apprinbox.js'), 'utf8') });
const seen = () => p.evaluate(() => [...document.querySelectorAll('#gc-inbox .ib-c')].map(x => x.getAttribute('data-k'))), shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n) }); };
/* exactly what the PM did: in the Birch job → Approvals */
await p.evaluate(() => window.__appr('PK')); await p.waitForTimeout(500);
ok(JSON.stringify(await seen()) === '["sub:S1"]' && /Only this job/.test(await p.evaluate(() => document.getElementById('gc-inbox').innerText)), '6 Approvals from a job shows only that job\'s cards', await seen());
await p.evaluate(() => { const x = document.querySelector('[data-ib-alljobs]'); if (x) x.click(); }); await p.waitForTimeout(200);
ok((await seen()).length === 3, '7 "Show every job" shows the rest', await seen()); await shot('expjob_card.png');
const has = await p.evaluate(() => { const x = document.querySelector('.ib-c[data-k="exp:E1"] [data-ib-move]'); if (x) x.click(); return !!x; }); await p.waitForTimeout(300);
ok(has, '8 the expense card has "Wrong job?"');
if (has) {
  await shot('expjob_pick.png');
  ok(await p.evaluate(() => { const o = [...document.querySelectorAll('#gc-inbox [data-ib-mjob] option')].map(x => x.textContent).join('|'); return /Birch Laundry/.test(o) && /T502/.test(o); }), '9 the list has their jobs with the PO');
  await p.selectOption('#gc-inbox [data-ib-mjob]', 'PK'); await p.click('#gc-inbox [data-ib-mgo]'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({ e: window._crm.expenses[0], q: JSON.parse(localStorage.getItem('gc_expense_approvals'))[0], t: (document.querySelector('.ib-c[data-k="exp:E1"]') || {}).innerText || '', toast: (document.getElementById('gc-inbox-toast') || {}).innerText }));
  ok(r.e.pid === 'PK' && r.q.jobId === 'PK' && r.q.matched === true && r.q.pm === 'Pat Demo', '10 moved to the right job: the expense and its approval', r);
  ok(Date.parse(r.q.updatedAt) > Date.now() - 6e4 && Date.parse(r.e.updatedAt) > Date.now() - 6e4, '11 both are stamped, so an older copy cannot put it back', r);
  ok(r.q.status === 'pending_pm' && /Birch Laundry/.test(r.t) && !/Alder/.test(r.t), '12 the card shows the new job and still waits for the approval', r); await shot('expjob_after.png');
}
await p.evaluate(() => { window._crm.projects.push({ id: 'PZ', name: 'Dogwood Deck', status: 'active' }); window.__appr('PZ'); }); await p.waitForTimeout(400);
ok(/Nothing waiting on this job/.test(await p.evaluate(() => document.getElementById('gc-inbox').innerText)), '13 a job with nothing says so');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && !errs.length && !dlg, '14 no sideways scroll, page error or pop-up', { errs, dlg });
await b.close(); console.log('EXPJOB ' + (bad ? bad + ' FAILED' : 'all passed')); process.exit(bad ? 1 : 0);
