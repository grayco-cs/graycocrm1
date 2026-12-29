/* test_QUICKOPEN_fn (12/28): a person opens the CRM in a company with 600 jobs, 4,000 schedule rows, 250 draft invoices. The phone's Home asks for "the schedule people see" once per job; the drafts go on the
   "to approve" list. Neither may freeze the screen, and what is shown must be the same as before. No browser. node tools/tests/test_QUICKOPEN_fn.mjs <repo or folder with index.html> */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const html = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); };
const cut = (a, b) => { const i = html.indexOf(a); if (i < 0) throw new Error('not found: ' + a); const j = html.indexOf(b, i); return html.slice(i, j + b.length); };

/* 1 · the schedule for the picked company */
const anchor = html.indexOf('through _gcSchedVisible (the Dashboard cards'), i0 = html.indexOf('(function wrapSched(){', anchor), wrap = html.slice(i0, html.indexOf('})();', i0) + 5);
const projects = [], schedule = []; let reads = 0;
for (let i = 0; i < 600; i++) { const p = { companyId: i % 5 === 0 ? 'mitigation' : 'construction', name: 'Job ' + i }; Object.defineProperty(p, 'id', { enumerable: true, get() { reads++; return 'P' + i; } }); projects.push(p); }
for (let i = 0; i < 4000; i++) schedule.push(i % 50 === 0 ? { id: 'S' + i, title: 'office', scope: i % 100 ? 'personal' : '' } : { id: 'S' + i, pid: 'P' + (i % 610), title: 'work' });
const st = { f: 'construction' }, W = { _crm: { projects, schedule }, _gcSchedVisible: l => l };
const C = { filter: () => st.f, part: () => false, mine: () => ['construction', 'mitigation', 'environmental'], viewer: () => ({ email: 'pm@example.com' }), jobById: id => { const l = projects.filter(Boolean); for (let i = 0; i < l.length; i++) if (l[i].id === String(id)) return l[i]; return null; }, passJob: p => st.f === 'all' || p.companyId === st.f };
const inF = co => st.f === 'all' || co === st.f;
vm.runInNewContext(wrap, { W, C, inF, setTimeout, Date, Array, Object, WeakMap, s: v => v == null ? '' : String(v) });
const want = f => schedule.filter(x => { if (x.pid) { const n = +x.pid.slice(1); return n < 600 ? (n % 5 === 0 ? 'mitigation' : 'construction') === f : f === 'construction'; } return x.scope === 'personal' || f === 'construction'; }).map(x => x.id).join();
const t0 = process.cpuUsage().user; reads = 0; let last = null; for (let i = 0; i < 60; i++) last = W._gcSchedVisible(schedule); const ms = (process.cpuUsage().user - t0) / 1000;
ok(last.map(x => x.id).join() === want('construction'), 'Construction picked: the same rows show as the rule says', last.length);
ok(reads < 5000, 'Home asks 60 times: the job list is not searched for every row again', { reads, ms: Math.round(ms) });
ok(W._gcSchedVisible(schedule) === last, 'the same question gives the same list (the field app keeps its index)');
st.f = 'mitigation'; ok(W._gcSchedVisible(schedule).map(x => x.id).join() === want('mitigation'), 'another company picked: its rows at once');
st.f = 'construction'; W._crm.projects = projects.map((p, i) => i === 1 ? { id: 'P1', companyId: 'mitigation' } : p); projects[1] = W._crm.projects[1];
ok(!W._gcSchedVisible(schedule).some(x => x.pid === 'P1'), 'a job moved to another company leaves the list at once');
st.f = 'all'; ok(W._gcSchedVisible(schedule) === schedule, 'All companies: the whole list, as before');

/* 2 · the drafts */
const src = cut('  window._gcQueueInvoiceApproval = function(inv){', '  setInterval(scanNewDrafts, 60000);').replace(/setTimeout\([^;]*;|setInterval\([^;]*;/g, '');
const pre = html.includes('var _qBatch = null;') ? 'var _qBatch=null;' : '';
const store = {}; let writes = 0, sent = 0; const invoices = []; for (let i = 0; i < 250; i++) invoices.push({ id: 'I' + i, pid: 'P1', type: i % 10 === 9 ? 'sub' : 'client', status: i % 2 ? 'sent' : 'draft', amt: 100 + i });
invoices[0]._approvedBy = 'x';
const win = { _crm: { invoices }, _gcApplySync() {}, _supaUpsert() { sent++; } }, ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); writes++; } };
const scan = vm.runInNewContext('(function(){var DAY_MS=864e5;' + pre + src + ';return scanNewDrafts;})()', { window: win, localStorage: ls, JSON, Date, Object, parseFloat, console });
scan(); const q = JSON.parse(store.gc_invoice_approvals), drafts = invoices.filter(x => x.type === 'client' && x.status === 'draft' && !x._approvedBy);
ok(q.length === drafts.length && drafts.every(d => q.filter(a => a.invId === d.id && a.status === 'pending' && a.amt === d.amt).length === 1), 'every draft is on the "to approve" list, once', [q.length, drafts.length]);
ok(q[0].invId === drafts[drafts.length - 1].id, 'in the same order as before', q[0]);
ok(writes === 1 && sent === 1, 'the list is saved and sent once, not once per draft', { writes, sent });
scan(); ok(writes === 1, 'a second look saves nothing'); win._gcQueueInvoiceApproval({ id: 'NEW', pid: 'P2', amt: 5 }); ok(writes === 2 && JSON.parse(store.gc_invoice_approvals)[0].invId === 'NEW', 'a draft a person makes now goes on the list at once');
console.log(`\nQUICKOPEN ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
