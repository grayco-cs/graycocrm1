/* patch DOCBATCH (owner 12/16) — server + static tests: node tools/tests/test_DOCBATCH_fn.mjs [build-dir]
   Owner: "When I post a lot of files into the CRM to put onto a job at once, I get 20 approvals, one for each document. If I put them on the
   correct job already, there is nothing to approve. We only approve when we are unsure."
   Made-up people, jobs, customers and files; a mocked cloud; nothing leaves the machine.
   A. a person posting 20 files onto a job (📄 Post job files, customer portal chosen) → 0 approval cards, all 20 on the job and in the portal
      by the per-type rules; a file the rules keep internal stays out (no card either)
   B. files the CRM was UNSURE about (the automatic intake, posted without a person) from one batch → ONE "Put in the customer portal" card
      listing every file; each file has its own pick (✕ leave this one out); approving puts the rest in the portal; Deny keeps all out
   C. tidy: open per-file cards from the same job and the same hour → one card listing the files; nothing approved on anyone's behalf,
      the old cards are archived (never deleted), not approved
   D. crm@: one e-mail with 20 files and no clear job → ONE card with 20 rows (each file's own "Looks like")
   E. an ambiguous signed copy → ONE question card on the upload (✍ Signed copies?), never an ✅ Approvals card per file
   F. the page: 📄 Post job files marks a person's own customer-portal post live at once (no "⏳ waiting" gate) */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const KV = {}, SENT = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x]).map(x => KV[x]));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
const set = (k, v) => { KV[k] = { key: k, value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; };
const get = k => { const v = KV[k] && KV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };

const DOM = '@grayco-cs.com';
const USERS = [
  { id: 'u1', name: 'Demo Owner', email: 'owner.demo' + DOM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office.demo' + DOM, role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm.demo' + DOM, role: 'Project Manager', active: true }];
const J1 = { id: 'PJ1', name: 'Sample Chapel', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active' };
const WHO = { admin: { email: 'owner.demo' + DOM, role: 'admin', name: 'Demo Owner' }, pm: { email: 'pm.demo' + DOM, role: 'staff', name: 'Demo PM' } };
const NOW = new Date().toISOString();
const HOUR = NOW.slice(0, 13);
let n = 0;
const doc = (o) => Object.assign({ id: 'dbt_' + (++n), pid: 'PJ1', projectId: 'PJ1', name: 'Contract page ' + n + '.pdf', cat: 'Contracts', type: 'application/pdf', size: 1000 + n, ref: 'sb:crm-files/demo' + n + '.pdf', uploaded: NOW.slice(0, 10), uploadedAt: NOW, savedAt: NOW, updatedAt: NOW }, o || {});

require(FN + '/approval-escalate.js');   /* the data-entry guard first, like production */
const portal = require(FN + '/portal.js'), C = portal._core;
const PZ = require(FN + '/_lib/pause.js');
const Q = () => get('gc_approval_queue') || [];
const pubs = () => Q().filter(x => x.kind === 'portal_publish');
async function seed(docs){
  for (const k of Object.keys(KV)) delete KV[k]; SENT.length = 0;
  set('users', USERS); set('projects', [J1]); set('projectDocs', []);
  set('gc_automation_pause', { on: false }); try { PZ.reset(); } catch (e) {}
  set('gc_approval_queue', '[]');
  C._gateReset();
  await C.gateScan({});   /* the gate's first look (nothing on the job yet) */
  set('projectDocs', docs); C._gateReset();
}

/* ── A. a person's own post ── */
{
  const docs = []; for (let i = 0; i < 20; i++) docs.push(doc({ by: 'Demo PM', source: 'post-job-files', portalShare: true, docShare: 'portal', docShareBy: 'Demo PM', docRead: { at: NOW, by: 'Demo PM', via: 'post-job-files', kind: 'contract' } }));
  docs.push(doc({ name: 'Sub agreement Ridge.pdf', cat: 'Sub Docs', by: 'Demo PM', source: 'post-job-files', portalShare: false, docShare: 'crm' }));
  await seed(docs);
  const r = await C.gateScan({});
  ok('A1 20 files a person posted onto the job → 0 approval cards', r.ok && pubs().length === 0, { r, cards: pubs().map(x => x.title) });
  const G = await C.gateGet(null, true);
  const shown = docs.filter(d => C.gateAllows(G, J1, C.gateKeyOf('d', d), d, null, null));
  ok('A2 … all 20 are on the job and in the customer portal at once (the person chose the portal)', shown.length === 20 && !shown.some(d => /Sub agreement/.test(d.name)), shown.length);
  ok('A3 … nothing is pending on the portal gate for them', !Object.values(G.map).some(x => x.st === 'pending'), Object.values(G.map));
  const field = [doc({ name: 'Signed contract scan.pdf', cat: 'document', by: 'Demo PM', source: 'field' })];
  await seed(field); await C.gateScan({});
  ok('A4 a field upload by a person (one file) → no card either', pubs().length === 0, pubs().map(x => x.title));
  ok('A5 no e-mail or text to anyone', SENT.length === 0, SENT.length);
  /* patch INVPAGESEND: saving a customer invoice writes a line in Docs (a name and an amount, no file) */
  const line = o => Object.assign({ id: 'DOC_' + (++n), pid: 'PJ1', cat: 'Invoices', name: 'Invoice \u2014 Draw 1 \u2014 Sample Chapel ($1,500).pdf', type: 'invoice', amount: 1500, uploaded: NOW.slice(0, 10), by: 'Invoices', note: 'Draw 1' }, o || {});
  const ln = line(), file = doc({ name: 'Invoice 12 signed.pdf', cat: 'Invoices', type: 'application/pdf', by: 'GrayCo', source: 'intake' }), mk = line({ portalShare: true });
  await seed([ln]); await C.gateScan({});
  ok('A6 an invoice saved on the job: its own line in Docs asks nobody, and does not show in the portal', pubs().length === 0 && !C.gateAllows(await C.gateGet(null, true), J1, C.gateKeyOf('d', ln), ln, null, null), pubs().map(x => x.title));
  await seed([file]); await C.gateScan({}); const pf = pubs().length; await seed([mk]); await C.gateScan({});
  ok('A7 … a real invoice file, or a line a person marked for the portal, still asks', pf === 1 && pubs().length === 1, [pf, pubs().length]);
  /* patch SENTTRUTH: a saved change order writes its own line too; the customer signs the change order itself */
  const cl = o => Object.assign({ id: 'DOC_' + (++n), pid: 'PJ1', coId: 'CO9', cat: 'Change Orders', name: 'Change Order \u2014 Pantry \u2014 2027-01-12', type: 'co', amt: 700, date: NOW.slice(0, 10), status: 'approved', autoFiled: true }, o || {}), cn = cl();
  await seed([cn]); await C.gateScan({}); const c1 = pubs().length; await seed([cl({ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf' })]); await C.gateScan({}); const c2 = pubs().length; await seed([cl({ portalShare: true })]); await C.gateScan({}); const c3 = pubs().length;
  const odd = []; for (const k of ['file', 'docRef', 'fileUrl', 'fileId', 'pdf']) { await seed([line({ [k]: 'x' })]); await C.gateScan({}); odd.push(pubs().length); }
  ok('A8 a change order\u2019s own line without a file asks nobody; with a file, or marked for the portal, it asks', c1 === 0 && c2 === 1 && c3 === 1, [c1, c2, c3]); ok('A9 a file under any other name still asks', odd.every(x => x === 1), odd);
}
/* ── B. unsure files: one card for the batch ── */
let BID = '';
{
  const docs = []; for (let i = 0; i < 3; i++) docs.push(doc({ by: 'GrayCo', source: 'post-job-files', portalShare: true, docRead: { at: NOW, by: 'GrayCo', via: 'intake', kind: 'contract' } }));
  await seed(docs);
  await C.gateScan({});
  const ps = pubs();
  ok('B1 three files the automatic intake put on a job (no person) → ONE "Put in the customer portal" card', ps.length === 1 && ps[0].status === 'waiting', ps.map(x => [x.id, x.title]));
  const it = ps[0] || { meta: {} }; BID = it.id;
  ok('B2 … it lists every file (3 rows, each with its name) and says how many', Array.isArray(it.meta.rows) && it.meta.rows.length === 3 && it.meta.rows.every(r => /Contract page/.test(r.title)) && /3 documents/.test(it.title) && (it.meta.gateKeys || []).length === 3, it);
  const skipKey = ((it.meta.rows || [])[1] || {}).key;
  let r = await C.approvalAction({ op: 'gate_skip', id: it.id, key: skipKey, skip: true }, WHO.pm);
  ok('B3 each file has its own pick: ✕ leave this one out (the job\'s PM)', r.status === 200 && (Q().find(x => x.id === it.id).meta.gateSkip || []).includes(skipKey), r.out);
  r = await C.approvalAction({ op: 'approve', id: it.id }, WHO.pm);
  const G = await C.gateGet(null, true);
  const st = it.meta.rows.map(x => (G.map[x.key] || {}).st);
  ok('B4 approving puts the other two in the portal; the left-out one stays CRM only', r.status === 200 && st[0] === 'approved' && st[2] === 'approved' && st[1] === 'rejected', { st, out: r.out });
  const docs2 = []; for (let i = 0; i < 2; i++) docs2.push(doc({ by: 'GrayCo', source: 'post-job-files', portalShare: true, docRead: { at: NOW, by: 'GrayCo', via: 'intake', kind: 'contract' } }));
  await seed(docs2); await C.gateScan({});
  const p2 = pubs()[0];
  r = await C.approvalAction({ op: 'reject', id: p2.id, reason: 'not for the customer' }, WHO.pm);
  const G2 = await C.gateGet(null, true);
  ok('B5 ✕ Deny on the batch card keeps every file out of the portal', r.status === 200 && p2.meta.gateKeys.every(k => (G2.map[k] || {}).st === 'rejected'), { out: r.out, st: p2.meta.gateKeys.map(k => (G2.map[k] || {}).st) });
}
/* ── C. tidy the per-file cards that already exist ── */
{
  const docs = []; for (let i = 0; i < 4; i++) docs.push(doc({ by: 'GrayCo', source: 'gdoc' }));
  await seed(docs);
  /* the old way: one pending gate row + one card per file, all made in the same hour */
  const gate = get(C.GATE_KEY) || [];
  const keys = docs.map(d => C.gateKeyOf('d', d));
  keys.forEach((k, i) => gate.push({ id: k, pid: 'PJ1', type: 'd', title: docs[i].name, refId: docs[i].id, st: 'pending', at: NOW, aq: 'aq_old_' + i }));
  set(C.GATE_KEY, gate); C._gateReset();
  set('gc_approval_queue', keys.map((k, i) => ({ id: 'aq_old_' + i, kind: 'portal_publish', jobId: 'PJ1', pid: 'PJ1', jobName: J1.name, status: 'waiting', step: 'pm', steps: ['pm'], approvals: [], title: '📄 Put in the customer portal — Document: ' + docs[i].name, createdAt: HOUR + ':0' + i + ':00.000Z', meta: { gateKey: k, type: 'd', refId: docs[i].id, urgency: 'soon' } })));
  set('gc_approval_queue', JSON.stringify(Q()));
  await C.gateScan({});
  const wait = pubs().filter(x => x.status === 'waiting');
  ok('C1 four open per-file cards (same job, same hour) → ONE card listing the four files', wait.length === 1 && (wait[0].meta.rows || []).length === 4 && (wait[0].meta.gateKeys || []).length === 4, pubs().map(x => [x.id, x.status, (x.meta.rows || []).length]));
  const old = pubs().filter(x => x.status !== 'waiting');
  ok('C2 … the other three are archived (kept, never deleted), marked merged — not approved, not sent', old.length === 3 && old.every(x => x.archived === true && x.mergedInto === wait[0].id && !(x.approvals || []).length && x.status !== 'sent'), old);
  const G = await C.gateGet(null, true);
  ok('C3 … nothing was put in the portal on anyone\'s behalf (all four still waiting for a person)', keys.every(k => (G.map[k] || {}).st === 'pending'), keys.map(k => (G.map[k] || {}).st));
  ok('C4 … the gate rows point at the one card', keys.every(k => (G.map[k] || {}).aq === wait[0].id), keys.map(k => (G.map[k] || {}).aq));
  await C.gateScan({});
  ok('C5 running again changes nothing (one card)', pubs().filter(x => x.status === 'waiting').length === 1);
}
/* ── D. crm@: one e-mail with 20 files, no clear job ── */
{
  const CA = require(FN + '/_lib/crmappr.js');
  const files = []; for (let i = 0; i < 20; i++) files.push({ name: 'Scan ' + (i + 1) + '.pdf', type: 'application/pdf', size: 1000 + i, ref: 'sb:crm-files/scan' + i, sha: 'h' + i });
  const rec = { id: 'CRM-b1', at: NOW, status: 'open', by: { email: 'office.demo' + DOM, name: 'Office Demo' }, subject: 'Fwd: papers', preview: '', files, sug: { cat: 'other' }, match: {}, raw: { text: '' } };
  const c = CA.cardFor(rec, CA.guess(rec, { projects: [J1], subs: [] }));
  ok('D1 an e-mail with 20 files and no clear job → ONE card (the e-mail), 20 rows', !!c && c.kind === 'crm_mail' && Array.isArray(c.meta.rows) && c.meta.rows.length === 20 && c.meta.files === 20, c && c.meta);
  ok('D2 … each row is one file with its own "Looks like"', c.meta.rows.every((r, i) => r.name === 'Scan ' + (i + 1) + '.pdf' && typeof r.look === 'string' && r.look.length > 0), c.meta.rows.slice(0, 2));
}
/* ── E. an ambiguous signed copy ── */
{
  const SR = require(ROOT + '/signedrep-core.js');
  const list = [
    { id: 'u1', pid: 'PJ1', name: 'Contract Sample.pdf', ref: 'r1', uploadedAt: '2026-12-01T10:00:00Z' },
    { id: 'u2', pid: 'PJ1', name: 'Contract Sample (1).pdf', ref: 'r2', uploadedAt: '2026-12-02T10:00:00Z' },
    { id: 's1', pid: 'PJ1', name: 'Contract Sample signed.pdf', ref: 'r3', uploadedAt: NOW, signedCopy: true }];
  const sw = SR.sweep(list, { at: NOW, by: 'Demo PM' });
  ok('E1 a signed copy with two look-alike unsigned papers → ONE question ("Which unsigned copy does this replace?"), nothing archived', sw.ask.length === 1 && sw.replaced.length === 0, { ask: sw.ask.length, rep: sw.replaced.length });
  const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
  const a = html.indexOf('if (window.__GC_PATCH_SIGNEDREP__) return;'), b = html.indexOf("console.log('[GC] ✍ signed copies replace their unsigned twins", a);
  const blk = a > 0 && b > a ? html.slice(a, b) : '';
  ok('E2 the question is on the upload\'s own card — the signed-copy block makes no ✅ Approvals card', blk.length > 1000 && !/queueApproval|op:\s*'queue'|gc_approval_queue/.test(blk), blk.length);
}
/* ── F. the page ── */
{
  const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
  ok('F1 📄 Post job files: a person\'s own customer-portal post is live at once (portalLive + who / when), the intake still asks', /if \(rec && m\.dest\.customer\) Object\.assign\(rec, \{ portalShare: true \}\);[^\n]*\n[^\n]*if \(rec && m\.dest\.customer && !it\.quiet\) Object\.assign\(rec, \{ portalLive: true, portalLiveAt: now, portalLiveBy: me\(\) \}\);/.test(html));
}
const f = R.filter(x => !x).length;
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
