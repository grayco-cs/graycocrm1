// test_PAYTERMS2.mjs <repo> — patch PAYTERMS2 (owner 12/17) in the browser, desktop + 390 px phone. Made-up people, jobs and money; nothing is sent.
//   1. desktop estimate builder: "📅 Draw schedule | ✅ Pay on completion" + "Due in 15 | 30 days" → saved on the estimate (drawPlan oncomp,
//      payTerms net15 / net30), the proposal sentence, the job made from it (payOnCompletion, payTermsDays)
//   2. 💵 Default payment terms: an admin sets a PM's default (Pay on completion, 30 days) for that PM (gc_kv gc_pay_pref:<e-mail>)
//   3. the progress drag (a person's own key press first): 25/50/25 past 25 → Draw #1 sent with visibleAt = now + 2 min (hidden from the portal
//      until then, visible after), the "→ customer portal in 2 min · ↩ Undo" note; Undo inside the window → archived, never visible, % back;
//      pay on completion: 90 → nothing, 100 → the final invoice due completion + 15 days; a re-drag makes no second invoice; a job with no
//      schedule 0 → 100 → one final invoice; no contract → a note, no invoice, no pop-up
//   4. the phone (PM): a new Quick estimate starts from the PM's default (Pay on completion, 30); 15 picked → saved; ⚙ Settings has the section
//   5. the customer portal (the real portal function): the pay-on-completion final invoice with its due date, no "Draw" wording, a pay line;
//      an invoice still inside its 2 minutes is not listed
// Screenshots (deviceScaleFactor 2) → $GC_SHOTS/payterms2_*.png
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.GC_SHOTS || (process.env.TMPDIR || '/tmp') + '/shots';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ADM = ['wjohnson', 'grayco-cs.com'].join('@'), PMM = ['pm', 'grayco-cs.com'].join('@');
const SEND = /send|mail|sms|text|twilio|resend|notify|push/i;
const ymd = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
const plusDays = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return ymd(d); };
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Pat Sample', email: PMM, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Homeowner', clientPhone: '(901) 555-0100', pm: 'Pat Sample', status: 'In Progress', updatedAt: now, created: '2026-12-10', startDate: '2026-12-11' }, o);
  H.cset('projects', [
    pj('P1', { name: 'Sample Homeowner — Kitchen', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno', status: 'Estimate' }),
    pj('PD', { name: 'Sample Deck (25/50/25)', address: '10 Sample St, Memphis TN 38117', contract: 20000, pct: 0, drawSchedule: '25/50/25', payTermsDays: 30 }),
    pj('PU', { name: 'Sample Fence (undo)', address: '11 Sample St, Memphis TN 38117', contract: 10000, pct: 0, drawSchedule: '25/50/25' }),
    pj('PO', { name: 'Sample Paint (pay on completion)', address: '12 Sample St, Memphis TN 38117', contract: 12000, pct: 50, payOnCompletion: true, drawMode: 'plan', drawPlan: { key: 'oncomp', from: 'EVX' }, payTerms: 'net15', payTermsDays: 15, payTermsAt: now }),
    pj('PZ', { name: 'Sample Repair (no schedule)', address: '13 Sample St, Memphis TN 38117', contract: 8000, pct: 40, drawSchedule: '' }),
    pj('PN', { name: 'Sample Shed (no contract)', address: '14 Sample St, Memphis TN 38117', contract: 0, pct: 40, payOnCompletion: true, drawMode: 'plan', drawPlan: { key: 'oncomp' } })]);
  const L = [{ cat: 'Kitchen', desc: 'Cabinets and counters', qty: 1, unit: 'LS', unitPrice: 9660, cost: 9660, charge: 9660, type: 'sub' }];
  H.cset('estimates', [{ id: 'EV1', pid: 'P1', name: 'Kitchen', estimator: 'Pat Sample', client: 'Sample Homeowner', jobType: 'Residential', status: 'Draft', lines: L, totalCharge: 9660, firstSavedAt: now, savedAt: now }]);
  H.cset('invs', []);
  for (const k of ['projectDocs', 'leads', 'cos', 'changeOrders']) H.cset(k, []);
  for (const k of ['cos', 'changeOrders']) H.cset(k, [{ id: 'COZ', pid: 'PZ', desc: 'Extra outlet', amt: 900, status: 'approved', createdAt: now }]);   /* FINALLEFT: signed extra work goes on the final invoice */
}
H.onFn('automations', () => ({ ok: true, settings: true, row: {}, log: [], admin: true, held: {} }));   /* no saved switches: the defaults */
H.onFn('portal', () => ({ ok: true }));
async function comp(name, email, mobile){
  const A = await H.computer(name, { build, mobile, viewport: mobile ? undefined : { width: 1366, height: 900 } });
  await H.signIn(A, email, 9000);
  await H.waitFor(A, () => !!(window._gcPropTerms && window._gcEstin && (window._crm && window._crm.projects || []).length >= 6), null, 90000);
  await sleep(2500);
  return A;
}
async function shot(A, sel, file, w, hgt){
  const pg = A.page(), cdp = await pg.context().newCDPSession(pg);
  try { await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 2, mobile: w < 500 }); await sleep(500);
    await pg.evaluate(sel => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ block: 'center' }); }, sel); await sleep(300);
    const el = await pg.$(sel); if (!el) return false; await el.screenshot({ path: path.join(SHOTS, file) }); return true;
  } catch (e) { return false; } finally { await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); await cdp.detach().catch(() => {}); }
}
const invsOf = (A, pid) => A.ev(pid => (window._crm.invoices || []).filter(i => i && i.pid === pid).map(i => ({ id: i.id, amt: i.amt, status: i.status, archived: !!i.archived, visibleAt: i.visibleAt, due: i.due, drawType: i.drawType, desc: i.desc, isFinal: !!i.isFinal })), pid);
const CS = [];
try {
  world();
  const A = await comp('ADMIN', ADM, false); CS.push(A);
  const fn0 = A.fn.length, pg = A.page();
  ok(await A.ev(() => !!window._gcPayTerms2), 'patch PAYTERMS2 is on the page');
  ok(await A.ev(() => window._gcAutoOn && window._gcAutoOn('progress_autodraw') === true), '🤖 Progress-slider auto-draw is ON by default');

  console.log('1. desktop estimate builder: Pay on completion, 15 / 30 days');
  await A.ev(() => window._setView && window._setView('projects')).catch(() => {});
  let bOpen = false;
  for (let k = 0; k < 3 && !bOpen; k++) { await A.ev(() => window._gcEST3.newEst('P1', { full: true })).catch(() => null); bOpen = !!await H.waitFor(A, () => !!document.querySelector('#ej-pt [data-pt-terms="oncomp"]'), null, 45000); }
  ok(bOpen, 'the builder\'s 📋 Terms panel has "📅 Draw schedule | ✅ Pay on completion"');
  if (bOpen) {
    await pg.click('#ej-pt [data-pt-dd]'); await sleep(300);   /* patch TERMSDROP: the terms open with one tap */
    await pg.locator('#ej-pt [data-pt-terms="oncomp"]').click(); await sleep(600);
    const b1 = await A.ev(() => { const P = window._gcPropTerms, st = P.state(P.builderEst()); return { key: st.plan.key, days: st.pay.days, due15: (document.querySelector('#ej-pt [data-pt-due="15"]') || {}).getAttribute && document.querySelector('#ej-pt [data-pt-due="15"]').getAttribute('aria-pressed') }; });
    ok(b1.key === 'oncomp' && b1.days === 15 && b1.due15 === 'true', 'tap ✅ Pay on completion → "Due in: 15 days" picked (the default)', b1);
    await pg.locator('#ej-pt [data-pt-due="30"]').click(); await sleep(600);
    const b2 = await A.ev(() => { const P = window._gcPropTerms, e = { id: 'EVT', pid: 'P1', lines: [] }; P.onSave(e); const be = Object.assign({}, P.builderEst(), { payTerms: e.payTerms, drawPlan: e.drawPlan });
      const h = window._gcEstin.proposalHtml(Object.assign({}, be, { id: 'EVT', pid: 'P1' })), m = /data-gc-pt-pay="[^"]*">([^<]*)</.exec(h);
      const p = { id: 'PNEW', name: 'Sample won job', client: 'Sample Homeowner', status: 'estimating', contract: 0, pct: 0 }; P.jobHook(p, Object.assign({}, be, { id: 'EVT', pid: 'PNEW' }), true);
      return { pt: e.payTerms, dp: e.drawPlan, sentence: m && m[1], job: { poc: p.payOnCompletion, days: p.payTermsDays, ds: p.drawSchedule, key: p.drawPlan && p.drawPlan.key } }; });
    ok(b2.pt && b2.pt.key === 'net30' && b2.pt.days === 30 && b2.pt.final === 'completion' && b2.dp && b2.dp.key === 'oncomp', '30 days → saved on the estimate: payTerms Net 30, final on completion, drawPlan "oncomp"', b2);
    ok(/^Payment due in full upon completion — due within 30 days/.test(b2.sentence || ''), 'the proposal says "Payment due in full upon completion — due within 30 days …"', b2.sentence);
    ok(b2.job.poc === true && b2.job.days === 30 && !b2.job.ds && b2.job.key === 'oncomp', 'the job made from it: pay on completion, 30 days, no draw schedule', b2.job);
    await pg.locator('#ej-pt [data-pt-due="15"]').click(); await sleep(500);
    const b3 = await A.ev(() => { const e = {}; window._gcPropTerms.onSave(e); return e.payTerms && e.payTerms.days; });
    ok(b3 === 15, '15 days → saved as 15', b3);
    await pg.evaluate(() => { [...document.querySelectorAll('body *')].forEach(e => { const c = getComputedStyle(e); if (c.position === 'fixed' && !e.contains(document.getElementById('ej-pt'))) e.style.visibility = 'hidden'; }); });
    if (!await pg.locator('#ej-pt [data-pt-oncomp-row]').isVisible().catch(() => false)) { await pg.evaluate(() => document.querySelector('#ej-pt [data-pt-dd]').click()); await sleep(400); }
    ok(await shot(A, '#ej-pt [data-pt-oncomp-row]', 'payterms2_estimate_desktop.png', 1366, 900), 'screenshot: the desktop builder\'s payment-terms control');
    await pg.evaluate(() => { [...document.querySelectorAll('body *')].forEach(e => { if (e.style.visibility === 'hidden') e.style.visibility = ''; }); });
    if (!await pg.locator('#ej-pt [data-pt-terms="draw"]').isVisible().catch(() => false)) { await pg.locator('#ej-pt [data-pt-dd]').click(); await sleep(400); }   /* TERMSDROP: the choices are behind 📋 Terms */
    await pg.locator('#ej-pt [data-pt-terms="draw"]').click(); await sleep(500);
    const b4 = await A.ev(() => { const P = window._gcPropTerms; return P.state(P.builderEst()).plan.key; });
    ok(b4 !== 'oncomp', '📅 Draw schedule → back to the template\'s schedule (' + b4 + ')', b4);
  }
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} });

  console.log('2. 💵 Default payment terms: an admin sets a PM\'s');
  await A.ev(() => window._gcPayTerms2.openDefaults()); await H.waitFor(A, () => !!document.querySelector('#gcpt2-ov [data-pt2-who]'), null, 10000);
  await pg.selectOption('#gcpt2-ov [data-pt2-who]', PMM); await sleep(800);
  await pg.locator('#gcpt2-ov [data-pt2-t="oncomp"]').click(); await pg.locator('#gcpt2-ov [data-pt2-d="30"]').click(); await sleep(300);
  ok(await shot(A, '#gcpt2-ov .in', 'payterms2_pm_default_desktop.png', 1366, 900), 'screenshot: 💵 Default payment terms (admin, picking the PM)');
  await pg.locator('#gcpt2-ov [data-pt2-save]').click();
  const saved = await H.waitFor(A, () => /✓ Saved/.test((document.querySelector('#gcpt2-ov [data-pt2-msg]') || {}).textContent || ''), null, 10000);
  const kv = H.cget('gc_pay_pref:' + PMM);
  ok(saved && kv && kv.terms === 'oncomp' && kv.due === 30 && kv.pay === 'net30', 'saved for the PM: Pay on completion, 30 days (gc_kv gc_pay_pref:<their e-mail>)', kv);
  ok(!H.cget('gc_pay_pref:' + ADM), 'the admin\'s own default is untouched');
  await A.ev(() => { const o = document.getElementById('gcpt2-ov'); if (o) o.remove(); });

  console.log('3. the progress drag');
  const person = async () => { await pg.keyboard.press('Shift'); };
  await person(); await A.ev(() => window._gcSetProjectPct('PD', 30)); await sleep(1500);
  let iv = await invsOf(A, 'PD');
  const t0 = Date.now();
  ok(iv.length === 1 && iv[0].amt === 5000 && iv[0].status === 'sent' && /^Draw 1/.test(iv[0].drawType), 'drag past 25 on a 25/50/25 job → Draw #1, $5,000, sent (no approval step)', iv);
  const va = iv[0] ? Date.parse(iv[0].visibleAt) : 0;
  ok(va > t0 + 100e3 && va < t0 + 125e3, 'visibleAt = now + 2 minutes', iv[0] && iv[0].visibleAt);
  const vis = await A.ev(id => { const i = window._crm.invoices.find(x => x.id === id), O = window.GCOneSrc, real = Date.now; const a = O.inv.isCustomer(i); Date.now = () => real() + 121e3; const b = O.inv.isCustomer(i); Date.now = real; return [a, b]; }, iv[0] && iv[0].id);
  ok(vis[0] === false && vis[1] === true, 'the portal rule: hidden for 2 minutes, then shown', vis);
  const toast = await A.ev(() => { const t = document.getElementById('gcpt2-toast'); return t && t.style.display !== 'none' ? t.textContent : ''; });
  ok(/🧾 Draw #1 · \$5,000 → waits for the PM’s OK in Approvals/.test(toast) && /Undo/.test(toast), 'the note: "🧾 Draw #1 · $5,000 → waits for the PM’s OK in Approvals · ↩ Undo"', toast);
  await person(); await A.ev(() => window._gcSetProjectPct('PD', 40)); await sleep(1000);
  ok((await invsOf(A, 'PD')).length === 1, 'a re-drag inside the same step → no second invoice');

  await person(); await A.ev(() => window._gcSetProjectPct('PU', 30)); await sleep(1500);
  let iu = await invsOf(A, 'PU');
  ok(iu.length === 1 && iu[0].amt === 2500, 'undo job: Draw #1 $2,500 made', iu);
  await pg.locator('#gcpt2-toast [data-pt2t="undo"]').click(); await sleep(2000);
  iu = await invsOf(A, 'PU');
  const pu = await A.ev(() => (window._crm.projects.find(p => p.id === 'PU') || {}).pct);
  const vis2 = await A.ev(id => { const i = window._crm.invoices.find(x => x.id === id), O = window.GCOneSrc, real = Date.now; Date.now = () => real() + 300e3; const b = O.inv.isCustomer(i); Date.now = real; return b; }, iu[0] && iu[0].id);
  ok(iu.length === 1 && iu[0].archived && iu[0].status === 'void' && vis2 === false, '↩ Undo inside the window → archived (kept, never deleted), never shown to the customer', iu);
  ok(+pu === 0, 'and the job\'s % is back to 0', pu);

  await person(); await A.ev(() => window._gcSetProjectPct('PO', 90)); await sleep(1200);
  ok((await invsOf(A, 'PO')).length === 0, 'pay on completion: drag to 90 → nothing');
  await person(); await A.ev(() => window._gcSetProjectPct('PO', 100)); await sleep(1500);
  let io = await invsOf(A, 'PO');
  ok(io.length === 1 && io[0].amt === 12000 && io[0].isFinal && io[0].due === plusDays(15) && !/draw/i.test(io[0].drawType + ' ' + io[0].desc), 'drag to 100 → the final invoice $12,000, due completion + 15 days (' + plusDays(15) + '), no "Draw" wording', io);
  await person(); await A.ev(() => window._gcSetProjectPct('PO', 90)); await sleep(800); await person(); await A.ev(() => window._gcSetProjectPct('PO', 100)); await sleep(1200);
  io = await invsOf(A, 'PO');
  ok(io.length === 1, 'back to 90 and up to 100 again → the invoice stays, no second one', io.length);
  await person(); await A.ev(() => window._gcSetProjectPct('PZ', 100)); await sleep(1500);
  const iz = await invsOf(A, 'PZ');
  ok(iz.length === 1 && iz[0].amt === 8900 && iz[0].isFinal && iz[0].status === 'sent', 'no draw schedule, 40 → 100 → ONE final invoice: the contract 8,000 + the signed change order 900', iz);
  await person(); await A.ev(() => window._gcSetProjectPct('PN', 100)); await sleep(1500);
  const nn = await A.ev(() => (window._gcPayTerms2.state().stats.notes || []).slice(-1)[0] || '');
  ok((await invsOf(A, 'PN')).length === 0 && /no contract amount/.test(nn), 'no contract amount → a note ("… has no contract amount — no invoice was made"), no invoice', nn);
  ok(A.dialogs.length === 0, 'no pop-up dialogs anywhere (no alert / confirm / prompt)', A.dialogs);
  const sent = A.fn.slice(fn0).filter(c => SEND.test(c.name) && c.method === 'POST' && /send|reply|text|mail|notify|push/i.test(JSON.stringify(c.body || '').slice(0, 300)));
  ok(sent.length === 0, 'no e-mail / text / push from any of it', sent.map(c => c.name));
  ok(A.errs.length === 0, 'no page errors', A.errs.slice(0, 3));
  await A.close(); CS.length = 0;

  console.log('4. the phone (PM): the default, the Quick estimate, ⚙ Settings');
  const M = await comp('PM-PHONE', PMM, true); CS.push(M);
  const mp = M.page();
  await H.waitFor(M, () => { const m = window._gcPropTerms.myPref(); return !!(m && m.terms === 'oncomp'); }, null, 20000);
  await H.waitFor(M, () => !!(window._gcQuickEst && window._gcQuickEst.open), null, 30000);
  await M.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await H.waitFor(M, () => !!document.querySelector('#gc-qe [data-qe-terms2]'), null, 20000);
  const q1 = await M.ev(() => ({ oc: (document.querySelector('#gc-qe [data-qe="terms"][data-v="oncomp"]') || {}).getAttribute('aria-pressed'), d30: (document.querySelector('#gc-qe [data-qe="due"][data-v="30"]') || { getAttribute(){ return null; } }).getAttribute('aria-pressed'), sched: !!document.querySelector('#gc-qe [data-qe-sched]'), sw: document.documentElement.scrollWidth }));
  ok(q1.oc === 'true' && q1.d30 === 'true' && !q1.sched, 'a new Quick estimate starts from the PM\'s default: ✅ Pay on completion, due in 30 days (no draw schedule shown)', q1);
  ok(q1.sw <= 390, 'fits the 390 px phone', q1.sw);
  await mp.locator('#gc-qe [data-qe-st="q-paint"]').tap().catch(() => {}); await sleep(400);
  await mp.fill('#gc-qe [data-qe-price="0"]', '6000').catch(() => {}); await mp.locator('#gc-qe [data-qe-price="0"]').press('Tab').catch(() => {}); await sleep(300);
  await mp.locator('#gc-qe [data-qe="due"][data-v="15"]').tap(); await sleep(500);
  ok(await shot(M, '#gc-qe [data-qe-terms2]', 'payterms2_estimate_phone_terms.png', 390, 844) && await (async () => { await mp.evaluate(() => document.querySelector('#gc-qe [data-qe-terms2]').parentNode.scrollIntoView({ block: 'center' })); await sleep(300); const el = await mp.$('#gc-qe [data-qe-terms2]'); const box = el && await el.evaluateHandle(e => e.parentNode); if (!box) return false; await box.asElement().screenshot({ path: path.join(SHOTS, 'payterms2_estimate_phone.png') }); return true; })(), 'screenshot: the phone\'s payment-terms control');
  await mp.locator('#gc-qe [data-qe="save"]').tap();
  const q2 = await H.waitFor(M, () => { const e = (window._gcEstimatesState || window._crm.estimates || []).find(x => x.quickEst); return e && e.drawPlan ? { dp: e.drawPlan, pt: e.payTerms } : null; }, null, 15000);
  ok(q2 && q2.dp.key === 'oncomp' && q2.pt.days === 15 && q2.pt.key === 'net15' && q2.pt.final === 'completion', 'saved: drawPlan "oncomp", Net 15, final on completion', q2 || await M.ev(() => (document.querySelector('#gc-qe') || {}).innerText.slice(-400)));
  const set = await M.ev(() => { const o = document.createElement('div'); o.id = 'pt2-settings-test'; o.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:2147483600;overflow:auto;padding:12px'; o.innerHTML = '<div class="acts"></div>'; document.body.appendChild(o);
    window._gcFP.settings(o, { admin: false, close(){} }); const s = o.querySelector('[data-pt2-def]'); return s ? { who: !!s.querySelector('[data-pt2-who]'), t: s.textContent.slice(0, 200) } : null; });
  ok(set && !set.who && /Default payment terms/.test(set.t), '⚙ Settings → 💵 Default payment terms (a PM: his own, no staff picker)', set);
  await sleep(1500);
  ok(await shot(M, '#pt2-settings-test [data-pt2-def]', 'payterms2_pm_default_phone.png', 390, 844), 'screenshot: the PM\'s own default in ⚙ Settings (phone)');
  ok(M.dialogs.length === 0 && M.errs.length === 0, 'phone: no dialogs, no page errors', [M.dialogs, M.errs.slice(0, 3)]);
  await M.close(); CS.length = 0;
} catch (e) { ok(false, 'the CRM run finished', String(e && e.stack || e).slice(0, 900)); }
finally { for (const c of CS) { try { await c.close(); } catch (e) {} } }

console.log('5. the customer portal: a pay-on-completion final invoice');
try {
  const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
  W.setDay(); W.seedSample({ photos: 5, crmDocs: false });
  const P = W.get('projects'), job = P.find(p => p.id === W.S.pid);
  Object.assign(job, { contract: 12000, payOnCompletion: true, drawMode: 'plan', drawPlan: { key: 'oncomp' }, payTerms: 'net15', payTermsDays: 15, drawSchedule: '' });
  W.put('projects', P);
  const inv = W.get('invs').filter(i => i.type === 'sub').concat([
    { id: 'INVOC1', pid: W.S.pid, invNum: '3001', type: 'client', drawType: 'Final (100%)', isFinal: true, desc: 'Final invoice — payment in full on completion — Sample job', amt: 12000, status: 'sent', date: '2026-10-30', due: '2026-11-14', dueDate: '2026-11-14', visibleAt: '2026-10-30T15:02:00Z', createdBy: 'progress drag' },
    { id: 'INVHID', pid: W.S.pid, invNum: '3002', type: 'client', drawType: 'Final', amt: 987, status: 'sent', date: '2026-11-02', due: '2026-11-17', visibleAt: new Date(Date.now() + 10 * 60e3).toISOString(), createdBy: 'progress drag' }]);
  W.put('invs', inv);
  W.resetCaches();
  const srv = await W.startServer(), browser = await W.launch();
  try {
    const ctx = await W.context(browser, 'phone'), pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e.message || e)));
    await pg.goto(srv.ORIGIN + '/#t=' + W.S.link); await pg.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 30000 });
    await pg.click('#tabs button[data-tab="pay"]'); await pg.waitForSelector('.inv', { timeout: 15000 });
    const v = await pg.evaluate(() => { const rows = [...document.querySelectorAll('.inv')].map(r => r.textContent); const fi = document.querySelector('[data-fi-line]');
      return { rows, fi: fi && fi.textContent, all: document.body.textContent, sw: document.documentElement.scrollWidth }; });
    const r = v.rows.find(t => /3001/.test(t)) || '';
    ok(/Final invoice #3001/.test(r) && /\$12,000/.test(r) && /due/i.test(r), 'Payments → Invoices: "Final invoice #3001 · $12,000 · due …"', r.slice(0, 200));
    ok(!/draw/i.test(r), 'no "Draw" wording on it', r.slice(0, 200));
    ok(/Pay/i.test(r), 'with its pay line (💳 Pay now when online payments are on; else how to pay)', r.slice(0, 300));
    ok(/due/.test(v.fi || '') && /12,000/.test(v.fi || ''), 'the Final invoice card says when it is due', v.fi);
    ok(!v.rows.some(t => /3002/.test(t)) && !/\$987/.test(v.all), 'an invoice still inside its 2 minutes is not listed');
    ok(v.sw <= 400 && errs.length === 0, 'portal: fits the phone, no page errors', { sw: v.sw, errs });
    const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(600);
    const el = await pg.evaluateHandle(() => [...document.querySelectorAll('.inv')].find(r => /3001/.test(r.textContent)));
    await pg.evaluate(e => e && e.scrollIntoView({ block: 'center' }), el); await sleep(300);
    const sec = await pg.evaluateHandle(e => e && (e.closest('section') || e), el);
    if (sec.asElement()) await sec.asElement().screenshot({ path: path.join(SHOTS, 'payterms2_portal_final_phone.png') });
    ok(fs.existsSync(path.join(SHOTS, 'payterms2_portal_final_phone.png')), 'screenshot: the pay-on-completion invoice in the customer portal (phone)');
    await ctx.close();
  } finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
} catch (e) { ok(false, 'the portal run finished', String(e && e.stack || e).slice(0, 900)); }
console.log('\nPAYTERMS2: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
