// test_PERFREP3.mjs [build-dir] — patch PERFREP3: dead taps, slow taps and failed / unconfirmed saves ride PERFREP2's device
// report (gc_perfrep_<device>), with the person's role and the device kind. Offline, made-up data only.
//   A. the PERFREP script from the built index.html alone in Chromium (Playwright clock; a stub _supaUpsert; the database
//      answered by routes): a dead button, a slow button (a 2.2 s freeze; a 4 s server answer), a working button, a hidden-only
//      change (dead), a confirm / hash link / disabled / input / a drag (not judged), a customer-name button and a row ([name] /
//      [row], no customer text), a failed save (503), a save with no answer (unconfirmed after 20 s, late when it lands), a
//      STUCKFIX-held write; then 10 minutes: only the existing report goes up (gc_perfrep_<device>, at most one per 2 minutes,
//      first after 60 s), no other call, no new repeating timer compared with origin/main's PERFREP.
//   B. the whole CRM (harness_N, signed in as an estimator on a desk computer and on a phone): a dead button on the screen is
//      counted, real tabs are not, a refused leads save is counted (on the phone: refused, or kept back by FIELDGUARD and
//      reported as waiting), the cloud row carries role + kind and no customer text.
// Usage: node tools/tests/test_PERFREP3.mjs <dir with index.html>
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const NM = process.env.NODE_PATH || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules';
const HARNESS = process.env.GC_HARNESS_N || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const { chromium } = require(path.join(NM, 'playwright'));
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } return !!c; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const grab = (h, id) => { const m = new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>').exec(h); return m && m[1]; };
const PERF = grab(html, 'gc-patch-perfrep');
ok(!!PERF && PERF.includes('patch PERFREP3') && PERF.includes('P3.net(u, m, init, pr)'), 'index.html: PERFREP3 is inside the PERFREP script');
let PERF0 = null;
try { PERF0 = grab(execSync('git -C ' + JSON.stringify(BUILD) + ' show origin/main:index.html', { maxBuffer: 1 << 30 }).toString('utf8'), 'gc-patch-perfrep'); } catch (e) {}
if (PERF0 && PERF0.includes('patch PERFREP3')) PERF0 = null;   /* already merged: the timer comparison below is skipped */

const CUSTOMER = ['Pat Demo', '123 Demo St', '9015550122', '901-555-0122', 'pat@demo.test', '4111'];
const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;font:14px sans-serif} button,[role=button]{display:block;margin:6px;padding:8px} #hid{display:none} #pad{height:3000px}</style></head><body>
<div id="app" class="gc-desk">
 <button id="dead" type="button">Send to office</button>
 <button id="slow" type="button" data-a="openlist">Open list</button>
 <button id="slownet" type="button">Load prices</button>
 <button id="work" type="button">Show details</button>
 <button id="hidonly" type="button">Refresh hidden</button>
 <button id="cust" type="button">Pat Demo</button>
 <div id="row" role="button" class="gc-row" data-ra-a="open"><b>Pat Demo</b><span>123 Demo St</span><span>901-555-0122</span><span>pat@demo.test</span><span>$4,111.00</span><i>a</i><i>b</i></div>
 <button id="dlg" type="button">Delete</button>
 <a id="hash" href="#estimates">Estimates</a>
 <button id="dis" type="button" disabled>Disabled</button>
 <input id="inp" value="Pat Demo">
 <button id="drag" type="button">Drag me</button>
 <div id="out"></div><div id="hid"><span id="hidspan">x</span></div><div id="pad"></div>
</div>
<script>
document.getElementById('slow').addEventListener('click', function(){ var t = Date.now(); while (Date.now() - t < 2200) {} document.getElementById('out').textContent = 'list open'; });
document.getElementById('slownet').addEventListener('click', function(){ fetch('https://demo.supabase.co/rest/v1/price_book?select=*').then(function(r){ return r.json(); }).then(function(){ document.getElementById('out').textContent = 'prices'; }); });
document.getElementById('work').addEventListener('click', function(){ var d = document.createElement('div'); d.textContent = 'details'; document.getElementById('out').appendChild(d); });
document.getElementById('hidonly').addEventListener('click', function(){ document.getElementById('hidspan').textContent = 'y' + Math.random(); });
document.getElementById('dlg').addEventListener('click', function(){ if (confirm('Delete?')) {} });
</script></body></html>`;
const SETUP = () => {
  localStorage.setItem('grayco_view', 'leads'); localStorage.setItem('gc_adm_device_id', 'Ptest3');
  window.__UPS = []; window.__GC_AUTH__ = { email: () => 'estimator@demo.test' };
  window._supaUpsert = (k, v) => { window.__UPS.push({ k, at: Date.now(), v: JSON.parse(JSON.stringify(v)) }); return Promise.resolve(true); };
  window._crm = { customers: [{ id: 'C1', name: 'Pat Demo', address: '123 Demo St, Memphis, TN', phone: '9015550122' }], users: [{ id: 'u4', name: 'Demo Estimator', role: 'Estimator' }], leads: [], projects: [] };
  window._gcMeNow = { id: 'u4', role: 'Estimator' }; window._gcRoleOf = u => u && u.role;
  /* every timer the page sets up (to compare with origin/main's PERFREP) */
  window.__TIMERS = []; const si = window.setInterval; window.setInterval = function(f, ms){ window.__TIMERS.push('i' + ms); return si.apply(this, arguments); };
};

async function partA(script, label){
  const b = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const net = [];   /* every request the page makes, and who asked */
  await ctx.route('**/*', async r => {
    const u = r.request().url(), m = r.request().method(), body = r.request().postData() || '';
    if (u === 'http://t.local/') return r.fulfill({ contentType: 'text/html', body: PAGE.replace('</body>', '<script>' + script + '</script></body>') });
    net.push({ u, m, body: body.slice(0, 80) });
    if (/price_book/.test(u)) { await sleep(4000); return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); }
    if (/rest\/v1\/gc_kv/.test(u) && m !== 'GET') {
      if (/"key":"leads"/.test(body)) return r.fulfill({ status: 503, body: '{}' });
      if (/"key":"projects"/.test(body)) { await sleep(8000); return r.fulfill({ status: 201, body: '[]' }); }
      if (/"key":"estimates"/.test(body)) return r.fulfill({ status: 201, headers: { 'x-gc-held': '1', 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' }, body: '[]' });
      return r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e && e.message)));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.clock.install();
  await page.addInitScript(SETUP);
  await page.goto('http://t.local/');
  return { b, ctx, page, net, errs, rep: () => page.evaluate(() => window._gcPerfRep.report()), ups: () => page.evaluate(() => window.__UPS), timers: () => page.evaluate(() => window.__TIMERS) };
}

console.log('A. the PERFREP script alone (Chromium)');
{
  const P = await partA(PERF, 'new');
  const pg = P.page;
  const tap = async sel => { await pg.click(sel); };
  /* the taps */
  await tap('#dead'); await pg.waitForTimeout(2900);
  await tap('#work'); await pg.waitForTimeout(2900);
  let r = await P.rep();
  ok(r.taps && r.taps.dead === 1, 'a dead button: counted once', r.taps);
  const dk = Object.values(r.taps.deadBy)[0] || {};
  ok(dk.t === 'Send to office' && dk.v === 'leads' && /button#dead/.test(dk.p) && dk.n === 1, 'its label: the words, the screen, a short CSS path', dk);
  ok(!Object.values(r.taps.deadBy).some(x => /Show details/.test(x.t)) && !Object.keys(r.taps.slowBy).length, 'a working button: not counted', r.taps);

  await tap('#slow'); await pg.waitForTimeout(2900);
  r = await P.rep();
  const sl = Object.values(r.taps.slowBy).find(x => x.t === 'Open list');
  ok(sl && sl.worst >= 2000 && sl.worst < 3500 && sl.n === 1 && /\[data-a=openlist\]/.test(sl.p), 'a slow button (2.2 s freeze): counted with its worst ms (' + (sl && sl.worst) + ')', r.taps.slowBy);
  ok(r.taps.dead === 1, '…and not as dead', r.taps);

  await tap('#slownet'); await pg.waitForTimeout(5200);
  r = await P.rep();
  const sn = Object.values(r.taps.slowBy).find(x => x.t === 'Load prices');
  ok(sn && sn.worst >= 3900 && sn.worst < 6000, 'a slow button (a 4 s server answer): counted as slow (' + (sn && sn.worst) + ' ms), not dead', { sn, dead: r.taps.dead });

  await tap('#hidonly'); await pg.waitForTimeout(2900);
  r = await P.rep();
  ok(r.taps.dead === 2 && Object.values(r.taps.deadBy).some(x => x.t === 'Refresh hidden'), 'a change only in a hidden part of the page: dead', r.taps);

  await tap('#dlg'); await pg.waitForTimeout(2900);
  await tap('#hash'); await pg.waitForTimeout(2900);
  await pg.click('#dis', { force: true }).catch(() => {}); await pg.click('#inp'); await pg.waitForTimeout(2900);
  const bb = await pg.locator('#drag').boundingBox();
  await pg.mouse.move(bb.x + 10, bb.y + 10); await pg.mouse.down(); await pg.mouse.move(bb.x + 10, bb.y + 60, { steps: 4 }); await pg.mouse.move(bb.x + 12, bb.y + 12, { steps: 4 }); await pg.mouse.up();
  await pg.waitForTimeout(2900);
  r = await P.rep();
  ok(r.taps.dead === 2, 'a confirm, an in-page link, a disabled button, a field, a drag: not dead', r.taps.deadBy);

  await tap('#cust'); await pg.waitForTimeout(2900);
  await tap('#row'); await pg.waitForTimeout(2900);
  r = await P.rep();
  const lbls = Object.values(r.taps.deadBy).map(x => x.t);
  ok(r.taps.dead === 4 && lbls.includes('[name]') && lbls.includes('[row]'), 'a button with a customer name → [name]; a row → [row]', lbls);

  /* the saves */
  await pg.evaluate(() => {
    const U = 'https://demo.supabase.co/rest/v1/gc_kv?on_conflict=key';
    const post = (k, v) => fetch(U, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: k, value: v, updated_at: new Date().toISOString() }) }).catch(() => {});
    post('leads', [{ id: 'L1', name: 'Pat Demo', phone: '9015550122', email: 'pat@demo.test', amount: '$4,111.00' }]);
    post('projects', [{ id: 'P1', client: 'Pat Demo', address: '123 Demo St' }]);
    post('estimates', [{ id: 'E1', client: 'Pat Demo' }]);
    post('customers', [{ id: 'C1', name: 'Pat Demo' }]);
    post('gc_problem_inbox_PR4a1b', { n: 1 });
  });
  await pg.waitForTimeout(1500);
  r = await P.rep();
  ok(r.saves.leads && r.saves.leads.fail === 1 && r.saves.leads.st && r.saves.leads.st['503'] === 1, 'a failed save (503): leads fail 1, status 503', r.saves);
  ok(r.saves.estimates && r.saves.estimates.held === 1 && !r.saves.estimates.fail, 'a STUCKFIX-held write: held', r.saves.estimates);
  ok(!r.saves.customers && r.savesOk.customers === 1 && r.savesOk['kv:gc_problem_inbox'] === 1, 'a save that landed: only counted in savesOk; a key → its prefix', r.savesOk);
  ok(!r.saves.projects, 'a save on its way (< 20 s): not counted yet', r.saves.projects);
  await pg.clock.runFor(21000); await pg.waitForTimeout(300);
  r = await P.rep();
  ok(r.saves.projects && r.saves.projects.unc === 1 && r.saves.estimates.unc === 1, 'no answer in 20 s: projects unconfirmed; the held estimates too', r.saves);
  await pg.waitForTimeout(9000);   /* the database answers projects 8 s (real time) after it was sent */
  r = await P.rep();
  ok(r.saves.projects && r.saves.projects.late === 1, 'it lands later: late 1', r.saves.projects);
  ok(r.role === 'Estimator' && r.kind === 'desktop', 'the report carries the role and the device kind', { role: r.role, kind: r.kind });
  const js = JSON.stringify(r);
  ok(!CUSTOMER.some(x => js.includes(x)) && !/estimator@demo/.test(js), 'no customer text (name, address, phone, e-mail, amount) and no e-mail in the report', CUSTOMER.filter(x => js.includes(x)));

  /* 10 minutes: what goes to the cloud */
  const n0 = P.net.length;
  for (let i = 0; i < 10; i++) { await pg.clock.runFor(60000); await pg.waitForTimeout(100); }
  const ups = await P.ups();
  const gaps = ups.slice(1).map((u, i) => u.at - ups[i].at);
  ok(ups.length >= 1 && ups.length <= 6 && ups.every(u => u.k === 'gc_perfrep_Ptest3'), 'only the existing report goes up (' + ups.length + ' sends, gc_perfrep_<device>)', ups.map(u => u.k));
  ok(gaps.every(g => g >= 59000), 'never more than one send a minute (gaps ' + gaps.map(g => Math.round(g / 1000)).join(', ') + ' s)', gaps);
  ok(P.net.length === n0, 'no other call from the page in 10 minutes', P.net.slice(n0));
  const last = ups[ups.length - 1] && ups[ups.length - 1].v;
  ok(last && last.taps && last.taps.dead === 4 && last.saves && last.saves.leads && last.role === 'Estimator' && last.kind === 'desktop', 'the sent report carries taps, saves, role and kind', last && { taps: last.taps.dead, role: last.role });
  const sj = JSON.stringify(ups.map(u => Object.assign({}, u.v, { email: '' })));
  ok(!CUSTOMER.some(x => sj.includes(x)), 'no customer text in what was sent', CUSTOMER.filter(x => sj.includes(x)));
  ok(P.errs.length === 0, 'no page errors', P.errs);
  const T1 = await P.timers();
  await P.b.close();
  if (PERF0) {
    const Q = await partA(PERF0, 'origin/main');
    await Q.page.waitForTimeout(500);
    const T0 = await Q.timers();
    ok(JSON.stringify(T1.slice().sort()) === JSON.stringify(T0.slice().sort()), 'no new repeating timer (origin/main: ' + T0.join(' ') + ')', { now: T1, main: T0 });
    await Q.b.close();
  } else console.log('  (origin/main already has PERFREP3: timer comparison skipped)');
}

console.log('B. the whole CRM (harness_N)');
{
  const H = await import(HARNESS);
  const seed = () => {
    H.resetCloud();
    H.cset('users', [
      { id: 'u1', name: 'Demo Owner', email: 'office@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
      { id: 'u4', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }]);
    H.cset('leads', [{ id: 'L1', name: 'Robin Sample', client: 'Robin Sample', phone: '9015550122', address: '77 Test Rd, Memphis, TN', stage: 'New Lead', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]);
    H.cset('customers', [{ id: 'C1', name: 'Robin Sample', phone: '9015550122', email: 'robin@demo.test' }]);
  };
  for (const kind of ['desk', 'phone']) {
    seed();
    const A = await H.computer(kind, { build: BUILD, mobile: kind === 'phone' });
    const signed = await H.signIn(A, 'sbiffle@grayco-cs.com', 40000);
    ok(signed, kind + ': signed in as the estimator');
    await sleep(25000);   /* the start-up's own reload, banners and calls are over */
    const pg = A.page();
    /* the database refuses the next leads write */
    let refused = 0;
    await A.ctx.route(/\/rest\/v1\/gc_kv/, async r => { const rq = r.request(); if (rq.method() !== 'GET' && /"key":"leads"/.test((rq.postData() || '').slice(0, 40)) && refused < 1) { refused++; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"demo outage"}', headers: { 'access-control-allow-origin': '*' } }); } return r.fallback(); });
    /* a button with no handler, on the screen; then real ones */
    await A.ev(() => { const b = document.createElement('button'); b.id = 'p3dead'; b.type = 'button'; b.textContent = 'Nothing happens'; b.style.cssText = 'position:fixed;left:8px;top:96px;z-index:2147483000;padding:10px'; document.body.appendChild(b);   /* top left: clear of the floating buttons (they move away from what covers them) */ });
    await sleep(800);
    const before = await A.ev(() => window._gcPerfRep.report().taps);
    /* the first tap can meet the start-up's first-input calls (watched 10 s): tap, wait for its verdict, tap again */
    const nv = () => A.ev(() => window._gcPerfRep.taps().length);
    for (let k = 0; k < 3; k++) { const v0 = await nv(); await pg.click('#p3dead'); for (let w = 0; w < 30 && (await nv()) === v0; w++) await sleep(500); await sleep(300); }
    let r = await A.ev(() => window._gcPerfRep.report());
    ok(r.taps.dead >= before.dead + 1 && Object.values(r.taps.deadBy).some(x => x.t === 'Nothing happens'), kind + ': a dead button on the CRM screen is counted', { taps: r.taps, last: await A.ev(() => window._gcPerfRep.taps()) });
    /* real tabs / buttons that work: none counted dead */
    const d0 = r.taps.dead;
    const real = await A.ev(() => [...document.querySelectorAll('nav button, [role=tab], .gc-tabbar button, header button, button')].filter(b => { const rc = b.getBoundingClientRect(); return rc.width > 20 && rc.height > 16 && rc.top > 0 && rc.top < innerHeight - 40 && !b.disabled && /^(Leads|Customers|Schedule|Projects|Jobs|Estimates|Today|Home|Dashboard|Calendar)$/i.test((b.textContent || '').trim()); }).slice(0, 3).map(b => (b.textContent || '').trim()));
    for (const t of real) { await pg.getByRole('button', { name: t, exact: true }).first().click({ timeout: 4000 }).catch(() => {}); await sleep(3000); }
    r = await A.ev(() => window._gcPerfRep.report());
    ok(real.length === 0 || r.taps.dead === d0, kind + ': real tabs that open a screen (' + real.join(', ') + ') are not dead', r.taps.deadBy);
    /* a leads save the database refuses */
    await pg.keyboard.press('Shift'); await sleep(300);   /* the person's own change (FIELDGUARD sends a phone's write only then) */
    await A.ev(() => { let l = JSON.parse(JSON.stringify(window._crm.leads || [])); if (!l.length) l = [{ id: 'L1', name: 'Robin Sample', client: 'Robin Sample', stage: 'New Lead', createdAt: new Date().toISOString() }];   /* the phone may not hold the leads list */
      l[0].stage = 'Contacted'; l[0].updatedAt = new Date().toISOString(); window._supaUpsert('leads', l); });
    for (let i = 0; i < 24; i++) { if (await A.ev(() => { const r = window._gcPerfRep.report(), s = r.saves, w = r.waits; return !!((s && s.leads && s.leads.fail > 0) || (w && w.leads && w.leads.n)); })) break; await pg.keyboard.press('Shift'); await sleep(1500); }
    r = await A.ev(() => window._gcPerfRep.report());
    if (kind === 'desk' || refused) ok(refused === 1 && r.saves.leads && r.saves.leads.fail >= 1, kind + ': a refused leads save is counted (fail ' + (r.saves.leads && r.saves.leads.fail) + ')', r.saves);
    else ok(r.waits && r.waits.leads && r.waits.leads.n >= 1 && r.waits.leads.src === 'guard', kind + ': the leads save the phone kept back (FIELDGUARD) is reported as waiting', { waits: r.waits, saves: r.saves });   /* FIELDGUARD sends a phone's write only as the person's change */
    ok(r.role === 'Estimator' && r.kind === (kind === 'phone' ? 'phone' : 'desktop'), kind + ': role + device kind (' + r.role + ', ' + r.kind + ')');
    await A.ev(() => window._gcPerfRep.send());
    let row, vv;
    for (let i = 0; i < 60 && !(vv && vv.taps && vv.taps.dead >= 1 && vv.role); i++) { if (i && i % 20 === 0) await A.ev(() => window._gcPerfRep.send()); await sleep(500); row = [...H.cloud.keys()].find(k => /^gc_perfrep_/.test(k)); const v = row && H.cget(row); vv = typeof v === 'string' ? JSON.parse(v) : v; }
    ok(vv && vv.taps && vv.taps.dead >= 1 && vv.role === 'Estimator', kind + ': the cloud row ' + row + ' carries taps / role', vv && { role: vv.role, kind: vv.kind, taps: vv.taps && vv.taps.dead });
    const sj = JSON.stringify(Object.assign({}, vv || {}, { email: '' }));
    ok(!/Robin Sample|9015550122|77 Test Rd|robin@demo/.test(sj), kind + ': no customer text in the cloud row');
    ok(A.errs.length === 0, kind + ': no page errors', A.errs);
    await A.close();
  }
  process.exitCode = 0;
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
