process.env.LOCALSAFE_NOTICE = '1';   /* the server's old notices, off by default (QUIETCRM) */
// test_LOCALSAFE.mjs <build-dir> — patch LOCALSAFE in the real CRM page (offline harness, made-up jobs; the REAL
// netlify/functions/localsafe.js answers the page, with an in-memory gc_admin_kv). Two desktops: a PM and an admin.
//   1 · a held write (this copy out of date — /version.txt newer than the page) stays in the device's outbox, the 📴 chip shows, the
//       admins are told ONCE (counts / reason / role only — no customer data); it survives a reload; after the update (the build is
//       current) it is sent by itself, the chip goes, "✅ caught up";
//   2 · offline → online: the change is kept, then sent on the "online" event;
//   3 · two devices' queued edits to different fields of the same job both land;
//   4 · a queued edit does not bring back a job archived later (parked, not sent);
//   5 · 🧩 Restore from team devices: a job deleted in the cloud — the PM's device still holds a copy and offers it; the admin sees both side by
//       side; a script "click" restores nothing; the admin's own tap brings it back;
//   no alert() / confirm() / prompt(), no page errors from this patch.
// Screenshots (deviceScaleFactor 2): $LS_SHOTS (default the session scratchpad)/localsafe/{chip,admin-alert,restore}.png
// Usage: NODE_PATH=… node tools/tests/test_LOCALSAFE.mjs <dir with index.html>
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(ROOT, 'tools/tests/lib/wN/harness_N_dsf2.mjs')).href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const offline = async (A, on) => { A.OFF = !!on; await A.ctx.setOffline(!!on); };
const build = path.resolve(process.argv[2] || '.');
const SHOTS = path.join(process.env.LS_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad', 'localsafe');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 2500) : '')); } };
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const PM = acct('Demo PM'), ADM = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* the REAL server function, in memory */
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test'; process.env.URL = 'http://app.local';
const L = require(path.join(ROOT, 'netlify/functions/localsafe.js'));
const ADMKV = new Map(); let SEQ = 0; const clone = v => JSON.parse(JSON.stringify(v));
const D = L._test.D;
D.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), m = init.method || 'GET', keyQ = u.searchParams.get('key') || '';
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body });
  if (/gc_kv$/.test(u.pathname)) {   /* the CRM's own cloud lists (the harness's in-memory gc_kv): the delete list a restore lifts a mark from */
    const k = keyQ.replace(/^eq\./, ''), ver = () => 'v' + JSON.stringify(cget(k) === undefined ? null : cget(k)).length + ':' + require('crypto').createHash('sha1').update(JSON.stringify(cget(k) === undefined ? null : cget(k))).digest('hex').slice(0, 12);
    if (m === 'GET') return res(200, cget(k) === undefined ? [] : [{ value: clone(cget(k)), updated_at: ver() }]);
    if (m === 'PATCH') { if (ver() !== (u.searchParams.get('updated_at') || '').replace(/^eq\./, '')) return res(200, []); cset(k, JSON.parse(init.body || '{}').value); return res(200, [{ key: k }]); }
    return res(404, {});
  }
  if (!/gc_admin_kv$/.test(u.pathname)) return res(404, {});
  if (m === 'GET') {
    if (/^like\./.test(keyQ)) { const pre = decodeURIComponent(keyQ.slice(5)).replace(/\*$/, ''); return res(200, [...ADMKV.entries()].filter(([k]) => k.startsWith(pre)).map(([k, v]) => ({ key: k, value: clone(v.value), updated_at: v.at }))); }
    const r = ADMKV.get(keyQ.replace(/^eq\./, '')); return res(200, r ? [{ value: clone(r.value), updated_at: r.at }] : []);
  }
  const b = JSON.parse(init.body || '{}');
  if (m === 'PATCH') { const k = keyQ.replace(/^eq\./, ''), r = ADMKV.get(k); if (!r || r.at !== (u.searchParams.get('updated_at') || '').replace(/^eq\./, '')) return res(200, []); ADMKV.set(k, { value: b.value, at: 't' + (++SEQ) }); return res(200, [{ key: k }]); }
  ADMKV.set(b.key, { value: b.value, at: 't' + (++SEQ) }); return res(201, [{ key: b.key }]);
};
const ADMINS = Object.keys(ACCOUNTS).filter(e => ACCOUNTS[e].role === 'admin');
D.recipients = async () => ADMINS.map(e => ({ e, id: ACCOUNTS[e].id, n: ACCOUNTS[e].name }));
const NOTICES = [], PUSHES = [];
D.post = async msg => { NOTICES.push(msg); const l = cget('gc_job_messages'); cset('gc_job_messages', (Array.isArray(l) ? l : []).concat([msg])); return true; };
D.push = async (to, payload) => { PUSHES.push({ to, payload }); return { sent: to.length }; };
D.quiet = () => ({ settings: async () => ({}), owners: async () => ({}), tierOf: () => 'owner', quiet: () => false, hold: async () => {} });
D.staffAuth = async ev => {
  const t = String((ev.headers || {}).authorization || '').replace(/^Bearer\s+/i, ''), mm = /^utok-(u-[a-z0-9]+)-\d+$/.exec(t);
  const e = mm && Object.keys(ACCOUNTS).find(x => ACCOUNTS[x].id === mm[1]);
  if (!e) return { ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' };
  return { ok: true, email: e, role: ACCOUNTS[e].role, admin: ACCOUNTS[e].role === 'admin' };
};
const CALLS = [];
async function wire(A){
  const p = A.page();
  await p.route(/\/\.netlify\/functions\/localsafe/, async r => {
    const rq = r.request(), u = new URL(rq.url());
    const ev = { httpMethod: rq.method(), headers: Object.assign({}, rq.headers(), { origin: 'http://app.local' }), body: rq.postData() || '', queryStringParameters: Object.fromEntries(u.searchParams.entries()) };
    let b = null; try { b = JSON.parse(ev.body); } catch (e) {}
    CALLS.push({ who: A.name, method: ev.httpMethod, op: (b && b.op) || ev.queryStringParameters.op, body: b, at: Date.now() });
    const out = await L.handler(ev);
    return r.fulfill({ status: out.statusCode, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: out.body });
  });
  /* offline: the cloud does not answer at all (Playwright's setOffline does not stop the harness's own routes) + navigator.onLine / events */
  await p.route(u => u.hostname === H.SBH, r => A.OFF ? r.abort('internetdisconnected') : r.fallback());
  await p.route(/\/version\.txt/, r => A.VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: A.VER }) : r.fallback());
}
const INIT = () => { try { localStorage.setItem('gc_bootwatch_off', '1'); localStorage.setItem('gc_away_push_later', String(Date.now())); localStorage.setItem('gc_away_home_later', String(Date.now())); } catch (e) {} };
const job = id => (cget('projects') || []).find(x => x && x.id === id) || null;
const cloudWait = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return Math.max(1, Math.round((Date.now() - t) / 1000)); await sleep(500); } return 0; };
const pending = A => A.ev(() => window._gcLocalSafe ? window._gcLocalSafe.pending().map(e => ({ k: e.k, id: e.id, why: e.why, f: Object.keys(e.f) })) : null);
const chip = A => A.ev(() => { const c = document.getElementById('gc-ls-chip'); return c && c.getClientRects().length ? c.textContent : ''; });
const patch = async (A, pid, p) => { await A.page().keyboard.press('Shift'); return A.ev(([pid, p]) => window._gcxPatchJob(pid, p, 'test edit'), [pid, p]); };
const statusCalls = (who, f) => CALLS.filter(c => c.who === who && c.op === 'status' && (!f || f(c.body.status)));
async function open(name, email){
  const A = await computer(name, { build, init: INIT });
  await wire(A);
  A.page().on('dialog', () => {});
  const signed = await signIn(A, email, 30000);
  ok(signed, name + ' signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcLocalSafe, null, 60000);
  return A;
}

resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
const P = (id, name, client, addr) => ({ id, name, client, address: addr, type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contractSigned: true, clientPhone: '9015550101', updatedAt: ago(1) });
cset('projects', [P('P1', 'Sample Deck', 'Sample Homeowner A', '101 Demo St'), P('P2', 'Sample Porch', 'Sample Homeowner B', '202 Demo Ave'), P('P3', 'Sample Roof', 'Sample Homeowner C', '303 Demo Rd'), P('P5', 'Sample Fence', 'Sample Homeowner E', '505 Demo Ln')]);
cset('leads', []); cset('schedule', []); cset('invoices', []); cset('projectDocs', []); cset('gc_tombstones', {});

let A = null, B = null;
const ONLY5 = process.env.LS_ONLY === '5';   /* a quicker run of the restore part alone */
try {
  if (ONLY5) { A = await open('PM', PM); B = await open('Admin', ADM); await sleep(5000); } else {
  console.log('1 · a held write (out-of-date copy) stays in the outbox, survives a reload, goes once the build is current');
  A = await open('PM', PM);
  const build0 = await A.ev(() => window.__GC_BUILD_ID__);
  A.VER = String(build0).replace(/^(\d+)\.(\d+)/, (_, a, b) => a + '.' + (+b + 1));   /* the live CRM is one release newer */
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcLocalSafe, null, 60000);
  const st0 = await waitFor(A, () => window._gcStaleGate && window._gcStaleGate.state() === 'stale', null, 40000);
  ok(!!st0, 'this copy is out of date (STALEGATE: stale)');
  await sleep(4000);
  ok(await patch(A, 'P1', { endDate: '2027-01-20' }), 'the PM changes a job\'s end date');
  const q1 = await waitFor(A, () => window._gcLocalSafe.pending().some(e => e.k === 'projects' && e.id === 'P1' && e.why === 'held' && 'endDate' in e.f), null, 40000);
  ok(!!q1, 'the held change is in the outbox, per record (projects / P1, reason held)', await pending(A));
  const e1 = (await pending(A)).find(e => e.id === 'P1');
  ok(e1 && e1.f.indexOf('endDate') > -1 && e1.f.indexOf('client') < 0, 'only the changed field is queued (not the whole job)', e1);
  ok(!(job('P1') || {}).endDate, 'the cloud does not have it (held)');
  await sleep(17000); ok(!(await chip(A)), 'QUIETCRM (owner 12/22): no message on the screen', await chip(A));
  const s1 = await cloudWait(() => statusCalls('PM', s => s.n > 0 && s.reasons.held).length > 0, 20000);
  ok(s1 && NOTICES.length === 1 && /^⚠ Project Manager on computer has \d+ changes? not saved to the cloud since .+ — this copy of the CRM was out of date/.test(NOTICES[0].text), 'the admins are told at once (🔔 + push)', NOTICES.map(n => n.text));
  const sent = JSON.stringify(statusCalls('PM')) + JSON.stringify(NOTICES) + JSON.stringify(PUSHES);
  ok(!/Sample|Demo St|9015550|2027-01-20|P1/.test(sent), 'what was sent about it has no customer data (counts, reason, role, device type)');
  console.log('  … reload (still out of date)');
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcLocalSafe, null, 60000);
  await A.ev(() => window._gcLocalSafe.ready());
  await sleep(8000);
  ok((await pending(A)).some(e => e.id === 'P1'), 'after the reload the change is still in the outbox', await pending(A));
  ok(!(job('P1') || {}).endDate, 'still not in the cloud (still out of date)');
  ok(statusCalls('PM', s => s.n > 0).length === 1 && NOTICES.length === 1, 'not told again (once per device per reason per 6 hours)', statusCalls('PM').map(c => c.body.status));
  console.log('  … the update (this build is current)');
  A.VER = null;
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await waitFor(A, () => !!window._gcLocalSafe, null, 60000);
  const up = await cloudWait(() => (job('P1') || {}).endDate === '2027-01-20', 150000);
  ok(up, 'the held change reaches the cloud by itself once the build is current (' + up + ' s)');
  const empty = await waitFor(A, () => window._gcLocalSafe.pending().length === 0, null, 60000);
  ok(!!empty, 'the outbox is empty', await pending(A));
  ok(!!(await waitFor(A, () => !document.getElementById('gc-ls-chip'), null, 90000)), 'the chip goes away', { chip: await chip(A), pending: await pending(A) });
  const cu = await cloudWait(() => NOTICES.some(n => /^✅ caught up/.test(n.text)), 90000);
  ok(cu, 'the admins get "✅ caught up"', NOTICES.map(n => n.text));

  console.log('2 · offline → online');
  await offline(A, true);
  await patch(A, 'P2', { endDate: '2027-02-02' });
  const q2 = await waitFor(A, () => window._gcLocalSafe.pending().some(e => e.id === 'P2'), null, 90000);
  ok(!!q2, 'offline: the change is kept in the outbox', await pending(A));
  ok(!(job('P2') || {}).endDate, 'not in the cloud while offline');
  await offline(A, false);
  const on2 = await cloudWait(() => (job('P2') || {}).endDate === '2027-02-02', 120000);
  ok(on2, 'back online: it is sent by itself (' + on2 + ' s)');
  ok(!!(await waitFor(A, () => window._gcLocalSafe.pending().length === 0, null, 60000)), 'the outbox is empty again', await pending(A));

  console.log('3 · two devices, the same job, different fields — both land');
  B = await open('Admin', ADM);
  await sleep(5000);
  await offline(A, true); await offline(B, true);
  await patch(A, 'P2', { startDate: '2027-03-01' });
  await sleep(1500);
  await patch(B, 'P2', { address: '202 Demo Ave Unit B' });
  await waitFor(A, () => window._gcLocalSafe.pending().some(e => e.id === 'P2'), null, 90000);
  await waitFor(B, () => window._gcLocalSafe.pending().some(e => e.id === 'P2'), null, 90000);
  await offline(B, false);
  ok(await cloudWait(() => (job('P2') || {}).address === '202 Demo Ave Unit B', 120000), 'the admin\'s edit (address) lands');
  await offline(A, false);
  const both = await cloudWait(() => { const j = job('P2') || {}; return j.startDate === '2027-03-01' && j.address === '202 Demo Ave Unit B'; }, 150000);
  ok(both, 'the PM\'s edit (start date) lands too — and the address stays', job('P2'));

  console.log('4 · a queued edit does not bring back a job archived later');
  await sleep(4000);
  await offline(A, true);
  await patch(A, 'P3', { name: 'Sample Roof (re-measured)' });
  await waitFor(A, () => window._gcLocalSafe.pending().some(e => e.id === 'P3'), null, 90000);
  await sleep(1500);
  await B.page().keyboard.press('Shift');
  await B.ev(() => { const at = new Date().toISOString(); window._setProjects(l => l.map(p => p && p.id === 'P3' ? Object.assign({}, p, { archived: true, archivedAt: at, archivedBy: 'Nick Gray', statusBeforeArchive: p.status, status: 'Archived', updatedAt: at }) : p)); });   /* the admin archives it (archive, never delete) */
  ok(await cloudWait(() => (job('P3') || {}).archived === true, 120000), 'the admin archives the job');
  await offline(A, false);
  await sleep(8000);
  const j3a = job('P3') || {};
  ok(j3a.archived === true && /archived/i.test(j3a.status || ''), 'the job stays archived in the cloud (the PM\'s older edit does not bring it back)', j3a);
  /* the outbox's own rule: an edit queued before the archive is parked (kept, never sent), whatever else this device does */
  await waitFor(A, () => ((window._crm && window._crm.projects) || []).some(p => p && p.id === 'P3' && p.archived === true), null, 60000);
  await A.ev(() => { const C = window.GCLocalSafeCore, t = Date.now() - 10 * 60e3, at = new Date(t).toISOString();
    C.addEntries(window._gcLocalSafe._ob(), [{ k: 'projects', id: 'P3', f: { name: 'Sample Roof (old queued name)' }, was: { name: null }, at: { name: at }, u: at, t: t, why: 'offline' }], 'offline', t); });
  const pk = await waitFor(A, () => { const ls = window._gcLocalSafe; if (ls.parked().some(e => e.id === 'P3' && /archived-later/.test(JSON.stringify(e)))) return true; if (!ls.state().flushing) ls.flush('foreground'); return false; }, null, 300000);   /* the next event that sends */
  ok(!!pk, 'a queued edit older than the archive is parked (kept, not sent)', await A.ev(() => window._gcLocalSafe.parked()));
  await sleep(6000);
  const j3 = job('P3') || {};
  ok(j3.archived === true && /archived/i.test(j3.status || '') && j3.name !== 'Sample Roof (old queued name)', 'the cloud keeps the job archived and the parked edit is not sent', j3);

  }
  console.log('5 · 🧩 Restore from team devices');
  await sleep(3000);
  await offline(A, true);   /* the PM's device is away while the job is taken off */
  await B.page().keyboard.press('Shift');
  await B.ev(() => { window._gcTombstone('projects', 'P5'); window._setProjects(l => l.filter(p => p && p.id !== 'P5')); });
  ok(await cloudWait(() => !job('P5'), 120000), 'P5 is taken off the cloud\'s job list (from another device)');
  await offline(A, false);
  await A.ev(() => window._gcPullNow ? window._gcPullNow(true) : null);
  const gone = await waitFor(A, async () => { const L2 = await window.idbGet('projects'); const k = await window._gcLocalSafe.gone(); return Array.isArray(L2) && !L2.some(x => x && x.id === 'P5') && k.indexOf('projects|P5') > -1; }, null, 60000);
  ok(!!gone, 'the PM\'s device takes P5 off its list (deleted) but keeps its own copy', gone ? undefined : await A.ev(async () => ({ disk: ((await window.idbGet('projects')) || []).map(p => p && p.id), page: ((window._crm && window._crm.projects) || []).map(p => p && p.id), gone: await window._gcLocalSafe.gone(), tomb: !!(window._gcIsTombstoned && window._gcIsTombstoned('projects', 'P5')), log: window._gcLocalSafe._log(), hooked: !!(window.idbSet && window.idbSet.__ls), pending: window._gcLocalSafe.pending().map(e => [e.id, e.why, Object.keys(e.f)]), parked: window._gcLocalSafe.parked().map(e => [e.id, e.parked]), online: navigator.onLine })));
  /* the admin opens ⚙ Admin settings → 🧩 Restore from team devices */
  await B.ev(() => window._gcAdm && window._gcAdm.open('localsafe'));
  let box = await waitFor(B, () => !!document.querySelector('[data-ls="ask"]'), null, 20000);
  if (!box) { await B.ev(() => { const d = document.createElement('div'); d.id = 'gc-ls-testbox'; d.style.cssText = 'position:fixed;inset:20px;overflow:auto;background:#fff;z-index:2147483000;padding:16px;border:1px solid #ccc'; document.body.appendChild(d); window._gcLocalSafe.render(d); }); box = await waitFor(B, () => !!document.querySelector('[data-ls="ask"]'), null, 20000); }
  ok(!!box, 'the admin opens 🧩 Restore from team devices');
  await L.handler({ httpMethod: 'POST', headers: { origin: 'http://app.local' }, body: JSON.stringify({ op: 'status', dev: 'Pshot0001', status: { n: 3, oldest: new Date(Date.now() - 45 * 60e3).toISOString(), reasons: { held: { n: 3, since: new Date(Date.now() - 45 * 60e3).toISOString() } }, lists: { projects: 3 }, role: 'Estimator', kind: 'phone' } }), queryStringParameters: {} });
  await B.page().selectOption('#gc-ls-key', 'projects').catch(() => {});
  await B.page().fill('#gc-ls-rid', 'P5');
  await B.page().click('[data-ls="ask"]');
  ok(await cloudWait(() => CALLS.some(c => c.who === 'Admin' && c.op === 'ask'), 15000), 'the admin asks the devices for P5');
  await A.ev(() => { window.__gcLsAskMs = 0; document.dispatchEvent(new Event('visibilitychange')); });
  const off5 = await cloudWait(() => CALLS.some(c => c.who === 'PM' && c.op === 'offer' && c.body.rec && c.body.rec.id === 'P5'), 30000);
  ok(off5, 'the PM\'s device (coming back to the app) offers its copy of P5');
  await B.page().click('[data-ls="refresh"]');
  const tbl = await waitFor(B, () => !!document.querySelector('.gc-ls-cmp [data-ls="restore"]'), null, 20000);
  ok(!!tbl, 'the admin sees the cloud (missing) and the device\'s copy side by side');
  const alertTxt = await B.ev(() => Array.from(document.querySelectorAll('.gc-ls-alert')).map(x => x.textContent));
  ok(alertTxt.some(t => /^⚠ Estimator on phone has 3 changes not saved to the cloud since/.test(t)), 'the admin screen lists devices with unsent changes', alertTxt);
  try { const el = B.page().locator('.gc-ls-alert').first(); await el.scrollIntoViewIfNeeded(); const bx = await el.boundingBox(); await B.page().screenshot({ path: path.join(SHOTS, 'admin-alert.png'), clip: { x: Math.max(0, bx.x - 20), y: Math.max(0, bx.y - 60), width: Math.min(1100, 1440 - Math.max(0, bx.x - 20)), height: 160 } }); } catch (e) { await B.page().screenshot({ path: path.join(SHOTS, 'admin-alert.png') }); }
  try { const el = B.page().locator('.gc-ls-cmp').first(); await el.scrollIntoViewIfNeeded(); const bx = await el.boundingBox(); await B.page().screenshot({ path: path.join(SHOTS, 'restore.png'), clip: { x: Math.max(0, bx.x - 20), y: Math.max(0, bx.y - 90), width: Math.min(1200, 1440 - Math.max(0, bx.x - 20)), height: Math.min(860, bx.height + 140) } }); } catch (e) { await B.page().screenshot({ path: path.join(SHOTS, 'restore.png') }); }
  if (!tbl) throw new Error('no compare table: ' + JSON.stringify(CALLS.filter(c => c.op === 'ask' || c.op === 'offer' || c.op === 'inbox').map(c => [c.who, c.method, c.op])));
  { const say = await B.ev(() => (document.querySelector('.gc-ls-mark') || {}).textContent || ''); ok(/^Somebody deleted this one on purpose .*Restore brings it back for everyone\.$/.test(say), 'the admin reads that somebody deleted it on purpose', say); }
  await B.ev(() => document.querySelector('.gc-ls-cmp [data-ls="restore"]').click());   /* a script's click: not a person's tap */
  await sleep(5000);
  ok(!job('P5'), 'a script "click" restores nothing (an admin must tap)');
  await B.page().locator('.gc-ls-cmp [data-ls="restore"]').first().click();
  const back = await cloudWait(() => !!job('P5'), 120000);
  ok(back && job('P5').name === 'Sample Fence', 'the admin\'s tap brings P5 back to the cloud (' + back + ' s)', back ? job('P5') : await B.ev(async () => ({ page: ((window._crm && window._crm.projects) || []).some(p => p && p.id === 'P5'), disk: ((await window.idbGet('projects')) || []).some(p => p && p.id === 'P5'), unsent: window._gcUnsent ? window._gcUnsent() : null, tomb: !!(window._gcIsTombstoned && window._gcIsTombstoned('projects', 'P5')), btn: (document.querySelector('.gc-ls-cmp [data-ls="restore"]') || {}).textContent })));
  const untomb = await cloudWait(() => !(cget('gc_tombstones') || {})['projects:P5'], 60000);
  ok(untomb, 'its delete mark is cleared in the cloud', { cloud: (cget('gc_tombstones') || {})['projects:P5'] || null, adminDevice: await B.ev(() => !!(window._gcIsTombstoned && window._gcIsTombstoned('projects', 'P5'))) });
  await A.ev(() => window._gcPullNow ? window._gcPullNow(true) : null);
  await sleep(10000);
  const onA = await waitFor(A, async () => ((await window.idbGet('projects')) || []).some(p => p && p.id === 'P5'), null, 90000);
  ok(!!job('P5') && !!onA, 'it stays back: still in the cloud after the PM\'s device pulls again, and on that device too', { cloud: !!job('P5'), cloudTomb: (cget('gc_tombstones') || {})['projects:P5'] || null, pm: await A.ev(async () => ({ disk: ((await window.idbGet('projects')) || []).map(p => p && p.id), tomb: !!(window._gcIsTombstoned && window._gcIsTombstoned('projects', 'P5')), ls: localStorage.getItem('gc_localsafe_restores'), log: window._gcLocalSafe._log().slice(-8) })) });
  /* patch LSDEAD: a merged sub is not brought back from here */
  cset('gc_sub_merges', { v: 1, merges: { S0: { dup: { id: 'S0', name: 'Sample Roof Co' }, mainId: 'S50', mainName: 'Sample Roofing', at: ago(1) } }, notSame: {} }); cset('gc_tombstones', Object.assign({}, cget('gc_tombstones') || {}, { 'vendors:S0': ago(1), 'subs:S0': ago(1) }));
  await B.page().selectOption('#gc-ls-key', 'vendors'); await B.page().fill('#gc-ls-rid', 'S0'); await B.page().click('[data-ls="ask"]'); await sleep(2500);
  const askS = (ADMKV.get('gc_ls_state').value.asks || []).find(x => x.rid === 'S0'); ok(!!askS, 'the admin asks for a sub that was merged');
  if (askS) ADMKV.set('gc_ls_offer_' + askS.id + '_dtest', { value: { ask: askS.id, key: 'vendors', rid: 'S0', dk: 'dtest', role: 'Office', kind: 'computer', at: new Date().toISOString(), rec: { id: 'S0', name: 'Sample Roof Co', trade: 'Roofing' } }, at: new Date().toISOString() });
  await B.page().click('[data-ls="refresh"]'); await waitFor(B, () => /was merged into/.test(document.body.innerText), null, 15000);
  const mg = await B.ev(id => { const e = document.querySelector('[data-ls-cmp="' + id + '"]'); return e ? { say: (e.querySelector('.gc-ls-mark') || {}).textContent, button: !!e.querySelector('[data-ls="restore"]') } : null; }, askS && askS.id);
  ok(mg && /^This one was merged into Sample Roofing\. .*tap Undo\.$/.test(mg.say) && !mg.button, 'it says whom it was merged into, and there is no Restore button', mg);
  try { const el = B.page().locator('[data-ls-cmp="' + askS.id + '"]').first(); await el.scrollIntoViewIfNeeded(); await B.page().screenshot({ path: path.join(SHOTS, 'merged.png') }); } catch (e) {}

  console.log('7 · a whole-list save from an older copy (the last write used to win)');
  /* two copies of the documents list: copy B has the newer decision on D1; then a screen saves its older copy A (the whole list) */
  const docOn = () => A.ev(async () => (((await window.idbGet('projectDocs')) || []).find(d => d && d.id === 'LSD1') || {}).status || '');
  const twoCopies = (off, tag) => A.ev(async ([off, tag]) => {
    const disk = (await window.idbGet('projectDocs')) || [];
    const base = disk.filter(d => d && d.id !== 'LSD1' && d.id !== 'LSD2');
    const old = new Date(Date.now() - 3600e3).toISOString(), now = new Date().toISOString();
    const A0 = base.concat([{ id: 'LSD1', pid: 'P1', name: 'Sample lien waiver ' + tag + '.pdf', status: 'Pending', updatedAt: old }, { id: 'LSD2', pid: 'P1', name: 'Sample photo ' + tag + '.jpg', updatedAt: old }]);
    await window.idbSet('projectDocs', A0);                                         /* both copies start from this */
    const copyA = JSON.parse(JSON.stringify(A0));
    const copyB = A0.map(d => d.id === 'LSD1' ? Object.assign({}, d, { status: 'Approved', decidedBy: 'Nick Gray', updatedAt: now }) : d);
    await window.idbSet('projectDocs', copyB);                                      /* the newer decision is saved */
    /* then the older copy — while a person is working (that is when screens save; the CRM then stamps every row that differs as new) */
    const act = window.__GC_IS_ACTIVE__; window.__GC_IS_ACTIVE__ = true; window.__gcLsGuardOff = off;
    try { await window.idbSet('projectDocs', copyA); } finally { window.__gcLsGuardOff = false; window.__GC_IS_ACTIVE__ = act; }
  }, [off, tag]);
  await twoCopies(true, 'a');
  ok((await docOn()) === 'Pending', 'reproduced (guard off): the older copy\'s save puts the decision back to Pending', await docOn());
  await twoCopies(false, 'b');
  ok((await docOn()) === 'Approved', 'fixed: the same save from the older copy keeps the newer decision', await docOn());
  ok((await A.ev(() => window._gcLocalSafe.guarded().n)) > 0, 'the save was counted as guarded (console: _gcLocalSafe.guarded())');

  console.log('6 · the rest');
  const dg = CALLS.filter(c => c.op === 'digest');
  ok(dg.length >= 1 && dg.every(c => !/Sample|Demo|9015550/.test(JSON.stringify(c.body)) && c.body.lists.projects && typeof c.body.lists.projects.n === 'number'), 'each device reported its list counts + hashes for the nightly check (no records)', dg.map(c => [c.who, c.body.lists && Object.keys(c.body.lists), c.body.lists && c.body.lists.projects]));
  const dlg = [].concat(A.dialogs, B.dialogs);
  ok(!dlg.length, 'no alert() / confirm() / prompt()', dlg);
  const errs = [].concat(A.errs, B.errs).filter(e => /localsafe|LocalSafe|lsHook|_gcLocalSafe/i.test(e));
  ok(!errs.length, 'no page errors from this patch', errs);
} catch (e) { ok(false, 'the test ran to the end', String(e && e.stack || e).slice(0, 600)); }
try { if (A) await A.close(); if (B) await B.close(); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
