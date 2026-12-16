// test_MATORDER.mjs <build-dir> [screenshot dir] — patch MATORDER (owner 12/7: "Order materials from the signed estimate — one tap turns the
// estimate's materials into a quote request or purchase order to your supplier." · "draft a basic email with the materials that we need." ·
// the estimate's 🧱 material list: suppliers per line, "＋ New supplier", per-PM defaults, "Show material list to the customer", the staff
// copy on the job's documents, and the PM's "📦 Order materials for <job>" To-Do when the estimate is won). Offline harness, made-up people,
// suppliers, jobs and prices only. Nothing is ever sent: the test fails on any call to send-email.
//   A. the PM, desk: materials only (labor / subs out), duplicates merged (qty summed, weighted expected price); 📦 on a signed estimate's
//      row on the job's Estimates tab (not on an unsigned one); the sheet: untick, qty, supplier per line, "Use for all"; the preview has no
//      prices (until "include our expected price" is ticked) and no customer name; ✉️ Draft e-mail → the CRM compose box filled (To, Subject,
//      body, PO) and NOT sent; logged on the job + the order store; the draft list reopens as it was; ＋ New supplier (UI, then the same one
//      again → no duplicate); a supplier with no e-mail → Draft is off until the e-mail is added
//   B. the 🧱 material list: a material typed in; the job's documents get "Material list — …" (staff only), updated in place; the customer
//      proposal has no Materials table while the toggle is off, has it (item / qty / unit, no supplier, no price) when on
//   C. per-PM defaults: the first supplier a PM picks for a material is THEIR default; two PMs → two different defaults; a later pick does
//      not change it; ⭐ My default does
//   D. the office marks the estimate won → the job's PM gets a To-Do "📦 Order materials for …" grouped by supplier (his defaults) + a notice;
//      an estimate that was already won before is left alone; the PM's phone: the link opens the order sheet (Order), it fits the screen, the
//      draft opens the compose box (not sent)
//   E. a crew member sees no 📦; no pop-ups, no page errors from the patch
// Usage: NODE_PATH=… TMPDIR=/dev/shm node tools/tests/test_MATORDER.mjs <dir with index.html> [screenshot dir]
import { pathToFileURL } from 'url';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const build = process.argv[2], SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_MATORDER.mjs <dir with index.html> [screenshot dir]'); process.exit(2); }
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const shot = async (A, n) => { if (SHOTS) await A.page().screenshot({ path: SHOTS + '/' + n + '.png' }).catch(() => {}); };
ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM', role: 'staff' };
ACCOUNTS['crew@grayco-cs.com'] = { id: 'u-crew', name: 'Carl Crew', role: 'staff' };
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const STUD = '2x4x8 spf stud|ea', DRY = 'drywall sheet 1/2 in 4x8|sheet', MUD = 'joint compound|bucket', SCREW = 'deck screws 5 lb|box';
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true },
    { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', cell: '9015550111', active: true },
    { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', cell: '9015550122', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
    { id: 'u-crew', name: 'Carl Crew', email: 'crew@grayco-cs.com', role: 'Crew', active: true }]);
  cset('vendors', [
    { id: 'VMO1', name: 'Demo Lumber Supply', company: 'Demo Lumber Supply', contact: 'Lou Lumber', email: 'orders@demolumber.test', phone: '901-555-0301', type: 'Supplier', isSupplier: true },
    { id: 'VMO2', name: 'Sample Building Supply', company: 'Sample Building Supply', contact: 'Sam Sample', email: 'sales@samplebuild.test', type: 'Supplier', isSupplier: true },
    { id: 'VMO3', name: 'No Mail Supply', company: 'No Mail Supply', type: 'Supplier', isSupplier: true },
    { id: 'SUBZ', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', email: 'zed@zedd.test', isSub: true, trade: 'Drywall' }]);
  cset('projects', [
    { id: 'P1', name: 'Pat Customer Kitchen', client: 'Pat Customer', address: '123 Demo St, Memphis, TN 38117', pm: 'Demo PM', status: 'Active', autoPO: 'K729', estimateId: 'E1', createdAt: ago(400), updatedAt: ago(30) },
    { id: 'P2', name: 'Lee Client Deck', client: 'Lee Client', address: '9 Elm Ave, Germantown, TN 38138', pm: 'Other PM', status: 'bidding', createdAt: ago(300), updatedAt: ago(30) }]);
  cset('estimates', [
    { id: 'E1', pid: 'P1', name: 'Pat Customer Kitchen', client: 'Pat Customer', status: 'won', winning: true, estimator: 'Demo Estimator', date: '2026-11-20', updatedAt: ago(200), savedAt: ago(200), total: 9800,
      lines: [{ id: 'a1', desc: '2x4x8 SPF stud', qty: 80, unit: 'ea', cost: 3.25, type: 'material', cat: 'Framing' },
        { id: 'a2', desc: '2x4x8 SPF stud', qty: 40, unit: 'ea', cost: 3.5, type: 'material', cat: 'Framing' },
        { id: 'a3', desc: 'Drywall sheet 1/2 in 4x8', qty: 30, unit: 'sheet', cost: 14, type: 'material', cat: 'Drywall' },
        { id: 'a4', desc: 'Frame walls', qty: 24, unit: 'hr', cost: 45, type: 'labor', cat: 'Framing' },
        { id: 'a5', desc: 'Electrical rough-in', qty: 1, unit: 'ls', cost: 2400, type: 'sub', cat: 'Electrical' },
        { id: 'a6', desc: 'Joint compound', qty: 4, unit: 'bucket', cost: 18, type: 'material', cat: 'Drywall' }] },
    { id: 'E2', pid: 'P2', name: 'Lee Client Deck', client: 'Lee Client', status: 'sent', sentOverride: { by: 'Office Demo', at: ago(48), reason: 'Sent by e-mail before the portal' }, estimator: 'Demo Estimator', date: '2026-12-01', updatedAt: ago(48), savedAt: ago(48), total: 6400,
      lines: [{ id: 'b1', desc: '2x4x8 SPF stud', qty: 10, unit: 'ea', cost: 3.4, type: 'material' }, { id: 'b2', desc: 'Deck screws 5 lb', qty: 2, unit: 'box', cost: 39, type: 'material' },
        { id: 'b3', desc: 'Build deck', qty: 30, unit: 'hr', cost: 50, type: 'labor' }] },
    { id: 'E3', pid: 'P2', name: 'Lee Client Deck (option B)', client: 'Lee Client', status: 'sent', estimator: 'Demo Estimator', date: '2026-12-02', updatedAt: ago(40), savedAt: ago(40), total: 7100,
      lines: [{ id: 'c1', desc: '2x4x8 SPF stud', qty: 16, unit: 'ea', cost: 3.4, type: 'material' }, { id: 'c2', desc: 'Build deck', qty: 34, unit: 'hr', cost: 50, type: 'labor' }] }]);
  cset('projectDocs', []); cset('schedule', []);
}
async function boot(who, acct, opt){
  const A = await computer(who, Object.assign({ build, viewport: { width: 1280, height: 900 } }, opt || {}));
  A.acceptConfirm = false;
  const signed = await signIn(A, mail(acct), 20000);
  await waitFor(A, () => !!(window._gcMatOrder && window._crm && (window._crm.estimates || []).length >= 3 && (window._crm.vendors || []).some(v => v && v.id === 'VMO1') && (window._crm.users || []).some(u => u && u.name === 'Demo PM') && window._gcMatOrder.state().loaded), null, 90000);
  ok(signed, who + ': signed in');
  return A;
}
const sendCalls = A => A.fn.filter(f => /send-email|sendmail|gmail-send/i.test(f.name));
const st = A => A.ev(() => JSON.parse(JSON.stringify(window._gcMatOrder.state())));
const sheetText = A => A.ev(() => { const o = document.getElementById('gc-mo'); return o ? o.innerText : ''; });
const sel = k => '#gc-mo .ln[data-k="' + k + '"]';
const OPEN = [];
try {
  world();
  /* ═════ A. the PM, desk ═════ */
  console.log('A. the PM orders the signed estimate\'s materials');
  const PM = await boot('PM', 'u-pm'); OPEN.push(PM);
  const mats = await PM.ev(() => window._gcMatOrder.materials('E1'));
  ok(mats.length === 3 && mats.map(m => m.key).join(',') === [STUD, DRY, MUD].join(','), 'materials only: 3 lines (stud, drywall, joint compound) — labor and the sub left out', mats);
  const stud = mats.find(m => m.key === STUD) || {};
  ok(stud.qty === 120 && stud.unit === 'ea' && stud.price === 3.33, 'duplicates merged: one stud line, qty 80 + 40 = 120 ea, expected price weighted $3.33', stud);
  ok(!JSON.stringify(mats).match(/Frame walls|Electrical rough/), 'no labor / sub line in the material list');
  /* the job's Estimates tab rows (the slot patch ESTPDF paints on every estimate row) */
  await PM.ev(() => { ['E1|P1', 'E2|P2'].forEach(x => { const [e, p] = x.split('|'); const d = document.createElement('div'); d.className = 'gcep-slot'; d.setAttribute('data-est', e); d.setAttribute('data-pid', p); d.id = 'slot-' + e; document.body.appendChild(d); }); });
  const slotBtn = await waitFor(PM, () => !!document.querySelector('#slot-E1 .gc-mo-slot button'), null, 8000);
  ok(slotBtn, '📦 Order materials on the signed estimate\'s row');
  ok(!(await PM.ev(() => !!document.querySelector('#slot-E2 .gc-mo-slot'))), 'no 📦 on an estimate that is not signed / won');
  await PM.page().click('#slot-E1 .gc-mo-slot button');
  await waitFor(PM, () => document.querySelectorAll('#gc-mo .ln').length === 3, null, 10000);
  let txt = await sheetText(PM);
  ok(/Order materials/.test(txt) && /123 Demo St/.test(txt) && /PO K729/.test(txt) && !/Frame walls|Electrical/.test(txt), 'the order sheet: 3 material lines, the job street, PO K729, no labor', txt.slice(0, 400));
  await shot(PM, 'A1_sheet');
  await PM.page().selectOption(sel(STUD) + ' select[data-f="sup"]', 'VMO1');
  await waitFor(PM, k => { const s = window._gcMatOrder.state(); return s.defs['u-pm'] && s.defs['u-pm'].items && s.defs['u-pm'].items['2x4x8 spf stud'] === 'VMO1'; }, null, 8000);
  await PM.page().selectOption('#gc-mo select[data-f="all"]', 'VMO1'); await PM.page().click('#gc-mo [data-a="all"]');
  await PM.page().click(sel(MUD) + ' input[data-f="on"]');
  await PM.page().fill(sel(DRY) + ' input[data-f="qty"]', '32'); await PM.page().dispatchEvent(sel(DRY) + ' input[data-f="qty"]', 'change');
  await PM.page().fill('#gc-mo input[data-f="drop"]', 'Stack it in the garage, call 30 min ahead'); await PM.page().dispatchEvent('#gc-mo input[data-f="drop"]', 'change');
  await PM.page().fill('#gc-mo input[data-f="date"]', '2026-12-15'); await PM.page().dispatchEvent('#gc-mo input[data-f="date"]', 'change');
  await sleep(400);
  let pre = await PM.ev(() => { const p = document.querySelector('#gc-mo .grp[data-g="VMO1"] pre'); return p ? p.textContent : ''; });
  ok(/To: orders@demolumber\.test/.test(pre) && /Subject: Material quote \/ order — 123 Demo St — GrayCo/.test(pre), 'one e-mail for Demo Lumber Supply: To + Subject "Material quote / order — 123 Demo St — GrayCo"', pre.slice(0, 300));
  ok(/2x4x8 SPF stud — 120 ea/.test(pre) && /Drywall sheet 1\/2 in 4x8 — 32 sheet/.test(pre) && !/Joint compound/.test(pre), 'the table: stud 120 ea, drywall 32 sheet (qty edited), the unticked joint compound left out', pre);
  ok(!/\$/.test(pre) && !/Pat Customer|Customer/.test(pre), 'no prices and no customer name in the e-mail', pre);
  ok(/PO: K729/.test(pre) && /Delivery address: 123 Demo St, Memphis, TN 38117/.test(pre) && /Needed by: Tue, Dec 15, 2026/.test(pre) && /Site contact: Demo PM, \(901\) 555-0111/.test(pre) && /Drop-off: Stack it in the garage/.test(pre) && /Could you please send us a quote/.test(pre), 'PO, delivery address, date, site contact (the PM, his phone), drop-off, a polite quote request', pre);
  await PM.page().click('#gc-mo input[data-f="incl"]'); await sleep(300);
  pre = await PM.ev(() => { const p = document.querySelector('#gc-mo .grp[data-g="VMO1"] pre'); return p ? p.textContent : ''; });
  ok(/our expected price \$3\.33 \/ ea/.test(pre) && /\$14\.00 \/ sheet/.test(pre), 'ticked "include our expected price" → our unit prices are in', pre);
  await PM.page().click('#gc-mo input[data-f="incl"]'); await sleep(300);
  /* ✉️ Draft e-mail */
  await PM.page().click('#gc-mo .grp[data-g="VMO1"] [data-a="draft"]');
  const cmp = await waitFor(PM, () => { const o = document.getElementById('_gcComposeOv'); return o ? { to: o.querySelector('._cmTo').value, subj: o.querySelector('._cmSubj').value, body: o.querySelector('._cmBody').value, send: !!o.querySelector('._cmSend') } : null; }, null, 10000);
  ok(cmp && cmp.to === 'orders@demolumber.test' && cmp.subj === 'Material quote / order — 123 Demo St — GrayCo' && /2x4x8 SPF stud — 120 ea/.test(cmp.body) && /PO: K729/.test(cmp.body) && !/\$/.test(cmp.body) && cmp.send, 'the CRM compose box opens filled (To, Subject, materials, PO, no prices) with its own Send button', cmp);
  await shot(PM, 'A2_compose');
  await sleep(2500);
  ok(sendCalls(PM).length === 0, 'NOT sent — nothing goes out until the PM presses Send', sendCalls(PM));
  await PM.ev(() => { const o = document.getElementById('_gcComposeOv'); if (o) o.querySelector('._cmX').click(); });
  const ord = await waitFor(PM, () => { const o = (window._gcMatOrder.state().orders || {}).E1; return o && o.log && o.log.length ? o : null; }, null, 8000);
  ok(ord && /^📦 Materials requested from Demo Lumber Supply on /.test(ord.log[0].text) && ord.log[0].po === 'K729' && ord.log[0].kind === 'quote', 'logged: "Materials requested from Demo Lumber Supply on <date>"', ord && ord.log);
  const jobLog = await waitFor(PM, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && (p.matOrders || []).length ? { m: p.matOrders, a: (p.activity || []).map(x => x.text) } : null; }, null, 8000);
  ok(jobLog && /Materials requested from Demo Lumber Supply/.test(jobLog.m[0].text) && jobLog.a.some(t => /Materials requested from Demo Lumber Supply/.test(t)), 'on the job: matOrders + the job\'s activity', jobLog);
  const cloudOrd = await waitFor(PM, () => true, null, 100).then(() => cget('gc_matorder_orders'));
  ok(cloudOrd && cloudOrd.E1 && cloudOrd.E1.draft && cloudOrd.E1.draft.on[MUD] === false && cloudOrd.E1.draft.qty[DRY] === 32, 'the draft list is kept (unticked line, edited qty) in the company store', cloudOrd && cloudOrd.E1 && cloudOrd.E1.draft);
  const slotLog = await waitFor(PM, () => { const s = document.querySelector('#slot-E1 .gc-mo-slot'); return s && /Materials requested from Demo Lumber Supply/.test(s.textContent); }, null, 6000);
  ok(slotLog, 'the estimate\'s row says "Materials requested from Demo Lumber Supply on …"');
  await PM.ev(() => window._gcMatOrder.close());
  await PM.ev(() => window._gcMatOrder.openOrder('E1'));
  await waitFor(PM, () => document.querySelectorAll('#gc-mo .ln').length === 3, null, 8000);
  const re = await PM.ev(k => ({ mud: document.querySelector('#gc-mo .ln[data-k="' + k[0] + '"] input[data-f="on"]').checked, dry: document.querySelector('#gc-mo .ln[data-k="' + k[1] + '"] input[data-f="qty"]').value, log: /Materials requested from Demo Lumber Supply/.test(document.getElementById('gc-mo').innerText) }), [MUD, DRY]);
  ok(re.mud === false && re.dry === '32' && re.log, 'reopened: the draft list as it was (joint compound unticked, drywall 32) + the job\'s log', re);
  /* ＋ New supplier (UI) on the joint compound line, then the same supplier again (other case) → still one vendor */
  await PM.page().click(sel(MUD) + ' input[data-f="on"]');
  await PM.page().selectOption(sel(MUD) + ' select[data-f="sup"]', '__new');
  await waitFor(PM, k => !!document.querySelector('#gc-mo .ln[data-k="' + k + '"] .new'), MUD, 5000);
  await PM.page().fill(sel(MUD) + ' [data-n="name"]', 'Fresh Mud Supply'); await PM.page().fill(sel(MUD) + ' [data-n="email"]', 'Orders@FreshMud.test'); await PM.page().fill(sel(MUD) + ' [data-n="phone"]', '901-555-0404');
  await PM.page().click(sel(MUD) + ' [data-a="newsave"]');
  const nv = await waitFor(PM, () => { const v = (window._crm.vendors || []).filter(x => (x.email || '').toLowerCase() === 'orders@freshmud.test'); return v.length ? v : null; }, null, 8000);
  ok(nv && nv.length === 1 && nv[0].isSupplier === true && nv[0].company === 'Fresh Mud Supply', '＋ New supplier: "Fresh Mud Supply" is on the Vendors list', nv);
  const mudSup = await waitFor(PM, k => { const s = document.querySelector('#gc-mo .ln[data-k="' + k + '"] select[data-f="sup"]'); return s && s.value && s.value !== '__new' ? s.value : ''; }, MUD, 6000);
  ok(nv && mudSup === nv[0].id, 'the line now uses the new supplier', mudSup);
  await PM.ev(() => window._gcMatOrder.addSupplier({ name: 'fresh mud supply', email: 'orders@freshmud.test' }));
  await PM.ev(() => window._gcMatOrder.addSupplier({ name: 'Fresh Mud Supply ', email: '' }));
  await sleep(800);
  const nv2 = await PM.ev(() => (window._crm.vendors || []).filter(x => /fresh mud/i.test(x.company || x.name) || /freshmud/i.test(x.email || '')).length);
  ok(nv2 === 1, 'the same supplier again (other case / no e-mail) → no duplicate vendor', nv2);
  /* a supplier with no e-mail: Draft is off until the e-mail is saved */
  await PM.page().selectOption(sel(DRY) + ' select[data-f="sup"]', 'VMO3'); await sleep(500);
  const v3 = await PM.ev(() => { const g = document.querySelector('#gc-mo .grp[data-g="VMO3"]'); return g ? { dis: g.querySelector('[data-a="draft"]').disabled, t: g.innerText } : null; });
  ok(v3 && v3.dis && /No e-mail for No Mail Supply/.test(v3.t), 'No Mail Supply: "No e-mail … add it", Draft off', v3);
  await PM.page().fill('#gc-mo .grp[data-g="VMO3"] [data-n="gemail"]', 'desk@nomail.test'); await PM.page().click('#gc-mo .grp[data-g="VMO3"] [data-a="gemail"]');
  const v3b = await waitFor(PM, () => { const v = (window._crm.vendors || []).find(x => x.id === 'VMO3'); const g = document.querySelector('#gc-mo .grp[data-g="VMO3"] [data-a="draft"]'); return v && v.email === 'desk@nomail.test' && g && !g.disabled; }, null, 8000);
  ok(v3b, 'the e-mail saved on the vendor, Draft on', v3b || await PM.ev(() => ({ v: (window._crm.vendors || []).find(x => x.id === 'VMO3'), g: (document.querySelector('#gc-mo .grp[data-g="VMO3"]') || {}).outerHTML, err: (document.querySelector('#gc-mo [data-msg]') || {}).textContent })));
  await PM.ev(() => window._gcMatOrder.close());

  /* ═════ B. the 🧱 material list ═════ */
  console.log('B. the material list, the job\'s documents, the customer proposal');
  await PM.ev(() => window._gcMatOrder.openList('E2'));
  await waitFor(PM, () => document.querySelectorAll('#gc-mo .ln').length === 2, null, 8000);
  txt = await sheetText(PM);
  ok(/Material list/.test(txt) && /Show material list to the customer/.test(txt) && !(await PM.ev(() => document.querySelector('#gc-mo input[data-f="cust"]').checked)), '🧱 Material list: 2 lines from the estimate, "Show material list to the customer" OFF by default');
  await PM.page().fill('#gc-mo [data-x="name"]', 'Joist hanger'); await PM.page().fill('#gc-mo [data-x="qty"]', '12'); await PM.page().fill('#gc-mo [data-x="unit"]', 'ea'); await PM.page().click('#gc-mo [data-a="add"]');
  await waitFor(PM, () => document.querySelectorAll('#gc-mo .ln').length === 3, null, 8000);
  await PM.page().fill(sel(SCREW) + ' input[data-f="notes"]', 'Exterior coated, star drive'); await PM.page().dispatchEvent(sel(SCREW) + ' input[data-f="notes"]', 'change');
  const doc1 = await waitFor(PM, () => { const d = (window._crm.projectDocs || []).filter(x => x.id === 'matlist_E2'); return d.length && /Joist hanger/.test(d[0].scopeText) && /Exterior coated/.test(d[0].scopeText) ? d : null; }, null, 10000);
  ok(doc1 && doc1.length === 1 && doc1[0].pid === 'P2' && /^Material list — Lee Client Deck/.test(doc1[0].name) && doc1[0].hideFromSubs === true && doc1[0].portalShare === false && doc1[0].customerVisible === false && /Deck screws 5 lb — 2 box/.test(doc1[0].scopeText) && /^data:text\/html/.test(doc1[0].data), 'the job\'s documents: "Material list — Lee Client Deck" (staff only: hidden from subs, not in the portal) with every material', doc1 && doc1.map(d => ({ n: d.name, t: d.scopeText, h: d.hideFromSubs, p: d.portalShare })));
  await PM.page().fill('#gc-mo [data-x="name"]', 'Post cap'); await PM.page().fill('#gc-mo [data-x="qty"]', '6'); await PM.page().click('#gc-mo [data-a="add"]');
  const doc2 = await waitFor(PM, () => { const d = (window._crm.projectDocs || []).filter(x => x.id === 'matlist_E2'); return d.length && /Post cap/.test(d[0].scopeText) ? d : null; }, null, 10000);
  ok(doc2 && doc2.length === 1 && /Joist hanger/.test(doc2[0].scopeText), 'a material added → the same document updated (one copy)', doc2 && doc2.length);
  const e2 = await PM.ev(() => JSON.parse(JSON.stringify(window._gcMatOrder.est('E2'))));
  const hasProp = await PM.ev(() => !!(window._gcEstPdf && window._gcEstPdf.proposalHtml));
  ok(hasProp, 'the customer proposal builder is on the page (patch ESTPDF)');
  let prop = await PM.ev(e => window._gcEstPdf.proposalHtml(e), e2);
  ok(typeof prop === 'string' && prop.length > 200 && !/data-gc-matlist/.test(prop), 'toggle OFF → the customer proposal has no material list', (prop || '').length);
  await PM.page().click('#gc-mo input[data-f="cust"]');
  await waitFor(PM, () => { const l = (window._gcMatOrder.state().lists || {}).E2; return l && l.showCustomer === true; }, null, 8000);
  prop = await PM.ev(e => window._gcEstPdf.proposalHtml(e), e2);
  const sec = (/<div data-gc-matlist="1"[\s\S]*?<\/table><\/div>/.exec(prop || '') || [''])[0];
  ok(sec && /Joist hanger/.test(sec) && /Deck screws 5 lb/.test(sec) && />12</.test(sec), 'toggle ON → a "Materials" table (item, qty, unit) on the customer proposal', sec.slice(0, 300));
  ok(sec && !/\$|Exterior coated|Demo Lumber|Supply/.test(sec), '… with no prices, no notes, no suppliers', sec);
  const cl = cget('gc_matorder_lists');
  ok(cl && cl.E2 && cl.E2.showCustomer === true && cl.E2.extra.length === 2, 'the list is in the company store (gc_kv)', cl && cl.E2);
  await PM.page().click('#gc-mo input[data-f="cust"]');
  await waitFor(PM, () => { const l = (window._gcMatOrder.state().lists || {}).E2; return l && l.showCustomer === false; }, null, 8000);
  prop = await PM.ev(e => window._gcEstPdf.proposalHtml(e), e2);
  ok(!/data-gc-matlist/.test(prop || ''), 'toggle back OFF → gone again from the customer proposal');
  await PM.ev(() => window._gcMatOrder.close());

  /* ═════ C. per-PM defaults ═════ */
  console.log('C. every PM has his own supplier defaults');
  const PM2 = await boot('PM2', 'u-pm2'); OPEN.push(PM2);
  await PM2.ev(() => window._gcMatOrder.openOrder('E3'));
  await waitFor(PM2, () => document.querySelectorAll('#gc-mo .ln').length === 1, null, 8000);
  const pre2 = await PM2.ev(k => document.querySelector('#gc-mo .ln[data-k="' + k + '"] select[data-f="sup"]').value, STUD);
  ok(pre2 === '', 'the other PM has no default for the stud yet (Demo PM\'s is not his)', pre2);
  await PM2.page().selectOption(sel(STUD) + ' select[data-f="sup"]', 'VMO2');
  const d2 = await waitFor(PM2, () => { const s = window._gcMatOrder.state(); return s.defs['u-pm2'] && s.defs['u-pm2'].items && s.defs['u-pm2'].items['2x4x8 spf stud']; }, null, 8000);
  ok(d2 === 'VMO2', 'his first pick (Sample Building Supply) is his default', d2);
  await PM2.ev(() => window._gcMatOrder.close());
  const cd1 = cget('gc_matorder_defaults__u-pm'), cd2 = cget('gc_matorder_defaults__u-pm2');
  ok(cd1 && cd1.items['2x4x8 spf stud'] === 'VMO1' && cd2 && cd2.items['2x4x8 spf stud'] === 'VMO2', 'stored per user id: Demo PM → Demo Lumber, Other PM → Sample Building', { cd1, cd2 });
  await PM.ev(() => window._gcMatOrder.load(true));
  await PM.ev(() => window._gcMatOrder.openOrder('E2'));
  await waitFor(PM, () => document.querySelectorAll('#gc-mo .ln').length === 4, null, 8000);
  const p1v = await PM.ev(k => ({ v: document.querySelector('#gc-mo .ln[data-k="' + k + '"] select[data-f="sup"]').value, t: document.querySelector('#gc-mo .ln[data-k="' + k + '"]').innerText }), STUD);
  ok(p1v.v === 'VMO1' && /your usual supplier/.test(p1v.t), 'Demo PM on another estimate: the stud pre-filled with HIS default (Demo Lumber)', p1v);
  await PM.page().selectOption(sel(STUD) + ' select[data-f="sup"]', 'VMO2'); await sleep(1200);
  ok((await st(PM)).defs['u-pm'].items['2x4x8 spf stud'] === 'VMO1', 'a later pick does not change his default');
  await PM.page().click(sel(STUD) + ' [data-a="mydef"]');
  const d1b = await waitFor(PM, () => window._gcMatOrder.state().defs['u-pm'].items['2x4x8 spf stud'] === 'VMO2', null, 8000);
  ok(d1b && cget('gc_matorder_defaults__u-pm').items['2x4x8 spf stud'] === 'VMO2', '⭐ My default → now Sample Building for him (only him)');
  await PM.ev(() => window._gcMatOrder.close());

  /* ═════ D. won → the PM's To-Do, grouped by supplier ═════ */
  console.log('D. the office marks the estimate won → the PM is told what to order');
  const keepPM = { name: PM.name, dialogs: PM.dialogs.slice(), errs: PM.errs.slice() }, keepPM2 = { name: PM2.name, dialogs: PM2.dialogs.slice(), errs: PM2.errs.slice() };
  await PM.close().catch(() => {}); await PM2.close().catch(() => {});   /* fewer browsers at once on a shared machine */
  const OF = await boot('Office', 'u-office'); OPEN.push(OF);
  OF.page().on('crash', () => console.log('  (office page crashed)')); OF.page().on('close', () => console.log('  (office page closed)'));
  await waitFor(OF, () => !!(window._gcMatOrder.state().orders || {})._since, null, 30000);
  ok(!!cget('gc_matorder_orders')._since, 'the start line is set (estimates already won before are left alone)');
  ok(await OF.ev(() => !!(window._gcMarkEstimateWinner && window._gcMarkEstimateWinner.__gcMatOrder)), 'the 🏆 winner button is watched (a win there tells the PM at once)');
  /* E2 is signed: the estimate record turns won (as the portal signature / the 🏆 button record it in the CRM's estimates) */
  await OF.ev(() => { window._gcSetEstimates(prev => (prev || []).map(e => e && e.id === 'E2' ? Object.assign({}, e, { status: 'won', winning: true, wonAt: new Date().toISOString(), updatedAt: new Date().toISOString() }) : e)); return 1; });
  ok(await waitFor(OF, () => window._gcMatOrder.isSigned(window._gcMatOrder.est('E2')), null, 10000), 'E2 is won on the office computer');
  const task = await waitFor(OF, () => { let l = []; try { l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); } catch (e) {} return l.find(t => t.id === 'MATORDER_E2') || null; }, null, 20000);
  ok(task && task.label === '📦 Order materials for Lee Client Deck' && task.assignedTo === 'Other PM' && task.link === '#matorder=E2' && task.done === false, 'the job\'s PM (Other PM) gets the To-Do "📦 Order materials for Lee Client Deck"', task);
  const g = task ? task.groups : [];
  ok(g.length === 2 && g[0].supplier === 'Sample Building Supply' && g[0].email === 'sales@samplebuild.test' && g[0].items.join('|') === '2x4x8 SPF stud ×10 ea' && g[1].supplier === 'No supplier yet' && /Deck screws 5 lb ×2 box/.test(g[1].items.join('|')) && /Joist hanger ×12 ea/.test(g[1].items.join('|')),
    'grouped by supplier with HIS defaults: Sample Building Supply (stud) · No supplier yet (screws, joist hangers, post caps)', g);
  ok(task && /Sample Building Supply: 2x4x8 SPF stud ×10 ea/.test(task.note), 'the To-Do lists what to order', task && task.note);
  const notifyCall = await waitFor(OF, () => true, null, 1500).then(() => OF.fn.filter(f => f.body && f.body.op === 'notify' && /Order materials for Lee Client Deck/.test(f.body.title || '')));
  ok(notifyCall.length === 1 && JSON.stringify(notifyCall[0].body.to) === '"Other PM"' && notifyCall[0].body.link === '#matorder=E2', 'a notice to the PM\'s phone (the CRM\'s own notify)', notifyCall.map(f => f.body));
  /* TIMING: the store's cloud save is debounced — wait (up to 15 s) for notifiedAt to reach the cloud instead of a fixed 1.5 s */
  let co = null; for (const t0 = Date.now(); Date.now() - t0 < 15000; await sleep(300)) { co = cget('gc_matorder_orders'); if (co && co.E2 && co.E2.notifiedAt) break; }
  ok(co && co.E2 && co.E2.notifiedAt && co.E2.notifiedTo === 'Other PM', 'the store remembers it was told (once)', co && co.E2);
  await OF.ev(() => window._gcMatOrder.onWin('E2')); await sleep(1500);
  const tasks2 = await OF.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => /^MATORDER_/.test(t.id)).map(t => t.id));
  ok(tasks2.join(',') === 'MATORDER_E2', 'told once: no second To-Do; the estimate won BEFORE (E1) is left alone', tasks2);
  ok(sendCalls(OF).length === 0, 'nothing e-mailed to a supplier by the win');
  const keepOF = { name: OF.name, dialogs: OF.dialogs.slice(), errs: OF.errs.slice() }; await OF.close().catch(() => {});
  /* the PM's phone: the link from the notice */
  const PH = await computer('PM2 phone', { build, mobile: true }); OPEN.push(PH); PH.acceptConfirm = false;
  ok(await signIn(PH, 'pm2@grayco-cs.com', 20000), 'PM2 phone: signed in');
  await waitFor(PH, () => !!(window._gcMatOrder && (window._crm.estimates || []).length >= 3 && (window._crm.vendors || []).some(v => v && v.id === 'VMO1') && window._gcMatOrder.state().loaded), null, 90000);
  await PH.ev(() => { location.hash = '#matorder=E2'; });
  const phs = await waitFor(PH, () => { const o = document.getElementById('gc-mo'); return o && o.querySelectorAll('.ln').length === 4 ? { w: document.documentElement.scrollWidth, iw: innerWidth, bw: o.querySelector('.bx').getBoundingClientRect().width, order: o.querySelector('input[name="gcmo-k"][value="order"]').checked, stud: o.querySelector('.ln select[data-f="sup"]').value } : null; }, null, 15000);
  ok(phs && phs.order && phs.w <= phs.iw + 1 && phs.bw <= phs.iw, 'phone: the link opens the order sheet (Place an order), it fits the screen (no sideways scroll)', phs || await PH.ev(() => ({ keys: Array.from(document.querySelectorAll('#gc-mo .ln')).map(l => l.getAttribute('data-k')), lists: window._gcMatOrder.state().lists.E2 })));
  const boxes = await PH.ev(() => Array.from(document.querySelectorAll('#gc-mo input[type=checkbox],#gc-mo input[type=radio]')).map(b => { const r = b.getBoundingClientRect(); return r.width >= 16 && r.height >= 16 && getComputedStyle(b).opacity !== '0'; }));
  ok(boxes.length >= 6 && boxes.every(Boolean), 'phone: every tick box / choice is visible (the field app\'s styles do not hide them)', boxes);
  ok(phs && phs.stud === 'VMO2', 'phone: his default supplier is pre-filled', phs);
  await shot(PH, 'D1_phone_sheet');
  const tap = await PH.ev(() => { const b = document.querySelector('#gc-mo .grp[data-g="VMO2"] [data-a="draft"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, r: r.right, iw: innerWidth }; });
  ok(tap && tap.h >= 40 && tap.r <= tap.iw, 'phone: the Draft e-mail button is a full-size tap target on the screen', tap);
  await PH.page().click('#gc-mo .grp[data-g="VMO2"] [data-a="draft"]');
  const cmp2 = await waitFor(PH, () => { const o = document.getElementById('_gcComposeOv'); return o ? { to: o.querySelector('._cmTo').value, subj: o.querySelector('._cmSubj').value, body: o.querySelector('._cmBody').value } : null; }, null, 10000);
  ok(cmp2 && cmp2.to === 'sales@samplebuild.test' && cmp2.subj === 'Material quote / order — 9 Elm Ave — GrayCo' && /Please place this order/.test(cmp2.body) && /2x4x8 SPF stud — 10 ea/.test(cmp2.body) && !/Deck screws/.test(cmp2.body) && !/Lee Client/.test(cmp2.body), 'phone: the compose box for Sample Building Supply (an order; only HIS materials; no customer name)', cmp2);
  const po2 = /PO: ([A-Z]{1,2}\d{3,4})/.exec((cmp2 && cmp2.body) || '');
  const p2 = await waitFor(PH, () => { const p = (window._crm.projects || []).find(x => x.id === 'P2'); return p && p.autoPO ? p.autoPO : ''; }, null, 8000);
  ok(po2 && p2 === po2[1], 'the job\'s PO (made the CRM\'s own way — letter + 3 digits — when it had none) is in the e-mail', { po2: po2 && po2[1], p2 });
  await shot(PH, 'D2_phone_compose');
  await sleep(2000);
  ok(sendCalls(PH).length === 0, 'phone: NOT sent until he presses Send', sendCalls(PH));

  /* ═════ E. roles, pop-ups, errors ═════ */
  console.log('E. roles, no pop-ups, no errors');
  const keepPH = { name: PH.name, dialogs: PH.dialogs.slice(), errs: PH.errs.slice() }; await PH.close().catch(() => {});
  const CR = await computer('Crew', { build }); OPEN.push(CR); CR.acceptConfirm = false;
  await signIn(CR, 'crew@grayco-cs.com', 20000);
  await waitFor(CR, () => !!(window._gcMatOrder && (window._crm.estimates || []).length >= 3 && (window._crm.users || []).some(u => u && u.name === 'Carl Crew')), null, 90000);
  await CR.ev(() => { const d = document.createElement('div'); d.className = 'gcep-slot'; d.setAttribute('data-est', 'E1'); d.setAttribute('data-pid', 'P1'); d.id = 'slot-E1'; document.body.appendChild(d); });
  await sleep(3500);
  ok(!(await CR.ev(() => window._gcMatOrder.canUse())) && !(await CR.ev(() => !!document.querySelector('#slot-E1 .gc-mo-slot'))), 'a crew member: no 📦 Order materials (by role)');
  for (const A of [keepPM, keepPM2, keepOF, keepPH, CR]) {
    ok(!A.dialogs.length, A.name + ': no pop-ups', A.dialogs);
    const mine = A.errs.filter(e => /matorder|_gcMatOrder|gc-mo\b/i.test(e));
    ok(!mine.length, A.name + ': no page errors from the patch', mine);
  }
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
try { await (OPEN[0] && OPEN[0].b && OPEN[0].b.close()); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
