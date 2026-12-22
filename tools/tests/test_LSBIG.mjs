// test_LSBIG.mjs <build-dir> [shot-dir] — owner 12/21, a screenshot: "📴 376 changes saved on this device — will send when the connection is
// fixed", "why isn't this working". A CRM page left open while newer versions went live, 376 changes on it, then a refresh. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const N = 376, OWNER = 'owner.lsbig@grayco-cs.com'; ACCOUNTS[OWNER] = { id: 'u-lsbig', name: 'Demo Owner LB', role: 'admin' };
const old = new Date(Date.now() - 3 * 864e5).toISOString();
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner LB', email: OWNER, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', Array.from({ length: 400 }, (_, i) => ({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo Customer ' + i, address: i + ' Demo St', type: 'Residential Reno', pm: 'Demo Owner LB', status: 'Active', updatedAt: old })));
['leads', 'schedule', 'invoices', 'projectDocs'].forEach(k => cset(k, [])); cset('gc_tombstones', {});
H.onFn('localsafe', () => ({ ok: true }));
const landed = () => (cget('projects') || []).filter(p => p.endDate === '2027-01-20').length;
const chip = A => A.ev(() => { const c = document.getElementById('gc-ls-chip'); return c ? c.textContent : ''; });
let A = null;
try {
  A = await computer('OwnerDesk', { build, init: () => { try { localStorage.setItem('gc_bootwatch_off', '1'); } catch (e) {} } });
  let VER = null; const p = A.page();
  await p.route(/\/version\.txt/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER }) : r.fallback());
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  const up = () => waitFor(A, () => (window._crm && window._crm.projects || []).length >= 400 && !!window._gcLocalSafe, null, 60000);
  await up();
  VER = String(await A.ev(() => window.__GC_BUILD_ID__)).replace(/^(\d+)\.(\d+)/, (_, a, b) => a + '.' + (+b + 1));   /* a newer version went live */
  await p.reload({ waitUntil: 'domcontentloaded' }); await up();
  await waitFor(A, () => window._gcStaleGate && window._gcStaleGate.state() === 'stale', null, 40000); await sleep(4000);
  await p.keyboard.press('Shift');
  await A.ev(n => { const o = {}; for (let i = 0; i < n; i++) o['P' + i] = q => { q.endDate = '2027-01-20'; }; return window._gcSubHub.saveProjects(o, { person: true }).then(() => 1); }, N);
  ok(await waitFor(A, n => window._gcLocalSafe.pending().filter(e => e.k === 'projects').length >= n, N, 40000), N + ' changes are kept on the device');
  /* owner 12/22: "i dont want error messages in my CRM … they just get fixed automatically" — nothing on screen, and it recovers by itself */
  await sleep(17000);
  const RED = () => { const v = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; };
    const byId = ['gc-ls-chip', 'gc-stalegate-note', 'gc-ctr-updating', 'gc-upd-pill', 'gc-nsp-warn', '_cloudWarn'].filter(i => { const e = document.getElementById(i); return e && v(e); });
    const txt = /saved on this device|not saved|out of date|reach the cloud|New version ready|will retry/i.test(document.body.innerText || ''); return { byId, txt }; };
  const r0 = await A.ev(RED); ok(!r0.byId.length && !r0.txt, 'no error box or message on the screen', r0);
  await A.ev(() => { ['gc-nsp-warn', '_cloudWarn', 'gc-upd-pill', 'gc-ctr-updating', 'gc-stalegate-note'].forEach(i => { if (document.getElementById(i)) return; const d = document.createElement('div'); d.id = i; d.textContent = 'x'; d.style.cssText = 'position:fixed;top:0;left:0;width:50px;height:20px'; document.body.appendChild(d); }); });
  ok(!(await A.ev(RED)).byId.length, 'the other save / update warnings never show either');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'quiet.png') });
  ok(landed() === 0, 'none are in the cloud yet');
  /* the owner's screenshot 12/22: Job Messages → Unsorted full of "Portal watch" and "Cloud saves" */
  const un = await A.ev(() => { const l = [['Portal watch', 'portalwatch'], ['Cloud saves', 'localsafe'], ['Demo Person', '']].map((x, i) => ({ id: 'MQ' + i, pid: x[1] || 'nojob', authorId: x[1] || 'u9', authorName: x[0], text: 'demo ' + i, at: new Date().toISOString(), source: x[1], tags: ['u1'], notify: [{ id: 'u1', e: 'owner.lsbig@grayco-cs.com', n: 'Demo Owner LB', why: 'mention' }] }));
    localStorage.setItem('gc_job_messages', JSON.stringify(l)); return { un: window._gcMsgUnsorted().map(m => m.id), me: window._gcJobMsgForMe().map(x => x.m.id) }; });
  ok(un.un.join() === 'MQ2' && !un.me.includes('MQ0') && !un.me.includes('MQ1'), "the robots' error messages are out of Unsorted and For you; a person's message stays", un);
  VER = null; const t = Date.now(); await p.reload({ waitUntil: 'domcontentloaded' });
  let done = 0; while (Date.now() - t < 170000 && !done) { if (landed() === N && await A.ev(() => !!window._gcLocalSafe && window._gcLocalSafe.pending().length === 0).catch(() => false)) done = Math.round((Date.now() - t) / 1000); await sleep(1000); }
  ok(done, 'once the page is current all ' + N + ' are in the cloud and the queue is empty (' + done + ' s)', { landed: landed(), left: await A.ev(() => window._gcLocalSafe.pending().length) });
  ok((cget('projects') || []).length === 400, 'no job is lost', (cget('projects') || []).length);
  /* 381 on 12/17, still 376 on 12/22: a queued field the CRM itself rewrites on every save can never "match", so the queue never emptied */
  await A.ev(n => { const f = window.idbSet, w = function(k, v){ const a = Array.prototype.slice.call(arguments); if (k === 'projects' && Array.isArray(v)) a[1] = v.map(r => { if (!r || !('_demoCalc' in r)) return r; const q = Object.assign({}, r); delete q._demoCalc; return q; }); return f.apply(this, a); }; Object.keys(f).forEach(k => { w[k] = f[k]; }); Object.defineProperty(window, 'idbSet', { configurable: true, get: () => w, set: () => {} });   /* (a wrapper arriving later must not take this one off) */
    const now = new Date().toISOString(), L = window._crm.projects.map((r, i) => i < n ? Object.assign({}, r, { _demoCalc: 'x' + i, updatedAt: now }) : r); return window._gcLocalSafe.capture('projects', 'held', L).then(() => 1); }, N);
  ok((await A.ev(() => window._gcLocalSafe.pending().length)) >= N, N + ' changes that can never match are queued');
  for (let i = 0; i < 4; i++) { await A.ev(() => window._gcLocalSafe.flush('foreground')); await sleep(1500); }
  const z = await A.ev(() => ({ left: window._gcLocalSafe.pending().length, kept: window._gcLocalSafe.parked().length }));
  const inCloud = (cget('projects') || []).filter(x => '_demoCalc' in x).length;
  ok(z.left === 0 && z.kept >= N, 'after the cloud took the list 3 times the queue is empty, and every one is still kept in the backup', { ...z, inCloud });
  ok((cget('projects') || []).length === 400 && landed() === N, 'the jobs in the cloud are untouched');
  /* an edit older than an archive, looked at by an ordinary save's own check first (not a full retry): kept in the backup, not "sent" */
  const old3 = await A.ev(async () => { const L = await window.idbGet('projects'), t = Date.now() - 6e5, at = new Date(t).toISOString(), id = 'P390'; await window.idbSet('projects', L.map(p => p.id === id ? Object.assign({}, p, { archived: true, archivedAt: new Date().toISOString(), status: 'Archived' }) : p));
    window.GCLocalSafeCore.addEntries(window._gcLocalSafe._ob(), [{ k: 'projects', id, f: { name: 'Old queued name' }, was: { name: null }, at: { name: at }, u: at, t, why: 'offline' }], 'offline', t);
    window._gcLocalSafe.ok('projects'); await new Promise(r => setTimeout(r, 2500)); return { parked: window._gcLocalSafe.parked().some(e => e.id === id), left: window._gcLocalSafe.pending().some(e => e.id === id) }; });
  ok(old3.parked && !old3.left, 'an edit older than an archive is kept in the backup, never counted as sent', old3);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
try { await A.close(); } catch (e) {}
console.log(`LSBIG ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
