// test_N28W2JOIN_fn.mjs <repo> — the independent look at the night-28 second wave: the changes that could hurt most, asked the awkward way. Made-up data, no browser.
//  1 signed out only when the staff list really says so (page of a hotel Wi-Fi, server trouble, expired sign-in, somebody else signed in meanwhile)
//  2 opening saves the "to approve" list once: what was decided before stays, a broken list on the computer loses nothing, a held final invoice is not listed
//  3 a link opens only what it names; the CRM's own links and nonsense are left alone      4 an archived twin claim leaves the real one alone
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const R = path.resolve(process.argv[2] || '.'), src = fs.readFileSync(R + '/index.html', 'utf8'); let ok = 0, bad = 0;
const t = (c, m, x) => { c ? ok++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); }, sleep = ms => new Promise(r => setTimeout(r, ms));
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
/* 1 */
const code = cut('async function checkStaff(){', '/* ── 2. every database') + cut('/* __GC_PATCH_OFFNOW__', 'var refreshing = null');
const world = answer => { const w = { locked: '' }, c = { SB_URL: 'https://db.test', ANON: 'x', console, encodeURIComponent, Array, String, Object, now: () => 1e12, low: v => String(v == null ? '' : v).trim().toLowerCase(), store() {}, canResend: () => true, refresh: async () => true, lock: m => { w.locked = m; }, nativeFetch: async u => { await sleep(3); return answer(u); }, S: { email: 'pat@example.test', access_token: 'a', long: true, role: 'staff' } }; vm.createContext(c); vm.runInContext(code, c); w.c = c; return w; };
for (const [m, a] of [['a hotel Wi-Fi page instead of the list', () => ({ ok: true, status: 200, json: async () => { throw new Error('<'); } })], ['server trouble (503)', () => ({ ok: false, status: 503 })], ['the sign-in just ran out (401)', () => ({ ok: false, status: 401 })], ['the list itself says no (403)', () => ({ ok: false, status: 403 })]]) {
  const w = world(a); await w.c.again401({ status: 403 }, 'a', '/x', {}, async () => 0); await sleep(12); t(!w.locked, m + ': stays signed in', w.locked); }
{ const w = world(() => ({ ok: true, status: 200, json: async () => [] })), r = { status: 403 }; t(await w.c.again401(r, 'a', '/x', {}, async () => 0) === r, 'the refused answer itself still reaches the page'); await sleep(12); t(/staff list/.test(w.locked), 'really off the list: signed out', w.locked); }
/* 2 */
const q = cut('  var _qBatch = null;', '  setInterval(scanNewDrafts, 60000);').replace(/setTimeout\([^;]*;|setInterval\([^;]*;/g, '');
const scan = (saved, invoices, hold) => { const store = saved === undefined ? {} : { gc_invoice_approvals: saved }; let writes = 0; const win = { _crm: { invoices }, _gcApplySync() {}, _supaUpsert() {} }, ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); writes++; } };
  const f = vm.runInNewContext('(function(){var DAY_MS=864e5;' + q + ';return scanNewDrafts;})()', { window: win, localStorage: ls, JSON, Date, Object, parseFloat, console });
  if (hold) { const o = win._gcQueueInvoiceApproval; win._gcQueueInvoiceApproval = function(iv){ if (hold(iv, win)) return; return o.apply(this, arguments); }; }
  f(); return { list: JSON.parse(store.gc_invoice_approvals || '[]'), writes, win }; };
const D = i => ({ id: 'I' + i, pid: 'P1', type: 'client', status: 'draft', amt: 100 + i });
let r = scan(JSON.stringify([{ invId: 'I1', status: 'approved', amt: 101, by: 'Olive' }, { invId: 'OLD', status: 'rejected', why: 'wrong job' }]), [D(1), D(2), D(3)]);
t(r.list.length === 4 && r.list.find(x => x.invId === 'I1').by === 'Olive' && r.list.find(x => x.invId === 'OLD').why === 'wrong job' && r.writes === 1, 'decided before: stays decided, only the two new drafts are added', r);
r = scan('null', [D(1), D(2)]); t(r.writes === 0 || r.list.length === 2, 'a broken list on this computer: nothing wrong is saved over it', r);
r = scan(undefined, [D(1), D(1), D(2)]); t(r.list.length === 2, 'the same draft twice in the list: asked once', r.list);
let asked = 0; r = scan(undefined, [D(1), D(2)], (iv, w) => iv.id === 'I2' && (w.__gcQuietScan ? true : (asked++, true))); t(r.list.map(x => x.invId).join() === 'I1' && !asked && r.win.__gcQuietScan === false, 'a held final invoice: not listed, nobody is asked, and the quiet mark is off again', [r.list, asked, r.win.__gcQuietScan]);
/* 3 */
const b0 = src.indexOf('<script id="gc-patch-linkopen">'), block = src.slice(src.indexOf('>', b0) + 1, src.indexOf('</' + 'script>', b0));
const link = async (search, hash, o) => { o = o || {}; const did = [], loc = { pathname: '/', search, hash }, ss = {}; const W = { location: loc, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 2)), addEventListener() {}, history: { state: null, replaceState(a, b, u) { did.push('addr ' + u); } }, __GC_AUTH__: { email: () => 'a@b.test', isAdmin: () => true }, _crm: { users: [1] }, _setView: v => did.push('view ' + v), _gcViewAllowed: v => !(o.no || []).includes(v), _gcViewRefused: v => did.push('refused ' + v) };
  const D = { documentElement: { classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null }; let err = ''; try { new Function('window', 'document', 'sessionStorage', 'decodeURIComponent', 'console', block)(W, D, { getItem: k => ss[k] || null, setItem: (k, v) => { ss[k] = v; }, removeItem: k => { delete ss[k]; } }, decodeURIComponent, { warn() {} }); } catch (e) { err = String(e); } await sleep(25); return { did, hash: loc.hash, left: Object.keys(ss).length, err }; };
for (const [s, h, want] of [['', '#approvals', 'view approvals'], ['?tab=marketing', '', 'view marketing'], ['?x=1&view=admin&y=2', '', 'view admin'], ['?approvals=1', '#job=P1', 'view approvals']]) { const x = await link(s, h); t(x.did.includes(want) && !x.left, (s + h) + ' opens ' + want.slice(5), x); }
for (const [s, h] of [['', '#job=P1'], ['', '#leads&lead=L1'], ['', '#appr=abc'], ['', '#constructor'], ['?view=constructor', ''], ['?preview=admin', ''], ['', '#/tv'], ['', '']]) { const x = await link(s, h); t(!x.did.length && x.hash === h && !x.err, 'left alone: ' + (s + h || 'the plain address'), x); }
{ let x = await link('', '#payroll', { no: ['payroll'] }); t(x.did.includes('refused payroll') && !x.did.some(d => /^view/.test(d)), 'a screen that is not for this person stays shut', x); x = await link('?lead=L%207', ''); t(x.hash === '#leads&lead=L%207', '?lead= goes to that lead', x); }
/* 4 */
const i0 = src.indexOf('<script id="gc-patch-claimauto">'), cb = src.slice(src.indexOf('>', i0) + 1, src.indexOf('</' + 'script>', i0)), at = '2027-01-05T10:00:00.000Z';
const lead = (id, n, ad) => ({ id, client: 'Dana ' + id, name: 'Dana ' + id, address: ad, isInsurance: true, claimNumber: n, status: 'open', createdAt: at, updatedAt: at });
const claims = (P, L, C) => { const W = { _crm: { projects: P, leads: L }, _gcLeadsState: L, setTimeout() {}, addEventListener() {} }; W.window = W; new Function('window', 'document', 'localStorage', 'setTimeout', cb)(W, { addEventListener() {}, readyState: 'complete', querySelector: () => null }, { getItem: () => null }, () => {}); return W._gcInsAuto.list(C.filter(c => !c.deleted), Object.fromEntries(C.map(c => [c.id, c]))).map(c => c.id); };
const L1 = lead('L1', 'SMP-1', '41 Example Oak Dr'), L2 = lead('L2', 'SMP-2', '41 Example Oak Dr'), gone = { id: 'X1', leadId: 'L1', claimNumber: 'SMP-1', deleted: true, updatedAt: at };
let g = claims([], [L1, L2], [gone]); t(g.join() === 'CLM-L-L2', 'the same house has a new loss: its new lead still gets a claim', g);
g = claims([], [L1], [gone, { id: 'X2', leadId: 'L1', claimNumber: 'SMP-1', address: L1.address, phase: 'Inspection', updatedAt: at }]); t(!g.length, 'one of two twins archived: the other one is the claim, no third', g);
console.log((bad ? 'RED ' : '') + 'N28W2JOIN_fn: ' + ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
