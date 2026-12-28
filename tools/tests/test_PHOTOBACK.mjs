// test_PHOTOBACK.mjs [repo] — 12/28: a PM takes a job photo with no signal, then the signal comes back with the app open. The photo has to reach the
// company by itself: the picture AND its line on the job (what every other computer reads), and a second sign-in must find it on the job.
// Made-up people and jobs; nothing leaves this computer.   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PHOTOBACK.mjs .
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href), { sleep } = H;
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
let pass = 0, fail = 0; const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
H.resetCloud(); H.cset('users', [{ id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary' }]);
H.cset('projects', ['P1', 'P2'].map((id, i) => ({ id, autoPO: 'R' + (i + 1), po: 'R' + (i + 1), name: i ? 'Sample Bath' : 'Sample Kitchen', client: 'Kim Sample', address: '2' + i + ' Sample Rd, Memphis, TN', pm: 'Demo PM', status: 'In Progress', contract: 1000 })));
for (const k of ['customers', 'leads', 'estimates', 'schedule', 'dailyLogs', 'cos', 'invs', 'expenses', 'punch', 'projectDocs', 'timesheets', 'gc_photos']) H.cset(k, []);
const rows = () => (H.cget('gc_photos') || []).filter(r => r && r.jobId === 'P1' && r.ref && !r.deleted);
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return (Date.now() - t0) / 1000 || 0.1; await sleep(400); } return 0; };
const A = await H.computer('PM', { build, mobile: true }); await H.signIn(A, PM, 30000);
await H.waitFor(A, () => (window._crm && window._crm.projects || []).length === 2, null, 40000); await sleep(4000);
/* a picture for the job, the way the camera page hands it over */
const add = (job, color) => A.page().evaluate(async ([job, color]) => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 320, 240); x.fillStyle = '#fff'; x.fillRect(40, 40, 90, 70);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); const F = new File([b], 'site.jpg', { type: 'image/jpeg' }); const r = await window._gcPhotos.capture(job, [F], 'During', { customer: false }); return r; }, [job, color]);
const st = () => A.page().evaluate(() => { const b = document.querySelector('#gcu-sync'); return b ? b.textContent : ''; });
await A.ctx.setOffline(true); await A.page().tap('#gc-fh-tabs [data-t="home"]').catch(() => {}); /* the person's finger */ const a1 = await add('P1', '#2563eb'); /* walks on, phone in the hand */ await sleep(8000); await A.page().evaluate(() => { if (window.__gcFG && window.__gcFG.lastInput) window.__gcFG.lastInput -= 60000; }); /* = a minute without a tap */ ok(!!a1, 'no signal: the photo is taken in', a1); ok(rows().length === 0, 'nothing in the company yet');
await A.ctx.setOffline(false); const t = await until(() => rows().length === 1, 45000); ok(t > 0, 'signal back: the picture and its line on the job reach the company by themselves within 45 s', { storage: H.storage.size, st: await A.page().evaluate(() => window._gcPhotos.status()), on: await A.page().evaluate(() => navigator.onLine) }); if (t) console.log('     after ' + t + ' s');
const B = await H.computer('PM', { build, mobile: true }); await H.signIn(B, PM, 30000); await H.waitFor(B, () => (window._crm && window._crm.projects || []).length === 2, null, 40000);
ok(await until(() => B.page().evaluate(async () => { try { await window._gcPhotos.sync(); } catch (e) {} return !!(window._gcPhotoStats && window._gcPhotoStats('P1').total === 1); }), 30000) > 0, 'a second sign-in finds it on the job');
console.log(`PHOTOBACK: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
