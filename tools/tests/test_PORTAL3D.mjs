// test_PORTAL3D.mjs <build-dir> — patch PORTAL3D (owner 12/23): "3d designs should be in portal if there is one made … If there isn't one don't show
// the button but if there is we need to be able to attach the pdf or attach the html so they can use the rendering from html."
// What people do, start to end, made-up data, nothing leaves the machine:
//   A. staff: the job's 🏠 Portal card → 🧊 → ＋ Add 3D design (a 12 MB .html, a PDF), use an .html already in the job's documents, 👁 See it, the plan
//      builder's model on / off, a file that is too big, a Word file.
//   B. the customer, with the files staff just saved: a phone and a computer; the button, the page turns, the model turns and walks, the PDF;
//      the attached page is shut in its box; no design = no button; another customer = nothing; taken off = gone.
// Usage: GC_HARNESS=<offline harness> node tools/tests/test_PORTAL3D.mjs .      ONLY=B: the portal half alone (files made by the test)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'AB';
const SHOTS = process.env.GC_SHOTS || (process.env.TMPDIR || '/tmp') + '/p3d'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const imp = f => import(pathToFileURL(path.join(build, f)).href), sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (const t0 = Date.now(); Date.now() - t0 < (ms || 20000);) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; await sleep(250); } return null; };
const W = await imp('tools/tests/custportal_world.mjs'), S = W.S;
const { fromTemplate } = await imp('planbuilder/js/model.js'), { DEFAULT_CATALOG } = await imp('planbuilder/js/catalog.js');
const at = new Date().toISOString(), SECRET = 'ZZSECRET';

/* a rendering somebody exported: one big file, a picture that turns under the finger, and it tries what a bad one would try */
const page = (name, mb) => `<!doctype html><html><head><meta charset="utf-8"><title>${name}</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#dfe7ea}canvas{width:100%;height:100%;display:block;touch-action:none}</style></head><body><canvas id="c"></canvas>
<script>window.R={};localStorage.setItem('k','v');R.store=localStorage.getItem('k');var t=function(n,f){try{R[n]=String(f()).slice(0,200)}catch(e){R[n]='blocked'}};
t('parentHash',function(){return parent.location.hash});t('topDoc',function(){return top.document.body.innerHTML});t('parentStore',function(){return parent.localStorage.length});t('cookie',function(){return 'cookie:'+document.cookie});R.base=document.baseURI;R.ref=document.referrer;R.origin=self.origin;
t('nav',function(){top.location='https://example.com/';return 'asked'});top.postMessage({type:'qb_tokens',payload:{access_token:'x'}},'*');top.postMessage({gc3d:'failed'},'*');</script>
<script type="module">let a=0.5,d=null;const c=document.getElementById('c'),x=c.getContext('2d');function draw(){c.width=c.clientWidth;c.height=c.clientHeight;const w=c.width,h=c.height,s=Math.min(w,h)*0.3,P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(p=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)]);
x.lineWidth=2;for(let i=0;i<4;i++){const p=P[i],q=P[(i+1)%4];if(p[1]+q[1]<0)continue;x.fillStyle=['#c98d5a','#b87d4c','#d9a271','#a86f42'][i];x.beginPath();x.moveTo(w/2+p[0]*s,h/2+p[1]*s*0.3-s*0.5);x.lineTo(w/2+q[0]*s,h/2+q[1]*s*0.3-s*0.5);x.lineTo(w/2+q[0]*s,h/2+q[1]*s*0.3+s*0.6);x.lineTo(w/2+p[0]*s,h/2+p[1]*s*0.3+s*0.6);x.fill()}
x.fillStyle='#8a4b3a';x.beginPath();P.forEach((p,i)=>x[i?'lineTo':'moveTo'](w/2+p[0]*s*1.1,h/2+p[1]*s*0.33-s*0.5));x.fill();window.R.angle=a}
c.onpointerdown=e=>{d=e.clientX};c.onpointermove=e=>{if(d!=null){a+=(e.clientX-d)*0.01;d=e.clientX;draw()}};c.onpointerup=()=>{d=null};draw();window.R.big=document.getElementById('b').textContent.length;</script><script type="text/plain" id="b">${'A'.repeat(Math.round((mb || 0.01) * 1048576))}</script></body></html>`;
const BIG = Buffer.from(page('Kitchen rendering', 12)), OLD = Buffer.from(page('Bath rendering')), PDF = W.pdfOf('Deck rendering', ['3D pictures of the deck']);
function plan(id, pid, x){ const P = Object.assign(fromTemplate('ranch', DEFAULT_CATALOG), { id, name: SECRET, client: SECRET, notes: SECRET }); P.extraLines = [{ id: 'x', name: SECRET, qty: 1, price: 777 }]; P.levels[0].rooms[0].notes = SECRET;
  return Object.assign({ id, pid, name: 'Sample plan', updatedAt: at, savedAt: at, by: 'pm.sample@grayco-cs.com', data: P, est: { total: 123456 } }, x || {}); }
const EST = (id, pid) => ({ id: 'est_pb_' + id, pid, fromPlan: id, source: 'planbuilder', name: 'From PlanBuilder', status: 'Draft', portalShare: false, updatedAt: at, savedAt: at, lines: [] });
W.setDay(); W.seedSample({ photos: 4, crmDocs: false });
W.put('gc_pb_plans', [plan('plan1', S.pid)]); W.put('estimates', W.get('estimates').concat([EST('plan1', S.pid)]));
W.put('projectDocs', W.get('projectDocs').concat([{ id: 'OLDHTML', pid: S.pid, name: 'Bath rendering.html', type: 'text/html', cat: 'Specs', size: OLD.length, ref: W.storeFile(OLD, 'html', 'text/html'), uploadedAt: at, updatedAt: at, by: 'Dana Rivers' }]));
W.resetCaches();

if (/A/.test(ONLY)) {
  console.log('A. staff, on the job');
  const H = await import(pathToFileURL(process.env.GC_HARNESS || build + '/tools/tests/lib/wN/harness_N.mjs').href), ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
  { const j = W.get('projects'); Object.assign(j.find(x => x.id === S.pid), { portalUrl: 'https://crm.grayco-cs.com/portal.html#t=' + S.link, portalAt: at, updatedAt: at, createdAt: at }); W.put('projects', j);
    W.put('users', W.get('users').concat([{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }])); W.resetCaches(); H.resetCloud(); for (const k of Object.keys(W.KV)) H.cset(k, W.get(k));
    H.storage.set('crm-files/' + W.get('projectDocs').find(d => d.id === 'OLDHTML').ref.split('/')[1], { body: OLD, type: 'text/html', at: Date.now() }); }
  const sync = () => { for (const k of ['projects', 'projectDocs', 'estimates', 'gc_pb_plans']) { const v = H.cget(k); if (v) W.put(k, v); } W.resetCaches(); };
  const A = await H.computer('Admin', { build, viewport: { width: 1366, height: 900 } }); let ipn = 0; const called = [];
  /* the live site says its scripts are UTF-8; the offline one does not, and a script with accents in it (greetname.js) then does not run */
  await A.ctx.route(/^https?:\/\/app\.local\/[\w.-]+\.js(\?|$)/, r => { const q = path.join(build, path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(q) ? r.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: fs.readFileSync(q) }) : r.fallback(); });
  await A.ctx.route(u => /\/\.netlify\/functions\/portal(\?|$)/.test(String(u.href || u)), async route => { const rq = route.request(); sync(); let b = {}; try { b = JSON.parse(rq.postData() || '{}'); } catch (e) {} called.push(b.action);
    if (b.action !== 'design-state' && b.action !== 'status') return route.fallback();
    const out = await require(path.join(W.FNDIR, 'portal.js')).handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer good-admin', 'x-forwarded-for': '10.8.' + (++ipn % 250) + '.1' }, body: rq.postData(), queryStringParameters: {} }); return route.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body }); });
  try {
    ok(await H.signIn(A, ADMIN, 60000), 'the admin signs in');
    await H.waitFor(A, () => !!window._gcDesign3D && !!window._gcPortalEd && (window._crm && window._crm.projects || []).length >= 1, null, 60000); await sleep(3000);
    await A.ev(() => document.querySelectorAll('#gc-ai-day,#_gcHelpWelcome,#gc-update-bar,#gc-bw-update').forEach(x => x.remove()));
    await A.ev(() => window._setView('projects')); await sleep(1500); await A.ev(id => window._gcGoToTaskJob(id, ''), S.pid);
    let card = await H.waitFor(A, id => !!document.querySelector('.gcq-card[data-pid="' + id + '"] [data-q="d3"]'), S.pid, 15000);
    if (!card) { await A.page().getByText('Sample Customer — Roof & Kitchen').first().click({ timeout: 8000 }).catch(() => {}); card = await H.waitFor(A, id => !!document.querySelector('.gcq-card[data-pid="' + id + '"] [data-q="d3"]'), S.pid, 25000); }
    ok(!!card, 'the job page\'s 🏠 Portal card has 🧊 3D design');
    const pg = A.page(), sheet = pg.locator('#gc-d3-sheet'), text = () => sheet.innerText();
    await sleep(800); await A.ev(() => document.querySelectorAll('.gcf-row[aria-expanded="false"]').forEach(b => b.click()));   /* 12/28: the boxes are closed rows; open them first */
    await pg.locator('.gcq-card [data-q="d3"]').first().click(); await until(() => sheet.locator('#gc-d3-up').count());
    let t = await text(); ok(/ALREADY IN THIS JOB’S DOCUMENTS[\s\S]*Bath rendering\.html/.test(t) && /Use as the 3D design/.test(t), 'the .html already in the documents is offered with one tap', t);
    ok(/Plan builder 3D model[\s\S]*Saved by Dana Rivers[\s\S]*Customer sees it/.test(t), 'the saved plan shows, and says the customer sees it', t); ok(!/Proposal — |Estimate #/.test(t), 'the CRM\'s own papers are not offered as a design');
    await sheet.locator('#gc-d3-up').setInputFiles({ name: 'Kitchen rendering.html', mimeType: 'text/html', buffer: BIG });
    ok(!!await until(async () => /Added\. The customer has a 3D design button now/.test(await text()), 60000), 'a 12 MB page is added', (await text()).slice(0, 300));
    await sheet.locator('#gc-d3-up').setInputFiles({ name: 'Deck rendering.pdf', mimeType: 'application/pdf', buffer: PDF }); await until(async () => /Deck rendering/.test(await text()), 30000);
    await sheet.locator('#gc-d3-up').setInputFiles({ name: 'Notes.docx', mimeType: 'application/msword', buffer: Buffer.from('x') }); ok(!!await until(async () => /“Notes\.docx” is not a 3D page/.test(await text()), 5000), 'a Word file gets a plain answer');
    fs.writeFileSync(SHOTS + '/big.html', Buffer.alloc(41 * 1048576, 65)); await sheet.locator('#gc-d3-up').setInputFiles(SHOTS + '/big.html'); ok(!!await until(async () => /This file is 41 MB\. The limit is 40 MB/.test(await text()), 8000), 'over 40 MB gets a plain answer'); fs.unlinkSync(SHOTS + '/big.html');
    await sheet.locator('[data-d3a="on"][data-id="OLDHTML"]').click(); ok(!!await until(async () => (await sheet.locator('[data-d3a="off"][data-id="OLDHTML"]').count()) === 1, 20000), 'one tap: the old .html is the 3D design');
    await pg.screenshot({ path: SHOTS + '/crm_sheet.png' });
    ok(!(await A.ev(() => /Signed copies\?/.test(document.body.innerText))), 'a design is not asked about as a signed paper');
    const navy = await A.ev(() => [...document.querySelectorAll('#gc-d3-sheet [data-body] *')].some(e => { const c = getComputedStyle(e); return /rgb\((15, 29, 47|26, 58, 95|15, 36, 64)\)/.test(c.backgroundColor + c.color + c.borderTopColor); })); ok(!navy, 'no navy in the sheet');
    const kitchen = sheet.locator('[data-d3row]').filter({ hasText: 'Kitchen rendering' }); await kitchen.locator('[data-d3a="see"]').click();
    const box = () => pg.frames().find(f => /design3d-frame/.test(f.url())); ok(!!await until(() => box() && box().evaluate(() => !!(window.R && R.big > 12e6)), 40000), '👁 See it: the page runs');
    let R = await box().evaluate(() => R); ok(R.parentHash === 'blocked' && R.topDoc === 'blocked' && R.parentStore === 'blocked' && R.origin === 'null' && /design3d-frame\.html$/.test(R.base), 'inside the CRM it is shut in its box', R);
    ok(await A.ev(() => !document.querySelector('#gc-d3-view iframe').sandbox.contains('allow-same-origin') && document.querySelector('#gc-d3-view').getAttribute('data-shown') === '1' && !JSON.stringify(Object.values(localStorage)).includes('"access_token":"x"')), 'what it says to the CRM is dropped'); await pg.screenshot({ path: SHOTS + '/crm_see_it.png' });
    await pg.locator('[data-d3-close]').click();
    await sheet.locator('[data-d3a="mseen"]').click(); const mf = await until(async () => { const f = pg.frames().find(x => /design3d-model/.test(x.url())); return f && await f.evaluate(() => !!window.__look) ? f : null; }, 60000); ok(!!mf, '👁 See it: the plan builder model, as the customer gets it'); if (mf) ok(await mf.evaluate(s => !JSON.stringify(window.__look.v.app.project).includes(s), SECRET), '…already without notes, names and prices'); await pg.keyboard.press('Escape').catch(() => {}); if (await pg.locator('[data-d3-close]').count()) await pg.locator('[data-d3-close]').click();
    /* 📄 What the customer sees knows it too */
    await sheet.locator('[data-x]').first().click(); await pg.locator('.gcq-card [data-q="docs"]').first().click(); const cb = pg.locator('#gcq-docs .gcq-share[data-id="OLDHTML"]'); await cb.waitFor({ timeout: 15000 });
    ok(await cb.isChecked() && /🧊 3D design/.test(await pg.locator('#gcq-docs').innerText()), '📄 What the customer sees: marked 🧊 3D design, on'); await cb.uncheck(); await until(() => { const d = (H.cget('projectDocs') || []).find(x => x.id === 'OLDHTML'); return d && d.design3d && d.design3d.on === false; }, 20000);
    const docs = await until(() => { const l = H.cget('projectDocs') || [], k = l.find(x => /Kitchen/.test(x.name) && x.design3d), p = l.find(x => /Deck rendering/.test(x.name)), o = l.find(x => x.id === 'OLDHTML'); return k && p && o && o.design3d && !o.design3d.on && H.storage.get('crm-files/' + k.ref.split('/')[1]) ? { k, p, o } : null; }, 40000);
    ok(!!docs && docs.k.design3d.on && docs.p.design3d.on && docs.k.portalShare === false && docs.k.hideFromSubs === true && docs.o.deleted !== true, 'saved in the cloud: two on, the old one off and kept, none a paper or a sub\'s', docs);
    ok(!called.some(a => /notify|send|share-notice/.test(a)), 'nobody was told: no e-mail / text / push was asked for', called); ok(!A.dialogs || !A.dialogs.length, 'no pop-up questions', A.dialogs); ok(!A.errs.filter(e => /design|d3|3d/i.test(String(e))).length, 'no page errors from it', A.errs.slice(0, 4));
    sync(); if (docs) for (const d of [docs.k, docs.p]) { const f = H.storage.get('crm-files/' + d.ref.split('/')[1]); if (f) W.FILES[d.ref.split('/')[1]] = { bytes: f.body, type: 'text/plain' }; }
  } finally { try { await A.b.close(); } catch (e) {} }
} else {
  W.put('projectDocs', W.get('projectDocs').concat([['dK', 'Kitchen rendering.html', 'text/html', W.storeFile(BIG, 'html', 'text/plain')], ['dP', 'Deck rendering.pdf', 'application/pdf', W.storeFile(PDF, 'pdf', 'application/pdf')]].map(([id, name, type, ref]) => ({ id, pid: S.pid, name, type, ref, cat: '3D design', portalShare: false, hideFromSubs: true, design3d: { on: true, at }, uploadedAt: at })))); W.resetCaches();
}

if (/B/.test(ONLY)) {
  console.log('B. the customer');
  const errs = [], CSP = /(connect-src 'self' )https:\/\/[a-z]+\.supabase\.co/, HDR = (/\/design3d-frame\.html\n {2}Content-Security-Policy: (.*)/.exec(fs.readFileSync(path.join(build, '_headers'), 'utf8')) || [])[1] || '';
  /* the portal page's own rules (its CSP) stay on, only the file store's name is this world's; the closed box gets its line of _headers */
  W.SERVE['portal.html'] = { text: h => { if (!CSP.test(h)) errs.push('the portal page lost its CSP'); return h.replace(CSP, '$1https://fake-custportal.supabase.co'); } }; W.SERVE['design3d-frame.html'] = { headers: { 'Content-Security-Policy': HDR, 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' } };
  const srv = await W.startServer(), b = await W.launch();
  const go = async (kind, tok, o) => { const ctx = await W.context(b, kind, {});
    await ctx.route('**/storage/v1/object/sign/crm-files/**', r => { const n = new URL(r.request().url()).pathname.split('/').pop(), f = W.FILES[n]; return f ? r.fulfill({ status: 200, headers: { 'content-type': f.type || 'application/octet-stream', 'access-control-allow-origin': '*' }, body: f.bytes }) : r.fulfill({ status: 404, body: '' }); });
    if (o && o.es) await ctx.addInitScript(() => { try { localStorage.setItem('gc_lang', 'es'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => { if (!/design3d-frame/.test(e.stack || '')) errs.push(kind + ': ' + e.message); }); await p.goto(srv.ORIGIN + '/#t=' + tok); await p.waitForSelector('#track,#jobName', { timeout: 30000 }); await sleep(2500); return { ctx, p }; };
  const drag = async (p, x0, y, dx) => { await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(x0 + dx * i / 8, y); await p.mouse.up(); };
  for (const kind of ['phone', 'desktop']) {
    const { ctx, p } = await go(kind, S.link), W0 = kind === 'phone' ? 390 : 1366, H0 = kind === 'phone' ? 844 : 768;
    const c = p.locator('#gcD3'); ok(await c.isVisible(), kind + ': "Your 3D design" is on Home'); const kinds = await c.locator('[data-d3]').evaluateAll(l => l.map(e => e.getAttribute('data-d3-kind')).sort().join());
    ok(kinds === 'html,model,pdf', kind + ': the page, the model and the PDF (the one taken off is not there)', kinds); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), kind + ': no sideways scroll'); await c.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/portal_${kind}_home.png` });
    const tap = l => kind === 'phone' ? l.tap() : l.click();
    await tap(c.locator('[data-d3-kind="html"]')); const f = await until(async () => { const x = p.frames().find(f => /design3d-frame/.test(f.url())); return x && await x.evaluate(() => !!(window.R && R.angle !== undefined && R.big > 12e6)) ? x : null; }, 40000); ok(!!f, kind + ': the 12 MB page opens');
    if (f) { const a0 = await f.evaluate(() => R.angle); await drag(p, W0 * 0.3, H0 * 0.6, W0 * 0.4); const R = await f.evaluate(() => R); ok(Math.abs(R.angle - a0) > 0.5, kind + ': it turns under the finger', [a0, R.angle]); ok(R.store === 'v', kind + ': a page that keeps a setting works');
      ok(R.parentHash === 'blocked' && R.topDoc === 'blocked' && R.parentStore === 'blocked' && R.origin === 'null' && R.cookie === 'cookie:' && !/#t=|storage/.test(R.base + R.ref) && !JSON.stringify(R).includes(S.link), kind + ': it cannot read the sign-in, the page around it, or the address', R);
      ok(p.url().startsWith(srv.ORIGIN) && await p.evaluate(() => { const i = document.querySelector('#gc-d3-view iframe'); return i.getAttribute('sandbox') === 'allow-scripts allow-pointer-lock' && !i.src.includes('#'); }), kind + ': the box has no same-origin and cannot move the page'); await sleep(300); await p.screenshot({ path: `${SHOTS}/portal_${kind}_html.png` }); }
    await tap(p.locator('[data-d3-close]')); ok(await p.locator('#gc-d3-view').count() === 0, kind + ': ✕ Close goes back to the job');
    const got = []; p.on('request', r => got.push(r.url())); await tap(c.locator('[data-d3-kind="model"]')); const m = await until(async () => { const x = p.frames().find(f => /design3d-model/.test(f.url())); return x && await x.evaluate(() => !!window.__look) ? x : null; }, 90000); ok(!!m, kind + ': the plan builder model opens', p.frames().map(f => f.url().slice(0, 80)));
    if (m) { const pos = () => m.evaluate(() => window.__look.v.camera.position.toArray().map(x => Math.round(x * 100) / 100).join()); await sleep(1200); const p0 = await pos(); await drag(p, W0 * 0.35, H0 * 0.45, W0 * 0.3); await sleep(500); const p1 = await pos(); ok(p0 !== p1, kind + ': it turns', [p0, p1]); await p.screenshot({ path: `${SHOTS}/portal_${kind}_model.png` });
      await tap(m.locator('[data-look=walk]')); await sleep(1800); const y = +(await pos()).split(',')[1]; ok(y > 2 && y < 9, kind + ': Walk stands inside', y);
      ok(await m.evaluate(s => !JSON.stringify(window.__look.v.app.project).includes(s) && !/\$\s?\d/.test(document.body.innerText), SECRET) && !got.some(u => /js\/(catalog|layers|systems|takeoff)\.js/.test(u)), kind + ': no note, name or price, and the price list never loads', got.filter(u => /planbuilder\/js/.test(u))); }
    await tap(p.locator('[data-d3-close]')); const a = c.locator('a[data-d3-kind="pdf"]'); ok(/^https:\/\/[^/]+\/storage\/v1\/object\/sign\//.test(await a.getAttribute('href')) && await a.getAttribute('target') === '_blank', kind + ': the PDF opens by itself in a new tab');
    await tap(p.locator('nav.tabs button[data-tab="docs"]')); await sleep(800); ok(!/Kitchen rendering|Deck rendering/.test(await p.locator('#main').innerText()), kind + ': a design is not listed as a paper too'); await ctx.close();
  }
  { const { ctx, p } = await go('phone', S.link, { es: 1 }); ok(/Su diseño 3D/.test(await p.locator('#gcD3').innerText()), 'Spanish: "Su diseño 3D"'); await ctx.close(); }
  { const { ctx, p } = await go('phone', S.otherLink); ok(!(await p.$('#gcD3')) && !/3D/.test(await p.locator('#main').innerText()), 'another customer: no button, no empty text');
    const r = await p.evaluate(async t => { const x = await fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-portal-token': t }, body: JSON.stringify({ action: 'design', op: 'open', id: 'm:plan1' }) }); return x.status; }, S.otherLink); ok(r === 404, '…and asking for this one is refused'); await ctx.close(); }
  W.put('projectDocs', W.get('projectDocs').map(d => d.design3d ? Object.assign({}, d, { design3d: { on: false } }) : d)); { const j = W.get('projects'); j.find(x => x.id === S.pid).design3dPlan = { mode: 'off', id: 'plan1' }; W.put('projects', j); } W.resetCaches();
  { const { ctx, p } = await go('phone', S.link); ok(!(await p.$('#gcD3')), 'all taken off: the button is gone'); await ctx.close(); }
  ok(!errs.length, 'portal: no page errors', errs.slice(0, 5)); ok((W.RESEND || []).length === 0, 'no e-mail went out'); await b.close(); await srv.close();
}
console.log(`\ntest_PORTAL3D: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
