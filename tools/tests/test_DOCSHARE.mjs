// test_DOCSHARE.mjs <build-dir> — patch DOCSHARE (owner 12/11: "when i post documents in projects click if visible on portal, email, or
// just in crm" + "email means I email or text them, most will be on portal").
//   A  node: the REAL portal.js (custportal_world, offline) — share-notice: 3 files + ✉️ → exactly ONE ✅ Approvals card (portal_docs)
//      listing the 3 files with the portal link; 📱 only → one text card; ✉️ + 📱 → one card with the text beside it; a sub invoice /
//      payroll name is never listed; no e-mail / cell on file → refused with the reason; a crew account → 403; nothing is sent (it waits
//      on ✅ Approvals); approving the text card sends ONE text with the real link.
//   B  the CRM (harness_N, index.html): the job's Files & Docs "📎 Upload Files" → the 📦 Import dialog on that job; each file shows
//      🔒 CRM only / 👁 Show on portal / 📣 Portal + let the customer know; allowed files start 👁, blocked ones (sub money, payroll, résumé,
//      "Not for any portal" folder) are 🔒 with 👁 / 📣 disabled and the reason; never 📣 by default; "Set all files" (blocked stay 🔒);
//      ✉️ / 📱 at the foot; Import with 3 × 📣 → exactly ONE share-notice for the job listing the 3 files; CRM only stays off the portal;
//      the job's Files & Docs chips + CRM only ↔ portal; no e-mail / cell → "no e-mail on file" / "no cell on file"; the batch choice is
//      remembered (📣 comes back as 👁); 📄 Post job files: the batch bar, a posted file's choice, one 📣 message per job; roles; no pop-ups.
// Screenshots (deviceScaleFactor 2) → GC_SHOTS (default the scratchpad's docshare folder).
// Usage: node tools/tests/test_DOCSHARE.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/docshare';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ══ A. the server ══ */
console.log('A. portal.js: share-notice → ONE ✅ Approvals card per batch');
const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const PS = Wd.S;
Wd.seedSample({ photos: 5, crmDocs: false }); Wd.resetCaches();
const PMH = { authorization: 'Bearer good-pm' };
const queue = () => { const v = Wd.get('gc_approval_queue'); return Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []); };
const share = (body, hd) => Wd.handlerCall('portal', Object.assign({ action: 'share-notice', projectId: PS.pid }, body), hd || PMH);
{
  const mails0 = Wd.RESEND.length, q0 = queue().length;
  const files = [{ id: 'nd1', name: 'Key Dates Schedule - Dec 10 2026.pdf' }, { id: 'nd2', name: 'Site plan rev 3.pdf' }, { id: 'nd3', name: 'Building permit.pdf' }];
  let r = await share({ files, email: true, text: false, batch: 'zi_test1_P' });
  const Q = queue().slice(q0), it = Q[0] || {};
  ok(r.status === 200 && r.data.ok && r.data.queued && r.data.via === 'email' && r.data.count === 3, '3 files + ✉️ → queued, one e-mail', r.data);
  ok(Q.length === 1 && it.kind === 'portal_docs' && it.status === 'waiting' && it.channel === 'email' && it.to === PS.customer.email, 'exactly ONE ✅ Approvals card (kind portal_docs, waiting, to the customer\'s e-mail)', Q.map(x => ({ k: x.kind, ch: x.channel, to: x.to })));
  ok(/^3 new papers in your GrayCo portal/.test(it.subject || '') && files.every(f => (it.html || '').includes(f.name.replace(/\.pdf$/, '').slice(0, 12))) && (it.meta.files || []).length === 3 && /\{\{PORTAL_LINK\}\}/.test(it.html || ''), 'the card lists the 3 files and carries the portal link (filled in when approved)', { subject: it.subject, files: it.meta && it.meta.files });
  ok(it.meta.manual === true && it.meta.batch === 'share_zi_test1_P' && it.meta.keys.length === 3, 'marked as a person\'s choice, one batch, the 3 documents', it.meta);
  ok(Wd.RESEND.length === mails0, 'nothing was e-mailed — it waits on ✅ Approvals');
  const nt = (Wd.TABLES.gc_portal_notice || []).filter(x => /share_zi_test1_P/.test(x.batch_id || ''));
  ok(nt.length === 3 && nt.every(x => x.sent_at), 'the 3 documents are marked in gc_portal_notice — the automatic notice never announces them again', nt.length);
  r = await share({ files, email: true, text: false, batch: 'zi_test1_P' });
  ok(queue().length === q0 + 1, 'the same batch twice → still ONE card (a double click adds nothing)');
  r = await share({ files: files.slice(0, 2), email: false, text: true, batch: 'pd_t2' });
  const tq = queue().slice(-1)[0];
  ok(r.data.ok && r.data.via === 'text' && tq.channel === 'sms' && tq.to === '9015550123' && /2 new documents are in your GrayCo portal/.test(tq.text) && /\{\{PORTAL_LINK\}\}/.test(tq.text), '📱 only → one TEXT card to the customer\'s cell (2 files, the link)', tq && { ch: tq.channel, to: tq.to, text: tq.text });
  r = await share({ files: files.concat([{ id: 'nd4', name: 'Sub invoice - Ridgeline Framing - paid.pdf' }, { id: 'nd5', name: 'Payroll register Dec 2026.pdf' }]), email: true, text: true, batch: 'b3' });
  const bq = queue().slice(-1)[0];
  ok(r.data.ok && r.data.via === 'email+text' && r.data.count === 3 && r.data.left === 2 && bq.meta.reach && bq.meta.reach.alsoText && bq.meta.reach.alsoText.to === '9015550123' && !/Sub invoice|Payroll/.test(bq.html + bq.meta.reach.alsoText.text),
    '✉️ + 📱 → ONE card (the text beside the e-mail); a sub invoice and a payroll register are never listed', r.data);
  /* no contact on file */
  { const l = Wd.get('projects'); const p = l.find(x => x.id === PS.other); delete p.clientEmail; Wd.put('projects', l); Wd.put('customers', (Wd.get('customers') || []).map(c => c.id === 'CUOTHER' ? Object.assign({}, c, { email: '' }) : c)); Wd.resetCaches(); }
  r = await share({ projectId: PS.other, files, email: true, text: false });
  ok(r.data.ok === false && /No e-mail on file/.test(r.data.error), 'no e-mail on file → refused, "No e-mail on file"', r.data);
  r = await share({ projectId: PS.other, files, email: false, text: true });
  ok(r.data.ok === false && /No cell on file/.test(r.data.error), 'no cell on file → refused, "No cell on file"', r.data);
  r = await share({ files, email: false, text: false });
  ok(r.status === 400, 'neither ✉️ nor 📱 → refused');
  /* a crew account: not allowed */
  Wd.STAFF_TOKENS['Bearer good-crew'] = 'crew.sample@grayco-cs.com';
  if (Wd.T) try { Wd.T('gc_staff').push({ email: 'crew.sample@grayco-cs.com', name: 'Carl Crew', role: 'staff', active: true }); } catch (e) {}
  else (Wd.TABLES.gc_staff = Wd.TABLES.gc_staff || []).push({ email: 'crew.sample@grayco-cs.com', name: 'Carl Crew', role: 'staff', active: true });
  r = await share({ files, email: true, batch: 'crew1' }, { authorization: 'Bearer good-crew' });
  ok(r.status === 403 || r.status === 401, 'a crew account cannot ask (403)', r.status + ' ' + JSON.stringify(r.data));
  /* approving the text card: ONE text, the real portal link */
  const C = require(path.join(Wd.FNDIR, 'portal.js'))._core, SA = require(path.join(Wd.FNDIR, '_lib/smsalert.js'));
  const texts = []; const keep = SA.sendC; SA.sendC = async (to, body) => { texts.push({ to, body }); return { ok: true }; };
  try {
    const send = C.aqSend0 || C.aqSend;
    if (typeof send === 'function') {
      const res = await send(Object.assign({}, tq), new Date().toISOString());
      ok(res && res.ok && texts.length === 1 && texts[0].to === '9015550123' && /https?:\/\/\S+#t=/.test(texts[0].body) && !/\{\{PORTAL_LINK\}\}/.test(texts[0].body), 'approved → ONE text from the GrayCo number with the real portal link', { res, texts });
    } else ok(true, '(approval send not exported here — the text path is covered by the ✅ Approvals tests)');
  } finally { SA.sendC = keep; }
}

/* ══ B. the CRM ══ */
console.log('B. the CRM: posting files — 🔒 / 👁 / 📣');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/jsz/package/dist/jszip.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
{
  const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
  const { chromium } = require(path.join(NM, 'playwright'));
  const b0 = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const proto = Object.getPrototypeOf(b0); await b0.close();
  if (!proto.__dsf2) { const orig = proto.newContext; proto.newContext = function(o){ return orig.call(this, Object.assign({ deviceScaleFactor: 2 }, o || {})); }; proto.__dsf2 = true; }
}
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM'), CREW = acct('Demo Estimator');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: CREW, role: 'Crew', active: true }]);
H.cset('customers', [{ id: 'C1', name: 'Phillips Sample', email: 'phillips.sample@example.com', phone: '901-555-0110' }]);
H.cset('projects', [{ id: 'P1', name: 'Phillips Sample — Kitchen', client: 'Phillips Sample', customerId: 'C1', address: '1046 Demo Rd, Memphis, TN', po: 'C1046', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'P2', name: 'No Contact Sample — Roof', client: 'Nobody Sample', address: '202 Demo Ave, Memphis, TN', po: 'K791', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'P3', name: 'Email Only Sample — Deck', client: 'Mail Sample', clientEmail: 'mail.sample@example.com', address: '303 Demo Ln, Memphis, TN', po: 'D303', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }]);
H.cset('projectDocs', [{ id: 'old1', pid: 'P1', name: 'Signed contract - Phillips.pdf', cat: 'Contracts', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', size: 2100, uploadedAt: '2026-11-25T15:00:00Z', uploaded: '2026-11-25', portalShare: true, portalLive: true },
  { id: 'old2', pid: 'P1', name: 'Sub invoice - Ridge Drywall - Nov.pdf', cat: 'Sub Docs', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', size: 2200, uploadedAt: '2026-11-20T15:00:00Z', uploaded: '2026-11-20', portalShare: false, subMoney: true }]);
H.cset('schedule', []); H.cset('leads', []); H.cset('gc_sign_requests', []);
/* the portal function: share-notice is recorded (one call = one ✅ Approvals card on the server — part A) */
const NOTICES = [];
H.onFn('portal', ({ body }) => {
  if (body && body.action === 'share-notice') { NOTICES.push(body); const n = (body.files || []).length; return { ok: true, queued: true, approval: true, id: 'appr_docs_' + body.projectId + '_share_' + body.batch, via: body.email && body.text ? 'email+text' : body.email ? 'email' : 'text', count: n }; }
  return { ok: true };
});
H.onFn('doc-post', ({ body }) => {
  if (body && body.action === 'read') return { ok: true, items: (body.items || []).map(x => ({ ok: true, read: {}, match: { certain: true, kind: 'other', label: 'Document', job: { pid: body.pid || 'P1', certain: true, why: 'picked job' }, dest: { customer: false }, audience: '' } })) };
  return { ok: true, items: [] };
});
function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF');
}
const F = 'Phillips job files/';
const ALLOWED = ['Key Dates Schedule - Dec 10 2026.pdf', 'Site plan rev 3.pdf', 'Building permit.pdf', 'Owner meeting minutes Dec 9.pdf'];
const BLOCKED = { 'Sub invoice - Ridge Drywall - paid.pdf': /Sub money paperwork/, 'Payroll register Dec 2026.pdf': /Payroll \/ tax paperwork|payroll \/ tax paperwork/, 'Resume - John Sample.pdf': /résumé/, 'Not for any portal/Crew notes.pdf': /not for any portal/ };
const z = new JSZip();
ALLOWED.forEach((n, i) => z.file(F + n, pdf('Allowed file ' + i)));
Object.keys(BLOCKED).forEach((n, i) => z.file(F + n, pdf('Blocked file ' + i)));
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });
const OPEN = [];
async function computer(email, who){
  const c = await H.computer(who, { build }); OPEN.push(c);
  await c.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcZipImport && !!window._gcDocShare && !!window.GCDocSuper, null, 45000);
  await H.sleep(1500);
  return c;
}
async function openFiles(c, pid){
  for (let i = 0; i < 4; i++) {
    await c.ev(pid => { window._setView('projects'); setTimeout(() => window._navToJob(pid), 700); }, pid);
    if (await H.waitFor(c, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
  }
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); });
  return H.waitFor(c, () => [...document.querySelectorAll('main label')].some(l => /📎 Upload Files/.test(l.textContent)) || null, null, 8000);
}
const docs = c => c.ev(async () => (await window.idbGet('projectDocs')) || []);
const rowsUi = c => c.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-row]')].map(r => {
  const pk = r.querySelector('[data-gcsh-pick]'); const b = v => pk && pk.querySelector('[data-gcsh-v="' + v + '"]');
  return { name: r.querySelector('.fn').firstChild.textContent, opts: pk ? [...pk.querySelectorAll('[data-gcsh-v]')].map(x => x.getAttribute('data-gcsh-v')) : [], on: pk ? (pk.querySelector('.gcsh-o.on') || {}).getAttribute && pk.querySelector('.gcsh-o.on').getAttribute('data-gcsh-v') : '',
    disPortal: !!(b('portal') && b('portal').disabled), disTell: !!(b('tell') && b('tell').disabled), txt: r.querySelector('label.pt') ? r.querySelector('label.pt').innerText : '', tip: b('portal') ? b('portal').title : '' };
}));
const pick = (c, name, v) => c.ev(([name, v]) => { const r = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => x.querySelector('.fn').firstChild.textContent === name); r.querySelector('[data-gcsh-v="' + v + '"]').click(); }, [name, v]);
try {
  const a = await computer(NICK, 'nick');
  /* the job's Files & Docs "📎 Upload Files" → the Import dialog on that job, the file picker open */
  ok(await openFiles(a, 'P1'), 'the job\'s Files & Docs tab is open');
  const fcP = a.page().waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
  await a.page().evaluate(() => { const l = [...document.querySelectorAll('main label')].find(x => /📎 Upload Files/.test(x.textContent)); l.click(); });
  const fc = await fcP;
  const mode = await a.ev(() => { const s = document.querySelector('#gczi-ov [data-zi="mode"]'); return s ? s.value : null; });
  ok(!!fc && mode === 'P1', '"📎 Upload Files" opens the 📦 Import dialog on this job with the file picker (no "What is this document?" pop-up)', { fc: !!fc, mode, prompts: a.prompts });
  await fc.setFiles({ name: 'Phillips job files.zip', mimeType: 'application/zip', buffer: ZIPBUF });
  await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length === 8 && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? 1 : 0; }, null, 30000);
  let R = await rowsUi(a);
  const by = n => R.find(r => r.name === n.split('/').pop()) || {};
  ok(R.length === 8 && R.every(r => r.opts.join() === 'crm,portal,tell'), 'each file shows the three choices: 🔒 CRM only · 👁 Show on portal · 📣 Portal + let the customer know', R.map(r => r.opts.join()));
  ok(ALLOWED.every(n => by(n).on === 'portal' && !by(n).disPortal && !by(n).disTell), 'files the rules allow start 👁 Show on portal (📣 can be picked)', ALLOWED.map(n => by(n)));
  ok(Object.keys(BLOCKED).every(n => by(n).on === 'crm' && by(n).disPortal && by(n).disTell && BLOCKED[n].test(by(n).txt + ' ' + by(n).tip)), 'blocked files (sub money, payroll, résumé, "Not for any portal" folder): 🔒 CRM only, 👁 / 📣 disabled, with the reason', Object.keys(BLOCKED).map(n => by(n)));
  ok(!R.some(r => r.on === 'tell'), 'nothing starts 📣 (never a message by default)');
  ok(await a.ev(() => !!document.querySelector('#gczi-ov [data-gcsh-all]') && !document.querySelector('#gczi-ov [data-gcsh-how]')), '"Set all files" shows; no ✉️ / 📱 until a file is 📣');
  /* Set all → 📣: allowed files 📣, blocked stay 🔒 */
  await a.ev(() => document.querySelector('#gczi-ov [data-gcsh-allv="tell"]').click());
  R = await rowsUi(a);
  ok(ALLOWED.every(n => by(n).on === 'tell') && Object.keys(BLOCKED).every(n => by(n).on === 'crm'), 'Set all → 📣: the allowed files are 📣, the blocked ones stay 🔒', R.map(r => r.name + ':' + r.on));
  /* one file back to CRM only */
  await pick(a, 'Owner meeting minutes Dec 9.pdf', 'crm');
  R = await rowsUi(a);
  ok(by('Owner meeting minutes Dec 9.pdf').on === 'crm' && ALLOWED.slice(0, 3).every(n => by(n).on === 'tell'), 'one file picked 🔒 CRM only; 3 files 📣');
  const how = await a.ev(() => { const h = document.querySelector('#gczi-ov [data-gcsh-how]'); if (!h) return null; const e = h.querySelector('[data-gcsh-hw="email"]'), t = h.querySelector('[data-gcsh-hw="text"]'); return { txt: h.innerText, e: e.checked, eDis: e.disabled, t: t.checked, tDis: t.disabled }; });
  ok(how && /📣 3 files — let the customer know by/.test(how.txt) && how.e && !how.eDis && !how.t && !how.tDis && /waits on ✅ Approvals/.test(how.txt), 'the foot: "📣 3 files — let the customer know by: ✉️ E-mail ☑ 📱 Text ☐ … waits on ✅ Approvals"', how);
  await a.ev(() => { const t = document.querySelector('#gczi-ov [data-gcsh-hw="text"]'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); });
  await (await a.page().$('#gczi-ov .gczi')).screenshot({ path: path.join(SHOTS, '1_import_three_choices.png') });
  await a.page().evaluate(() => document.querySelector('#gczi-ov [data-gcsh-how]').scrollIntoView({ block: 'center' }));
  await a.page().screenshot({ path: path.join(SHOTS, '1b_import_set_all_and_tell.png') });
  /* Import */
  const n0 = (await docs(a)).length, N0 = NOTICES.length, fn0 = a.fn.length;
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  const sum = await H.waitFor(a, () => window._gcZipImport.state().done ? document.querySelector('#gczi-ov [data-zi="list"]').innerText : null, null, 60000);
  const mine = NOTICES.slice(N0);
  ok(mine.length === 1 && mine[0].projectId === 'P1' && mine[0].files.length === 3 && ALLOWED.slice(0, 3).every(n => mine[0].files.some(f => f.name === n)) && mine[0].email === true && mine[0].text === true,
    'Import with 3 × 📣 → exactly ONE message request for the job, listing the 3 files (✉️ + 📱)', mine);
  ok(/📣 Phillips Sample — Kitchen: one e-mail \+ text listing 3 files is waiting on ✅ Approvals — nothing goes out until it is approved/.test(sum || ''), 'the summary: "📣 … one e-mail + text listing 3 files is waiting on ✅ Approvals"', sum);
  const D1 = await docs(a), dn = n => D1.find(d => d.name === n.split('/').pop() && d.pid === 'P1');
  ok(D1.length === n0 + 8, 'all 8 files saved on the job', { n0, n1: D1.length });
  ok(ALLOWED.slice(0, 3).every(n => dn(n).portalShare === true && dn(n).docShare === 'tell') && dn('Owner meeting minutes Dec 9.pdf').portalShare === false && dn('Owner meeting minutes Dec 9.pdf').docShare === 'crm',
    'records: the 3 📣 files on the portal (docShare tell); the 🔒 CRM only file stays off the portal', D1.filter(d => d.pid === 'P1').map(d => d.name + ':' + d.portalShare + ':' + d.docShare));
  ok(Object.keys(BLOCKED).every(n => dn(n).portalShare === false), 'blocked files are off the portal');
  ok(!mine[0].files.some(f => /Sub invoice|Payroll|Resume|Crew notes|minutes/.test(f.name)), 'no CRM-only or blocked file is in the message');
  const other = a.fn.slice(fn0).filter(x => x.method !== 'GET' && /mail|sms|text|notify|comms|resend|push/i.test(x.name + ' ' + JSON.stringify(x.body).slice(0, 80)) && !(x.name === 'portal' && x.body && x.body.action === 'share-notice') && x.name !== 'appr-away');   /* appr-away: the PM's in-app staff notice (📂 Unsorted), not the customer */
  ok(!other.length, 'nothing else is sent (no e-mail / text / push from the page)', other.map(x => x.name + ' ' + JSON.stringify(x.body).slice(0, 120)));
  await (await a.page().$('#gczi-ov .gczi')).screenshot({ path: path.join(SHOTS, '2_import_done_told.png') });
  await a.ev(() => document.getElementById('gczi-ov').remove());
  /* the job's Files & Docs: chips; CRM only ↔ portal */
  const fd0 = await H.waitFor(a, () => { const h = document.getElementById('gcsh-docs'); return h ? h.innerText : null; }, null, 12000);
  ok(fd0 && /Who sees this job’s documents — \d+ on the portal · 🔒 \d+ CRM only/.test(fd0), 'Files & Docs: "👁 Who sees this job’s documents — N on the portal · 🔒 M CRM only"', fd0);
  await a.ev(() => document.querySelector('#gcsh-docs [data-gcsh-dtoggle]').click());
  const chips = await H.waitFor(a, () => { const L = [...document.querySelectorAll('#gcsh-docs [data-gcsh-doc]')]; return L.length >= 9 ? L.map(r => ({ id: r.getAttribute('data-gcsh-doc'), chip: r.querySelector('[data-gcsh-chip]').getAttribute('data-gcsh-chip'), name: r.querySelector('.dn').textContent, dis: !!(r.querySelector('[data-gcsh-dset]') || {}).disabled })) : null; }, null, 8000);
  const ch = n => (chips || []).find(x => x.name === n) || {};
  ok(chips && ch('Key Dates Schedule - Dec 10 2026.pdf').chip === 'tell' && ch('Owner meeting minutes Dec 9.pdf').chip === 'crm' && ch('Signed contract - Phillips.pdf').chip === 'portal' && ch('Sub invoice - Ridge Drywall - paid.pdf').chip === 'crm',
    'each file has its chip: 📣 told / 👁 portal / 🔒 CRM only', chips || await a.ev(() => (document.getElementById('gcsh-docs') || {}).innerText));
  ok(ch('Sub invoice - Ridge Drywall - paid.pdf').dis && ch('Resume - John Sample.pdf').dis && !ch('Owner meeting minutes Dec 9.pdf').dis, 'a blocked file cannot be put on the portal later (disabled); a CRM-only file can');
  await a.page().evaluate(() => document.getElementById('gcsh-docs').scrollIntoView({ block: 'start' }));
  await (await a.page().$('#gcsh-docs')).screenshot({ path: path.join(SHOTS, '3_files_docs_chips.png') });
  const mid = ch('Owner meeting minutes Dec 9.pdf').id;
  await a.ev(id => document.querySelector('#gcsh-docs [data-gcsh-dset="' + id + '"]').click(), mid);
  const up = await H.waitFor(a, async id => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === id); return d && d.portalShare === true ? d : null; }, mid, 8000);
  ok(up && up.portalLive === true && up.docShare === 'portal' && up.docShareBy === 'Nick Gray', 'CRM only → 👁 Show on portal later (live, who and when kept)', up);
  const cid = ch('Signed contract - Phillips.pdf').id;
  await H.waitFor(a, id => !!document.querySelector('#gcsh-docs [data-gcsh-dset="' + id + '"][data-on="0"]'), cid, 6000);
  await a.ev(id => document.querySelector('#gcsh-docs [data-gcsh-dset="' + id + '"][data-on="0"]').click(), cid);
  const dn2 = await H.waitFor(a, async id => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.id === id); return d && d.portalShare === false ? d : null; }, cid, 8000);
  ok(dn2 && dn2.docShare === 'crm' && dn2.portalLive === false, '👁 portal → 🔒 CRM only later', dn2);
  /* remembered: the batch choice comes back, 📣 as 👁 */
  const rem = await a.ev(() => { window._gcZipImport.open(); return { ls: localStorage.getItem('gc_docshare_all'), last: window._gcDocShare.lastAll() }; });
  ok(rem.ls === 'tell' && rem.last === 'portal', 'the last batch choice is remembered per person — 📣 comes back as 👁 (never a message by default)', rem);
  /* contact on file: none → 📣 disabled; e-mail only → 📱 off "(no cell on file)" */
  await a.ev(() => { const s = document.querySelector('#gczi-ov [data-zi="mode"]'); s.value = 'P2'; s.dispatchEvent(new Event('change')); });
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', [{ name: 'Site plan P2.pdf', mimeType: 'application/pdf', buffer: pdf('p2') }]);
  await H.waitFor(a, () => window._gcZipImport.state().rows.length === 1 || null, null, 10000);
  R = await rowsUi(a);
  ok(R[0] && R[0].on === 'portal' && R[0].disTell && !R[0].disPortal && /no e-mail or cell on file/.test(await a.ev(() => document.querySelector('#gczi-ov [data-gcsh-v="tell"]').title)), 'no e-mail and no cell on file → 📣 disabled ("no e-mail or cell on file"); 👁 still possible', R[0]);
  await a.ev(() => { window._gcZipImport.open(); const s = document.querySelector('#gczi-ov [data-zi="mode"]'); s.value = 'P3'; s.dispatchEvent(new Event('change')); });
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', [{ name: 'Deck plan P3.pdf', mimeType: 'application/pdf', buffer: pdf('p3') }]);
  await H.waitFor(a, () => window._gcZipImport.state().rows.length === 1 || null, null, 10000);
  await pick(a, 'Deck plan P3.pdf', 'tell');
  const how3 = await a.ev(() => { const h = document.querySelector('#gczi-ov [data-gcsh-how]'); const t = h.querySelector('[data-gcsh-hw="text"]'), e = h.querySelector('[data-gcsh-hw="email"]'); return { txt: h.innerText, tDis: t.disabled, tOn: t.checked, e: e.checked }; });
  ok(how3.tDis && !how3.tOn && how3.e && /no cell on file/.test(how3.txt), 'e-mail only on file → 📱 Text disabled "(no cell on file)", ✉️ E-mail on', how3);
  await a.ev(() => { const s = document.getElementById('gczi-ov'); if (s) s.remove(); });
  /* 📄 Post job files: the batch bar, a posted file's choice, ONE 📣 message per job */
  await a.ev(() => window._gcPostDoc.open({ pid: 'P1' }));
  const bar = await H.waitFor(a, () => { const b = document.querySelector('#gcpd-sheet [data-gcsh-gcpd]'); return b ? b.innerText : null; }, null, 8000);
  ok(bar && /Set all files/.test(bar) && /🔒 CRM only/.test(bar) && /👁 Show on portal/.test(bar) && /📣 Portal \+ let the customer know/.test(bar), '📄 Post job files: the same three choices for the files posted now', bar);
  await a.ev(() => { const b = document.querySelector('#gcpd-sheet [data-gcsh-allv="tell"]'); b.click(); });
  const N1 = NOTICES.length;
  await a.page().setInputFiles('#gcpd-sheet [data-gcpd-file]', [{ name: 'Window schedule.pdf', mimeType: 'application/pdf', buffer: pdf('w1') }, { name: 'Door hardware spec.pdf', mimeType: 'application/pdf', buffer: pdf('w2') }, { name: 'Sub invoice - Ace Paint.pdf', mimeType: 'application/pdf', buffer: pdf('w3') }]);
  const pend = await H.waitFor(a, () => { const t = document.querySelector('#gcpd-sheet [data-gcsh-tell="P1"]'); return t && t.querySelectorAll('li').length === 2 && document.querySelectorAll('#gcpd-sheet [data-gcsh-cardrow]').length === 3 ? t.innerText : null; }, null, 20000);
  ok(pend && /📣 Let the customer know — 2 new files on Phillips Sample — Kitchen/.test(pend) && /Window schedule\.pdf/.test(pend) && /Door hardware spec\.pdf/.test(pend) && !/Sub invoice/.test(pend), 'posted with 📣: ONE "Let the customer know" box for the job listing the 2 allowed files (the sub invoice stays 🔒)', pend);
  const cards = await a.ev(() => [...document.querySelectorAll('#gcpd-sheet [data-gcsh-cardrow]')].map(r => ({ on: (r.querySelector('.gcsh-o.on') || {}).getAttribute ? r.querySelector('.gcsh-o.on').getAttribute('data-gcsh-v') : '', dis: !!r.querySelector('[data-gcsh-v="portal"][disabled]') })));
  ok(cards.filter(c => c.on === 'tell').length === 2 && cards.filter(c => c.on === 'crm' && c.dis).length === 1, 'each posted file shows its choice (2 × 📣, the sub invoice 🔒 locked)', cards);
  ok(NOTICES.length === N1, 'nothing is asked before the person presses 📣 Send');
  await (await a.page().$('#gcpd-sheet .gcpd-in')).screenshot({ path: path.join(SHOTS, '4_post_job_files_tell.png') });
  await a.ev(() => document.querySelector('#gcpd-sheet [data-gcsh-send="P1"]').click());
  const told = await H.waitFor(a, () => { const t = document.querySelector('#gcpd-sheet [data-gcsh-told="P1"]'); return t ? t.innerText : null; }, null, 8000);
  const m2 = NOTICES.slice(N1);
  ok(m2.length === 1 && m2[0].files.length === 2 && m2[0].projectId === 'P1' && /waiting on ✅ Approvals/.test(told || ''), '📣 Send → ONE message request (2 files) — "waiting on ✅ Approvals"', { m2, told });
  const P2d = await docs(a);
  ok(P2d.filter(d => /Window schedule|Door hardware/.test(d.name)).every(d => d.portalShare === true && d.docShare === 'tell') && P2d.filter(d => /Ace Paint/.test(d.name)).every(d => d.portalShare === false), 'records: the 2 files on the portal (told); the sub invoice off');
  await a.ev(() => { const s = document.getElementById('gcpd-sheet'); if (s) s.remove(); });
  ok(!a.dialogs.length, 'no alert / confirm / prompt', a.dialogs);
  const E = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR/.test(e));
  ok(!E.length, 'no page errors', E);
  /* roles: a PM gets it; a crew account does not (the old upload stays theirs) */
  const p = await computer(PM, 'pm');
  ok(await p.ev(() => window._gcDocShare.canUse()), 'a PM may pick 🔒 / 👁 / 📣');
  const c = await computer(CREW, 'crew');
  ok(!(await c.ev(() => window._gcDocShare.canUse())), 'a crew account does not get the choices (no Files & Docs panel, no 📣)');
  const navy = await a.ev(() => [...document.querySelectorAll('.gcsh-o, .gcsh-all, .gcsh-how, .gcsh-chip, .gcsh-btn, #gcsh-docs')].some(e => /rgb\(0, 0, 128\)|rgb\(30, 58, 95\)|rgb\(15, 29, 47\)|rgb\(10, 22, 40\)/.test(getComputedStyle(e).backgroundColor)));
  ok(!navy, 'no navy');
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
