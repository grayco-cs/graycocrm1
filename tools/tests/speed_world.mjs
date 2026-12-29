// speed_world.mjs — a made-up company as big as a real one (n28 speed walk): 1,500 customers, 600 jobs, 1,200 customer invoices, 300 sub bills,
// 4,000 schedule entries, 800 subs and vendors, 3,000 to-dos, 500 leads, 900 documents. Made-up people only; the same rows every time.
export function seedBig(H, who){
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const NOW = Date.now(), ago = d => new Date(NOW - d * 864e5).toISOString(), day = d => new Date(NOW - d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const PMS = ['Demo Estimator', 'Riley Demo', 'Pat Demo'], KIND = ['Kitchen', 'Roof', 'Bath', 'Siding', 'Water loss', 'Deck'], TR = ['Framing', 'Drywall', 'Paint', 'Tile', 'Roofing', 'Electrical', 'Plumbing'];
  const n = k => String(k).padStart(4, '0');
  const customers = [], projects = [], invs = [], schedule = [], subs = [], vendors = [], todo = [], leads = [], docs = [], exps = [], sa = [];
  for (let i = 0; i < 1500; i++) customers.push({ id: 'C' + i, name: 'Sample Customer ' + i, phone: '901555' + n(i), email: 'c' + i + '@example.test', address: (100 + i) + ' Demo St, Memphis, TN', createdAt: ago(400 - i % 380), updatedAt: ago(20) });
  for (let i = 0; i < 600; i++) projects.push({ id: 'P' + i, po: 'PO-' + (5000 + i), autoPO: String.fromCharCode(65 + i % 26) + String(100 + Math.floor(i / 26)), name: 'Demo Job ' + i + ' ' + KIND[i % 6], client: 'Sample Customer ' + i, customerId: 'C' + i, address: (100 + i) + ' Demo St, Memphis, TN', phone: '901555' + n(i), type: ['Residential Reno', 'Commercial Reno'][i % 2],
    pm: i < 40 ? 'Demo Estimator' : PMS[i % 3], superintendent: i % 4 ? '' : 'Sam Demo Super', status: i < 60 ? 'Active' : ['Active', 'Complete', 'Closed', 'On Hold', 'Complete', 'Closed'][i % 6], stage: 'Rough-in', contract: 5000 + i * 37, contractSigned: true, pct: (i * 7) % 100, createdAt: ago(300 - i % 290), updatedAt: ago(15), notes: 'Made-up notes for job ' + i,
    subs: i % 3 ? [] : [{ name: 'Made-up Sub ' + (i % 400) + ' LLC', subId: 'S' + (i % 400), trade: TR[i % 7], status: 'Awarded', agreementAmt: 2000 }], activity: [{ id: 'A' + i, at: ago(15), by: 'Demo Estimator', text: 'Made-up activity ' + i }] });
  for (let i = 0; i < 1200; i++) { const paid = i % 4 !== 0, amt = 500 + (i % 97) * 11; invs.push({ id: 'CI' + i, type: 'client', pid: 'P' + (i % 600), num: 'INV-' + (2000 + i), amt, client: 'Sample Customer ' + (i % 600), status: paid ? 'paid' : 'overdue', paid: paid || undefined, paidDate: paid ? day(5 + i % 60) : undefined, date: day(30 + i % 200), dueDate: day(i % 200), desc: 'Draw ' + (1 + i % 4), updatedAt: ago(12) }); }
  for (let i = 0; i < 300; i++) { const pend = i < 60, pid = 'P' + ((i * 7) % 600), sn = 'Made-up Sub ' + (i % 400) + ' LLC';
    invs.push({ id: 'SI' + i, type: 'sub', pid, sub: sn, subId: 'S' + (i % 400), invNum: String(80000 + i), amt: 400 + i * 3, desc: 'Made-up bill ' + i, status: pend ? 'received' : (i % 2 ? 'paid' : 'approved'), approved: !pend, date: day(10 + (i % 30)), updatedAt: ago(10) });
    if (pend) sa.push({ invId: 'SI' + i, id: 'SI' + i, pid, sub: sn, amt: 400 + i * 3, desc: 'Made-up bill ' + i, matched: true, pmName: 'Demo Estimator', status: 'pending_pm', createdAt: NOW - 864e5 * (i % 20) }); }
  for (let i = 0; i < 4000; i++) { const p = 'P' + (i % 3 ? i % 60 : i % 600), d = day(200 - (i % 260)); schedule.push({ id: 'S' + i, pid: p, projectId: p, date: d, start: d, end: d, title: pick(['Demo', 'Drywall hang', 'Paint', 'Roof tear-off', 'Inspection', 'Cabinets']) + ' ' + i, sub: i % 3 ? '' : 'Made-up Sub ' + (i % 400) + ' LLC', createdAt: ago(210), updatedAt: ago(9) }); }
  for (let i = 0; i < 400; i++) subs.push({ id: 'S' + i, name: 'Made-up Sub ' + i + ' LLC', company: 'Made-up Sub ' + i + ' LLC', contact: 'Demo Contact ' + i, phone: '662555' + n(i), email: 's' + i + '@example.test', trade: TR[i % 7], isSub: true, w9: i % 7 !== 0, coi: i % 4 !== 0, coiExp: i % 4 ? '2027-0' + (1 + i % 9) + '-15' : '', updatedAt: ago(30) });
  for (let i = 0; i < 400; i++) vendors.push({ id: 'V' + i, name: 'Made-up Supply ' + i, phone: '870555' + n(i), trade: 'Supplier', updatedAt: ago(30) });
  for (let i = 0; i < 3000; i++) todo.push({ id: 'T' + i, text: 'Made-up to-do ' + i, done: i % 5 !== 0, createdAt: ago(1 + i % 90), assignee: PMS[i % 3], pid: 'P' + (i % 600), priority: 'normal' });
  for (let i = 0; i < 500; i++) leads.push({ id: 'L' + i, name: 'Demo lead ' + i, client: 'Lead Customer ' + i, phone: '731555' + n(i), address: i + ' Sample Ave, Memphis, TN', stage: ['New Lead', 'Contacted', 'Estimate Sent', 'Lost', 'Lost'][i % 5], type: 'Residential Reno', estimator: PMS[i % 3], createdAt: ago(i % 120), updatedAt: ago(i % 60) });
  for (let i = 0; i < 900; i++) docs.push({ id: 'D' + i, pid: 'P' + (i % 600), name: 'Demo paper ' + i + '.pdf', cat: 'Documents', url: '', at: ago(i % 200), by: 'Demo Estimator' });
  for (let i = 0; i < 1000; i++) exps.push({ id: 'EX' + i, pid: 'P' + (i % 600), amt: 100 + (i % 50) * 7, vendor: 'Made-up Supply ' + (i % 400), date: day(10 + i % 200), desc: 'Materials ' + (i % 25), type: 'material', status: 'paid', updatedAt: ago(9) });
  H.resetCloud();
  const o = { customers, projects, invoices: invs, invs, schedule, subs, vendors, gc_office_tasks: todo, leads, projectDocs: docs, expenses: exps, gc_sub_approvals: sa, punch: [], timesheets: [], estimates: [], cos: [], dailyLogs: [], projectPayments: [] };
  for (const k in o) H.cset(k, o[k]);
  const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Project Manager', active: true }, { id: 'u7', name: 'Office Demo', email: mail('u-office'), role: 'Office Manager', active: true },
    { id: 'u4', name: 'Riley Demo', role: 'Project Manager', active: true }, { id: 'u5', name: 'Pat Demo', role: 'Project Manager', active: true }, { id: 'u6', name: 'Sam Demo Super', email: mail('u-pm'), role: 'Superintendent', active: true }]);
  return { mail, bytes: Object.values(o).reduce((a, v) => a + JSON.stringify(v).length, 0) };
}
/* the phone the PMs carry */
export const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'userAgentData', undefined); })();`;
/* long tasks, and when html._fieldmode comes and goes (with the code that took it away) */
export const WATCH = `(() => { const M = window.__sw = { lt: [], fm: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) M.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { const L = DOMTokenList.prototype, R = L.remove; L.remove = function(){ if ([].indexOf.call(arguments, '_fieldmode') >= 0 && this === document.documentElement.classList && this.contains('_fieldmode')) M.fm.push([Math.round(performance.now()), 'off', String(new Error().stack).split('\\n').slice(2, 5).join(' < ').slice(0, 300)]); return R.apply(this, arguments); }; } catch (e) {}
})();`;
