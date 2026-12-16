// test_BULKSIGN.mjs <build-dir> — patch BULKSIGN (owner 12/4: "when I bulk enter files they need to match well to the jobs in the CRM.
// Sometimes I have 30 files for a couple jobs or the same job and they need to be read and go in the correct spot in the CRM. Contract
// value needs to be read, all signatures need to be signed, the portal should work together and help everything get signed. Once the
// customer signs, the PM gets a notification they signed and it's in the system. I need it easy for the PMs.")
//   A  node: _lib/signtext.js — a weekday text at once; Saturday → held to Monday 8:00 AM Central; Monday 7 AM → 8 AM; one text per
//      signature; flushDue sends the held ones once (not on the weekend); the words ("… signed the contract … Contract $…")
//   B  node: the REAL portal-sign.js (custportal_world.mjs, offline) — the customer signs → pmText 'sent' on a weekday, 'held' on a
//      Saturday (gc_kv gc_sign_pm_texts), the PM text names the customer, the paper, the job and links the CRM job
//   C  the CRM (harness): a 30-file ZIP over 2 jobs — one drop, one job ("same drop as N other files for X"), a file naming the other
//      job is not moved, a drop covering 2 jobs leaves its loose files to a person with those 2 jobs only; each file classified and
//      filed (📂 Contracts / Change Orders / Photos …); one summary "30 files → 2 jobs: 12 papers, 2 signed contracts, 14 photos; 2 need
//      a person"; the signed contract → the contract amount at once; a re-import skips the same file under another name (SHA-256) and
//      the same name; "✍️ Needs signing" on the job → "✍️ Send to portal for signing" → portal-sign 'request'; the customer signs →
//      "✍️ Signed" card on the PM's GrayCo Field home (phone) and on the job; a tap clears it; big phone buttons; no pop-ups, no errors.
// Usage: node tools/tests/test_BULKSIGN.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs, GC_JSZIP = jszip 3.10.1 dist)
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ══ A. signtext ══ */
console.log('A. the PM text (signtext.js)');
const ST = require(path.join(build, 'netlify/functions/_lib/signtext.js'));
const ORIG_DEPS = Object.assign({}, ST._deps);
{
  let NOW = 0; const KV = {}, SENT = [];
  ST._deps.now = () => NOW;
  ST._deps.notify = async o => { SENT.push(o); return { sent: 1 }; };
  ST._deps.kvListRead = async k => (KV[k] || []).slice();
  ST._deps.kvListUpdate = async (k, f) => { const r = f((KV[k] || []).slice()); if (!r) return { ok: true, same: true }; KV[k] = r.list; return { ok: true }; };
  ST._deps.quiet = async ms => { const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)) % 24; return h >= 21 || h < 7; };
  const base = { pid: 'P1', job: 'Kitchen - Maple', customer: 'Pat Sample', kind: 'contract', label: 'Contract', title: 'Kitchen contract', amount: 48500, contract: 48500, pm: { name: 'Demo PM', email: 'pm@example.test' } };
  NOW = Date.parse('2026-12-02T16:00:00Z');   /* Wednesday 10 AM Central */
  let r = await ST.pmSigned(Object.assign({ id: 'sig1' }, base));
  ok(r.sent === true && SENT.length === 1, 'a weekday (Wednesday 10 AM): the text goes at once', r);
  const m = SENT[0] || {};
  ok(/^✍️ Pat Sample signed the contract “Kitchen contract” for Kitchen - Maple — it's in the CRM\. Contract \$48,500\.00\.$/.test(m.text), 'the words: who, which paper, which job, "it\'s in the CRM", the contract amount', m.text);
  ok(m.type === 'assigned' && JSON.stringify(m.only) === '["pm@example.test"]' && /\/#job=P1$/.test(m.link) && !/portal\.grayco/.test(m.link) && m.hold === true, 'the staff alert path: only the PM, the CRM job link, held through the staff quiet hours', m);
  r = await ST.pmSigned(Object.assign({ id: 'sig1' }, base));
  ok(r.already === true && SENT.length === 1, 'the same signature again → no second text', r);
  ok((KV[ST.KEY] || []).find(x => x.id === 'sgt_sig1').status === 'sent', 'the row is kept as sent (gc_kv gc_sign_pm_texts)');
  NOW = Date.parse('2026-12-05T16:00:00Z');   /* Saturday 10 AM Central */
  r = await ST.pmSigned(Object.assign({ id: 'sig2' }, base, { kind: 'change_order', label: 'Change order', title: 'CO 1 — pantry', amount: 1450 }));
  ok(r.held === true && r.until === '2026-12-07T14:00:00.000Z' && SENT.length === 1, 'Saturday: held to Monday 8:00 AM Central', r);
  ok(/Change \$1,450\.00\.$/.test(r.text), 'a change order says the change amount', r.text);
  NOW = Date.parse('2026-12-07T13:00:00Z');   /* Monday 7 AM Central */
  r = await ST.pmSigned(Object.assign({ id: 'sig3' }, base));
  ok(r.held === true && r.until === '2026-12-07T14:00:00.000Z', 'Monday 7 AM: held to 8 AM', r);
  NOW = Date.parse('2026-12-06T18:00:00Z');   /* Sunday noon */
  let f = await ST.flushDue();
  ok(f.sent === 0 && SENT.length === 1, 'Sunday: the 10-minute run sends nothing', f);
  NOW = Date.parse('2026-12-07T14:05:00Z');   /* Monday 8:05 AM */
  f = await ST.flushDue();
  ok(f.sent === 2 && SENT.length === 3 && SENT.slice(1).every(x => x.only[0] === 'pm@example.test'), 'Monday 8:05 AM: both held texts go', f);
  f = await ST.flushDue();
  ok(f.sent === 0 && SENT.length === 3 && (KV[ST.KEY] || []).length === 3 && KV[ST.KEY].every(x => x.status === 'sent'), 'the next run: nothing twice; every row kept (never removed)', KV[ST.KEY]);
  NOW = Date.parse('2026-12-04T03:30:00Z');   /* Thursday 9:30 PM Central (staff quiet) */
  r = await ST.pmSigned(Object.assign({ id: 'sig4' }, base));
  ok(r.held === true && r.until === '2026-12-04T13:00:00.000Z', 'a weekday night: held to 7 AM the next weekday', r);
  NOW = Date.parse('2026-12-05T04:00:00Z');   /* Friday 10 PM */
  r = await ST.pmSigned(Object.assign({ id: 'sig5' }, base));
  ok(r.held === true && r.until === '2026-12-07T14:00:00.000Z', 'Friday night: held to Monday 8 AM', r);
  r = await ST.pmSigned(Object.assign({ id: 'sig6' }, base, { pm: { name: 'Nobody', email: '' } }));
  ok(r.skipped && SENT.length === 3, 'no PM e-mail → nothing', r);
}

/* ══ B. the real portal-sign.js ══ */
console.log('B. portal-sign.js: the customer signs');
{
  const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
  const S = Wd.S, PMH = { authorization: 'Bearer good-pm' }, L = () => ({ 'x-portal-token': S.link });
  Wd.setDay(); Wd.seedSample({ crmDocs: false }); Wd.resetCaches();
  const STw = require(path.join(Wd.FNDIR, '_lib/signtext.js'));
  Object.assign(STw._deps, ORIG_DEPS);   /* the real gc_kv list (the world's fake cloud) */
  const TX = []; STw._deps.notify = async o => { TX.push(o); return { sent: 1 }; };
  STw._deps.now = () => Date.now();
  const ref = Wd.storeFile(Wd.pdfOf('Contract Deck', ['Deck contract', 'Owner signature ________']), 'pdf', 'application/pdf');
  const q = await Wd.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'contract', refId: 'bks_D1', title: 'Contract — Deck', docRef: ref, docName: 'Contract - Deck.pdf', amount: 22000 }, PMH);
  ok(q.data.ok && q.data.id, 'the request (what "✍️ Send to portal for signing" sends)', q.data);
  const v = (await Wd.handlerCall('portal-sign', { action: 'view' }, L())).data;
  const it = (v.items || []).find(x => x.title === 'Contract — Deck');
  ok(!!it && it.status === 'pending', 'the customer sees it in ✍️ Papers to sign', (v.items || []).map(x => x.title));
  const sg = await Wd.handlerCall('portal-sign', { action: 'sign', id: it && it.id, name: 'Pat Sample', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 40]]] }, L());
  ok(sg.data.ok && sg.data.pmText === 'sent', 'signed on a weekday (Monday noon) → the PM text went', sg.data);
  const t0 = TX[0] || {};
  ok(TX.length === 1 && /Pat Sample signed the contract “Contract — Deck”/.test(t0.text) && /Contract \$22,000\.00/.test(t0.text) && t0.only[0] === S.pm.email && new RegExp('/#job=' + S.pid + '$').test(t0.link), 'the PM text: the customer, the paper, the contract amount, the CRM job link — to the job\'s PM only', t0);
  Wd.setAt('2026-11-07T16:00:00Z');   /* Saturday 10 AM Central */
  const ref2 = Wd.storeFile(Wd.pdfOf('Lead form', ['RRP acknowledgment', 'Signature ________']), 'pdf', 'application/pdf');
  const q2 = await Wd.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'doc', refId: 'bks_D2', title: 'Lead paint acknowledgment', docRef: ref2, docName: 'RRP acknowledgment.pdf' }, PMH);
  const v2 = (await Wd.handlerCall('portal-sign', { action: 'view' }, L())).data, it2 = (v2.items || []).find(x => x.title === 'Lead paint acknowledgment');
  const sg2 = await Wd.handlerCall('portal-sign', { action: 'sign', id: it2 && it2.id, name: 'Pat Sample', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 40]]] }, L());
  const held = (await STw._deps.kvListRead(STw.KEY) || []).filter(x => x.status === 'held');
  ok(q2.data.ok && sg2.data.ok && sg2.data.pmText === 'held' && TX.length === 1 && held.length === 1 && held[0].dueAt === '2026-11-09T14:00:00.000Z', 'signed on a Saturday → the text waits for Monday 8 AM Central (gc_kv gc_sign_pm_texts)', { r: sg2.data, held });
  Wd.setAt('2026-11-09T14:10:00Z');
  const fl = await STw.flushDue();
  ok(fl.sent === 1 && TX.length === 2 && /signed the document “Lead paint acknowledgment”/.test(TX[1].text), 'Monday 8:10 AM: the run sends it', { fl, t: TX[1] && TX[1].text });
  Date.now = Wd.realNow;
}

/* ══ C. the CRM ══ */
console.log('C. the CRM');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || process.cwd() + '/vendor/jszip-3.10.1.min.js'   /* the repo's vendored jszip 3.10.1 */;
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
const P = (id, name, client, address, po, extra) => Object.assign({ id, name, client, address, po, pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }, extra || {});
H.cset('projects', [
  P('P1', 'Kitchen - Maple', 'Sample Homeowner A', '123 Demo St, Memphis, TN', 'H138', { contract: '' }),
  P('P2', 'Roof - Sample', 'Sample Homeowner B', '202 Demo Ave, Memphis, TN', '', { autoPO: 'K791', contract: 15000 }),
  P('P3', 'Office TI - Sample', 'Sample Biz', '789 Walnut Dr, Memphis, TN', 'PO-3003', { pm: 'Other PM' })]);
H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_sign_requests', []);

function pdf(text){
  const st = 'BT /F1 12 Tf 72 720 Td (' + text + ') Tj ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = i => Buffer.concat([PNG, Buffer.from('photo-' + i)]);   /* each photo its own bytes */
const CONTRACT_TXT = 'Construction Contract 123 Demo St Memphis. Contract Price: $48,500.00 Owner: /s/ Pat Sample Date 12/01/2026';
/* the drop: "Drop 1" (10 papers that say 123 Demo St inside, 1 that says 202 Demo Ave, 5 photos that say nothing),
   "PO K791" (the roof job by its folder: 9 photos + 3 papers), 2 loose papers that name no job → 30 files, 2 jobs */
const MAPLE = [
  ['Contract - Signed.pdf', CONTRACT_TXT],
  ['Change Order 1.pdf', 'Change Order 1 123 Demo St add pantry cabinet $1,200.00 Owner signature ________ Date ______'],
  ['RRP Acknowledgment.pdf', 'Lead renovation pamphlet acknowledgment 123 Demo St Owner signature ________ Date ______'],
  ['Building Permit.pdf', 'Building permit 123 Demo St residential alteration'],
  ['Plans A1.pdf', 'Floor plan sheet A1 123 Demo St kitchen'],
  ['Invoice 1001.pdf', 'Invoice 1001 cabinets 123 Demo St amount due 4,200.00'],
  ['Lien Waiver final.pdf', 'Unconditional lien waiver 123 Demo St'],
  ['Warranty - Cabinets.pdf', 'Cabinet warranty 123 Demo St'],
  ['Specs - Cabinets.pdf', 'Cabinet specifications 123 Demo St'],
  ['Proposal - Kitchen.pdf', 'Proposal kitchen remodel 123 Demo St']];
const z = new JSZip();
MAPLE.forEach(([n, t]) => z.file('Drop 1/' + n, pdf(t)));
z.file('Drop 1/scan_0099.pdf', pdf('Roof inspection notes 202 Demo Ave'));
for (let i = 1; i <= 5; i++) z.file('Drop 1/IMG_000' + i + '.png', png('m' + i));
for (let i = 1; i <= 9; i++) z.file('PO K791/roof_' + i + '.png', png('r' + i));
z.file('PO K791/Executed Agreement.pdf', pdf('Roofing agreement executed by both parties'));
z.file('PO K791/Warranty - Roof.pdf', pdf('Roof warranty 10 years'));
z.file('PO K791/Change Order 2.pdf', pdf('Change order 2 add ridge vent $650.00 Owner signature ________'));
z.file('notes.pdf', pdf('Nothing in here names a job'));
z.file('misc.pdf', pdf('Random words only'));
const ZIPBUF = await z.generateAsync({ type: 'nodebuffer' });
const z2 = new JSZip();
z2.file('Drop 1/Contract - Signed (copy).pdf', pdf(CONTRACT_TXT));   /* the same file under another name */
z2.file('Drop 1/Building Permit.pdf', pdf('Building permit 123 Demo St residential alteration'));   /* the same name + size */
z2.file('Drop 1/Punch list.pdf', pdf('Punch list 123 Demo St touch-up paint'));
const ZIP2 = await z2.generateAsync({ type: 'nodebuffer' });

/* the server: doc-post 'text' (the words of a paper, for the contract reader) and portal-sign 'request' (into gc_sign_requests) */
const TEXT = Object.fromEntries(MAPLE.concat([['Executed Agreement.pdf', 'Roofing agreement executed by both parties Contract Sum $15,000.00 /s/ Sam Owner']]));
H.onFn('doc-post', ({ body }) => body && body.action === 'text' ? { ok: true, items: (body.items || []).map(it => ({ ref: it.ref, ok: true, text: TEXT[it.name] || '', via: 'pdf' })) } : { ok: true, items: [] });
const REQ = []; let rq = 0;
H.onFn('portal-sign', ({ body }) => {
  if (!body || body.action !== 'request') return { ok: true, items: [] };
  REQ.push(body); const id = 'sr_t' + (++rq);
  const L = H.cget('gc_sign_requests') || [];
  L.push({ id, pid: body.projectId, kind: body.kind, refId: body.refId, title: body.title, amount: body.amount, docRef: body.docRef, docName: body.docName, status: 'pending', createdAt: new Date().toISOString() });
  H.cset('gc_sign_requests', L);
  return { ok: true, id, queued: true };
});

const OPEN = [];
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile, init: mobile ? IPHONE : [] }); OPEN.push(c);
  const ACAO = { 'access-control-allow-origin': '*' };
  await c.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: ACAO }));
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcBulkSign, null, 45000);
  await sleep(1500);
  return c;
}
const st = c => c.ev(() => window._gcZipImport.state());
const byName = (S, n) => S.rows.find(r => r.name === n) || {};
async function loadZip(c, buf, name){
  await c.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: name || 'jobs.zip', mimeType: 'application/zip', buffer: buf });
  return H.waitFor(c, () => { const s = window._gcZipImport.state(); return s && s.rows.length && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 30000);
}
async function importNow(c){
  await c.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  return H.waitFor(c, () => window._gcZipImport.state().done ? document.querySelector('#gczi-ov .gczi').innerText : null, null, 90000);
}
const docs = c => c.ev(async () => (await window.idbGet('projectDocs')) || []);
async function tap(c, sel){
  const Lc = c.page().locator(sel).first();
  await Lc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await sleep(150);
  const bb = await Lc.boundingBox().catch(() => null);
  const free = bb ? await Lc.evaluate((e, p) => { const h = document.elementFromPoint(p.x, p.y); return !!h && (h === e || e.contains(h)); }, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }).catch(() => false) : false;
  if (bb && free) await c.page().touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await Lc.evaluate(e => e.click()).catch(() => {});
  await sleep(700);
}

try {
  /* ── the office / admin, desktop: the 30-file drop ── */
  const a = await computer(NICK, 'nick');
  await a.ev(() => window._gcZipImport.open());
  await H.waitFor(a, () => !!document.querySelector('#gczi-ov [data-zi-in="files"]'), null, 8000);
  const S = await loadZip(a, ZIPBUF, 'two jobs.zip');
  ok(S && S.rows.length === 30, '30 files read from the ZIP', S && S.rows.length);
  const pid = n => byName(S, n).pid, how = n => (byName(S, n).auto || {}).how || '';
  ok(MAPLE.every(([n]) => pid(n) === 'P1'), 'the 10 papers that say 123 Demo St inside → Kitchen - Maple', MAPLE.map(([n]) => n + ':' + pid(n)));
  ok([1, 2, 3, 4, 5].every(i => pid('IMG_000' + i + '.png') === 'P1') && /^same drop as 10 other files for Kitchen - Maple$/.test(how('IMG_0001.png')),
    'one drop, one job: the 5 photos that say nothing → Kitchen - Maple, "same drop as 10 other files for Kitchen - Maple"', [1, 2, 3, 4, 5].map(i => pid('IMG_000' + i + '.png') + ' ' + how('IMG_000' + i + '.png')));
  ok(pid('scan_0099.pdf') === 'P2', 'a file in that drop that names the other job (202 Demo Ave) is NOT moved', byName(S, 'scan_0099.pdf').auto);
  ok([...Array(9)].every((_, i) => pid('roof_' + (i + 1) + '.png') === 'P2') && pid('Change Order 2.pdf') === 'P2', '"PO K791/…" → Roof - Sample (its folder)');
  const loose = ['notes.pdf', 'misc.pdf'].map(n => byName(S, n).auto || {});
  ok(pid('notes.pdf') === '' && pid('misc.pdf') === '' && loose.every(x => x.amb && x.amb.cands.slice().sort().join() === 'P1,P2'), 'the 2 loose files: a person picks — offered only the drop\'s 2 jobs', loose);
  const pick = await a.ev(() => { const r = [...document.querySelectorAll('#gczi-ov [data-zi-row]')].find(x => /notes\.pdf/.test(x.textContent)); return r ? r.innerText : ''; });
  const why = (pick.split('\n').find(l => /needs a job/.test(l)) || '');
  ok(/2 jobs match the drop \((Kitchen - Maple|Roof - Sample): \d+ files? · (Kitchen - Maple|Roof - Sample): \d+ files?\)/.test(why) && !/Office TI/.test(why), 'on screen: "2 jobs match the drop (…)" with those 2 jobs as the picks', why);
  /* the right spot */
  const cat = n => byName(S, n).cat, k = n => (byName(S, n).bs || {}).k, sg = n => (byName(S, n).bs || {}).signed;
  ok(cat('Contract - Signed.pdf') === 'Contracts' && k('Contract - Signed.pdf') === 'contract' && sg('Contract - Signed.pdf') === 'signed', 'the signed contract: 📂 Contracts, signed (read from the paper)', byName(S, 'Contract - Signed.pdf').bs);
  ok(cat('Change Order 1.pdf') === 'Change Orders' && sg('Change Order 1.pdf') === 'unsigned', 'a change order with blank signature lines: 📂 Change Orders, not signed', byName(S, 'Change Order 1.pdf').bs);
  ok(cat('IMG_0001.png') === 'Photos' && cat('roof_3.png') === 'Photos', 'photos: 📂 Photos');
  ok(cat('Building Permit.pdf') === 'Permits' && cat('Plans A1.pdf') === 'Plans/Drawings' && cat('Lien Waiver final.pdf') === 'Lien Waivers' && cat('Invoice 1001.pdf') === 'Invoices', 'permit / plans / lien waiver / invoice each in its category', S.rows.map(r => r.name + ':' + r.cat));
  const tags = await a.ev(() => [...document.querySelectorAll('#gczi-ov .tag.bs')].map(t => t.textContent));
  ok(tags.length >= 28 && tags.some(t => /📂 Contracts · signed contract/.test(t)) && tags.some(t => /📂 Change Orders · change order.*✍️/.test(t)), 'each row shows its spot ("📂 Contracts · signed contract", "📂 Change Orders · change order ✍️")', tags.slice(0, 8));
  const foot = await a.ev(() => (document.querySelector('#gczi-ov [data-bs="preview"]') || {}).textContent || '');
  ok(/30 files → 2 jobs: 12 papers, 2 signed contracts, 14 photos; 2 need a person/.test(foot), 'before saving: "30 files → 2 jobs: 12 papers, 2 signed contracts, 14 photos; 2 need a person"', foot);

  const errs0 = a.errs.length, dlg0 = a.dialogs.length;
  const sum = await importNow(a);
  console.log('    ' + String(sum).replace(/\n/g, ' | ').slice(0, 900));
  ok(/📋 30 files → 2 jobs: 12 papers, 2 signed contracts, 14 photos; 2 need a person/.test(sum), 'ONE summary at the end', sum);
  ok(/✍️ 3 papers still need the customer’s signature/.test(sum), 'the summary: "✍️ 3 papers still need the customer\'s signature" (the 2 change orders, the RRP form — not the proposal the signed contract replaced)', sum);
  const D1 = await docs(a);
  const dn = n => D1.find(d => d.name === n) || {};
  ok(D1.filter(d => d.source === 'zip-import').length === 28, '28 files on the jobs (2 wait for a person)', D1.length);
  ok(dn('Contract - Signed.pdf').signed === true && dn('Contract - Signed.pdf').cat === 'Contracts' && dn('Contract - Signed.pdf').bsKind === 'contract' && dn('Contract - Signed.pdf').docKind === 'contract', 'the record keeps what it is: signed, Contracts, docKind contract', dn('Contract - Signed.pdf'));
  ok(dn('IMG_0002.png').pid === 'P1' && dn('IMG_0002.png').cat === 'Photos' && dn('roof_1.png').pid === 'P2', 'the photos on their jobs, in Photos');
  /* the signed contract → the contract amount at once */
  ok(/💲 Kitchen - Maple: contract \$48,500\.00/.test(sum), 'the signed contract → "💲 Kitchen - Maple: contract $48,500.00" in the summary', sum);
  const c1 = await H.waitFor(a, () => { const p = window._crm.projects.find(x => x.id === 'P1'); return p && +p.contract > 0 ? +p.contract : null; }, null, 20000);
  ok(c1 === 48500, 'the job\'s Contract is $48,500.00 (no waiting for the reader\'s next pass)', c1);
  const p2 = await a.ev(() => window._crm.projects.find(x => x.id === 'P2').contract);
  ok(+p2 === 15000, 'a typed contract is left alone (Roof - Sample stays $15,000.00)', p2);
  const LOG = (H.cget('gc_zip_import') || [])[0] || {};
  ok(/30 files → 2 jobs/.test(LOG.summary || '') && (LOG.files || []).some(f => f.bs && f.bs.k === 'contract'), 'the import log keeps the summary and what each file is', { s: LOG.summary });

  /* no duplicates: the same file under another name, the same name again */
  await a.ev(() => { document.getElementById('gczi-ov').remove(); window._gcZipImport.open(); });
  await H.waitFor(a, () => !!document.querySelector('#gczi-ov [data-zi-in="files"]'), null, 8000);
  const S2 = await loadZip(a, ZIP2, 'again.zip');
  ok(S2.rows.every(r => r.pid === 'P1'), 'the second drop → Kitchen - Maple', S2.rows.map(r => r.name + ':' + r.pid));
  const n0 = (await docs(a)).length;
  const sum2 = await importNow(a);
  const D2 = await docs(a);
  ok(D2.length === n0 + 1 && D2.some(d => d.name === 'Punch list.pdf') && !D2.some(d => d.name === 'Contract - Signed (copy).pdf'), 'only the new paper is added: the same file under another name is skipped (SHA-256), the same name too', { n0, n1: D2.length });
  ok(/3 files → 1 job: 1 paper; 2 already on the job \(skipped\)/.test(sum2), '"3 files → 1 job: 1 paper; 2 already on the job (skipped)"', sum2);
  await a.ev(() => document.getElementById('gczi-ov').remove());

  /* the job page: ✍️ Needs signing → one tap → the portal */
  for (let i = 0; i < 4; i++) {   /* open the job page (the way the Projects list does) */
    await a.ev(() => { window._setView('projects'); setTimeout(() => window._navToJob('P1'), 700); });
    if (await H.waitFor(a, () => [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, null, 6000)) break;
  }
  const box = await H.waitFor(a, () => { const b = document.querySelector('#bks-job [data-bks-needs]'); return b ? [...b.querySelectorAll('[data-bks-doc]')].map(x => x.innerText.replace(/\s+/g, ' ')) : null; }, null, 20000);
  if (!box) console.log('    debug: ' + JSON.stringify(await a.ev(() => ({ op: window._gcOpenProject && window._gcOpenProject.id, strip: [...document.querySelectorAll('main button, #root button')].filter(x => /Files & Docs/.test(x.textContent)).map(x => x.textContent.slice(0, 40)), needs: window._gcBulkSign.needs('P1').map(x => x.d.name), box: !!document.getElementById('bks-job'), docb: [...document.querySelectorAll('button')].filter(x => /Docs|Overview|All Projects/.test(x.textContent)).map(x => x.textContent.slice(0, 40) + '|' + !!x.closest('main') + '|' + !!x.closest('#root')), view: localStorage.getItem('grayco_view'), ov: [...document.body.children].map(e => e.id || e.className).slice(-8) }))));
  ok(box && box.length === 2 && box.some(t => /Change Order 1/.test(t)) && box.some(t => /RRP Acknowledgment/.test(t)) && !box.some(t => /Proposal|Contract - Signed|Warranty|Invoice/.test(t)),
    'job page: "✍️ Needs signing (2)" — the change order and the RRP form (not the signed contract, the proposal it replaced, or papers nobody signs)', box);
  /* JOBTOP (owner 11/02): header → summary strip → tab bar, every card in the "Job tools" container under the tab content —
     the ✍️ card is the first one there (patch JOBTOP2) */
  const where = await a.ev(() => { const b = document.getElementById('bks-job'), box = document.getElementById('gc-job-widgets'); return !!(b && box && b.parentElement === box && box.firstElementChild === b); });
  ok(where, 'it is the first card in the job page\'s Job tools (under the tab content, nothing between the summary strip and the tabs)', await a.ev(() => { const b = document.getElementById('bks-job'), box = document.getElementById('gc-job-widgets'); return { parent: b && b.parentElement && (b.parentElement.id || b.parentElement.className), kids: box ? [...box.children].slice(0, 6).map(x => x.id || x.className) : null }; }));
  const rrpId = await a.ev(() => { const d = [...document.querySelectorAll('#bks-job [data-bks-doc]')].find(x => /RRP/.test(x.textContent)); return d && d.getAttribute('data-bks-doc'); });
  await a.ev(id => document.querySelector('#bks-job [data-bks-send="' + id + '"]').click(), rrpId);
  await H.waitFor(a, () => REQ.length > 0 || null, null, 1).catch(() => {});
  const t0 = Date.now(); while (!REQ.length && Date.now() - t0 < 10000) await sleep(200);
  const r0 = REQ[0] || {};
  ok(REQ.length === 1 && r0.action === 'request' && r0.projectId === 'P1' && r0.kind === 'doc' && r0.refId === 'bks_' + rrpId && /^sb:crm-files\//.test(r0.docRef) && /RRP Acknowledgment/.test(r0.title),
    '"✍️ Send to portal for signing" → the existing portal-sign request (the job, the paper\'s file)', r0);
  const toast = await H.waitFor(a, () => { const t = document.querySelector('.bks-toast'); return t ? t.textContent : null; }, null, 5000);
  ok(/customer’s portal/.test(toast || '') && /Approvals/.test(toast || ''), 'the toast: in the customer\'s portal; the e-mail waits on ✅ Approvals (the go-live rules)', toast);
  await a.ev(() => window._gcAuto5.pull(true)); await sleep(1800);
  const waiting = await a.ev(id => { const d = document.querySelector('#bks-job [data-bks-doc="' + id + '"]'); return d ? d.innerText : ''; }, rrpId);
  ok(/waiting for their signature/.test(waiting), 'the paper now says "⏳ In the customer\'s portal — waiting for their signature"', waiting);
  await a.ev(id => window._gcBulkSign.send('P1', id), rrpId);
  ok(REQ.length === 1 || REQ.every(x => x.refId === 'bks_' + rrpId), 'a second send of the same paper reuses the same request reference', REQ.map(x => x.refId));

  /* the customer signs (the portal writes gc_sign_requests) */
  const L = H.cget('gc_sign_requests'); const sr = L.find(x => x.refId === 'bks_' + rrpId);
  sr.status = 'signed'; sr.signed = { at: new Date().toISOString(), name: 'Pat Sample', sigId: 'sig_t1' }; H.cset('gc_sign_requests', L);
  await a.ev(() => window._gcAuto5.pull(true)); await sleep(2500);
  const jobCard = await a.ev(() => { const b = document.querySelector('#bks-job [data-bks-signed]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/Pat Sample signed “RRP Acknowledgment” — in the system, contract \$48,500\.00/.test(jobCard), 'job page: "✍️ Pat Sample signed “RRP Acknowledgment” — in the system, contract $48,500.00"', jobCard);
  const left = await a.ev(() => [...document.querySelectorAll('#bks-job [data-bks-doc]')].map(x => x.textContent));
  ok(left.length === 1 && /Change Order 1/.test(left[0]), 'Needs signing: only the change order is left', left);
  await a.ev(() => document.querySelector('#bks-job [data-bks-signed]').click()); await sleep(2000);
  ok(await a.ev(() => !document.querySelector('#bks-job [data-bks-signed]')), 'a tap clears the card (it stays cleared after a redraw)');
  const navy = await a.ev(() => [...document.querySelectorAll('#bks-job, #bks-job *')].map(e => getComputedStyle(e)).filter(cs => /rgb\((1[0-9]|2[0-9]|3[0-9]), (2[0-9]|3[0-9]|4[0-9]|5[0-9]), (5[0-9]|6[0-9]|7[0-9]|8[0-9]|9[0-9]|1[0-2][0-9])\)/.test(cs.backgroundColor)).length);
  ok(navy === 0, 'no navy in the boxes', navy);
  ok(a.errs.length === errs0 && a.dialogs.length === dlg0, 'admin: no page errors, no alert / confirm', { e: a.errs.slice(errs0), d: a.dialogs.slice(dlg0) });

  /* ── the PM, on a phone (GrayCo Field) ── */
  /* a second signature, for the PM's own home */
  const L2 = H.cget('gc_sign_requests');
  L2.push({ id: 'sr_t9', pid: 'P1', kind: 'change_order', refId: 'bks_x', title: 'Change Order 1', amount: 1200, status: 'signed', signed: { at: new Date().toISOString(), name: 'Pat Sample' }, createdAt: ago(1) });
  L2.push({ id: 'sr_t10', pid: 'P3', kind: 'doc', refId: 'bks_y', title: 'Other PM paper', status: 'signed', signed: { at: new Date().toISOString(), name: 'Sample Biz' }, createdAt: ago(1) });
  H.cset('gc_sign_requests', L2);
  await a.close(); OPEN.splice(OPEN.indexOf(a), 1);
  const pm = await computer(PM, 'pm', true);
  await H.waitFor(pm, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 45000);
  await pm.ev(() => window._gcAuto5.pull(true));
  const home = await H.waitFor(pm, () => { const b = [...document.querySelectorAll('#_gcJobPick [data-bks-signed]')]; return b.length ? b.map(x => ({ id: x.getAttribute('data-bks-signed'), t: x.innerText.replace(/\s+/g, ' '), h: x.getBoundingClientRect().height })) : null; }, null, 20000);
  ok(home && home.length === 2 && home.some(x => /Pat Sample signed “RRP Acknowledgment” — in the system, contract \$48,500\.00/.test(x.t)) && home.some(x => /Pat Sample signed “Change Order 1” — in the system, change \$1,200\.00/.test(x.t)),
    'PM\'s GrayCo Field home: "✍️ Signed" cards for HIS jobs (each signature once; the other PM\'s job is not there)', home);
  ok(home && home.every(x => x.h >= 52), 'big enough to tap on a phone', home && home.map(x => x.h));
  const fit = await pm.ev(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth }));
  ok(fit.sw <= fit.iw + 1, 'phone: no sideways scroll', fit);
  /* a tap: cleared, and the job opens */
  await tap(pm, '#_gcJobPick [data-bks-signed="sr_t9"]');
  const opened = await H.waitFor(pm, () => !!document.getElementById('_gcJobDash') || null, null, 8000);
  ok(!!opened, 'a tap on the card opens the job');
  const fjob = await H.waitFor(pm, () => { const b = document.querySelector('#bks-fjob'); if (!b) return null; const btn = b.querySelector('[data-bks-send]'); return { t: b.innerText.replace(/\s+/g, ' '), bh: btn ? btn.getBoundingClientRect().height : 0, bw: btn ? btn.getBoundingClientRect().width : 0, signed: b.querySelectorAll('[data-bks-signed]').length }; }, null, 12000);
  ok(fjob && /Needs signing \(1\)/.test(fjob.t) && /Change Order 1/.test(fjob.t) && fjob.bh >= 48 && fjob.bw >= 300, 'Field job page: "✍️ Needs signing" with a BIG "✍️ Send to portal for signing" button', fjob);
  ok(fjob && fjob.signed === 1 && /RRP Acknowledgment/.test(fjob.t) && !/Change Order 1” — in the system/.test(fjob.t), 'the job page keeps the signed card not yet cleared on this phone, not the one tapped', fjob && fjob.t.slice(0, 300));
  await pm.ev(() => { document.querySelectorAll('#_gcJobDash,.gcfp-sheet,._gcSheetOv').forEach(o => o.remove()); });
  await pm.ev(() => { const b = document.querySelector('#gc-fh-tabs [data-t="home"]'); if (b) b.click(); });
  await sleep(3000);
  const home2 = await pm.ev(() => [...document.querySelectorAll('#_gcJobPick [data-bks-signed]')].map(x => x.getAttribute('data-bks-signed')));
  ok(home2.length === 1 && home2[0] !== 'sr_t9', 'back on Home: the tapped card stays cleared', home2);
  const n0f = REQ.length;
  await pm.ev(() => { document.querySelectorAll('#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('P1'); });
  await H.waitFor(pm, () => !!document.querySelector('#bks-fjob [data-bks-send]'), null, 12000);
  await tap(pm, '#bks-fjob [data-bks-send]');
  const t1 = Date.now(); while (REQ.length === n0f && Date.now() - t1 < 10000) await sleep(200);
  ok(REQ.length === n0f + 1 && REQ[REQ.length - 1].kind === 'change_order' && REQ[REQ.length - 1].projectId === 'P1', 'PM: one tap on the phone sends the change order to the portal (kind change_order)', REQ[REQ.length - 1]);
  ok(pm.errs.length === 0 && pm.dialogs.length === 0, 'PM: no page errors, no pop-ups', { e: pm.errs.slice(0, 3), d: pm.dialogs });
  /* no new timers hitting the cloud: the boxes only read what the page already pulled */
  const before = H.reads.length; await sleep(6000);
  const signReads = H.reads.slice(before).filter(r => /gc_sign/.test(r.q)).length;
  ok(signReads <= 1, 'no new cloud polling (gc_sign_requests is read by the existing pull only)', signReads);
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`BULKSIGN ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
