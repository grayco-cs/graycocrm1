/* test_REFAUTO.mjs [repo] [shot-dir] — the CRM's side of the referral credit: the To-Do lines with "Take it back" / "Change it" and Admin → Referral
   program. The page's own two blocks (gc-patch-td2, gc-patch-ref) from index.html on a blank page, with a made-up admin; the server part is
   test_REFTEXT_fn.mjs. Offline. */
import path from 'path'; import fs from 'fs'; import http from 'http'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const build = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '/tmp/refauto'; fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright');
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const page = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), block = id => { const a = page.indexOf('<script id="' + id + '">'); return page.slice(a, page.indexOf('</script>', a) + 9); };
const ADA = 'ada@example.test', now = new Date().toISOString(), CALLS = []; let ST = { tiers: [{ upTo: 10000, amount: 100 }, { upTo: 25000, amount: 250 }, { upTo: 50000, amount: 400 }, { upTo: 0, amount: 1000 }], auto: 'on', trigger: 'signed_active', siteUrl: 'https://grayco-cs.com' };
const td = (id, label, note, kind, ledgerId) => ({ id, label, note, kind, ledgerId, assignees: [ADA], prio: 'high', addedBy: 'Customer portal', addedAt: now, updatedAt: now, done: false });
const TASKS = [td('refauto_L1', '🎁 Credit added by itself: $400 for Ann Example', 'For referring Sam Friendly — Demo Job is signed and active, contract $30,000. Nothing to do; tap "Take it back" if it is wrong.', 'ref_autocredit', 'L1'),
  td('refafter_RR2_step_1', '⚠️ Demo Bath: the referral credit for Ben Example would be $1,000 now, not $400', 'Ben Example has $400 for referring Fay Friend, and the contract is $62,000 now. None of it is used yet. Nothing was changed.', 'ref_restep', 'L2')];
const HEAD = `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,sans-serif;margin:16px;background:#fff"><div id="_todoMount"></div><div id="adm" style="max-width:760px"></div>
<script>localStorage.setItem('gc_office_tasks', ${JSON.stringify(JSON.stringify(TASKS)).replace(/</g, '\\u003c')});
window._crm = { users: [{ id: 'u1', name: 'Ada Admin', email: '${ADA}', role: 'Admin', active: true }], projects: [{ id: 'P1', name: 'Demo Job', status: 'active' }] };
window.isAdmin = window.isAdminLike = function(){ return true; }; window._gcCurrentUser = window.currentUser = window._crm.users[0];
window.__GC_AUTH__ = { fresh: function(){ return { access_token: 'x' }; }, email: function(){ return '${ADA}'; }, isAdmin: function(){ return true; } };
window.SEC = []; window._gcAdmAddSection = function(c){ window.SEC.push(c); return true; };</script>`;
const HTML = HEAD + block('gc-patch-td2') + block('gc-patch-ref');
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); if (!u.pathname.includes('/functions/')) { r.setHeader('content-type', 'text/html'); return r.end(HTML); }
  let b = ''; q.on('data', x => { b += x; }); q.on('end', () => { const body = b ? JSON.parse(b) : null, act = u.searchParams.get('act'); let o = { ok: true, admin: true, members: [], referrals: [], ledger: [], cards: [], settings: ST, totals: { members: 0, liability: 0 } };
    if (body) CALLS.push({ act, body }); if (u.searchParams.get('settings')) { if (body) ST = Object.assign({}, ST, body); o = { ok: true, settings: ST }; }
    if (act === 'takeback') o = { ok: true, message: '$400 taken back from Ann Example.' }; if (act === 'restep') o = { ok: true, message: 'Changed to $1,000 for Ben Example.' };
    r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)); }); });
await new Promise(z => srv.listen(0, '127.0.0.1', z)); const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
try {
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/'); await pg.evaluate(() => { window._gcTD2.mountTab(document.getElementById('_todoMount')); window._gcTD2.paint(); }); await pg.waitForTimeout(1200);
  const t = await pg.innerText('#_todoMount'), btn = w => pg.locator('#_todoMount button', { hasText: new RegExp('^\\s*' + w + '\\s*$') });
  ok(/Credit added by itself: \$400 for Ann Example/.test(t) && await btn('Take it back').count() === 1 && await btn('Change it').count() === 1, 'the To-Do: two lines, each with its one button', [t.slice(0, 600), errs]);
  await pg.screenshot({ path: path.join(SHOTS, 'admin_takeback.png') });
  await btn('Take it back').click(); await pg.waitForTimeout(1200); await btn('Change it').click(); await pg.waitForTimeout(1200);
  const n = a => CALLS.filter(x => x.act === a), done = await pg.evaluate(() => JSON.parse(localStorage.getItem('gc_office_tasks')).map(x => x.done && !!x.doneBy));
  ok(n('takeback').length === 1 && n('takeback')[0].body.ledgerId === 'L1' && done[0] && !(await btn('Take it back').count()), '"Take it back": the server is asked once, the line is done', [CALLS, done]);
  ok(n('restep').length === 1 && n('restep')[0].body.ledgerId === 'L2' && done[1] && !(await btn('Change it').count()), '"Change it": the server is asked once, the line is done', [CALLS, done]);
  await pg.evaluate(() => { document.getElementById('_todoMount').style.display = 'none'; window.SEC.find(x => x.id === 'referral').render(document.getElementById('adm')); }); await pg.waitForSelector('#adm [data-ra="auto"]'); await pg.waitForTimeout(500);
  const sel = k => pg.evaluate(z => { const e = document.querySelector('#adm [data-ra="' + z + '"]'); return [e.value, e.selectedOptions[0].text, e.options.length]; }, k), a = await sel('auto'), g = await sel('trigger');
  ok(a[0] === 'on' && a[2] === 2 && g[1] === 'When the contract is signed and the job is active' && g[2] === 2 && !/first payment/i.test(await pg.innerText('#adm')), 'Admin: the owner\'s rule in his words; "Add the credit by itself" is On', [a, g]);
  await pg.locator('#adm').screenshot({ path: path.join(SHOTS, 'admin_setting.png') });
  await pg.selectOption('#adm [data-ra="auto"]', 'ask'); await pg.click('#adm [data-ra-act="save"]'); await pg.waitForTimeout(1000);
  ok(ST.auto === 'ask' && ST.trigger === 'signed_active' && ST.tiers.length === 4 && (await sel('auto'))[0] === 'ask', 'Ask first is saved, the rule and the four steps stay', ST); ok(!errs.length, 'no page errors', errs);
} catch (e) { ok(false, 'ran to the end', [String((e && e.stack) || e), errs]); }
await b.close(); srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
