// test_CUSTREACH_ui.mjs [worktree] — patch CUSTREACH, the page side, in a real browser (Chromium): the "📣 How they want to hear from us"
// setting inside the 🔕 slot (patch OWNERDEC C) and on the job's Customer card, and "📣 Goes by: …" on ✅ Approvals cards. The two
// script blocks are taken from the built index.html and run on a blank page; contact-pref.js is answered by the test (made-up people).
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const block = id => { const a = html.indexOf('<script id="' + id + '">'); const b = html.indexOf('</script>', a); return a < 0 ? '' : html.slice(a, b + 9); };
const OD = block('gc-patch-ownerdec'), CRB = block('gc-patch-custreach');
ok('0 both blocks are in index.html', !!OD && !!CRB);
const NM = process.env.NODE_PATH ? process.env.NODE_PATH.split(':')[0] : '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules';
const { chromium } = require(path.join(NM, 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [], POSTS = [];
let people = { 'customer:C-1': { kind: 'customer', id: 'C-1', name: 'Rita Rhodes', reach: { ch: ['text'], by: 'office@grayco-cs.com', byName: 'Olive Office', at: '2027-02-01T15:00:00Z' }, history: [] } }, refuse = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  p.on('dialog', d => { errs.push('a dialog: ' + d.message()); d.dismiss(); });
  await p.route('**/*', async route => {
    const u = route.request().url();
    if (/\/\.netlify\/functions\/contact-pref/.test(u)) {
      if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, people, canEdit: false, canReach: true }) });
      const b = JSON.parse(route.request().postData() || '{}'); POSTS.push(b);
      if (refuse) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Only an owner, the office or this customer’s PM can change how they hear from us.' }) });
      const k = 'customer:' + b.id; people[k] = Object.assign({}, people[k], { reach: { ch: b.ch, by: 'pat@grayco-cs.com', byName: 'Pat Miller', at: '2027-02-02T15:00:00Z' } });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, key: k, person: people[k], canReach: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0 16px"><div id="host"></div></body></html>' });
  });
  await p.goto('https://crm.test/');
  await p.evaluate(() => {
    window.__GC_AUTH__ = { fresh: () => ({ access_token: 'tok' }) };
    window._crm = { customers: [{ id: 'C-1', name: 'Rita Rhodes', email: 'rita@example.com' }] };
    window._gcApprovalChip = function(r){ return '<div class="gcao-line"><span class="gcao-chip t2">⚪ Routine</span></div>'; };
    window._gcCustApprovals = () => ({ all: [{ id: 'appr_inv_1', kind: 'invoice', meta: { reach: { route: 'portal', label: 'Portal (active)', why: 'active on the portal' } } }] });
  });
  await p.addScriptTag({ content: OD.replace(/^<script[^>]*>|<\/script>$/g, '') });
  await p.addScriptTag({ content: CRB.replace(/^<script[^>]*>|<\/script>$/g, '') });
  await p.evaluate(() => { document.getElementById('host').innerHTML = window._gcContactPref.slot({ kind: 'customer', id: 'C-1', name: 'Rita Rhodes', email: 'rita@example.com', phone: '9015557401', pid: 'P-1' }); });
  await p.waitForSelector('[data-gccr] select[data-gccr-sel]', { timeout: 10000 });
  const t1 = await p.textContent('[data-gccr]');
  ok('1 the setting shows next to the contact info: "📣 How they want to hear from us: Text", changed by whom', /How they want to hear from us: Text/.test(t1) && /Changed by Olive Office/.test(t1), t1);
  ok('2 the choices: Portal (default) · Portal · Text · E-mail · Text + E-mail', (await p.$$eval('[data-gccr-sel] option', o => o.map(x => x.textContent))).join('|') === 'Portal (default — not set)|Portal|Text|E-mail|Text + E-mail');
  await p.selectOption('[data-gccr-sel]', 'portal');
  await p.waitForFunction(() => document.querySelector('[data-gccr-now]').textContent === 'Portal' && /Pat Miller/.test(document.querySelector('[data-gccr]').textContent), null, { timeout: 10000 });
  ok('3 choosing Portal saves it (what: reach, ch: [portal], the job for the PM check) and shows who changed it', POSTS.length === 1 && POSTS[0].what === 'reach' && POSTS[0].ch.join() === 'portal' && POSTS[0].pid === 'P-1' && POSTS[0].id === 'C-1', POSTS);
  await p.selectOption('[data-gccr-sel]', 'text,email');
  await p.waitForFunction(() => /Text \+ E-mail/.test(document.querySelector('[data-gccr-now]').textContent), null, { timeout: 10000 });
  ok('4 Text + E-mail → ch [text, email]', POSTS[1] && POSTS[1].ch.join() === 'text,email', POSTS[1]);
  refuse = true;
  await p.selectOption('[data-gccr-sel]', 'email');
  await p.waitForFunction(() => /Not saved/.test(document.querySelector('[data-gccr]').textContent), null, { timeout: 10000 });
  ok('5 refused by the server → "Not saved — …" inline and the choice goes back (no popup)', (await p.$eval('[data-gccr-sel]', s => s.value)) === 'text,email' && !errs.some(e => /dialog/.test(e)), await p.textContent('[data-gccr]'));
  const fits = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok('6 phone width (375): no sideways scroll', fits);
  const js = await p.evaluate(() => window._gcCustReach.jobSlot({ id: 'P-1', client: 'Rita Rhodes', clientPhone: '9015557401' }));
  ok('7 the job\'s Customer card: the same slot, for the customer record (C-1) and this job', /data-gccp-kind="customer"/.test(js) && /data-gccp-id="C-1"/.test(js) && /data-gccp-pid="P-1"/.test(js), js);
  const c1 = await p.evaluate(() => window._gcApprovalChip({ src: 'queue', id: 'appr_inv_1' }));
  const c2 = await p.evaluate(() => window._gcApprovalChip({ __raw: { meta: { reach: { route: 'text', label: 'Text' } } } }));
  const c3 = await p.evaluate(() => window._gcApprovalChip({ __raw: { kind: 'announcement', meta: {} } }));
  ok('8 ✅ Approvals: "📣 Goes by: Portal (active)" / "Text" on the card\'s chip line; nothing on a card that is not a customer message', /📣 Goes by: Portal \(active\)/.test(c1) && /⚪ Routine/.test(c1) && /📣 Goes by: Text/.test(c2) && !/Goes by/.test(c3), { c1, c2, c3 });
  ok('9 no page errors, no dialogs', !errs.length, errs);
} catch (e) { ok('threw: ' + String(e.message).slice(0, 300), false); }
await browser.close();
const n = R.length, f = R.filter(x => !x).length;
console.log('CUSTREACH_ui ' + (n - f) + '/' + n);
process.exit(f ? 1 : 0);
