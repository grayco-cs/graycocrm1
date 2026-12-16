// test_FIELDPASTE.mjs <dir with index.html> — patch FIELDPASTE (owner 12/4). Offline harness, made-up people / numbers / addresses.
//   A. node: the phone reader (name / phone / e-mail / address / type / scope from a pasted text); the signed-paper reader (signed vs a
//      blank template); the anchors are in index.html.
//   B. a PM on an iPhone: GrayCo Field home → 📐 New estimate → 📋 Paste their text → 🔎 Read it → the boxes filled → 💾 Save → a bidding job + the estimate (patch FIELDSIMPLE)
//      with the text as its first note, the scope in the job and in the estimate's notes; a second text with the same phone → "➕ Add to
//      <job>" is offered → the text goes on that job (no second job).
//   C. long-press Copy / Paste: boxes and note text are selectable; a page handler cannot cancel the long-press menu on a box.
//   D. residential: an empty job address takes the customer's address (auto, editable), an empty customer address takes the job's; a typed
//      address is kept; commercial keeps its own.
//   E. the owner's screen (a residential job, BID / ESTIMATE $15,800, "No contract yet"): a photo of the SIGNED contract uploaded from
//      GrayCo Field → stored as a contract in Files & Docs, CONTRACT $15,800, the job active, the setup reminder no longer says contract
//      value, the start date written on it offered; 📄 Paperwork makes every paper (no "could not be made on this computer").
//   F. an UNSIGNED estimate upload stays an estimate (no contract, the stage unchanged) and its file is in Files & Docs.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');

console.log('A. node');
const m = T.match(/<script id="gc-patch-fieldpaste">([\s\S]*?)<\/script>/);
ok(!!m, 'the FIELDPASTE script is in index.html');
let FP = null, SP = null;
if (m) {
  const el = () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){}, querySelector: () => null, querySelectorAll: () => [] });
  const W = { document: { readyState: 'complete', getElementById: () => null, createElement: el, head: el(), documentElement: el(), body: el(), addEventListener(){} }, setTimeout: () => 0, console: { log(){}, warn(){} }, _crm: { projects: [], leads: [], customers: [] }, Event: function(){}, localStorage: { getItem: () => null } };
  W.Event.prototype = { preventDefault(){} };
  vm.createContext(W); vm.runInContext('(function(window){' + m[1] + '})(this)', W);
  FP = W._gcFieldPaste; SP = W._gcSignedPaper;
}
if (FP) {
  const r1 = FP.read('Hi this is Sample Person. My kitchen needs a full remodel — new cabinets, counters and tile floor. 1234 Demo Oak Dr, Memphis, TN 38117. Call me at 901-555-0142 or sample.person@example.com');
  ok(r1.name === 'Sample Person' && r1.phone === '(901) 555-0142' && r1.email === 'sample.person@example.com' && /^1234 Demo Oak Dr, Memphis, TN 38117$/.test(r1.address) && r1.type === 'Residential Reno', 'a text → name, phone, e-mail, address, Residential Reno', r1);
  ok(/kitchen needs a full remodel/i.test(r1.scope) && !/555-0142|example\.com|1234 Demo/.test(r1.scope), 'the scope is what they want, without the contact details', r1.scope);
  const r2 = FP.read('Name: sample owner\nPhone: (901) 555 0177\nAddress: 77 Demo Cv, Bartlett TN\nRoof is leaking after the storm, shingles missing');
  ok(r2.name === 'Sample Owner' && r2.phone === '(901) 555-0177' && /^77 Demo Cv/.test(r2.address) && /Storm|Roof/.test(r2.type), 'labelled lines → name, phone, address; a storm / roof type', r2);
  ok(FP.read('Warehouse tenant build-out, bid due Friday, plans attached').type === 'Commercial', 'a commercial text → Commercial');
  ok(!FP.read('call GrayCo at (901) 585-0944').phone, 'GrayCo\'s own number is not taken as the customer\'s');
}
if (SP) {
  const C = SP.check;
  ok(C('PROPOSAL\nTotal $15,800.00\nCustomer Signature: ____________ Date: ________').signed === false, 'a blank signature line is NOT signed');
  ok(C('Contract total $15,800\nSigned by: Sample Customer\nDate signed: 12/03/2026').signed === true, '"Signed by: <name>" + a signed date → signed');
  ok(C('DocuSign Envelope ID: 1234-ABCD\nTotal $9,000').signed === true, 'DocuSign → signed');
  ok(C('Total $9,000\n[SIGNED]').signed === true && C('Total $9,000\n[NOT SIGNED]').signed === false, 'the picture reader\'s [SIGNED] / [NOT SIGNED] line');
  ok(C('Accepted by: Customer ________').signed === false, '"Accepted by: Customer ____" (a template word) is not a signature');
  ok(C('Total $5,000', { signed: true }).signed === true, 'the uploader picked ✍️ Signed contract → signed');
  ok(C('Work to start on 12/15/2026. Signed by: Sample Customer').start === '2026-12-15', 'the start date written on it', C('Work to start on 12/15/2026. Signed by: Sample Customer'));
}
ok(!T.includes("['paste', '📋', 'Paste a text → new job'") && !/est:\s*\['pastejob'/.test(T) && T.includes("data-e=\"signed\""), 'no 📋 Paste a text Home button (OWN1209 12/9: it lives in the estimate builder) and ✍️ Signed contract is in');
ok(T.includes("make: function(){ return libDoc('gcb_change_order')(e, p); }"), '📄 Paperwork\'s Change Order form is made with its job');

/* ── B–F: the CRM ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const byName = n => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === n);
const PM = byName('Demo PM'), OWNER = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[OWNER].name, email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
H.cset('customers', [{ id: 'CUS1', name: 'Sample Addr Customer', phone: '9015550300', address: '300 Demo Ln, Memphis, TN 38104' }, { id: 'CUS2', name: 'Sample NoAddr Customer', phone: '9015550301', address: '' },
  { id: 'CUS3', name: 'Sample Typed Customer', address: '9 Mailing Rd, Memphis, TN' }]);
const NOW = new Date().toISOString();
H.cset('projects', [
  { id: 'PEXIST', autoPO: 'R100', name: 'Existing Bath', client: 'Sample Existing', clientPhone: '901-555-0199', address: '55 Demo Pl, Memphis, TN', type: 'Residential Reno', pm: 'Demo PM', status: 'active', contract: 12000, createdAt: ago(30), created: ago(30).slice(0, 10) },
  { id: 'PROTH', autoPO: 'R101', name: 'Sample Reno Job', client: 'Sample Customer', address: '12 Demo St, Memphis, TN 38104', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', contract: 0, estValue: 15800, createdAt: ago(50), created: ago(50).slice(0, 10) },
  { id: 'PUNS', autoPO: 'R102', name: 'Sample Unsigned Job', client: 'Sample Unsigned', address: '14 Demo St, Memphis, TN 38104', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', contract: 0, createdAt: ago(50), created: ago(50).slice(0, 10) },
  { id: 'PA1', name: 'Addr from customer', client: 'Sample Addr Customer', customerId: 'CUS1', address: '', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', createdAt: NOW, created: NOW.slice(0, 10) },
  { id: 'PA2', name: 'Addr to customer', client: 'Sample NoAddr Customer', customerId: 'CUS2', address: '400 Demo Way, Memphis, TN', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', createdAt: NOW, created: NOW.slice(0, 10) },
  { id: 'PA3', name: 'Typed both', client: 'Sample Typed Customer', customerId: 'CUS3', address: '500 Demo Job St, Memphis, TN', type: 'Residential Reno', pm: 'Demo PM', status: 'bidding', createdAt: NOW, created: NOW.slice(0, 10) },
  { id: 'PA4', name: 'Office build-out', client: 'Sample Addr Customer', customerId: 'CUS1', address: '', type: 'Commercial TI', pm: 'Demo PM', status: 'bidding', createdAt: NOW, created: NOW.slice(0, 10) }]);
H.cset('estimates', [{ id: 'EST1580', pid: 'PROTH', name: 'Sample Reno Job', lines: [{ desc: 'Kitchen remodel', qty: 1, charge: 15800 }], totalCharge: 15800, status: 'sent', createdAt: ago(5), savedAt: ago(5), by: 'Demo PM', estimator: 'Demo PM', date: ago(5).slice(0, 10) }]);
H.cset('leads', []);
H.onFn('claude-proxy', ({ body }) => { const img = JSON.stringify(body || {}).includes('"type":"image"'); return { content: [{ type: 'text', text: img ? 'GRAYCO CONSTRUCTION SERVICES\nCONTRACT / PROPOSAL\nCustomer: Sample Customer\n12 Demo St, Memphis, TN 38104\nKitchen remodel\nTotal $15,800.00\nCustomer Signature: Sample Customer   Date: 12/03/2026\nStart date: 12/15/2026\n[SIGNED]' : '{}' }] }; });
H.onFn('voice-intake', () => ({ ok: true, actions: [] }));
const IPHONE = () => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone estimate door; this suite keeps checking PHONEEST's sheet / the phone builder behind QUICKEST's kill switch (test_QUICKEST covers the quick form) */ try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const c = await H.computer('PM', { build, mobile: true, init: IPHONE });
await H.signIn(c, PM, 9000);
await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 45000);
await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 6 && !!window._gcFieldPaste, null, 30000);
await sleep(2500);
const p = c.page();
const job = id => c.ev(i => (window._crm.projects || []).find(x => String(x.id) === i) || null, id);

console.log('B. 📐 New estimate → 📋 Paste their text → a new job (a PM on an iPhone; patch FIELDSIMPLE moved the paste box here)');
await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fh-sheet,._gcSheetOv,#_gcJobDash').forEach(o => o.remove()); });
const tile = await H.waitFor(c, () => { const b = document.querySelector('#_gcJobPick [data-fs-main] [data-gcne]'); return b && b.getClientRects().length ? b.textContent : null; }, null, 15000);
ok(/New estimate/.test(tile || ''), 'the 📐 New estimate button is on the PM\'s Field home', tile);
ok(await c.ev(() => !document.querySelector('#_gcJobPick [data-pmf-a="paste"]') && ![...document.querySelectorAll('#_gcJobPick button')].some(b => b.offsetParent && /Paste a text/.test(b.textContent))), 'no 📋 Paste a text button anywhere on the PM\'s Home');
let box = null, why = null;
for (let k = 0; k < 3 && !box; k++) {   /* the Home can redraw under the tap while the app is still opening */
  await p.locator('#_gcJobPick [data-fs-main] [data-gcne]').first().evaluate(e => e.click());
  box = await H.waitFor(c, () => !!document.querySelector('#gc-phest [data-fs-n="text"]'), null, 5000);
  if (!box) why = await c.ev(() => ({ phest: !!document.getElementById('gc-phest'), job: !!document.querySelector('#gc-phest [data-pe-f="job"]'), sheets: [...document.querySelectorAll('.gc-ra-sheet,.gc-fs-sheet,.gcfd-ov,[role=dialog]')].map(x => x.id || x.className).slice(0, 5), want: window._gcPhoneEst && window._gcPhoneEst.state().want }));
}
if (why) console.log('    (retried the tap: ' + JSON.stringify(why) + ')');
ok(!!box, 'it opens the phone estimate with 📋 Paste their text and 🖼 Add a screenshot', await c.ev(() => !!document.querySelector('#gc-phest [data-fs-n="shot"]')));
const TXT = 'Hi this is Sample Paster. Want a quote to redo our hall bathroom — new tub, tile and vanity. 88 Demo Elm Rd, Germantown, TN 38138. Text me 901-555-0123, sample.paster@example.com';
await p.fill('#gc-phest textarea[data-fs-n="text"]', TXT);
await p.locator('#gc-phest [data-fs-n="read"]').click(); await sleep(1500);
const F = await c.ev(() => { const g = k => { const e = document.querySelector('#gc-phest [data-fs-n="' + k + '"]'); return e ? e.value : null; }; return { name: g('name'), phone: g('phone'), email: g('email'), address: g('address'), scope: (document.querySelector('#gc-phest [data-pe-f="scope"]') || {}).value }; });
ok(F.name === 'Sample Paster' && F.phone === '(901) 555-0123' && F.email === 'sample.paster@example.com' && /^88 Demo Elm Rd/.test(F.address) && /bathroom/.test(F.scope), 'Read it fills the customer\'s boxes and the scope', F);
await c.ev(() => { const r = document.querySelector('#gc-phest [data-pe-r="desc"]'); r.value = 'Hall bath remodel'; const a = document.querySelector('#gc-phest [data-pe-r="amt"]'); a.value = '9500'; a.dispatchEvent(new Event('input', { bubbles: true })); });
await p.locator('#gc-phest [data-pe="save"]').click();
const made = await H.waitFor(c, () => { const st = document.querySelector('#gc-phest [data-fs-nst]'); return st && /✓/.test(st.textContent) ? st.textContent : null; }, null, 12000);
ok(!!made, '💾 Save draft → the job is made first', made);
await sleep(1500);
const NJ = await c.ev(() => (window._crm.projects || []).find(x => x.pastedText && /Sample Paster/.test(x.client || '')) || null);
ok(!!NJ && /bidding/i.test(NJ.status) && /^88 Demo Elm Rd/.test(NJ.address) && NJ.clientPhone === '(901) 555-0123', 'a bidding job with the customer\'s details', NJ && { status: NJ.status, address: NJ.address, log: (NJ.statusLog || []).slice(-3) });
ok(!!NJ && String(NJ.notes || '').indexOf(TXT) >= 0 && /📋 From a text/.test(NJ.notes || ''), 'the pasted text is its first note', NJ && String(NJ.notes || '(no note)').slice(0, 80));
const EST = await c.ev(id => (window._gcEstimatesState || window._crm.estimates || []).find(e => e.pid === id) || null, NJ ? NJ.id : '');
ok(!!EST && EST.totalCharge === 9500 && EST.estinHold === true, 'the estimate draft is saved on that job', EST && { t: EST.totalCharge, h: EST.estinHold });
await c.ev(() => window._gcPhoneEst && window._gcPhoneEst.close());
ok(!!NJ && /bathroom/.test(NJ.scope || ''), 'the scope words are the job\'s scope', NJ && NJ.scope);
const meas = await c.ev(id => { try { return window._gcMeasure.get({ jobId: id }).notes; } catch (e) { return 'ERR ' + e.message; } }, NJ ? NJ.id : '');
ok(/bathroom/.test(meas || ''), 'and the estimate\'s 📏 notes (✨ Draft estimate starts with them)', meas);
ok(!!NJ && NJ.billingSame === true && NJ.billingSameAuto === true, 'residential: billing = the job address, marked auto', NJ && { b: NJ.billingSame, a: NJ.billingSameAuto });
/* the same phone again → offers the existing job */
await c.ev(() => window._gcFieldPaste.open('Sample Paster again — also want the closet painted. 901-555-0123'));
await sleep(1500);
const dup = await c.ev(() => { const b = document.querySelector('#gcfpaste [data-fp-a="addto"]'); return b ? b.textContent : null; });
ok(/Add to/.test(dup || '') && /Sample Paster/.test(dup || ''), 'a text with the same phone → "➕ Add to <the job>" is offered', dup);
const n0 = await c.ev(() => (window._crm.projects || []).length);
await p.locator('#gcfpaste [data-fp-a="addto"]').first().click(); await sleep(1500);
const NJ2 = await job(NJ ? NJ.id : '');
ok(NJ2 && /closet painted/.test(NJ2.notes) && (await c.ev(() => (window._crm.projects || []).length)) === n0, 'Add to → the text is a note on that job, no second job', NJ2 && NJ2.notes.slice(-80));
const mt = await c.ev(() => window._gcFieldPaste.matches({ phone: '(901) 555-0199' }).map(x => x.kind + ':' + x.id));
ok(mt[0] === 'job:PEXIST', 'the duplicate finder matches an older job by phone', mt);
await c.ev(() => window._gcFieldPaste.close());

console.log('C. long-press Copy / Paste');
const sel = await c.ev(() => {
  const o = window._gcFieldPaste.open('Selectable text'); const ta = o.querySelector('textarea');
  const inp = document.createElement('input'); inp.id = 'fp-inp'; document.body.appendChild(inp);
  const nt = document.createElement('div'); nt.className = 'note'; nt.textContent = 'Call 901-555-0110 at 12 Demo St'; document.body.appendChild(nt);
  const bad = e => e.preventDefault(); document.addEventListener('contextmenu', bad, true); document.addEventListener('selectstart', bad, true);
  const cm = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); inp.dispatchEvent(cm);
  const ss = new Event('selectstart', { bubbles: true, cancelable: true }); ta.dispatchEvent(ss);
  let tsPrevented = null; try { const t = new Touch({ identifier: 1, target: inp, clientX: 5, clientY: 5 }); const te = new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }); inp.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); inp.dispatchEvent(te); tsPrevented = te.defaultPrevented; } catch (e) { tsPrevented = 'n/a ' + e.message; }
  const btn = document.querySelector('#gcfpaste button');
  const us = el => getComputedStyle(el).userSelect || getComputedStyle(el).webkitUserSelect;
  const r = { inp: us(inp), ta: us(ta), note: us(nt), btn: us(btn), cm: cm.defaultPrevented, ss: ss.defaultPrevented, ts: tsPrevented };
  document.removeEventListener('contextmenu', bad, true); document.removeEventListener('selectstart', bad, true); inp.remove(); nt.remove(); window._gcFieldPaste.close();
  return r;
});
ok(sel.inp === 'text' && sel.ta === 'text', 'inputs and text boxes are selectable', sel);
ok(sel.note !== 'none', 'note text is selectable', sel.note);
ok(sel.btn === 'none', 'buttons stay unselectable', sel.btn);
ok(sel.cm === false && sel.ss === false, 'a page handler cannot cancel the long-press menu / selection on a box', sel);
ok(sel.ts === false || /^n\/a/.test(String(sel.ts)), 'nor the touch that starts the long-press', sel.ts);
const cmJs = (T.match(/addEventListener\(['"]contextmenu['"]/g) || []).length;
ok(cmJs === 0, 'no page-wide contextmenu handler in the CRM', cmJs);

console.log('D. residential: the customer address and the job address the same');
await c.ev(() => window._gcAddrSame.run());
/* the customer list can load after the first fill (patch FIELDPASTE fills it again 4 s later): wait for it, up to 9 s */
await H.waitFor(c, () => { const x = (window._crm.customers || []).find(y => y.id === 'CUS2'); return !!(x && x.address); }, null, 9000); await sleep(500);
const A1 = await job('PA1'), A3 = await job('PA3'), A4 = await job('PA4');
const cus = await c.ev(() => (window._crm.customers || []).map(x => ({ id: x.id, address: x.address, auto: x.addressAuto })));
ok(A1 && A1.address === '300 Demo Ln, Memphis, TN 38104' && A1.addressAuto === 'customer', 'an empty job address takes the customer\'s address (marked auto)', A1 && { a: A1.address, auto: A1.addressAuto });
ok((cus.find(x => x.id === 'CUS2') || {}).address === '400 Demo Way, Memphis, TN' && (cus.find(x => x.id === 'CUS2') || {}).auto === 'job', 'an empty customer address takes the job address (marked auto)', cus);
ok(A3 && A3.address === '500 Demo Job St, Memphis, TN' && (cus.find(x => x.id === 'CUS3') || {}).address === '9 Mailing Rd, Memphis, TN' && A3.billingSame == null, 'typed addresses that differ are both kept', A3 && { a: A3.address, b: A3.billingSame });
ok(A4 && !A4.address && !A4.addrSameAt, 'a commercial job keeps its own (empty) address', A4 && A4.address);
await c.ev(() => window._gcxPatchJob('PA1', { address: '301 Other Rd, Memphis, TN' }, 'typed')); await sleep(800); await c.ev(() => window._gcAddrSame.run()); await sleep(800);
ok((await job('PA1')).address === '301 Other Rd, Memphis, TN', 'a typed change of the auto address stays', (await job('PA1')).address);

console.log('E. the owner\'s screen: a SIGNED contract photo uploaded on a job with BID $15,800 and no contract');
const pre = await job('PROTH');
ok(pre && !(pre.contract > 0) && /bidding|estimating/i.test(pre.status), 'before: no contract, bidding / estimating', pre && { c: pre.contract, s: pre.status });
const up = await c.ev(async () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  const f = new File([bytes], 'image.jpg', { type: 'image/jpeg' });
  return await window._gcEstimateIntake.upload(f, { pid: 'PROTH', jobId: 'PROTH' });
});
ok(up && up.ok && up.signed === true, 'the upload reads as signed (the photo reader saw a signature)', up);
ok(up && up.start === '2026-12-15', 'the start date on the contract is read', up && up.start);
const after = await H.waitFor(c, () => { const q = (window._crm.projects || []).find(x => x.id === 'PROTH'); return q && q.contract > 0 ? q : null; }, null, 20000);
ok(after && after.contract === 15800, 'CONTRACT = $15,800 (from the signed contract)', after && after.contract);
/* patch NOAUTOACTIVE (owner 12/14): Active only from a real schedule entry or progress > 0 — a signed contract makes the job Approved */
ok(after && /^approved$/i.test(after.status), 'the job is Approved (NOAUTOACTIVE: Active only once work is scheduled)', after && { status: after.status, log: (after.statusLog || []).slice(-3) });
ok(after && (after.contractLog || []).some(x => x.how === 'signed'), 'logged (admin ↩ Undo)', after && (after.contractLog || []).map(x => x.how));
await sleep(1500);
const after2 = await job('PROTH');
ok(after2 && after2.startDateOffer && after2.startDateOffer.date === '2026-12-15' && !after2.startDate, 'the start date is offered, not set', after2 && after2.startDateOffer);
const docsOf = pid => c.ev(async i => { const a = (await window.idbGet('projectDocs')) || []; const b = (window._crm.projectDocs || []); return (a.length >= b.length ? a : b).filter(d => String(d.pid) === i).map(d => ({ id: d.id, cat: d.cat, signed: !!d.signed, name: d.name })); }, pid);
const docsP = await docsOf('PROTH');
ok(docsP.some(d => d.cat === 'Contracts' && d.signed === true && /^Signed contract/.test(d.name)), 'Files & Docs counts it: a "Signed contract" paper on the job', docsP);
const remind = (() => { const blk = T.match(/var missingSetup = \[\];([\s\S]*?)if\(missingSetup\.length > 0\)/); if (!blk || !after2) return null; const ms = []; new Function('p', 'missingSetup', blk[1])(Object.assign({}, after2, { status: 'approved' }), ms); return ms.join(', '); })();
ok(remind != null && !/contract value/.test(remind) && /start date/.test(remind) && /2026-12-15/.test(remind), 'the setup reminder no longer says contract value (start date only, naming the contract\'s date)', remind);
const ests = await c.ev(() => (window._gcEstimatesState || window._crm.estimates || []).filter(e => e.pid === 'PROTH').map(e => ({ id: e.id, status: e.status, via: e.signedVia })));
ok(ests.some(e => e.status === 'signed' && e.via === 'upload'), 'the uploaded paper is a signed estimate (never a proposal to sign)', ests);
const pp = await c.ev(async () => { const F = window._gcEstFlow; if (!F || !F.packet) return null; const k = F.packet('PROTH'); if (!k) return 'no packet'; const o = {}; for (const d of k.docs) o[d.id] = (await F.make('PROTH', d.id)).length; return o; });
ok(pp && typeof pp === 'object' && Object.keys(pp).length && Object.values(pp).every(n => n > 0), '📄 Paperwork: every paper is made (no "could not be made on this computer")', pp);

console.log('F. an UNSIGNED estimate upload stays an estimate');
const up2 = await c.ev(async () => { const f = new File(['GrayCo proposal\nKitchen cabinets 1 $6,500.00\nTotal $6,500.00\nCustomer Signature: ______________ Date: ________'], 'proposal.txt', { type: 'text/plain' }); return await window._gcEstimateIntake.upload(f, { pid: 'PUNS', jobId: 'PUNS' }); });
ok(up2 && up2.ok && !up2.signed, 'not signed → an estimate', up2);
await sleep(5000);
const U = await job('PUNS');
ok(U && !(U.contract > 0) && /^(bidding|estimating)$/i.test(U.status), 'no contract, still a bidding / estimating job', U && { c: U.contract, s: U.status, e: U.estValue });
const docsU = await docsOf('PUNS');
ok(docsU.length >= 1 && docsU.every(d => !d.signed), 'its file is in Files & Docs, not as signed', docsU);

ok(c.dialogs.length === 0, 'no blocking pop-ups', c.dialogs);
ok(!c.errs.length, 'no page errors', c.errs.slice(0, 4));
console.log(`\nFIELDPASTE ${pass}/${pass + fail}`);
await c.close().catch(() => {});
process.exit(fail ? 1 : 0);
