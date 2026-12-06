// test_PORTALDOCS2.mjs [build-dir] — patch PORTALDOCS2: 📄 Post a document / ➕ Make a document / ✍️ sign in the portal (owner 12/2).
// Offline: custportal_world.mjs fakes Supabase / Resend (no real e-mail); the REAL doc-post.js, _lib/docpost.js, _lib/subsign.js,
// _lib/lien.js, lien.js, portal-sign.js; small made-up PDFs (custportal_world pdfOf). A Playwright part drives the CRM block
// (tools/portaldocs2_block.html) against the real functions (page.route → the handlers in this process).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const S = W.S, PM = { authorization: 'Bearer good-pm' };
const fn = n => require(path.join(build, 'netlify/functions', n));
const SS = fn('_lib/subsign.js'), LN = fn('_lib/lien.js'), LH = fn('lien.js'), DP = fn('_lib/docpost.js');
const pdftext = fn('_lib/pdftext.js');

W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
/* the world's storage GET answers JSON text; a binary file needs its bytes (only in this test) */
{ const f0 = globalThis.fetch; globalThis.fetch = async function(u, o){ const url = String(u && u.url || u), m = /\/storage\/v1\/object\/crm-files\/([^?]+)$/.exec(url);
  if (m && (!o || !o.method || o.method === 'GET') && W.FILES[m[1]]) { const b = W.FILES[m[1]].bytes; return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), json: async () => ({}), text: async () => '' }; }
  return f0.apply(this, arguments); }; }
const pauseLib = fn('_lib/pause.js');
W.fullClock();   /* the papers are signed "on Dec 2": new Date() (portal-sign's signedAt) follows the simulated day too, not the real one */
W.setAt('2026-12-02T18:00:00Z');   /* a Wednesday, noon Central */
/* a second job at the same street address (another city) — the address alone is not certain; a second sub with an e-mail */
const jobs = W.get('projects');
jobs.push({ id: 'PTWIN', name: 'Twin Address — Deck', client: 'Twin Owner', clientEmail: 'twin.owner@example.com', address: '123 Sample St, Germantown, TN 38138', autoPO: 'T7007', pm: S.pm.name, status: 'active',
  subs: [{ id: 'PS9', subId: 'SUB2', name: 'Juan Drywall LLC', trade: 'Drywall' }] });
jobs[0].subs.push({ id: 'PS2', subId: 'SUB2', name: 'Juan Drywall LLC', trade: 'Drywall' });
W.put('projects', jobs);
W.put('subs', [{ id: 'SUB1', name: S.sub, contact: 'Rory Lane', phone: '901-555-0300', email: 'rory@ridgeline.test' }, { id: 'SUB2', name: 'Juan Drywall LLC', contact: 'Juan Perez', email: 'juan@drywall.test' }]);
const invs = W.get('invs'); invs.push({ id: 'INVSUB2', pid: S.pid, type: 'sub', sub: 'Juan Drywall LLC', subId: 'SUB2', amt: 4200, status: 'Paid', invNum: 'JD-12', paidDate: '2026-11-27', checkNo: '10455' }); W.put('invs', invs);
const custEmails = ['sample.customer@example.com', 'twin.owner@example.com', 'other.person@example.com'];
const pdf = (title, lines) => W.storeFile(W.pdfOf(title, lines), 'pdf', 'application/pdf');
const read = async (items, extra) => (await W.handlerCall('doc-post', Object.assign({ action: 'read', items }, extra || {}), PM)).data;

console.log('A. reading + matching (the existing PDF reader, offline)');
const LW = pdf('Conditional Waiver and Release on Progress Payment', ['Claimant: Juan Drywall LLC', 'PO S1001', 'Project address: 123 Sample St, Memphis, TN 38103', 'Through date: 11/27/2026', 'Amount of this payment: $4,200.00']);
const AMB = pdf('Unconditional Waiver and Release on Final Payment', ['Claimant: Juan Drywall LLC', 'Project address: 123 Sample St', 'Amount of this payment: $900.00']);
const CON = pdf('Construction Contract', ['Owner / Customer: Sample Customer', 'PO S1001', 'Property address: 123 Sample St, Memphis, TN 38103', 'Contract amount: $48,250.00']);
const PLN = pdf('Kitchen floor plans sheet A-1', ['PO S1001', 'Drawings for the kitchen']);
let r = await read([{ ref: LW, name: 'waiver-juan.pdf', mime: 'application/pdf' }]);
const m1 = r.items && r.items[0] && r.items[0].match;
ok(m1 && m1.certain && m1.job.pid === S.pid && /PO S1001/.test(m1.job.why) && m1.sub.id === 'SUB2' && m1.kind === 'lien', 'a lien waiver with a PO and the sub\'s name: CERTAIN — the job (by PO) and the sub', m1);
ok(m1 && m1.dest.sub === true && m1.dest.customer === false && m1.needsSign === true && r.items[0].read.amount === 4200, 'it goes to that sub only (never the customer), ✍️ needs signature on, the amount read', m1 && m1.dest);
r = await read([{ ref: AMB, name: 'waiver.pdf', mime: 'application/pdf' }]);
const m2 = r.items[0].match;
if (process.env.DBG) console.log(JSON.stringify(m2.job));
ok(!m2.certain && m2.question && m2.question.kind === 'job' && m2.question.ask === 'Which job is this for?' && m2.question.choices.length >= 2 && m2.question.choices.length <= 3, 'an address two jobs share (no PO): not certain — exactly one question, "Which job is this for?", the top choices', m2.question);
ok(m2.dest.sub === true && !m2.job.pid, 'nothing is picked for it (not ticked)');
r = await read([{ ref: CON, name: 'contract.pdf', mime: 'application/pdf' }], { subId: 'SUB2' });
const m3 = r.items[0].match;
ok(m3.audience === 'customer' && m3.dest.sub === false && m3.dest.customer === true, 'a customer contract never goes to a sub — even posted from that sub\'s sheet', m3.dest);
r = await read([{ ref: LW, name: 'a.pdf', mime: 'application/pdf' }, { ref: PLN, name: 'plans.pdf', mime: 'application/pdf' }, { ref: CON, name: 'c.pdf', mime: 'application/pdf' }]);
ok(r.items.length === 3 && r.items.every(x => x.ok) && r.items[1].match.dest.subs === true && r.items[1].match.dest.customer === false, 'several files at once — each read; plans → the job\'s subs', r.items.map(x => [x.match.kind, x.match.dest]));
ok((await W.handlerCall('doc-post', { action: 'read', items: [] }, {})).status === 401, 'staff only (no sign-in → 401)');
ok(fn('doc-post.js')._t.canPost({ ok: true, role: 'crew' }) === false && fn('doc-post.js')._t.canPost({ ok: true, role: 'marketing' }) === false && fn('doc-post.js')._t.canPost({ ok: true, role: 'staff' }) === true, 'gated by role: never crew / marketing');

console.log('B. ✍️ needs signature → the sub\'s portal + the e-mail with the PORTAL link (the existing gate)');
const sp = b => W.handlerCall('doc-post', Object.assign({ action: 'sign-post' }, b), PM);
W.RESEND.length = 0;
let c1 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'lien', title: 'Lien waiver — conditional progress', docRef: LW, docName: 'waiver-juan.pdf', amount: 4200, invId: 'INVSUB2', through: '2026-11-27' })).data;
ok(c1.ok && c1.mail === 'waiting_approval', 'the first paper to this sub: its e-mail waits on ✅ Approvals', c1);
const aq = () => W.get('gc_approval_queue') || [];
const it1 = aq().find(x => x.kind === 'sub_sign_request' && (x.meta || {}).subSignId === c1.id);
ok(it1 && it1.to === 'juan@drywall.test' && /#job=PSAMPLE1&(amp;)?sign=ss_/.test(it1.html) && /Sign in your GrayCo portal/.test(it1.html) && !/lien\?t=|\/sign\?|token=/.test(it1.html), 'the e-mail\'s button is "Sign in your GrayCo portal" — a deep link to that paper on that job; no sign page of its own', it1 && it1.html.slice(0, 300));
let fs1 = await SS.forSub({ id: 'SUB2' }, [S.pid]);
ok(fs1.some(x => x.id === c1.id && x.status === 'pending'), 'the sub\'s portal shows it ✍️ waiting for their signature (already, while the e-mail waits)', fs1);
ok(!(await SS.forSub({ id: 'SUB1' })).some(x => x.id === c1.id), 'another sub never sees it');
ok(W.RESEND.length === 0, 'nothing e-mailed yet');
/* ✅ Approvals approves it (portal.js approvalAction → subsign.onApproved) */
const PJS = fs.readFileSync(path.join(build, 'netlify/functions/portal.js'), 'utf8');
ok(/item\.kind\) === 'sub_sign_request'\) return require\('\.\/_lib\/subsign\.js'\)\.onApproved/.test(PJS), 'portal.js sends an approved sub_sign_request through subsign.onApproved');
const ap = await SS.onApproved(it1);
ok(ap.ok && W.RESEND.length === 1 && W.RESEND[0].to[0] === 'juan@drywall.test' && /#job=PSAMPLE1&amp;sign=|#job=PSAMPLE1&sign=/.test(W.RESEND[0].html), 'approved → the e-mail goes to the sub with the portal link', W.RESEND.map(x => x.to));
const LW2 = pdf('Sub agreement', ['Subcontractor: Juan Drywall LLC', 'PO S1001', 'Scope: drywall']);
let c2 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'sub_agreement', title: 'Sub agreement — drywall', docRef: LW2, docName: 'agreement.pdf', amount: 9100 })).data;
ok(c2.ok && c2.mail === 'sent' && W.RESEND.length === 2, 'the second paper to the same sub goes out by itself (no approval)', c2);
const pausedSave = W.get('gc_automation_pause'); W.put('gc_automation_pause', { on: true }); try { pauseLib.reset(); } catch (e) {}
let cP = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'work_order', title: 'Work order #4', docRef: LW2, docName: 'wo4.pdf' })).data;
W.put('gc_automation_pause', pausedSave || { on: false }); try { pauseLib.reset(); } catch (e) {}
ok(cP.ok && /held/.test(cP.mail) && W.RESEND.length === 2, 'data-entry mode: posted, nothing sent (held)', cP);

console.log('C. signing in the portal → signed copy, pay list, staff notice');
const SIGN = (id, extra) => Object.assign({ id, name: 'Juan Perez', title: 'Owner', agree: true, esignConsent: { agree: true, version: 'v1' }, strokes: [[[10, 10], [60, 40]]] }, extra || {});
const ctx = { sub: { id: 'SUB2' }, ip: '10.9.8.7', ua: 'test', cleanStrokes: s => s };
ok((await SS.sign(ctx, SIGN(c1.id, { esignConsent: null }))).status === 400, 'no E-SIGN consent → not signed');
ok((await SS.sign({ sub: { id: 'SUB1' }, ip: 'x' }, SIGN(c1.id))).status === 404, 'another sub cannot sign it');
W.RESEND.length = 0;
const sg = await SS.sign(ctx, SIGN(c1.id));
ok(sg.ok && sg.copy, 'the sub signs in the portal', sg);
const rec1 = (W.get(SS.KEY) || []).find(x => x.id === c1.id);
const ref = await SS.fileRef({ id: 'SUB2' }, c1.id, 'signed');
const bytes = ref && W.FILES[ref.replace('sb:crm-files/', '')] && W.FILES[ref.replace('sb:crm-files/', '')].bytes;
const words = bytes ? pdftext.text(bytes) : '';
if (process.env.DBG) console.log(words);
ok(rec1.status === 'signed' && bytes && /Juan Perez/.test(words) && /Date and time: (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 2026/.test(words) && /E-SIGN/.test(words) && /10\.9\.8\.7/.test(words), 'the signed copy (PDF) has the signature, the date, the IP and the E-SIGN record', words.slice(0, 400));
fs1 = await SS.forSub({ id: 'SUB2' }, [S.pid]);
ok(fs1.some(x => x.id === c1.id && x.status === 'signed' && x.signedAt === '2026-12-02'), 'the portal shows it "✅ Signed <date>" (⬇ Download signed copy)', fs1.find(x => x.id === c1.id));
const lw = (W.get(LN.KEY) || []).find(x => x.id === 'LWc_INVSUB2');
ok(lw && lw.status === 'signed' && lw.file && lw.file.ref === ref, 'the pay-list check\'s waiver is signed with the copy ("⚠ no lien waiver yet" clears)', lw);
ok((W.get('gc_office_tasks') || []).some(t => /^subsign_done_/.test(t.id)), 'the PM / office get the staff notice (to-do)');
ok(W.RESEND.length === 1 && /download your copy in the portal|Download signed copy/i.test(W.RESEND[0].html) && !(W.RESEND[0].attachments || []).length, 'a short "Signed — download your copy in the portal" e-mail to the sub (no attachment)');
const forCrm = await SS.signedForCrm();
ok(forCrm.some(x => x.id === c1.id && x.ref === ref && x.pid === S.pid), 'the CRM files the signed copy on the job\'s documents (doc-post \'signed\')');

console.log('D. the version rule through this path + ↩ Undo');
const v2 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'sub_agreement', title: 'Sub agreement — drywall (revised)', docRef: LW2, docName: 'agreement2.pdf', amount: 9300 })).data;
ok(v2.ok && v2.note === 'Replaces the unsigned Sub agreement v1' && v2.version === 2, 'unsigned v1 → "Replaces the unsigned Sub agreement v1"', v2);
let old = (await SS.forSub({ id: 'SUB2' })).find(x => x.id === c2.id);
ok(old && old.status === 'replaced' && old.replacedBy === v2.id, 'the old one is archived as replaced, pointing to v2 (its e-mail link opens "replaced — sign the new one")', old);
const sOld = await SS.sign(ctx, SIGN(c2.id));
ok(sOld.ok === false && sOld.replaced && sOld.to === v2.id && /replaced — sign the new one/.test(sOld.error), 'a replaced version cannot be signed', sOld);
ok((await SS.sign(ctx, SIGN(v2.id))).ok, 'v2 signs');
const v3 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'sub_agreement', title: 'Sub agreement — drywall v3', docRef: LW2, docName: 'agreement3.pdf' })).data;
ok(v3.ok && v3.note === 'Sub agreement v2 is signed — this is added as v3' && (await SS.forSub({ id: 'SUB2' })).find(x => x.id === v2.id).status === 'signed', 'signed v2 stays; v3 is added beside it', v3);
W.RESEND.length = 0;
const u1 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'work_order', title: 'Work order #9', docRef: LW2, docName: 'wo9.pdf', holdMs: 180000 })).data;
ok(u1.ok && u1.mail === 'held_undo' && W.RESEND.length === 0, 'an automatic post holds its notice for the 3-minute ↩ Undo', u1);
const un = (await W.handlerCall('doc-post', { action: 'undo', id: u1.id }, PM)).data;
ok(un.ok && (W.get(SS.KEY) || []).find(x => x.id === u1.id).status === 'void' && !(await SS.forSub({ id: 'SUB2' })).some(x => x.id === u1.id), 'Undo: archived (void, never deleted) and off the portal', un);
await W.handlerCall('doc-post', { action: 'release', id: u1.id }, PM);
ok(W.RESEND.length === 0, 'nothing went out for the undone paper');
const u2 = (await sp({ pid: S.pid, subId: 'SUB2', kind: 'work_order', title: 'Work order #10', docRef: LW2, docName: 'wo10.pdf', holdMs: 180000 })).data;
await W.handlerCall('doc-post', { action: 'release', id: u2.id }, PM);
ok(W.RESEND.length === 1 && W.RESEND[0].to[0] === 'juan@drywall.test', 'after the 3 minutes (release) the notice goes out');

console.log('E. lien waivers from the pay list: the e-mail links to the portal; old links redirect; signing only in the portal');
const LD = () => ({ projects: W.get('projects'), subs: W.get('subs'), vendors: [], users: W.get('users') });
const lr = await LN.request({ kind: 'conditional', invId: 'INVSUB', invNum: 'SUB-77', pid: S.pid, sub: S.sub, subId: 'SUB1', amount: 8765.43, viaApproval: true, by: 'test' }, LD());
const li = aq().find(x => x.kind === 'sub_lien_request' && (x.meta || {}).waiverId === 'LWc_INVSUB');
ok(lr.ok && li && /#job=PSAMPLE1&(amp;)?sign=lw%3ALWc_INVSUB/.test(li.html) && /Sign in your GrayCo portal/.test(li.html) && !/lien\?t=/.test(li.html), 'the pay-list lien request e-mail links into the portal (no sign page)', li && li.html.slice(0, 200));
const tok = 'OLDTOKEN_' + 'x'.repeat(20);
const wl = W.get(LN.KEY); wl.find(x => x.id === 'LWc_INVSUB').tokenHash = LN.hash(tok); W.put(LN.KEY, wl);
const g = await LH.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { t: tok }, body: '' });
ok(g.statusCode === 302 && /#job=PSAMPLE1&sign=lw%3ALWc_INVSUB/.test(g.headers.Location), 'an old sign link (before this change) redirects into the portal paper', g.headers);
const pst = await LH.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'sign', t: tok, name: 'Rory Lane' }) });
ok(pst.statusCode === 410 && /GrayCo Portal/.test(JSON.parse(pst.body).error), 'signing on the old page is refused — sign in the portal', pst.body);
const wl2 = W.get(LN.KEY); wl2.find(x => x.id === 'LWc_INVSUB').status = 'sent'; W.put(LN.KEY, wl2);   /* its e-mail went out */
const fsR = await SS.forSub({ id: 'SUB1' }, [S.pid]);
ok(fsR.some(x => x.id === 'lw:LWc_INVSUB' && x.status === 'pending'), 'the waiver waits in the sub\'s portal', fsR);
const sl = await SS.sign({ sub: { id: 'SUB1' }, ip: '10.1.1.1', cleanStrokes: s => s }, SIGN('lw:LWc_INVSUB', { name: 'Rory Lane' }));
const wl3 = (W.get(LN.KEY) || []).find(x => x.id === 'LWc_INVSUB');
ok(sl.ok && wl3.status === 'signed' && wl3.via === 'portal' && wl3.file && /^sb:crm-files\//.test(wl3.file.ref), 'signed in the portal: the waiver is signed (pay list cleared) with its signed copy', wl3 && [wl3.status, wl3.via]);

console.log('F. never the customer');
const allMail = JSON.stringify(W.RESEND) + JSON.stringify(aq().filter(x => /sub_sign_request|sub_lien_request/.test(x.kind)).map(x => x.to));
ok(!custEmails.some(e => allMail.includes(e)), 'no e-mail from this path to a customer');
const PSJ = fs.readFileSync(path.join(build, 'netlify/functions/portal-sign.js'), 'utf8');
ok(/LINK_PH \+ '" style="background:#D4A017/.test(PSJ) || /href="' \+ core\(\)\.LINK_PH/.test(PSJ), 'customer papers to sign: their e-mail\'s button opens the customer portal (unchanged), through ✅ Approvals');

console.log('G. the pages (static) — the sub portal card, the deep link kept through sign-in');
const PA = fs.readFileSync(path.join(build, 'portal-app.js'), 'utf8'), PH = fs.readFileSync(path.join(build, 'portal.html'), 'utf8'), PACC = fs.readFileSync(path.join(build, 'netlify/functions/portal-access.js'), 'utf8');
ok(/Waiting for your signature/.test(PA) && /Download signed copy/.test(PA) && /This document was replaced — sign the new one/.test(PA) && /p-sign-paper/.test(PA) && /esignConsent: esg\.record\(\)/.test(PA), 'portal-app.js: ✍️ Waiting for your signature card, the sign sheet with the E-SIGN consent, ⬇ Download signed copy, replaced → the new one');
ok(/sessionStorage\.setItem\('gc_sign_go'/.test(PH) && /gc_sign_go/.test(PA) && /hashSign\(\)/.test(PA), 'the #sign=<id> link is kept through sign-in, then the paper opens');
ok(/action === 'p-sign-paper'/.test(PACC) && /action === 'p-paper-file'/.test(PACC) && /signPapers: await SSG\(\)\.forSub\(sub, pids\)/.test(PACC) && /s\(d\.subOnly\) && \(!sub \|\| s\(sub\.id\) !== s\(d\.subOnly\)\)/.test(PACC), 'portal-access: sign / ⬇ file actions (their own papers), the home list, a one-sub paper never shows to the job\'s other subs');

{ const IX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(/window\._gcPostDoc\.attach\(sh\.el, \{ pid: pid, before: sh\.body \}\)/.test(IX) && /W\._gcPostDoc\.attach\(sh\.body, \{ pid: s\(p\.id\), subId: sid \}\)/.test(IX) && /📄 Make waiver/.test(IX) && /id = 'gc-hub-postdoc'/.test(IX),
    'the 📄 Post document button: 💎 menu, 👷 Subs & portal (job filled in), Field 🔧 Sub portal (job + sub), 📄 Make waiver on a pay-list check'); }
console.log('H. the CRM: 📄 Post a document (automatic when certain) and ➕ Make a document — in a browser, against the real functions');
let chromium = null; try { chromium = require(W.PW).chromium; } catch (e) {}
if (!chromium) ok(false, 'Playwright is available');
else {
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const i0 = html.indexOf('<script id="gc-patch-portaldocs2">'), blk = html.slice(i0, html.indexOf('</script>', i0) + 9);
  const core = fs.readFileSync(path.join(build, 'docver-core.js'), 'utf8');
  const i1 = html.indexOf('<script id="gc-patch-portaldocs">'), blk1 = html.slice(i1, html.indexOf('</script>', i1) + 9);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const calls = [];
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/.netlify/functions/')) {
      const name = u.pathname.split('/').pop(); let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      calls.push(name + ':' + b.action);
      const out = await W.handlerCall(name, b, PM);
      return route.fulfill({ status: out.status, contentType: 'application/json', body: out.raw || '{}' });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body><div class="gc-hub-panel"></div></body></html>' });
  });
  await page.exposeFunction('nodeStore', async (b64, name) => ({ ref: W.storeFile(Buffer.from(b64, 'base64'), 'pdf', 'application/pdf'), type: 'application/pdf', size: b64.length }));
  await page.exposeFunction('nodePdf', async (title) => Buffer.from(W.pdfOf(title, ['Claimant: Juan Drywall LLC', 'PO S1001', 'Amount of this payment: $4,200.00'])).toString('base64'));
  await page.goto('http://gcpd.test/');
  const crmData = { projects: W.get('projects'), subs: W.get('subs'), vendors: [], invoices: W.get('invs'), projectDocs: [] };
  await page.evaluate(d => {
    window._crm = d; window.__DOCS = []; window.idbGet = async () => window.__DOCS.slice(); window.idbSet = async (k, v) => { window.__DOCS = v.slice(); };
    window._gcMeUser = () => ({ name: 'Dana Rivers', role: 'Project Manager' });
    window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), o.name); };
    window.__gcMakePdf = async (h, t) => { const b = atob(await window.nodePdf(t)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: 'application/pdf' }); };
    window._gcDocLib = { builtins: () => [{ id: 'gcb_lienwv_tn_cond_progress', name: 'Conditional Waiver — Progress Payment (TN)' }, { id: 'gcb_contract', name: 'Construction Agreement' }],
      render: async (id, pid) => ({ page: '<!doctype html><html><body><h1>Conditional Waiver and Release on Progress Payment — Tennessee</h1><table><tr><td>Claimant (who is waiving)</td><td>____________________</td></tr><tr><td>Claimant is the</td><td>☐ Subcontractor ☐ Supplier</td></tr><tr><td>PO / Job #</td><td>S1001</td></tr><tr><td>Through date</td><td>____________</td></tr><tr><td>Amount of this payment</td><td>$ ____________</td></tr></table><p>Sign: ________</p></body></html>' }) };
  }, crmData);
  await page.addScriptTag({ content: core }); await page.addScriptTag({ content: blk1.replace(/^<script[^>]*>|<\/script>$/g, '') }); await page.addScriptTag({ content: blk.replace(/^<script[^>]*>|<\/script>$/g, '') });
  const lwBytes = W.pdfOf('Conditional Waiver and Release on Progress Payment', ['Claimant: Juan Drywall LLC', 'PO S1001', 'Amount of this payment: $4,200.00']).toString('base64');
  const ambBytes = W.pdfOf('Unconditional Waiver and Release on Final Payment', ['Claimant: Juan Drywall LLC', 'Project address: 123 Sample St']).toString('base64');
  const conBytes = W.pdfOf('Construction Contract', ['Owner / Customer: Sample Customer', 'PO S1001']).toString('base64');
  await page.evaluate(([a, b, c]) => {
    const f = (b64, n) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], n, { type: 'application/pdf' }); };
    window._gcPostDoc.open({}); return window._gcPostDoc.files([f(a, 'juan-waiver.pdf'), f(b, 'unknown-waiver.pdf'), f(c, 'contract.pdf')]);
  }, [lwBytes, ambBytes, conBytes]);
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-done],[data-gcpd-q]').length >= 3, null, { timeout: 30000 }).catch(() => {});
  const st = await page.evaluate(() => ({ done: [...document.querySelectorAll('[data-gcpd-done] [data-gcpd-line]')].map(x => x.textContent), qs: [...document.querySelectorAll('[data-gcpd-q]')].map(x => x.textContent),
    docs: window.__DOCS.map(d => ({ name: d.name, portalShare: d.portalShare, shareSubs: d.shareSubs, subOnly: d.subOnly })), text: document.body.innerText }));
  ok(st.done.some(t => /^✅ Lien waiver → Juan Drywall LLC’s portal \(PO S1001\) — ✍️ sent to sign$/.test(t)), 'the CERTAIN lien waiver posted on drop — no click: "✅ Lien waiver → Juan Drywall LLC’s portal (PO S1001) — ✍️ sent to sign"', st.done);
  const jd = st.docs.find(d => d.name === 'juan-waiver.pdf');
  ok(jd && jd.subOnly === 'SUB2' && jd.shareSubs === true && jd.portalShare === false, 'on the job\'s documents, shared with that one sub, never the customer', jd);
  ok(st.qs.length === 1 && /Which job is this for\?/.test(st.qs[0]) && !st.docs.some(d => d.name === 'unknown-waiver.pdf'), 'the unsure one asks exactly one question — and nothing is posted until it is answered', st.qs);
  const cd = st.docs.find(d => d.name === 'contract.pdf');
  ok(st.done.some(t => /^✅ Contract → the customer portal/.test(t)) && cd && !cd.shareSubs && !cd.subOnly, 'the customer contract went to the customer portal — never a sub', cd);
  ok(!/\breview\b|\bconfirm\b/i.test(st.text), 'no "review" / "confirm" wording in the automatic flow');
  /* answer the one question → it posts */
  await page.click('[data-gcpd-card].q [data-gcpd-a="' + S.pid + '"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-done]').length >= 3, null, { timeout: 20000 }).catch(() => {});
  ok(await page.evaluate(() => window.__DOCS.some(d => d.name === 'unknown-waiver.pdf' && d.subOnly === 'SUB2')), 'answering "Which job is this for?" posts it');
  /* ↩ Undo on the certain one */
  const ssBefore = (W.get(SS.KEY) || []).filter(x => x.status === 'pending' && x.subId === 'SUB2').length;
  await page.click('[data-gcpd-done] [data-gcpd-undo]');
  await page.waitForSelector('[data-gcpd-undone]', { timeout: 10000 }).catch(() => {});
  const ud = await page.evaluate(() => ({ t: (document.querySelector('[data-gcpd-undone]') || {}).textContent || '', d: window.__DOCS.find(d => d.name === 'juan-waiver.pdf') }));
  ok(/Undone/.test(ud.t) && ud.d && ud.d.archived === true && ud.d.shareSubs === false && (W.get(SS.KEY) || []).filter(x => x.status === 'pending' && x.subId === 'SUB2').length === ssBefore - 1, 'Undo: archived on the job (not deleted), off the portal, its paper to sign withdrawn', ud);
  /* ➕ Make a document: a TN conditional progress waiver prefilled from the pay-list check */
  await page.evaluate(() => { window._gcPostDoc.make({ pid: 'PSAMPLE1', subId: 'SUB2', invId: 'INVSUB2' }); });
  const pre = await page.evaluate(() => { const c = document.querySelector('[data-gcpd-make-card]'); const v = k => (c.querySelector('[data-gcpd-' + k + ']') || {}).value; return { tpl: v('tpl'), amt: v('amt'), thru: v('thru'), chk: v('chk'), sub: v('sub'), pay: v('pay') }; });
  ok(pre.tpl === 'gcb_lienwv_tn_cond_progress' && pre.amt === '4200' && pre.thru === '2026-11-27' && pre.chk === '10455' && pre.sub === 'SUB2' && pre.pay === 'INVSUB2', 'Make: the TN conditional progress waiver, prefilled from the pay-list check (amount, through date, check #, sub)', pre);
  await page.click('[data-gcpd-make-card] [data-gcpd-fill]');
  await page.waitForSelector('[data-gcpd-frame]');
  await page.waitForTimeout(400);
  const filled = await page.evaluate(() => { const f = document.querySelector('[data-gcpd-frame]'); return f.contentDocument ? f.contentDocument.body.innerText : ''; });
  ok(/Juan Drywall LLC/.test(filled) && /2026-11-27/.test(filled) && /4,200\.00/.test(filled) && /☒ Subcontractor/.test(filled), 'the form is filled (claimant, through date, amount, Subcontractor ticked) and editable', filled.slice(0, 300));
  const n0 = (W.get(SS.KEY) || []).length;
  await page.click('[data-gcpd-pdf]');
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-done]').length >= 3 && !document.querySelector('[data-gcpd-card]:not(.ok):not([data-gcpd-done]) [data-st]') && [...document.querySelectorAll('[data-gcpd-line]')].some(x => /Waiver — Progress/.test(x.parentNode.textContent) || /Conditional Waiver/.test(x.parentNode.textContent)), null, { timeout: 20000 }).catch(() => {});
  const made = (W.get(SS.KEY) || []).slice(n0).find(x => x.kind === 'lien' && x.subId === 'SUB2');
  ok(made && made.invId === 'INVSUB2' && made.amount === 4200 && made.status === 'pending', 'the made waiver went straight to the post with ✍️ Needs signature on (for the pay-list check)', made);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll at phone width');
  await browser.close();
}
console.log('PORTALDOCS2: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
