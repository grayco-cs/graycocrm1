// test_PHONEEST.mjs <build-dir> — patch PHONEEST (owner 12/4): the simple phone estimate for a PM. Offline harness, made-up people /
// jobs / numbers; nothing leaves this computer, nothing is sent to a customer.
//   1. a PM on an iPhone: a job → 📐 Estimate → the SIMPLE sheet (templates, rows, terms, Send / Save) — no Estimate Builder, no ✨ / 🧮
//   2. the job's template is picked; rows edit and the total adds up live; ＋ / ✕ lines; the PM's own payment terms are preset
//   3. 💾 Save draft → a normal CRM estimate (held: nothing posted); reopening 📐 Estimate resumes it
//   4. 📤 Send → saved + ONE portal-sign request, portalOnly, the total and the lines; no e-mail / text function called
//   5. the record: the builder's fields (pid, lines qty / unit / cost / charge / mult, totalCharge, proposalTemplate, payTerms, propTerms);
//      📄 Paperwork uses it; marked signed → its total is the contract (CONTRACTAMT)
//   6. a Mississippi job: the prices include the 3.5% (shown), msInLines, line cost × 1.035 = the price (the builder shows the same)
//   7. FIELDDOCS 📐 New estimate on the phone → the same sheet; "Upload a paper" → the picker without ✨ Draft / 🧮 builder
//   8. the desk (the same PM, a computer): the picker / 📐 New estimate still open the full builder; no page errors, no dialogs
import { pathToFileURL } from 'url';
import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ACC = H.ACCOUNTS;
const ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), PM = Object.keys(ACC).find(k => ACC[k].name === 'Demo PM');
const URLP = 'https://crm.grayco-cs.com/portal.html#t=' + 'S'.repeat(20) + 'ampleOnlyNotReal' + 'x'.repeat(7);
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner' }, { id: 'C2', name: 'Sample MS Owner', phone: '6625550100', type: 'Homeowner' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Homeowner', clientPhone: '(901) 555-0100', pm: 'Demo PM', status: 'bidding', portalUrl: URLP.replace('S', id.slice(1)), updatedAt: now, createdAt: now }, o);
  H.cset('projects', [pj('P1', { name: 'Sample Homeowner — Re-roof', address: '123 Sample St, Memphis TN 38117', type: 'Roofing' }),
    pj('P2', { name: 'Sample MS Owner — Deck', client: 'Sample MS Owner', clientPhone: '(662) 555-0100', address: '45 Sample Ln, Southaven, MS 38671', type: 'Residential Reno' })]);
  H.cset('estimates', []);
  H.cset('gc_pay_pref:' + PM, { pay: 'net15', days: 15, final: '', at: now, by: PM });   /* the PM's own payment terms default (patch PROPFIX) */
  for (const k of ['projectDocs', 'leads', 'cos', 'invs']) H.cset(k, []);
}
const SIGN = [];
H.onFn('portal', ({ body }) => (body && body.action === 'create') ? { ok: true, url: URLP.replace('S', 'T') } : { ok: true });
H.onFn('portal-sign', ({ body }) => { SIGN.push(body); if (body && body.action === 'list') return { ok: true, items: [] }; return { ok: true, made: true, id: 'SR' + SIGN.length, portalOnly: !!(body && body.portalOnly) }; });
const IPHONE = () => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone door (every role → the quick form); this test keeps PHONEEST's own sheet behind QUICKEST's kill switch */ try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
async function comp(name, who, mobile){
  const A = await H.computer(name, mobile ? { build, mobile: true, init: IPHONE } : { build, viewport: { width: 1280, height: 900 } });
  await H.signIn(A, who, 9000);
  await H.waitFor(A, () => !!(window._gcPhoneEst && window._gcEstTpl && window._gcPropTerms && window._gcEstFlow && typeof window._gcJobDashboard === 'function' && (window._crm && window._crm.projects || []).length >= 2), null, 60000);
  await sleep(3000);
  return A;
}
const est = (A, id) => A.ev(id => (window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === id) || null, id);
const mine = A => A.ev(() => (window._gcEstimatesState || window._crm.estimates || []).filter(e => e && e.source === 'phone-simple').map(e => e.id));
const CS = [];
try {
  world();
  const M = await comp('PM-PHONE', PM, true); CS.push(M);
  const pg = M.page();
  const st0 = await M.ev(() => window._gcPhoneEst.state());
  ok(st0.want && st0.pm && st0.phone, 'a PM on an iPhone: the simple estimate is his (by role and width)', st0);

  console.log('1. a job → 📐 Estimate → the simple sheet');
  await M.ev(() => { document.querySelectorAll('#_gcJobPick,._gcSheetOv,.gc-fh-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await sleep(1500);
  const door = await M.ev(() => { const d = document.getElementById('_gcJobDash'); if (!d) return ''; /* FIELDSIMPLE: a PM phone's job page has its own 📐 Estimate button (the old tile is hidden) */ const fs = d.querySelector('[data-fs-j="est"]'); if (fs && fs.offsetParent) return 'fs'; const b = d.querySelector('[data-fm="est"]') || d.querySelector('[data-fa="est"]'); return b ? (b.getAttribute('data-fm') ? 'fm' : 'fa') : ''; });
  if (door) await pg.locator('#_gcJobDash ' + (door === 'fs' ? '[data-fs-j="est"]' : door === 'fm' ? '[data-fm="est"]' : '[data-fa="est"]')).first().tap();
  else await M.ev(() => window._gcFieldTools.run('est', 'P1'));
  await H.waitFor(M, () => !!document.getElementById('gc-phest'), null, 8000);
  const sh = await M.ev(() => { const o = document.getElementById('gc-phest'); if (!o) return null; const r = o.getBoundingClientRect(), cs = getComputedStyle(o.querySelector('.in'));
    return { tpls: [...o.querySelectorAll('[data-pe-tpl]')].map(b => b.getAttribute('data-pe-tpl') + '=' + b.textContent.trim()), on: (o.querySelector('[data-pe-tpl][aria-pressed="true"]') || {}).textContent, rows: o.querySelectorAll('[data-pe-row]').length,
      send: (o.querySelector('[data-pe="send"]') || {}).textContent, save: (o.querySelector('[data-pe="save"]') || {}).textContent, note: (o.querySelector('.note') || {}).textContent, w: r.width, sw: document.documentElement.scrollWidth, bg: cs.backgroundColor,
      builder: !!document.querySelector('[data-e="builder"],[data-e="draft"],#ej-ptpl'),
      small: [...o.querySelectorAll('button,input,select,textarea')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.outerHTML.slice(0, 60)) }; });
  ok(!!sh, 'the 📐 Estimate tile opens the simple sheet (' + (door || 'tool') + ')', sh);
  ok(sh && !sh.builder, 'no Estimate Builder, no ✨ Draft / 🧮 builder choices on the phone', sh);
  ok(sh && sh.tpls.length >= 3 && sh.tpls.some(t => /GrayCo — Residential/.test(t)) && sh.tpls.some(t => /^std=/.test(t)), 'GrayCo\'s proposal templates are listed (PORTALTPL + the standard)', sh && sh.tpls);
  ok(sh && /GrayCo — Residential/.test(sh.on || ''), 'the job\'s own template is picked (residential roofing → GrayCo — Residential)', sh && sh.on);
  ok(sh && sh.rows === 1 && /Send to customer/.test(sh.send) && /Save draft/.test(sh.save) && /desktop/i.test(sh.note) && /nothing is e-mailed or texted/i.test(sh.note), 'one empty row (no made-up price), 📤 Send to customer\'s portal, 💾 Save draft, the desktop note', sh);
  ok(sh && sh.sw <= 392 && sh.bg === 'rgb(255, 255, 255)', 'fits the phone, light (white) sheet', sh && { sw: sh.sw, bg: sh.bg });
  ok(sh && !sh.small.length, 'big touch targets (every control ≥ 44 px tall)', sh && sh.small);

  console.log('2. rows, live total, terms');
  await H.waitFor(M, () => { const s = document.querySelector('#gc-phest [data-pe-f="pay"]'); return s && s.value === 'mine'; }, null, 10000);   /* his default is read once when the sheet opens */
  const pay0 = await M.ev(() => { const s = document.querySelector('#gc-phest [data-pe-f="pay"]'); return { v: s.value, t: s.options[s.selectedIndex].text, n: document.querySelector('#gc-phest [data-pe-paynote]').textContent }; });
  ok(pay0.v === 'mine' && /Net 15/.test(pay0.t) && /Your own default/.test(pay0.n), 'payment terms preset from the PM\'s own default (Net 15)', pay0);
  await pg.fill('#gc-phest [data-pe-f="scope"]', 'Tear off the old roof and install new architectural shingles.');
  await pg.locator('#gc-phest [data-pe-r="desc"]').first().fill('Tear off and re-roof');
  await pg.locator('#gc-phest [data-pe-r="amt"]').first().fill('9500');
  const t1 = await M.ev(() => document.querySelector('#gc-phest [data-pe-total]').textContent);
  ok(t1 === '$9,500.00', 'the total follows as you type', t1);
  await pg.locator('#gc-phest [data-pe="add"]').tap();
  await pg.locator('#gc-phest [data-pe-r="desc"]').nth(1).fill('Haul away / dump fees');
  await pg.locator('#gc-phest [data-pe-r="amt"]').nth(1).fill('450');
  await pg.locator('#gc-phest [data-pe="add"]').tap();
  await pg.locator('#gc-phest [data-pe-r="desc"]').nth(2).fill('Gutter guards');
  const t2 = await M.ev(() => ({ t: document.querySelector('#gc-phest [data-pe-total]').textContent, u: document.querySelector('#gc-phest [data-pe-unpriced]').textContent }));
  ok(t2.t === '$9,950.00' && /no amount yet/.test(t2.u), '＋ Add a line: $9,950.00; a line with no amount is pointed out (never priced for him)', t2);
  SIGN.length = 0;
  await pg.locator('#gc-phest [data-pe="send"]').tap(); await sleep(600);
  const blk = await M.ev(() => document.querySelector('#gc-phest [data-pe-st]').textContent);
  ok(/needs its amount/.test(blk) && !SIGN.some(b => b.action === 'request'), 'Send with an unpriced line: says so inline, nothing posted', blk);
  await pg.locator('#gc-phest [data-pe-row]').nth(2).locator('[data-pe="del"]').tap();
  const t3 = await M.ev(() => ({ n: document.querySelectorAll('#gc-phest [data-pe-row]').length, t: document.querySelector('#gc-phest [data-pe-total]').textContent }));
  ok(t3.n === 2 && t3.t === '$9,950.00', '✕ removes a line', t3);

  if (process.env.GC_SHOTS) { await pg.screenshot({ path: path.join(process.env.GC_SHOTS, 'phoneest_sheet.png') }); await pg.evaluate(() => document.querySelector('#gc-phest .in').scrollTo(0, 9999)); await sleep(200); await pg.screenshot({ path: path.join(process.env.GC_SHOTS, 'phoneest_sheet_end.png') }); await pg.evaluate(() => document.querySelector('#gc-phest .in').scrollTo(0, 0)); }
  console.log('3. 💾 Save draft → a CRM estimate, held');
  await pg.locator('#gc-phest [data-pe="save"]').tap(); await sleep(1500);
  const ids = await mine(M);
  const d1 = ids.length ? await est(M, ids[0]) : null;
  ok(ids.length === 1 && d1 && d1.pid === 'P1' && d1.estinHold === true && d1.totalCharge === 9950 && !SIGN.some(b => b.action === 'request'), 'a draft estimate on the job ($9,950), held — nothing posted to the portal', d1 && { pid: d1.pid, hold: d1.estinHold, tot: d1.totalCharge });
  await pg.locator('#gc-phest [data-pe="x"]').tap(); await sleep(300);
  await M.ev(() => window._gcFieldTools.run('est', 'P1')); await sleep(600);
  const re = await M.ev(() => ({ rows: [...document.querySelectorAll('#gc-phest [data-pe-r="desc"]')].map(i => i.value), job: document.querySelector('#gc-phest [data-pe-job]').textContent, id: window._gcPhoneEst.state().cur.id }));
  ok(re.rows.join('|') === 'Tear off and re-roof|Haul away / dump fees' && /your draft/.test(re.job) && re.id === ids[0], '📐 Estimate again on the job resumes the draft', re);

  console.log('4. 📤 Send → the customer\'s portal only');
  const fn0 = M.fn.length;
  await pg.locator('#gc-phest [data-pe="send"]').tap();
  const sent = await H.waitFor(M, () => { const b = document.querySelector('#gc-phest [data-pe-st]'); return b && /✓ In/.test(b.textContent) ? b.textContent : null; }, null, 12000);
  const rq = SIGN.filter(b => b.action === 'request');
  ok(!!sent && /Nothing was e-mailed or texted/.test(sent), 'sent: "✓ In … portal to review and sign … Nothing was e-mailed or texted."', sent);
  ok(rq.length === 1 && rq[0].portalOnly === true && rq[0].projectId === 'P1' && rq[0].refId === ids[0] && rq[0].amount === 9950 && rq[0].kind === 'estimate', 'ONE portal-sign request: portalOnly, this job, this estimate, $9,950', rq);
  ok(rq[0] && rq[0].lines.map(l => l.l + ' ' + l.r).join(' | ') === 'Tear off and re-roof $9,500.00 | Haul away / dump fees $450.00', 'the portal gets the PM\'s lines and prices', rq[0] && rq[0].lines);
  const other = M.fn.slice(fn0).map(f => f.name).filter(n => /mail|sms|text|twilio|notify|send|approv/i.test(n) && n !== 'portal-sign');
  ok(!other.length, 'no e-mail / text / notice function was called', other);

  console.log('5. the record = a normal CRM estimate');
  const e1 = await est(M, ids[0]);
  const L0 = e1 && e1.lines[0];
  ok(e1 && e1.pid === 'P1' && e1.proposalTemplate === 'grayco-resi-portal' && e1.totalCharge === 9950 && e1.estinHold === false && !!e1.portalPostedAt && e1._isDraft === false, 'pid, proposalTemplate, totalCharge, sent (no longer held)', e1 && { pid: e1.pid, tpl: e1.proposalTemplate, tot: e1.totalCharge, hold: e1.estinHold, at: e1.portalPostedAt });
  ok(L0 && L0.desc === 'Tear off and re-roof' && L0.qty === 1 && L0.cost === 9500 && L0.charge === 9500 && L0.mult === '1' && L0.unit === 'LS' && e1.lines.length === 2, 'builder lines: qty 1 × cost at margin 1 = the price', L0);
  ok(e1 && e1.payTerms && e1.payTerms.key === 'net15' && e1.payTerms._fe === true && e1.payTerms.by === 'mine' && e1.propTerms && e1.propTerms.v === 1, 'payTerms (his default) + propTerms like the builder\'s save', e1 && { pay: e1.payTerms, pt: !!e1.propTerms });
  ok(e1 && e1.scope && /architectural shingles/.test(e1.scope.text) && e1.msInLines === false && e1.estimator === 'Demo PM', 'the scope wording, not Mississippi, the PM as estimator', e1 && { scope: e1.scope, ms: e1.msInLines, by: e1.estimator });
  const pk = await M.ev(() => { const k = window._gcEstFlow.packet('P1'); return k && { est: k.est.id, docs: k.docs.length }; });
  ok(pk && pk.est === ids[0] && pk.docs >= 1, '📄 Paperwork uses it', pk);
  const pap = await M.ev(id => { const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === id); return window._gcEstin.proposalHtml(e); }, ids[0]);
  ok(/Tear off and re-roof/.test(pap) && /\$9,950\.00/.test(pap) && /Net 15/.test(pap), 'the proposal paper: his lines, the total, his terms', (pap.match(/Net \d+/g) || []).slice(0, 3));
  const ca = await M.ev(id => { const W = window; if (!W._gcCAmt || !W._gcCAmt.plan) return null;
    const base = () => { let l = null; try { l = W._gcEST && W._gcEST.all ? W._gcEST.all() : null; } catch (e) {} if (!Array.isArray(l) || !l.length) l = W._gcEstimatesState; if (!Array.isArray(l) || !l.length) l = W._crm.estimates; return l || []; };
    const p = W._crm.projects.find(x => x.id === 'P1'), un = W._gcCAmt.plan(p, []);
    const signed = base().map(e => e && e.id === id ? Object.assign({}, e, { status: 'signed', signedAt: new Date().toISOString(), contractSignedAt: new Date().toISOString() }) : e);
    const E = W._gcEST, oldAll = E && E.all, oldS = W._gcEstimatesState, oldC = W._crm.estimates; let o;
    try { if (E && oldAll) E.all = () => signed; W._gcEstimatesState = signed; W._crm.estimates = signed; o = W._gcCAmt.plan(p, []); }
    finally { if (E && oldAll) E.all = oldAll; W._gcEstimatesState = oldS; W._crm.estimates = oldC; }
    return { unsigned: un.act + ' ' + (un.est && un.est.amount), act: o.act, amount: o.top && o.top.amount, kind: o.top && o.top.kind }; }, ids[0]);
  ok(ca && /^estimate 9950$/.test(ca.unsigned) && ca.act === 'fill' && ca.amount === 9950 && ca.kind === 'estimate', 'CONTRACTAMT: unsigned → the job\'s estimate $9,950; signed → $9,950 becomes the contract', ca);

  console.log('6. a Mississippi job');
  await M.ev(() => { window._gcPhoneEst.close(); window._gcPhoneEst.open({ pid: 'P2' }); }); await sleep(500);
  await pg.locator('#gc-phest [data-pe-r="desc"]').first().fill('Build a 12x16 deck');
  await pg.locator('#gc-phest [data-pe-r="amt"]').first().fill('10350');
  const msn = await M.ev(() => { const m = document.querySelector('#gc-phest [data-pe-ms]'); return m && m.style.display !== 'none' ? m.textContent : ''; });
  ok(/Mississippi/.test(msn) && /3\.5%/.test(msn) && /\$350\.00/.test(msn), 'the MS note: the prices include the 3.5% ($350.00 of $10,350)', msn);
  await pg.locator('#gc-phest [data-pe="save"]').tap(); await sleep(1200);
  const e2 = await M.ev(() => (window._gcEstimatesState || window._crm.estimates).find(e => e.source === 'phone-simple' && e.pid === 'P2'));
  const msx = e2 ? await M.ev(e => window._gcProposalMs(e, 10350), e2) : null;
  ok(e2 && e2.msInLines === true && e2.settings.jobState === 'MS' && e2.lines[0].charge === 10350 && Math.abs(e2.lines[0].cost * 1.035 - 10350) < 0.01 && e2.totalCharge === 10350, 'msInLines; the builder\'s math (cost + 3.5%) gives the same $10,350', e2 && { ms: e2.msInLines, l: e2.lines[0], t: e2.totalCharge });
  ok(msx && msx.ms && msx.inLines && Math.abs(msx.included - 350) < 0.01 && msx.grand === 10350, 'window._gcProposalMs: included $350, the contract stays $10,350', msx);

  console.log('7. the other phone doors');
  await M.ev(() => { window._gcPhoneEst.close(); document.querySelectorAll('._gcSheetOv,.gc-fh-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await sleep(1500);
  const ne = await M.ev(() => { const f = document.querySelector('#_gcJobDash [data-fs-j="est"]'); if (f && f.offsetParent) return 'fs'; const m = document.querySelector('#_gcJobDash [data-fs-j="more"]'); if (m && m.getAttribute('aria-expanded') !== 'true') m.click(); return document.querySelector('#_gcJobDash [data-gcne="job"]') ? 'ne' : ''; });   /* FIELDSIMPLE: the simple job page's 📐 Estimate (an active job: under ➕ More) */
  await sleep(400);
  if (ne) await pg.locator('#_gcJobDash ' + (ne === 'fs' ? '[data-fs-j="est"]' : '[data-gcne="job"]')).first().tap(); else await M.ev(() => window._gcFieldDocs.newEstimate('P1'));
  await sleep(600);
  /* patch JOBEST: P1 now has a sent estimate, so the job's 📐 Estimate lists it first — ＋ New → Added estimate is the new-estimate door */
  if (await M.ev(() => !!document.getElementById('gc-jobest'))) { await M.ev(() => document.querySelector('#gc-jobest [data-je="add"]').click()); await sleep(600); }
  const ne2 = await M.ev(() => ({ sheet: !!document.getElementById('gc-phest'), pid: window._gcPhoneEst.state().cur && window._gcPhoneEst.state().cur.pid, builder: !!document.getElementById('ej-ptpl') }));
  ok(ne2.sheet && ne2.pid === 'P1' && !ne2.builder, 'FIELDDOCS 📐 New estimate on the phone → the simple sheet for that job (' + (ne ? 'tapped' : 'called') + ')', ne2);
  await pg.locator('#gc-phest [data-pe="other"]').tap(); await sleep(600);
  const pk2 = await M.ev(() => [...document.querySelectorAll('[data-e]')].filter(b => b.offsetParent).map(b => b.getAttribute('data-e')));
  ok(pk2.includes('upload') && pk2.includes('signed') && !pk2.includes('builder') && !pk2.includes('draft'), '"Upload a paper" → the picker with 📎 / ✍️ only (no ✨ Draft, no 🧮 builder)', pk2);
  await M.ev(() => { document.querySelectorAll('._gcSheetOv,.gc-fh-sheet').forEach(o => o.remove()); window._gcField.estimate({}); }); await sleep(500);
  const q = await M.ev(() => ({ sheet: !!document.getElementById('gc-phest'), job: !!document.querySelector('#gc-phest [data-pe-f="job"]'), opts: document.querySelectorAll('#gc-phest [data-pe-f="job"] option').length }));
  ok(q.sheet && q.job && q.opts >= 2, 'Quick estimate (no job) → the sheet with "pick the job"', q);
  await M.ev(() => window._gcPhoneEst.close());
  ok(!M.errs.length && !M.dialogs.length, 'PM phone: no page errors, no dialogs', [M.errs.slice(0, 3), M.dialogs]);
  await M.close(); CS.length = 0;

  console.log('8. the desk is unchanged');
  const K = await comp('PM-DESK', PM, false); CS.push(K);
  const dk = await K.ev(() => window._gcPhoneEst.state());
  ok(!dk.want && dk.pm && !dk.phone, 'the same PM on a computer: not the phone estimate', dk);
  await K.ev(() => { window.__ne = []; const E = window._gcEST3; if (E && E.newEst) { const f = E.newEst; E.newEst = function(pid){ window.__ne.push(pid); return f.apply(this, arguments); }; } });
  await K.ev(() => window._gcFieldDocs.newEstimate('P1')); await sleep(2500);
  const dn = await K.ev(() => ({ calls: window.__ne, sheet: !!document.getElementById('gc-phest') }));
  ok(dn.calls.length === 1 && dn.calls[0] === 'P1' && !dn.sheet, '📐 New estimate on the desk → the full Estimate Builder (as before)', dn);
  await K.ev(() => { if (window._gcField && window._gcField.estimate) window._gcField.estimate({ pid: 'P1', name: 'x' }); }); await sleep(500);
  const dp = await K.ev(() => ({ sheet: !!document.getElementById('gc-phest'), builder: !!document.querySelector('[data-e="builder"]') }));
  ok(!dp.sheet && dp.builder, 'the 📐 Estimate picker on the desk still offers the 🧮 Estimate builder', dp);
  ok(!K.errs.length && !K.dialogs.length, 'desk: no page errors, no dialogs', [K.errs.slice(0, 3), K.dialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const A of CS) { try { await A.close(); } catch (e) {} }
console.log(`PHONEEST ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
