// test_CUSTMSG_ui.mjs [repo] [shot-dir] — patch CUSTMSG (owner 12/17, items 7 + 10) in a browser, desktop 1366 and phone 390, at 2×.
//   · the job's ⚙ Automations sheet and the job page's inline panel get "💬 Customer messages — who decides": every automatic
//     customer message with Default / On / Off for THIS job and the level that decides it now ("Off — company default",
//     "On — Pat’s default", "On — this job"); a change saves and the deciding level updates;
//   · not this job's PM / APM / an admin → read-only;
//   · My Profile → "💬 My jobs' customer messages" (the PM default; an admin can pick anyone);
//   · #apptask=<id> → "✅ Move it to <time>" / "📅 Pick a new time" (item 10).
// The page block is tools/custmsg_block.js over /custmsg-core.js (word for word in index.html); the server answers are faked here
// with the same rules (custmsg-core.js decide / setOne) — the real endpoints are tested in test_CUSTMSG_fn / test_APPTREPLY_fn.
// Screenshots: custmsg_job_desktop.png, custmsg_job_phone.png, custmsg_inline_desktop.png, custmsg_profile_desktop.png,
// custmsg_profile_phone.png, custmsg_apptask_phone.png. Made-up people only.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/custportal2/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const require = createRequire(import.meta.url);
const CORE = require(path.join(ROOT, 'custmsg-core.js'));
const core = fs.readFileSync(path.join(ROOT, 'custmsg-core.js'), 'utf8'), block = fs.readFileSync(path.join(ROOT, 'tools/custmsg_block.js'), 'utf8');
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

console.log('A. the page carries the block');
const m = /<script id="gc-patch-custmsg">\n([\s\S]*?)\n<\/script><!-- \/gc-patch-custmsg -->/.exec(idx);
ok(!!m && m[1] === block.replace(/\n+$/, ''), 'index.html carries tools/custmsg_block.js word for word', !!m);
ok(/<script src="custmsg-core\.js" id="gc-patch-custmsg-core"><\/script>/.test(idx), 'index.html loads /custmsg-core.js');
const code = block.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/\b(alert|confirm|prompt)\(/.test(code) && !/navy|#0F1D2F|#1e3a8a|#0a1628/i.test(block), 'no pop-up dialogs, no navy');
ok(!/QuickBooks/i.test(block), 'no QuickBooks wording');
ok(/function custGone\(r\)/.test(idx) && /hide = isDraft\(r\) \|\| custGone\(r\)/.test(idx), 'the page schedule rule hides an appointment the customer cancelled by text (archived, never deleted)');

/* the fake server, same rules as netlify/functions/cust-msg.js */
const PAT = 'pat.sample@grayco-cs.com', ADMIN = 'admin.sample@grayco-cs.com', OTHER = 'olive.sample@grayco-cs.com';
const COMPANY = { customer_welcome: true, ctext_sign7: true, ctext_invoice: true, ctext_due: true, thank_you_queue: true };
let STORE = { job: { 'P-1': { kinds: { appt_reminder: true }, at: '2026-12-17T15:00:00Z', by: 'Pat Sample' } }, pm: { [PAT]: { kinds: { thank_you_queue: false, newproj: true }, at: '2026-12-17T15:00:00Z', by: 'Pat Sample' } } };
const POSTS = [];
function kinds(pid, email, name){
  const jr = pid ? CORE.jobOf(STORE, pid) : {}, pr = CORE.pmOf(STORE, email);
  return CORE.KINDS.map(x => Object.assign({ k: x.k, label: x.label, group: x.group }, CORE.decide(x.k, { job: jr, pm: pr, pmName: name, company: CORE.companyOn(x.k, COMPANY) }),
    { pmDefault: typeof (pr.kinds || {})[x.k] === 'boolean' ? pr.kinds[x.k] : null, jobSet: typeof (jr.kinds || {})[x.k] === 'boolean' ? jr.kinds[x.k] : null }));
}
function api(me, admin){
  return async r => {
    const u = new URL(r.request().url()), q = Object.fromEntries(u.searchParams), meth = r.request().method();
    const J = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (meth === 'GET') {
      if (q.pid) return J(200, { ok: true, pid: q.pid, job: 'Sample Kitchen', pm: { name: 'Pat Sample', email: PAT }, kinds: kinds(q.pid, PAT, 'Pat Sample'), canEdit: CORE.canJob({ email: me, admin }, { pmEmail: PAT }) });
      const em = q.pm || me; if (em !== me && !admin) return J(403, { ok: false, error: 'Only an admin sees another person’s defaults.' });
      return J(200, { ok: true, email: em, kinds: kinds('', em, em === PAT ? 'Pat Sample' : 'Olive Sample'), canEdit: CORE.canPm({ email: me, admin }, em), admin });
    }
    const b = JSON.parse(r.request().postData() || '{}'); POSTS.push(b);
    if (b.scope === 'job') { if (!CORE.canJob({ email: me, admin }, { pmEmail: PAT })) return J(403, { ok: false, error: 'Only this job’s PM / APM or an admin can change its customer messages.' });
      STORE = CORE.setOne(STORE, 'job', b.pid, b.kind, b.value, me); return J(200, { ok: true, pid: b.pid, kinds: kinds(b.pid, PAT, 'Pat Sample'), canEdit: true }); }
    if (!CORE.canPm({ email: me, admin }, b.email)) return J(403, { ok: false, error: 'You can change only your own defaults.' });
    STORE = CORE.setOne(STORE, 'pm', b.email, b.kind, b.value, me); return J(200, { ok: true, email: b.email, kinds: kinds('', b.email, 'Pat Sample'), canEdit: true });
  };
}
const ASKS = { AAsample1: { id: 'AAsample1', name: 'Nora Newman', text: 'Can we do Thursday at 2 instead?', status: 'open' } };
let MOVED = null;
function askApi(){
  return async r => {
    const u = new URL(r.request().url()), J = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (r.request().method() === 'GET') { const a = ASKS[u.searchParams.get('id')]; return a ? J(200, { ok: true, ask: a, appt: { date: '2026-12-18', time: '09:00', when: 'Fri 12/18 at 9:00 AM' }, toLabel: 'Thu 12/24 at 2:00 PM' }) : J(404, { ok: false, error: 'That request was not found.' }); }
    const b = JSON.parse(r.request().postData() || '{}'); MOVED = b; return J(200, { ok: true, moved: true, when: b.date ? b.date + ' ' + b.time : 'Thu 12/24 at 2:00 PM' });
  };
}
const ORIGIN = 'http://crm.sample.test';
function html(me, admin, body){
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--card:#fff;--text:#111827}body{font-family:system-ui;margin:0;background:#f1f5f9;color:#111827}main{padding:16px;max-width:1100px;margin:0 auto}'
    + '.gcja-ov{position:fixed;inset:0;background:rgba(15,23,42,.35);display:flex;align-items:flex-start;justify-content:center;padding:16px;box-sizing:border-box;overflow:auto;z-index:50}.gcja-sheet{background:#fff;border:1px solid #e2e8f0;border-radius:16px;width:100%;max-width:1020px;padding:16px;box-sizing:border-box}'
    + '.gcja-bar{background:#fff;border-radius:10px;padding:10px;margin:8px 0}</style></head><body><main>' + body + '</main>'
    + '<script>window.__GC_AUTH__={email:function(){return ' + JSON.stringify(me) + ';},isAdmin:function(){return ' + (admin ? 'true' : 'false') + ';}};'
    + 'window._crm={users:[{name:"Pat Sample",email:"' + PAT + '",role:"project manager"},{name:"Olive Sample",email:"' + OTHER + '",role:"office"},{name:"Sam Sub",email:"sub@example.com",role:"sub"}]};'
    + 'window._gcJA={open:function(pid){var ov=document.createElement("div");ov.id="gcja-job";ov.className="gcja-ov";ov.innerHTML=\'<div class="gcja-sheet"><h2>⚙ Automations — Sample Kitchen</h2><div class="gcja-host"><b>⚡ What this job does by itself</b><div style="opacity:.7">(the job switches)</div></div><div class="gcja-act"><button>Save for this job</button></div></div>\';document.body.appendChild(ov);return ov;}};'
    + 'window._gcJp2Auto=function(pid,bar){var el=document.createElement("div");el.id="gc-jp2-auto";el.innerHTML=\'<b>🤖 Customer automations — this job</b><div data-jp2-host>(the job switches)</div>\';bar.parentNode.insertBefore(el,bar.nextSibling);return true;};'
    + '</script><script>' + core + '</script><script>' + block + '</script></body></html>';
}
const b = await W.launch();
async function page(kind, me, admin, body, hash){
  const ctx = await W.context(b, kind, { dsf: 2 }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  pg.on('dialog', d => { errs.push('dialog ' + d.type()); d.dismiss().catch(() => {}); });
  await pg.route(/\/\.netlify\/functions\/cust-msg/, api(me, admin));
  await pg.route(/\/\.netlify\/functions\/appt-ask/, askApi());
  await pg.route(ORIGIN + '/crm', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html(me, admin, body) }));
  await pg.goto(ORIGIN + '/crm' + (hash || ''), { waitUntil: 'domcontentloaded' });
  return { ctx, pg, errs };
}
const says = pg => pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('[data-gccm-k]'), r => r.getAttribute('data-gccm-k') + '=' + (r.querySelector('[data-gccm-say]') || {}).textContent));
const noSide = pg => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

console.log('B. the job sheet (⚙ Automations): who decides each message');
for (const kind of ['desktop', 'phone']) {
  const { ctx, pg, errs } = await page(kind, PAT, false, '<h1>Sample Kitchen</h1><div class="gcja-bar" data-pid="P-1"><button data-ja-open>⚙ Automations</button></div>');
  await pg.evaluate(() => window._gcJA.open('P-1'));
  await pg.waitForSelector('#gcja-job [data-gccm-k="welcome"]', { timeout: 10000 }).catch(() => {});
  const s0 = await says(pg);
  if (kind === 'desktop') {
    ok(s0.length === 10, 'all ten automatic customer messages are listed', s0);
    ok(s0.includes('welcome=On — company default') && s0.includes('thank_you_queue=Off — Pat’s default') && s0.includes('newproj=On — Pat’s default') && s0.includes('appt_reminder=On — this job') && s0.includes('appt_confirm=On — company default') && s0.includes('appt_update=On — company default'),
      'each shows the level that decides it: company default / Pat’s default / this job', s0);
    await pg.selectOption('#gcja-job [data-gccm-sel="ctext_due"]', 'off');
    await pg.waitForFunction(() => /Off — this job/.test((document.querySelector('#gcja-job [data-gccm-k="ctext_due"] [data-gccm-say]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const s1 = await says(pg);
    ok(s1.includes('ctext_due=Off — this job') && POSTS.some(p => p.scope === 'job' && p.pid === 'P-1' && p.kind === 'ctext_due' && p.value === false), 'the PM turns a main-five message off for this job → saved; it now says "Off — this job"', { s1, POSTS });
    await pg.selectOption('#gcja-job [data-gccm-sel="thank_you_queue"]', 'on');
    await pg.waitForFunction(() => /On — this job/.test((document.querySelector('#gcja-job [data-gccm-k="thank_you_queue"] [data-gccm-say]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    ok((await says(pg)).includes('thank_you_queue=On — this job'), 'the job switch wins over the PM default (Pat’s default off → on for this job)');
  }
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(SHOTS, 'custmsg_job_' + kind + '.png'), fullPage: kind === 'phone' });
  if (kind === 'phone') ok(await noSide(pg), 'phone: no sideways scroll');
  ok(!errs.length, kind + ': zero page errors, no dialogs', errs);
  await ctx.close();
}

console.log('C. the job page inline panel, and read-only for someone else');
{
  const { ctx, pg, errs } = await page('desktop', PAT, false, '<h1>Sample Kitchen</h1><div class="gcja-bar" id="bar" data-pid="P-1">⚙ Automations bar</div>');
  await pg.evaluate(() => window._gcJp2Auto('P-1', document.getElementById('bar')));
  await pg.waitForSelector('#gc-jp2-auto [data-gccm-k="welcome"]', { timeout: 10000 }).catch(() => {});
  ok((await says(pg)).length === 10, 'the inline ⚙ Automations panel on the job page has the same list');
  await pg.screenshot({ path: path.join(SHOTS, 'custmsg_inline_desktop.png'), fullPage: true });
  ok(!errs.length, 'zero page errors', errs);
  await ctx.close();
}
{
  const { ctx, pg, errs } = await page('desktop', OTHER, false, '<div class="gcja-bar" data-pid="P-1"></div>');
  await pg.evaluate(() => window._gcJA.open('P-1'));
  await pg.waitForSelector('#gcja-job [data-gccm-k="welcome"]', { timeout: 10000 }).catch(() => {});
  const dis = await pg.evaluate(() => { const l = document.querySelectorAll('#gcja-job [data-gccm-sel]'); return l.length > 0 && Array.prototype.every.call(l, x => x.disabled); });
  const note = await pg.evaluate(() => /Only this job’s PM \/ APM or an admin/.test(document.getElementById('gcja-job').textContent));
  ok(dis && note, 'not this job’s PM / APM / an admin → read-only, and it says who can change it', { dis, note });
  ok(!errs.length, 'zero page errors', errs);
  await ctx.close();
}

console.log('D. My Profile → "My jobs\' customer messages"');
for (const kind of ['desktop', 'phone']) {
  const { ctx, pg, errs } = await page(kind, PAT, false, '<h1>My Profile</h1><div style="background:#fff;border-radius:12px;padding:14px">Pat Sample · Project manager</div>');
  await pg.waitForSelector('#gc-custmsg-prof [data-gccm-k="welcome"]', { timeout: 10000 }).catch(() => {});
  const s0 = await says(pg);
  if (kind === 'desktop') {
    ok(s0.includes('thank_you_queue=Off — Pat’s default') && s0.includes('welcome=On — company default') && s0.includes('appt_reminder=Off — company default'), 'the card shows Pat’s defaults with the deciding level', s0);
    ok(await pg.evaluate(() => !document.querySelector('[data-gccm-who]')), 'not an admin → no "whose defaults" picker');
    const before = POSTS.length;
    await pg.selectOption('#gc-custmsg-prof [data-gccm-sel="appt_reminder"]', 'on');
    await pg.waitForFunction(() => /On — Pat’s default/.test((document.querySelector('#gc-custmsg-prof [data-gccm-k="appt_reminder"] [data-gccm-say]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    ok(POSTS.slice(before).some(p => p.scope === 'pm' && p.email === PAT && p.kind === 'appt_reminder' && p.value === true) && (await says(pg)).includes('appt_reminder=On — Pat’s default'), 'Pat turns the 1-hour reminder on for her jobs → saved as her default', POSTS.slice(before));
    await pg.selectOption('#gc-custmsg-prof [data-gccm-sel="appt_reminder"]', '');
    await pg.waitForFunction(() => /company default/.test((document.querySelector('#gc-custmsg-prof [data-gccm-k="appt_reminder"] [data-gccm-say]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  }
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(SHOTS, 'custmsg_profile_' + kind + '.png'), fullPage: true });
  if (kind === 'phone') ok(await noSide(pg), 'phone: no sideways scroll');
  ok(!errs.length, kind + ': zero page errors, no dialogs', errs);
  await ctx.close();
}
{
  const { ctx, pg, errs } = await page('desktop', ADMIN, true, '<h1>My Profile</h1>');
  await pg.waitForSelector('#gc-custmsg-prof [data-gccm-who]', { timeout: 10000 }).catch(() => {});
  const opts = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('[data-gccm-who] option'), o => o.value));
  ok(opts.includes(PAT) && opts.includes(OTHER) && !opts.includes('sub@example.com'), 'an admin picks any staff member (subs are not listed)', opts);
  await pg.selectOption('[data-gccm-who]', PAT);
  await pg.waitForFunction(() => /Pat’s default/.test(document.getElementById('gc-custmsg-prof').textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/Off — Pat’s default/.test(await pg.evaluate(() => document.getElementById('gc-custmsg-prof').textContent)), 'the admin sees Pat’s defaults');
  ok(!errs.length, 'zero page errors', errs);
  await ctx.close();
}

console.log('E. #apptask — the customer asked by text to move an appointment');
{
  const { ctx, pg, errs } = await page('phone', PAT, false, '<h1>CRM</h1>', '#apptask=AAsample1');
  await pg.waitForSelector('#gc-apptask [data-gccm-move]', { timeout: 10000 }).catch(() => {});
  const t = await pg.evaluate(() => (document.getElementById('gc-apptask') || {}).textContent || '');
  ok(/Nora Newman asked to move Fri 12\/18 at 9:00 AM → Thu 12\/24 at 2:00 PM/.test(t) && /✅ Move it to Thu 12\/24 at 2:00 PM/.test(t) && /📅 Pick a new time/.test(t) && /Nothing changes until you tap/.test(t), 'the card: who asked, from → to, "✅ Move it to …" and "📅 Pick a new time"; nothing changes until a tap', t);
  ok(MOVED === null, 'opening it moves nothing');
  await pg.screenshot({ path: path.join(SHOTS, 'custmsg_apptask_phone.png'), fullPage: false });
  await pg.click('#gc-apptask [data-gccm-move]');
  await pg.waitForFunction(() => /Moved to/.test((document.getElementById('gc-apptask') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  ok(MOVED && MOVED.op === 'move' && MOVED.id === 'AAsample1' && !MOVED.date, 'the one tap → appt-ask move to the time the customer asked for', MOVED);
  ok(!errs.length, 'zero page errors, no dialogs', errs);
  await ctx.close();
}

await b.close();
console.log('\nscreenshots: ' + SHOTS);
console.log('\nCUSTMSG_ui: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
