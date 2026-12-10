// test_SUBBLOCK_ui.mjs [worktree] [shots-dir] — patch SUBBLOCK, the CRM page side, in a real browser (Chromium): the gc-patch-subblock
// block taken from the built index.html, run on a blank page with a made-up Subs list; bid-hub.js is answered by the test (made-up subs).
//   ⛔ Block this sub (forever) on the sub's page and on each Subs row (by role from the server), the in-page confirm panel (exact e-mail,
//   "Also block everyone @domain" ticked for a company domain, not offered for public mail, optional reason), blocked rows hidden until
//   "⛔ Show blocked", the CRM record marked (⛔ Do not use, old flag kept), ✅ Unblock for Owners only (inline Yes / No). No dialogs.
//   Screenshots (deviceScaleFactor 2): <shots>/subblock_1.png (the confirm panel), <shots>/subblock_2.png (a blocked row + its page).
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const a = html.indexOf('<script id="gc-patch-subblock">'), BLK = a < 0 ? '' : html.slice(a, html.indexOf('</script>', a) + 9);
ok('0 the block is in index.html', !!BLK);
const NM = process.env.NODE_PATH ? process.env.NODE_PATH.split(':')[0] : '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules';
const { chromium } = require(path.join(NM, 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [], POSTS = [];
let me = { canBlock: true, canUnblock: true }, blocks = [];
const PAGE = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:12px 16px;font:13px Inter,Arial,sans-serif;color:#1f2937;background:#fff}'
  + 'table{width:100%;border-collapse:collapse;font-size:12px;border:1px solid #e2e8f0}th{font-size:9px;text-transform:uppercase;color:#64748b;text-align:left;padding:6px 8px;border-bottom:2px solid #e2e8f0;background:#f3f5f9}td{padding:5px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}'
  + '.card{border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin-top:14px}h1{font-size:18px;margin:0 0 6px}</style></head><body><h1>Sub Compliance</h1><div id="cards" data-gcsb-cards="1"></div>'
  + '<table class="gc-subcomp"><thead><tr><th>Sub</th><th>Trade</th><th>Phone</th><th>Can pay?</th><th></th></tr></thead><tbody id="rows"></tbody></table><div class="card" id="page"></div></body></html>';
try {
  const ctx = await browser.newContext({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  p.on('dialog', d => { errs.push('a dialog: ' + d.message()); d.dismiss(); });
  await p.route('**/*', async route => {
    const u = route.request().url();
    if (/\/\.netlify\/functions\/bid-hub/.test(u)) {
      if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, blocks, me }) });
      const b = JSON.parse(route.request().postData() || '{}'); POSTS.push(b);
      if (b.op === 'subblock') { const d = b.domain ? b.email.split('@')[1] : ''; const blk = { id: 'sb_' + b.email.replace(/[^a-z0-9]+/g, '_'), email: b.email, domain: d, company: b.company, crmSubId: b.crmSubId, reason: b.reason, by: 'desk@grayco-cs.com', byName: 'Demo Desk', at: '2026-12-10T15:00:00Z', active: true, history: [] };
        blocks = blocks.filter(x => x.id !== blk.id).concat([blk]); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, block: blk, applied: { invites: 2, jobs: 2, accounts: 1 } }) }); }
      if (b.op === 'subunblock') { if (!me.canUnblock) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Only an Owner unblocks a sub.' }) });
        const blk = Object.assign({}, blocks.find(x => x.id === b.id), { active: false, unblockedBy: 'Demo Owner', unblockedAt: '2026-12-10T16:00:00Z' }); blocks = blocks.map(x => x.id === b.id ? blk : x);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, block: blk }) }); }
      return route.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
  });
  await p.goto('https://crm.test/');
  await p.evaluate(() => {
    window.__GC_AUTH__ = { token: () => 'tok' }; window.TOASTS = []; window._gcToast = (m, bad) => { window.TOASTS.push(m); };
    window._crm = { vendors: [
      { id: 'V-DI', isSub: true, name: 'Demo Interiors LLC', email: 'dusty@demointeriors.test', phone: '901-555-0188', trade: 'Drywall', subFlag: 'preferred', contacts: [{ name: 'Pat', email: 'pat@demointeriors.test' }] },
      { id: 'V-OK', isSub: true, name: 'Good Sub Co', email: 'ok@goodsub.test', phone: '901-555-0100', trade: 'Drywall' },
      { id: 'V-FREE', isSub: true, name: 'Joe Demo Painting', email: 'joe.demo.sub@gmail.com', phone: '901-555-0166', trade: 'Painting' }] };
    window._crm.subs = window._crm.vendors;
    window.__GC_SET_SUBLIST__ = fn => { window._crm.vendors = fn(window._crm.vendors); window._crm.subs = window._crm.vendors; };
  });
  await p.addScriptTag({ content: BLK.replace(/^<script[^>]*>|<\/script>$/g, '') });
  /* the React list as the compiled page draws it: each row's chip host and button host, the sub page host */
  const draw = async (pageId) => p.evaluate(pid => {
    const S = window._gcSubBlock; const L = window._crm.vendors;
    document.getElementById('cards').innerHTML = S.cardsHtml();
    document.getElementById('rows').innerHTML = L.map(w => '<tr><td><b>' + w.name + '</b><div data-gcsb-row="' + w.id + '">' + S.rowChip(w) + '</div></td><td>' + w.trade + '</td><td>' + w.phone + '</td><td>✓ YES</td><td style="white-space:nowrap"><button>Edit</button><span data-gcsb-rowbtn="' + w.id + '">' + S.rowBtn(w) + '</span></td></tr>').join('');
    const r = L.find(x => x.id === pid); document.getElementById('page').innerHTML = r ? '<b>' + r.name + '</b> · ' + r.email + '<div data-gcsb-host="' + r.id + '">' + S.detailHtml(r) + '</div>' : '';
  }, pageId);
  await p.evaluate(() => window._gcSubBlock.load(true));
  await draw('V-DI');
  ok('1 Owners / Executives / the office (canBlock from the server): "⛔ Block this sub (forever)" on the sub\'s page, ⛔ Block on each row', (await p.$$('[data-gcsb-rowbtn] [data-gcsb-act="ask"]')).length === 3 && /Block this sub \(forever\)/.test(await p.textContent('[data-gcsb-host]')));
  await p.click('[data-gcsb-host] [data-gcsb-act="ask"]');
  await p.waitForSelector('[data-gcsb-pn]');
  const pn = await p.textContent('[data-gcsb-pn]');
  ok('2 the confirm panel is in the page (no dialog): the exact e-mails to choose from, "Also block everyone @demointeriors.test" ticked, a reason box, what happens', /Block this sub forever\?/.test(pn) && (await p.$$('[data-gcsb-em]')).length === 2 && await p.isChecked('[data-gcsb-em="dusty@demointeriors.test"]') && await p.isChecked('[data-gcsb-dom]') && /Also block everyone @demointeriors\.test/.test(pn) && !!(await p.$('[data-gcsb-why]')) && /Nothing is deleted/.test(pn) && /never invited again/.test(pn), pn);
  await p.fill('[data-gcsb-why]', 'Demo reason: no-show twice');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subblock_1.png'), fullPage: true });
  await p.click('[data-gcsb-no]');
  ok('3 Cancel closes it, nothing sent', !(await p.$('[data-gcsb-ov]')) && POSTS.length === 0);
  await p.click('[data-gcsb-rowbtn="V-FREE"] [data-gcsb-act="ask"]');
  await p.waitForSelector('[data-gcsb-pn]');
  ok('4 a gmail sub: no "everyone @gmail.com" box — only that one address', !(await p.$('[data-gcsb-dom]')) && /public mail service — only this one address/.test(await p.textContent('[data-gcsb-pn]')));
  await p.click('[data-gcsb-no]');
  await p.click('[data-gcsb-host] [data-gcsb-act="ask"]');
  await p.waitForSelector('[data-gcsb-pn]');
  await p.fill('[data-gcsb-why]', 'Demo reason: no-show twice');
  await p.click('[data-gcsb-go]');
  await p.waitForFunction(() => !document.querySelector('[data-gcsb-ov]'), null, { timeout: 10000 });
  const rec = await p.evaluate(() => window._crm.vendors.find(x => x.id === 'V-DI'));
  ok('5 ⛔ Block forever: the server gets the exact e-mail, the domain, the reason, the CRM id and phones; the CRM record is marked ⛔ Do not use (old flag kept)',
    POSTS.length === 1 && POSTS[0].op === 'subblock' && POSTS[0].email === 'dusty@demointeriors.test' && POSTS[0].domain === true && POSTS[0].reason === 'Demo reason: no-show twice' && POSTS[0].crmSubId === 'V-DI' && POSTS[0].phones.length === 1
    && rec.subFlag === 'dnu' && rec.subBlockPrevFlag === 'preferred' && rec.subBlocked && rec.subBlocked.domain === 'demointeriors.test', { POSTS, rec });
  await draw('V-DI');
  const hidden = await p.evaluate(() => { const tr = document.querySelector('[data-gcsb-row="V-DI"]').closest('tr'); return getComputedStyle(tr).display; });
  ok('6 the blocked row is hidden from the Subs list by default; "⛔ Show blocked (1)" is offered', hidden === 'none' && /Show blocked \(1\)/.test(await p.textContent('#cards')), hidden);
  await p.check('[data-gcsb-act="show"]');
  await draw('V-DI');
  const shown = await p.evaluate(() => { const tr = document.querySelector('[data-gcsb-row="V-DI"]').closest('tr'); return getComputedStyle(tr).display; });
  const pg = await p.textContent('[data-gcsb-host]');
  ok('7 "Show blocked" shows it, marked ⛔ Blocked (no Block button on it); the sub\'s page: the blocked panel — e-mail, everyone @domain, who / when / why, ✅ Unblock',
    shown !== 'none' && /⛔ Blocked/.test(await p.textContent('[data-gcsb-row="V-DI"]')) && !(await p.$('[data-gcsb-rowbtn="V-DI"] button')) && /Blocked sub/.test(pg) && /everyone @demointeriors\.test/.test(pg) && /Demo Desk/.test(pg) && /no-show twice/.test(pg) && /Unblock/.test(pg), pg);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subblock_2.png'), fullPage: true });
  const fits = await p.evaluate(() => { document.body.style.width = '375px'; return true; });
  me = { canBlock: true, canUnblock: false };
  await p.evaluate(() => window._gcSubBlock.load(true)); await draw('V-DI');
  ok('8 an Executive / the office: no ✅ Unblock ("Only an Owner can unblock.")', !(await p.$('[data-gcsb-host] [data-gcsb-act="unblock"]')) && /Only an Owner can unblock/.test(await p.textContent('[data-gcsb-host]')));
  me = { canBlock: false, canUnblock: false };
  await p.evaluate(() => window._gcSubBlock.load(true)); await draw('V-OK');
  ok('9 an estimator / plain staff: no ⛔ Block anywhere (by role from the server)', (await p.$$('[data-gcsb-act="ask"]')).length === 0);
  me = { canBlock: true, canUnblock: true };
  await p.evaluate(() => window._gcSubBlock.load(true)); await draw('V-DI');
  await p.click('[data-gcsb-host] [data-gcsb-act="unblock"]');
  ok('10 ✅ Unblock asks inline first (Yes / No — never a popup)', /Yes, unblock/.test(await p.textContent('[data-gcsb-host]')) && POSTS.length === 1);
  await p.click('[data-gcsb-host] [data-gcsb-act="unblock"]');
  await p.waitForFunction(() => { const r = window._crm.vendors.find(x => x.id === 'V-DI'); return !r.subBlocked; }, null, { timeout: 10000 });
  const rec2 = await p.evaluate(() => window._crm.vendors.find(x => x.id === 'V-DI'));
  ok('11 the Owner unblocks: the old flag (⭐ preferred) is back, the block kept in the record\'s history', POSTS[1] && POSTS[1].op === 'subunblock' && rec2.subFlag === 'preferred' && (rec2.subBlockedHistory || []).length === 1, rec2);
  ok('12 no page errors, no dialogs', errs.length === 0, errs);
} finally { await browser.close(); }
console.log('SUBBLOCK_ui ' + R.filter(Boolean).length + '/' + R.length);
process.exit(R.every(Boolean) ? 0 : 1);
