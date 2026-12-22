// test_PWROUTE — patch PWROUTE + BIDRETRY (owner 12/16, a screenshot of the 7 AM e-mail "🌐 Portal problem — 2 subs got an error from the bid
// site (load) — no answer": "Why does this keep happening" / "the CRM errors go to Nick just send them to me only").
//  A. who hears a portal problem: Owner 1 only by default (by role slot, never a name) — not Owner 2, not the office; the setting can change it.
//  B. the bid site: a phone drops the 'load' request once → asked again quietly → the sub sees their page, NOTHING is reported;
//     dropped twice → the sub sees the message and it is reported once. A save is never sent twice.
// Made-up people only; offline.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
delete process.env.OWNER_EMAILS; delete process.env.OWNER1_EMAIL; delete process.env.OWNER2_EMAIL;
const RT = require(path.join(ROOT, 'netlify/functions/_lib/route.js'));
const PW = require(path.join(ROOT, 'netlify/functions/portalwatch.js'));
let SAVED = null;
Object.assign(RT._D, { kvGet: async () => SAVED, owners: async () => [{ slot: 1, email: 'owner.one@grayco-cs.com' }, { slot: 2, email: 'owner.two@grayco-cs.com' }], center: async () => null, filterMail: async l => ({ keep: l }) });
/* A */
{
  RT._reset();
  const kinds = RT.view({}, []).kinds.map(k => k.id);
  ok(kinds.includes('portal_problem'), 'A1 ⚙ 🔔 Who gets alerts lists "Portal / bid site errors"');
  const who = await PW._test.D.recipients();
  ok(who.length === 1 && who[0].e === 'owner.one@grayco-cs.com', 'A2 by default ONLY Owner 1 hears a portal problem (not Owner 2, not the office)', who);
  SAVED = { targets: { portal_problem: 'owner2' } }; RT._reset();
  const two = (await PW._test.D.recipients()).map(p => p.e);
  ok(two.join() === 'owner.two@grayco-cs.com', 'A3 the setting can send it to someone else (Owner 2 picked → Owner 2 only)', two);
  SAVED = { targets: { portal_problem: 'crm' } }; RT._reset();
  ok((await PW._test.D.recipients()).length === 0, 'A4 "In the CRM only" → no push to anyone');
  SAVED = null; RT._reset();
  /* the notice itself: only Owner 1 is mentioned / pushed */
  const posted = [], pushed = [];
  Object.assign(PW._test.D, { post: async m => { posted.push(m); return true; }, push: async (to) => { pushed.push(...to); return { sent: to.length }; },
    quiet: () => ({ settings: async () => ({}), owners: async () => ({}), tierOf: () => 'emp', quiet: () => false, hold: async () => true }) });
  const g = { sig: 'x1', app: 'bids', kind: 'call', where: 'subportal:load', msg: 'no answer: Load failed', count: 2, devs: { a: 1, b: 1 }, companies: ['Demo Lawn Co', 'Demo Build Inc'], first: new Date().toISOString(), last: new Date().toISOString(), seen: [] };
  let out = null; try { out = await PW._test.notify(g, 'new', Date.now()); } catch (e) { out = { err: e.message }; }
  ok(out && out.to && out.to.join() === 'owner.one@grayco-cs.com' && pushed.join() === 'owner.one@grayco-cs.com' && posted.length === 1 && !/owner\.two/.test(JSON.stringify(posted[0])), 'A5 the 🔔 notice and the phone push go to Owner 1 only', { out, pushed });
}
/* B: the real bid-site call code (subportal-app/src/auth.js api) + the real portalwatch.js in a browser */
const PWDIR = process.env.PLAYWRIGHT_DIR || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules/playwright';
const { chromium } = require(PWDIR);
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const watchSrc = fs.readFileSync(path.join(ROOT, 'portalwatch.js'), 'utf8');
const authSrc = fs.readFileSync(path.join(ROOT, 'subportal-app/src/auth.js'), 'utf8');
const cfgSrc = fs.readFileSync(path.join(ROOT, 'subportal-app/src/config.js'), 'utf8').replace(/import\.meta\.env/g, '({})');
async function run(drops, action, payload){
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  let calls = 0; const reports = [], seen = [];
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body>bids</body></html>' });
    if (u.pathname === '/portalwatch.js') return r.fulfill({ status: 200, contentType: 'application/javascript', body: watchSrc });
    if (u.pathname === '/config.js') return r.fulfill({ status: 200, contentType: 'application/javascript', body: cfgSrc });
    if (u.pathname === '/auth.mjs') return r.fulfill({ status: 200, contentType: 'application/javascript', body: authSrc });
    if (u.pathname === '/.netlify/functions/portalwatch') { reports.push(r.request().postData()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.pathname === '/.netlify/functions/subportal') { const b = JSON.parse(r.request().postData() || '{}'); seen.push(b.action); if (b.action === 'client-error') return r.fulfill({ status: 200, body: '{}' }); calls++; if (calls <= drops) return r.abort('failed'); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { k: 'v' } }) }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const P = await ctx.newPage();
  await P.goto('https://bids.test/');
  await P.addScriptTag({ url: '/portalwatch.js' });
  const res = await P.evaluate(async ([action, payload]) => { const m = await import('/auth.mjs'); try { const r = await m.api(action, payload || { keys: ['k'] }, { anonymous: true }); return { ok: true, r }; } catch (e) { return { ok: false, msg: e.message }; } }, [action, payload || null]);
  await P.waitForTimeout(7500);
  await ctx.close();
  return { res, calls, reports: reports.length, seen };
}
let r = await run(1, 'load');
ok(r.res.ok && r.calls === 2 && r.reports === 0, 'B1 the phone drops the load once → asked again quietly → the sub sees their page, nothing reported', r);
r = await run(2, 'load');
ok(!r.res.ok && /Could not reach GrayCo/.test(r.res.msg) && r.calls === 2 && r.reports === 1, 'B2 dropped twice → the sub sees "Could not reach GrayCo…", reported ONCE', r);
r = await run(1, 'bid-submit');
ok(!r.res.ok && r.calls === 1, 'B3 a save (bid submit) is never sent twice', r);
/* patch SAVERETRY (owner 12/22 "the sub portal is still messing up"): a dropped signal while a bid / message / question is sent */
r = await run(1, 'save', { key: 'bids', upsert: [{ id: 'B1', jobId: 'J1' }] });
ok(r.res.ok && r.calls === 2 && r.reports === 0, 'B5 the signal drops once while a bid is sent → sent again by itself → "sent", nothing reported', r);
r = await run(3, 'save', { key: 'messages', upsert: [{ id: 'M1' }] });
ok(!r.res.ok && r.calls === 3 && r.reports === 1, 'B6 no signal at all → told so after 3 tries, reported ONCE', r);
r = await run(1, 'save', { key: 'users', upsert: [{ id: 'U1' }] });
ok(!r.res.ok && r.calls === 1, 'B7 a profile / staff save is not repeated by itself', r);
r = await run(0, 'load');
ok(r.res.ok && r.calls === 1 && r.reports === 0, 'B4 a normal load: one call, nothing reported', r);
await browser.close();
console.log('PWROUTE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
