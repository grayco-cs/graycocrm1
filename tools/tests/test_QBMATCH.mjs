// test_QBMATCH.mjs <build-dir> [shot-dir] — patch QBMATCH in Chromium (owner 12/16): the office imports the accounting exports, sees
// "Check this match" cards grouped by customer, approves a batch, and nothing is ever sent to a customer.
// index.html's own accounting import script (patch QBCSV) + /qbmatch-core.js + /qbmatch-ui.js in a stubbed page. MADE-UP data only;
// every request leaves nowhere (all routes answer locally, any function call is counted as a failure).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const block = re => { const i = html.search(re); if (i < 0) return ''; const st = html.lastIndexOf('<script', i), en = html.indexOf('</script>', i); return html.slice(html.indexOf('>', st) + 1, en); };
const S_QB = block(/__GC_PATCH_QBCSV__ — /), S_CORE = fs.readFileSync(path.join(BUILD, 'qbmatch-core.js'), 'utf8'), S_UI = fs.readFileSync(path.join(BUILD, 'qbmatch-ui.js'), 'utf8');
const FX = f => fs.readFileSync(path.join(BUILD, 'tools/tests/fixtures/qbcsv', f), 'utf8');
const FILES = ['qbm_customer_list.csv', 'qbm_vendor_list.csv', 'qbm_invoice_list.csv', 'qbm_transactions.csv', 'qbm_bill_list.csv', 'qbm_sales_by_customer.csv'];
const PWDIR = process.env.PLAYWRIGHT_DIR || 'playwright';
const { chromium } = require(PWDIR);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CRM = {
  projects: [
    { id: 'J1', name: 'Whitfield Porch Rebuild', client: 'Dana Whitfield', address: '123 N Main St, Demo City, TN 38111', autoPO: 'R4101', contract: 7500, status: 'Active', stage: 'In Progress', startDate: '2026-08-15' },
    { id: 'J2', name: 'Oakline Lobby Refresh', client: 'Oakline Properties LLC', address: '88 Elm Avenue, Suite 200, Demo City, TN 38112', autoPO: 'R4102', contract: 3200, status: 'Active', stage: 'In Progress' },
    { id: 'J3', name: 'Lee Deck', client: 'Pat Lee', address: '45 Birch Ln, Demo City, TN 38113', autoPO: 'R4103', status: 'Active', stage: 'In Progress' },
    { id: 'J4', name: 'Lee Basement', client: 'Pat Lee', address: '900 Cedar Ct, Demo City, TN 38114', autoPO: 'R4104', status: 'Active', stage: 'In Progress' },
    { id: 'J5', name: 'Morgan Roof Repair', client: 'Morgan & Sons Roofing, Inc.', address: '7 Pine Rd, Demo City, TN 38116', autoPO: 'R4105', status: 'Active', stage: 'In Progress' },
    { id: 'J6', name: 'Avery Kitchen', client: 'Quinn Avery', address: '300 S Lake Dr, Demo City, TN 38117', autoPO: 'R4106', contract: 3000, status: 'Active', stage: 'In Progress' }],
  customers: [{ id: 'C1', name: 'Dana Whitfield', address: '123 N Main St, Demo City, TN 38111' }, { id: 'C2', name: 'Oakline Properties LLC', address: '88 Elm Avenue, Suite 200, Demo City, TN 38112' },
    { id: 'C3', name: 'Pat Lee', address: '45 Birch Ln, Demo City, TN 38113' }, { id: 'C4', name: 'Pat Lee', address: '900 Cedar Ct, Demo City, TN 38114' },
    { id: 'C5', name: 'Morgan & Sons Roofing, Inc.', address: '7 Pine Rd, Demo City, TN 38116' }, { id: 'C6', name: 'Quinn Avery', address: '300 S Lake Dr, Demo City, TN 38117' }],
  subs: [{ id: 'S1', name: 'Delta Demo Electric' }, { id: 'S2', name: 'Ridge Demo Plumbing' }], vendors: [], changeOrders: [], users: [],
  invs: [{ id: 'I6101', type: 'client', pid: 'J6', client: 'Quinn Avery', invNum: '6101', amt: 2000, status: 'paid', paid: true, date: '2026-09-12' },
    { id: 'I6102', type: 'client', pid: 'J6', client: 'Quinn Avery', invNum: '6102', amt: 1250, status: 'paid', paid: true, date: '2026-09-13' }],
  expenses: []
};

const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const out = { fn: [] };
try {
  for (const vp of [{ width: 1366, height: 900, tag: 'desktop' }, { width: 390, height: 844, tag: 'phone' }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, serviceWorkers: 'block' });
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.host === 'crm.test' && u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial"><main>CRM</main></body></html>' });
      out.fn.push(u.pathname); return r.fulfill({ status: 404, body: '' });
    });
    const P = await ctx.newPage(); const errs = []; P.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    const shot = async n => { if (SHOTS) await P.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };
    await P.goto('https://crm.test/');
    await P.evaluate(crm => {
      const IDB = {}; window.idbGet = async k => IDB[k]; window.idbSet = async (k, v) => { IDB[k] = v; };
      window._crm = JSON.parse(JSON.stringify(crm)); window._crm.invoices = window._crm.invs;
      window._setInvoices = l => { window._crm.invs = l; window._crm.invoices = l; };
      window._setExpenses = l => { window._crm.expenses = l; }; window._setProjects = l => { window._crm.projects = l; };
      window._setCustomers = l => { window._crm.customers = l; }; window._setSubs = l => { window._crm.subs = l; };
      window.__ups = []; window._supaUpsertNow = (k) => { window.__ups.push(k); return Promise.resolve(true); };
      const KV = {}; window.__KV = KV; window._gcOT_kv = { get: k => KV[k] === undefined ? undefined : JSON.parse(JSON.stringify(KV[k])), put: (k, v) => { KV[k] = JSON.parse(JSON.stringify(v)); } };
      window.__ROLE = 'Office'; window._gcMeUser = () => ({ name: window.__ROLE === 'Office' ? 'Office Demo' : window.__ROLE + ' Demo', role: window.__ROLE, email: 'demo@example.test' });
      /* anything that could reach a customer counts here */
      window.__sent = []; const spy = n => function(){ window.__sent.push(n); return Promise.resolve({ ok: true }); };
      ['_gcQueueThankYou', '_gcSendThankYouEmail', '_gcApprSend', '_gcSendEmail', 'sendEmail', '_gcSendText', '_gcQueueApproval', '_gcPortalInvite', '_gcAutoStage'].forEach(n => { window[n] = spy(n); });
      window.alert = () => window.__sent.push('alert'); window.confirm = () => { window.__sent.push('confirm'); return true; }; window.prompt = () => { window.__sent.push('prompt'); return ''; };
    }, CRM);
    await P.addScriptTag({ content: S_QB });
    await P.addScriptTag({ content: S_CORE });
    await P.addScriptTag({ content: S_UI });
    const T = vp.tag === 'phone' ? 'P' : '';
    ok(T + '1 the page parts load with no errors (accounting import, qbmatch-core, qbmatch-ui)', await P.evaluate(() => !!(window._gcQbMatch && window._gcQbmCore && window._gcQbm && window._gcQbCsvImport)) && !errs.length, errs);
    if (vp.tag === 'phone') {
      /* the phone: the office opens a customer's cards from Approvals and can tap the buttons */
      await P.evaluate(async files => { await window._gcQbm.open('report'); await window._gcQbm.preview(files); await window._gcQbm.import(); }, FILES.map(n => ({ name: n, text: FX(n) })));
      await P.evaluate(() => { const r = window._gcQbm.apxRows({ kind: 'office' }).find(x => /Pat Lee/.test(x.title)); r.approve.f(); });
      await P.waitForSelector('[data-qbm-grp="pat lee"] [data-qbm-card]', { timeout: 8000 });
      const fit = await P.evaluate(() => ({ w: document.documentElement.scrollWidth, b: [...document.querySelectorAll('[data-qbm-grp="pat lee"] [data-qbm-cand]')].every(tr => [...tr.querySelectorAll('[data-qbm-pick]')].some(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.right <= 392; })) }));
      ok('P2 on a phone: the Pat Lee cards open from Approvals; no sideways page scroll; every candidate\'s ✅ This one is on screen', fit.w <= 392 && fit.b, fit);
      await shot('qbmatch_office_card_phone');
      await ctx.close(); continue;
    }
    /* ── 1. the office chooses the exports ── */
    await P.evaluate(() => window._gcQbm.open('report'));
    await P.waitForSelector('#gc-qbm-ov [data-qbm-file]', { state: 'attached', timeout: 5000 });
    await P.setInputFiles('#gc-qbm-ov [data-qbm-file]', FILES.map(n => ({ name: n, mimeType: 'text/csv', buffer: Buffer.from(FX(n)) })));
    await P.waitForSelector('#gc-qbm-ov [data-qbm-banner]', { timeout: 8000 });
    const pre = await P.evaluate(() => ({ banner: document.querySelector('[data-qbm-banner]').textContent, go: (document.querySelector('[data-qbm-import]') || {}).textContent, invs: window._crm.invs.length, t: document.querySelector('#gc-qbm-ov').textContent }));
    ok('2 the preview (nothing saved yet): "N% matched automatically · M need office · totals match (…)"; ✅ Import 8 matched rows · save 9 for the office', /\d+% matched automatically · \d+ need office · totals match/.test(pre.banner) && /Import 8 matched rows · save 9 for the office/.test(pre.go) && pre.invs === 2, pre);
    ok('3 the screen never names the accounting system', !/quickbooks/i.test(pre.t), pre.t.match(/.{30}quickbooks.{30}/i));
    await shot('qbmatch_report');
    /* ── 2. Import ── */
    await P.click('#gc-qbm-ov [data-qbm-import]');
    await P.waitForFunction(() => /Imported/.test((document.querySelector('[data-qbm-msg]') || {}).textContent || ''), null, { timeout: 8000 });
    const s1 = await P.evaluate(() => ({ invs: window._crm.invs, exp: window._crm.expenses, kv: window.__KV, cust: window._crm.customers, subs: window._crm.subs, msg: document.querySelector('[data-qbm-msg]').textContent, banner: (document.querySelector('[data-qbm-banner]') || {}).textContent }));
    const inv = n => s1.invs.find(x => x.invNum === n);
    ok('4 the 100% rows are in on their jobs: 6001/6002 → Whitfield Porch Rebuild, 6003 → Oakline, 6006 → Morgan, bill DE-77 → Whitfield (+ its cost row)', inv('6001') && inv('6001').pid === 'J1' && inv('6002').pid === 'J1' && inv('6003').pid === 'J2' && inv('6006').pid === 'J5' && inv('DE-77').pid === 'J1' && s1.exp.some(e => e.subInvId === inv('DE-77').id), s1.invs.map(x => [x.invNum, x.pid]));
    ok('5 each says how it matched ("matched by address + customer name") and is marked imported (history: noSend · noAutomations)', inv('6002').matchedBy === 'matched by address + customer name' && ['6001', '6002', '6003', '6006', 'DE-77'].every(n => inv(n).imported === true && inv(n).importedHistory === true && inv(n).noSend === true && inv(n).noAutomations === true), inv('6002'));
    ok('6 the imported text says "accounting" (desc / by), the payment marked 6002 paid, the CRM\'s own #6101 got the key + how (no history flags)', !/QuickBooks/.test(inv('6001').desc + inv('6001').by) && inv('6002').status === 'paid' && !s1.invs.some(x => /no invoice in the CRM/.test(x.desc || '')) && (inv('6101').qbKeys || []).length === 1 && inv('6101').matchedBy === 'matched by invoice # + amount' && inv('6101').noSend === undefined, [inv('6001').desc, inv('6002').status, inv('6101')]);
    ok('7 nothing new for the 6 rows the office must check (Pat Lee ×2, Jordan Blake, Dana Whitfield w/ Oakline PO, 6102 a cent off, RP-12) — no guesses', !['6004', '6008', '6005', '6007'].some(n => inv(n)) && !s1.invs.some(x => x.invNum === 'RP-12') && inv('6102').amt === 1250 && !inv('6102').qbKeys);
    const cards = Object.values(s1.kv.gc_qbm_cards || {});
    ok('8 the office cards are saved for everyone (gc_kv): 9 open, grouped by customer; the ledger has a row hash per key; a run report is kept', cards.filter(c => c.status === 'open').length === 9 && Object.keys(s1.kv.gc_qbm_ledger || {}).length >= 20 && (s1.kv.gc_qbm_runs || [])[0] && /need office/.test(s1.kv.gc_qbm_runs[0].text), [cards.length, Object.keys(s1.kv.gc_qbm_ledger || {}).length]);
    ok('9 customers linked by name + address get the accounting name (Pat Lee (2) → the Cedar Court Pat Lee); vendors by name; Jordan Blake is NOT made', s1.cust.find(c => c.id === 'C4').acctName === 'Pat Lee (2)' && s1.cust.find(c => c.id === 'C1').acctMatchedBy === 'matched by customer name + address' && s1.subs.find(x => x.id === 'S1').acctName === 'Delta Demo Electric LLC' && !s1.cust.some(c => /Jordan/.test(c.name)));
    /* ── 3. ✅ Approvals: one row per customer, office only ── */
    const apx = await P.evaluate(() => window._gcQbm.apxRows({ kind: 'office' }).map(r => ({ key: r.key, title: r.title, kind: r.kindL, l: r.approve.l })));
    const crewApx = await P.evaluate(() => { window.__ROLE = 'Crew'; const a = window._gcQbm.apxRows({ kind: 'pm' }).length + window._gcQbm.apxRows({}).length; window.__ROLE = 'Office'; return a; });
    ok('10 ✅ Approvals: "Check this match — <customer> (N)" rows for the office (Pat Lee (2) one row); none for a PM / the crew', apx.some(r => r.title === 'Check this match — Pat Lee (2)' && r.kind === 'Check this match') && apx.length >= 5 && crewApx === 0, [apx, crewApx]);
    await P.evaluate(() => { window._gcQbm.apxRows({ kind: 'office' }).find(r => /Pat Lee/.test(r.title)).approve.f(); });
    await P.waitForSelector('[data-qbm-grp="pat lee"] [data-qbm-card]', { timeout: 8000 });
    const pc = await P.evaluate(() => { const g = document.querySelector('[data-qbm-grp="pat lee"]'); return { n: g.querySelectorAll('[data-qbm-card]').length, cands: g.querySelectorAll('[data-qbm-cand]').length, batch: (g.querySelector('[data-qbm-batch]') || {}).textContent, t: g.textContent, other: document.querySelectorAll('[data-qbm-grp]').length }; });
    ok('11 the row opens the office cards for that customer only: 2 cards, each with its candidates (✓ / ✗ per key), ✅ This one / 🆕 Create new / ✖ Skip, "✅ Approve the 2 suggested"', pc.n === 2 && pc.other === 1 && pc.cands === 4 && /Approve the 2 suggested/.test(pc.batch) && /This one/.test(pc.t) && /Create new job/.test(pc.t) && /Skip/.test(pc.t) && /✓/.test(pc.t) && /2 customers named "Pat Lee"/.test(pc.t), pc);
    await shot('qbmatch_office_card');
    /* ── 4. approve the batch ── */
    await P.click('[data-qbm-batch="pat lee"]');
    await P.waitForFunction(() => /2 cards done/.test((document.querySelector('[data-qbm-msg]') || {}).textContent || ''), null, { timeout: 8000 });
    const s2 = await P.evaluate(() => ({ invs: window._crm.invs, kv: window.__KV }));
    const i4 = s2.invs.find(x => x.invNum === '6004'), i8 = s2.invs.find(x => x.invNum === '6008');
    ok('12 the batch: 6004 → Lee Deck, 6008 → Lee Basement, each "office: picked by Office Demo", marked imported; both cards done', i4 && i4.pid === 'J3' && i8 && i8.pid === 'J4' && /office: picked by Office Demo/.test(i4.matchedBy) && i4.noSend === true && Object.values(s2.kv.gc_qbm_cards).filter(c => c.groupKey === 'pat lee').every(c => c.status === 'done'), [i4, i8]);
    /* ── 5. one at a time: This one / Skip / Create new ── */
    await P.evaluate(() => window._gcQbm.open('cards', ''));
    await P.waitForSelector('[data-qbm-grp="quinn avery"]', { timeout: 5000 });
    const c6102 = await P.evaluate(() => Object.values(window.__KV.gc_qbm_cards).find(c => c.rec && c.rec.num === '6102').id);
    await P.click(`[data-qbm-pick="${c6102}"][data-pid="J6"]:visible`);
    await P.waitForFunction(id => (window.__KV.gc_qbm_cards[id] || {}).status === 'done', c6102, { timeout: 8000 });
    const cJB = await P.evaluate(() => Object.values(window.__KV.gc_qbm_cards).find(c => c.type === 'customer' && c.contact.name === 'Jordan Blake').id);
    await P.click(`[data-qbm-create="${cJB}"]`);
    await P.waitForFunction(id => (window.__KV.gc_qbm_cards[id] || {}).status === 'done', cJB, { timeout: 8000 });
    const c6005 = await P.evaluate(() => Object.values(window.__KV.gc_qbm_cards).find(c => c.rec && c.rec.num === '6005').id);
    await P.click(`[data-qbm-skip="${c6005}"]`);
    await P.waitForFunction(id => (window.__KV.gc_qbm_cards[id] || {}).status === 'skipped', c6005, { timeout: 8000 });
    const s3 = await P.evaluate(() => ({ cust: window._crm.customers, invs: window._crm.invs, kv: window.__KV }));
    const jb = s3.cust.find(c => c.name === 'Jordan Blake');
    ok('13 ✅ This one (6102 → Avery Kitchen: the CRM\'s own #6102 keeps $1,250.00, gets the key); 🆕 Create new makes Jordan Blake (history, by the office); ✖ Skip leaves 6005 out', (s3.invs.find(x => x.id === 'I6102').qbKeys || []).length === 1 && s3.invs.find(x => x.id === 'I6102').amt === 1250 && jb && jb.importedHistory === true && jb.noAutomations === true && jb.createdBy === 'Office Demo' && !s3.invs.some(x => x.invNum === '6005'), jb);
    /* the cent the CRM and the accounting system disagree on is caught */
    await P.click('#gc-qbm-ov [data-qbm-view="rec"]');
    await P.waitForSelector('[data-qbm-recbanner]', { timeout: 5000 });
    const rec = await P.evaluate(() => ({ b: document.querySelector('[data-qbm-recbanner]').textContent, cust: document.querySelector('[data-qbm-rec-cust]').textContent, jobs: document.querySelector('[data-qbm-rec-jobs]').textContent, tot: Object.values(window.__KV.gc_qbm_cards).filter(c => c.type === 'total') }));
    ok('14 📊 Reconcile: "✗ off by $0.01 on Quinn Avery" (6102 is $1,250.01 there, $1,250.00 here) → a "Totals to explain" card; not done', /✗ off by \$0\.01 on Quinn Avery/.test(rec.b) && /not done yet/.test(rec.b) && rec.tot.length === 1 && rec.tot[0].status === 'open' && /Whitfield Porch Rebuild/.test(rec.jobs) && /✅ match/.test(rec.cust), rec);
    await shot('qbmatch_reconcile');
    await P.evaluate(id => window._gcQbm.decide([{ id }]), rec.tot[0].id);
    /* ── 6. the same files again → nothing new ── */
    const before = await P.evaluate(() => ({ i: window._crm.invs.length, e: window._crm.expenses.length, c: Object.keys(window.__KV.gc_qbm_cards).length }));
    await P.evaluate(async files => { await window._gcQbm.preview(files); }, FILES.map(n => ({ name: n, text: FX(n) })));
    const again = await P.evaluate(() => ({ go: document.querySelector('[data-qbm-import]').textContent, t: document.querySelector('#gc-qbm-ov').textContent }));
    await P.evaluate(() => window._gcQbm.import());
    const after = await P.evaluate(() => ({ i: window._crm.invs.length, e: window._crm.expenses.length, c: Object.keys(window.__KV.gc_qbm_cards).length, open: Object.values(window.__KV.gc_qbm_cards).filter(c => c.status === 'open').length }));
    ok('15 the SAME files again: "Import 0 matched rows · save 0", 0 new records, 0 new cards (the open ones stay open, once)', /Import 0 matched rows · save 0/.test(again.go) && after.i === before.i && after.e === before.e && after.c === before.c, [again.go, before, after]);
    /* ── 7. history only ── */
    const st = await P.evaluate(() => ({ sent: window.__sent, projects: window._crm.projects.map(p => [p.id, p.stage, p.status]), kvKeys: Object.keys(window.__KV), ups: window.__ups }));
    ok('16 nothing went to a customer: no send / thank-you / reminder / approval-queue call, no request left the page, no customer-message queue in gc_kv; no alert / confirm / prompt', st.sent.length === 0 && out.fn.length === 0 && !st.kvKeys.some(k => /approval_queue|thankyou|email_queue/.test(k)), [st.sent, out.fn, st.kvKeys]);
    ok('17 no job stage or status moved', JSON.stringify(st.projects) === JSON.stringify(CRM.projects.map(p => [p.id, p.stage, p.status])), st.projects);
    /* ── 8. the crew cannot open it ── */
    const crew = await P.evaluate(async () => { document.getElementById('gc-qbm-ov').remove(); window.__ROLE = 'Crew'; const r = await window._gcQbm.open(); return { r, ov: !!document.getElementById('gc-qbm-ov') }; });
    ok('18 the crew is refused (by role) — no screen', crew.r === false && !crew.ov, crew);
    ok('19 no page errors', !errs.length, errs);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
