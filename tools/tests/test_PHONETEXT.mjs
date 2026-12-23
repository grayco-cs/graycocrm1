// test_PHONETEXT.mjs [build-dir] — patch PHONETEXT (owner 12/14: "if I click the phone I should be able to text them from our texting number").
//   Server (texts.js send / phoneTextInfo with the texting function MOCKED — nothing reaches Twilio or the database):
//     · a manual text goes while data-entry mode is on (tag 'manual', which _lib/pause.js lets through), signed, saved on Job Messages
//       with the job / record and the staff member; an automatic-style send (no manual) is still refused in data-entry mode;
//     · STOP → refused "texted STOP"; not set up → "Texting not set up yet — Admin → Connections";
//     · 8 PM–8 AM their time → 409 late; "anyway" sends; "schedule 8am" is held in the queue until 8 AM their time;
//     · a sub's text is staff-only and logged on the sub, never a customer record.
//   Page (synthetic staff page with the CRM's phone links; texts function mocked):
//     · every phone link (job header, customer, lead, sub, vendor, Leads at risk, approvals card) opens [Call][Text][Copy];
//     · Text → compose box "Hi Mary, ", Save on = the job; Send posts { manual: true, rec } and the toast says sent;
//     · late → "It's late for Mary" with Send anyway / Schedule for 8 AM; opted out → "This number opted out", no Send;
//     · not set up → the menu says "Texting not set up yet — Admin → Connections"; a sub's number only offers the sub record;
//     · signed out → the link is left alone; no page errors, no dialogs. Screenshots desktop 1440 + phone 390.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/phonetext';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

/* ── index.html patch ── */
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(/<script src="phonetext-core\.js"><\/script>\s*<script src="phonetext\.js" defer><\/script>/.test(html), 'index: phonetext-core.js + phonetext.js are loaded');
const again = execFileSync('python3', [path.join(build, 'tools', 'patch_PHONETEXT.py'), path.join(build, 'index.html')]).toString();
ok(/already patched/.test(again), 'patch_PHONETEXT.py is idempotent', again);

/* ── core ── */
const PT = require(path.join(build, 'phonetext-core.js'));
const T21C = Date.parse('2026-12-15T03:30:00Z');   /* 9:30 PM Central */
const T10C = Date.parse('2026-12-15T16:00:00Z');   /* 10:00 AM Central */
ok(PT.tzFor({ phone: '6015550101' }) === 'America/Chicago' && PT.tzFor({ phone: '4045550101' }) === 'America/New_York' && PT.tzFor({ phone: '6015550101', address: '1 Main St, Atlanta, GA 30301' }) === 'America/New_York', 'core: time zone from the address state, else the area code');
ok(PT.isLate('America/Chicago', T21C) && !PT.isLate('America/Chicago', T10C), 'core: 9:30 PM is late, 10 AM is not');
ok(new Date(PT.next8am('America/Chicago', T21C)).toISOString() === '2026-12-15T14:00:00.000Z', 'core: next 8 AM Central', new Date(PT.next8am('America/Chicago', T21C)).toISOString());
ok(PT.greeting('Mary Jones') === 'Hi Mary, ' && PT.greeting('Smith, Bob') === 'Hi Bob, ' && PT.greeting('') === 'Hi, ', 'core: greeting with the first name');

/* ── server: texts.js with the texting function mocked ── */
const FNS = path.join(build, 'netlify', 'functions');
const sent = [], kvMsgs = [], CQ = require(path.join(FNS, '_lib', 'custquiet.js'));
const MCstate = { optout: { '6015550199': { at: '2026-12-01' } }, consent: {}, marketing: {}, lastOut: {} };
let READY = true;
const CRM = {
  projects: [{ id: 'P1', name: 'Jones Roof', clientName: 'Mary Jones', clientPhone: '601-555-0101', address: '12 Oak St, Jackson, MS 39201' }],
  customers: [{ id: 'C1', name: 'Mary Jones', phone: '6015550101' }],
  leads: [{ id: 'L1', name: 'Tom Lee', phone: '6015550102' }],
  subs: [{ id: 'S1', company: 'Ace Gutters', contact: 'Rick Hall', phone: '6015550103', trade: 'gutters' }],
  vendors: [{ id: 'V1', name: 'Supply Co', phone: '6015550104' }],
  users: [{ email: 'pm@grayco-cs.com', name: 'Steven PM', phone: '6015550900', active: true }]
};
function inject(rel, exp){ const p = require.resolve(path.join(FNS, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; }
inject('missed-call.js', { _test: { ready: () => READY, stateGet: async () => MCstate, stateCas: async f => { f(MCstate); return true; },
  sendSms: async (to, text, from) => { const c = CQ.ctx(); const held = CQ.decide('https://api.twilio.com/2010-04-01/Accounts/AC/Messages.json', { method: 'POST', body: new URLSearchParams({ To: '+1' + to, From: from || '+16015550000', Body: text }).toString() }, NOW);
    sent.push({ to, text, tag: c && c.tag, meta: c && c.meta, held: !!held }); return held ? { ok: true, held: { id: 'cq_t', releaseAt: new Date(Math.max(NOW, Date.parse(c.meta.holdUntil || 0))).toISOString() } } : { ok: true, sid: 'SMmock' }; } } });
inject('bid-inbox.js', { _lib: { kvGet: async () => null, kvCas: async () => ({}) }, _test: { staffAuth: async () => ({ ok: true, email: 'pm@grayco-cs.com', name: 'Steven PM' }) } });
inject('portal.js', { _core: { kvRead: async () => JSON.parse(JSON.stringify(CRM)), kvListUpdate: async (k, f) => { const r = f(kvMsgs.slice()); if (r && r.list) { kvMsgs.length = 0; kvMsgs.push(...r.list); } return { ok: true }; }, kvGet: async () => null } });
let NOW = T10C;
const TX = require(path.join(FNS, 'texts.js'));
TX._now = () => NOW;
const PA = require(path.join(FNS, '_lib', 'pause.js'));
const who = { ok: true, email: 'pm@grayco-cs.com', name: 'Steven PM' };
const paused = await PA.isPaused();
ok(paused === true, 'server: data-entry mode reads as ON here (no service key → fail closed)');
ok(PA.PASS_TAGS.manual === 1, 'server: pause.js lets a "manual" text through');
let r = await TX._t.send(who, { to: '6015550101', text: 'Hi Mary, on my way.', pid: 'P1', manual: true, rec: { kind: 'job', id: 'P1', name: 'Mary Jones', address: '12 Oak St, Jackson, MS 39201' } });
ok(r.code === 200 && r.body.ok, 'server: manual text sends during data-entry mode', r);
ok(sent.length === 1 && sent[0].tag === 'manual' && !sent[0].held && /— Steven, GrayCo|Steven/.test(sent[0].text), 'server: through the texting function, tagged manual, signed with the first name', sent[0]);
const m1 = kvMsgs.find(x => x.id === r.body.id);
ok(m1 && m1.pid === 'P1' && m1.recKind === 'job' && m1.authorId === 'pm@grayco-cs.com' && m1.manual === true && m1.dir === 'out', 'server: logged on the job\'s messages under the staff member', m1);
ok(MCstate.lastOut['6015550101'] && MCstate.lastOut['6015550101'].pid === 'P1', 'server: their reply comes back to this job / person');
r = await TX._t.send(who, { to: '6015550101', text: 'auto', pid: 'P1' });
ok(r.code === 409 && r.body.paused, 'server: a non-manual send is still refused in data-entry mode', r.body);
r = await TX._t.send(who, { to: '6015550199', text: 'Hi', manual: true });
ok(r.code === 409 && /STOP/.test(r.body.error), 'server: opted-out number is refused', r.body);
let inf = await TX._t.phoneTextInfo(who, '6015550199');
ok(inf.optedOut === true, 'server: phonetext info says opted out');
READY = false;
inf = await TX._t.phoneTextInfo(who, '6015550101');
ok(inf.ready === false && inf.setup === 'Texting not set up yet — Admin → Connections', 'server: not set up → Admin → Connections', inf);
r = await TX._t.send(who, { to: '6015550101', text: 'Hi', manual: true });
ok(r.code === 409 && /not set up/.test(r.body.error) && !/[A-Za-z0-9]{20,}/.test(r.body.error.replace(/TWILIO_[A-Z_]+/g, '')), 'server: send refused when not set up (env names only)', r.body);
READY = true;
NOW = T21C; sent.length = 0;
r = await TX._t.send(who, { to: '6015550101', text: 'Hi Mary', pid: 'P1', manual: true, rec: { kind: 'job', id: 'P1', address: '12 Oak St, Jackson, MS 39201' } });
ok(r.code === 409 && r.body.late && /9:30/.test(r.body.theirTime) && sent.length === 0, 'server: 9:30 PM their time → late, nothing sent', r.body);
r = await TX._t.send(who, { to: '6015550101', text: 'Hi Mary', pid: 'P1', manual: true, schedule: '8am', rec: { kind: 'job', id: 'P1', address: '12 Oak St, Jackson, MS 39201' } });
ok(r.code === 200 && r.body.held && sent[0] && sent[0].held && sent[0].meta.holdUntil === '2026-12-15T14:00:00.000Z' && /8:00 AM/.test(r.body.say), 'server: Schedule for 8 AM → held until 8:00 AM their time', { b: r.body, s: sent[0] });
ok(/Scheduled 8:00 AM Central/.test(kvMsgs.find(x => x.id === r.body.id).authorName), 'server: the message shows "Scheduled 8:00 AM Central"');
sent.length = 0;
r = await TX._t.send(who, { to: '6015550101', text: 'Hi Mary', pid: 'P1', manual: true, anyway: true });
ok(r.code === 200 && sent.length === 1 && sent[0].tag === 'manual' && !sent[0].held && !r.body.held, 'server: Send anyway at night → goes now (owner 12/15: "Manual texts can go after 7" — patch OWNERANS)', sent[0]);
NOW = T10C; sent.length = 0;
r = await TX._t.send(who, { to: '6015550103', text: 'Rick, call me', manual: true, purpose: 'subs', rec: { kind: 'sub', id: 'S1', name: 'Rick Hall' } });
const ms = kvMsgs.find(x => x.id === r.body.id);
ok(r.code === 200 && ms && ms.recKind === 'sub' && ms.staffOnly === true && ms.pid === '' && ms.purpose === 'subs', 'server: a sub text is staff-only, on the sub, no customer job', ms);
const queued = new Date(Math.max(CQ.nextRelease(T21C), Date.parse('2026-12-15T14:00:00Z'))).toISOString();
ok(queued === '2026-12-15T15:00:00.000Z', 'server: queue release time = 9 AM Central (owner 12/23: customers 9 AM to 5 PM only)', queued);

/* ── page ── */
const { chromium } = require('playwright');
const CORE = fs.readFileSync(path.join(build, 'phonetext-core.js'), 'utf8'), UI = fs.readFileSync(path.join(build, 'phonetext.js'), 'utf8');
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font:14px Arial,sans-serif;background:#f5f7fa;color:#111827}main{max-width:1100px;margin:0 auto;padding:16px}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin:10px 0}table{border-collapse:collapse;width:100%}td{padding:6px 8px;border-bottom:1px solid #eee}
a.ph{color:#16a34a;text-decoration:none;font-weight:700}</style></head><body><main>
<h2 style="margin:0">Jones Roof</h2>
<div class="card" id="jobinfo"><table><tr><td>Customer</td><td>Mary Jones</td></tr><tr><td>Phone</td><td><a class="ph" id="l-job" href="tel:601-555-0101">📱 601-555-0101</a></td></tr><tr><td>Address</td><td>📍 12 Oak St, Jackson, MS 39201</td></tr></table></div>
<div class="card">Customer: Mary Jones <a id="l-cust" href="tel:6015550101">(601) 555-0101</a></div>
<div class="card">Lead: Tom Lee <a id="l-lead" href="tel:6015550102">📞 Call</a></div>
<div class="card">Sub: Ace Gutters <a id="l-sub" href="tel:6015550103">601-555-0103</a> <a id="l-subsms" href="sms:6015550103">💬 Text</a></div>
<div class="card">Vendor: Supply Co <a id="l-ven" href="tel:+16015550104">601-555-0104</a></div>
<div class="card">Leads at risk: Tom Lee · 3 days <a class="gc-ra-sm" id="l-risk" href="tel:6015550102">📞 Call</a></div>
<div class="card">✅ Approvals: Change order for Mary Jones <a id="l-appr" href="tel:6015550101">📞 6015550101</a></div>
<div class="card">STOP person <a id="l-stop" href="tel:6015550199">601-555-0199</a></div>
</main></body></html>`;
const browser = await chromium.launch();
const errors = [], dialogs = [];
async function setup(viewport, opts){
  opts = opts || {};
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  const posts = [];
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/phonetext-core.js')) return route.fulfill({ contentType: 'application/javascript', body: CORE });
    if (u.pathname.endsWith('/phonetext.js')) return route.fulfill({ contentType: 'application/javascript', body: UI });
    if (u.pathname === '/.netlify/functions/texts') {
      if (u.searchParams.get('phonetext')) {
        const to = u.searchParams.get('to');
        const body = opts.notReady ? { ok: true, ready: false, setup: 'Texting not set up yet — Admin → Connections' } : { ok: true, ready: true, paused: true, optedOut: to === '6015550199', blocked: '', from: '(601) 555-0000', fromLabel: '(601) 555-0000 · MS local number' };
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      }
      if (u.searchParams.get('send')) {
        const b = JSON.parse(route.request().postData() || '{}'); posts.push(b);
        const held = b.schedule === '8am';
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, id: 'SMSO_t' + posts.length, held, say: held ? 'Scheduled for 8:00 AM Central (their time)' : undefined,
          message: { id: 'SMSO_t' + posts.length, pid: b.pid, authorName: 'Steven PM 📱 (text to (601) 555-0101)', text: b.text, at: '2026-12-15T16:00:00Z', dir: 'out', smsTo: b.to } }) });
      }
    }
    if (u.hostname === 'crm.test' && u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('https://crm.test/');
  await page.evaluate(({ CRM, signedOut, at }) => {
    window.__GC_AUTH__ = { email: () => signedOut ? '' : 'pm@grayco-cs.com', isAdmin: () => false, marketing: () => false };
    window._crm = Object.assign({ currentUser: { name: 'Steven PM' } }, CRM);
    window.__GC_PT_NOW__ = () => at;
    localStorage.setItem('gc_job_messages', JSON.stringify([{ id: 'SMS_in1', pid: 'P1', authorName: '📱 Mary Jones (text)', text: 'Is the crew coming tomorrow?', at: '2026-12-14T15:00:00Z', dir: 'in', smsFrom: '6015550101' }]));
  }, { CRM, signedOut: !!opts.signedOut, at: opts.at || T10C });
  await page.addScriptTag({ url: '/phonetext-core.js' });
  await page.addScriptTag({ url: '/phonetext.js' });
  await page.waitForFunction(() => !!window._gcPhoneText);
  return { ctx, page, posts };
}
const menuText = p => p.evaluate(() => { const m = document.querySelector('.gcpt-menu'); return m ? m.innerText : ''; });
/* desktop */
{
  const { ctx, page, posts } = await setup({ width: 1440, height: 900 });
  for (const id of ['l-job', 'l-cust', 'l-lead', 'l-sub', 'l-subsms', 'l-ven', 'l-risk', 'l-appr']) {
    await page.click('#' + id);
    const t = await menuText(page);
    ok(/📞 Call/.test(t) && /💬 Text from GrayCo number/.test(t) && /📋 Copy/.test(t) && page.url() === 'https://crm.test/', 'page: ' + id + ' opens Call / Text / Copy', t);
    await page.keyboard.press('Escape');
  }
  await page.click('#l-job'); await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'desktop_menu.png') });
  await page.click('.gcpt-menu [data-pt="text"]');
  await page.waitForSelector('.gcpt-box #gcpt-text');
  await page.waitForFunction(() => !/Checking/.test(document.querySelector('.gcpt-box').innerText));
  const v = await page.$eval('#gcpt-text', x => x.value);
  ok(v === 'Hi Mary, ', 'page: compose prefilled "Hi Mary, "', v);
  const box = await page.$eval('.gcpt-box', x => x.innerText);
  ok(/Job: Jones Roof/.test(box) && /Is the crew coming tomorrow/.test(box) && /MS local number/.test(box) && /Data-entry mode is on — this still goes/.test(box), 'page: Save on = the job, the thread, the From number, data-entry note', box);
  await page.click('.gcpt-chip[data-k="otw"]');
  ok((await page.$eval('#gcpt-text', x => x.value)) === 'Hi Mary, I\'m on my way to you now.', 'page: a starter fills the message');
  await page.screenshot({ path: path.join(SHOTS, 'desktop_compose.png') });
  await page.click('[data-px="send"]');
  await page.waitForSelector('.gcpt-toast');
  ok(posts.length === 1 && posts[0].manual === true && posts[0].pid === 'P1' && posts[0].rec.kind === 'job' && posts[0].to === '6015550101', 'page: Send posts a manual text logged on the job', posts[0]);
  ok(/Sent from the GrayCo number/.test(await page.$eval('.gcpt-toast', x => x.textContent)), 'page: toast says sent');
  ok(JSON.parse(await page.evaluate(() => localStorage.getItem('gc_job_messages'))).some(m => m.id === 'SMSO_t1'), 'page: the message shows on the job\'s messages at once');
  /* sub: only sub record, sub starters */
  await page.click('#l-sub'); await page.click('.gcpt-menu [data-pt="text"]'); await page.waitForSelector('#gcpt-rec');
  const opts = await page.$$eval('#gcpt-rec option', o => o.map(x => x.textContent));
  ok(opts.length === 1 && /Sub: Ace Gutters/.test(opts[0]) && (await page.$eval('#gcpt-text', x => x.value)) === 'Hi Rick, ', 'page: a sub number only offers the sub record (never a customer\'s job)', opts);
  await page.keyboard.press('Escape');
  /* STOP */
  await page.click('#l-stop'); await page.click('.gcpt-menu [data-pt="text"]');
  await page.waitForSelector('[data-pt-state="optout"]');
  ok(/This number opted out/.test(await page.$eval('[data-pt-state="optout"]', x => x.textContent)) && await page.$eval('[data-px="send"]', x => x.disabled), 'page: opted out → "This number opted out", Send off');
  await page.screenshot({ path: path.join(SHOTS, 'desktop_optout.png') });
  await page.keyboard.press('Escape');
  await ctx.close();
}
/* late (9:30 PM) on the phone */
{
  const { ctx, page, posts } = await setup({ width: 390, height: 844 }, { at: T21C });
  await page.click('#l-job'); await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'phone_menu.png') });
  const mb = await page.$eval('.gcpt-menu', x => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right }; });
  ok(mb.l >= 15 && mb.r <= 375, 'phone: the menu is a bottom sheet inside the 16px gutters', mb);
  await page.click('.gcpt-menu [data-pt="text"]'); await page.waitForSelector('#gcpt-text');
  await page.waitForFunction(() => !/Checking/.test(document.querySelector('.gcpt-box').innerText));
  await page.fill('#gcpt-text', 'Hi Mary, the crew is set for tomorrow.');
  await page.click('[data-px="send"]');
  await page.waitForSelector('[data-pt-state="late"]');
  const lt = await page.$eval('[data-pt-state="late"]', x => x.innerText);
  ok(/It's late for Mary/.test(lt) && /9:30 PM/.test(lt) && /Send anyway/.test(lt) && /Schedule for 8 AM/.test(lt) && posts.length === 0, 'phone: 9:30 PM → "It\'s late for Mary — Send anyway / Schedule for 8 AM", nothing sent yet', lt);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, 'phone: no sideways scroll', sw);
  await page.screenshot({ path: path.join(SHOTS, 'phone_late.png') });
  await page.click('[data-px="at8"]');
  await page.waitForSelector('.gcpt-toast');
  ok(posts.length === 1 && posts[0].schedule === '8am' && posts[0].manual === true, 'phone: Schedule for 8 AM posts schedule=8am', posts[0]);
  ok(/8:00 AM/.test(await page.$eval('.gcpt-toast', x => x.textContent)), 'phone: toast says scheduled 8:00 AM');
  await ctx.close();
}
/* not set up + signed out */
{
  const { ctx, page } = await setup({ width: 1440, height: 900 }, { notReady: true });
  await page.click('#l-cust');
  await page.waitForSelector('[data-pt-why="setup"]');
  const t = await menuText(page);
  ok(/Texting not set up yet — Admin → Connections/.test(t) && /📞 Call/.test(t) && /📋 Copy/.test(t), 'page: not set up → the note, Call / Copy still there', t);
  await page.screenshot({ path: path.join(SHOTS, 'desktop_notsetup.png') });
  await page.$eval('.gcpt-menu [data-pt="text"]', x => x.click());
  ok(!(await page.$('.gcpt-box')), 'page: Text does nothing when not set up');
  await ctx.close();
}
{
  const { ctx, page } = await setup({ width: 1440, height: 900 }, { signedOut: true });
  const prevented = await page.evaluate(() => { const a = document.getElementById('l-cust'); let p = null; a.addEventListener('click', e => { p = e.defaultPrevented; e.preventDefault(); }); a.click(); return p; });
  ok(prevented === false && !(await page.$('.gcpt-menu')), 'page: signed out → the phone link is left alone');
  await ctx.close();
}
ok(errors.length === 0, 'no page errors', errors);
ok(dialogs.length === 0, 'no alert / confirm / prompt dialogs', dialogs);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
