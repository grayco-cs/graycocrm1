/* patch CCMATCH tests — made-up jobs, addresses, POs and photo projects only.
   node tools/tests/test_CCMATCH.mjs              → the shared matcher (photo-match-core.js), one companycam-sync run against a mock,
                                                    the webhook's Undo, the duplicate guard and the merge / unmerge (tools/ccmatch_tail.js in a VM)
   node tools/tests/test_CCMATCH.mjs --browser .  → + the offline harness (S/wN/harness_N.mjs): GrayCo Photos rows (linked + Undo,
                                                    the question, the To-Do with a picker), the guard on a new job, 🧹 Duplicate jobs, no page errors */
import { kvCond } from './lib/kvcond.mjs';
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import vm from 'vm';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
let pass = 0, fail = 0;
function ok(name, cond, extra){ if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } }
const M = require(path.join(ROOT, 'photo-match-core.js'));
const NOW = Date.parse('2026-12-01T12:00:00Z');

/* ── 1. the matcher ── */
console.log('matcher');
ok('address variants: 123 N Main St = 123 North Main Street', M.sameAddr('123 N Main St', '123 North Main Street'));
ok('…with city / ZIP', M.sameAddr('123 N Main St, Memphis, TN 38117', '123 North Main Street Memphis TN'));
ok('St vs Ave is another place', !M.sameAddr('123 Main St', '123 Main Ave'));
ok('unit 2 vs unit 3 is another place', !M.sameAddr('123 Main St Apt 2', '123 Main St Apt 3'));
ok('another city is another place', !M.sameAddr('123 Main St, Memphis', '123 Main St, Bartlett'));
ok('a house number is required', M.addr('Main Street, Memphis') === null);
['x', 'X', '', 'TBD', 'tbd - see notes', 'multiple', 'Multiple addresses', 'n/a', '0 Main St'].forEach(a => ok('placeholder "' + a + '" is never an address', M.addr(a) === null));
ok('PO in a name', M.posIn('Smith roof Q368').join() === 'Q368' && M.posIn('notes: AB-1204 materials').join() === 'AB1204');

const JOBS = [
  { id: 'J1', name: 'Henderson Kitchen', client: 'Pat Henderson', po: 'Q368', address: '1234 Oak Street, Bartlett, TN 38133', status: 'Active', createdAt: '2026-03-01T10:00:00Z' },
  { id: 'J2', name: 'Lopez Roof', client: 'Ana Lopez', po: 'R200', address: '55 N Maple Ave, Bartlett, TN 38133', status: 'bidding', createdAt: '2026-04-02T10:00:00Z' },
  { id: 'J3', name: 'Garcia Deck', client: 'Luis Garcia', po: 'D300', address: 'TBD', status: 'Active', updatedAt: '2026-11-20T10:00:00Z' },
  { id: 'J4', name: 'Birch Remodel', client: 'Kim Birch', po: 'B400', address: '40 Birch Rd, Germantown, TN', status: 'Active', ccProjectId: '9005' },
  { id: 'J5', name: 'Old Barn', client: 'Sam Old', po: 'O500', address: '12 Barn Rd, Eads, TN', status: 'completed', completionDate: '2025-06-01', createdAt: '2025-01-01' },
  { id: 'J6', name: 'Placeholder', client: 'Nobody Here', po: 'X600', address: 'x', status: 'Active' }
];
const m = (p, o) => M.match(p, JOBS, Object.assign({ now: NOW }, o || {}));
let r = m({ id: '9001', name: 'Kitchen Q368', address: { street_address_1: '999 Elsewhere Ln' } });
ok('PO exact in the name → sure… unless the addresses differ (then ask)', r.outcome === 'likely' && r.job.id === 'J1', JSON.stringify(r.outcome));
r = m({ id: '9001', name: 'Kitchen', notes: 'PO Q368 per office' });
ok('PO exact in the notes → sure, linked to J1, by PO', r.outcome === 'sure' && r.job.id === 'J1' && /PO/.test(r.by), JSON.stringify([r.outcome, r.by]));
ok('…not on a PO that only starts the same (Q3681)', m({ id: '9001', name: 'Job Q3681' }).outcome === 'none');
r = m({ id: '9002', name: 'Maple job', address: { street_address_1: '55 North Maple Avenue', city: 'Bartlett', state: 'TN', postal_code: '38133' } });
ok('address variants → sure (by address)', r.outcome === 'sure' && r.job.id === 'J2' && r.by === 'address', JSON.stringify([r.outcome, r.by]));
ok('a placeholder address never matches ("x" on J6, "TBD" on J3)', m({ id: '9003', name: 'Something', address: 'x' }).outcome === 'none' && m({ id: '9003', name: 'Thing', address: 'TBD' }).outcome === 'none');
r = m({ id: '9004', name: 'Garcia Deck', contact: { name: 'Luis Garcia' } });
ok('a recent customer + an agreeing job name → sure', r.outcome === 'sure' && r.job.id === 'J3' && /customer/.test(r.by), JSON.stringify([r.outcome, r.by]));
r = m({ id: '9015', name: 'Lopez Roof' });
ok('a loose name alone → ask', r.outcome === 'likely' && r.job.id === 'J2', r.outcome);
r = m({ id: '9006', name: 'Brand New Pool', address: { street_address_1: '77 Pine Ln', city: 'Collierville' } });
ok('no match → none (the To-Do; nothing made)', r.outcome === 'none');
r = m({ id: '9007', name: 'Birch', address: { street_address_1: '40 Birch Road', city: 'Germantown' } });
ok('a job already linked to another CompanyCam project → ask first', r.outcome === 'likely' && r.job.id === 'J4' && /already has a photo project/.test(r.why), r.why);
ok('its own project → linked (by id)', m({ id: '9005', name: 'Birch' }).outcome === 'linked');
r = m({ id: '9008', name: 'Barn', address: { street_address_1: '12 Barn Road', city: 'Eads' } });
ok('a finished job at the address → ask (a repeat customer?)', r.outcome === 'likely' && r.job.id === 'J5');
ok('"Not this job" pair is never offered', m({ id: '9002', name: 'x', address: '55 N Maple Ave, Bartlett, TN 38133' }, { no: { '9002|J2': 1 } }).outcome === 'none');
ok('source-neutral: the link record carries photoSource', M.linkRecord(M.match({ id: '1', notes: 'Q368' }, JOBS, { source: 'grayco_photos' }), { at: 'now' }).photoSource === 'grayco_photos');
ok('linkedText', M.linkedText('Henderson Kitchen', 'PO') === '📸 Linked to Henderson Kitchen (matched by PO)');
/* copies (QuickBooks re-imports) */
const COP = [{ id: 'QB_1', name: 'Ann Lee', client: 'Ann Lee', po: 'Q123', address: '5 Oak St, Memphis', status: 'Active', createdAt: '2026-01-01' },
  { id: 'QB_2', name: 'Ann Lee', client: 'Ann Lee', po: 'Q123', address: '5 Oak St, Memphis', status: 'Active', createdAt: '2026-02-01' },
  { id: 'PRJa', name: 'Ann Lee roof', client: 'Ann Lee', po: 'Q123', address: '5 Oak St, Memphis', status: 'active' }];
ok('copies of one job: the one non-copy job is linked, not all', M.match({ id: '1', name: 'Ann Q123' }, COP).job.id === 'PRJa');
ok('…only copies: the newest one', M.match({ id: '1', name: 'Ann Q123' }, COP.slice(0, 2)).job.id === 'QB_2');
/* the guard for every new CRM job */
ok('guard: same address + customer, no PO / id → only a question (separate jobs at one house happen)', M.guardNew({ id: 'n', name: 'Henderson kitchen 2', client: 'Pat Henderson', address: '1234 Oak St, Bartlett TN' }, JOBS).outcome === 'likely');
ok('guard: "Apartment fire – other buildings" next to "Apartment fire" → a question, never refused', M.guardNew({ id: 'n', name: 'Apartment fire – other buildings', client: 'Acme Apts', address: '9 Elm St, Memphis' }, [{ id: 'AF', name: 'Apartment fire', client: 'Acme Apts', address: '9 Elm St, Memphis', status: 'Active', po: 'A100' }]).outcome === 'likely');
ok('guard: the same external id (lead) → sure', M.guardNew({ id: 'n', name: 'whatever', leadId: 'L-9' }, JOBS.concat([{ id: 'JL', name: 'From lead', leadId: 'L-9', status: 'bidding' }])).job.id === 'JL');
ok('guard: the same PO typed → sure', M.guardNew({ id: 'n', name: 'Whatever', po: 'R200' }, JOBS).outcome === 'sure');
ok('guard: a repeat customer at a finished job → ask, not refused', M.guardNew({ id: 'n', name: 'Barn roof', client: 'Sam Old', address: '12 Barn Rd, Eads' }, JOBS).outcome === 'likely');
ok('guard: new work → none', M.guardNew({ id: 'n', name: 'Pool', client: 'Zed', address: '1 Pine St' }, JOBS).outcome === 'none');
const f = M.foldInto(JOBS[0], { id: 'QB_9', name: 'x', notes: 'from QB', qbCustomerId: '77' });
ok('guard: a QuickBooks record folds into the job (qbIds), never a copy', f.qbIds.indexOf('77') >= 0 && f.qbIds.indexOf('QB_9') >= 0 && /from QB/.test(f.notes));

/* ── 2. companycam-sync against a mock ── */
console.log('companycam-sync');
process.env.COMPANYCAM_TOKEN = 'X'.repeat(40); process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CC_BACKOFF_MS = '0';
const T = s => Math.floor(Date.parse(s) / 1000);
const CC = [
  { id: 8001, name: 'Kitchen', notepad: 'PO Q368', address: { street_address_1: '1234 Oak St', city: 'Bartlett', state: 'TN', postal_code: '38133' }, created_at: T('2026-03-02T00:00:00Z'), status: 'active', primary_contact: { name: 'Pat Henderson', phone_number: '9015550100' } },
  { id: 8002, name: 'Lopez Roof', address: { street_address_1: '999 Other Rd', city: 'Arlington' }, created_at: T('2026-04-03T00:00:00Z'), status: 'active', primary_contact: { name: 'A L', phone_number: '9015550101' } },
  { id: 8003, name: 'Brand New Pool', address: { street_address_1: '77 Pine Ln', city: 'Collierville' }, created_at: T('2026-05-03T00:00:00Z'), status: 'active', primary_contact: { name: 'Zed', phone_number: '9015550102' } },
  { id: 8004, name: 'Birch second', address: { street_address_1: '40 Birch Road', city: 'Germantown' }, created_at: T('2026-05-10T00:00:00Z'), status: 'active', primary_contact: { name: 'Kim', phone_number: '9015550103' } }
];
const KV = { projects: JSON.parse(JSON.stringify(JOBS.filter(j => j.id !== 'J6'))), leads: [], customers: [], users: [], gc_epoch: { epoch: 'e1' }, gc_automations: { companycam_new_jobs: { on: true } } };
global.fetch = async function(url, init){
  const u = String(url);
  const J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
  if (u.startsWith('https://api.companycam.com/v2/company')) return J({ id: 1, name: 'Demo Co' });
  if (u.startsWith('https://api.companycam.com/v2/projects')) { const pg = +(new URL(u).searchParams.get('page') || 1); return J(pg === 1 ? CC : []); }
  if (u.startsWith('https://api.companycam.com/v2/users')) return J({}, 404);
  if (u.startsWith('https://sb.test/rest/v1/gc_kv')) {
    { const c = kvCond(KV, u, init); if (c) return c; }
    if (init && init.method === 'POST') { JSON.parse(init.body).forEach(x => { KV[x.key] = x.value; }); return J([], 201); }
    const mm = /key=in\.\(([^)]*)\)/.exec(decodeURIComponent(u)); const keys = mm ? mm[1].split(',').map(x => x.replace(/"/g, '')) : [];
    return J(keys.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] })));
  }
  if (u.startsWith('https://sb.test/rest/v1/')) return J([]);
  if (u.includes('/auth/v1/user')) return J({ email: 'boss@grayco.test' });
  throw new Error('unexpected ' + u);
};
const SYNC = require(path.join(FN, 'companycam-sync.js'));
const R = await SYNC._t.run();
const P = id => KV.projects.find(p => p.id === id);
ok('run ok', R.ok, JSON.stringify(R).slice(0, 200));
ok('PO in the CompanyCam notes → J1 linked by itself', P('J1').ccProjectId === '8001');
const pl = (P('J1').photoLinks || [])[0] || {};
ok('…the reason is recorded on the job (photoSource, by, why)', pl.photoSource === 'companycam' && /PO/.test(pl.by) && /Q368/.test(pl.why) && pl.auto === true, JSON.stringify(pl));
const rev = KV.gc_cc_review || [];
const lk = rev.find(x => x.cc === '8001');
ok('…"📸 Linked to Henderson Kitchen (matched by PO…)" waits on the list with Undo', lk && lk.kind === 'linked' && /📸 Linked to Henderson Kitchen \(matched by PO/.test(lk.why) && lk.job === 'J1', JSON.stringify(lk));
const q = rev.find(x => x.cc === '8002');
ok('a loose name alone → one question, nothing linked', q && q.kind === 'link' && q.jobs[0].id === 'J2' && !P('J2').ccProjectId, JSON.stringify(q));
const nw = rev.find(x => x.cc === '8003');
/* CLOSEOUT2 (owner 12/17): with "New photo projects → PM jobs" ON, a new unmatched project with a contact becomes a Bidding job (reviewed in ✅ Approvals) */
ok('no match, the switch ON → a Bidding job (CLOSEOUT2), on the review list for its PM', KV.projects.some(p => p.id === 'PRJcc_8003' && p.status === 'bidding') && !!nw, JSON.stringify(nw));
ok('a job already linked to another project → asked, not added', rev.some(x => x.cc === '8004' && x.kind === 'link') && JSON.stringify(P('J4').ccMoreIds || []) === '[]');
/* Undo (the webhook) then the next sync */
const WH = require(path.join(FN, 'companycam-webhook.js'));
const prevFetch = global.fetch;
global.fetch = async function(url, init){ const u = String(url);
  if (u.includes('/rest/v1/gc_staff')) return { ok: true, status: 200, json: async () => [{ email: 'boss@grayco.test', role: 'admin', active: true }] };
  return prevFetch(url, init); };
const call = b => WH.handler({ httpMethod: 'POST', queryStringParameters: { proxy: 'review' }, headers: { authorization: 'Bearer t', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(b) });
const u1 = JSON.parse((await call({ cc: '8001', act: 'unlink', job: 'J1', kind: 'linked' })).body);
ok('Undo: saved (never that pair again), the "Linked" line goes', u1.ok && KV.gc_cc_link_no['8001|J1'] && KV.gc_cc_sync_request.unlink['8001|J1'] && !KV.gc_cc_review.some(x => x.cc === '8001' && x.kind === 'linked'), JSON.stringify(u1));
ok('Undo without a job is refused', (await call({ cc: '8001', act: 'unlink' })).statusCode === 400);
global.fetch = prevFetch;
await SYNC._t.run();
ok('next sync: the id is off J1 and it is not linked again', !P('J1').ccProjectId && !M.linkedIds(P('J1')).includes('8001') && (P('J1').photoLinks || [])[0].undone, JSON.stringify(P('J1')).slice(0, 300));
ok('…and the project waits for a person again (no job made)', !KV.projects.some(p => p.id === 'PRJcc_8001') && (KV.gc_cc_review || []).some(x => x.cc === '8001' && x.kind !== 'linked'));
/* a person's "Create job" still makes one */
KV.gc_cc_sync_request = Object.assign({}, KV.gc_cc_sync_request, { make: { '8003': new Date().toISOString() } });
await SYNC._t.run();
ok('＋ Create job (a person) makes the job', KV.projects.some(p => p.id === 'PRJcc_8003'));
/* proxy=find (CRM job → its CompanyCam project): sure only */
{
  global.fetch = async function(url, init){ const u = String(url); if (u.includes('/rest/v1/gc_staff')) return { ok: true, status: 200, json: async () => [{ email: 'boss@grayco.test', role: 'admin', active: true }] }; if (u.startsWith('https://api.companycam.com/v2/projects')) { const pg = +(new URL(u).searchParams.get('page') || 1); return { ok: true, status: 200, json: async () => pg === 1 ? CC : [] }; } return prevFetch(url, init); };
  const find = async qs => JSON.parse((await WH.handler({ httpMethod: 'GET', queryStringParameters: Object.assign({ proxy: 'find' }, qs), headers: { authorization: 'Bearer t', 'x-cc-token': 'Y'.repeat(40), origin: 'https://crm.grayco-cs.com' } })).body);
  const a = await find({ name: 'Roof', address: '1 Nowhere' });
  ok('find: "Roof" no longer matches any project whose name contains it', a.matched === false, JSON.stringify(a));
  const b = await find({ name: 'x', address: '77 Pine Lane, Collierville' });
  ok('find: house number + street → that project', b.matched === true && b.id === '8003', JSON.stringify(b));
  global.fetch = prevFetch;
}

/* ── 3. the guard + 🧹 Duplicate jobs (tools/ccmatch_tail.js in a VM) ── */
console.log('duplicate guard + merge');
function world(projects, extra){
  const store = Object.assign({ projects: projects, invs: [], schedule: [], expenses: [], estimates: [], projectDocs: [], projectPayments: [], cos: [], leads: [] }, extra || {});
  const W = { GCPhotoMatch: M, setInterval: () => 0, setTimeout: (f) => { f(); return 0; }, __GC_AUTH__: { isAdmin: () => true }, document: { createElement: () => ({ style: {}, setAttribute(){}, remove(){} }), body: { appendChild(){} } } };
  W.window = W; W._crm = { get projects(){ return store.projects; }, get invoices(){ return store.invs; }, get schedule(){ return store.schedule; }, get estimates(){ return store.estimates; } };
  W.idbGet = async k => JSON.parse(JSON.stringify(store[k] || null)); W.idbSet = async (k, v) => { store[k] = v; };
  W._setProjects = v => { store.projects = typeof v === 'function' ? v(store.projects) : v; };
  W._gcStripDeletedProjects = l => l;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'tools/ccmatch_tail.js'), 'utf8'), W);
  /* the projects setter's bottom layer hands every list to the guard */
  W.write = v => { const next = typeof v === 'function' ? v(store.projects) : v; store.projects = W.__gcJobGuard(next); };
  return { W, store };
}
{
  const { W, store } = world(JSON.parse(JSON.stringify(JOBS)));
  const nowIso = new Date().toISOString();
  W.write(l => l.concat([{ id: 'NEW1', name: 'Henderson Kitchen', client: 'Pat Henderson', address: '1234 Oak St, Bartlett, TN 38133', status: 'bidding', createdAt: nowIso, notes: 'typed again' }]));
  const n1 = store.projects.find(p => p.id === 'NEW1');
  ok('same address + customer typed again → made, with the question (never refused)', n1 && n1.dupQuestion && n1.dupQuestion.job === 'J1');
  W.write(l => l.concat([{ id: 'NEW4', name: 'Kitchen again', po: 'Q368', status: 'bidding', createdAt: nowIso }]));
  const n4 = store.projects.find(p => p.id === 'NEW4');
  ok('a person types an existing PO → never dropped silently: made, with "PO Q368 is already …" as the question', n4 && n4.dupQuestion && n4.dupQuestion.job === 'J1' && /PO Q368/.test(n4.dupQuestion.why));
  W.write(l => l.concat([{ id: 'NEW5', name: 'Launch again', leadId: 'LD-1', status: 'bidding', createdAt: nowIso, notes: 'from lead twice' }]));
  W.write(l => l.concat([{ id: 'NEW6', name: 'Launch again 2', leadId: 'LD-1', status: 'bidding', createdAt: nowIso, notes: 'second launch' }]));
  ok('Launch Job twice for one lead (same lead id) → folded silently into the first', store.projects.some(p => p.id === 'NEW5') && !store.projects.some(p => p.id === 'NEW6') && W._gcJobRedirect.NEW6 === 'NEW5' && /second launch/.test(store.projects.find(p => p.id === 'NEW5').notes));
  W.write(l => l.concat([{ id: 'QB_77', name: 'Lopez Roof', client: 'Ana Lopez', po: 'R200', status: 'Active', createdAt: nowIso, source: 'quickbooks', qbCustomerId: 'C-55' }]));
  ok('QuickBooks re-import: linked (qbIds) instead of a copy', !store.projects.some(p => p.id === 'QB_77') && (store.projects.find(p => p.id === 'J2').qbIds || []).indexOf('C-55') >= 0);
  W.write(l => l.concat([{ id: 'NEW2', name: 'Barn roof', client: 'Sam Old', address: '12 Barn Rd, Eads, TN', status: 'bidding', createdAt: nowIso }]));
  const n2 = store.projects.find(p => p.id === 'NEW2');
  ok('a likely duplicate (repeat customer at a finished job) → made, with one question on the To-Do', n2 && n2.dupQuestion && n2.dupQuestion.job === 'J5');
  W.write(l => l.concat([{ id: 'NEW3', name: 'Pool', client: 'Zed', address: '1 Pine St', status: 'bidding', createdAt: nowIso }]));
  ok('new work → made, no question', store.projects.some(p => p.id === 'NEW3' && !p.dupQuestion));
  W.write(l => l.concat([{ id: 'OLD9', name: 'Henderson Kitchen', client: 'Pat Henderson', address: '1234 Oak St', createdAt: '2026-01-01T00:00:00Z' }]));
  ok('a sync bringing in an older record is not touched by the guard', store.projects.some(p => p.id === 'OLD9'));
}
{
  const jobs = [
    { id: 'K1', name: 'Ruth Vale', client: 'Ruth Vale', po: 'V100', address: '8 Elm Ct, Cordova, TN', status: 'Active', contract: 9000, createdAt: '2026-02-01T00:00:00Z' },
    { id: 'QB_1787683804675_aa', name: 'Ruth Vale', client: 'Ruth Vale', po: 'V100', address: '8 Elm Ct, Cordova, TN', status: 'Active', source: 'quickbooks', createdAt: '2026-08-01T00:00:00Z', qbCustomerId: 'Q-1', notes: 'qb note' },
    { id: 'PRJcc_5', name: 'Ruth Vale', client: 'Ruth Vale', address: '8 Elm Court, Cordova', status: 'bidding', source: 'companycam', _ccAuto: true, ccProjectId: '5555', createdAt: '2026-08-02T00:00:00Z' },
    { id: 'Z1', name: 'Other Person', client: 'Tom Other', po: 'Z900', address: '8 Elm Ct, Cordova, TN', status: 'Active', createdAt: '2026-03-01T00:00:00Z' },
    { id: 'F1', name: 'Repeat', client: 'Rita Repeat', po: 'F100', address: '3 Fir Ln', status: 'completed', completionDate: '2025-05-01', createdAt: '2025-01-01T00:00:00Z' },
    { id: 'F2', name: 'Repeat 2026', client: 'Rita Repeat', po: 'F200', address: '3 Fir Ln', status: 'Active', createdAt: '2026-06-01T00:00:00Z' }
  ];
  const { W, store } = world(jobs, {
    invs: [{ id: 'i1', pid: 'QB_1787683804675_aa' }], schedule: [{ id: 's1', pid: 'PRJcc_5' }], expenses: [{ id: 'e1', pid: 'PRJcc_5' }], estimates: [{ id: 'est1', projectId: 'QB_1787683804675_aa' }],
    projectDocs: [{ id: 'd1', pid: 'PRJcc_5' }], projectPayments: [{ id: 'pay1', pid: 'QB_1787683804675_aa' }], cos: [{ id: 'co1', pid: 'PRJcc_5' }], leads: [{ id: 'L1', jobId: 'PRJcc_5' }] });
  const G = W._gcCCMatchMerge.groups();
  const g = G.find(x => x.recs.some(r => r.id === 'K1'));
  ok('one group: the job, its QuickBooks copy and its CompanyCam copy', g && g.recs.length === 3, JSON.stringify(G.map(x => x.recs.map(r => r.id))));
  ok('…the job to keep: the one that is not a copy', g && g.keep.id === 'K1');
  ok('never across different customers (Tom Other at the same address)', !G.some(x => x.recs.some(r => r.id === 'Z1')));
  ok('a repeat customer (finished job + a newer one) is not grouped', !G.some(x => x.recs.some(r => r.id === 'F1')));
  ok('the screen lists it', /Duplicate jobs/.test(W._gcCCMatchMerge.html()));
  const m1 = await W._gcCCMatchMerge.merge('QB_1787683804675_aa', 'K1');
  const m2 = await W._gcCCMatchMerge.merge('PRJcc_5', 'K1');
  const K = store.projects.find(p => p.id === 'K1'), A = store.projects.find(p => p.id === 'PRJcc_5');
  ok('merge: ok', m1.ok && m2.ok, JSON.stringify([m1, m2]));
  ok('merge: invoices, schedule, expenses, estimates, files, payments, change orders and leads move', store.invs[0].pid === 'K1' && store.schedule[0].pid === 'K1' && store.expenses[0].pid === 'K1' && store.estimates[0].projectId === 'K1' && store.projectDocs[0].pid === 'K1' && store.projectPayments[0].pid === 'K1' && store.cos[0].pid === 'K1' && store.leads[0].jobId === 'K1');
  ok('merge: photo projects, QuickBooks ids and notes move', M.linkedIds(K).includes('5555') && (K.qbIds || []).includes('Q-1') && /qb note/.test(K.notes) && (K.photoLinks || []).some(l => l.projectId === '5555' && l.by === 'merge'));
  ok('merge: the copies are archived (mergedInto), never deleted', A && A.archived === true && A.mergedInto === 'K1' && store.projects.length === jobs.length);
  ok('merge across customers is refused', !(await W._gcCCMatchMerge.merge('Z1', 'K1')).ok);
  ok('merge of a repeat customer is refused', !(await W._gcCCMatchMerge.merge('F2', 'F1')).ok);
  const um = await W._gcCCMatchMerge.unmerge('PRJcc_5');
  const A2 = store.projects.find(p => p.id === 'PRJcc_5'), K2 = store.projects.find(p => p.id === 'K1');
  ok('Unmerge: the job is back and its records go back to it', um.ok && !A2.archived && !A2.mergedInto && store.schedule[0].pid === 'PRJcc_5' && store.leads[0].jobId === 'PRJcc_5' && store.invs[0].pid === 'K1');
  ok('Unmerge: the kept job loses what came from it', !M.linkedIds(K2).includes('5555'), JSON.stringify(K2).slice(0, 200));
  const { W: W2, store: s2 } = world(JSON.parse(JSON.stringify(jobs.filter(j => j.id !== 'PRJcc_5'))));
  const all = await W2._gcCCMatchMerge.mergeAllSure();
  ok('Merge all sure groups: the PO-exact group only', all.groups >= 1 && s2.projects.find(p => p.id === 'QB_1787683804675_aa').mergedInto === 'K1' && !s2.projects.find(p => p.id === 'F2').mergedInto, JSON.stringify(all));
}

/* ── 4. the browser (offline harness) ── */
const bi = process.argv.indexOf('--browser');
if (bi > 0) {
  const build = path.resolve(process.argv[bi + 1] || ROOT);
  const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
  const H = await import(HARNESS);
  const { computer, signIn, sleep, cset, waitFor } = H;
  const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }]);
  cset('leads', []);
  cset('projects', [
    { id: 'PCM1', po: 'Q368', name: 'Demo Henderson Kitchen', client: 'Sample Henderson', address: '1234 Demo Oak St, Bartlett TN 38133', status: 'Active', contract: 9000, createdAt: '2026-03-01T10:00:00Z', ccProjectId: '7101' },
    { id: 'PCM2', po: 'R200', name: 'Demo Lopez Roof', client: 'Sample Lopez', address: '55 Demo Maple Ave, Bartlett TN', status: 'bidding', createdAt: '2026-04-01T10:00:00Z' }]);
  const c = await computer('CCM', { build });
  const posts = [];
  await c.ctx.route(u => /\/\.netlify\/functions\/companycam-webhook/.test(u), async rr => {
    const q = new URL(rr.request().url()).searchParams, px = q.get('proxy'), J = b => rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (px === 'sync') return J({ ok: true, tokenSet: true, health: { at: new Date().toISOString(), ok: true }, review: [
      { cc: '7101', kind: 'linked', name: 'Kitchen', why: '📸 Linked to Demo Henderson Kitchen (matched by PO)', by: 'PO', job: 'PCM1', jobs: [{ id: 'PCM1', name: 'Demo Henderson Kitchen' }] },
      { cc: '7102', kind: 'link', name: 'Lopez', why: 'a similar job name', jobs: [{ id: 'PCM2', name: 'Demo Lopez Roof' }] },
      { cc: '7103', kind: 'new', name: 'Brand New Pool', address: '77 Demo Pine Ln', why: 'New CompanyCam project — link to a job' }] });
    if (px === 'review') { posts.push(JSON.parse(rr.request().postData() || '{}')); return J({ ok: true }); }
    if (px === 'status') return J({ ok: true, verified: true, reason: 'ok', source: 'env', status: 200 });
    return J({});
  });
  ok(await signIn(c, mail('u-wesley'), 25000), 'browser: signed in (admin)');
  await sleep(6000);
  const p = c.page();
  await p.evaluate(() => window._setView('allphotos'));
  const rows = await waitFor(c, () => { const b = document.querySelector('#pv-link'); return b && b.querySelector('[data-ccm="linked"]') && b.querySelector('[data-ccm="link"]') && b.querySelector('[data-ccm="new"]') ? b.textContent : null; }, null, 30000, 250);
  ok('browser: the three rows (linked / the question / the To-Do)', !!rows && /📸 Linked to Demo Henderson Kitchen \(matched by PO\)/.test(rows) && /is this Demo Lopez Roof \(PO R200\)\?/.test(rows) && /New CompanyCam project — link to a job/.test(rows), String(rows).slice(0, 300));
  const btns = await p.evaluate(() => ['lkundo', 'lkok', 'lklink', 'lkpick', 'lkmake', 'lkpicklink'].map(a => !!document.querySelector('#pv-link [data-a="' + a + '"]')).join());
  ok('browser: Undo · OK · Yes · Pick another · It\'s a new job · the picker\'s Link', btns === 'true,true,true,true,true,true', btns);
  await p.click('#pv-link [data-a="lkundo"]');
  const undone = await waitFor(c, () => { const j = (window._crm.projects || []).find(x => x.id === 'PCM1'); return j && !j.ccProjectId ? 1 : null; }, null, 10000, 250);
  await sleep(1500);
  ok('browser: Undo takes it off the job at once and tells the server', !!undone && posts.some(x => x.act === 'unlink' && x.cc === '7101' && x.job === 'PCM1'), JSON.stringify(posts));
  await p.evaluate(() => window._setView('dashboard'));
  await sleep(1500);
  const guarded = await p.evaluate(async () => {
    const now = new Date().toISOString();
    try { window._gcManualNow && window._gcManualNow('save project'); } catch (e) {}   /* a person's save, as the New Project form does */
    window._setProjects(l => l.concat([{ id: 'PCMDUP', name: 'Demo Lopez Roof', client: 'Sample Lopez', po: 'R200', source: 'quickbooks', qbCustomerId: 'QC-1', address: '55 Demo Maple Ave, Bartlett TN', status: 'bidding', createdAt: now }]));
    await new Promise(r => setTimeout(r, 1500));
    return { ok: !(window._crm.projects || []).some(x => x.id === 'PCMDUP') && (window._gcJobRedirect || {}).PCMDUP === 'PCM2',
      direct: (function(){ try { var l = window._gcStripDeletedProjects((window._crm.projects || []).concat([{ id: 'PCMD2', name: 'Demo Lopez Roof', po: 'R200', createdAt: new Date().toISOString() }])); return l.map(function(x){ return x.id; }).join(); } catch (e) { return 'err ' + e.message; } })(),
      hooked: !!(window._gcStripDeletedProjects && window._gcStripDeletedProjects.__ccmatch), tomb: !!(window._setProjects && window._setProjects.__gcTombGuarded), n: (window._crm.projects || []).length,
      g: window._gcJobDupGuard ? JSON.stringify(window._gcJobDupGuard({ id: 'q', name: 'x', po: 'R200' })).slice(0, 120) : '' };
  });
  ok('browser: a QuickBooks re-import of an existing job (same PO) is not added', guarded.ok, JSON.stringify(guarded));
  await p.evaluate(() => window._gcDupReview && window._gcDupReview());
  const dr = await waitFor(c, () => { const b = document.querySelector('#gc-dupjobs-ov'); return b && /Duplicate jobs/.test(b.textContent) ? 1 : null; }, null, 10000, 250);
  ok('browser: 🧹 Duplicate jobs opens', !!dr);
  const errs = c.errs.filter(e => !/favicon|net::|Failed to load resource/i.test(e));
  ok('browser: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await c.b.close();
}
console.log((fail ? 'FAILED ' : 'PASSED ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
