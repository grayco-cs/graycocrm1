// test_ESTANY.mjs <build-dir> — patch ESTANY (owner 12/14, admin on an iPhone): no 📤 Send estimate tile on Home; 📐 New estimate takes
// ANY estimate (pasted phone notes, a text-message screenshot, a PDF) and makes a DRAFT in GrayCo's own template — never an invented price
// (labor with no known price = "Sub needed"); ⭐ Save as a template. Offline harness, made-up people / jobs / numbers; the server reader
// (estimate-read) is stubbed; nothing leaves this computer and nothing is sent to a customer.
//   1. the admin's iPhone Home: no "📤 Send estimate" tile (he runs a job, which used to add it); 📐 New estimate is there; sending is
//      still inside the estimate (the form's 📤 Send for approval, _gcEstPdf.openSend kept)
//   2. (a) pasted phone notes, the server reader down → laid out on the phone: the customer, the address, trades / rooms; the matching
//      job suggested (one tap); a price-list line priced from the Rate Book × the stated quantity (staff note), labor = 🔧 Sub needed,
//      the rest ❓ Needs a price; every price box EMPTY; their total = reference only; the paper has no "Sub needed" / their number
//   3. 💾 Save → a held draft estimate on the job with the staff notes kept (quick.review, line notes); nothing sent
//   4. (b) a made-up text-message screenshot → the server reader gets a JPEG; their material price → known; their labor price → "their
//      number" + Sub needed; a trade whose every line is known → "Use $X" (one tap fills its price)
//   5. (b2) a made-up PDF → its words (or the file) go to the reader → a draft
//   6. ⭐ Save as a template → in the template list (quantities as "__", never a price), saved to the office copy (gc_quickest_tpls)
import { pathToFileURL } from 'url';
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep, now = new Date().toISOString(), today = now.slice(0, 10);
const ACC = H.ACCOUNTS;
const NICK = Object.keys(ACC).find(k => ACC[k].name === 'Nick Gray'), PM = Object.keys(ACC).find(k => ACC[k].name === 'Demo PM');
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/estany/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-nick', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  H.cset('customers', [{ id: 'C2', name: 'Sample Customer Two', phone: '9015550177', address: '45 Demo Ln, Memphis, TN 38104', type: 'Homeowner' }]);
  H.cset('projects', [
    { id: 'P1', name: 'Demo Owner — Deck', client: 'Demo Owner', address: '1 Demo Dr, Memphis, TN 38117', type: 'Residential Reno', pm: 'Nick Gray', status: 'active', po: 'PO-E1', updatedAt: now, createdAt: now },
    { id: 'P2', name: 'Sample Customer Two — Roof + kitchen', client: 'Sample Customer Two', clientPhone: '(901) 555-0177', address: '45 Demo Ln, Memphis, TN 38104', type: 'Roofing', pm: 'Demo PM', status: 'bidding', po: 'PO-E2', updatedAt: now, createdAt: now },
    { id: 'P3', name: 'Demo Three — Paint', client: 'Demo Three', address: '3 Demo Ct, Memphis, TN 38111', type: 'Residential Reno', pm: 'Demo PM', status: 'active', updatedAt: now, createdAt: now }]);
  H.cset('schedule', [{ id: 'SCH1', pid: 'P1', title: 'Deck framing', date: today, start: today, type: 'work' }, { id: 'SCH2', pid: 'P3', title: 'Paint', date: today, start: today, type: 'work' }, { id: 'SCH3', pid: 'P2', title: 'Estimate visit', date: today, start: today, type: 'appointment' }]);
  H.cset('estimates', []);
  for (const k of ['projectDocs', 'leads', 'cos', 'invs']) H.cset(k, []);
}
/* the builder's Rate Book on this phone (made up): material prices the CRM already has */
const INIT = () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {}
  try { localStorage.setItem('__est__gc_rates_v3', JSON.stringify([{ id: 'R1', desc: 'Architectural shingles', cost: 95, unit: 'SQ', type: 'material', cat: 'Roofing' }, { id: 'R2', desc: 'Synthetic underlayment', cost: 20, unit: 'SQ', type: 'material', cat: 'Roofing' }])); } catch (e) {}
};
let SERVER = { mode: 'down' }; const SENT = [];
H.onFn('estimate-read', ({ body }) => { SENT.push(body); if (SERVER.mode === 'down') return { status: 502, body: { ok: false, error: 'reader down' } }; return { ok: true, read: SERVER.read }; });
const CS = [];
try {
  world();
  const A = await H.computer('NICK-IPHONE', { build, mobile: true, init: INIT, viewport: { width: 390, height: 844 } }); CS.push(A);
  await H.signIn(A, NICK, 9000);
  await H.waitFor(A, () => !!document.querySelector('#_gcJobPick .gc-pmf') && !!(window._gcQuickEst && window._gcEstAny && window._gcEstin && window._gcFieldPaste) && (window._crm && window._crm.projects || []).length >= 3, null, 60000);
  await sleep(2500);
  const pg = A.page();

  console.log('1. the admin\'s iPhone Home');
  const h1 = await A.ev(() => { const d = document.querySelector('#_gcJobPick .gc-pmf'); return d && { app: d.getAttribute('data-pmf-app'), send: !!d.querySelector('[data-ra-a="sendest"]'), sendTxt: /Send estimate/.test(d.innerText), ne: (d.querySelector('[data-gcne="home"]') || {}).innerText || '', log: !!d.querySelector('[data-ra-a="log"]'),
    tiles: [...d.querySelectorAll('[data-ra-a],[data-gcne],[data-pmf-a]')].map(b => b.getAttribute('data-ra-a') || b.getAttribute('data-pmf-a') || 'gcne').slice(0, 30), openSend: typeof (window._gcEstPdf && window._gcEstPdf.openSend) }; });
  ok(h1 && h1.app === 'admin', 'Nick (admin) on an iPhone: the GrayCo Field admin Home', h1);
  ok(h1 && !h1.send && !h1.sendTxt, 'no "📤 Send estimate" tile on Home', h1 && h1.tiles);
  ok(h1 && h1.log, 'he runs a job: the PM tiles he gets are still there (📒 Daily log) — only Send estimate left', h1 && h1.tiles);
  ok(h1 && /New estimate/.test(h1.ne) && /screenshot/.test(h1.ne), '📐 New estimate is on Home and says what it takes (notes · screenshot · file → our template)', h1 && h1.ne);
  ok(h1 && h1.openSend === 'function', 'sending an estimate still exists (the estimate\'s own 📤 Send estimate — _gcEstPdf.openSend kept)', h1 && h1.openSend);
  /* patch HOMETILES (owner 12/14): no big ☑ To-dos / 🧲 Leads cards on top; ☑ To-dos where ▦ All systems was, All systems where 📤 Send estimate was */
  const h2 = await A.ev(() => { const w = document.querySelector('#_gcJobPick .fh-wrap'), top = w && w.querySelector(':scope > .gc-fs-drive');
    const x = [...document.querySelectorAll('#_gcJobPick .gc-pmf-x > [data-ra-a]')];
    return { top: top ? top.innerText.replace(/\s+/g, ' ') : '', grid: x.map(b => b.getAttribute('data-ra-a')), todo: (x.find(b => b.getAttribute('data-ra-a') === 'todo') || {}).innerText || '' }; });
  ok(!/Leads/.test(h2.top) && !/open/.test(h2.top), 'no big "🧲 Leads — N open" card on top (the 📥 Leads tile stays)', h2);
  ok(!/To-dos/.test(h2.top), 'no big "☑ To-dos" card on top', h2);
  /* before: leads · speak · systems · addjob · todo · log · sendest  →  after: leads · speak · todo · addjob · log · systems */
  ok(h2.grid.slice(0, 6).join() === 'leads,speak,todo,addjob,log,systems', 'the grid: ☑ To-dos at All systems\' old place (3rd), ▦ All systems at Send estimate\' old place (after 📒 Daily log)', h2.grid);
  ok(/To-dos/.test(h2.todo) && /(\d+ due now|Big list)/.test(h2.todo), 'the ☑ To-dos tile carries the card\'s count ("N due now")', h2.todo);
  await pg.locator('#_gcJobPick .gc-pmf-x [data-ra-a="todo"]').first().tap(); await sleep(600);
  const tdOpen = await A.ev(() => !!(document.getElementById('gc-fs-sh') && document.querySelector('#gc-fs-sh [data-fs-tdin]')));
  ok(tdOpen, 'tapping ☑ To-dos opens the to-do list (the card\'s list)', tdOpen);
  await A.ev(() => { document.querySelectorAll('#gc-fs-sh,.gc-fs-sheet,._gcSheetOv').forEach(o => o.remove()); }); await sleep(300);
  await pg.evaluate(() => { const g = document.querySelector('#_gcJobPick .gc-pmf-x'); if (g) g.scrollIntoView({ block: 'center' }); }); await sleep(200);
  await pg.screenshot({ path: path.join(SHOTS, 'hometiles_admin_home_grid.png') });
  await pg.evaluate(() => { const w = document.querySelector('#_gcJobPick'); if (w) w.scrollTop = 0; window.scrollTo(0, 0); }); await sleep(200);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_1_home.png') });

  console.log('2. (a) pasted phone notes — the server reader down');
  await pg.locator('#_gcJobPick [data-gcne="home"]').first().tap();
  await H.waitFor(A, () => !!document.querySelector('#gc-qe [data-ea-box]'), null, 8000);
  const f0 = await A.ev(() => ({ box: !!document.querySelector('#gc-qe [data-ea-box] textarea[data-ea-text]'), file: !!document.querySelector('#gc-qe [data-ea-file]'), send: !!document.querySelector('#gc-qe [data-qe="send"]'), sw: document.documentElement.scrollWidth }));
  ok(f0.box && f0.file, '📐 New estimate opens GrayCo\'s form with "📎 From anything": a box to paste / type and 📎 Attach', f0);
  ok(f0.send, 'the estimate itself has 📤 Send for approval (sending lives in the estimate)', f0);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_2_box.png') });
  const NOTES = 'Sample Customer Two\n901-555-0177\n45 Demo Ln, Memphis, TN 38104\n\nRoof:\n- tear off 2 layers\n- architectural shingles 28 sq\n- synthetic underlayment 28 sq\n- drip edge\nKitchen:\n- patch drywall by sink\n- paint walls 2 coats\ntheir price was $9,800 total';
  await pg.fill('#gc-qe [data-ea-text]', NOTES);
  await pg.locator('#gc-qe [data-ea="read"]').tap();
  await H.waitFor(A, () => !!document.querySelector('#gc-qe [data-ea-review]'), null, 15000);
  const s2 = await A.ev(() => { const st = window._gcQuickEst.state().cur, o = document.getElementById('gc-qe');
    return { secs: st.sections.map(x => x.trade + ': ' + x.lines.map(l => l.t).join(' | ')), prices: [...o.querySelectorAll('[data-qe-price]')].map(i => i.value),
      tags: [...o.querySelectorAll('.ea-tags')].map(t => t.getAttribute('data-ea-line') + ' ' + t.innerText.replace(/\s+/g, ' ')), review: o.querySelector('[data-ea-review]').innerText, nc: window._gcQuickEst.cur().nc, ov: window._gcQuickEst.cur().overview,
      match: [...o.querySelectorAll('[data-ea-match]')].map(m => m.innerText), msg: (o.querySelector('[data-qe-msg]') || {}).textContent }; });
  ok(s2.secs.length === 2 && /^Roof: /.test(s2.secs[0]) && /^Kitchen: /.test(s2.secs[1]) && /architectural shingles 28 sq/.test(s2.secs[0]) && /patch drywall by sink/.test(s2.secs[1]), 'the notes → trades / rooms with their lines (in our template\'s sections)', s2.secs);
  ok(!/Sample Customer|555-0177|Demo Ln|9,800/.test(s2.secs.join(' ')), 'the customer\'s name / phone / address / their total are not scope lines', s2.secs);
  ok(s2.nc && s2.nc.name === 'Sample Customer Two' && /45 Demo Ln/.test(s2.nc.address) && s2.ov.to === 'Sample Customer Two', 'the customer and the job address are read', { nc: s2.nc, to: s2.ov.to, lo: s2.ov.location });
  ok(s2.prices.every(v => v === ''), 'every trade\'s price box is EMPTY (nothing filled by itself)', s2.prices);
  const tg = s2.tags.join('\n');
  ok(/0:1 .*✓ \$[\d,]+\.\d\d · price list \(Architectural shingles \$95\.00\/SQ × 28\)/.test(tg) && /0:2 .*price list/.test(tg), 'a line our price list knows: priced from the Rate Book × the stated 28 SQ (staff note)', s2.tags);
  ok(/0:0 .*Sub needed/.test(tg) && /1:1 .*Sub needed/.test(tg), 'labor with no known price (tear off, paint) → 🔧 Sub needed', s2.tags);
  ok(/0:3 .*Needs a price/.test(tg) && /1:0 .*Sub needed|1:0 .*Needs a price/.test(tg), 'the rest (drip edge: no quantity, no price) → ❓ Needs a price — blank and flagged', s2.tags);
  ok(/Their total: \$9,800\.00 — reference only/.test(s2.review), 'their total shows as reference only (staff)', s2.review);
  ok(s2.match.length >= 1 && /Sample Customer Two — Roof \+ kitchen/.test(s2.match[0]) && /phone/.test(s2.match[0]), 'the matching job is suggested (same phone / address)', s2.match);
  ok(/Read ✓/.test(s2.msg || '') && /laid out on this phone/i.test(s2.review), 'said: read ✓, laid out on the phone (the server reader did not answer)', { msg: s2.msg, rv: s2.review.slice(0, 200) });
  ok(SENT.length === 1 && /architectural shingles 28 sq/.test(SENT[0].text || ''), 'the words went to the CRM\'s reader once first', SENT.length);
  await pg.evaluate(() => { document.querySelector('#gc-qe .in').scrollTop = 0; }); await sleep(150);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_3_draft_top.png') });
  await pg.locator('#gc-qe [data-ea="match"]').first().tap(); await sleep(300);
  const s2b = await A.ev(() => ({ pid: window._gcQuickEst.cur().pid, head: document.querySelector('#gc-qe [data-qe-head]').textContent, nc: window._gcQuickEst.cur().nc.on }));
  ok(s2b.pid === 'P2' && /Roof \+ kitchen/.test(s2b.head) && !s2b.nc, 'one tap "Use it" → the estimate is on that job', s2b);
  await pg.evaluate(() => { const l = document.querySelector('#gc-qe [data-qe-line="0:0"]'); if (l) l.scrollIntoView({ block: 'start' }); }); await sleep(150);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_4_draft_lines.png') });
  const paper = await A.ev(() => window._gcQuickEst.html(window._gcQuickEst.build()));
  ok(/Roof - \$__________/.test(paper) && /architectural shingles 28 sq/.test(paper) && !/Sub needed|Needs a price|Their number|their total|9,800|price list/i.test(paper), 'the paper (GrayCo\'s proposal): our sections, a blank price line — no staff notes, no their number', (paper.match(/Roof - [^<]*/) || [])[0]);

  console.log('3. 💾 Save → a held draft, nothing sent');
  const fn0 = A.fn.length;
  await pg.locator('#gc-qe [data-qe="save"]').tap();
  const saved = await H.waitFor(A, () => { const b = document.querySelector('#gc-qe [data-qe-msg]'); return b && /Saved ✓/.test(b.textContent) ? b.textContent : null; }, null, 8000);
  ok(/Saved ✓/.test(saved || ''), '💾 Save → "Saved ✓"', saved);
  const e1 = await A.ev(() => { const id = window._gcQuickEst.cur().id; return (window._gcEstimatesState || window._crm.estimates || []).find(e => e.id === id) || null; });
  ok(e1 && e1.pid === 'P2' && e1.estinHold === true && e1.source === 'quick' && e1.totalCharge === 0 && e1.lines.every(l => l.unpriced), 'a held DRAFT estimate on the job, no price on it', e1 && { pid: e1.pid, hold: e1.estinHold, tot: e1.totalCharge });
  ok(e1 && e1.quick.review && e1.quick.review.flagged >= 4 && e1.quick.sections[0].lines[0].x && e1.quick.sections[0].lines[0].x.need === 'sub', 'the staff notes are kept with it (review + each line\'s note) for whoever opens it next', e1 && e1.quick.review);
  ok(e1 && !/Sub needed|9,800/.test(e1.scope.text) && !e1.lines.some(l => /Sub needed/.test(l.desc)), 'the estimate\'s scope / lines (what the customer could ever see) carry no staff note', e1 && e1.scope.text.slice(0, 160));
  const sends = A.fn.slice(fn0).filter(x => /send|sms|text|mail|portal-sign|comms/i.test(x.name) && !(x.method === 'GET' || /^(list|inbox|read|unread|poll|threads?|get|status|ping|sync)/i.test(String((x.body && (x.body.action || x.body.op || x.body.mode)) || (x.query && x.query.action) || '')))).map(x => x.name + ' ' + x.method + ' ' + JSON.stringify(x.body).slice(0, 120));
  ok(!sends.length, 'nothing sent to anyone (no e-mail / text / portal send)', sends);
  await A.ev(() => window._gcQuickEst.open({ estId: window._gcQuickEst.cur().id })); await sleep(400);
  const re = await A.ev(() => ({ tags: document.querySelectorAll('#gc-qe .ea-tags').length, rv: !!document.querySelector('#gc-qe [data-ea-review]') }));
  ok(re.tags >= 5 && re.rv, 'reopened: the notes and the read summary are still there', re);

  console.log('4. (b) a made-up text-message screenshot');
  const shot = path.join(SHOTS, 'made_up_text_screenshot.png');
  { const p2 = await A.ctx.newPage(); await p2.setViewportSize({ width: 390, height: 520 });
    await p2.setContent('<body style="margin:0;font:17px -apple-system,Arial;background:#fff"><div style="padding:14px;border-bottom:1px solid #ddd;text-align:center;font-weight:600">Sample Customer Three</div>' +
      '<div style="margin:14px;padding:10px 14px;border-radius:18px;background:#e5e5ea;max-width:80%">Hi! Other guy quoted me. 77 Sample Rd Memphis TN.<br>Living room: paint walls and ceiling $1,200<br>Paint 5 gal @ $45/gal<br>Supplies: tape and plastic $40<br>Total $1,465</div></body>');
    await p2.screenshot({ path: shot }); await p2.close(); }
  SERVER = { mode: 'ok', read: { state: 'ok', customer: { name: 'Sample Customer Three', phone: '', email: '' }, address: '77 Sample Rd, Memphis, TN', project: '', theirTotal: 1465, sourceText: 'Living room: paint walls and ceiling $1,200',
    sections: [{ trade: 'Painting', room: 'Living room', lines: [{ desc: 'Paint walls and ceiling', qty: null, unit: '', kind: 'labor', price: 1200, per: 'line' }, { desc: 'Paint', qty: 5, unit: 'gal', kind: 'material', price: 45, per: 'unit' }] },
      { trade: 'Supplies', room: '', lines: [{ desc: 'Tape and plastic', qty: null, unit: '', kind: 'material', price: 40, per: 'line' }] }] } };
  await A.ev(() => window._gcQuickEst.open({})); await sleep(400);
  await pg.setInputFiles('#gc-qe [data-ea-file]', shot); await sleep(300);
  const fnm = await A.ev(() => (document.querySelector('#gc-qe [data-ea-filename]') || {}).textContent || '');
  ok(/made_up_text_screenshot\.png/.test(fnm), '📎 Attach: the screenshot is picked', fnm);
  const n0 = SENT.length;
  await pg.locator('#gc-qe [data-ea="read"]').tap();
  await H.waitFor(A, () => !!document.querySelector('#gc-qe [data-ea-review]'), null, 15000);
  const sb = SENT[n0] || {};
  ok(sb.image && sb.image.media === 'image/jpeg' && sb.image.data.length > 2000 && sb.image.data.length < 3e6, 'the picture goes to the CRM\'s reader as a small JPEG', sb.image && { m: sb.image.media, n: sb.image.data.length });
  const s4 = await A.ev(() => { const o = document.getElementById('gc-qe'), st = window._gcQuickEst.cur();
    return { secs: st.sections.map(x => x.trade), tags: [...o.querySelectorAll('.ea-tags')].map(t => t.getAttribute('data-ea-line') + ' ' + t.innerText.replace(/\s+/g, ' ')), use: [...o.querySelectorAll('[data-ea="useprice"]')].map(b => b.getAttribute('data-k') + ' ' + b.textContent), prices: [...o.querySelectorAll('[data-qe-price]')].map(i => i.value), to: st.overview.to, rv: o.querySelector('[data-ea-review]').innerText }; });
  ok(s4.secs[0] === 'Living room — Painting' && s4.secs[1] === 'Supplies' && s4.to === 'Sample Customer Three', 'the screenshot → our sections (room — trade), the customer', s4);
  ok(/0:0 .*Sub needed.*Their number: \$1,200\.00 — reference only/.test(s4.tags.join('\n')), 'their labor price → 🔧 Sub needed + "their number" (reference only, staff)', s4.tags);
  ok(/0:1 .*✓ \$225\.00 · their material price/.test(s4.tags.join('\n')), 'their material price is used (5 gal × $45 = $225)', s4.tags);
  ok(s4.use.length === 1 && /^1 Use \$40\.00/.test(s4.use[0]) && s4.prices.every(v => v === ''), 'a trade whose every line has a known price offers "Use $40.00"; nothing filled by itself', s4);
  await pg.locator('#gc-qe [data-ea="useprice"][data-k="1"]').tap(); await sleep(250);
  const p4 = await A.ev(() => [...document.querySelectorAll('#gc-qe [data-qe-price]')].map(i => i.value));
  ok(p4[0] === '' && p4[1] === '40', 'one tap fills only that trade\'s price; the labor trade stays blank', p4);
  await pg.evaluate(() => { const l = document.querySelector('#gc-qe [data-qe-sec="0"]'); if (l) l.scrollIntoView({ block: 'start' }); }); await sleep(150);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_5_screenshot_draft.png') });

  console.log('5. (b2) a made-up PDF');
  const sel = require(path.join(build, 'netlify/functions/selections.js'))._sel;
  const pdf = path.join(SHOTS, 'made_up_other_company_estimate.pdf');
  fs.writeFileSync(pdf, sel.buildPdf([{ t: 'title', text: 'Sample Other Builder' }, { t: 'h', text: 'Estimate' }, { t: 'p', text: 'Customer: Sample Customer Four, 12 Sample Ct, Memphis TN' }, { t: 'p', text: 'Drywall: hang 40 sheets drywall' }, { t: 'p', text: 'Total $3,100' }]));
  SERVER = { mode: 'ok', read: { state: 'ok', customer: { name: 'Sample Customer Four', phone: '', email: '' }, address: '12 Sample Ct, Memphis TN', project: '', theirTotal: 3100, sections: [{ trade: 'Drywall', room: '', lines: [{ desc: 'Hang drywall', qty: 40, unit: 'sheets', kind: 'labor', price: null, per: '' }] }] } };
  await A.ev(() => window._gcQuickEst.open({})); await sleep(400);
  await pg.setInputFiles('#gc-qe [data-ea-file]', pdf); await sleep(200);
  const n1 = SENT.length;
  await pg.locator('#gc-qe [data-ea="read"]').tap();
  await H.waitFor(A, () => !!document.querySelector('#gc-qe [data-ea-review]') || /could not|too big/i.test((document.querySelector('#gc-qe [data-ea-msg]') || {}).textContent || ''), null, 20000);
  const b5 = SENT[n1] || {};
  ok(/Sample Customer Four|hang 40 sheets/i.test(b5.text || '') || (b5.pdf && b5.pdf.data && b5.pdf.data.length > 200), 'the PDF\'s words (or the PDF itself) go to the reader', { text: (b5.text || '').slice(0, 80), pdf: !!b5.pdf });
  const s5 = await A.ev(() => { const st = window._gcQuickEst.cur(); return { secs: st.sections.map(x => x.trade + ': ' + x.lines.map(l => l.t).join(' | ')), tag: (document.querySelector('#gc-qe .ea-tags') || {}).innerText || '' }; });
  ok(s5.secs.length === 1 && /Hang drywall — 40 sheets/.test(s5.secs[0]) && /Sub needed/.test(s5.tag), 'the PDF → a draft: "Hang drywall — 40 sheets" (the stated quantity), Sub needed', s5);

  console.log('6. ⭐ Save as a template');
  await pg.locator('#gc-qe [data-ea="tpl"]').tap(); await sleep(250);
  await pg.fill('#gc-ea-tn', 'Drywall hang (from a PDF)');
  await pg.locator('#gc-qe [data-ea="tplsave"]').tap();
  const tm = await H.waitFor(A, () => { const b = document.querySelector('#gc-qe [data-qe-msg]'); return b && /Template saved ✓/.test(b.textContent) ? b.textContent : null; }, null, 8000);
  ok(/Template saved ✓/.test(tm || ''), '"Template saved ✓"', tm);
  const chips = await A.ev(() => [...document.querySelectorAll('#gc-qe [data-qe-st]')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));
  ok(chips.includes('Drywall hang (from a PDF)*'), 'it is one of the templates now (picked)', chips);
  const kv = await (async () => { for (let i = 0; i < 20; i++) { const v = H.cget('gc_quickest_tpls'); if (v && Array.isArray(v.list) && v.list.some(x => x.name === 'Drywall hang (from a PDF)')) return v; await sleep(300); } return H.cget('gc_quickest_tpls'); })();
  const rec = kv && kv.list.find(x => x.name === 'Drywall hang (from a PDF)');
  ok(rec && rec.sections[0].trade === 'Drywall' && rec.sections[0].lines[0] === 'Hang drywall — __ sheets' && !JSON.stringify(rec).includes('$'), 'saved to the office copy: the trade and its lines, the quantity as "__", never a price', rec);
  await A.ev(() => window._gcQuickEst.open({})); await sleep(400);
  await pg.locator('#gc-qe [data-qe-st="' + rec.id + '"]').tap(); await sleep(300);
  const t6 = await A.ev(() => window._gcQuickEst.cur().sections.map(x => x.trade + ': ' + x.lines.map(l => l.t).join(' | ')));
  ok(t6.length === 1 && /Hang drywall — __ sheets/.test(t6[0]), 'a new estimate from that template: the lines, a "__" to type the sheets', t6);
  await pg.screenshot({ path: path.join(SHOTS, 'estany_6_template.png') });

  console.log('7. the rules');
  const navy = await A.ev(() => [...document.querySelectorAll('#gc-qe *')].filter(e => /rgb\((15, 27, 45|36, 25, 104|15, 36, 64|30, 58, 95|30, 41, 59|15, 23, 42)\)/.test(getComputedStyle(e).backgroundColor)).length);
  ok(navy === 0, 'no navy in the form', navy);
  const sw = await A.ev(() => ({ sw: document.documentElement.scrollWidth, in: document.querySelector('#gc-qe .in').scrollWidth, cw: document.querySelector('#gc-qe .in').clientWidth }));
  ok(sw.sw <= 390 && sw.in <= sw.cw, '390 px: no horizontal scroll', sw);
  ok(!A.dialogs.length, 'no pop-up dialogs (alert / confirm / prompt)', A.dialogs);
  const errs = A.errs.filter(e => /ESTANY|_gcEstAny|qeTop|qeTag|qeSecTag|saveStarter/.test(e));
  ok(!errs.length, 'no page errors from this patch', errs.slice(0, 4));
} catch (e) { fail++; console.log('  ✗ FAIL (crash) ' + (e && e.stack || e)); }
finally { for (const c of CS) { try { await c.close(); } catch (e) {} } }
console.log('\n' + (fail ? '✗' : '✓') + ' ESTANY: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
