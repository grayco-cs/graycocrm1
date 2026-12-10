// test_MAILQUOTE2.mjs <build-dir> — patch MAILQUOTE2 (owner 12/10, a job's "💲 Bids received": an e-mailed sub bid forwarded to bids@ —
// "this is for belltower not this job", and "$166,460 summed — the lines added up" read from the sub's e-mail signature).
// The fixture is the sub's REAL signature shape (Gmail: name, company, street, a Google-Maps link under the street and under the town, the
// phone with its URL form) with FAKE phone / address / zip digits. Offline: pure libraries, then the REAL bid-inbox.js / subportal.js on
// qaa_world's in-memory Supabase (no browser).
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const L = f => require(path.join(BUILD, 'netlify/functions/_lib', f));
const MQ = L('mailquote.js'), SB = L('subbids.js'), BS = L('bidshow.js'), MV = L('bidmove.js'), EBR = L('emailbidread.js'), MN = L('mailnoise.js');

/* the signature, as Gmail sends it in plain text (fake digits) */
const SIG = `Peyton Hill
Peyton Hill Excavating
41 County Road 512
<https://www.google.com/maps/search/41+County+Road+512+Wynne,+AR+72999?entry=gmail&source=g>
Wynne, AR 72999
<https://www.google.com/maps/search/41+County+Road+512+Wynne,+AR+72999?entry=gmail&source=g>
(501) 555-0199 <(501)%20555-0199>`;
const BODY = 'Appreciate you letting us give you a quote! Let us know if you have any questions.\n\n' + SIG;
const FWD = '\n\n---------- Forwarded message ---------\nFrom: Peyton Hill <peyton@demoexcavating.test>\nDate: Fri, Dec 4, 2026 at 3:12 PM\nSubject: Quote\nTo: <owner@grayco-cs.com>\n\n' + BODY + '\n';
const PDF = { name: 'Peyton Hill Excavating Quote.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf' };

/* ── B) the amount ── */
const q = MQ.read(BODY, { subject: 'Quote' });
ok('B1 the signature is never money: no total, no lines (was "$166,460 summed" from the street, the maps links, the zip and the phone)', q.total === null && q.items.length === 0 && q.alternates.length === 0 && q.totalSource === 'none', q);
ok('B2 the bidder still comes from the signature (name, company, phone)', q.bidder.name === 'Peyton Hill' && q.bidder.company === 'Peyton Hill Excavating' && q.bidder.phone === '(501) 555-0199', q.bidder);
['41 County Road 512', '<https://www.google.com/maps/search/41+County+Road+512+Wynne,+AR+72999?entry=gmail&source=g>', 'Wynne, AR 72999', '(501) 555-0199 <(501)%20555-0199>', 'Cell: 501-555-0100', 'peyton@demoexcavating.test', 'https://demoexcavating.test']
  .forEach((l, i) => ok('B3.' + (i + 1) + ' contact line, not a price: ' + l.slice(0, 40), MN.contactLine(l)));
ok('B4 real lines are not contact lines', !MN.contactLine('Excavation and grading: $48,500') && !MN.contactLine('Bell Tower Hunting Club') && !MN.contactLine('Building 1 - 12 units'));
const rec = { id: 'sbe_ph', sub: { name: 'Peyton Hill', email: 'peyton@demoexcavating.test' }, subject: 'Quote', text: BODY, files: [PDF], fwdBy: { email: 'owner@grayco-cs.com', name: 'Demo Owner' } };
const v0 = MQ.view(rec);
ok('B5 with the quote PDF not read yet: no number — "Amount not found — check the attachment"', v0.amount === null && v0.notFound === 'Amount not found — check the attachment' && v0.check && MQ.crmView(v0).notFound === v0.notFound, { a: v0.amount, n: v0.notFound });
ok('B6 the attached quote is queued for the document reader (the existing e-mailed-bid reader)', EBR.needs(rec) && EBR.fileOf(rec).name === PDF.name);
const v1 = MQ.view(Object.assign({}, rec, { read: { status: 'read', total: 23850, file: PDF.name, lines: [{ desc: 'Excavation', amount: 15850 }, { desc: 'Gravel base', qty: 200, unit: 'TN', unitPrice: 40, amount: 8000 }] } }));
ok('B7 once read: the ATTACHMENT\'s total ($23,850, its lines) — "read from the attached file"', v1.amount === 23850 && v1.totalSource === 'file' && v1.items.length === 2 && !v1.check, { a: v1.amount, s: v1.totalSource });
const v2 = MQ.view(Object.assign({}, rec, { text: 'Price is $19,000 roughly.\n\n' + SIG, read: { status: 'read', total: 23850, file: PDF.name, lines: [] } }));
ok('B8 the attachment wins over a price typed in the body (the body\'s shown as a note, not used)', v2.amount === 23850 && v2.totalSource === 'file' && v2.bodyTotal === 19000 && /19,000/.test(v2.mismatchText), { a: v2.amount, b: v2.bodyTotal, m: v2.mismatchText });
ok('B9 again: never queued twice once read', !EBR.needs(Object.assign({}, rec, { read: { status: 'read', total: 1 } })));
const v3 = MQ.view(Object.assign({}, rec, { text: 'Our number: 18500\n\n' + SIG }));
ok('B10 a bare body number (no $) with a quote file not read yet → not used: no amount until the file is read', v3.amount === null && v3.bodyTotal === 18500, { a: v3.amount, b: v3.bodyTotal });
/* no attachment: the body as before, $ prices only; bare numbers only on a line that clearly prices something, never summed from junk */
const q4 = MQ.read('Excavation: $12,400\nGravel: $3,100\n\n' + SIG);
ok('B11 no attachment, $ lines → summed $15,500 (the signature adds nothing)', q4.total === 15500 && q4.items.length === 2, q4.items);
const q5 = MQ.read('Labor: 4500\nMaterial - 2200\n41 County Road 512\nLot 160\n\nThanks,\n' + SIG);
ok('B12 bare numbers: "Labor: 4500" / "Material - 2200" count (flagged ❓), the street / "Lot 160" never', q5.total === 6700 && q5.check && q5.items.length === 2, q5.items);
const q6 = MQ.read('63 County Road 160\n%20318-7542>\nSee you Monday\n\n' + SIG);
ok('B13 nothing real → no amount (no number made up)', q6.total === null && q6.items.length === 0, q6);
const old = MQ.read('Cabinets and Installation: $41400\nGranite Tops: $32,956\nTotal Per Building: $74,356\n\nJane Sample\nSample Kitchen & Bath\n(555)237-4759');
ok('B14 the owner\'s 12/3 typed quote still reads the same ($74,356 stated)', old.total === 74356 && old.totalSource === 'stated' && old.bidder.phone === '(555)237-4759', old);

/* ── A) the job ── */
const JOBS = [
  { id: 'j_desoto', title: 'DeSoto County Search and Rescue Building Asphalt Paving', po: '', address: '', invited: ['peyton@demoexcavating.test'] },
  { id: 'j_bell', title: 'Bell Tower Hunting Club - Clubhouse', po: 'E552', address: '1 Bell Tower Ln', invited: ['peyton@demoexcavating.test'] },
  { id: 'j_google', title: 'Google Office DC - West Memphis, AR - Storm Drainage', po: '', address: '', invited: [] },
  { id: 'j_cr', title: 'Riverside Shop', po: '', address: '3 County Rd', invited: [] }];
const mail = SB.unforward({ from: { email: 'owner@grayco-cs.com', name: 'Demo Owner' }, subject: 'Fwd: Quote', text: FWD, files: [PDF] });
ok('A1 the staff forward: the sub is the bidder (Peyton Hill), the owner the forwarder', mail.from.email === 'peyton@demoexcavating.test' && mail.fwdBy.email === 'owner@grayco-cs.com', mail.from);
ok('A2 a vague body ("Appreciate you letting us give you a quote!") names no job → NO job (was: a job whose name shares "county" + "search" with the Google-Maps link)', SB.matchJobNoted(mail, JOBS) === null, SB.matchJobNoted(mail, JOBS));
const jt = MN.jobText(FWD);
ok('A3 the words that can name a job have no signature, links, town or phone', !/county|maps|wynne|555|google/i.test(jt) && /Appreciate you letting us/.test(jt), jt);
ok('A4 a street key is whole words ("3 county" is not inside "63 county")', SB.matchJob({ from: { email: 'x@demo.test' }, subject: 'bid', text: 'Our yard is at 63 County Road. Price $5,000' }, JOBS) === null);
const named = SB.matchJobNoted(Object.assign({}, mail, { subject: 'Quote - Bell Tower Hunting Club' }), JOBS);
ok('A5 the job named in the subject → that job (Bell Tower)', named && named.job.id === 'j_bell', named);
const noted = SB.matchJobNoted(Object.assign({}, mail, { staffNotes: [{ by: { email: 'owner@grayco-cs.com' }, text: 'this is for belltower hunting club' }] }), JOBS);
ok('A6 the job named in GrayCo\'s forward note → that job', noted && noted.job.id === 'j_bell', noted);
ok('A7 the job named in the quoted thread (a reply to GrayCo\'s "Bid Request – Bell Tower Hunting Club – Sitework") → that job', (SB.matchJob({ from: { email: 'peyton@demoexcavating.test' }, subject: 'RE: Bid Request', text: 'Appreciate it!\n\nThanks,\n' + SIG + '\n\nOn Tue, Dec 1, 2026 at 9:00 AM Demo Owner <owner@grayco-cs.com> wrote:\n> Bid Request – Bell Tower Hunting Club – Sitework\n> Please quote the sitework.' }, JOBS) || {}).job?.id === 'j_bell');
ok('A8 the PO in the e-mail → that job', (SB.matchJob({ from: { email: 'x@demo.test' }, subject: 'Proposal PO E552', text: '$5,000' }, JOBS) || {}).job?.id === 'j_bell');
/* a record already stored on the wrong job by the old guess → off it at load time (nothing written), Needs a job */
const stored = { id: 'sbe_ph', jobId: 'j_desoto', jobTitle: JOBS[0].title, match: 'invited, title', status: 'matched', sub: { name: 'Peyton Hill', email: 'peyton@demoexcavating.test' }, subject: 'Quote', text: BODY, files: [PDF] };
const st = BS.settle(stored, JOBS);
ok('A9 stored on the wrong job by the old scored guess → "Needs a job" at load time, the job it had kept (wasJob); the stored record untouched', !st.jobId && st.needsJob && st.status === 'unmatched' && st.wasJob.jobId === 'j_desoto' && stored.jobId === 'j_desoto', st);
ok('A10 a job a person picked stays', BS.settle(Object.assign({}, stored, { match: 'picked by est@grayco-cs.com' }), JOBS).jobId === 'j_desoto');
ok('A11 a guess the e-mail backs (its name is in the subject) stays', BS.settle(Object.assign({}, stored, { jobId: 'j_bell', match: 'title', subject: 'Bell Tower Hunting Club quote' }), JOBS).jobId === 'j_bell');
ok('A12 GrayCo\'s note / exact matches stay', BS.settle(Object.assign({}, stored, { match: 'staff note, title' }), JOBS).jobId === 'j_desoto' && BS.settle(Object.assign({}, stored, { match: 'exact PO' }), JOBS).jobId === 'j_desoto');
/* the move */
ok('A13 who may move: admin / owner / office / estimator / PM — by role; plain staff and subs not', MV.canMove({ admin: true }) && MV.canMove({ office: true }) && MV.canMove({ role: 'estimator' }) && MV.canMove({ role: 'pm' }) && MV.canMove({ role: 'Project Manager' }) && !MV.canMove({ role: 'staff' }) && !MV.canMove({ role: 'sub' }) && !MV.canMove(null));
const mx = JSON.parse(JSON.stringify(stored));
const m1 = MV.apply(mx, { jobId: 'j_bell', jobTitle: 'Bell Tower Hunting Club - Clubhouse' }, { email: 'est@grayco-cs.com', name: 'Demo Estimator' }, 'owner: this is for belltower');
ok('A14 moved: on Bell Tower, the move kept (who / when / from → to / why); the e-mail and its file untouched', m1.ok && mx.jobId === 'j_bell' && mx.match === 'picked by est@grayco-cs.com' && mx.jobLog.length === 1 && mx.jobLog[0].from.jobId === 'j_desoto' && mx.jobLog[0].to.jobId === 'j_bell' && mx.jobLog[0].byName === 'Demo Estimator' && mx.text === BODY && mx.files.length === 1, mx);
MV.apply(mx, { jobId: '' }, { email: 'est@grayco-cs.com' });
ok('A15 back to Needs a job: unmatched, both moves kept (archive, never purge)', !mx.jobId && mx.status === 'unmatched' && mx.jobLog.length === 2, mx.jobLog);
ok('A16 an awarded bid is not moved', !MV.apply({ jobId: 'j_bell', awarded: true }, { jobId: 'j_desoto' }, { email: 'e@grayco-cs.com' }).ok);

/* ── the CRM patch ── */
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok('P1 index.html carries patch MAILQUOTE2 (Needs a job, ↔ Move to another job, the not-found text, no alert in it)', html.includes('__GC_PATCH_MAILQUOTE2__') && html.includes('⚠ Needs a job') && html.includes('↔ Move to another job') && html.includes('W._gcSbCanMove') && html.includes('Amount not found — check the attachment'));
const tmp = path.join(fs.mkdtempSync('/tmp/mq2-'), 'i.html'); fs.writeFileSync(tmp, html);
const rerun = execFileSync('python3', [path.join(BUILD, 'tools/patch_MAILQUOTE2.py'), tmp]).toString();
ok('P2 the patch is idempotent ("already patched")', /already patched/.test(rerun) && fs.readFileSync(tmp, 'utf8') === html, rerun);
const sp = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), main = (/assets\/(index-[\w-]+\.js)/.exec(sp) || [])[1];
const bundle = main ? fs.readFileSync(path.join(BUILD, 'subportal/assets', main), 'utf8') : '';
ok('P3 the built bid site has the move control on e-mailed bid cards and the not-found text', bundle.includes('email-bid-move') && bundle.includes('Move to another job') && bundle.includes('Amount not found'), main);

/* ── the functions, end to end (in-memory Supabase) ── */
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow } = W;
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const OWN = 'owner@grayco-cs.com', PLAIN = 'helper@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: PLAIN, name: 'Demo Helper', role: 'staff', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_own', email: OWN }); ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
putRow('users', 'st_h', { id: 'st_h', email: PLAIN, name: 'Demo Helper', role: 'admin', approved: true }, { user_id: 'st_h', email: PLAIN }); ACC[PLAIN] = { pw: 'Helper-Pass-1', id: 'auth-st_h' };
const OT = tokOf(OWN), HT = tokOf(PLAIN);
for (const j of JOBS) putRow('jobs', j.id, { id: j.id, title: j.title, poNumber: j.po, address: j.address, status: 'open', visibility: 'private', draft: false, createdAt: ago(300) }, { job_id: j.id });
putRow('invites', 'inv_ph', { id: 'inv_ph', jobId: 'j_desoto', email: 'peyton@demoexcavating.test' }, { job_id: 'j_desoto', email: 'peyton@demoexcavating.test' });
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
if (BI._test.resetKvTable) BI._test.resetKvTable();
await BI._test.processEvent({ type: 'email.received', data: { from: 'Demo Owner <' + OWN + '>', to: ['bids@grayco-cs.com'], subject: 'Fwd: Quote', text: FWD, message_id: '<ph1@demo.test>', headers: [], created_at: new Date().toISOString(),
  attachments: [{ filename: PDF.name, content_type: 'application/pdf', content: pdfBuf.toString('base64'), size: pdfBuf.length }] } }, { inline: true });
const x = em().find(y => y.sub && y.sub.email === 'peyton@demoexcavating.test');
ok('F1 the forwarded vague e-mail is NOT put on a job (the invited DeSoto job included) — unmatched, its PDF kept', !!x && !x.jobId && x.status === 'unmatched' && (x.files || []).length === 1, x && { j: x.jobId, s: x.status, m: x.match });
const crm = async (tok, method, body) => { const r = await BI.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://app.local' }, queryStringParameters: { subbids: '1' }, body: body ? JSON.stringify(body) : undefined }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const g = await crm(OT, 'GET');
const gx = (g.b.items || []).find(y => y.id === x.id) || {};
ok('F2 Leads → 📨 Sub bids: it is in "Needs a job" (unmatched) with the chooser\'s jobs, "Amount not found — check the attachment", owner may move', g.code === 200 && gx.status === 'unmatched' && !gx.jobId && g.b.needsJob >= 1 && g.b.canMove === true && (g.b.jobs || []).some(j => j.id === 'j_bell') && gx.quote && gx.quote.amount === null && gx.quote.notFound === 'Amount not found — check the attachment', { code: g.code, s: gx.status, q: gx.quote && [gx.quote.amount, gx.quote.notFound], n: g.b.needsJob });
const h1 = await crm(HT, 'POST', { op: 'assign', id: x.id, jobId: 'j_bell' });
ok('F3 plain staff (role "staff") cannot move / pick: refused, nothing changed', h1.code === 400 && /admin, the office, an estimator or a project manager/.test(h1.b.error || '') && !em().find(y => y.id === x.id).jobId, h1);
const a1 = await crm(OT, 'POST', { op: 'assign', id: x.id, jobId: 'j_bell', jobTitle: 'anything' });
const x1 = em().find(y => y.id === x.id);
ok('F4 the owner picks Bell Tower: on it (title from the job itself), the pick kept on the record', a1.code === 200 && x1.jobId === 'j_bell' && x1.jobTitle === 'Bell Tower Hunting Club - Clubhouse' && (x1.jobLog || []).length === 1 && x1.jobLog[0].by === OWN, { a1, j: x1.jobId, l: x1.jobLog });
const bad = await crm(OT, 'POST', { op: 'assign', id: x.id, jobId: 'j_nope' });
ok('F5 a job that does not exist is refused', bad.code === 400 && em().find(y => y.id === x.id).jobId === 'j_bell', bad);
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const ld = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
const card = ld.find(b => b.id === 'em_' + x.id);
ok('F6 the bid site: the e-mailed bid card is on Bell Tower, amount not read (never a made-up number)', !!card && card.jobId === 'j_bell' && card.amountUnread === true, card && { j: card.jobId, a: card.amount, u: card.amountUnread });
const mv = await call(OT, { action: 'email-bid-move', id: 'em_' + x.id, jobId: 'j_google' });
const x2 = em().find(y => y.id === x.id);
ok('F7 bid site "↔ Move to another job" (owner): moved, both moves kept on the record', mv.code === 200 && mv.b.to === 'j_google' && x2.jobId === 'j_google' && x2.jobLog.length === 2 && x2.jobLog[1].from.jobId === 'j_bell', { mv, l: x2.jobLog });
const mvBack = await call(OT, { action: 'email-bid-move', id: 'em_' + x.id, jobId: 'j_bell' });
ok('F8 moved back to Bell Tower; three moves kept, the e-mail itself unchanged', mvBack.code === 200 && em().find(y => y.id === x.id).jobId === 'j_bell' && em().find(y => y.id === x.id).jobLog.length === 3 && em().find(y => y.id === x.id).text === x.text);
const SUBE = 'sub@demosub.test'; putRow('users', 'u_sub', { id: 'u_sub', email: SUBE, role: 'sub', approved: true, name: 'Demo Sub' }, { user_id: 'u_sub', email: SUBE }); ACC[SUBE] = { pw: 'Sub-Pass-1', id: 'auth-u_sub' };
const sm = await call(tokOf(SUBE), { action: 'email-bid-move', id: 'em_' + x.id, jobId: 'j_google' });
ok('F9 a sub cannot move (or see) e-mailed bids', sm.code === 403 && em().find(y => y.id === x.id).jobId === 'j_bell', sm);
ok('F10 nothing was e-mailed to the sub', !MAIL.some(m => JSON.stringify(m.to || '').includes('peyton@')));

console.log('MAILQUOTE2 ' + R.filter(Boolean).length + '/' + R.length);
process.exit(R.every(Boolean) ? 0 : 1);
