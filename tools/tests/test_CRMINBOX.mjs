/* patch CRMINBOX tests: node tools/tests/test_CRMINBOX.mjs <build-dir> [shot.png]
   Owner: "Make a crm@grayco-cs.com for us to send anything we want into the CRM … If we forward to that email it should go into CRM for
   review by admin and office." Made-up people, companies and e-mails only; Supabase, crm-files, Resend and every send are mocked at
   fetch() (invmail_world.mjs) — nothing leaves the computer.
     A. forwarded to crm@: an invoice, a receipt, a lead, a résumé, a customer's message, something else → each waits in review (never
        filed by itself) with who forwarded it, the original sender / subject, the files, the right suggestion and the matched job /
        customer / sub
     B. kept once: the same e-mail twice (Message-ID), the same attachment re-forwarded, an e-mail to crm@ AND invoices@, one invoices@
        already kept
     C. roles: a PM is refused (list and actions); the office's e-mailed-invoice read carries the crm@ list (no new poll)
     D. in the CRM (Chromium): the office sees "📥 Sent to CRM (crm@)" in ✅ Approvals with every card and the badge count; one tap
        "File as Invoice / bill" runs the invoices@ intake; a PM sees nothing and no count
     E. File as receipt / lead / résumé → the receipts@ / leads@ / Hiring intakes; a message → the job's e-mail history; Archive keeps it;
        nothing goes to a customer
     F. index.html: the patch is there once and re-running it says "already patched"; no pop-up dialogs, no navy */
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { W, kv, money, resend, deliver, file, pdf, INV, RCPT, BI, put } from './invmail_world.mjs';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOT = process.argv[3] || '';
const FNS = path.join(BUILD, 'netlify/functions');
const CI = require(FNS + '/_lib/crminbox.js');
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(f, ms){ const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 8000)) { v = await f(); if (v) return v; await sleep(120); } return v; }

/* every e-mail the code tries to send (none may reach a customer) */
const SENT = []; const F0 = globalThis.fetch;
globalThis.fetch = async (u, o) => { u = String(u); if (/api\.resend\.com\/emails$|api\.twilio\.com/.test(u)) { let b = {}; try { b = JSON.parse(o.body); } catch (e) {} SENT.push({ u, to: [].concat(b.to || b.To || []) }); } return F0(u, o); };

put('gc_kv', 'customers', JSON.stringify([{ id: 'C1', name: 'Dana Hollis', email: 'dana.hollis@example.test', phone: '901-555-0142' }]));
const CRM = ['crm@in.grayco-cs.com'];
const FWD_BY = 'Pat Mason <pat@grayco-cs.com>';
function fwd(o){
  /* STALE: patch MAILGUARD — crm@ takes only GrayCo team mail that passed SPF / DKIM / DMARC; a real forward from the team's mail carries that verdict */
  const byDom = (/@([a-z0-9.-]+)/i.exec(o.by || FWD_BY) || [])[1] || '';
  return resend({ envelope: o.envelope || CRM, from: o.by || FWD_BY, toHdr: o.toHdr || ['crm@grayco-cs.com'], subject: 'Fwd: ' + o.subject, mid: o.mid,
    headers: Object.assign({ 'authentication-results': 'mx.test; spf=pass smtp.mailfrom=' + byDom + '; dkim=pass header.d=' + byDom + '; dmarc=pass header.from=' + byDom }, o.headers || {}),
    text: (o.note || 'For the CRM') + '\n\n---------- Forwarded message ---------\nFrom: ' + o.from + '\nDate: Tue, Dec 8, 2026 at 9:14 AM\nSubject: ' + o.subject + '\nTo: Pat Mason <pat@grayco-cs.com>\n\n' + o.body, files: o.files || [] });
}
const RES = pdf(['Jordan Demo', 'jordan.demo@example.test | (901) 555-0199', 'Summary', 'Carpenter with 6 years of framing', 'Work Experience', 'Demo Framing 2019-2025', 'Education', 'High School Diploma', 'Skills', 'Framing, drywall', 'References available']);
const SAMPLES = {
  invoice: { subject: 'Invoice RR-4001 - 8382 Laurett Cove', mid: '<crm-inv@ridgeline.test>', from: 'Casey Ortiz <casey@ridgelineroof.test>', body: 'Invoice attached for the Hollis reroof.', files: [file('RR-4001.pdf', INV)] },
  receipt: { subject: 'Your receipt from Memphis Brick Yard #55312', mid: '<crm-rcpt@brickyard.test>', from: 'Memphis Brick Yard <billing@brickyard.test>', body: 'Thanks for your purchase.', files: [file('receipt-55312.pdf', RCPT)] },
  lead: { subject: 'Roof leak - need an estimate', mid: '<crm-lead@example.test>', from: 'Morgan Demo <morgan.demo@example.test>', body: 'Hi, our roof is leaking over the kitchen. Can someone come give us an estimate for a repair? 4410 Demo Oaks Dr, Bartlett TN. Call me at 901-555-0177.' },
  resume: { subject: 'Resume - Carpenter position', mid: '<crm-res@example.test>', from: 'Jordan Demo <jordan.demo@example.test>', body: 'Hello, I am applying for the Carpenter position. My resume is attached.', files: [file('Jordan_Demo_Resume.pdf', RES)] },
  message: { subject: 'Question about the gutters', mid: '<crm-msg@example.test>', from: 'Dana Hollis <dana.hollis@example.test>', body: 'Will the crew put the gutters back on Friday? Thanks, Dana' },
  other: { subject: 'Holiday party RSVP', mid: '<crm-other@events.test>', from: 'Sam Demo <sam@events.test>', body: 'Please let us know by Friday how many from your team will attend.' }
};
const list = () => kv(CI.KEY, 'gc_lead_inbox_kv') || [];
const card = mid => list().find(x => x.mid === mid);
async function call(tok, method, body, q){
  BI._test.resetKvTable();
  const ol = console.log; console.log = () => {};
  try { const r = await BI.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: q || { crminbox: '1' }, body: body ? JSON.stringify(body) : '' });
    return { status: r.statusCode, body: JSON.parse(r.body || '{}') }; } finally { console.log = ol; }
}

console.log('CRMINBOX');
/* ── A ── */
console.log('A. forwarded to crm@ → review, with the right suggestion');
const before = money().length;
for (const k of Object.keys(SAMPLES)) {
  const r = await deliver(fwd(SAMPLES[k]));
  ok(r.status === 200 && r.body.inbox === 'crm' && r.body.status === 'open', k + ': kept for review (inbox crm, open)', r.body);
  const c = card(SAMPLES[k].mid);
  ok(c && c.sug.cat === k, k + ': suggested "' + k + '"', c && c.sug);
  ok(c && c.by && c.by.email === 'pat@grayco-cs.com' && c.from.email === /<([^>]+)>/.exec(SAMPLES[k].from)[1] && c.subject === SAMPLES[k].subject, k + ': forwarded by Pat, the original sender and subject unwrapped', c && { by: c.by, from: c.from, subject: c.subject });
  ok(c && arr(c.files).length === (SAMPLES[k].files || []).length && arr(c.files).every(f => /^sb:crm-files\//.test(f.ref) && /^[0-9a-f]{64}$/.test(f.sha)), k + ': the attachments kept in crm-files (SHA-256)', c && c.files);
}
function arr(v){ return Array.isArray(v) ? v : []; }
ok(money().length === before, 'nothing was filed by itself (no invoice / receipt record yet)', money().length);
ok(card(SAMPLES.invoice.mid).match.job && card(SAMPLES.invoice.mid).match.job.pid === 'P1' && card(SAMPLES.invoice.mid).match.sub.id === 'S1', 'invoice: matched to job P1 (its address) and the sub (their e-mail)', card(SAMPLES.invoice.mid).match);
ok(card(SAMPLES.message.mid).match.customer && card(SAMPLES.message.mid).match.customer.id === 'C1' && card(SAMPLES.message.mid).match.job.pid === 'P1', 'message: matched to the customer and her job', card(SAMPLES.message.mid).match);
ok(!card(SAMPLES.other.mid).match.job && !card(SAMPLES.other.mid).match.customer, 'other: nothing matched');
const phone = await deliver(resend({ envelope: CRM, from: FWD_BY, headers: { 'authentication-results': 'mx.test; spf=pass; dkim=pass header.d=grayco-cs.com; dmarc=pass header.from=grayco-cs.com' } /* MAILGUARD: see fwd() */, toHdr: ['crm@grayco-cs.com'], subject: 'Fwd: voicemail note', mid: '<crm-ph@x.test>', text: 'Caller left a message from 901-555-0142 about the Friday schedule.' }));
ok(phone.body.cat === 'message' && card('<crm-ph@x.test>').match.customer && card('<crm-ph@x.test>').match.customer.how === 'their phone', 'a message naming the customer\'s phone → matched by phone', card('<crm-ph@x.test>') && card('<crm-ph@x.test>').match);

/* ── B ── */
console.log('B. kept once');
let r = await deliver(fwd(SAMPLES.invoice));
ok(r.body.already === true && list().filter(x => x.mid === SAMPLES.invoice.mid).length === 1, 'the same e-mail twice (Message-ID) → one card', r.body);
r = await deliver(fwd(Object.assign({}, SAMPLES.invoice, { mid: '<crm-inv-again@ridgeline.test>', note: 'sending again' })));
ok(r.body.already === true && r.body.sameFile === true && !card('<crm-inv-again@ridgeline.test>'), 'the same attachment re-forwarded (SHA-256) → no second card', r.body);
const both = { subject: 'Invoice RR-4002 - 123 Senatobia Dr', mid: '<crm-both@ridgeline.test>', from: 'Casey Ortiz <casey@ridgelineroof.test>', body: 'Invoice attached.', files: [file('RR-4002.pdf', pdf(['RIDGELINE ROOFING', 'Invoice #: RR-4002', 'Job: 123 Senatobia Dr, Hernando MS', 'Total Due: $2,100.00']))] };
r = await deliver(fwd(Object.assign({}, both, { toHdr: ['crm@grayco-cs.com', 'invoices@grayco-cs.com'] })));
ok(r.body.inbox === 'crm' && r.body.status === 'dup' && /invoices@/.test(r.body.dupOf.why), 'to crm@ AND invoices@: the crm@ copy is noted, not asked about', r.body);
r = await deliver(fwd(Object.assign({}, both, { toHdr: ['crm@grayco-cs.com', 'invoices@grayco-cs.com'], envelope: ['invoices@in.grayco-cs.com'] })));
ok(r.body.inbox === 'sub-invoices' && money().filter(x => x.subject && /RR-4002/.test(x.subject)).length === 1, 'the invoices@ delivery files it once', r.body);
const sum0 = await call('tok-office', 'GET');
ok(sum0.status === 200 && !sum0.body.items.some(x => x.subject === both.subject), 'the noted copy is not in the queue', sum0.body.items && sum0.body.items.map(x => x.subject));
ok(list().some(x => x.subject === both.subject && x.status === 'dup'), '… but it is kept (status dup)');

/* ── C ── */
console.log('C. roles');
const pmGet = await call('tok-pm', 'GET');
ok(pmGet.status === 403, 'a PM cannot read the queue (403)', pmGet);
const pmAct = await call('tok-pm', 'POST', { op: 'archive', id: card(SAMPLES.other.mid).id });
ok(pmAct.status === 403 && card(SAMPLES.other.mid).status === 'open', 'a PM cannot act on a card (403, unchanged)', pmAct);
ok(sum0.body.open === 7 && sum0.body.items.every(x => !('raw' in x)), 'the office reads the 7 open cards (no raw body sent to the page)', { open: sum0.body.open });
const mmOff = await call('tok-office', 'GET', null, { moneymail: '1' });
ok(mmOff.status === 200 && mmOff.body.crm && mmOff.body.crm.open === 7, 'the office\'s e-mailed-invoice read carries the crm@ list (the badge needs no new poll)', mmOff.body.crm && mmOff.body.crm.open);
const own = await call('tok-owner', 'GET');
ok(own.status === 200 && own.body.open === 7, 'an admin reads it too');

/* ── D. in the browser ── */
console.log('D. ✅ Approvals in the CRM page');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-crminbox">'); const SRC = i0 < 0 ? '' : html.slice(html.indexOf('>', i0) + 1, html.indexOf('</script>', i0));
ok(SRC.length > 3000 && /__GC_PATCH_CRMINBOX__/.test(SRC), 'index.html has its own gc-patch-crminbox block');
ok(html.split('<script id="gc-patch-crminbox">').length === 2 && /W\._gcCrmInbox\.feed\(j\.crm\)/.test(html), 'once, and the office read feeds it');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(SRC.replace(/\/\*[\s\S]*?\*\//g, '')), 'no pop-up dialogs');
ok(!/#(0f2440|0a1628|1e3a5f|0b1f3a|102a43|172554|1e3a8a|0f172a|001f3f|000080)\b|navy/i.test(SRC), 'no navy');
let PW = null; try { PW = require('playwright'); } catch (e) { try { PW = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) { PW = null; } }
ok(!!PW, 'Playwright is available');
const STUB = '<!doctype html><html><head><meta charset="utf-8"><title>Approvals</title><style>body{margin:0;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#1f2937}main{padding:18px 24px}.apx-h h2{margin:0 0 4px;font-size:22px}.apx-sub{color:#6b7280;font-size:13px;margin-bottom:6px}</style></head>'
  + '<body><main><div class="apx-h"><h2>📋 Approvals</h2><div class="apx-sub">The check and balance on every job: nothing goes to a customer, gets paid or gets signed until the right person approves it.</div></div><div id="gc-apx-mount" style="min-height:20px"></div></main></body></html>';
async function page(browser, role, tok){
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => { errs.push('dialog ' + d.type()); d.dismiss(); });
  await pg.route('**/*', async rt => {
    const u = rt.request().url();
    if (/\/approvals$/.test(u)) return rt.fulfill({ status: 200, contentType: 'text/html', body: STUB });
    const m = /\/\.netlify\/functions\/bid-inbox\?(.*)$/.exec(u);
    if (m) { const q = Object.fromEntries(new URLSearchParams(m[1])); const b = rt.request().postData(); const res = await call(tok, rt.request().method(), b ? JSON.parse(b) : null, q); return rt.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(res.body) }); }
    return rt.fulfill({ status: 404, body: '' });
  });
  await pg.goto('https://crm.grayco-cs.com/approvals');
  await pg.evaluate(o => {
    window._gcMeUser = () => o.user; window.__OPENED = [];
    window._gcOpenRef = (ref, name) => { window.__OPENED.push([ref, name]); };
    window._crm = { projects: [{ id: 'P1', name: 'Hollis Reroof', address: '8382 Laurett Cove, Cordova, TN 38016' }, { id: 'P2', name: 'Brent Kitchen', address: '123 Senatobia Dr, Hernando, MS' }], projectDocs: [] };
    window._gcApprovalSet = function(){ return { total: 0, groups: { email: [], subinv: [], invsign: [], expense: [], other: [] }, tip: '', at: Date.now() }; };
  }, { user: role });
  await pg.addScriptTag({ content: SRC });
  return { ctx, pg, errs };
}
let browser = null;
if (PW) {
  browser = await PW.chromium.launch();
  const O = await page(browser, { name: 'Brittany Demo', email: 'office@grayco-cs.com', role: 'Office Admin' }, 'tok-office');
  /* the office's e-mailed-invoice read hands the list over (as patch MONEY does) */
  await O.pg.evaluate(sm => window._gcCrmInbox.feed(sm), mmOff.body.crm);
  const n = await waitFor(() => O.pg.evaluate(() => document.querySelectorAll('.gc-crmin [data-crm-card]').length), 6000);
  ok(n === 7, 'the office sees 📥 Sent to CRM (crm@) with the 7 cards in ✅ Approvals', n);
  const view = await O.pg.evaluate(() => { const c = document.querySelector('.gc-crmin'); const inv = [...c.querySelectorAll('[data-crm-card]')].find(x => /RR-4001/.test(x.textContent));
    return { head: c.querySelector('summary').textContent, inv: inv && inv.textContent, btns: inv && [...inv.querySelectorAll('button')].map(b => b.textContent), files: inv && inv.querySelectorAll('[data-crm-file]').length,
      count: window._gcApprovalSet().total, rows: window._gcApxExtra[0]({ kind: 'office' }).length, wide: document.documentElement.scrollWidth <= window.innerWidth + 1 }; });
  ok(/Sent to CRM \(crm@\)/.test(view.head) && /7/.test(view.head), 'the heading and its count', view.head);
  ok(/From Casey Ortiz <casey@ridgelineroof\.test> · forwarded by Pat Mason/.test(view.inv) && /Looks like: Invoice \/ bill/.test(view.inv) && /Job: Hollis Reroof/.test(view.inv) && /Ridgeline Roofing/.test(view.inv) && /Invoice attached/.test(view.inv), 'a card: original sender, forwarder, preview, suggestion, matched job and sub', view.inv);
  ok(JSON.stringify(view.btns) === JSON.stringify(['📥 File as Invoice / bill', 'File as…', '🏗 Attach to job…', 'Archive (not needed)']), 'one tap each: File as <suggested> · File as… · Attach to job… · Archive', view.btns);
  ok(view.files === 1, 'the attachment is on the card');
  ok(view.count === 7 && view.rows === 7, 'the ✅ Approvals badge counts the 7 (and the tab lists them)', view);
  await O.pg.click('.gc-crmin [data-crm-card] [data-crm-file]');
  ok((await O.pg.evaluate(() => window.__OPENED.length)) === 1, 'an attachment opens (the CRM\'s own file viewer)');
  await O.pg.evaluate(() => { const c = [...document.querySelectorAll('[data-crm-card]')].find(x => /Holiday party/.test(x.textContent)); c.querySelector('[data-crm-menu]').click(); });
  const menu = await O.pg.evaluate(() => [...document.querySelectorAll('[data-crm-menu-box] button')].map(b => b.textContent.replace(/^\S+\s/, '')));
  ok(menu.length === 8 && menu.indexOf('Invoice / bill') >= 0 && menu.indexOf('Résumé / applicant') >= 0, 'File as… offers the other kinds', menu);
  await O.pg.evaluate(() => { const c = [...document.querySelectorAll('[data-crm-card]')].find(x => /Holiday party/.test(x.textContent)); c.querySelector('[data-crm-menu]').click(); });
  if (SHOT) { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); await O.pg.screenshot({ path: SHOT, fullPage: true }); ok(fs.existsSync(SHOT), 'screenshot saved'); }
  await O.pg.evaluate(() => { const c = [...document.querySelectorAll('[data-crm-card]')].find(x => /RR-4001/.test(x.textContent)); c.querySelector('[data-crm-file-as]').click(); });
  await waitFor(() => O.pg.evaluate(() => document.querySelectorAll('.gc-crmin [data-crm-card]').length === 6), 8000);
  const rec = money().find(x => x.via === 'crm@' && /RR-4001/.test(x.subject));
  ok(rec && rec.kind === 'sub_invoice' && rec.si && rec.si.route === 'book' && rec.si.job.pid === 'P1' && rec.si.sub.id === 'S1' && rec.files.length === 1, 'File as Invoice / bill → the invoices@ intake (sub invoice, its PDF, the job, the sub)', rec && { kind: rec.kind, route: rec.si && rec.si.route });
  ok(card(SAMPLES.invoice.mid).status === 'filed' && card(SAMPLES.invoice.mid).filed.cat === 'invoice', 'the card is marked filed (kept)');
  ok(/Filed as Invoice \/ bill → invoices@/.test(await O.pg.evaluate(() => document.querySelector('.gc-crmin [data-crm-msg]').textContent)), 'the page says where it went');
  ok(O.errs.length === 0, 'no page errors or dialogs', O.errs);
  const P = await page(browser, { name: 'Pat Mason', email: 'pat@grayco-cs.com', role: 'Project Manager' }, 'tok-pm');
  await P.pg.evaluate(sm => window._gcCrmInbox.feed(sm), mmOff.body.crm);
  await sleep(1800);
  const pv = await P.pg.evaluate(() => ({ el: document.querySelectorAll('.gc-crmin').length, count: window._gcApprovalSet().total, rows: window._gcApxExtra[0]({ kind: 'pm' }).length }));
  ok(pv.el === 0 && pv.count === 0 && pv.rows === 0, 'a PM never sees the queue, its cards or its count', pv);
  const lo = await P.pg.evaluate(() => window._gcCrmInbox.load().then(m => m.items.length));
  ok(lo === 0, 'and the PM\'s page reads nothing');
  await browser.close(); browser = null;
}

/* ── E ── */
console.log('E. File as → the existing intakes');
const id = k => card(SAMPLES[k].mid).id;
r = await call('tok-office', 'POST', { op: 'file', id: id('receipt'), cat: 'receipt' });
ok(r.status === 200 && r.body.result.to === 'receipts@' && money().some(x => x.kind === 'receipt' && x.via === 'crm@' && /55312/.test(x.subject)), 'receipt → the receipts@ intake (📧 Receipts e-mailed in)', r.body);
r = await call('tok-office', 'POST', { op: 'file', id: id('lead'), cat: 'lead' });
const leads = kv('gc_lead_inbox', 'gc_lead_inbox_kv') || [];
ok(r.status === 200 && r.body.result.to === 'leads@' && r.body.result.action === 'added' && leads.some(x => x && x.id === r.body.result.lead), 'lead → the leads@ intake (a lead in the Lead Inbox)', r.body);
r = await call('tok-office', 'POST', { op: 'file', id: id('resume'), cat: 'resume' });
const apps = kv('gc_website_apps', 'gc_lead_inbox_kv') || kv('users__website_apps') || [];
const app = apps.find(x => x && x.id === r.body.result.id);
ok(r.status === 200 && app && app.status === 'new' && app.name === 'Jordan Demo' && app.email === 'jordan.demo@example.test' && app.resume && /^sb:crm-files\//.test(app.resume.ref), 'résumé → the Hiring applications (Applied): name, contact, the file', app && { status: app.status, name: app.name });
r = await call('tok-office', 'POST', { op: 'file', id: id('message') });
const hist = kv('gc_comms__P1', 'gc_lead_inbox_kv') || [];
ok(r.status === 200 && r.body.pid === 'P1' && hist.some(x => x.id === 'crm_' + id('message') && /gutters/.test(x.subject)), 'customer message → its job\'s e-mail history (File as message = Attach to the matched job)', r.body);
r = await call('tok-office', 'POST', { op: 'attach', id: card('<crm-ph@x.test>').id, pid: 'P2' });
ok(r.status === 200 && r.body.job === 'Brent Kitchen' && (kv('gc_comms__P2', 'gc_lead_inbox_kv') || []).length === 1, 'Attach to job… → the job picked', r.body);
r = await call('tok-office', 'POST', { op: 'file', id: id('other') });
ok(r.status === 400, '"other" has no intake to file into (Attach or Archive)', r.body);
r = await call('tok-office', 'POST', { op: 'archive', id: id('other') });
ok(r.status === 200 && card(SAMPLES.other.mid).status === 'archived' && card(SAMPLES.other.mid).archived.by, 'Archive (not needed) → archived and kept, never deleted', r.body);
r = await call('tok-office', 'POST', { op: 'file', id: id('receipt'), cat: 'receipt' });
ok(r.body.already === true && money().filter(x => x.kind === 'receipt' && /55312/.test(x.subject)).length === 1, 'a second tap does nothing twice');
const g2 = await call('tok-office', 'GET');
ok(g2.body.open === 0 && g2.body.done.length > 0, 'the queue is empty; the "Lately" line lists what was done', { open: g2.body.open });
ok(list().length === 8, 'every card is still stored (filed / archived / noted copies included)', list().length);
ok(SENT.length === 0, 'filing from crm@ sends nothing — no customer mail and no staff alert (the person filing already saw it)', SENT.map(x => x.to.map(t => String(t).replace(/^[^@]*/, '…'))));

/* ── F ── */
console.log('F. the patch');
const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_CRMINBOX.py'), path.join(BUILD, 'index.html')], { encoding: 'utf8' });
ok(/already patched/.test(out), 'patch_CRMINBOX.py again → "already patched"', out);
const doc = fs.readFileSync(path.join(BUILD, 'docs/LEAD-INBOX-SETUP.md'), 'utf8');
ok(/\*\*crm@grayco-cs\.com\*\*/.test(doc) && fs.existsSync(path.join(BUILD, 'docs/CRM-INBOX-SETUP.md')), 'docs: crm@ in the address table, CRM-INBOX-SETUP.md');

if (browser) await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
