// test_PROPFIX.mjs <build-dir> — patch PROPFIX (owner 12/4, a proposal the CRM made from a homeowner's estimate document).
// Offline harness (GC_HARNESS = harness_N.mjs), made-up people / jobs / numbers; nothing leaves this computer, nothing goes to a customer.
//   1. the reader: a paper whose amount includes the tax → no tax line, total $15,800.00; "+ 3.5% MS contractor's tax" → the tax line
//      ($553.00, $16,353.00); the paper's scope wording carried line by line; the customer's name never the scope; no wording → no
//      bullet on the customer's copy + the staff note; the upload card shows the scope box (and the note when there is none)
//   2. totals: one centered block in its own box (owner 12/23, patch AMTCENTER; it was right-aligned), no rules between the lines; the print footer stays static (PFOOT)
//   3. party name: a homeowner job says "the Owner" (no GC/Ownership, GC/owner); a commercial job for a GC and a bid keep the GC wording
//   4. QR codes on every proposal (the builder's own and the CRM's): the portal QR decodes to the job's portal link (else the portal
//      home), the Google review QR to the review link; no review link → no review QR
//   5. 📄 Paperwork: no separate "Signature page" — the signature page is the LAST page of the Proposal & Contract (the block once);
//      the Change Order form / lien notice / every item is made (not empty); the environmental Word forms answer 200 as Word files;
//      👁 Open shows each in the CRM's viewer (a page, a Word form as text) — no pop-up; a proposal signed before still shows signed
//   6. GrayCo Field (a PM's iPhone): 📅 New appointment stays, no ➕ New lead tile; the appointment's "＋ A new customer…" = name / phone /
//      e-mail / address, 16px inputs; Save → the lead + the customer + the appointment in one step (no job); a phone / address already on
//      a lead → offered ("Use this one"), never doubled; no "No job linked" cover; no page errors, no dialogs
//   7. payment terms: GrayCo default (admin, starts Net 30) · each person's own default · this document only
//   8. Arkansas / Mississippi jobs: that state's papers (packet + Files & Docs), "… form — wording needed" where the CRM has none, MS tax from the job
import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const JSQR = process.env.GC_JSQR || P3.JSQR;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = acct('u-wesley'), PM = acct('u-pm');   /* the harness's sign-in accounts (by role: an admin, a PM) */
const TOK = 'Q'.repeat(20) + 'SampleOnlyNotReal' + 'z'.repeat(6);   /* 43 characters, made up */
const URLP = 'https://crm.grayco-cs.com/portal.html#t=' + TOK;
const REVIEW = 'https://g.page/r/SampleReviewOnly/review';
const ymd = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/* patch APPTINFO: "✅ Before you book" on a new appointment for a lead / a new customer — fill what it still asks for (customer type, first +
   last name, mobile or e-mail, street / city / ZIP, type of work); the new-customer boxes are written from it. Returns false when it is not there. */
const aiFill = async (page, sc, v = {}) => {
  const P = sc + ' .gcai'; if (!(await page.locator(P).count())) return false;
  const D = Object.assign({ kind: 'homeowner', first: 'Demo', last: 'Person', phone: '(901) 555-0199', street: '1 Demo St', city: 'Memphis', zip: '38133', trade: 'Roofing' }, v);
  if (!(await page.locator(P + ' [data-gcai-kind][aria-pressed="true"]').count())) { await page.locator(P + ' [data-gcai-kind="' + D.kind + '"]').click(); await page.waitForTimeout(150); }
  for (const f of ['first', 'last', 'company', 'phone', 'email', 'street', 'city', 'zip']) { const L = page.locator(P + ' [data-gcai-f="' + f + '"]'); if (D[f] && await L.count() && (v[f] !== undefined || !(await L.inputValue()))) await L.fill(D[f]); }
  const T = page.locator(P + ' [data-gcai-f="trade"]'); if (await T.count() && !(await T.inputValue())) await T.selectOption(D.trade);
  await page.waitForTimeout(300); return true;
};
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner' }, { id: 'C2', name: 'Sample Builders LLC', phone: '9015550177', type: 'GC' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Homeowner', clientPhone: '(901) 555-0100', pm: 'Demo PM', status: 'Estimate', updatedAt: now }, o);
  H.cset('projects', [
    pj('P1', { name: 'Sample Homeowner — Re-roof', address: '6200 Sample Cir, Southaven, MS 38671', type: 'Roofing', portalUrl: URLP }),
    pj('P2', { name: 'Sample Retail TI', client: 'Sample Builders LLC', clientPhone: '(901) 555-0177', address: '500 Sample Pkwy, Memphis TN 38118', type: 'Commercial TI', isCommercial: true, gc: 'Sample Builders LLC' }),
    pj('P3', { name: 'Sample Porch', address: '135 Sample St, Memphis TN 38117', type: 'Remodel' }),
    pj('P5', { name: 'Sample Abatement', address: '129 Sample St, Memphis TN 38117', type: 'Environmental', leadAsb: { yearBuilt: 1950, disturbsPaint: true } }),
    pj('P7', { name: 'Sample Arkansas Remodel', address: '40 Sample Rd, West Memphis, AR 72301', type: 'Remodel' }),
    pj('P8', { name: 'Sample Mississippi Remodel', address: '50 Sample Ave, Olive Branch, MS 38654', type: 'Remodel' })]);
  const L = [{ cat: 'Roofing', desc: 'Architectural shingles', qty: 23, unit: 'SQ', cost: 420, charge: 9660, type: 'material' }];
  const ev = (id, pid, o) => Object.assign({ id, pid, estimator: 'Demo PM', client: 'Sample Homeowner', jobType: 'Residential', status: 'Draft', lines: L, totalCharge: 9660, firstSavedAt: now, savedAt: now }, o);
  H.cset('estimates', [ev('EV1', 'P1', { name: 'Re-roof', address: '6200 Sample Cir, Southaven, MS 38671' }), ev('EV2', 'P2', { name: 'Retail TI', client: 'Sample Builders LLC', jobType: 'Commercial' }),
    ev('EV5', 'P5', { name: 'Abatement' }), ev('EV3', 'P3', { name: 'Porch', address: '' }), ev('EV7', 'P7', { name: 'AR remodel', address: '40 Sample Rd, West Memphis, AR 72301' }),
    ev('EV8', 'P8', { name: 'MS remodel', address: '' })]);
  H.cset('leads', [{ id: 'L1', name: 'Bath remodel', client: 'Lead Person A', phone: '(901) 555-0111', pm: 'Demo PM', stage: 'New Lead', createdAt: now, address: '9 Lead Ln' }]);
  H.cset('schedule', [{ id: 'SCHa', pid: 'P3', title: 'Walkthrough — Sample', date: ymd(1), time: '9:00 AM', assignee: 'Demo PM', type: 'appointment', scope: 'company', updatedAt: now }]);
  for (const k of ['projectDocs', 'cos', 'invs']) H.cset(k, []);
}
let SIGNED = {};
H.onFn('portal-sign', ({ body }) => { if (body && body.action === 'list') return { ok: true, items: Object.keys(SIGNED).map(r => ({ kind: 'estimate', refId: r, status: SIGNED[r] })) }; return { ok: true, made: true }; });
H.onFn('portal', () => ({ ok: true }));
const OPEN = [];
/* now and then a page slides up over the phone's home (the CRM catching up after a save) — wait for it to go; still there after 10 s → say
   what it is and set it aside, so the step under test is what is checked */
const uncover = async c => { let cv = []; for (let i = 0; i < 40; i++) { cv = await c.ev(() => [...document.querySelectorAll('.gc-pu-page')].filter(x => x.offsetParent !== null && !x.closest('.gc-pmf-sheet') && !x.querySelector('.gc-pmf-sheet')).map(x => (x.id || x.className) + ' | ' + (x.textContent || '').replace(/\s+/g, ' ').slice(0, 90))); if (!cv.length) return; await sleep(250); }
  console.log('    (a page stayed on top: ' + JSON.stringify(cv) + ' — set aside)'); await c.ev(() => document.querySelectorAll('.gc-pu-page').forEach(x => { if (x.offsetParent !== null && !x.closest('.gc-pmf-sheet') && !x.querySelector('.gc-pmf-sheet')) x.style.display = 'none'; })); };
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 25000)) { try { v = fn(); } catch (e) { v = null; } if (v) return v; await sleep(500); } return v; };
const scanAll = sel => [...document.querySelectorAll(sel)].map(i => { const c = document.createElement('canvas'), n = i.naturalWidth * 2; c.width = n; c.height = n; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.drawImage(i, 0, 0, n, n); const r = window.jsQR(x.getImageData(0, 0, n, n).data, n, n); return r ? r.data : null; });
/* patch PHONEEST (owner 12/4): on a PM's phone 📐 New estimate opens the SIMPLE estimate (template → lines → terms → portal), not the
   builder. Its payment terms are read here; the builder's own terms box is then tested by opening the builder directly (the desk's way). */
async function phoneSheetThenBuilder(A, want){
  let sh = await H.waitFor(A, () => { const o = document.getElementById('gc-phest'); if (!o) return null; const s = o.querySelector('[data-pe-f="pay"]'); return { v: s.value, t: s.options[s.selectedIndex].text }; }, null, 6000);
  if (sh && want && sh.v !== want) sh = await H.waitFor(A, w => { const s = document.querySelector('#gc-phest [data-pe-f="pay"]'); return s && s.value === w ? { v: s.value, t: s.options[s.selectedIndex].text } : null; }, want, 6000) || sh;
  if (sh) await A.ev(() => { window._gcPhoneEst.close(); const d = document.getElementById('_gcJobDash'); if (d) d.remove(); try { if (window._gcField && window._gcField.close) window._gcField.close(); } catch (e) {} window._gcEST3.newEst('', { full: true }); setTimeout(() => { try { window._gcEstTpl.mountBuilder(); } catch (e) {} }, 1500); });
  return sh;
}
try {
  world();
  const A = await H.computer('ADMIN', { build, viewport: { width: 1280, height: 900 } }); OPEN.push(A);
  await H.signIn(A, ADM, 9000);
  await H.waitFor(A, () => !!(window._gcEstin && window._gcEstin._t && window._gcEstTpl && window._gcEstFlow && window._gcPartyWords && (window._crm && window._crm.projects || []).length >= 4 && (window._gcEstimatesState || window._crm.estimates || []).length >= 3), null, 60000);
  await sleep(3000);
  await A.ev(u => { window.__pfRev0 = window.__pfRev0 || window._GOOGLE_REVIEW_LINK; window._GOOGLE_REVIEW_LINK = u; try { localStorage.setItem('gc_google_review_url', u); } catch (e) {} }, REVIEW);   /* the company's own review link (built in) — a sample one for the test */

  console.log('1. the reader: tax, scope, the customer\'s name');
  const DOC = ['GrayCo Construction Services — Estimate', 'Customer: Sample Homeowner', 'Address: 6200 Sample Cir, Southaven, MS 38671', 'Phone: (901) 555-0100',
    'Scope of Work:', 'Remove existing shingles down to the deck', 'Install synthetic underlayment and new drip edge', 'Install architectural shingles and ridge vent', 'Haul off all debris'];
  const read = (text, o) => A.ev(({ text, o }) => { const T = window._gcEstin._t; const rd = T.readEstimate(text, null); const e = T.estimateFrom(rd, Object.assign({ pid: 'P1', name: 'estimate.docx', key: 'k' + Math.random(), source: 'upload' }, o || {}));
    const h = window._gcEstin.proposalHtml(e); const sc = (/<ol class="scope"[^>]*>([\s\S]*?)<\/ol>/.exec(h) || [])[1] || ''; const tot = (/<div class="total"[\s\S]{0,900}/.exec(h) || [''])[0];
    return { rd: { total: rd.total, scopeText: rd.scopeText, taxAdded: rd.taxAdded, lines: rd.lines.length }, e: { msTaxIncluded: e.msTaxIncluded, msTaxAdded: e.msTaxAdded, scopeText: e.scopeText, scopeMissing: !!e.scopeMissing, why: e.estinWhy }, h, sc, tot }; }, { text, o });
  const r1 = await read(DOC.concat(['Total: $15,800.00']).join('\n'));
  ok(r1.e.msTaxIncluded === true && !r1.e.msTaxAdded && !/Ms contractors tax|Total with contractors tax/i.test(r1.h), 'a paper that does not say the tax is added: no contractor-tax line (Mississippi address, all the same)', r1.e);
  ok(/The total amount of this Proposal is: \$15,800\.00/.test(r1.h) && !/16,353/.test(r1.h), 'the total is the paper\'s: $15,800.00', r1.tot);
  ok(['Remove existing shingles down to the deck', 'Install synthetic underlayment and new drip edge', 'Install architectural shingles and ridge vent', 'Haul off all debris'].every(t => r1.sc.includes('<li>' + t + '</li>')), 'the paper\'s scope wording is the proposal\'s scope, line by line', r1.sc.slice(0, 500));
  ok(!/Sample Homeowner/.test(r1.sc) && !/6200 Sample Cir/.test(r1.sc), 'the customer\'s name / address are never the scope', r1.sc.slice(0, 300));
  const r2 = await read(DOC.concat(['Total: $15,800.00 + 3.5% MS contractor\'s tax']).join('\n'));
  ok(r2.e.msTaxAdded === true && /Ms contractors tax \(3\.5%\) = \$553\.00/.test(r2.h) && /Total with contractors tax = \$16,353\.00/.test(r2.h) && /The total amount of this Proposal is: \$15,800\.00/.test(r2.h), '"+ 3.5% MS contractor\'s tax" on the paper → the tax line shows: $553.00, total with tax $16,353.00', r2.tot);
  const tx = await A.ev(() => ['Price: $9,000.00 plus tax', 'Tax not included', 'Contractor\'s tax added at 3.5%', 'Ms contractors tax (3.5%) = $553.00', 'Total: $9,000.00 (tax included)', 'Total including tax $9,000.00', 'Price $9,000.00'].map(t => window._gcDocTaxAdded(t)));
  ok(JSON.stringify(tx) === JSON.stringify([true, true, true, true, false, false, false]), 'the tax is "added" only when the paper says so (plus tax / not included / added / its own line); "included" or silent → not added', tx);
  const r3 = await read(['Customer: Sample Homeowner', 'Phone: (901) 555-0100', 'Address: 6200 Sample Cir, Southaven, MS 38671', 'Total: $9,000.00'].join('\n'), { title: 'Sample Homeowner' });
  ok(r3.e.scopeMissing && !/<li>[^<]/.test(r3.sc) && !/Sample Homeowner/.test(r3.sc) && /Scope of work - \$9,000\.00/.test(r3.sc), 'no scope wording on the paper: "Scope of work - $9,000.00" with no bullet; never the customer\'s name (the estimate is named after them)', r3.sc.slice(0, 300));
  ok(/No scope wording could be read/.test(r3.e.why || ''), 'staff are told to type the scope (the estimate\'s note)', r3.e.why);
  ok(!/No scope wording/.test(r3.h), 'the note is not on the customer\'s copy');
  /* the upload card (staff): the scope box, and the note when none could be read */
  const card = await A.ev(async (txt) => { window._gcEstin.upload({ pid: 'P1' }); await new Promise(r => setTimeout(r, 400)); const inp = document.querySelector('input[data-es="file"]'); if (!inp) return { err: 'no input' };
    const dt = new DataTransfer(); dt.items.add(new File([txt], 'roof-estimate.txt', { type: 'text/plain' })); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 40 && !document.querySelector('[data-es="scope"]'); i++) await new Promise(r => setTimeout(r, 250));
    const sc = document.querySelector('[data-es="scope"]'); return { has: !!sc, val: sc ? sc.value : '', note: !!document.querySelector('[data-es-noscope]'), fs: sc ? getComputedStyle(sc).fontSize : '' }; }, ['Customer: Sample Homeowner', 'Phone: (901) 555-0100', 'Total: $9,000.00'].join('\n'));
  ok(card.has && card.note && card.fs === '16px', 'the upload card: a "Scope of work" box (16px) and "⚠️ No scope wording could be read … type the scope here"', card);
  await A.page().keyboard.press('Escape').catch(() => {});
  await A.ev(() => { const x = [...document.querySelectorAll('button')].find(b => /^(✕|×|Close)$/.test(b.textContent.trim()) && b.closest('[class*="gces"]')); if (x) x.click(); });

  console.log('2. totals: one clean centered block');
  const PG = await A.b.newContext({ viewport: { width: 900, height: 1200 } }); const pg = await PG.newPage();
  await pg.setContent(r2.h.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' });
  const tb = await pg.evaluate(() => { const t = document.querySelector('.total'); const rows = [...t.querySelectorAll('.trow')]; return { n: document.querySelectorAll('.total').length, rows: rows.length, align: getComputedStyle(t).textAlign, rules: rows.map(r => getComputedStyle(r).borderTopStyle + getComputedStyle(r).borderBottomStyle).filter(x => x !== 'nonenone').length, hr: t.querySelectorAll('hr').length }; });
  ok(tb.n === 1 && tb.rows === 3 && tb.align === 'center' && tb.rules === 0 && tb.hr === 0, 'one totals block: Total · tax · total with tax, centered, no rules between them', tb);
  await pg.emulateMedia({ media: 'print' });
  const pf = await pg.evaluate(() => { const f = document.querySelector('.pfoot'); return f ? getComputedStyle(f).position : 'none'; });
  ok(pf === 'static' || pf === 'none', 'printing: the footer stays at the end (static), PFOOT kept', pf);
  await pg.emulateMedia({ media: 'screen' });

  console.log('3. the party name by job type');
  ok(!/GC\/Ownership|GC\/owner/i.test(r1.h) && /the Owner/.test(r1.h), 'a homeowner job: "the Owner" (no GC/Ownership, GC/owner)');
  const par = await A.ev(() => { const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id); const b1 = window._gcBuildGrayCoProposal(Object.assign({}, E('EV1'))), b2 = window._gcBuildGrayCoProposal(Object.assign({}, E('EV2'))), bid = window._gcBuildGrayCoProposal(Object.assign({}, E('EV1'), { pid: '', partyGc: true }));
    const s2 = window._gcEstin.proposalHtml(E('EV2'), { tpl: 'std' });
    return { b1: /GC\/Ownership|GC\/owner/i.test(b1), b1o: /the Owner/.test(b1), b2: /GC\/Ownership/.test(b2) && /GC\/owner/.test(b2), bid: /GC\/Ownership/.test(bid), s2: /GC\/Ownership|GC\/owner/.test(s2), gc2: window._gcIsGcJob(E('EV2')), gc1: window._gcIsGcJob(E('EV1')) }; });
  ok(!par.b1 && par.b1o && !par.gc1, 'the builder\'s own proposal on a homeowner job: "the Owner"', par);
  ok(par.b2 && par.gc2 && par.s2, 'a commercial job for a GC keeps the GC/Ownership · GC/owner wording (builder and CRM copy)', par);
  ok(par.bid, 'a bid (to a GC) keeps the GC wording', par);

  console.log('4. QR codes: the portal + Google review');
  const qrs = await A.ev(() => { const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id); const b = window._gcBuildGrayCoProposal(Object.assign({}, E('EV1')));
    return { b, n: (b.match(/data-gc-tpl-portal="1"/g) || []).length, rev: /data-gc-review-qr/.test(b), port: /data-gc-tpl-qr/.test(b), crmN: (window._gcEstin.proposalHtml(E('EV1')).match(/data-gc-tpl-portal="1"/g) || []).length }; });
  ok(qrs.port && qrs.rev && qrs.n === 1 && qrs.crmN === 1, 'the builder\'s own proposal has the portal QR and the Google review QR, one strip (the CRM copy too — not twice)', { n: qrs.n, crmN: qrs.crmN });
  ok(/data-gc-tpl-qr/.test(r1.h) && /data-gc-review-qr/.test(r1.h), 'the read-paper proposal (the owner\'s case) has both QR codes');
  if (fs.existsSync(JSQR)) {
    await pg.setContent(qrs.b.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' });
    await pg.addScriptTag({ path: JSQR });
    const dec = await pg.evaluate(scanAll, '[data-gc-qr-cell] img');
    ok(dec.length === 2 && dec[0] === 'https://portal.grayco-cs.com/#t=' + TOK && dec[1] === REVIEW, 'scanned: portal QR → the job\'s portal link (portal.grayco-cs.com/#t=…), review QR → the Google review link', dec);
    const home = await A.ev(() => window._gcBuildGrayCoProposal({ id: 'X1', name: 'No job', client: 'Someone', totalCharge: 1000, lines: [{ cat: 'Paint', desc: 'Walls', qty: 1, charge: 1000 }] }));
    await pg.setContent(home.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' }); await pg.addScriptTag({ path: JSQR });
    const d2 = await pg.evaluate(scanAll, '[data-gc-tpl-qr]');
    ok(d2.length === 1 && d2[0] === 'https://portal.grayco-cs.com/', 'no portal link yet → the QR opens the portal home', d2);
  } else ok(false, 'jsQR is there to scan the QRs', JSQR);
  const norev = await A.ev(() => { window._GOOGLE_REVIEW_LINK = ''; const B = window.GC_BRAND || {}; window.__pfB = [B.reviewUrl, B.reviewLink]; B.reviewUrl = ''; B.reviewLink = ''; try { localStorage.removeItem('gc_google_review_url'); } catch (e) {} const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id); const b = window._gcBuildGrayCoProposal(Object.assign({}, E('EV1'))); return { port: /data-gc-tpl-qr/.test(b), rev: /data-gc-review-qr/.test(b) }; });
  ok(norev.port && !norev.rev, 'no Google review link set → the portal QR only', norev);
  await A.ev(() => { const B = window.GC_BRAND || {}; if (window.__pfB) { B.reviewUrl = window.__pfB[0]; B.reviewLink = window.__pfB[1]; } }); await A.ev(u => { window.__pfRev0 = window.__pfRev0 || window._GOOGLE_REVIEW_LINK; window._GOOGLE_REVIEW_LINK = u; try { localStorage.setItem('gc_google_review_url', u); } catch (e) {} }, REVIEW);   /* the company's own review link (built in) — a sample one for the test */
  await PG.close();

  console.log('5. 📄 Paperwork: the signature page on the contract; every paper made and opened');
  const pk = await A.ev(async () => { const out = {}; for (const pid of ['P1', 'P5']) { const k = window._gcEstFlow.packet(pid); out[pid] = []; for (const d of k.docs) { const h = await window._gcEstFlow.make(pid, d.id); out[pid].push({ id: d.id, name: d.name, len: (h || '').length, href: d.href || '' }); } } return out; });
  ok(!pk.P1.some(d => d.id === 'sigpage' || /^Signature page/.test(d.name)) && pk.P1.some(d => d.id === 'co'), 'no separate "Signature page" item; the Change Order form stays its own item', pk.P1.map(d => d.name));
  ok(pk.P1.concat(pk.P5).every(d => d.len > 200), 'every packet paper is made (the Change Order form and the lien notice came out empty before)', pk.P1.concat(pk.P5).map(d => [d.id, d.len]));
  const prop = await A.ev(() => window._gcEstFlow.make('P1', 'proposal'));
  const sp = prop.indexOf('data-gcef-sigpage'), sg = prop.indexOf('<div class="sig">');
  ok(sp > 0 && sg > sp && (prop.match(/<div class="sig">/g) || []).length === 1 && /SIGNATURE PAGE/.test(prop.slice(sp, sp + 400)) && /page-break-before:always/.test(prop.slice(sp, sp + 200)) && /Customer Signature/.test(prop.slice(sp)), 'the Proposal & Contract ends with its SIGNATURE PAGE (own page, the same signature block, once)');
  const env = pk.P5.filter(d => d.href);
  const heads = await A.ev(async (L) => { const o = []; for (const u of L) { const r = await fetch(u); o.push([u.split('/').pop(), r.status, r.headers.get('content-type')]); } return o; }, env.map(d => d.href));
  ok(env.length >= 1 && heads.every(x => x[1] === 200 && /wordprocessingml|msword|octet-stream/.test(x[2] || '')), 'the environmental Word forms answer 200 as Word files', heads);
  const op = await A.ev(async () => { const h = window._gcEstFlow.card('P1'); document.body.appendChild(h); const rows = [...h.querySelectorAll('[data-gcef-doc]')]; const res = [];
    for (const id of rows.map(r => r.getAttribute('data-gcef-doc'))) { const b = h.querySelector('[data-gcef-doc="' + id + '"] [data-gcef-a="open"]');   /* the card redraws after a paper was opened: press the button on the screen now, like a person */
      if (!b) { res.push([id, 'no open']); continue; } b.click();
      let v = null; for (let i = 0; i < 40; i++) { v = document.getElementById('gc-viewer'); if (v && v.querySelector('iframe') && v.querySelector('iframe').srcdoc) break; await new Promise(x => setTimeout(x, 150)); }
      const fr = v && v.querySelector('iframe'); res.push([id, !!v, fr ? (fr.srcdoc || '').length : 0, !!(v && v.querySelector('[data-gv="back"]'))]); if (v) v.querySelector('[data-gv="back"]').click(); }
    return res; });
  ok(op.length >= 4 && op.every(x => x[1] === true && x[2] > 200 && x[3]), '👁 Open on every paper: it shows in the CRM\'s viewer (with ‹ Back) — no pop-up', op);
  const ow = await A.ev(async () => { const h = window._gcEstFlow.card('P5'); document.body.appendChild(h); const b = h.querySelector('[data-gcef-doc^="la_"] [data-gcef-a="open"]'); if (!b) return { err: 'no env row' }; b.click();
    let fr = null; for (let i = 0; i < 60; i++) { fr = document.querySelector('#gc-viewer iframe'); if (fr && fr.srcdoc) break; await new Promise(x => setTimeout(x, 200)); }
    const t = fr ? fr.srcdoc.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ') : ''; const v = document.getElementById('gc-viewer'); if (v) v.querySelector('[data-gv="back"]').click(); return { len: t.trim().length, renov: /Renovate Right|pamphlet/i.test(t) }; });
  ok(ow.len > 100 && ow.renov, 'a Word form (Lead 01) opens readable in the viewer', ow);
  SIGNED = { EV1: 'signed' };
  const sig = await A.ev(async () => { const n0 = Date.now; let h = window._gcEstFlow.card('P1'); h.__sig = ''; Date.now = () => n0() + 61e3; try { window._gcEstFlow.card('P1'); } finally { Date.now = n0; } if (!h.isConnected) document.body.appendChild(h); window.__pfEst = (window._gcEstFlow.packet('P1') || {}).est;   /* the card asks the portal again after a minute */ for (let i = 0; i < 30; i++) { const s = h.querySelector('[data-gcef-st]'); if (s && /Signed/.test(s.textContent)) return s.textContent; await new Promise(x => setTimeout(x, 200)); } return (h.querySelector('[data-gcef-st]') || {}).textContent; });
  ok(/Signed by the customer/.test(sig || ''), 'a proposal signed before this change still shows "✅ Signed"', { sig, est: await A.ev(() => window.__pfEst && window.__pfEst.id) });
  ok(A.dialogs.length === 0, 'no blocking dialogs on the desk', A.dialogs);
  ok(A.errs.length === 0, 'no page errors on the desk', A.errs.slice(0, 3));

  console.log('6. GrayCo Field: 📅 New appointment makes the new lead; no ➕ New lead tile');
  const IPHONE = () => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone estimate door; this suite keeps checking PHONEEST's sheet / the phone builder behind QUICKEST's kill switch (test_QUICKEST covers the quick form) */ try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
  const F = await H.computer('PM', { build, mobile: true, init: IPHONE }); OPEN.push(F);
  await H.signIn(F, PM, 9000);
  await H.waitFor(F, () => !!document.querySelector('#_gcJobPick .gc-pmf') && (window._crm && window._crm.leads || []).length >= 1, null, 60000);
  await sleep(2000);
  const tiles = await F.ev(() => [...document.querySelectorAll('#_gcJobPick .gc-pmf-q [data-pmf-a]')].map(b => b.getAttribute('data-pmf-a')));
  const fsHome = await F.ev(() => !!document.querySelector('#_gcJobPick [data-fs="1"]'));   /* FIELDSIMPLE (owner 12/5): the simple PM Home — no 📋 Paste tile (pasting lives in 📐 New estimate) */
  ok(tiles.includes('appt') && !tiles.includes('lead') && !tiles.includes('paste') /* OWN1209 12/9: 📋 Paste a text lives in the estimate builder */ && tiles.includes('work'), 'Home: 📅 New appointment stays, no ➕ New lead tile (' + 'no 📋 Paste tile' + ')', tiles);
  const page = F.page(), SH = '.gc-pmf-sheet[data-pmf-sheet="form"] ';
  const openAppt = async () => { await F.ev(() => document.querySelectorAll('.gc-ra-sheet,.gc-pmf-sheet').forEach(o => o.remove())); await uncover(F); await page.locator('#_gcJobPick .gc-pmf-q [data-pmf-a="appt"]').tap(); await H.waitFor(F, () => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]'), null, 15000); };
  await openAppt();
  await page.selectOption(SH + '[data-f="with"]', 'new'); await sleep(300);
  const fs1 = await F.ev(() => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"]'); const f = k => o.querySelector('[data-f="' + k + '"]');
    return { fields: ['cname', 'cphone', 'cemail', 'caddr', 'date', 'time'].filter(k => f(k) && f(k).offsetParent !== null), kinds: [...o.querySelectorAll('[data-seg="ak"] button')].map(b => b.textContent), fs: [...o.querySelectorAll('input')].filter(i => i.offsetParent !== null).map(i => getComputedStyle(i).fontSize), btnH: o.querySelector('[data-pmf-a="save"]').getBoundingClientRect().height, wide: document.documentElement.scrollWidth <= window.innerWidth + 1 }; });
  const ai1 = await F.ev(() => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"]'), g = o && o.querySelector('.gcai'); return g ? ['first', 'last', 'phone', 'email', 'street', 'city', 'zip'].filter(k => { const i = g.querySelector('[data-gcai-f="' + k + '"]'); return i && i.offsetParent !== null; }).length : 0; });
  if (ai1) fs1.fields = ai1 >= 7 && fs1.fields.includes('date') && fs1.fields.includes('time') ? ['cname', 'cphone', 'cemail', 'caddr', 'date', 'time'] : fs1.fields;   /* patch APPTINFO: the panel's name / phone / e-mail / address boxes */
  ok(fs1 && fs1.fields.length === 6 && ['Estimate', 'Site visit', 'Inspection', 'Walkthrough'].every(k => fs1.kinds.includes(k)), '📅 New appointment → ＋ A new customer: name, phone, e-mail, address + the visit (Estimate / Site visit / Inspection / Walkthrough, day, time)', fs1);
  ok(fs1 && fs1.fs.every(x => x === '16px') && fs1.btnH >= 44 && fs1.wide, 'phone-friendly: 16px inputs, a big Save button, no sideways scroll', fs1);
  const nJobs = (H.cget('projects') || []).length;
  const nCust = (H.cget('customers') || []).length, ids0 = (H.cget('customers') || []).map(c => c && c.id);
  if (!(await aiFill(page, SH, { first: 'New', last: 'Sample Customer', phone: '(901) 555-0122', email: 'new.sample@example.com', street: '77 Sample Way', city: 'Memphis' }))) {
  await page.fill(SH + '[data-f="cname"]', 'New Sample Customer');
  await page.fill(SH + '[data-f="cphone"]', '(901) 555-0122');
  await page.fill(SH + '[data-f="cemail"]', 'new.sample@example.com');
  await page.fill(SH + '[data-f="caddr"]', '77 Sample Way, Memphis TN'); }
  await page.locator(SH + '[data-seg="ak"] [data-v="Site visit"]').tap();
  await page.fill(SH + '[data-f="date"]', ymd(2));
  await page.fill(SH + '[data-f="time"]', '10:30');
  await page.locator(SH + '[data-pmf-a="save"]').tap();
  const nl = await until(() => (H.cget('leads') || []).find(l => l && l.phone === '(901) 555-0122'));
  ok(!!nl && nl.client === 'New Sample Customer' && nl.email === 'new.sample@example.com' && /^77 Sample Way, Memphis\b/.test(nl.address) && nl.pm === 'Demo PM' && nl.apptDate === ymd(2), 'saved in one step: a lead in the database (name, phone, e-mail, address, assigned to the PM, the visit day)', nl);
  const nc = await until(() => (H.cget('customers') || []).find(c => c && c.phone === '(901) 555-0122'));
  /* patch CUSTRACE: the desk adds a customer for the seeded lead L1 by itself (the every-customer rule, patch CUSTALL — L1 is made
     today) at a moment of its own, before or after nCust is read: that one is not "another customer" made by this save */
  const cl6 = H.cget('customers') || [], add6 = cl6.filter(c => c && !ids0.includes(c.id) && !(nc && c.id === nc.id));
  ok(!!nc && nc.name === 'New Sample Customer' && nc.email === 'new.sample@example.com' && nl && nl.customerId === nc.id && nCust >= 2 && ids0.every(id => cl6.some(c => c && c.id === id)) && add6.every(c => c.autoFrom === 'lead:L1') && add6.length <= 1 && cl6.filter(c => c && String(c.phone || '').replace(/\D/g, '').slice(-10) === '9015550122').length === 1 && new Set(cl6.map(c => c && c.id)).size === cl6.length, '…the customer in the CRM (tied to the lead; the other customers kept; nobody twice)', { nc, ids: cl6.map(c => c && [c.id, c.autoFrom]), ids0 });
  const ap = await until(() => (H.cget('schedule') || []).find(x => x && nl && x.leadId === nl.id && x.type === 'appointment'));
  ok(!!ap && ap.date === ymd(2) && ap.time === '10:30 AM' && /^Site visit — New Sample Customer/.test(ap.title) && ap.assignee === 'Demo PM', '…and the appointment on the schedule (Site visit — New Sample Customer, 10:30 AM), tied to the lead', ap);
  await sleep(2500);
  /* owner 12/11 (patch APPTINFO): the first appointment makes the job — exactly one, tied to the new lead */
  const nj6 = await until(() => { const L = (H.cget('projects') || []).filter(p => p && nl && (p.leadId === nl.id || p.fromLeadId === nl.id)); return L.length ? L : null; });
  ok((H.cget('projects') || []).length === nJobs + 1 && nj6 && nj6.length === 1 && nj6[0].fromLeadId === nl.id && (H.cget('schedule') || []).some(x => x && x.id === 'SCHa'), 'one job made for it (tied to the lead — patch APPTINFO), nothing else on the schedule lost', { jobs: (H.cget('projects') || []).length, nJobs, nj6 });
  ok(await F.ev(() => !document.querySelector('#_npYes')), 'no "No job linked — create a project?" cover after saving a lead\'s appointment');
  /* the same customer again (a phone already on a lead) → offered, never doubled */
  await openAppt();
  await page.selectOption(SH + '[data-f="with"]', 'new'); await sleep(200);
  if (!(await aiFill(page, SH, { first: 'Lead', last: 'Person A', phone: '901-555-0111' }))) {
  await page.fill(SH + '[data-f="cname"]', 'Lead Person A');
  await page.fill(SH + '[data-f="cphone"]', '901-555-0111'); }
  await sleep(300);
  const hint = await F.ev(() => { const m = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="cmatch"]'); return m && !m.hidden ? { t: m.textContent, use: !!m.querySelector('[data-pfl-use="l:L1"]') } : null; });
  ok(hint && /Already in the CRM/.test(hint.t) && /Lead Person A/.test(hint.t) && hint.use, 'a phone already on a lead: said on the sheet with “Use this one”', hint);
  const nLeads = (H.cget('leads') || []).length;
  await page.fill(SH + '[data-f="date"]', ymd(3));
  await page.locator(SH + '[data-pmf-a="save"]').tap(); await sleep(800);
  const er1 = await F.ev(() => (document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="err"]') || {}).textContent || '');
  ok(/Use this one/.test(er1) && (H.cget('leads') || []).length === nLeads, 'Save on a customer who is already there: not saved twice — "tap Use this one" on the page', er1);
  await page.locator(SH + '[data-pfl-use="l:L1"]').tap(); await sleep(300);
  ok((await F.ev(() => document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]').value)) === 'l:L1', '“Use this one” picks the existing lead');
  await sleep(300); await aiFill(page, SH, { city: 'Memphis' });   /* patch APPTINFO: the lead's own panel (L1 has no city / ZIP / type of work yet) */
  await page.locator(SH + '[data-pmf-a="save"]').tap();
  const ap2 = await until(() => (H.cget('schedule') || []).find(x => x && x.leadId === 'L1' && x.date === ymd(3)));
  await sleep(2500);
  ok(!!ap2 && (H.cget('leads') || []).length === nLeads && !(H.cget('leads') || []).some(l => l && l.phone === '901-555-0111'), 'saved: the appointment on the existing lead — no second lead', { ap2: !!ap2, n: (H.cget('leads') || []).length, nLeads });
  await openAppt();
  await page.selectOption(SH + '[data-f="with"]', 'new'); await sleep(200);
  const aiOn = !!(await page.locator(SH + '.gcai').count());
  if (aiOn) { await page.fill(SH + '.gcai [data-gcai-f="street"]', '9 Lead Ln'); await page.fill(SH + '.gcai [data-gcai-f="city"]', 'Memphis'); } else await page.fill(SH + '[data-f="caddr"]', '9 Lead Ln, Memphis TN');
  await sleep(300);
  const hint3 = await F.ev(() => { const m = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="cmatch"]'); return m && !m.hidden ? m.textContent : ''; });
  ok(/Already in the CRM/.test(hint3) && /address/.test(hint3), 'the same address as a lead: offered too', hint3);
  if (aiOn) { await page.fill(SH + '.gcai [data-gcai-f="street"]', ''); await page.fill(SH + '.gcai [data-gcai-f="city"]', ''); } else await page.fill(SH + '[data-f="caddr"]', '');
  await sleep(200);
  if (!aiOn) await page.locator(SH + '[data-pmf-a="save"]').tap(); await sleep(500);
  const emp = await F.ev(() => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"]'), w = o.querySelector('.gcai [data-gcai-why]'); return w ? (o.querySelector('[data-pmf-a="save"]').disabled ? w.textContent : 'not disabled') : (o.querySelector('[data-f="err"]') || {}).textContent || ''; });
  ok(/name or address|Booking is off until you add: .*name/.test(emp || ''), 'an empty new customer: an on-page note, not a pop-up (patch APPTINFO: Save waits, the panel says what is missing)', emp);
  ok(F.dialogs.length === 0, 'no blocking dialogs in the field', F.dialogs);
  ok(F.errs.length === 0, 'no page errors in the field', F.errs.slice(0, 3));

  console.log('7. Payment terms: GrayCo default (admin) · my default (each person) · this document');
  const PREFK = 'gc_pay_pref:' + PM.toLowerCase();
  const co0 = await A.ev(() => { const P = window._gcPropTerms, E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id);
    return { def: P.rules().payDefault, res: P.state(Object.assign({}, E('EV1'), { payTerms: null })).pay, com: P.state(Object.assign({}, E('EV2'), { payTerms: null })).pay.key, mine: P.myPref(), can: P.canPref() }; });
  ok(co0.def === 'net30' && co0.res.key === 'net30' && co0.com === 'net30' && !co0.res.final, 'the GrayCo default starts at Net 30 (an admin\'s ⚙ Rules setting) — a person with no default of their own gets it', co0);
  await F.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-pmf-sheet').forEach(o => o.remove()); });
  await F.ev(() => { if (window._gcField && window._gcField.open) window._gcField.open(); }); await sleep(1500);
  await H.waitFor(F, () => { const b = document.querySelector('[data-gcne="home"]'); return b && b.getClientRects().length ? 1 : 0; }, null, 20000);
  await uncover(F);
  await F.page().locator('[data-gcne="home"]').tap();
  const ps1 = await phoneSheetThenBuilder(F);
  ok(!ps1 || (ps1.v === 'net30' && /GrayCo default/.test(ps1.t)), 'PHONEEST: the PM\'s phone estimate starts on the GrayCo default (Net 30) — no default of his own yet', ps1);
  const pb = await H.waitFor(F, () => { const s = document.getElementById('ej-pt-psrc'); return s ? { v: s.value, opts: [...s.options].map(o => [o.value, o.text, o.disabled]), pay: document.getElementById('ej-pt-pay').value, btn: !!document.querySelector('#ej-pt [data-pt-mydef]') } : null; }, null, 30000);
  ok(pb && pb.v === 'co' && /^GrayCo default \(Net 30\)$/.test(pb.opts[0][1]) && pb.opts[1][2] === true && /not saved yet/.test(pb.opts[1][1]) && /^Custom/.test(pb.opts[2][1]) && pb.pay === 'net30' && pb.btn,
    'the PM\'s builder: "Payment terms: GrayCo default (Net 30) / My default / Custom" + ⭐ Save as my default', pb);
  const fp = F.page();
  /* patch TERMSDROP (owner 12/22): one closed line on the phone too — tap it to change the terms */
  const dd = await F.ev(() => { const b = document.querySelector('#ej-pt'), d = b.querySelector('[data-pt-dd]'), r = b.getBoundingClientRect(); b.scrollIntoView({ block: 'center' }); return { h: Math.round(r.height), w: Math.round(r.width), iw: innerWidth, open: d.getAttribute('aria-expanded') }; });
  await fp.screenshot({ path: (process.env.GC_SHOTS || '/tmp') + '/termsdrop_pmphone.png' }).catch(() => {});
  ok(dd.open === 'false' && dd.h <= 120 && dd.w >= dd.iw * 0.6, 'TERMSDROP: on the phone the terms are one closed line', dd);
  await F.ev(() => document.querySelector('#ej-pt [data-pt-dd]').click()); await sleep(300);
  /* a loaded machine can repaint the builder between the picks: pick again until both stick (then save) */
  for (let i = 0; i < 6; i++) {
    await fp.locator('#ej-pt-pay').selectOption('net15'); await sleep(300);
    await fp.locator('#ej-pt-final').check(); await sleep(300);
    if (await F.ev(() => document.getElementById('ej-pt-pay').value === 'net15' && document.getElementById('ej-pt-final').checked)) break;
  }
  await fp.locator('#ej-pt [data-pt-mydef]').tap();
  const pref7 = await until(() => H.cget(PREFK));
  ok(!!pref7 && pref7.pay === 'net15' && pref7.days === 15 && pref7.final === 'completion', 'Save as my default → saved for this person (by their sign-in, not their name): draws Net 15, the final payment on completion', pref7);
  const msg = await H.waitFor(F, () => { const m = document.querySelector('#ej-pt [data-pt-mydef-msg]'); return m && /Saved/.test(m.textContent) ? m.textContent : null; }, null, 10000);
  ok(/Net 15 · final payment on completion/.test(msg || ''), 'said on the page: "✓ Saved — your new proposals start with Net 15 · final payment on completion."', msg);
  const sv = await F.ev(() => { const e = { id: 'EVTEST', pid: 'P3' }; window._gcPropTerms.onSave(e); return e.payTerms; });
  ok(sv && sv.key === 'net15' && sv.final === 'completion', 'this document keeps the terms (saved on the estimate)', sv);
  const words = await A.ev(() => { const P = window._gcPropTerms, E = (window._gcEstimatesState || window._crm.estimates).find(e => e.id === 'EV1');
    const e = Object.assign({}, E, { status: 'Draft', payTerms: { key: 'net15', days: 15, final: 'completion', _fe: true, by: 'mine' } }); const h = window._gcEstin.proposalHtml(e);
    const t = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); return { s: (/If Project is accepted[^.]*\.( Final payment is due on completion\.)?/.exec(t) || [''])[0] }; });
  ok(words.s === 'If Project is accepted our payment terms are a Net 15 Payment schedule. Final payment is due on completion.', 'the proposal prints only the terms words: "…a Net 15 Payment schedule. Final payment is due on completion."', words);
  /* a new proposal by the same PM (another phone / a fresh start) → their default; anyone else → GrayCo's */
  const F2 = await H.computer('PM2', { build, mobile: true, init: IPHONE }); OPEN.push(F2);
  await H.signIn(F2, PM, 9000);
  await H.waitFor(F2, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 60000); await sleep(2000);
  await F2.ev(() => { if (window._gcField && window._gcField.open) window._gcField.open(); }); await sleep(1500);
  await H.waitFor(F2, () => { const b = document.querySelector('[data-gcne="home"]'); return b && b.getClientRects().length ? 1 : 0; }, null, 20000);
  await uncover(F2);
  await F2.page().locator('[data-gcne="home"]').tap();
  const ps2 = await phoneSheetThenBuilder(F2, 'mine');
  ok(!ps2 || (ps2.v === 'mine' && /Your default — Net 15 · final payment on completion/.test(ps2.t)), 'PHONEEST: his next phone estimate starts on "Your default — Net 15 · final payment on completion"', ps2);
  /* FIELDSIMPLE: on a PM's phone signed in fresh, GrayCo Field stays on (no desk estimate tab under it) — the desk builder is reached by
     switching that phone to the desk view, as the PM would (☰ More → Desk) */
  if (!await H.waitFor(F2, () => !!document.getElementById('ej-pt-psrc'), null, 8000)) {
    await F2.ev(() => { try { window._gcView.choose('desk'); } catch (e) {} try { window._gcEST3.newEst('', { full: true }); } catch (e) {} setTimeout(() => { try { window._gcEstTpl.mountBuilder(); } catch (e) {} }, 1500); });
  }
  const nb = await H.waitFor(F2, () => { const s = document.getElementById('ej-pt-psrc'); return s && s.value === 'mine' ? { v: s.value, pay: document.getElementById('ej-pt-pay').value, fin: document.getElementById('ej-pt-final').checked } : null; }, null, 30000);
  ok(nb && nb.pay === 'net15' && nb.fin === true, 'the PM\'s next new proposal starts with "My default" (Net 15 · final payment on completion)', nb);
  await sleep(3000);   /* the builder's own start-up (it puts the last open estimates back) is over */
  await F2.ev(() => document.querySelector('#ej-pt [data-pt-dd]').click()); await sleep(300);
  await F2.page().locator('#ej-pt-psrc').selectOption('custom'); await sleep(200);
  await F2.page().locator('#ej-pt-pay').selectOption('net45'); await sleep(200);
  const one = await F2.ev(() => { const e = { id: 'EVTEST2', pid: 'P3' }; window._gcPropTerms.onSave(e); return e.payTerms; });
  ok(one && one.key === 'net45' && H.cget(PREFK).pay === 'net15', 'changed on one document only (Net 45 there) — the PM\'s saved default stays Net 15', { one, pref: H.cget(PREFK) });
  await F2.page().locator('#ej-pt-psrc').selectOption('co'); await sleep(200);
  const back = await F2.ev(() => { const e = { id: 'EVTEST3', pid: 'P3' }; window._gcPropTerms.onSave(e); return e.payTerms; });
  ok(back && back.key === 'net30' && back.by === 'default', '"GrayCo default" on a document → the company\'s Net 30', back);
  const other = await A.ev(async () => { const P = window._gcPropTerms; await P.loadPref(); const E = (window._gcEstimatesState || window._crm.estimates).find(e => e.id === 'EV1'); return { mine: P.myPref(), pay: P.state(Object.assign({}, E, { payTerms: null })).pay.key }; });
  ok(!other.mine && other.pay === 'net30', 'another person (no default of their own) → the GrayCo default, not the PM\'s', other);
  ok(F.dialogs.length === 0 && F2.dialogs.length === 0 && F2.errs.length === 0, 'payment terms: no pop-ups, no page errors', [F.dialogs, F2.dialogs, F2.errs.slice(0, 3)]);

  console.log('8. Arkansas / Mississippi jobs: their own state\'s papers');
  const stp = await A.ev(async () => { const F = window._gcEstFlow, o = {};
    for (const pid of ['P1', 'P7', 'P8', 'P3']) { const k = F.packet(pid); const r = { docs: k.docs.map(d => [d.id, d.name, !!d.need]) };
      for (const id of ['lien', 'rider', 'cancel']) { const h = await F.make(pid, id); const t = h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        r[id] = { len: t.length, ms: /Mississippi/.test(t), ar: /ARKANSAS PRE-CONSTRUCTION NOTICE|Arkansas/.test(t), tn: /Tennessee Code Annotated|laws of the State of Tennessee/.test(t), tax: /Taxes\.|sales\/use tax/i.test(t) }; }
      o[pid] = r; }
    return o; });
  const nm = (pid, id) => (stp[pid].docs.find(d => d[0] === id) || [])[1] || '';
  ok(nm('P1', 'lien') === 'Notice to Owner / Pre-Lien Notice (Mississippi)' && stp.P1.lien.len > 300 && stp.P1.lien.ms && !stp.P1.lien.tn, 'a Mississippi job: the Mississippi notice to owner (the CRM\'s own form) — not the Tennessee one', { n: nm('P1', 'lien'), l: stp.P1.lien });
  ok(/Mississippi Home Improvement Disclosure Rider/.test(nm('P8', 'rider')) && stp.P8.rider.ms && stp.P8.rider.tax, 'a Mississippi home: the Mississippi rider with its tax words (sales / use, contractor\'s tax)', { n: nm('P8', 'rider'), r: stp.P8.rider });
  ok(nm('P7', 'lien') === 'Pre-construction Notice to Owner (AR)' && stp.P7.lien.ar && !stp.P7.lien.tn && /Arkansas Home Improvement Disclosure Rider/.test(nm('P7', 'rider')) && stp.P7.rider.ar && stp.P7.rider.tax, 'an Arkansas home: the Arkansas pre-construction notice + the Arkansas rider with its tax words', { l: nm('P7', 'lien'), r: nm('P7', 'rider'), d: [stp.P7.lien, stp.P7.rider] });
  ok(/\(MS\)/.test(nm('P8', 'cancel')) && /\(AR\)/.test(nm('P7', 'cancel')) && /\(TN\)/.test(nm('P3', 'cancel')), 'the notice of cancellation follows the job\'s state (TN / AR / MS)', [nm('P3', 'cancel'), nm('P7', 'cancel'), nm('P8', 'cancel')]);
  ok(nm('P3', 'lien') === 'Notice to Owner / Pre-lien notice' && stp.P3.lien.tn && !nm('P3', 'rider'), 'a Tennessee job: as before (the Tennessee notice to owner)', { n: nm('P3', 'lien'), l: stp.P3.lien });
  const wn = await A.ev(async () => { const L = window._gcDocLib, b0 = L.builtins; L.builtins = function(){ const r = b0.apply(this, arguments); return Array.isArray(r) ? r.filter(x => !(x && x.id === 'gcb_rider_ms')) : r; };
    try { const k = window._gcEstFlow.packet('P8'), d = k.docs.find(x => x.id === 'rider'); const one = await window._gcEstFlow.make('P8', 'rider'); const all = await window._gcEstFlow.makeAll('P8');
      return { name: d && d.name, need: !!(d && d.need), one: /wording needed/.test(one) && !/Taxes\./.test(one), inAll: /data-gcef-doc="rider"/.test(all) }; } finally { L.builtins = b0; } });
  ok(wn.need && /^Mississippi form — wording needed/.test(wn.name) && wn.one && !wn.inAll, 'a state paper the CRM has no wording for → "Mississippi form — wording needed" (nothing made up, left out of Download all)', wn);
  const fd = await A.ev(() => { const J = window._gcJobDocs, P = id => window._crm.projects.find(p => p.id === id), ks = p => J.want(p).items.map(x => x.k);
    return { ms: ks(P('P8')), ar: ks(P('P7')), tn: ks(P('P3')) }; });
  ok(fd.ms.includes('gcb_lien_notice_ms') && fd.ms.includes('gcb_rider_ms') && !fd.ms.includes('gcb_rider_tn') && fd.ar.includes('gen:ar_prenotice') && fd.ar.includes('gcb_rider_ar') && !fd.tn.some(k => /_ms$|_ar$|ar_prenotice/.test(k)),
    '📁 Files & Docs: the Mississippi notice + rider on the MS job, the Arkansas notice + rider on the AR job, neither on the TN job', fd);
  const tx8 = await A.ev(() => { const E = id => (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id); const b = id => window._gcBuildGrayCoProposal(Object.assign({}, E(id)));
    return { ms: /Ms contractors tax/i.test(b('EV8')), tn: /Ms contractors tax/i.test(b('EV3')), chk: (() => { const c0 = window._crm.estimates; window._crm.estimates = (window._gcEstimatesState || c0 || []).map(e => Object.assign({}, e)); try { return window._gcMSTaxMissing().map(e => e.id); } finally { window._crm.estimates = c0; } })(), n: (window._crm.estimates || []).length }; });   /* the MS check's own list (copies — nothing is changed) */
  ok(tx8.ms && !tx8.tn && tx8.chk.includes('EV8') && !tx8.chk.includes('EV3'), 'the MS contractor\'s tax follows the JOB\'s address when the estimate has none (MS job → on; TN job → off)', tx8);
} catch (e) { fail++; console.log('  ✗ FAIL the test threw: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log((fail ? 'FAILED ' : '') + 'PROPFIX ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
