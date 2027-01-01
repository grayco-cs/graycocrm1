// test_QUICKEST.mjs <build-dir> — patch QUICKEST (owner 12/9): the phone's 📐 New estimate is the basic Quick estimate form, the paper is
// GrayCo's own proposal. Offline harness, made-up people / jobs / numbers; nothing leaves this computer, nothing is sent to a customer.
//   1. a PM on an iPhone (375 px): Home → 📐 New estimate → the quick form (not the Estimate Builder); no horizontal scroll; big targets
//   2. pick the job, the Roofing template; fill the "__" squares; edit a line; ＋ add a line; ✕ remove; ↑ reorder; a second trade section
//   3. no price is ever filled: the price boxes start empty, the paper prints a blank line, 📤 Send says "Add a price first"
//   4. 💾 Save → "Saved ✓": a normal CRM estimate on the job (lines per trade at the typed prices, held); in the cloud; after a reload too
//   5. 👁 Preview / PDF = GrayCo's proposal: header (company), PROPOSAL, Project / Location / Submitted To, the trades with their lines and
//      prices, Project Exclusions, the deposit, the payment terms, the signature lines
//   6. 📤 Send → patch ESTIN's approval door (mocked here), no e-mail / text; Data-entry mode → nothing sent
//   7. the owner (admin) edits a template; a PM has no editor
//   8. the desk: 📐 New estimate stays the builder; Estimates has ⚡ Quick estimate; the office sees the PM's estimate
import { pathToFileURL } from 'url';
import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ACC = H.ACCOUNTS;
const ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), PM = Object.keys(ACC).find(k => ACC[k].name === 'Demo PM'), OFF = Object.keys(ACC).find(k => ACC[k].role === 'office');
const SHOTS = process.env.GC_SHOTS || '';
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', phone: '9015550143', active: true },
    { id: 'u-off', name: ACC[OFF].name, email: OFF, role: 'Office', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', email: 'sample.homeowner@example.com', type: 'Homeowner' }]);
  H.cset('projects', [{ id: 'P1', name: 'Sample Homeowner — Re-roof', client: 'Sample Homeowner', clientPhone: '(901) 555-0100', address: '123 Sample St, Memphis, TN 38117', type: 'Roofing', pm: 'Demo PM', status: 'bidding', po: 'PO-Q1', autoPO: 'PO-Q1', updatedAt: now, createdAt: now }]);
  H.cset('estimates', []);
  for (const k of ['projectDocs', 'leads', 'cos', 'invs']) H.cset(k, []);
}
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
async function comp(name, who, mobile){
  const A = await H.computer(name, mobile ? { build, mobile: true, init: IPHONE, viewport: { width: 375, height: 812 } } : { build, viewport: { width: 1280, height: 900 } });
  await H.signIn(A, who, 9000);
  await H.waitFor(A, () => !!(window._gcQuickEst && window._gcEstTpl && window._gcPropTerms && window._gcEstin && (window._crm && window._crm.projects || []).length >= 1), null, 60000);
  await sleep(3000);
  return A;
}
const qs = (A, f) => A.ev(f);
const CS = [];
try {
  world();
  /* ── 1. the PM's phone ── */
  const M = await comp('PM-PHONE', PM, true); CS.push(M);
  const pg = M.page();
  const st0 = await M.ev(() => window._gcQuickEst.state());
  ok(st0.want && st0.phone, 'a PM on an iPhone: the quick estimate is the door', st0);
  console.log('1. Home → 📐 New estimate');
  await M.ev(() => { document.querySelectorAll('._gcSheetOv,.gc-fh-sheet,.gcfp-sheet').forEach(o => o.remove()); });
  let tile = await M.ev(() => { const b = document.querySelector('[data-gcne="home"]'); return b && b.offsetParent ? b.textContent : ''; });
  if (tile) await pg.locator('[data-gcne="home"]').first().tap(); else await M.ev(() => window._gcFieldDocs ? window._gcFieldDocs.newEstimate() : window._gcPhoneEst.open({}));
  await H.waitFor(M, () => !!document.getElementById('gc-qe'), null, 8000);
  const f0 = await M.ev(() => { const o = document.getElementById('gc-qe'); if (!o) return null; const inn = o.querySelector('.in');
    const navy = [...o.querySelectorAll('*')].filter(e => { const c = getComputedStyle(e).backgroundColor; return /rgb\((15, 27, 45|36, 25, 104|15, 36, 64|30, 58, 95)\)/.test(c); }).length;
    return { builder: !!(document.getElementById('gc-est3-acts') && document.getElementById('gc-est3-acts').offsetParent) || !!(document.getElementById('ej-name') && document.getElementById('ej-name').offsetParent),
      sw: document.documentElement.scrollWidth, inSw: inn.scrollWidth, inCw: inn.clientWidth, navy, chips: [...o.querySelectorAll('[data-qe-st]')].map(b => b.textContent),
      prices: [...o.querySelectorAll('[data-qe-price]')].map(i => i.value), small: [...o.querySelectorAll('button,select,input:not([type=checkbox])')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 40).map(b => b.outerHTML.slice(0, 70)) }; });
  ok(!!f0 && /New estimate/.test(tile), 'the Home tile "📐 New estimate" opens the quick form', { tile, f0: !!f0 });
  ok(f0 && !f0.builder, 'not the Estimate Builder (no builder bar, no builder fields)', f0);
  ok(f0 && f0.sw <= 375 && f0.inSw <= f0.inCw, '375 px: no horizontal scroll', f0 && { sw: f0.sw, inSw: f0.inSw, inCw: f0.inCw });
  ok(f0 && f0.navy === 0, 'no navy in the form', f0 && f0.navy);
  ok(f0 && ['Roofing', 'Painting', 'Drywall', 'Roofing + paint / drywall', 'Blank'].every(t => f0.chips.includes(t)), 'templates by trade: Roofing, Painting, Drywall, Roofing + paint / drywall, Blank', f0 && f0.chips);
  ok(f0 && !f0.small.length, 'big touch targets', f0 && f0.small);

  console.log('2. job, template, lines');
  await pg.selectOption('#gc-qe-job', 'p:P1'); await sleep(300);
  await pg.locator('#gc-qe [data-qe-st="q-roof"]').tap(); await sleep(300);
  const f1 = await M.ev(() => ({ head: document.querySelector('#gc-qe [data-qe-head]').textContent, pj: document.getElementById('gc-qe-pj').value, lo: document.getElementById('gc-qe-lo').value, to: document.getElementById('gc-qe-to').value,
    lines: document.querySelectorAll('#gc-qe [data-qe-line^="0:"]').length, blanks: document.querySelectorAll('#gc-qe input.bl').length, paper: document.getElementById('gc-qe-paper').value, price: document.querySelector('#gc-qe [data-qe-price="0"]').value }));
  ok(/Re-roof/.test(f1.head) && f1.pj === 'Sample Homeowner — Re-roof' && /Memphis/.test(f1.lo) && f1.to === 'Sample Homeowner', 'the job fills the overview (project, location, submitted to)', f1);
  ok(f1.lines >= 8 && f1.blanks >= 3 && f1.paper === 'grayco-roofing', 'Roofing: numbered lines with number blanks; GrayCo — Roofing paper', f1);
  ok(f1.price === '', 'the price box starts EMPTY (never filled by the CRM)', f1.price);
  if (SHOTS) { await pg.evaluate(() => { document.querySelector('#gc-qe .in').scrollTop = 0; }); await sleep(200); await pg.screenshot({ path: path.join(SHOTS, 'quickest_form.png') }); }
  await pg.fill('#gc-qe [data-qe-b="0:0:0"]', '27'); await pg.fill('#gc-qe [data-qe-b="0:0:1"]', '2'); await pg.fill('#gc-qe [data-qe-b="0:4:0"]', '30');
  await pg.locator('#gc-qe [data-qe="edit"][data-k="0:1"] .w').first().tap(); await sleep(200);
  await pg.fill('#gc-qe [data-qe-lt="0:1"]', 'Synthetic underlayment over the entire deck, cap-nailed.');
  await pg.locator('#gc-qe [data-qe="done"][data-k="0:1"]').tap(); await sleep(200);
  await pg.locator('#gc-qe [data-qe="add"][data-k="0"]').tap(); await sleep(200);
  const nl = await M.ev(() => document.querySelectorAll('#gc-qe [data-qe-line^="0:"]').length - 1);
  await pg.fill(`#gc-qe [data-qe-lt="0:${nl}"]`, 'Replace __ sheets of rotten decking (as found).');
  await pg.locator(`#gc-qe [data-qe="done"][data-k="0:${nl}"]`).tap(); await sleep(200);
  await pg.fill(`#gc-qe [data-qe-b="0:${nl}:0"]`, '3');
  const pipe = await M.ev(() => [...document.querySelectorAll('#gc-qe [data-qe-line^="0:"]')].findIndex(li => /pipe boots/i.test(li.textContent)));
  await pg.locator(`#gc-qe [data-qe="del"][data-k="0:${pipe}"]`).tap(); await sleep(200);
  const last = await M.ev(() => document.querySelectorAll('#gc-qe [data-qe-line^="0:"]').length - 1);
  await pg.locator(`#gc-qe [data-qe="up"][data-k="0:${last}"]`).tap(); await sleep(200);
  const f2 = await M.ev(() => window._gcQuickEst.state().cur.sections[0].lines.map(l => l.t + '|' + (l.v || []).join(',')));
  ok(f2.some(t => /^Synthetic underlayment over the entire deck, cap-nailed\./.test(t)), 'a line edited (tap → type → ✓)', f2);
  ok(!f2.some(t => /pipe boots/i.test(t)), '✕ removed a line', f2);
  ok(f2[f2.length - 2] && /rotten decking.*\|3$/.test(f2[f2.length - 2]) && /Haul off/.test(f2[f2.length - 1]), '＋ added a line with its own number blank; ↑ moved it up one', f2.slice(-3));
  ok(/\|27,2$/.test(f2[0]) && f2.some(t => /architectural shingles.*\|30$/.test(t)), 'the squares typed in place', [f2[0], f2[4]]);
  await pg.locator('#gc-qe [data-qe="addsec"]').tap(); await sleep(200);
  await pg.fill('#gc-qe [data-qe-tr="1"]', 'Painting / drywall');
  await pg.fill('#gc-qe [data-qe-lt="1:0"]', 'Paint __ SF of ceilings; prime the patched areas.');
  await pg.locator('#gc-qe [data-qe="done"][data-k="1:0"]').tap(); await sleep(200);
  await pg.fill('#gc-qe [data-qe-b="1:0:0"]', '520');
  if (SHOTS) { await pg.evaluate(() => { const l = document.querySelector('#gc-qe [data-qe-line="0:3"]'); if (l) l.scrollIntoView({ block: 'start' }); }); await sleep(200); await pg.screenshot({ path: path.join(SHOTS, 'quickest_lines.png') }); }

  console.log('3. no price is made up');
  const SENT = []; await M.ev(() => { window.__qeProc = []; const E = window._gcEstin; const f = E.process; E.process = function(e, force){ window.__qeProc.push({ id: e && e.id, force: !!force, hold: e && e.estinHold, now: e && e.estinNow }); return Promise.resolve({ ok: true, state: 'waiting', pid: e && e.pid, reqId: 'SRQ1' }); }; E.process.__orig = f; });
  await pg.locator('#gc-qe [data-qe="send"]').tap(); await sleep(500);
  const s3 = await M.ev(() => ({ st: document.querySelector('#gc-qe [data-qe-msg]').textContent, proc: window.__qeProc.length, prices: [...document.querySelectorAll('#gc-qe [data-qe-price]')].map(i => i.value) }));
  ok(/Add a price first/.test(s3.st) && s3.proc === 0, 'Send with no price: "Add a price first", nothing sent', s3);
  ok(s3.prices.every(v => v === ''), 'the prices are still empty (nothing filled them)', s3.prices);
  const blankHtml = await M.ev(() => window._gcQuickEst.html(window._gcQuickEst.build()));
  ok(!/Roofing - \$_/.test(blankHtml) /* owner 12/23: no price line after a trade that has no price */ && /The total amount of this Proposal is: \$__________/.test(blankHtml) && !/Roofing - \$\d/.test(blankHtml), 'the paper with no price: no price line after the trade, a blank line for the total', (blankHtml.match(/Roofing - \$[^<]*/) || [])[0]);

  console.log('4. prices, terms → 💾 Save');
  await pg.fill('#gc-qe [data-qe-price="0"]', '15200'); await pg.fill('#gc-qe [data-qe-price="1"]', '2900');
  await pg.fill('#gc-qe [data-qe-f="exc"]', 'Rotten fascia beyond the decking line is extra.');
  await pg.selectOption('#gc-qe-pay', 'receipt'); await pg.locator('#gc-qe [data-qe-f="final"]').check(); /* ESTPAYFIX: a new residential estimate of $10,000 or more starts 10% / 40% / 50% (on by default) */
  await pg.locator('#gc-qe [data-qe="save"]').tap();
  const saved = await H.waitFor(M, () => { const b = document.querySelector('#gc-qe [data-qe-msg]'); return b && /Saved ✓/.test(b.textContent) ? b.textContent : null; }, null, 8000);
  ok(/^Saved ✓/.test(saved || ''), 'Save → "Saved ✓"', saved);
  const id = await M.ev(() => window._gcQuickEst.state().cur.id);
  const e1 = await M.ev(id => (window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === id) || null, id);
  ok(e1 && e1.pid === 'P1' && e1.source === 'quick' && e1.estinHold === true && e1.totalCharge === 18100 && e1.lines.length === 2 && e1.lines[0].desc === 'Roofing' && e1.lines[0].charge === 15200 && e1.lines[1].charge === 2900, 'a normal CRM estimate on the job: one line per trade at the typed prices, $18,100, held', e1 && { pid: e1.pid, tot: e1.totalCharge, lines: e1.lines.map(l => l.desc + ' ' + l.charge), hold: e1.estinHold });
  ok(e1 && e1.proposalTemplate === 'grayco-roofing' && e1.payTerms.key === 'receipt' && e1.payTerms.final === 'completion' && e1.scope.exc === 'Rotten fascia beyond the decking line is extra.' && /1\. Tear off and haul away 27 squares/.test(e1.scope.text), 'the builder fields: template, payment terms, exclusions, numbered scope text', e1 && { tpl: e1.proposalTemplate, pay: e1.payTerms, scope: e1.scope.text.slice(0, 80) });
  const inCloud = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 90000) { const v = H.cget('estimates'); if (Array.isArray(v) && v.some(e => e && e.id === id)) return true; await M.ev(() => { try { if (window._gcPushAll) window._gcPushAll(); } catch (e) {} }); await sleep(2000); } return false; })();
  ok(inCloud, 'the estimate reached the office database (the app\'s own sync)');

  console.log('5. 👁 Preview / PDF = GrayCo\'s proposal');
  await pg.locator('#gc-qe [data-qe="pv"]').tap(); await sleep(1200);
  const pv = await M.ev(() => { const f = document.querySelector('#gc-qe-pv iframe'); const d = f && f.contentDocument; if (!d || !d.body) return null;
    return { text: d.body.innerText, trades: [...d.querySelectorAll('ol.scope > li.trade')].map(li => li.querySelector('.th').textContent + ' :: ' + [...li.querySelectorAll('ul.items li')].map(x => x.textContent).join(' | ')), btns: [...document.querySelectorAll('#gc-qe-pv [data-pv]')].map(b => b.textContent) }; });
  const T = pv ? pv.text : '';
  ok(pv && /GrayCo Construction Services/.test(T) && /PROPOSAL/.test(T), 'header: the company (the CRM\'s letterhead) and PROPOSAL', T.slice(0, 200));
  ok(/Project:\s*Sample Homeowner — Re-roof/.test(T) && /Location:\s*123 Sample St, Memphis/.test(T) && /Submitted To:\s*Sample Homeowner/.test(T) && /Roofing \/ Painting \/ drywall/.test(T), 'overview: Project / Location / Submitted To / Scope', (T.match(/Project:[\s\S]{0,200}/) || [])[0]);
  ok(pv && pv.trades.length === 2 && /^Roofing - \$15,200\.00 :: Tear off and haul away 27 squares of existing roofing \(2 layers\)\./.test(pv.trades[0]) && /Install 30 squares of architectural shingles/.test(pv.trades[0]) && /Replace 3 sheets of rotten decking/.test(pv.trades[0]) && /^Painting \/ drywall - \$2,900\.00 :: Paint 520 SF of ceilings/.test(pv.trades[1]), 'scope: the numbered trades with their lines and the typed prices', pv && pv.trades);
  ok(/The total amount of this Proposal is: \$18,100\.00/.test(T), 'the total', (T.match(/The total amount[^\n]*/) || [])[0]);
  ok(/Project Exclusions[\s\S]*Rotten fascia beyond the decking line is extra\./i.test(T), 'Project Exclusions (typed)');
  ok(/10% deposit at signing: \$1,810 · 40% at 50% complete: \$7,240 \(due within 15 days — we ask for it at the mid-job walkthrough\) · 50% at completion: \$9,050/.test(T) && /payment terms are: due on receipt\. Final payment is due on completion\./.test(T), 'the deposit and the payment terms', (T.match(/payment terms are[^\n]*/) || [])[0]);
  ok(/Customer print:/.test(T) && /Customer Signature:/.test(T), 'the signature lines');
  ok(pv && pv.btns.some(b => /Print \/ Save as PDF/.test(b)) && pv.btns.some(b => /Word/.test(b)), 'Print / Save as PDF and ⬇ Word (.doc)', pv && pv.btns);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'quickest_pdf.png') });
  await pg.locator('#gc-qe-pv [data-pv="x"]').tap(); await sleep(300);

  console.log('6. 📤 Send → the approval door; Data-entry mode');
  const fn0 = M.fn.length;
  await M.ev(() => { const P = window._gcPause; window.__pz = P.state; P.state = function(){ const s = window.__pz(); s.paused = true; return s; }; });
  await pg.locator('#gc-qe [data-qe="send"]').tap(); await sleep(1200);
  const s6a = await M.ev(() => ({ st: document.querySelector('#gc-qe [data-qe-msg]').textContent, proc: window.__qeProc.length }));
  ok(/Data-entry mode is on/.test(s6a.st) && s6a.proc === 0, 'Data-entry mode on: saved, nothing sent', s6a);
  await M.ev(() => { window._gcPause.state = window.__pz; });
  await pg.locator('#gc-qe [data-qe="send"]').tap();
  const s6 = await H.waitFor(M, () => { const b = document.querySelector('#gc-qe [data-qe-msg]'); return b && /sent for approval/.test(b.textContent) ? { st: b.textContent, proc: window.__qeProc } : null; }, null, 8000);
  ok(s6 && s6.proc.length === 1 && s6.proc[0].id === id && s6.proc[0].force === false && s6.proc[0].hold === false && s6.proc[0].now === true, 'Send → patch ESTIN\'s door (the proposal + ONE ✅ Approvals item), not forced', s6);
  ok(s6 && /Nothing goes to the customer until it is approved/.test(s6.st), '"sent for approval … nothing goes to the customer until it is approved"', s6 && s6.st);
  const other = M.fn.slice(fn0).map(f => f.name).filter(n => /mail|sms|text|twilio|notify|send|portal/i.test(n));
  ok(!other.length, 'no e-mail / text / portal function was called from the phone', other);
  ok(!(await M.ev(() => document.querySelector('#gc-qe [data-qe-tpled]') && document.querySelector('#gc-qe [data-qe="tpledit"]'))), 'a PM has no template editor');
  ok(!M.errs.length && !M.dialogs.length, 'PM phone: no page errors, no dialogs', [M.errs.slice(0, 3), M.dialogs]);

  console.log('4b. after a reload, the estimate is on the job and the form resumes it');
  await M.ev(() => location.reload()); await sleep(2000);
  await H.waitFor(M, () => !!(window._gcQuickEst && (window._crm && window._crm.projects || []).length >= 1), null, 60000);
  await M.ev(() => window._gcEstin && window._gcEstin.process && window._gcEstin.process.__orig && (window._gcEstin.process = window._gcEstin.process.__orig));
  const back = await H.waitFor(M, id => { const l = window._gcEstimatesState || (window._crm && window._crm.estimates) || []; const e = l.find(x => x && x.id === id); return e ? { pid: e.pid, tot: e.totalCharge, q: !!e.quick } : null; }, id, 60000);
  ok(back && back.pid === 'P1' && back.tot === 18100 && back.q, 'after a reload the estimate is on the job', back);
  await M.close(); CS.length = 0;

  /* ── 7. the owner edits a template ── */
  console.log('7. the owner edits a template');
  const O = await comp('OWNER-PHONE', ADM, true); CS.push(O);
  const op = O.page();
  await O.ev(() => window._gcPhoneEst.open({ pid: 'P1' })); await H.waitFor(O, () => !!document.getElementById('gc-qe'), null, 6000);
  const oform = await O.ev(() => ({ qe: !!document.getElementById('gc-qe'), ed: !!document.querySelector('#gc-qe [data-qe="tpledit"]') }));
  ok(oform.qe && oform.ed, 'the owner\'s phone: the same quick form (not the builder), with ✏ Edit templates', oform);
  for (let i = 0; i < 4 && (await O.ev(() => window._gcQuickEst.state().cur.starter)) !== 'q-paint'; i++) { await op.locator('#gc-qe [data-qe-st="q-paint"]').tap(); await sleep(400); }
  await op.locator('#gc-qe [data-qe="tpledit"]').tap(); await sleep(300);
  await op.fill('#gc-qe [data-qe-ed="lines"][data-i="0"]', 'Paint walls, __ SF (two coats).\nPaint trim, __ LF.');
  await op.locator('#gc-qe [data-qe="te-save"]').tap();
  const tsv = await H.waitFor(O, () => { const m = document.querySelector('#gc-qe [data-qe-tem]'); return m && /saved ✓/i.test(m.textContent) ? m.textContent : null; }, null, 8000);
  const cl = H.cget('gc_quickest_tpls');
  ok(!!tsv && cl && cl.list.some(t => t.id === 'q-paint' && t.sections[0].lines.join('|') === 'Paint walls, __ SF (two coats).|Paint trim, __ LF.'), 'Save template → the office copy (gc_kv gc_quickest_tpls)', { tsv, cl });
  await O.ev(() => { window._gcQuickEst.close(); window._gcQuickEst.open({ pid: 'P1' }); }); await sleep(800);
  for (let i = 0; i < 4 && (await O.ev(() => window._gcQuickEst.state().cur.starter)) !== 'q-paint'; i++) { await op.locator('#gc-qe [data-qe-st="q-paint"]').tap(); await sleep(400); }
  const pl = await O.ev(() => window._gcQuickEst.state().cur.sections[0].lines.map(l => l.t));
  ok(pl.join('|') === 'Paint walls, __ SF (two coats).|Paint trim, __ LF.', 'the edited template is what the form starts from', pl);
  ok(!O.errs.length && !O.dialogs.length, 'owner phone: no page errors, no dialogs', [O.errs.slice(0, 3), O.dialogs]);
  await O.close(); CS.length = 0;

  /* ── 8. the desk ── */
  console.log('8. the desk');
  const K = await comp('OFFICE-DESK', OFF, false); CS.push(K);
  const dk = await K.ev(() => window._gcQuickEst.state());
  ok(!dk.want && !dk.phone, 'a computer: not the phone door', dk);
  await K.ev(() => { window.__ne = 0; const E = window._gcEST3; window.__ne0 = E.newEst; });
  const has = await H.waitFor(K, id => { const l = window._gcEST3 && window._gcEST3.list ? window._gcEST3.list() : []; return l.some(e => e && e.id === id); }, id, 60000);
  ok(has, 'the office sees the PM\'s estimate in 📐 Estimates');
  let qb = '';
  for (const v of ['estimates', 'estbuilder', 'estimates']) {
    await K.ev(v => { try { window._setView(v); } catch (e) {} try { if (v === 'estbuilder' && window._gcEST3 && window._gcEST3.mode) window._gcEST3.mode('list'); } catch (e) {} }, v);
    qb = await H.waitFor(K, () => { const b = document.querySelector('#gc-est3-list [data-l="new"]'); return b && b.offsetParent ? b.textContent : ''; }, null, 10000);
    if (qb) break;
  }
  ok(/New estimate/.test(qb), 'Estimates has "＋ New estimate"', qb);
  if (qb) { await K.page().locator('#gc-est3-list [data-l="new"]').click(); await K.page().locator('#gc-est3-more button:has-text("Line by line")').click(); await sleep(400); }
  const dq = await K.ev(() => ({ qe: !!document.getElementById('gc-qe') }));
  ok(dq.qe, 'patch QELINES (owner 12/22): ＋ New estimate opens the same simple form on the desk', dq);
  await K.ev(() => window._gcQuickEst.close());
  await K.ev(() => { window.__nb = []; const f = window._gcQuickEst.open; window._gcQuickEst.open = function(c){ window.__nb.push(c); return f.apply(this, arguments); }; window._gcEST3.newEst('P1', { full: true }); }); await sleep(1500);
  const dn = await K.ev(() => ({ quick: window.__nb.length, sheet: !!document.getElementById('gc-qe') }));
  ok(dn.quick === 0 && !dn.sheet, 'the full Estimate Builder is still there (⋯ More)', dn);
  ok(!K.errs.length && !K.dialogs.length, 'desk: no page errors, no dialogs', [K.errs.slice(0, 3), K.dialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const A of CS) { try { await A.close(); } catch (e) {} }
console.log(`QUICKEST ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
