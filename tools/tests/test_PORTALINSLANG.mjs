/* test_PORTALINSLANG.mjs <repo> — an insurance customer and a general contractor open the portal on a phone in another language (made-up people).
   Found 12/28: every word on their Payments, Documents and claim cards stayed English; and an insurance customer whose deductible nobody has
   typed in yet read "Your deductible $0.00".
     1 insurance customer, English: "Your deductible" asks for it (never $0.00); once it is typed in on the job, the amount shows
     2 insurance customer and 3 general contractor, in each of the six languages: the main words of every tab are translated, nothing runs off
       the side, no page error
   Exit 1 on any failure. */
import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.'), LANGS = (process.argv[3] || 'es,ar,zh,ja,vi,ko').split(',');
const W = await import(pathToFileURL(REPO + '/tools/tests/custportal_world.mjs').href), S = W.S;
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.fullClock(); W.setDay(); W.seedSample({ crmDocs: false, photos: 6 }); W.newOnly(false);
const job = o => { W.put('projects', W.get('projects').map(p => p.id === S.pid ? Object.assign({}, p, o) : p)); W.resetCaches(); };
job({ isInsurance: true, jobType: 'insurance', type: 'Insurance', insCarrier: 'Sample Mutual Insurance', claimNumber: 'CL-778812', dateOfLoss: '2026-09-20', adjusterName: 'Ada Juster', adjusterPhone: '901-555-0133', portalShowAdjuster: true });
const C = { id: 'CUGC', name: 'Hilltop Offices LLC', company: 'Hilltop Offices LLC', contact: 'Carl Commercial', firstName: 'Carl', email: 'carl@hilltop.test', phone: '901-555-0166', type: 'gc' };
W.put('customers', W.get('customers').concat([C]));
W.put('projects', W.get('projects').concat([{ id: 'K1', name: 'Hilltop suite 300 build-out', client: C.name, customerId: C.id, clientEmail: C.email, clientPhone: C.phone, address: '300 Hilltop Rd, Memphis TN', pm: S.pm.name, status: 'active', created: '2026-10-01', type: 'Commercial', portalStyle: 'gc', autoPO: 'H301', startDate: '2026-11-04', contract: 98000 }]));
W.TABLES.gc_portal.push({ token: W.tok(), project_id: 'K1', revoked: false, created_at: '2026-10-02T12:00:00Z' });
(W.TABLES.gc_lead_inbox_kv = W.TABLES.gc_lead_inbox_kv || []).push({ key: 'gc_gcp_jobs', updated_at: '2026-10-30T00:00:00Z', value: JSON.stringify({ K1: { payapps: [{ id: 'PA1', number: 1, period: 'Oct 2026', amount: 21600, retainage: 2400, retainagePct: 10, status: 'sent', sentAt: '2026-10-30T15:00:00Z', source: 'aia' }], cos: [], rfis: [], seq: {}, log: [] } }) });
W.resetCaches();
const srv = await W.startServer(), b = await W.launch(), errs = [];
const open = async (who, word) => {
  const ctx = await W.context(b, 'phone', { clock: true }), p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await p.goto(srv.ORIGIN + '/'); await p.waitForSelector('#siEmail'); await p.fill('#siEmail', who); await p.fill('#siPw', word); await p.click('#siLogin'); await p.waitForSelector('#siCode'); await p.fill('#siCode', W.lastCode()); await p.click('#siVerify');
  await p.waitForSelector('#spNew'); await sleep(250); await p.fill('#spNew', 'Birch-Lane-9'); await p.fill('#spNew2', 'Birch-Lane-9'); await p.click('#spSave'); await p.waitForSelector('#tabs button[data-tab="pay"]', { state: 'visible', timeout: 25000 }); await sleep(1500); return p;
};
const tab = async (p, k) => { const t = await p.$('#tabs button[data-tab="' + k + '"]'); if (!t || !(await t.isVisible())) return false; await t.click(); await sleep(900); return true; };
const WORDS = { ins: ['What you owe', 'Your deductible', 'Paid by you', 'Your balance', 'How to pay your part', 'Insurance checks', 'Payments made', 'Your insurance papers', 'Claim number', 'You are here', 'What you do', 'What GrayCo does', 'Step by step', 'Questions & answers', 'Work scheduled'],
  gc: ['Pay applications', 'Retainage held', 'Waiting for your approval', 'Contract & payments', 'Contract to date', 'Request a change order'] };
const walk = async (p, who, l) => {
  await p.evaluate(x => window.GCI18N.set(x), l); await sleep(500); const left = [], wide = [];
  for (const k of ['home', 'docs', 'pay']) { if (!await tab(p, k)) continue; const r = await p.evaluate(() => ({ t: document.getElementById('main').innerText.split('\n').map(x => x.trim()), w: document.documentElement.scrollWidth - innerWidth })); WORDS[who].forEach(x => { if (r.t.some(y => y.replace(/^[^A-Za-z]+/, '').toLowerCase() === x.toLowerCase())) left.push(k + ': ' + x); }); if (r.w > 1) wide.push(k + ' +' + r.w); }
  ok(!left.length, (who === 'ins' ? '2 insurance customer' : '3 general contractor') + ' in ' + l + ': the main words are translated', left); if (wide.length) ok(false, '… nothing runs off the side in ' + l, wide);
};
try {
  const p = await open(S.customer.email, 'Sample'); await tab(p, 'pay'); let t = await p.$eval('#insOwe', e => e.innerText);
  ok(!/Your deductible\s*\$0/.test(t) && /We need this/.test(t) && /do not have your deductible yet/.test(t), '1 no deductible typed in yet: the page asks for it, never "$0.00"', t.slice(0, 300));
  job({ deductible: 2500 }); await p.reload(); await p.waitForSelector('#tabs button[data-tab="pay"]', { state: 'visible' }); await sleep(1500); await tab(p, 'pay'); t = await p.$eval('#insOwe', e => e.innerText);
  ok(/Your deductible\s*\$2,500\.00/.test(t) && !/do not have your deductible/.test(t), '1 once it is on the job, the amount shows', t.slice(0, 300));
  for (const l of LANGS) await walk(p, 'ins', l);
  const q = await open(C.email, 'Carl'); for (const l of LANGS) await walk(q, 'gc', l);
  ok(!errs.length, '4 no page errors', errs);
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + String(e.stack || e).slice(0, 500)); }
await b.close(); srv.close(); console.log('PORTALINSLANG ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
