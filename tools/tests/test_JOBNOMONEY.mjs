// test_JOBNOMONEY.mjs <build-dir> [shot-dir] — owner rule: Assistant PMs, superintendents and field people see no money, by role. A made-up job with EVERY
// money field filled in (each with a number of its own), and invoices, change orders, estimates, bills, expenses, receipts, orders, a claim …:
// on a computer the job list, the job page, each of its tabs, ⋯ More and Edit Project; on a phone the home, the job page, ➕ More, Edit job info and
// the full job page. Nothing on the screen (words, boxes to type in, hints) may be one of these numbers, an amount, or a margin / commission / profit /
// retainage / markup with a number. Not money: progress (34 %), "Data 42 %", what a sub bid (owner 12/21: they may see sub bids).
// The first job has the person himself as its PM (then the job page used to add Expected margin, Profit and Margin). LIST=1 prints everything found. ONLY=apm|super|field  AT=desk|phone
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '', H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 2500))); };
const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10), PM = 'Lee Sample';
const PEOPLE = { apm: ['Andy Sample', 'Assistant PM', 'apm'], super: ['Sam Sample', 'Superintendent', 'super'], field: ['Fay Sample', 'Field Supervisor', 'field'] };
/* every money field a job can carry → its own number */
const JOB = { contract: 48765, contractAmount: 48765, estValue: 46464, bidAmount: 47474, expectedMargin: 37.5, margin: 36.5, retainagePct: 7.5, retainage: 3657, deductible: 2611, commissionRate: 8.25, bonus: 1433, deposit: 9753, budget: 41414, costPerSqft: 187, profit: 17171, rcv: 52525, acv: 45454, target_value: 43434, overhead: 13131, fee: 1919, revenue: 49494 };
const OTHER = { inv: 12345, paid: 4567, co: 2345, est: 33333, estp: 4321, exp: 5432, bill: 8642, po: 6873, rcpt: 987, sel: 6161, pay: 7531 }, SUBBID = 7777;
const NUM = [...new Set(Object.values(JOB).concat(Object.values(OTHER)))].filter(v => v > 100), PCT = [37.5, 36.5, 7.5, 8.25];
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
function seed(k){
  const [name, role, prof] = PEOPLE[k], E = k + '.sample@example.test'; H.resetCloud(); H.ACCOUNTS[E] = { id: 'u-' + k, name, role: 'staff' }; H.SS.staff[E] = { profile: prof };
  H.cset('users', [{ id: 'u-' + k, name, email: E, role, active: true, payType: 'salary' }, { id: 'u-p', name: PM, email: 'lee.sample@example.test', role: 'Project Manager', active: true, payType: 'salary' }]);
  H.cset('projects', [Object.assign({ id: 'P1', autoPO: 'R101', po: 'R101', name: 'Mock Kitchen One', client: 'Avery Sample', phone: '9015550101', address: '1 Mock St, Memphis, TN', type: 'Residential Reno', pm: name, notes: 'Contract 48765 agreed at $48,765.', apm: name, assistantPm: name, superintendent: name, status: 'active', contractStatus: 'signed', contractSignedAt: iso(20), pct: 34, progress: 34, drawSchedule: '50/50', depositPaid: true, startDate: day(10), endDate: day(-30),
    selections: [{ id: 'SE1', category: 'Tile', name: 'Mock tile', allowance: OTHER.sel, price: OTHER.sel, status: 'chosen' }], allowances: [{ name: 'Tile', amount: OTHER.sel }], subs: [{ id: 'r1', subId: 'S1', name: 'Mock Drywall', trade: 'Drywall', status: 'Awarded', bid: SUBBID, amount: SUBBID }], createdAt: iso(30), updatedAt: iso(1) }, JOB),
    Object.assign({ id: 'P2', autoPO: 'R102', po: 'R102', name: 'Mock Roof Two', client: 'Blake Sample', phone: '9015550102', address: '2 Mock St, Memphis, TN', type: 'Insurance Claim', claimNumber: 'CLM-MOCK-2', insCarrier: 'Mock Mutual', pm: PM, apm: name, assistantPm: name, superintendent: name, status: 'active', contractStatus: 'signed', pct: 34, createdAt: iso(30), updatedAt: iso(1) }, JOB)]);
  const two = f => ['P1', 'P2'].map(f), INV = two((p, i) => ({ id: 'I' + i, pid: p, type: 'client', num: 'INV-' + i, amount: OTHER.inv, amt: OTHER.inv, total: OTHER.inv, paidAmt: OTHER.paid, status: 'sent', date: day(8), sentDate: day(8), due: day(-20), desc: 'Draw 1' })).concat(two((p, i) => ({ id: 'B' + i, pid: p, type: 'sub', sub: 'Mock Drywall', amt: OTHER.bill, amount: OTHER.bill, status: 'approved', date: day(5), desc: 'Drywall bill' })));
  H.cset('invs', INV); H.cset('invoices', INV); const CO = two((p, i) => ({ id: 'CO' + i, pid: p, num: 1, amt: OTHER.co, amount: OTHER.co, status: 'approved', desc: 'Add closet', date: day(6) })); H.cset('cos', CO); H.cset('changeOrders', CO);
  H.cset('estimates', two((p, i) => ({ id: 'E' + i, projectId: p, pid: p, num: 'E-' + i, name: 'Mock estimate', total: OTHER.est, totalCharge: OTHER.est, status: 'approved', items: [{ desc: 'Drywall', qty: 10, price: OTHER.estp, total: OTHER.est }] })));
  H.cset('expenses', two((p, i) => ({ id: 'X' + i, pid: p, vendor: 'Mock Lumber', amt: OTHER.exp, amount: OTHER.exp, date: day(4), cat: 'Materials', category: 'Materials', desc: 'Lumber', autoFiledByPo: 'R101', matchedAt: iso(3) })));
  H.cset('projectPayments', two((p, i) => ({ id: 'PP' + i, pid: p, amount: OTHER.pay, date: day(7), method: 'check' }))); H.cset('gc_supplier_pos', two((p, i) => ({ id: 'PO' + i, pid: p, vendor: 'Mock Lumber', num: 'R101-1', total: OTHER.po, amount: OTHER.po, status: 'sent', at: iso(4), items: [{ desc: 'Studs', qty: 10, price: OTHER.po, total: OTHER.po }] })));
  H.cset('projectDocs', two((p, i) => ({ id: 'D' + i, pid: p, name: 'Receipt Mock Lumber $' + OTHER.rcpt + '.pdf', title: 'Receipt', cat: 'Receipts', amount: OTHER.rcpt, uploaded: day(3) })).concat(two((p, i) => ({ id: 'DP' + i, pid: p, name: 'Floor plan A1.pdf', cat: 'Plans/Drawings', uploaded: day(3) }))));
  H.cset('subs', [{ id: 'S1', name: 'Mock Drywall', company: 'Mock Drywall', trade: 'Drywall', isSub: true, active: true }]); H.cset('gc_commission_paid', { P1: { pm: PM, amount: 1433, payDate: day(1) } });
  ['leads', 'vendors', 'customers', 'schedule', 'punch', 'timesheets', 'gc_office_tasks'].forEach(x => H.cset(x, [])); H.cset('gc_automation_pause', { on: false }); return E;
}
/* everything somebody can read on the screen now: words, what stands in a box, hints */
const read = A => A.ev(([NUM, PCT]) => {
  const out = [], v = e => { if (!e || !e.getClientRects().length) return false; const c = getComputedStyle(e); return c.visibility !== 'hidden' && c.opacity !== '0'; }, near = e => { let p = e, t = ''; for (let i = 0; p && i < 5 && t.length < 25; i++, p = p.parentElement) t = (p.innerText || '').replace(/\s+/g, ' ').trim(); return t.slice(0, 110); };
  const hit = t => { const x = String(t), y = x.replace(/,/g, ''); if (NUM.some(k => new RegExp('(^|[^\\d.])' + k + '(\\.\\d+)?($|[^\\d])').test(y))) return 'number'; if (PCT.some(k => new RegExp('(^|[^\\d.])' + String(k).replace('.', '\\.') + '($|[^\\d])').test(y))) return 'percent'; if (/\$\s?-?\d/.test(x)) return '$'; return ''; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { const e = t.parentElement; if (!e || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(e.tagName) || !v(e)) continue; const s = t.nodeValue.trim(); if (!s) continue; const h = hit(s); if (h) out.push([h, s.slice(0, 60), near(e)]);
    else if (/\d\s*%/.test(s) || /^\s*%/.test(s)) { const c = near(e); if (/margin|profit|commission|retain|markup|mark-up|overhead|deposit|spent|budget|left|paid|collected|billed|cost/i.test(c)) out.push(['%', s.slice(0, 60), c]); } }
  for (const e of document.querySelectorAll('input,textarea,select')) { if (!v(e) || e.type === 'hidden' || e.type === 'password') continue; const s = e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text : e.value; const h = s && hit(s); if (h) out.push(['box ' + h, String(s).slice(0, 40), near(e.parentElement)]); }
  for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) { if (!v(e)) continue; for (const a of ['title', 'aria-label', 'placeholder']) { const h = hit(e.getAttribute(a) || ''); if (h) out.push([a + ' ' + h, e.getAttribute(a).slice(0, 80), near(e)]); } }
  const lab = [...document.querySelectorAll('div,span,label,b,small,td,th,button')].filter(e => !e.children.length && v(e) && /^\W*(expected margin|margin|profit|commission|retainage|deposit|budget|markup|contract)\b/i.test(e.textContent) && e.textContent.length < 40).map(e => e.textContent.trim());
  return { out, lab: [...new Set(lab)] };
}, [NUM, PCT]);
const FOUND = {}, add = (who, where, r) => { for (const x of r.out) { if (/^\$0\.00$/.test(x[1]) && /awarded|bids/i.test(x[2])) continue; if (String(SUBBID) === x[1].replace(/[^\d]/g, '') || /Mock Drywall.{0,40}\$?7,?777/.test(x[2])) continue; const key = x[0] + ' | ' + x[1] + ' | ' + x[2]; ((FOUND[who] = FOUND[who] || {})[key] = FOUND[who][key] || []).push(where); } };
for (const k of Object.keys(PEOPLE)) for (const at of ['desk', 'phone']) {
  if ((process.env.ONLY && process.env.ONLY !== k) || (process.env.AT && process.env.AT !== at)) continue;
  const E = seed(k), who = PEOPLE[k][1] + (at === 'phone' ? ' on a phone' : ' on a computer'), LAB = {}; let list = '', page = '';
  const A = await H.computer(k + at, { build: BUILD, mobile: at === 'phone', init: [NOWRONG, () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }), P = A.page();
  await H.signIn(A, E, 60000); await H.waitFor(A, () => !!(window._setView && window._openJobDetail && window._gcNoCustMoney && window._crm && (window._crm.projects || []).length > 1 && (window._crm.users || []).length), null, 120000); await H.sleep(7000);
  const see = async w => { const r = await read(A); add(who, w, r); if (r.lab.length) LAB[w] = r.lab; if (OUT) await P.screenshot({ path: path.join(OUT, k + '_' + at + '_' + w.replace(/\W+/g, '_') + '.jpg'), type: 'jpeg', quality: 55, scale: 'css', timeout: 15000 }).catch(() => 0); return P.evaluate(() => document.body.innerText); };
  const press = re => A.ev(re => { const b = [...document.querySelectorAll('button,a,[role=button]')].find(e => new RegExp(re, 'i').test((e.innerText || '').replace(/\s+/g, ' ').trim()) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }, re);
  const deskJob = async id => { await A.ev(id => window._openJobDetail(window._crm.projects.find(x => x.id === id)), id); await H.waitFor(A, () => [...document.querySelectorAll('main button')].some(b => /←\s*All Projects/.test(b.textContent)), null, 15000).catch(() => 0); await H.sleep(4500); };
  const tabs = async tag => { const L = await A.ev(() => { const o = [...document.querySelectorAll('main button')].find(b => /^\W*overview$/i.test(b.innerText.trim())); return o ? [...o.parentElement.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.innerText.trim()) : []; });
    for (const t of L) { await A.ev(t => { const o = [...document.querySelectorAll('main button')].find(b => /^\W*overview$/i.test(b.innerText.trim())), b = o && [...o.parentElement.querySelectorAll('button')].find(x => x.innerText.trim() === t); if (b) b.click(); }, t); await H.sleep(2500); await see(tag + ' tab ' + t); await A.ev(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); } return L; };
  if (at === 'desk') {
    await see('dashboard'); await A.ev(() => window._setView('projects')); await H.sleep(5000); list = await see('job list');
    for (const id of ['P1', 'P2']) { await deskJob(id); page += await see('job page ' + id); await tabs(id); }
    await deskJob('P1'); if (await press('Edit Project')) { await H.sleep(3000); await see('Edit Project'); }
  } else {
    list = await see('home'); await A.ev(() => window._gcJobDashboard('P1')); await H.sleep(5000); page = await see('job page');
    if (await press('More for this job')) { await H.sleep(4000); await see('job page more'); }
    await A.ev(() => window._gcJobDashboard('P2')); await H.sleep(5000); await see('claim job page'); if (await press('Edit job info|^\\W*Job info$')) { await H.sleep(3000); await see('Edit job info'); }
    await A.ev(() => { document.querySelectorAll('._gcSheetOv,.gc-fs-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await H.sleep(3000); if (await press('Open the full job page')) { await H.sleep(6000); await see('full job page'); await tabs('full'); }
  }
  const F = FOUND[who] || {}; ok(who + ': the job is there to look at', /Mock Kitchen One/.test(list) && /Mock Kitchen One/.test(page));
  ok(who + ': no amount, margin, commission or price of the job anywhere', !Object.keys(F).length, Object.entries(F).slice(0, 12).map(x => x[0] + '  @ ' + x[1][0]));
  const mg = Object.entries(LAB).filter(x => x[1].some(l => /expected margin/i.test(l))).map(x => x[0]); ok(who + ': no "Expected margin" box', !mg.length, mg);
  if (process.env.LIST) { Object.entries(F).forEach(x => console.log('   ' + x[0] + '   @ ' + [...new Set(x[1])].join(', '))); console.log('   words: ' + JSON.stringify(LAB)); }
  ok(who + ': no page error', !A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError|Script error/i.test(e)).length, A.errs.slice(0, 3)); await A.close();
}
console.log('JOBNOMONEY: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
