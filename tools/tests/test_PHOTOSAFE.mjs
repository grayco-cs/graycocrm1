// test_PHOTOSAFE.mjs [repo] — patch PHOTOSAFE in the real page: a PM's phone and the office's computer are open on the same job; the PM's save is slow on
// its way (weak signal) when the office adds a photo. Both photos stay on the job, also for a third look at the page. The quick races of the servers and
// the list code are in test_PHOTOSAFE_fn.mjs. Made-up people and jobs; nothing leaves this computer.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href), { sleep } = H;
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
let pass = 0, fail = 0; const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary' }]);
H.cset('projects', [{ id: 'P1', autoPO: 'R1', po: 'R1', name: 'Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN', pm: 'Demo PM', status: 'In Progress', contract: 1000 }]);
for (const k of ['customers', 'leads', 'estimates', 'schedule', 'dailyLogs', 'cos', 'invs', 'expenses', 'punch', 'projectDocs', 'timesheets', 'gc_photos', 'gc_jobchat']) H.cset(k, []);
const rows = () => { let v = H.cget('gc_photos') || []; if (typeof v === 'string') v = JSON.parse(v); return v.filter(r => r && r.jobId === 'P1' && !r.deleted); };
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(150); } return false; };
const errs = [], open = async (who, em, mobile) => { const C = await H.computer(who, { build, mobile }); C.page().on('pageerror', e => errs.push(who + ': ' + String(e.message).slice(0, 160))); await H.signIn(C, em, 30000); await H.waitFor(C, () => (window._crm && window._crm.projects || []).length === 1, null, 40000); return C; };
const A = await open('PM', PM, true), B = await open('Office', AD, false); await sleep(5000);
const add = (C, color) => C.page().evaluate(async color => { if (window.__gcFG) { window.__gcFG.lastInput = Date.now(); } const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 320, 240);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); return window._gcPhotos.capture('P1', [new File([b], 'site.jpg', { type: 'image/jpeg' })], 'During', { customer: false }); }, color);
const st = C => C.page().evaluate(() => Promise.resolve(window._gcPhotos.status()).then(s => ({ dirty: s.dirty, err: s.errors, guard: window.__gcIfSame && { sent: window.__gcIfSame.sent, raced: window.__gcIfSame.raced } })));
let held = 0, let_go = 0; await A.ctx.route(u => /supabase\.co$/.test(new URL(u).host) && /gc_kv/.test(u), async r => { const q = r.request(); if (!held && /POST|PATCH/.test(q.method()) && /gc_photos/.test(q.url() + (q.postData() || '').slice(0, 300))) { held = Date.now(); while (!let_go) await sleep(50); } return r.fallback(); });
await add(A, '#2563eb'); ok(await until(() => held, 45000), 'the PM\'s photo is on its way (weak signal)');
await add(B, '#16a34a'); ok(await until(() => rows().some(r => r.by === 'Ada Admin' && r.ref), 45000), 'the office adds a photo: it is on the job');
const office = rows().find(r => r.by === 'Ada Admin' && r.ref) || {}; let_go = 1;
ok(await until(() => rows().some(r => r.by === 'Demo PM'), 30000), 'the PM\'s photo arrives'); ok(rows().some(r => r.id === office.id), 'and the office\'s photo is still there', { rows: rows().map(r => r.by), pm: await st(A) });
await sleep(4000); ok(await until(async () => rows().length === 2 && rows().every(r => r.ref) && !(await st(A)).dirty.photos && !(await st(B)).dirty.photos, 30000), 'both are there, both pages say sent', { rows: rows().map(r => [r.by, !!r.ref]), a: await st(A), b: await st(B) });
await A.page().evaluate(() => window._gcPhotos.sync()).catch(() => {}); ok(await until(() => A.page().evaluate(() => window._gcPhotoStats && window._gcPhotoStats('P1').total === 2), 20000), 'the PM\'s phone shows both on the job'); ok(!errs.length, 'no page error', errs);
console.log('     ' + JSON.stringify(await st(A))); console.log(`PHOTOSAFE (page): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
