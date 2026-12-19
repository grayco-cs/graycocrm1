// test_ESTFLOW.mjs <build-dir> — patch ESTFLOW (owner 12/4) in the browser: desk (admin + PM) and a PM's iPhone.
// Offline harness, made-up people / jobs / numbers; nothing leaves this computer, nothing is sent to a customer.
//   1. 📄 Paperwork: the job's packet (existing templates only), ⬇ / 🖨; the save → the customer's portal, portal only (no e-mail)
//   2. the paper: PROPOSAL & CONTRACT, the PM's lines and prices, the project name once, the owner's other-contractors clause
//      (residential only), the permit wording (homeowner-paid / insurance claim), no $ in notes or exclusions, the Roofing add-on only with roofing lines, the license of the job's state (admin list)
//   3. ONE portal + review strip: both QRs labelled, the same size, decoded (jsQR) → portal.grayco-cs.com/#t=… and the review link;
//      no review link → the portal QR only; never crm
//   4. the template per job type: commercial as sub (10/40/40/10, the dumpster / equipment exclusion, unticked by a dumpster line)
//      or as GC (25/25/40/10); Net 15 / Net 30; each template's exclusions share at most 2 with any other
//   5. draws: residential $60k 20/30/50, $10,460 deposit + 50/50, insurance deductible, mitigation ($100 + the approved balance,
//      a PM's amount kept, complete → one draft), new construction (deposit gate, inspection passed → one draft, two together →
//      one invoice, the split must add to 100%), stop-work (not on mitigation)
//   6. environmental required forms: the admin note with none uploaded; in the packet and the portal; the gate (desk + the field
//      line); a start date → the same warning inline; signed copies clear it; an admin override with a reason is logged;
//      other jobs untouched
//   7. ⚙ Proposal rules: the admin edits unit prices (cost staff-only) and licenses; a PM sees them read-only
//   8. a second PM on an iPhone gets the same paper; the card fits; no page errors, no dialogs
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const JSQR = process.env.GC_JSQR || (await import('./lib/slice1/libs.mjs')).lib('jsqr/dist/jsQR.js');   /* was an old session folder */
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const ADM = 'wjohnson@grayco-cs.com', ST = 'sbiffle@grayco-cs.com', PM2 = 'pm@grayco-cs.com';
const URLP = 'https://crm.grayco-cs.com/portal.html#t=' + 'S'.repeat(20) + 'ampleOnlyNotReal' + 'x'.repeat(7);
const REVIEW = 'https://g.page/r/SampleReviewOnly/review';
const RES = 'grayco-resi-portal', COM = 'grayco-commercial', COMGC = 'grayco-commercial-gc', MIT = 'grayco-mitigation', INS = 'grayco-insurance', ENV = 'grayco-environmental', NEW = 'grayco-newcon';
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-st', name: 'Steven Sample', email: ST, role: 'Project Manager', phone: '9015550142', active: true },
    { id: 'u-pm', name: 'Pat Sample', email: PM2, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner' }, { id: 'C2', name: 'Sample Builders LLC', phone: '9015550177', type: 'GC' }]);
  const pj = (id, o) => Object.assign({ id, po: 'PO-' + id, autoPO: 'PO-' + id, client: 'Sample Homeowner', clientPhone: '(901) 555-0100', pm: 'Steven Sample', status: 'Estimate', portalUrl: URLP.replace('S', id.slice(1)), updatedAt: now }, o);
  H.cset('projects', [
    pj('P1', { name: 'Sample Homeowner — Re-roof', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno' }),   /* the residential example (roofing lines on a home job); a job TYPED Roofing gets GrayCo — Roofing since patch ROOFTPL (test_PORTALTPL) */
    pj('P2', { name: 'Sample Retail TI — Roof', client: 'Sample Builders LLC', clientPhone: '(901) 555-0177', address: '500 Sample Pkwy, Memphis TN 38118', type: 'Commercial TI', isCommercial: true, gc: 'Sample Builders LLC' }),
    pj('P3', { name: 'Sample Water Loss — Dry-out', address: '125 Sample St, Memphis TN 38117', type: 'Water Damage', companyId: 'mitigation', contract: 10460, drawMode: 'plan', drawPlan: { key: 'mit', total: 10460 } }),
    pj('P4', { name: 'Sample Storm Claim — Roof', address: '127 Sample St, Memphis TN 38117', type: 'Insurance Claim', isInsurance: true, deductible: 1000 }),
    pj('P5', { name: 'Sample Asbestos Abatement', address: '129 Sample St, Memphis TN 38117', type: 'Environmental' }),
    pj('P6', { name: 'Sample New Home', address: '131 Sample St, Memphis TN 38117', type: 'New Construction', contract: 100000, drawMode: 'plan', drawPlan: { key: 'nc', total: 100000 }, payTerms: 'net15', payTermsDays: 15 }),
    pj('P7', { name: 'Sample Office Build-out', client: 'Sample Office Owner LLC', customerType: 'Commercial owner', clientPhone: '(901) 555-0188', address: '700 Sample Blvd, Memphis TN 38118', type: 'Commercial TI', isCommercial: true }),
    pj('P8', { name: 'Sample Porch Rebuild', address: '135 Sample St, Memphis TN 38117', type: 'Remodel', status: 'In Progress', pct: 60, contract: 10460, drawMode: 'plan', drawPlan: { key: 'dep5050', total: 10460 }, payTerms: 'net15', payTermsDays: 15 })]);
  const L = [{ cat: 'Roofing', desc: 'Roofing', qty: 23, unit: 'SQ', unitPrice: 420, cost: 420, charge: 9660, type: 'material' },
    { cat: 'Roofing', desc: 'Drip edge', qty: 1, unit: 'LS', unitPrice: 350, cost: 350, charge: 350, type: 'material' },
    { cat: 'Roofing', desc: 'Haul away / dump fees', qty: 1, unit: 'LS', unitPrice: 450, cost: 450, charge: 450, type: 'material' }];
  const ev = (id, pid, o) => Object.assign({ id, pid, estimator: 'Steven Sample', client: 'Sample Homeowner', jobType: 'Residential', status: 'Draft', lines: L, totalCharge: 10460, firstSavedAt: now, savedAt: now }, o);
  H.cset('estimates', [ev('EV1', 'P1', { name: 'Re-roof', address: '123 Sample St, Memphis TN 38117' }), ev('EV2', 'P2', { name: 'Retail TI roof', client: 'Sample Builders LLC', jobType: 'Commercial' }),
    ev('EV3', 'P3', { name: 'Dry-out' }), ev('EV4', 'P4', { name: 'Storm claim roof', jobType: 'Insurance' }), ev('EV5', 'P5', { name: 'Asbestos abatement' }), ev('EV6', 'P6', { name: 'New home' }),
    ev('EV7', 'P7', { name: 'Office build-out', client: 'Sample Office Owner LLC', jobType: 'Commercial' })]);
  H.cset('invs', [{ id: 'INVDEP6', pid: 'P6', type: 'client', drawIds: ['d1'], amt: 20000, status: 'sent', date: '2026-12-01', due: '2026-12-16', project: 'Sample New Home' },
    { id: 'INVD8', pid: 'P8', type: 'client', drawIds: ['d1', 'd2'], amt: 5280, status: 'sent', date: '2026-11-01', due: '2026-11-16', project: 'Sample Porch Rebuild' }]);
  for (const k of ['projectDocs', 'leads', 'cos']) H.cset(k, []);
}
const SIGN = []; let SIGNED = {};
H.onFn('portal', ({ body }) => (body && body.action === 'create') ? { ok: true, url: URLP.replace('S', 'T') } : { ok: true });
H.onFn('portal-sign', ({ body }) => { SIGN.push(body); if (body && body.action === 'list') return { ok: true, items: Object.keys(SIGNED).map(r => ({ refId: r, status: SIGNED[r] })) }; return { ok: true, made: true, portalOnly: !!(body && body.portalOnly) }; });
H.onFn('automations', () => ({ ok: true, settings: true, row: { progress_autodraw: true }, log: [], admin: true, held: {} }));   /* the owner's 🤖 auto-draw switch ON for these jobs */
H.onFn('gc-portal', ({ body }) => body && body.action === 'docs-url' ? { ok: true, url: 'data:application/pdf;base64,JVBERi0xLjQK' } : { ok: true });
async function comp(name, email, mobile){
  const A = await H.computer(name, { build, mobile, viewport: mobile ? undefined : { width: 1280, height: 900 } });
  await H.signIn(A, email, 9000);
  await H.waitFor(A, () => !!(window._gcEstTpl && window._gcPropTerms && window._gcEstFlow && window._gcJobGate && (window._crm && window._crm.projects || []).length >= 8 && (window._gcEstimatesState || window._crm.estimates || []).length >= 7), null, 60000);
  await sleep(3000);
  return A;
}
const CS = [];
const est = (A, id) => A.ev(id => (window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === id) || null, id);
const paper = (A, id) => A.ev(async id => { const e = (window._gcEstimatesState || window._crm.estimates || []).find(x => x.id === id); return window._gcEstin.proposalHtml(e); }, id);
try {
  world();
  const A = await comp('ADMIN', ADM, false); CS.push(A);
  await A.ev(u => { try { localStorage.setItem('gc_google_review_url', u); } catch (e) {} }, REVIEW);

  console.log('1. 📄 Paperwork + the portal (portal only)');
  const k1 = await A.ev(() => { const k = window._gcEstFlow.packet('P1'); return k && { est: k.est.id, docs: k.docs.map(d => d.name) }; });
  ok(k1 && k1.est === 'EV1' && k1.docs.length >= 1 && /Proposal|Contract/i.test(k1.docs[0]), 'the job\'s packet: its newest estimate + the papers from the existing templates', k1);
  const c1 = await A.ev(() => { const h = window._gcEstFlow.card('P1'); return h && { h3: (h.querySelector('h3') || {}).textContent, dl: !!h.querySelector('[data-gcef-a="dlall"]'), pr: !!h.querySelector('[data-gcef-a="prall"]'), each: h.querySelectorAll('[data-gcef-a="dl"]').length, lic: !!h.querySelector('[data-gcef-lic]') }; });
  ok(c1 && /Paperwork/.test(c1.h3) && c1.dl && c1.pr && c1.each >= 1, 'the 📄 Paperwork card: ⬇ Download all, 🖨 Print all, ⬇ / 🖨 each', c1);
  ok(c1 && !c1.lic, 'patch ESTFIX: the licenses come from the company setup → no license reminder on the card', c1);
  const all1 = await A.ev(() => window._gcEstFlow.makeAll('P1'));
  ok(/PROPOSAL &amp; CONTRACT|PROPOSAL & CONTRACT/.test(all1) && !/crm\.grayco-cs\.com\/portal/.test(all1), 'the whole packet as one printable page (the proposal in it, no crm link)');
  SIGN.length = 0;
  const po = await A.ev(() => window._gcEstFlow.post('P1'));
  await sleep(800);
  const rq = SIGN.filter(b => b.action === 'request' && b.projectId === 'P1');
  /* patch ESTREVIEW (owner 12/13): posting never puts the proposal in the portal by itself — it makes ONE ✅ Approvals card
     ("📨 Put proposal in customer portal + send"); approved → in the portal and the notice goes */
  ok(po && po.ok && rq.length === 1 && rq[0].auto === true && /Put proposal in customer portal \+ send/.test(rq[0].apprTitle || ''), 'the estimate → ONE approval card to put it in the customer\'s portal (ESTREVIEW 12/13), nothing sent by itself', [po, rq]);

  console.log('2. the paper');
  const h1 = await paper(A, 'EV1'), h2 = await paper(A, 'EV2'), h7 = await paper(A, 'EV7');
  if (process.env.GC_DUMP) fs.writeFileSync(process.env.GC_DUMP, h1);
  const txt1 = h1.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<[^>]+>/g, ' ');
  ok(/PROPOSAL &amp; CONTRACT/.test(h1) && /23 SQ @ \$420\.00\/SQ = \$9,660\.00/.test(h1) && /The total amount of this Proposal is: \$10,460\.00/.test(h1), 'PROPOSAL & CONTRACT; the PM\'s lines with quantity and unit price; the total');
  ok((txt1.match(/Sample Homeowner — Re-roof/g) || []).length <= 1, 'the project name once', (txt1.match(/Sample Homeowner — Re-roof/g) || []).length);
  const OTHER = 'Other contractors may not work at the jobsite during GrayCo\'s work unless the Owner requests it in writing and GrayCo agrees in writing.';
  ok(h1.replace(/&#39;/g, "'").includes(OTHER) && !h2.replace(/&#39;/g, "'").includes(OTHER) && !h7.replace(/&#39;/g, "'").includes(OTHER), 'the owner\'s other-contractors clause: residential yes, commercial no');
  ok(h1.includes('Permits are at cost, paid directly by the homeowner, with no markup.') && !/Any permits, or specialty insurance is not included/.test(h1), 'permits: "at cost, paid directly by the homeowner, with no markup" (residential)');
  const lists = await A.ev(async () => { const o = {}; for (const id of ['EV1', 'EV2', 'EV3', 'EV4', 'EV5', 'EV6', 'EV7']) { const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === id), h = window._gcEstin.proposalHtml(e), g = k => { const m = new RegExp('data-gc-pt-' + k + '="1">([\\s\\S]*?)</ul>').exec(h); return m ? [...m[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(x => x[1]) : []; }; o[id] = { notes: g('notes'), excl: g('excl') }; } return o; });
  ok(Object.values(lists).every(L => !/\$\s?\d/.test(L.notes.join(' ') + L.excl.join(' '))) && !/per sheet of OSB/.test(h1), 'no $ figure in any template\'s notes or exclusions (decking is a unit price a PM adds as a line)', lists.EV1);
  ok(lists.EV1.excl[0] === 'Anything not listed in the scope above is not included.' && lists.EV1.excl.some(x => /Hidden or unforeseen conditions/.test(x)) && lists.EV1.excl.includes('Moving furniture and personal items.') && lists.EV1.notes.includes('Payment is due within Net 30 of each invoice.')   /* PROPFIX (owner 12/4): the GrayCo default starts at Net 30 (was Net 15) */ && lists.EV1.notes.includes('Work may pause if a draw is past due.'), 'residential: short generic exclusions; the notes lead with payment', lists.EV1);
  ok(lists.EV3.notes.includes('Permit fees are included in the insurance claim (billed at cost).') && lists.EV4.notes.includes('Permit fees are included in the insurance claim (billed at cost).') && !/paid directly by the homeowner/.test(lists.EV3.notes.join(' ') + lists.EV4.notes.join(' ')) && /paid directly by the homeowner/.test(lists.EV5.notes.join(' ') + lists.EV6.notes.join(' ')), 'permits: insurance / mitigation → "included in the insurance claim"; residential / environmental / new construction → homeowner-paid');
  const roof = await A.ev(() => { const P = window._gcPropTerms, E = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === 'EV1'), on = e => P.state(e).items.filter(x => x.on && x.addon === 'Roofing').map(x => x.id);
    return { roof: on(E), bath: on(Object.assign({}, E, { lines: [{ cat: 'Tile', desc: 'Tile shower walls', qty: 1, unit: 'LS', unitPrice: 4200, charge: 4200 }], totalCharge: 4200 })) }; });
  ok(roof.roof.length >= 3 && roof.roof.includes('rf_x_deck') && !roof.roof.includes('rf_x_drip') && roof.bath.length === 0, 'the Roofing add-on: ticked on a roofing estimate (drip edge priced → its line unticked), not on a bathroom', roof);
  /* patch STATELIC (owner 12/11, e44cc524): the job's state license first, spelled out and bold ("Tennessee License #85034 BCB"), then the other two */
  ok(/data-gc-statelic="TN"><b[^>]*>Tennessee License #85034 BCB<\/b> · AR #0486990627 · MS #27769/.test(h1) && !/License #TEST/.test(h1), 'patch ESTFIX (owner 12/4: "license numbers are already in here") + STATELIC: the TN job prints the TN license from the company setup first', (h1.match(/[A-Za-z]+ License #[^<]{0,20}/g) || []));
  ok(!/\bcost\b[^.]*\$75/i.test(txt1) && !/data-pr-cost/.test(h1), 'no staff cost on the customer\'s paper');

  console.log('3. ONE portal + review strip');
  ok((h1.match(/data-gc-tpl-portal="1"/g) || []).length === 1 && /data-gc-qr-label="portal"[^>]*>Your GrayCo portal</.test(h1) && /data-gc-qr-label="review"[^>]*>Review us on Google</.test(h1), 'one strip, both QRs labelled');
  ok(/portal\.grayco-cs\.com/.test(h1) && !/crm\.grayco-cs\.com/.test(h1), 'portal.grayco-cs.com; never crm');
  const hp = await A.ev(id => window._gcEstTpl.html((window._gcEstimatesState || window._crm.estimates).find(e => e.id === id)), 'EV1');
  ok((hp.match(/data-gc-tpl-portal="1"/g) || []).length === 1, 'the template preview (_gcEstTpl.html) has the strip once too');
  const PG = await A.b.newContext({ viewport: { width: 900, height: 1200 } }); const pg = await PG.newPage();
  await pg.setContent(h1.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' });
  const qs = await pg.evaluate(() => [...document.querySelectorAll('[data-gc-qr-cell] img')].map(i => { const r = i.getBoundingClientRect(), cap = i.parentNode.querySelector('[data-gc-qr-label]'), cr = cap && cap.getBoundingClientRect(); return { w: r.width, h: r.height, nw: i.naturalWidth, nh: i.naturalHeight, cap: cap && cap.textContent, capTop: cr && Math.round(cr.top), capFont: cap && getComputedStyle(cap).fontSize, top: Math.round(r.top), card: Math.round(i.parentNode.getBoundingClientRect().width), radius: getComputedStyle(i.parentNode).borderRadius, svg: /^data:image\/svg\+xml/.test(i.src), line: (i.parentNode.textContent || '').replace(cap.textContent, '') }; }));
  ok(qs.length === 2 && qs[0].w === qs[1].w && qs[0].h === qs[1].h && qs[0].nw === qs[1].nw && qs[0].nh === qs[1].nh && qs[0].w > 0, 'the two QRs: identical width and height (shown and drawn)', qs);
  ok(qs.length === 2 && qs[0].top === qs[1].top && qs[0].capFont === qs[1].capFont, 'two cards side by side (one row), the labels in the same style', qs);
  ok(qs.length === 2 && qs.every(q => Math.abs(q.card - 230) <= 4 && q.radius !== '0px' && q.svg && Math.abs(q.w - 75) <= 1), 'each card about 2.4 in wide, rounded; each QR a crisp SVG of 0.78 in', qs);
  ok(qs.length === 2 && qs[0].line === 'portal.grayco-cs.com — sign in with your job address' && qs[1].line === 'Scan to leave a review', 'the cards\' words: "portal.grayco-cs.com — sign in with your job address" / "Scan to leave a review"', qs.map(q => q.line));
  ok(!/#t=/.test(h1.replace(/src="[^"]*"/g, '')) && !/Sign in at portal/.test(h1), 'the long token link and the long "Sign in at…" sentence are not printed');
  const brk = await pg.evaluate(() => { const s = document.querySelector('[data-gc-tpl-portal]'); return s && (getComputedStyle(s).breakInside + '|' + s.getAttribute('style')); });
  ok(/avoid/.test(brk || ''), 'the strip never splits across pages (break-inside: avoid)', brk);
  if (fs.existsSync(JSQR)) {
    await pg.addScriptTag({ path: JSQR });
    const dec = await pg.evaluate(() => [...document.querySelectorAll('[data-gc-qr-cell] img')].map(i => { const c = document.createElement('canvas'), n = i.naturalWidth * 2; c.width = n; c.height = n; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.drawImage(i, 0, 0, n, n); const d = x.getImageData(0, 0, n, n); const r = window.jsQR(d.data, n, n); return r ? r.data : null; }));
    ok(dec.length === 2 && /^https:\/\/portal\.grayco-cs\.com\/#t=[A-Za-z0-9_-]{43}$/.test(dec[0] || '') && /^https:\/\/(g\.page|www\.google|search\.google)/.test(dec[1] || '') && dec[1] !== dec[0], 'scanned: the portal QR → portal.grayco-cs.com/#t=…, the review QR → the Google review link', dec);
  } else ok(false, 'jsQR is there to scan the QRs', JSQR);
  await PG.close();
  const h3 = await paper(A, 'EV3');
  ok(/data-gc-tpl-qr/.test(h3) && !/data-gc-review-qr/.test(h3) && (h3.match(/data-gc-tpl-portal="1"/g) || []).length === 1, 'no review link for the company → the portal QR only (same strip)');

  console.log('4. the template per job type; payment terms');
  /* patch ESTREVIEW (owner decision 6, 12/13): an estimate STARTED from 12/14 on gets the layout by job type (homeowner types → GrayCo
     Residential, commercial / new construction → GrayCo standard); the per-kind templates below still hold for estimates started
     before that — so these checks read copies started 12/10, and a separate check covers the new rule. */
  const nowKeys = await A.ev(() => { const P = window._gcPropTerms, o = {}; ['EV1', 'EV2', 'EV4', 'EV7'].forEach(id => { const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === id); o[id] = P.state(e).key; }); return o; });
  /* patch ESTKINDTERMS: decision 6 picks the LAYOUT (homeowner wording for homeowner types, the standard GC/Owner wording for
     commercial); the job kind's own terms (bond, deductible / permit lines, the sub's dumpster exclusion) are never dropped */
  const nowResi = await A.ev(() => { const o = {}; ['EV1', 'EV2', 'EV4', 'EV7'].forEach(id => { const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === id), t = window._gcEstTpl.forEst(e); o[id] = t ? t.resi !== false : null; }); return o; });
  ok(nowKeys.EV1 === RES && nowKeys.EV4 === INS && nowKeys.EV2 === COM && nowKeys.EV7 === COMGC && nowResi.EV1 === true && nowResi.EV4 === true && nowResi.EV2 === false && nowResi.EV7 === false, 'ESTREVIEW decision 6 + ESTKINDTERMS: a new estimate — homeowner / insurance get homeowner wording, commercial the standard wording, each with its job kind\'s terms', { nowKeys, nowResi });
  const sts = await A.ev(() => { const P = window._gcPropTerms, E = id => Object.assign({}, (window._gcEstimatesState || window._crm.estimates).find(e => e.id === id), { firstSavedAt: '2026-12-10T15:00:00.000Z' });
    const o = {}; ['EV1', 'EV2', 'EV3', 'EV4', 'EV5', 'EV6', 'EV7'].forEach(id => { const st = P.state(E(id)); o[id] = { key: st.key, pay: st.pay.key, plan: st.plan.key, sub: (st.items.find(x => x.id === 'x_sub_equip') || {}).on, draws: st.plan.draws.map(d => d.amount) }; });
    const e2 = Object.assign({}, E('EV2'), { lines: E('EV2').lines.concat([{ cat: 'General', desc: 'Dumpster rental', qty: 1, unit: 'EA', unitPrice: 500, charge: 500 }]), totalCharge: 10960 });
    const s2 = P.state(e2), it = s2.items.find(x => x.id === 'x_sub_equip'); o.dump = { on: it && it.on, why: it && it.why };
    return o; });
  ok(sts.EV1.key === RES && sts.EV3.key === MIT && sts.EV4.key === INS && sts.EV5.key === ENV && sts.EV6.key === NEW, 'residential / mitigation / insurance / environmental / new construction → their own templates', sts);
  ok(sts.EV2.key === COM && sts.EV2.plan === 'c1040' && sts.EV2.pay === 'net30' && sts.EV2.sub === true, 'a GC\'s job → "Commercial — GrayCo as subcontractor": 10/40/40/10, Net 30, the dumpster / equipment exclusion ticked', sts.EV2);
  ok(sts.EV7.key === COMGC && sts.EV7.plan === 'c1040' && sts.EV7.pay === 'net30' && sts.EV7.sub !== true && JSON.stringify(sts.EV7.draws) === JSON.stringify([1046, 4184, 4184, 1046]), 'a direct owner → "Commercial — GrayCo as GC": 10/40/40/10 (PAYTERMS, owner: the commercial default), Net 30, no dumpster exclusion', sts.EV7);
  ok(sts.dump.on === false && /Dumpster rental/.test(sts.dump.why || ''), 'a dumpster line on a sub job → the exclusion unticked (told why)', sts.dump);
  ok(['EV1', 'EV3', 'EV4', 'EV5', 'EV6'].every(k => sts[k].pay === 'net30'), 'every other type: the GrayCo default — Net 30 (PROPFIX, owner 12/4: was Net 15; an admin can set Net 15 in ⚙ Rules)');
  ok(/x_sub_equip/.test(h2) || /does not supply dumpsters or equipment/.test(h2), 'the sub\'s exclusion prints: "GrayCo does not supply dumpsters or equipment unless specified in this proposal."');
  const ov = await A.ev(() => { const P = window._gcPropTerms, E = (window._gcEstimatesState || window._crm.estimates).find(e => e.id === 'EV1'), keys = ['grayco-resi-portal', 'grayco-commercial', 'grayco-commercial-gc', 'grayco-mitigation', 'grayco-insurance', 'grayco-environmental', 'grayco-newcon'];
    const sets = {}; keys.forEach(k => { sets[k] = P.state(Object.assign({}, E, { lines: [], totalCharge: 1000, proposalTemplate: k }), k).items.filter(x => x.sect === 'excl' && x.auto).map(x => x.text); });
    let worst = 0, pair = ''; keys.forEach((a, i) => keys.slice(i + 1).forEach(b => { const n = sets[a].filter(t => sets[b].includes(t)).length; if (n > worst) { worst = n; pair = a + ' / ' + b; } }));
    return { worst, pair, n: keys.map(k => sets[k].length) }; });
  ok(ov.worst <= 2 && ov.n.every(n => n >= 3), 'each template\'s own exclusions: at most 2 shared with any other (' + ov.n.join(', ') + ' items)', ov);

  console.log('5. draws');
  const dr = await A.ev(() => { const P = window._gcPropTerms; return { r60: P.planAuto('residential', 'homeowner', 60000, 'grayco-resi-portal'), r60d: P.drawsOf('r203050', 60000, null).map(d => d.amount), r10: P.planAuto('residential', 'homeowner', 10460, 'grayco-resi-portal'), r10d: P.drawsOf('dep5050', 10460, null).map(d => d.amount),
    ins: P.drawsOf('ins', 10460, { deductible: 1000 }).map(d => [d.id, d.amount]), c: P.drawsOf('c1040', 10000, null).map(d => d.amount) }; });
  ok(dr.r60 === 'dep5050' && JSON.stringify(dr.r60d) === '[12000,18000,30000]', 'residential $60,000 → $100 deposit + 50 / 50 by default (PAYTERMS, owner); 20 / 30 / 50 still selectable', dr);
  ok(dr.r10 === 'dep5050' && JSON.stringify(dr.r10d) === '[100,5180,5180]', 'residential $10,460 → $100 deposit + 50 / 50', dr);
  ok(JSON.stringify(dr.ins[0]) === '["ded",1000]', 'insurance: the deductible from the claim, then the carrier\'s payments', dr.ins);
  ok(JSON.stringify(dr.c) === '[1000,4000,4000,1000]', 'commercial 10 / 40 / 40 / 10', dr.c);
  /* mitigation */
  ok(/\$100\.00 due at the start of work/.test(h3) && /the full amount approved by your insurance, less the \$100\.00\) is due when mitigation is complete/.test(h3), 'mitigation proposal: $100 at the start; the balance (approved amount less $100) at completion');
  const mit = await A.ev(async () => { const P = window._gcPropTerms, p = () => window._crm.projects.find(x => x.id === 'P3'), d = () => P.drawsOf('mit', 10460, p()).map(x => [x.id, x.amount, !!x.pending]);
    const a = d(); window._crm.projects = window._crm.projects.map(x => x.id === 'P3' ? Object.assign({}, x, { insApproved: 8000 }) : x); const b = d();
    P.setDrawAmount('P3', 'd2', 7000); window._crm.projects = window._crm.projects.map(x => x.id === 'P3' ? Object.assign({}, x, { insApproved: 9000 }) : x); const c = d();
    const before = (window._crm.invoices || []).length; const inv = P.makeDrawInvoice(Object.assign({}, p(), { status: 'Complete', pct: 100 }), 100, 'test');
    return { a, b, c, inv: inv && { st: inv.status, ids: inv.drawIds, amt: inv.amt, due: inv.due }, n: (window._crm.invoices || []).length - before }; });
  ok(JSON.stringify(mit.a) === '[["d1",100,false],["d2",10360,true]]', 'no approved amount yet: $100 + the estimate less $100 (marked "follows the insurance approval")', mit.a);
  ok(JSON.stringify(mit.b) === '[["d1",100,false],["d2",7900,false]]', 'the approved amount recorded ($8,000) → Draw 2 = $7,900', mit.b);
  ok(JSON.stringify(mit.c) === '[["d1",100,false],["d2",7000,false]]', 'a PM\'s Draw 2 ($7,000) is kept when the approved amount changes', mit.c);
  ok(mit.inv && mit.inv.st === 'draft' && mit.inv.ids.includes('d2') && mit.n === 1, 'mitigation complete → one DRAFT draw card (✅ Approvals, never sent by itself)', mit.inv);
  /* new construction */
  ok(/10% deposit at signing: \$[\d,]+ · 40% at 50% complete: \$[\d,]+ · 40% at substantial completion \(before the punch list\): \$[\d,]+ · 10% due Net 30 after completion/.test(await paper(A, 'EV6')), 'new construction: the commercial default 10 / 40 / 40 / 10 (PAYTERMS, owner); 20% + inspections still selectable');
  const g6 = await A.ev(() => window._gcJobGate.gates(window._crm.projects.find(x => x.id === 'P6')).map(g => ({ id: g.id, b: g.blocked, t: g.text, f: g.field })));
  ok(g6.some(g => g.id === 'deposit' && g.b && /Deposit not paid — don't start/.test(g.t) && /Do not start — deposit not paid/.test(g.f)), 'deposit not paid → "⛔ Deposit not paid — don\'t start" (the field: "Do not start — deposit not paid")', g6);
  const g6b = await A.ev(() => { const L = (window._crm.invoices || []).map(iv => iv.id === 'INVDEP6' ? Object.assign({}, iv, { status: 'Paid' }) : iv); if (typeof window._setInvoices === 'function') window._setInvoices(() => L); window._crm.invoices = L; return window._gcJobGate.blocked(window._crm.projects.find(x => x.id === 'P6')).length; });
  ok(g6b === 0, 'the deposit paid → the gate clears', g6b);
  const sp = await A.ev(() => { const P = window._gcPropTerms; return { bad: P.setNcSplit('P6', [{ type: 'framing', label: 'Framing', pct: 40 }, { type: 'final', label: 'Final', pct: 30 }]), def: P.ncDefault(), okk: P.ncSplitOk(P.ncDefault().rows) }; });
  ok(sp.bad && sp.bad.ok === false && /must add to 100%/.test(sp.bad.why) && sp.okk.ok && !sp.def.owner, 'the inspection split must add to 100% with the deposit (refused otherwise); the even split is marked "needs owner\'s percentages"', sp);
  const ins = await A.ev(async () => { const I = window._gcInsp2, d = new Date().toISOString().slice(0, 10), mk = t => { const r = I.schedule('P6', { type: t, date: d }); return (r && r.row) || r; };
    const a = mk('framing'); const before = (window._crm.invoices || []).length; const ra = await I.result('P6', a.id, { result: 'pass' }); await new Promise(r => setTimeout(r, 400));
    const one = (window._crm.invoices || []).slice(before); const b = mk('electrical'), c = mk('plumbing'), mid = (window._crm.invoices || []).length;
    await Promise.all([I.result('P6', b.id, { result: 'pass' }), I.result('P6', c.id, { result: 'pass' })]); await new Promise(r => setTimeout(r, 400));
    const two = (window._crm.invoices || []).slice(mid);
    const drafts = (window._crm.invoices || []).filter(v => v.pid === 'P6' && v.createdBy === 'draw-plan' && /^draft$/i.test(String(v.status || '')));
    return { ra: ra && ra.ok, one: one.map(v => ({ ids: v.drawIds, st: v.status, amt: v.amt })), two: two.map(v => ({ ids: v.drawIds, st: v.status, amt: v.amt, due: v.due })), drafts: drafts.map(v => ({ id: v.id, ids: v.drawIds, st: v.status, lines: (v.drawLines || []).length })) }; });
  ok(ins.ra && ins.one.length === 1 && JSON.stringify(ins.one[0].ids) === '["i_framing"]' && ins.one[0].st === 'draft', 'framing inspection passed → its draw card (a draft)', ins.one);
  /* patch ESTPAYFIX 14 (owner 12/10, c6734352: "don't make multiple invoices for each draw, just group all together"): draws reached
     while the job's draw invoice is still an unsent draft are added to THAT draft (a labelled line each), not a second invoice */
  ok(ins.two.length === 0 && ins.drafts.length === 1 && ['i_framing', 'i_electrical', 'i_plumbing'].every(i => ins.drafts[0].ids.includes(i)) && ins.drafts[0].lines === 3, 'two inspections passed together → ONE combined invoice (added to the job\'s unsent draw draft, ESTPAYFIX)', ins);
  /* stop-work */
  const sw = await A.ev(() => { window.__GC_PT_TODAY__ = '2026-12-10'; const P = window._gcPropTerms; window._crm.invoices = (window._crm.invoices || []).map(v => v.id === 'INVD8' ? Object.assign({}, v, { due: '2026-11-16' }) : v); P.scanStopWork(); const g = id => window._crm.projects.find(x => x.id === id); return { p8: g('P8').stopWork && { draw: g('P8').stopWork.draw, st: g('P8').stopWork.state }, p3: !!g('P3').stopWork, dbg: { pd: !!P.pastDue(g('P8')), iv: (window._crm.invoices || []).filter(v => v.pid === 'P8').map(v => [v.id, v.status, v.due, v.type, v.amt]), pr: [g('P8').status, g('P8').pct, !!g('P8').drawPlan] } }; });
  ok(sw.p8 && sw.p8.st === 'admin' && !sw.p3, 'a draw past due → the admin\'s stop-work card (mitigation: never)', sw);
  await A.ev(() => { delete window.__GC_PT_TODAY__; });

  console.log('6. environmental required forms');
  const n5 = await A.ev(() => { const G = window._gcJobGate, p = window._crm.projects.find(x => x.id === 'P5'); return { g: G.gates(p).map(g => ({ id: g.id, none: g.none, b: g.blocked })), h: G.html(p) }; });
  ok(n5.g.length === 1 && n5.g[0].none && !n5.g[0].b && /data-jg="none"/.test(n5.h) && /Fill in the Lead &amp; asbestos card/.test(n5.h) && !/Upload your environmental/.test(n5.h), 'patch ESTFIX (owner 12/4: "environmental forms should be in here too"): the card not filled in → "fill in the ☣️ Lead & asbestos card" note (no block, no upload nag)', n5);
  const fx = await A.ev(() => { const L = window._gcCompanyLib, st0 = L.state; window.__jgStub = [{ id: 'D1', slot: 'envf_rrp', ref: 'r/rrp.pdf', name: 'renovate-right.pdf', at: '2026-12-01' }, { id: 'D2', slot: 'envf_lbp', ref: 'r/lbp.pdf', name: 'lbp.pdf', at: '2026-12-01' }, { id: 'D3', slot: 'envf_asb', ref: 'r/asb.pdf', name: 'asb.pdf', at: '2026-12-01' }];
    L.state = function(){ const s = st0.apply(this, arguments) || {}; return Object.assign({}, s, { docs: window.__jgStub }); }; return window._gcJobGate.forms().map(f => f.id); });
  ok(fx.length === 3, 'three official forms uploaded (made-up files) in ☣️ Environmental required forms', fx);
  const g5 = await A.ev(() => { const G = window._gcJobGate, p = window._crm.projects.find(x => x.id === 'P5'); const g = G.gates(p)[0]; return { t: g.text, f: g.field, b: g.blocked, h: G.html(p), p1: G.gates(window._crm.projects.find(x => x.id === 'P1')).length }; });
  ok(g5.b && /⛔ Required environmental forms not signed \(3 of 3\)/.test(g5.t) && g5.f === 'Do not start — forms not signed' && /data-jg-a="override"/.test(g5.h), 'unsigned → "⛔ Required environmental forms not signed (3 of 3)"; the field line "Do not start — forms not signed"; the admin override', g5);
  ok(g5.p1 === 0, 'a job that is not environmental: no gate');
  const pk = await A.ev(() => window._gcEstFlow.packet('P5').docs.map(d => d.name));
  ok(pk.filter(n => /^Required form — /.test(n)).length === 3, 'the forms are in the job\'s 📄 Paperwork packet', pk);
  SIGN.length = 0; SIGNED = { envf_rrp_P5: 'signed', envf_lbp_P5: 'signed' };   /* the customer signs two of them in the portal */
  const pf = await A.ev(() => window._gcJobGate.postForms('P5'));
  const fr = SIGN.filter(b => b.action === 'request' && b.projectId === 'P5');
  ok(pf && pf.ok && fr.length === 3 && fr.every(b => b.portalOnly === true && b.kind === 'doc'), 'the forms are posted to the customer\'s portal to sign (portal only)', fr.map(b => [b.refId, b.portalOnly]));
  const wn = await A.ev(async () => { window._gcOpenProject = window._crm.projects.find(x => x.id === 'P5'); const box = document.createElement('div'); box.innerHTML = '<label for="jg-start">Start date</label><input type="date" id="jg-start">'; document.body.appendChild(box);
    const i = box.querySelector('input'); i.value = '2026-12-20'; i.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 50)); const w = box.querySelector('[data-gate-warn]'); const t = w && w.textContent; box.remove(); return t; });
  ok(/Required environmental forms not signed/.test(wn || ''), 'setting a start date → the same warning inline under the field (no popup)', wn);
  await A.ev(async () => { window._gcJobGate.gates(window._crm.projects.find(x => x.id === 'P5')); await new Promise(r => setTimeout(r, 600)); });
  const g5b = await A.ev(() => window._gcJobGate.gates(window._crm.projects.find(x => x.id === 'P5'))[0].text);
  ok(/\(1 of 3\)/.test(g5b), 'two signed in the portal → "(1 of 3)"', g5b);
  const wet = await A.ev(async () => { window._gcStoreFile = async (f) => ({ ref: 'r/wet-' + f.name }); const r = await window._gcJobGate.signedWet('P5', 'envf_asb', new File(['x'], 'asb-signed.pdf', { type: 'application/pdf' })); const p = window._crm.projects.find(x => x.id === 'P5'); return { r, b: window._gcJobGate.blocked(p).length, log: (p.gateLog || []).map(x => x.what) }; });
  ok(wet.r && wet.b === 0 && wet.log.includes('signed copy filed'), 'the last one wet-signed and uploaded by staff → the block clears', wet);
  const ovr = await A.ev(() => { const G = window._gcJobGate; window._crm.projects = window._crm.projects.map(x => x.id === 'P5' ? Object.assign({}, x, { envForms: {} }) : x); const no = G.override('P5', 'envforms', ''); const yes = G.override('P5', 'envforms', 'Customer signed on paper at the office — test'); const p = window._crm.projects.find(x => x.id === 'P5'); return { no, yes, b: G.blocked(p).length, log: (p.gateLog || []).filter(x => /override/.test(x.what)).map(x => [x.what, x.why, x.by]) }; });
  ok(ovr.no === false && ovr.yes === true && ovr.b === 0 && ovr.log.length === 1 && /test/.test(ovr.log[0][1]) && !!ovr.log[0][2], 'admin override: a reason is required; logged with who and why', ovr);

  console.log('7. ⚙ Proposal rules: unit prices, licenses');
  const up = await A.ev(() => { const P = window._gcPropTerms, U = P.unitPrices(), g = id => U.find(u => u.id === id); return { n: U.length, osb: [g('osbSheet').charge, g('osbSheet').cost], ice: [g('r_iws').charge, g('r_iws').unit, g('r_iws').confirm], labor: g('g_labor').charge, dry: [g('g_dry').charge, g('g_dry_sub').charge], paint: [g('g_paint_sub').charge, g('g_paint_gc').charge, g('g_paint_mat').charge, !!g('g_paint_mat').confirm], gut: [g('r_gut5').charge, g('r_gut6').charge, g('r_down').charge], co: P.coMarkup({}), after: g('g_after').charge, mit: P.mitPricing, costs: U.filter(u => u.cost != null).map(u => u.id), rem: P.licReminder() }; });
  ok(up.osb[0] === 100 && up.osb[1] === 75 && JSON.stringify(up.costs) === '["osbSheet"]', 'decking $100 a sheet (cost $75 — the only known cost)', up);
  ok(up.ice[0] === 200 && up.ice[1] === 'square' && /confirm unit/.test(up.ice[2]) && up.labor === 90 && JSON.stringify(up.dry) === '[100,65]' && JSON.stringify(up.paint) === '[0.5,1,2,true]' && JSON.stringify(up.gut) === '[11,14,150]' && up.co === 20 && up.after === null && /Xactimate/.test(up.mit), 'the owner\'s unit prices (ice & water marked "confirm unit", paint with material "confirm", after-hours per job, mitigation from Xactimate)', up);
  ok(!up.rem, 'patch ESTFIX: the licenses come from the company setup → no "not entered" reminder', up.rem);
  await A.ev(() => window._gcPropTerms.editor()); await sleep(500);
  /* patch STATELIC (owner 12/11, e44cc524): the licenses by state moved to ONE table (⚙ Admin settings → 🪪 Licenses by state, gc_kv
     gc_state_licenses); ⚙ Proposal rules shows them read-only with the way there */
  const ed = await A.ev(() => { const o = document.querySelector('.gcpr-ov'); const mv = o && o.querySelector('[data-pr-lics-moved]'); return o && { osb: !!o.querySelector('[data-pr-price="osbSheet"]:not([disabled])'), cost: !!o.querySelector('[data-pr-cost="osbSheet"]'), lic: !!mv && /TN #85034 BCB/.test(mv.textContent) && /Licenses by state/.test(mv.textContent), rem: !!o.querySelector('[data-pr-lic-remind]'), conf: o.querySelectorAll('[data-pr-confirm]').length, nc: !!o.querySelector('[data-pr-nc-owner]') }; });
  ok(ed && ed.osb && ed.cost && ed.lic && !ed.rem && ed.conf === 2 && ed.nc, 'the admin\'s editor: unit prices with cost, licenses by state (from the company setup, edited in 🪪 Licenses by state, no reminder), "confirm" marks, "needs owner\'s percentages"', ed);
  await A.ev(() => { const o = document.querySelector('.gcpr-ov'), set = (sel, v) => { const i = o.querySelector(sel); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }; set('[data-pr-price="osbSheet"]', '110'); o.querySelector('[data-pr-save]').click(); });
  await H.waitFor(A, () => /Saved/.test((document.querySelector('.gcpr-ov [data-pr-msg]') || {}).textContent || ''), null, 8000);
  const kv = H.cget('gc_prop_terms');
  ok(kv && kv.prices && kv.prices.osbSheet === 110 && kv.costs && kv.costs.osbSheet === 75, 'saved in gc_kv gc_prop_terms (price, cost)', kv && { p: kv.prices && kv.prices.osbSheet, c: kv.costs });
  await A.ev(() => document.querySelectorAll('.gcpr-ov').forEach(o => o.remove()));
  /* the admin changes the TN number in 🪪 Licenses by state (the one table) */
  const sl = await A.ev(async () => { const L = window._gcStateLic, t = JSON.parse(JSON.stringify(L.table())); t.companies.construction = t.companies.construction.map(r => r.state === 'TN' ? Object.assign({}, r, { number: 'TEST-LIC-1', cls: '' }) : r); return L.save(t); });
  const slkv = H.cget('gc_state_licenses');
  ok(sl && sl.ok && slkv && (slkv.companies.construction || []).some(r => r.state === 'TN' && r.number === 'TEST-LIC-1'), 'saved in gc_kv gc_state_licenses (🪪 Licenses by state, STATELIC)', { sl, rows: slkv && slkv.companies && slkv.companies.construction });
  const h1b = await paper(A, 'EV1');
  ok((await A.ev(() => window._gcPropTerms.unitPrice('osbSheet').charge)) === 110 && !/per sheet of OSB/.test(h1b), 'the decking unit price changed to $110 in the setting (never printed in the exclusions)');
  /* STATELIC (owner 12/11: "the template in CRM will have all 3"): the job's state first, from the admin's table, then the other two */
  ok(/<b>Licensed:<\/b> Tennessee License #TEST-LIC-1 · AR #0486990627 · MS #27769/.test(h1b) && !/85034/.test(h1b), 'a Tennessee job → the Tennessee license from the admin list first (then AR, MS)', (/Licensed:[^<]*<\/b>[^<]*/.exec(h1b) || [])[0]);
  ok(!A.errs.length && !A.dialogs.length, 'desk: no page errors, no dialogs', [A.errs.slice(0, 3), A.dialogs]);

  console.log('8. another PM on an iPhone');
  const B = await comp('PM2', PM2, true); CS.push(B);
  await B.ev(u => { try { localStorage.setItem('gc_google_review_url', u); } catch (e) {} }, REVIEW);
  await sleep(1500);
  const hb = await paper(B, 'EV1');
  const norm = h => h.replace(/\s+/g, ' ');
  ok(norm(hb) === norm(h1b), 'the same estimate → the same paper for another PM (by role, not by name)', { a: h1b.length, b: hb.length });
  const ro = await B.ev(async () => { window._gcPropTerms.editor(); await new Promise(r => setTimeout(r, 400)); const o = document.querySelector('.gcpr-ov'); const r = o && { dis: !!o.querySelector('[data-pr-price="osbSheet"][disabled]'), save: !!o.querySelector('[data-pr-save]') }; document.querySelectorAll('.gcpr-ov').forEach(x => x.remove()); return r; });
  ok(ro && ro.dis && !ro.save, 'a PM: the rules are read-only (no Save)', ro);
  const pmo = await B.ev(() => window._gcJobGate.override('P5', 'envforms', 'pm try'));
  ok(pmo === false, 'a PM cannot override a gate');
  const fit = await B.ev(() => { const h = window._gcEstFlow.card('P1'); if (!h) return null; document.body.appendChild(h); const r = h.getBoundingClientRect(); const lic = !!h.querySelector('[data-gcef-lic]'); h.remove(); return { w: r.width, vw: window.innerWidth, right: r.right, lic }; });
  ok(fit && fit.right <= fit.vw + 1 && !fit.lic, 'the 📄 Paperwork card fits the phone; no admin reminder for a PM', fit);
  ok(!B.errs.length && !B.dialogs.length, 'phone: no page errors, no dialogs', [B.errs.slice(0, 3), B.dialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of CS) await c.close().catch(() => {});
console.log(`ESTFLOW ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
