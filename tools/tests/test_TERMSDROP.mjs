// test_TERMSDROP.mjs <repo> — patch TERMSDROP (owner 12/22, a photo of his screen): a new estimate, a job name typed, and "📋 Terms on this
// proposal" filled the page. Wanted: one closed line with a button; the defaults stay; his own exclusions / notes go inside it.
// Made-up people and jobs; nothing is sent. Screenshots → $GC_SHOTS/termsdrop_*.png
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '/tmp/shots'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const now = new Date().toISOString(), ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
let A = null;
try {
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-P1', autoPO: 'PO-P1', name: 'Sample Kitchen', client: 'Sample Homeowner', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno', status: 'Estimate', updatedAt: now }]);
  for (const k of ['estimates', 'customers', 'invs', 'projectDocs', 'leads', 'cos']) H.cset(k, []);
  H.onFn('portal', () => ({ ok: true }));
  A = await H.computer('ADMIN', { build, viewport: { width: 1366, height: 900 } }); await H.signIn(A, ADM, 9000);
  await H.waitFor(A, () => !!(window._gcPropTerms && window._gcEST3 && (window._crm && window._crm.projects || []).length), null, 60000);
  const pg = A.page(); await A.ev(() => window._setView && window._setView('projects')).catch(() => {});
  let up = false; for (let k = 0; k < 3 && !up; k++) { await A.ev(() => window._gcEST3.newEst('P1', { full: true })).catch(() => null); up = !!await H.waitFor(A, () => !!document.querySelector('#ej-pt select'), null, 25000); }
  ok(up, 'the estimate page is open');
  await pg.fill('#ej-name', 'Sample Studio'); await H.sleep(700);
  const look = () => A.ev(() => { const b = document.getElementById('ej-pt'), r = b.getBoundingClientRect(), dd = b.querySelector('[data-pt-dd]'), vis = x => !!(x && x.offsetParent); return { h: Math.round(r.height), w: Math.round(r.width), right: Math.round(r.right), sw: document.documentElement.scrollWidth, iw: innerWidth, dd: vis(dd), exp: dd && dd.getAttribute('aria-expanded'), sum: (b.querySelector('[data-pt-sum]') || {}).textContent, pay: vis(b.querySelector('#ej-pt-pay')), excl: vis(b.querySelector('[data-pt-addtext="excl"]')), note: vis(b.querySelector('[data-pt-addtext="note"]')) }; });
  const saved = () => A.ev(() => { const P = window._gcPropTerms, e = {}; P.onSave(e); const st = P.state(P.builderEst()); return { on: st.items.filter(x => x.on).length, mine: e.propTerms.add.map(x => x.sect + ':' + x.text), pay: e.payTerms.key }; });
  const shot = async n => { await pg.evaluate(() => document.getElementById('ej-name').scrollIntoView({ block: 'start' })); await H.sleep(250); await pg.screenshot({ path: path.join(SHOTS, 'termsdrop_' + n + '.png') }); };
  let l = await look(), s0 = await saved();
  ok(l.dd && l.h <= 80 && !l.pay && !l.excl, 'the terms are ONE closed line, not a page', l);
  ok(/Draw schedule|Pay on completion/.test(l.sum || '') && /exclusion/.test(l.sum || ''), 'the line says what prints now', l.sum);
  ok(s0.on > 0 && s0.pay, 'closed: the default terms still print', s0);
  await shot('closed');
  if (l.dd) {
    await pg.click('#ej-pt [data-pt-dd]'); await H.sleep(300); l = await look();
    ok(l.exp === 'true' && l.pay && l.excl && l.note, 'tap it → everything opens', l);
    await shot('open'); await pg.evaluate(() => document.querySelector('[data-pt-addtext="note"]').scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -200)); await H.sleep(200); await pg.screenshot({ path: path.join(SHOTS, 'termsdrop_own.png') });
    await pg.fill('#ej-pt [data-pt-addtext="excl"]', 'Sample: moving furniture'); await pg.press('#ej-pt [data-pt-addtext="excl"]', 'Enter'); await H.sleep(300);
    await pg.fill('#ej-pt [data-pt-addtext="note"]', 'Sample: work hours 8 to 5'); await pg.click('#ej-pt [data-pt-add="note"]'); await H.sleep(300);
    const s1 = await saved(); l = await look();
    ok(s1.mine.join('|') === 'excl:Sample: moving furniture|note:Sample: work hours 8 to 5' && s1.on === s0.on + 2, 'my own exclusion (Enter) and note (+ add) are on this proposal, the defaults stay', s1);
    ok(l.exp === 'true', 'it stays open while I work in it');
    await pg.selectOption('#ej-pt-pay', 'net15'); await H.sleep(300);
    await pg.click('#ej-pt [data-pt-dd]'); await H.sleep(300); l = await look();
    ok(!l.pay && l.h <= 80 && /Net 15/.test(l.sum) && /2 of your own/.test(l.sum), 'tap again → closed; the line shows the change', l);
    const paper = await A.ev(() => { const P = window._gcPropTerms, e = Object.assign({}, P.builderEst()); P.onSave(e); return window._gcEstin.proposalHtml(Object.assign(e, { id: 'EVT', pid: 'P1', lines: [{ cat: 'Kitchen', desc: 'Cabinets', qty: 1, unit: 'LS', charge: 100, cost: 100 }] })); });
    ok(/Sample: moving furniture/.test(paper) && /Sample: work hours 8 to 5/.test(paper), 'the proposal prints both');
    await pg.setViewportSize({ width: 820, height: 1100 }); await H.sleep(600); l = await look();
    ok(l.dd && l.right <= l.iw + 1 && l.h <= 110, 'a tablet: the line fits', l); await shot('tablet');
  }
} catch (e) { fail++; console.log('  FAIL crash ' + (e && e.stack || e)); }
console.log('TERMSDROP: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
