/* patch PMEXP (owner 12/23: "he can type it directly in or he can add the pdf in that expense, we want system to auto match but he can manuel enter it
   too"). WHO=pm (computer) | phone | admin (the automatic copies arrive). Made-up data. */
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), SH = process.env.GC_SHOTS || '', WHO = process.env.WHO || 'pm', phone = WHO === 'phone';
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), at = new Date().toISOString(), D = at.slice(0, 10); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Porch', client: 'Demo A', clientPhone: '9015550111', address: '1 Demo St, Memphis, TN', type: 'Residential', pm: 'Demo PM', status: 'active', autoPO: 'A101', contract: 5000, createdAt: at }]);
H.cset('leads', []); H.cset('invs', []); H.cset('invoices', []);
const CARD = { id: 'IMP1', pid: 'P1', type: 'expense', vendor: 'LOWES 01234 MEMPHIS', desc: 'LOWES', amt: 61.37, category: 'Materials', date: D, source: 'cc', by: 'CC import', status: 'approved', enteredAt: at };
const HAND = { id: 'EXP1', pid: 'P1', type: 'expense', vendor: 'Home Depot', desc: 'Deck screws', amt: 84, category: 'Materials', date: D, source: 'field', typed: true, by: 'Demo PM', status: 'approved', at, savedAt: at };
const MAIL = { id: 'EXPM-9', mailId: 'MM-9', pid: 'P1', type: 'expense', vendor: 'THE HOME DEPOT #0999', desc: 'Receipt e-mailed in', amt: 84.12, category: 'Materials', date: D, source: 'email:receipts@', by: 'receipts@ (automatic)', invNum: 'H0101-202020', receipt: 'https://demo.test/r.pdf', receiptName: 'r.pdf', status: 'approved', enteredAt: at };
H.cset('expenses', WHO === 'admin' ? [HAND] : [CARD]);
H.onFn('claude-proxy', () => ({ content: [{ type: 'text', text: JSON.stringify({ vendor: 'Demo Lumber Yard', date: D, total: 212.4, tax: 18.9, ticketNo: 'T5501', lineItems: [], confidence: {} }) }] }));
const c = await H.computer('pmexp-' + WHO, phone ? { build: process.argv[2] || '.', phone: true, mobile: true } : { build: process.argv[2] || '.' }), pg = c.page();
const live = () => c.ev(() => (window._crm.expenses || []).filter(e => e.pid === 'P1' && !e._dupOf && !e.archived));
const tabTotal = () => c.ev(() => { const m = /(\d+) expenses · (\$[\d,.]+) total/.exec(document.body.innerText); return m ? m[1] + '|' + m[2] : ''; });
const shot = async n => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await pg.screenshot({ path: SH + '/' + n + '.png' }); } };
try {
  ok(await H.signIn(c, WHO === 'admin' ? AD : PM, 9000), 'signs in'); if (phone) await pg.setViewportSize({ width: 390, height: 844 });
  await H.waitFor(c, () => window._gcPhoneFile && window._gcPhoneFile.typed && window._gcRP && (window._crm.projects || []).length && (window._crm.expenses || []).length ? 1 : 0, null, 60000);
  const openForm = async () => {
    if (!phone) { await H.waitFor(c, () => document.querySelector('[data-gcx-add]') ? 1 : 0, null, 15000); await pg.click('[data-gcx-add]'); }
    else { await H.waitFor(c, () => document.querySelector('#_gcJobDash [data-pmf-a="receipt"],#_gcJobDash [data-fs-j="receipt"],#_gcJobDash [data-fm="receipt"]') ? 1 : 0, null, 15000);
      await c.ev(() => { const l = [...document.querySelectorAll('#_gcJobDash [data-pmf-a="receipt"],#_gcJobDash [data-fs-j="receipt"],#_gcJobDash [data-fm="receipt"]')].find(e => e.getBoundingClientRect().width > 0) || document.querySelector('#_gcJobDash [data-fm="receipt"]'); l.scrollIntoView({ block: 'center' }); l.click(); });
      await pg.click('[data-rc-src="type"]'); }
    await pg.waitForSelector('[data-gc-exp-type="P1"]', { timeout: 8000 }); };
  if (phone) await c.ev(() => { window._gcCurrentJob = 'P1'; window._gcJobDashboard('P1'); });
  else await c.ev(() => { sessionStorage.setItem('grayco_subtab', 'expenses'); window._setView('projects'); window._navToJob('P1'); });
  if (WHO === 'admin') {
    ok(await H.waitFor(c, () => /1 expenses · \$84\.00 total/.test(document.body.innerText) ? 1 : 0, null, 20000), 'the PM\'s typed expense is on the job', await tabTotal());
    await c.ev(m => window._setExpenses(l => l.concat([m])), MAIL);
    ok(await H.waitFor(c, () => /1 expenses · \$84\.12 total/.test(document.body.innerText) ? 1 : 0, null, 15000), 'the e-mailed receipt comes in: still one expense, with the exact amount', await tabTotal());
    let l = await live(); ok(l.length === 1 && l[0].id === 'EXP1' && l[0].amtTyped === 84 && l[0].invNum === 'H0101-202020' && l[0].receipt === MAIL.receipt && l[0].desc === 'Deck screws', 'the PM\'s entry has the receipt and number, and keeps their note', l);
    ok(await c.ev(() => window._gcExp2.jobPL('P1').spent) === 84.12, 'the job\'s cost counts it once', await c.ev(() => window._gcExp2.jobPL('P1')));
    const none = await c.ev(() => !document.querySelector('[data-gcx-add]') && !!document.querySelector('[data-gcx-enter]')); ok(none, 'the office keeps its own button');
    await shot('pmexp_admin');
  } else {
    await openForm(); await pg.click('#gc-pf-ov [data-rc-a="save"]'); ok(/Type the total first/.test(await pg.innerText('[data-pf-err]')), 'an empty form says what is missing');
    await pg.fill('#gc-pf-total', '$45.50'); await pg.click('#gc-pf-ov [data-rc-a="save"]'); ok(/Type the store/.test(await pg.innerText('[data-pf-err]')), 'no store: it says so');
    await pg.fill('#gc-pf-vendor', 'D'); ok(!(await pg.isVisible('[data-pf-err]')), 'the red line goes away as he types'); await pg.fill('#gc-pf-vendor', '');
    await pg.fill('#gc-pf-vendor', 'Demo Hardware'); await pg.fill('#gc-pf-note', 'Hinges'); await shot('pmexp_' + WHO + '_form'); await pg.click('#gc-pf-ov [data-rc-a="save"]');
    await pg.waitForSelector('#gc-pf-ov', { state: 'detached', timeout: 15000 });
    let l = await live(), e = l.find(x => x.vendor === 'Demo Hardware'); ok(e && e.amt === 45.5 && e.desc === 'Hinges' && e.by === 'Demo PM' && e.typed && e.receipt === false && e.status === 'approved', 'typed in: it is on the job under the PM\'s name', l);
    if (!phone) ok(await H.waitFor(c, () => /2 expenses · \$106\.87 total/.test(document.body.innerText) ? 1 : 0, null, 9000), 'the list and total show it', await tabTotal());
    await openForm(); await pg.fill('#gc-pf-vendor', 'Demo Hardware'); await pg.fill('#gc-pf-total', '45.50'); await pg.click('#gc-pf-ov [data-rc-a="save"]');
    await H.waitFor(c, () => /Already on this job/.test((document.querySelector('[data-pf-err]') || {}).innerText || '') ? 1 : 0, null, 6000); ok(/Already on this job: Demo Hardware, \$45\.50/.test(await pg.innerText('[data-pf-err]')) && (await live()).length === 2, 'the same one twice: it says it is already there and does not save'); await pg.click('#gc-pf-ov [data-rc-a="x"]');
    await openForm(); await pg.fill('#gc-pf-note', 'Studs'); const fc = pg.waitForEvent('filechooser', { timeout: 8000 }); await pg.click('#gc-pf-ov [data-rc-a="attach"]');
    await (await fc).setFiles({ name: 'lumber.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
    ok(await H.waitFor(c, () => document.querySelector('[data-pf-att-st="ok"]') ? 1 : 0, null, 20000), 'the PDF is read', await pg.innerText('[data-pf-att]'));
    ok(await pg.inputValue('#gc-pf-vendor') === 'Demo Lumber Yard' && await pg.inputValue('#gc-pf-total') === '212.40', 'store and total filled in from the PDF'); await shot('pmexp_' + WHO + '_pdf');
    await pg.click('#gc-pf-ov [data-rc-a="save"]'); await pg.waitForSelector('#gc-pf-ov', { state: 'detached', timeout: 15000 });
    e = (await live()).find(x => x.vendor === 'Demo Lumber Yard'); ok(e && e.amt === 212.4 && e.receipt === true && e.receiptRef && e.receiptDocId && e.desc === 'Studs', 'saved with the PDF on it', e);
    await openForm(); await pg.fill('#gc-pf-vendor', "Lowe's"); await pg.fill('#gc-pf-total', '61'); await pg.click('#gc-pf-ov [data-rc-a="save"]'); await pg.waitForSelector('#gc-pf-ov', { state: 'detached', timeout: 15000 });
    l = await live(); e = l.find(x => x.vendor === "Lowe's"); ok(l.length === 3 && e && e.amt === 61.37 && !l.some(x => x.id === 'IMP1'), 'the card charge was already in: joined, exact amount, counted once', l.map(x => [x.id, x.vendor, x.amt]));
    if (!phone) { ok(await H.waitFor(c, () => /3 expenses · \$319\.27 total/.test(document.body.innerText) ? 1 : 0, null, 9000), 'the total is right', await tabTotal()); await shot('pmexp_pm_list'); }
    let CL = null; const t0 = Date.now(); while (Date.now() - t0 < 25000) { const cl = H.cget('expenses'); CL = typeof cl === 'string' ? JSON.parse(cl) : cl; if (Array.isArray(CL) && CL.length === 4) break; await H.sleep(500); } console.log('    reached the cloud after ' + Math.round((Date.now() - t0) / 1000) + ' s'); ok(Array.isArray(CL) && CL.filter(x => !x._dupOf).length === 3 && CL.some(x => x.id === 'IMP1' && x._dupOf), 'saved for everyone; the card row is kept, linked', CL && CL.length);
    ok(await c.ev(() => document.documentElement.scrollWidth - innerWidth < 3), 'fits the screen');
  }
  ok(!(c.errs || []).filter(x => !/ResizeObserver/.test(x)).length, 'no page errors', c.errs);
} catch (e) { ok(false, 'ran to the end', String(e && e.stack).slice(0, 700)); await shot('pmexp_' + WHO + '_fail').catch(() => 0); }
console.log('PMEXP ' + WHO + ': ' + (bad ? bad + ' failed' : 'all passed')); process.exit(bad ? 1 : 0);
