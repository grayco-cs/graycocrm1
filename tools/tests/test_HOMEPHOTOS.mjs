// test_HOMEPHOTOS.mjs <build-dir> — patch HOMEPHOTOS + HOMEBTNS (owner 12/23: "I need the Grayco photos button to be a button on app home page and
// once I take photos from there then I have to create the project and enter information in so then I can save. If no welcome text has already been
// made then that's when we will do it." · "4 max … let them select their own main button widgets"). Real taps on a phone, made-up data, no live site.
//   A. PM: 📸 GrayCo Photos → 2 photos → ＋ New job → name, phone, address, type → Save → the job has the 2 photos; left without saving → "waiting for
//      a job" on Home, also after the app was closed → pick a job; with no signal → on the phone, uploaded when it is back.
//   E. At an appointment: his appointments are on the sheet; the same phone typed brings the job up; no second job; another PM's is never named.
//   B. The welcome (the real server file, nothing sent): that job → ONE welcome; an appointment → ONE; a customer who had one → none.
//   C. The four buttons: Photos and New job first; one changed; still there after the app was closed and on a second phone; a 5th is refused.
//   D. A superintendent: Clock in, Photos, Daily log, My day; without Clock in on top the clock line is still there. Another role: his own four.
// Usage: node tools/tests/test_HOMEPHOTOS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import { deflateSync } from 'zlib'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H, require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'AEBCD', SHOTS = process.env.SHOTS || '', ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = byId('u-wesley'), PM = byId('u-pm'), at = new Date().toISOString(), OLD = '2026-06-01T15:00:00Z';
function seed(role, pay){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: role || 'Project Manager', payType: pay, title: 'Project Manager', phone: '9015552003', active: true }]);
  H.cset('projects', [{ id: 'P1', autoPO: 'D1001', name: 'Demo Mine Job', client: 'Sample Customer', address: '1 Demo St, Memphis, TN 38103', pm: 'Demo PM', superintendent: 'Demo PM', status: 'active', type: 'Remodel', createdAt: OLD, updatedAt: at }]);
  for (const k of ['leads', 'subs', 'vendors', 'schedule', 'customers', 'projectDocs', 'punch', 'timesheets', 'gc_photos']) H.cset(k, []);
}
const IPH = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()`;
async function settle(c){
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000); await sleep(4000);
  await c.ev(() => document.querySelectorAll('#gc-ai-day,#_gcHelpWelcome,#gc-update-bar,#gc-bw-update').forEach(x => x.remove()));
}
async function open(email, name){
  const c = await H.computer(name || 'Phone', { build: BUILD, mobile: true, init: IPH }); c.chooser = null; await H.signIn(c, email, 45000);
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  c.page().on('filechooser', f => { c.chooser = f; }); await settle(c); return c;
}
const tap = async (c, sel, ms) => { const b = await c.ev(sel => { const e = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length).pop(); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!b) return false; await c.page().touchscreen.tap(b.x, b.y); await sleep(ms || 900); return true; };
const type = async (c, sel, v) => { await tap(c, sel, 200); await c.page().keyboard.type(v, { delay: 15 }); };
const text = (c, sel) => c.ev(sel => { const e = document.querySelector(sel); return e && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ') : ''; }, sel);
/* a made-up picture: a small PNG, each one its own colour */
let PN = 0; const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const pic = () => { const w = 160, h = 120, n = ++PN, raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = (n * 67 + x) % 256; raw[i + 1] = (n * 31 + y) % 256; raw[i + 2] = 120; } const ck = (t, d) => { const L = Buffer.alloc(4), C = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); L.writeUInt32BE(d.length); C.writeUInt32BE(crc(td)); return Buffer.concat([L, td, C]); }; const I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I[8] = 8; I[9] = 2; return { name: 'demo' + n + '.png', mimeType: 'image/png', buffer: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ck('IHDR', I), ck('IDAT', deflateSync(raw)), ck('IEND', Buffer.alloc(0))]) }; };
const until = async (f, ms) => { for (const t0 = Date.now(); Date.now() - t0 < (ms || 40000);) { const v = await f(); if (v) return v; await sleep(700); } return null; };
const photosOf = pid => (H.cget('gc_photos') || []).filter(x => x.jobId === pid && x.ref && !x.deleted), jobOf = n => (H.cget('projects') || []).find(p => p.client === n);
const row = c => c.ev(() => [...document.querySelectorAll('#_gcJobPick .gc-hq-b')].map(b => ({ id: b.dataset.hq, l: b.querySelector('.l').textContent, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })));
async function shoot(c, n){ /* the camera button, then "2 photos taken" */ c.chooser = null; await tap(c, '#_gcJobPick .gc-hq-b[data-hq="photo"]'); if (!c.chooser) return false; await c.chooser.setFiles(Array.from({ length: c.chooser.isMultiple() ? n : 1 }, pic)); await sleep(1500);
  if (!(await c.ev(() => !!document.querySelector('#gc-ps-page .thumbs')))) return false; const have = await c.ev(() => document.querySelectorAll('#gc-ps-page .thumbs img').length);
  if (have < n) { c.chooser = null; await tap(c, '#gc-ps-page label.big'); if (c.chooser) await c.chooser.setFiles(Array.from({ length: n - have }, pic)); await sleep(1500); } return true; }
const REC = {};

if (ONLY.includes('A')) {
  console.log('A. PM: photos from Home, then the job');
  seed(); const c = await open(PM); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/home_pm.png' });
  ok(await shoot(c, 2), 'one tap on 📸 GrayCo Photos opens the camera, then the photos show'); let t = await text(c, '#gc-ps-page');
  ok(/2 photos/.test(t) && /＋ New job/.test(t) && /Demo Mine Job/.test(t), 'the sheet: 2 photos, ＋ New job, his jobs', t); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/photos_sheet.png' });
  await tap(c, '#gc-ps-page [data-ps-newjob]'); t = await text(c, '.gc-fh-sheet .in'); ok(/these 2 photos/.test(t) && !/\$|contract/i.test(t), 'the ＋ New job form (no money in it)', t);
  const lb = await c.ev(() => [...document.querySelectorAll('.gc-fh-sheet label')].map(x => x.textContent.trim())); ok(lb.join('|') === 'Name|Address|Phone|E-mail|Type of job|Notes (optional)', 'short: name, address, phone, e-mail, type of job, notes and nothing else', lb);
  await type(c, '#gc-aj-name', 'Nora'); await tap(c, '.gc-fh-sheet [data-go]', 900); t = await text(c, '.gc-fh-sheet .in'); ok(/Still needed: the address, a phone or e-mail/.test(t) && !(await c.ev(() => window._crm.projects.length > 1)), 'not saved yet: it says what is still needed', t.slice(-160)); await c.ev(() => { document.querySelector('#gc-aj-name').value = ''; });
  await type(c, '#gc-aj-name', 'Nora Newman'); await type(c, '#gc-aj-phone', '9015557301'); await type(c, '#gc-aj-addr', '9 Sample Oak St, Memphis, TN 38103'); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/photos_newjob.png' });
  await tap(c, '.gc-fh-sheet [data-go]', 3000); const p = await until(() => jobOf('Nora Newman')); ok(p && p.clientPhone && p.pm === 'Demo PM', 'Save makes the job (his)', p && { n: p.name, pm: p.pm });
  ok(p && (await until(() => photosOf(p.id).length === 2)), 'both photos are on it in the cloud', p && photosOf(p.id).length); t = await text(c, '#gcuOv'); ok(/Nora Newman|Sample Oak/.test(t), 'and the job’s photos are on the screen', t.slice(0, 200));
  ok(p && p.createdFrom === 'GrayCo Photos (phone Home)' && Math.abs(Date.now() - Date.parse(p.createdAt)) < 180000, 'in the cloud it says it was made from photos, and the moment it was saved (the welcome sender reads both)', p && { f: p.createdFrom, at: p.createdAt });
  REC.photoJob = p; REC.photos = p ? photosOf(p.id) : [];
  ok(!(await c.ev(() => window._gcPhotos.hold.all().then(l => l.length))), 'nothing is left waiting'); await c.ev(() => window._gcPhotos.close()); await sleep(800);
  /* walked away without a job */
  await shoot(c, 2); await tap(c, '#gc-ps-page [data-ps-back]', 1500); ok(/2 photos waiting for a job/.test(await text(c, '#gc-ps-wait')), 'left without saving: “2 photos waiting for a job” on Home');
  await c.page().reload(); await settle(c); await sleep(4000); ok(/2 photos waiting for a job/.test(await text(c, '#gc-ps-wait')), 'still there after the app was closed'); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/photos_waiting.png' });
  await tap(c, '#gc-ps-wait', 1500); await tap(c, '#gc-ps-page [data-ps-ph="1"]', 300); await tap(c, '#gc-ps-page [data-ps-job="P1"]', 2500);
  ok(await until(() => photosOf('P1').length === 1), 'the ticked one goes on the job he taps'); ok(/1 more waiting/.test(await text(c, '#gc-ps-page')), 'the other one still waits'); await tap(c, '#gc-ps-page [data-ps-wait]', 1500); await tap(c, '#gc-ps-page [data-ps-job="P1"]', 2500);
  ok(await until(() => photosOf('P1').length === 2) && !(await c.ev(() => !!document.getElementById('gc-ps-wait'))), 'then it too, and the line on Home is gone'); await tap(c, '#gc-ps-page [data-ps-home]');
  /* no signal */
  const cut = r => r.abort('internetdisconnected'); await c.page().route('**/*', cut); await c.ctx.setOffline(true); await shoot(c, 2); await tap(c, '#gc-ps-page [data-ps-newjob]'); await type(c, '#gc-aj-name', 'Otto Offline'); await type(c, '#gc-aj-phone', '9015557302'); await type(c, '#gc-aj-addr', '12 Sample Elm St, Memphis, TN 38103'); await tap(c, '.gc-fh-sheet [data-go]', 4000);
  const lp = await c.ev(() => { const p = (window._crm.projects || []).find(x => x.client === 'Otto Offline'); return p ? { id: p.id, n: window._gcPhotos.psJobPhotos(p.id).length } : null; }); ok(lp && lp.n === 2 && !jobOf('Otto Offline'), 'no signal: the job and its 2 photos are on the phone', lp);
  await c.page().unroute('**/*', cut); await c.ctx.setOffline(false); await c.ev(() => window.dispatchEvent(new Event('online'))); ok(await until(() => jobOf('Otto Offline') && lp && photosOf(lp.id).length === 2, 90000), 'the signal is back: both are in the cloud', { j: !!jobOf('Otto Offline'), n: lp && photosOf(lp.id).length });
  ok(!(c.errors || []).filter(e => /homebtns|phonesimple|PHONESIMPLE|HOMEBTNS/i.test(e)).length, 'no errors', (c.errors || []).slice(0, 3)); await c.close();
}
if (ONLY.includes('C')) {
  console.log('C. The four buttons');
  seed(); let c = await open(PM), r = await row(c);
  ok(r.length === 4 && r[0].id === 'photo' && r[1].id === 'addjob' && !r.some(x => /clock|log/.test(x.id)), 'a PM: exactly 4, GrayCo Photos and New job first', r); ok(new Set(r.map(x => x.w + 'x' + x.h)).size === 1 && r[0].h >= 44, 'all four the same size', r);
  const rest = await text(c, '#_gcJobPick .gc-hq-rest'); ok(/Update a job/.test(rest) && /Bid portal/.test(rest) && !/GrayCo Photos/.test(rest), 'the other buttons are right below', rest);
  await tap(c, '[data-hq-edit]'); let t = await text(c, '#gc-ps-page'); ok(/On top \(4 of 4\)/i.test(t) && /Update a job/.test(t) && !/View as|💵 Money/.test(t), 'Edit buttons: his four, and only what he has', t.slice(300)); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/edit_buttons.png' });
  await tap(c, '#gc-ps-page [data-hq-add="msgs"]'); ok(/4 at most: take one off first/.test(await text(c, '#gc-ps-page')) && (await c.ev(() => window._gcHomeBtns.row().length)) === 4, 'a 5th is refused, with a line that says why');
  await tap(c, '#gc-ps-page [data-hq-off="3"]'); await tap(c, '#gc-ps-page [data-hq-add="msgs"]'); await tap(c, '#gc-ps-page [data-hq-up="3"]'); await tap(c, '#gc-ps-page [data-ps-back]', 2500);
  const want = r.slice(0, 2).map(x => x.id).concat('msgs', r[2].id).join(); r = await row(c); ok(r.map(x => x.id).join() === want, 'one changed and moved up: on Home at once', { r: r.map(x => x.id), want });
  await sleep(2500); await c.page().reload(); await settle(c); ok((await row(c)).map(x => x.id).join() === want, 'still there after the app was closed');
  const d = await open(PM, 'Phone 2'); await sleep(2500); ok((await row(d)).map(x => x.id).join() === want, 'his other phone has them', (await row(d)).map(x => x.id)); await d.close();
  await tap(c, '[data-hq-edit]'); await tap(c, '#gc-ps-page [data-hq-usual]'); await tap(c, '#gc-ps-page [data-ps-back]', 2500); ok((await row(c)).map(x => x.id).slice(0, 2).join() === 'photo,addjob' && !(await row(c)).some(x => x.id === 'msgs'), 'Back to the usual');
  ok(await tap(c, '#_gcJobPick .gc-hq-b[data-hq="addjob"]', 1200) && /＋ Add job/.test(await text(c, '.gc-fh-sheet .in')), '＋ New job opens the form'); await c.close();
}
if (ONLY.includes('D')) {
  console.log('D. Superintendent, admin');
  seed('Superintendent', 'hourly'); let c = await open(PM), r = await row(c); ok(r.length === 4 && r.map(x => x.id).slice(0, 3).join() === 'clock,photo,log' && /my day|my schedule/i.test(r[3].l), 'a superintendent: Clock in, Photos, Daily log, My day', r); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/home_super.png' });
  ok(!/Money|View as|Bid portal|Estimate/.test(await c.ev(() => window._gcHomeBtns.list().join('|') + document.querySelector('#_gcJobPick').innerText)), 'nothing his role may not use', await c.ev(() => window._gcHomeBtns.list()));
  await tap(c, '[data-hq-edit]'); await tap(c, '#gc-ps-page [data-hq-off="0"]'); await tap(c, '#gc-ps-page [data-ps-back]', 2500); r = await row(c); const k = await text(c, '#_gcJobPick .gc-hq-clk'); ok(r.length === 3 && /clock/i.test(k), 'Clock in taken off the top: the clock line is still there', { r: r.map(x => x.id), k });
  /* the right to a button is lost */
  await c.ev(() => window._gcHomeBtns.set(['photo', 'money', 'log'])); await sleep(2000); r = await row(c); ok(r.map(x => x.id).join() === 'photo,log', 'a button his role may not use drops out', r.map(x => x.id + ' ' + x.l)); await c.close();
  seed(); c = await open(ADMIN, 'Owner phone'); r = await row(c); ok(r.length === 4 && r[0].id === 'photo' && r[1].id === 'addjob', 'an admin: the same first two', r); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/home_admin.png' }); await c.close();
}
if (ONLY.includes('E')) {
  console.log('E. At an appointment: what is already in comes up, no second job');
  const day = new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10), ld = (id, name, pm, address, phone) => ({ id, name, client: name, stage: 'New Lead', source: 'Website', address, phone, pm, createdBy: pm, createdAt: at, updatedAt: at }), ap = (id, x) => ({ id, type: 'appointment', apptKind: 'Estimate', title: 'Estimate', date: day, time: '10:00 AM', assignee: 'Demo PM', by: 'Demo PM', createdAt: at, updatedAt: at, ...x });
  seed(); H.cset('projects', [...H.cget('projects'), { id: 'P2', name: 'Anna Appointed – Roofing', client: 'Anna Appointed', clientPhone: '9015557411', address: '40 Sample Pine Rd, Memphis, TN 38103', pm: 'Demo PM', status: 'Bidding', createdAt: at, updatedAt: at }, { id: 'P9', name: 'Zeta Zebra Job', client: 'Zeta Zebra', clientPhone: '9015557499', address: '90 Sample Zinnia Rd, Memphis, TN 38103', pm: 'Zed Other', status: 'active', createdAt: at, updatedAt: at }]);
  H.cset('leads', [ld('L1', 'Lee Leadman', 'Demo PM', '50 Sample Birch Rd, Memphis, TN 38103', '9015557412'), ld('L9', 'Yara Yellow', 'Zed Other', '95 Sample Yucca Rd, Memphis, TN 38103', '9015557498')]);
  H.cset('schedule', [ap('S1', { pid: 'P2', title: 'Estimate — Anna Appointed' }), ap('S2', { leadId: 'L1', title: 'Estimate — Lee Leadman' })]);
  const c = await open(PM), n = () => c.ev(() => window._crm.projects.length), n0 = await n(); await shoot(c, 2); let t = await text(c, '#gc-ps-page');
  ok(/My appointments/i.test(t) && /Anna Appointed/.test(t) && /Lee Leadman/.test(t) && !/Zebra|Yara|Zed Other/.test(t), 'his two appointments are on the sheet; another PM’s job and lead are not', t);
  /* he types it anyway: the phone matches the appointment's job */
  await tap(c, '#gc-ps-page [data-ps-newjob]'); await type(c, '#gc-aj-phone', '901-555-7411'); t = await text(c, '#gc-aj-has'); ok(/Anna Appointed/.test(t) && /same phone/.test(t), 'New job, the same phone typed: the job of that appointment comes up', t); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/photos_match.png' });
  await type(c, '#gc-aj-name', 'Ann Appoint'); await type(c, '#gc-aj-email', 'ann@example.com'); await type(c, '#gc-aj-addr', '40 Sample Pine Rd'); await tap(c, '.gc-fh-sheet [data-go]', 900); t = await text(c, '.gc-fh-sheet .in'); ok(/Tap the one that is already in/.test(t) && (await n()) === n0, 'Save does not make a second one', t.slice(-160));
  await tap(c, '.gc-fh-sheet [data-aj-is="job:P2"]', 2500); ok(await until(() => photosOf('P2').length === 2) && (await n()) === n0, 'tapped: both photos are on that job, no second job', { p2: photosOf('P2').length, n: await n(), n0 }); await tap(c, '#gc-ps-page [data-ps-home]', 1200);
  /* the appointment of a lead that has no job yet: one tap fills the form */
  await shoot(c, 1); await tap(c, '#gc-ps-page [data-ps-from="lead:L1"]', 4000); const v = await c.ev(() => ['name', 'addr', 'phone', 'email'].map(k => document.querySelector('#gc-aj-' + k).value)); ok(!v[3] && v[0] === 'Lee Leadman' && /50 Sample Birch/.test(v[1]) && /7412/.test(v[2]), 'a lead’s appointment tapped: the form is filled in', v);
  await tap(c, '.gc-fh-sheet [data-go]', 3000); const j = await until(() => jobOf('Lee Leadman')); ok(j && j.leadId === 'L1' && (await until(() => photosOf(j.id).length === 1)), 'Save: one job, tied to that lead, the photo on it', j && { l: j.leadId, n: photosOf(j.id).length }); await c.ev(() => window._gcPhotos.close()); await sleep(800);
  await shoot(c, 1); t = await c.ev(() => [...document.querySelectorAll('#gc-ps-page [data-ps-from]')].map(x => x.textContent).join('|')); ok(!/Lee Leadman/.test(t), 'the next time it is the job, not a new one again', t);
  /* another PM's: said, never named */
  await tap(c, '#gc-ps-page [data-ps-newjob]'); await sleep(3500); ok(await c.ev(() => ['name', 'addr', 'phone', 'email'].every(k => !document.querySelector('#gc-aj-' + k).value)), 'the next new job starts empty: nothing of the customer before it'); for (const [ph, w] of [['9015557499', 'job'], ['9015557498', 'lead']]) { await c.ev(() => { document.querySelector('#gc-aj-phone').value = ''; }); await type(c, '#gc-aj-phone', ph); t = await text(c, '#gc-aj-has'); ok(t.trim() === 'This may already be in the CRM. Ask the office.', 'another PM’s ' + w + ': one plain line, no name', t); }
  await tap(c, '.gc-fh-sheet [data-x]', 900); await tap(c, '#gc-ps-page [data-ps-back]', 1500); ok(/1 photo waiting for a job/.test(await text(c, '#gc-ps-wait')), 'backed out of the form: the photo still waits on Home'); await c.close();
}
if (ONLY.includes('B')) {
  console.log('B. The welcome text (the server’s own file; every send is caught here)');
  const SRC = path.join(ROOT, 'netlify/functions'), KV = new Map(), SMS = [], PORTAL = []; let TICK = 0, T = Date.parse(new Date().toISOString().slice(0, 10) + 'T17:00:00Z'); while (/Sat|Sun/.test(new Date(T).toUTCString())) T += 864e5;
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
  ['ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'APPT_WELCOME_OFF', 'URL', 'DEPLOY_PRIME_URL', 'TWILIO_LOCAL_NUMBERS'].forEach(k => { delete process.env[k]; });
  const J = (st, b) => ({ ok: st < 300, status: st, headers: { get: () => 'application/json' }, json: async () => b, text: async () => JSON.stringify(b), clone(){ return this; } }), stampN = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString(), setKv = (k, v) => KV.set(k, { value: v, updated_at: stampN() });
  const real = global.fetch; global.fetch = async (url, init = {}) => { const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase(); if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); } if (u.host === 'api.resend.com') return J(200, { id: 'm' }); if (u.host !== 'sb.test') return J(200, {});
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205' }); if (u.pathname === '/rest/v1/gc_portal') { const q = (u.searchParams.get('project_id') || '').slice(3); if (m === 'POST') { PORTAL.push(JSON.parse(init.body)); return J(201, null); } return J(200, PORTAL.filter(r => !q || r.project_id === q)); } if (u.pathname !== '/rest/v1/gc_kv') return J(200, []);
    const kq = u.searchParams.get('key') || '', one = k => ({ key: k, ...KV.get(k) }); if (m === 'GET') return J(200, kq.startsWith('in.(') ? kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')).filter(k => KV.has(k)).map(one) : KV.has(kq.replace(/^eq\./, '')) ? [one(kq.replace(/^eq\./, ''))] : []);
    const b = JSON.parse(init.body || '{}'), k = kq.replace(/^eq\./, ''); if (m === 'PATCH') { const r = KV.get(k), a = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (a && r.updated_at !== a)) return J(200, []); setKv(k, b.value); return J(200, [{ key: k }]); }
    const L = Array.isArray(b) ? b : [b], pf = String((init.headers || {}).Prefer || ''); if (/ignore-duplicates/.test(pf) && L.every(x => KV.has(x.key))) return J(201, []); L.forEach(x => setKv(x.key, x.value)); return J(201, /representation/.test(pf) ? L : null); };
  require(path.join(SRC, '_lib/pause.js')).install(); const M = n => require(path.join(SRC, '_lib/' + n)), WL = M('welcome.js'), clock = () => T; WL._D.now = clock; M('smsalert.js')._D.now = clock; M('custquiet.js')._t.setNow(clock); M('pause.js')._clock.now = clock; M('golive.js')._D.now = clock; WL._D.contactOff = async () => ({ text: false, email: false });
  const now = () => new Date(T).toISOString(), tick = async () => { M('pause.js').reset(); await WL.tick({}); }, to = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d)), isW = x => /^Welcome to GrayCo/.test(x.Body);
  const U = [{ id: 'u2', name: 'Demo PM', email: 'pat@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', phone: '9015552003', active: true }]; let P = [{ id: 'P-old', name: 'Old Roof', client: 'Ellen Oldham', clientPhone: '9015557100', status: 'active', pm: 'Demo PM', createdAt: OLD }], PHS = [], SC = [], L = [];
  const save = () => { setKv('users', U); setKv('projects', P); setKv('gc_photos', PHS); setKv('schedule', SC); setKv('leads', L); setKv('customers', [{ id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', created: '2026-05-01' }]); };
  setKv('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' }); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_sign_requests', []); save(); await tick(); T += 3e5; await tick();
  /* (a) the records the phone really made in part A (their own fields; this run's clock) */
  const pj = REC.photoJob || { id: 'P-new', name: 'Nora Newman – Residential Reno', client: 'Nora Newman', clientPhone: '9015557301', address: '9 Sample Oak St', type: 'Residential Reno', status: 'Bidding', stage: 'Bidding', source: 'field', pm: 'Demo PM' };
  T += 6e5; P.push({ ...pj, createdAt: now(), updatedAt: now() }); PHS = (REC.photos && REC.photos.length ? REC.photos : [{ id: 'x1' }, { id: 'x2' }]).map(x => ({ ...x, jobId: pj.id, at: now() })); save(); T += 6e5; await tick(); await tick();
  /* whether it goes while the job is still in Bidding is the sender's own rule (its own test); never more than one, and one for sure once it moves on */
  ok(to('9015557301').length <= 1, '(a) the job made from photos, in Bidding: never more than one', to('9015557301').length);
  Object.assign(P[P.length - 1], { status: 'Estimating', stage: 'Estimating', updatedAt: now() }); save(); T += 6e5; await tick(); T += 6e5; await tick(); await tick();
  ok(to('9015557301').length === 1 && isW(to('9015557301')[0]) && /portal\.grayco-cs\.com\/#t=/.test(to('9015557301')[0].Body), 'it moves to Estimating: ONE welcome text with the portal link', to('9015557301').map(x => x.Body.slice(0, 60)));
  P.push({ ...pj, id: 'P-again', name: 'Nora Newman – Gutters', status: 'Estimating', stage: 'Estimating', createdAt: now() }); PHS.push({ id: 'x3', jobId: 'P-again', at: now() }); save(); T += 6e5; await tick(); await tick(); ok(to('9015557301').filter(isW).length === 1, 'photos on a second job of the same customer: no second welcome');
  /* (b) an appointment */
  const soon = new Date(T + 6 * 864e5).toISOString().slice(0, 10); L.push({ id: 'L-1', name: 'Abe Added', contactName: 'Abe Added', client: 'Abe Added', phone: '9015557402', source: 'Phone', stage: 'New Lead', createdAt: now() }); P.push({ id: 'P-ap', name: 'Abe Added', client: 'Abe Added', clientPhone: '9015557402', leadId: 'L-1', status: 'bidding', pm: 'Demo PM', address: '4 Demo St', createdAt: now() });
  SC.push({ id: 'S-1', leadId: 'L-1', pid: 'P-ap', title: 'Site visit', type: 'site visit', apptKind: 'site visit', source: 'sendpm', assignee: 'Demo PM', date: soon, time: '10:00', address: '4 Demo St', addedAt: now() }); save(); T += 6e5; await tick(); await tick(); ok(to('9015557402').filter(isW).length === 1, '(b) an appointment: ONE welcome text', to('9015557402').map(x => x.Body.slice(0, 60)));
  PHS.push({ id: 'x4', jobId: 'P-ap', at: now() }); save(); T += 6e5; await tick(); await tick(); ok(to('9015557402').filter(isW).length === 1, 'then photos on it: no second welcome');
  P.push({ id: 'P-old2', name: 'Oldham Gutters', client: 'Ellen Oldham', clientPhone: '9015557100', status: 'bidding', pm: 'Demo PM', createdAt: now() }); PHS.push({ id: 'x5', jobId: 'P-old2', at: now() }); save(); T += 6e5; await tick(); await tick(); ok(!to('9015557100').filter(isW).length, 'a customer we already work with: none'); global.fetch = real;
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
