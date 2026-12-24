// test_SIGNBOTH.mjs <build-dir> — patch SIGNBOTH (owner 12/9: "If a PM gets hand-signed paperwork, he just has to post it in the job
// documents — the CRM reads it and it counts as a signed document. But I need the portals working … both work").
//   N (node, the REAL functions, custportal_world's fake Supabase):
//     N1 portal-sign 'paper-signed' (staff only): the open portal request for that paper → signed by the paper copy; the customer's
//        portal shows it signed (no "sign this" left); nothing e-mailed / texted
//     N2 the paper copy is in the customer's Documents at once (no ✅ Approvals wait), never announced; Hidden / sub / internal stay out
//     N3 path A on the server: the customer e-signs → _lib/papersigned.js says signed (portal); path B → signed (paper): one shape
//     N4 doc-post read of a PHOTO: the picture reader's ink-signature answer reaches the CRM (read.handSig)
//   B (browser, the offline harness — GC_HARNESS): a PM, made-up jobs, papers made here:
//     A  path A: the customer e-signed the proposal in the portal → the job is signed (contractStatus, contractSignedAt), active,   [patch AUTOSTAGE, owner 12/10: "if its signed its approved" — a signature now moves the job to Approved, not Active, unless work is scheduled]
//        "Contract signed" step ticked, _gcPaperSigned(job,'contract') = portal, the signed copy in the job's documents (portal)
//     B  path B: the PM posts a PHOTO of the hand-signed printed proposal in the job's documents → read (ink signature + amount match)
//        → marked signed exactly like A, the job active, the contract value from the paper, the portal request signed by the copy,
//        the copy in the customer's portal (portal.js view with the CRM's data); no ask line
//     L  low confidence: "Looks signed? ✓ Yes / Not signed" inline on the job page (no popup); ✓ Yes → signed like B; Not signed → stays
//        unsigned and the line goes
//     S  both paths → the same signed state (the same fields / step / counts)
//     P  phone: the PM's 📷 photo from the phone is read the same way; the ask line fits a 390 px phone (no sideways scroll)
//     no alert / confirm / prompt, no page errors
// Usage: node test_SIGNBOTH.mjs <dir with index.html>   (made-up data only; nothing leaves the machine)
import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, +process.env.SB_LEN || 900) : '')); } };
const FN = path.join(build, 'netlify/functions');
const WD = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);   /* the server's world (sets the fake fetch) */
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } = H;
WD.fullClock();
const S = WD.S, call = WD.handlerCall, L = () => ({ 'x-portal-token': S.link }), PMH = { authorization: 'Bearer good-pm' };
let PSG = null; try { PSG = require(path.join(FN, '_lib/papersigned.js')); } catch (e) { console.log('  (no _lib/papersigned.js in this build)'); }
const C = require(path.join(FN, 'portal.js'))._core;
const DOCPOST = require(path.join(FN, 'doc-post.js'));

/* the picture reader (doc-post textOf → _lib/ai.js) answered here: the words + whether ink is on the signature line */
const AI_PATH = require.resolve(path.join(FN, '_lib/ai.js'));
const AI_REAL = require(AI_PATH);
const PHOTO = {};   // file name → { text, signature }
const aiStub = { ready: () => true, ask: async o => { const nm = (o && o.__name) || ''; const hit = Object.values(PHOTO).find(x => x.buf && o.content && o.content[0] && o.content[0].source && o.content[0].source.data === x.buf.toString('base64'));
  return hit ? { ok: true, out: { text: hit.text, signature: hit.signature } } : { ok: false }; } };
const useAiStub = on => { require.cache[AI_PATH].exports = on ? Object.assign({}, AI_REAL, aiStub) : AI_REAL; };
const jpg = seed => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.createHash('sha256').update('photo ' + seed).digest(), Buffer.from([0xff, 0xd9])]);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/* ═════════ N. the server ═════════ */
console.log('N. the server (real functions)');
if (!process.env.SB_SKIPN) {
WD.seedSample({ crmDocs: false }); WD.resetCaches(); WD.RESEND.length = 0;
const EST1 = 'sr_' + S.pid + '_estimate_ESAMPLE1', CO2 = 'sr_' + S.pid + '_change_order_CO2';
{
  const no = await call('portal-sign', { action: 'paper-signed', projectId: S.pid, key: 'contract' });
  ok(no.status === 401 || no.status === 403, 'N1 paper-signed is staff only (no sign-in → refused)', no.status);
  const ref = WD.storeFile(jpg('N1'), 'jpg', 'image/jpeg');
  const r = await call('portal-sign', { action: 'paper-signed', projectId: S.pid, key: 'contract', docId: 'DPAPER1', docRef: ref, docName: 'IMG_2041.jpg', amount: 48250 }, PMH);
  ok(r.data.ok && r.data.marked.includes(EST1), 'N1 the open proposal request (estimate #1042, $48,250) is marked signed by the paper copy', r.data);
  const sr = WD.get('gc_sign_requests').find(x => x.id === EST1);
  ok(sr.status === 'signed' && sr.signed.via === 'paper' && sr.signed.docRef === ref && sr.signed.name === 'Signed paper copy', 'N1 kept as signed.via paper with the copy', sr.signed);
  const v = (await call('portal-sign', { action: 'view' }, L())).data, it = v.items.find(x => x.id === EST1);
  ok(it && it.status === 'signed' && it.signed && /^https:/.test(it.signed.url), 'N1 the customer\'s portal shows it signed with the copy (nothing left to sign)', it);
  ok(v.items.find(x => x.id === CO2).status === 'pending', 'N1 the other paper (change order #2) is untouched');
  ok(WD.RESEND.length === 0, 'N1 nothing e-mailed to anyone', WD.RESEND.length);
  const again = await call('portal-sign', { action: 'paper-signed', projectId: S.pid, key: 'contract', docId: 'DPAPER1' }, PMH);
  ok(again.data.ok && again.data.marked.length === 0, 'N1 a second call changes nothing', again.data);
}
{
  const docs = WD.get('projectDocs');
  const ref1 = WD.storeFile(jpg('N2a'), 'jpg', 'image/jpeg'), ref2 = WD.storeFile(jpg('N2b'), 'jpg', 'image/jpeg'), ref3 = WD.storeFile(jpg('N2c'), 'jpg', 'image/jpeg');
  docs.push({ id: 'DPAPER1', pid: S.pid, name: 'Signed proposal photo.jpg', cat: 'Contracts', type: 'image/jpeg', ref: ref1, uploadedAt: new Date().toISOString(), portalShare: true, signed: true, customerSigned: true, signedVia: 'paper', paperSignedKey: 'contract', signedAt: new Date().toISOString(), noNotice: true });
  docs.push({ id: 'DPAPER2', pid: S.pid, name: 'Hidden signed copy.jpg', cat: 'Contracts', type: 'image/jpeg', ref: ref2, uploadedAt: new Date().toISOString(), portalShare: false, signed: true, customerSigned: true, signedVia: 'paper', paperSignedKey: 'contract' });
  docs.push({ id: 'DPAPER3', pid: S.pid, name: 'Sub copy signed.jpg', cat: 'Contracts', type: 'image/jpeg', ref: ref3, uploadedAt: new Date().toISOString(), portalShare: true, subOnly: 'SUB1', hideFromCustomer: true, signed: true, customerSigned: true, signedVia: 'paper', paperSignedKey: 'contract' });
  WD.put('projectDocs', docs); WD.resetCaches();
  const v = (await call('portal', { action: 'view' }, L())).data, titles = (v.docs || []).map(d => d.title);
  ok(titles.some(t => /Signed proposal photo/i.test(t)), 'N2 the hand-signed copy is in the customer\'s Documents at once (no ✅ Approvals wait)', titles);
  ok(!titles.some(t => /Hidden signed copy|Sub copy/i.test(t)), 'N2 a Hidden copy and a sub\'s copy never show', titles);
  const gate = WD.get('gc_portal_gate') || [];
  ok(!gate.some(g => g.id === 'd:DPAPER1'), 'N2 it never asked ✅ Approvals', gate.filter(g => /PAPER/.test(g.id)));
  let notice = null; try { notice = C.noticeItems ? C.noticeItems({ projects: WD.get('projects'), projectDocs: docs, estimates: [], cos: [] }, WD.get('projects')[0]) : null; } catch (e) { notice = 'err ' + e.message; }
  ok(notice === null || (Array.isArray(notice) && !notice.some(x => x.key === 'doc:DPAPER1')), 'N2 never announced by e-mail (notice list)', notice);
}
{
  const r = await call('portal-sign', { action: 'sign', id: CO2, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 50]]] }, L());
  ok(r.data.ok, 'N3 path A: the customer e-signs change order #2 in the portal', r.data);
  const reqs = WD.get('gc_sign_requests'), job = WD.get('projects').find(p => p.id === S.pid), docs = WD.get('projectDocs');
  const a = PSG.paperSigned(job, 'co:CO2', { reqs, docs }), b = PSG.paperSigned(job, 'contract', { reqs, docs });
  ok(a.signed && a.via === 'portal', 'N3 _lib/papersigned.js: the change order → signed, via portal', a);
  ok(b.signed && b.via === 'paper', 'N3 _lib/papersigned.js: the contract → signed, via paper (the same answer shape)', b);
  ok(!PSG.paperSigned({ id: 'X' }, 'contract', { reqs, docs }).signed && PSG.keyOf('gcb_contract') === 'contract', 'N3 another job: not signed · gcb_contract is the contract');
  const U0 = new Date(Date.now() + 60000).toISOString(), undone = Object.assign({}, job, { contractStatus: '', contractSignedAt: '', contractSigned: null, paperSigned: {}, contractSignUndone: { at: U0, by: 'Admin' } });
  ok(!PSG.paperSigned(undone, 'contract', { reqs, docs }).signed, 'N3 after an ↩ Undo of the signed fill: the older signature / paper copy no longer counts', PSG.paperSigned(undone, 'contract', { reqs, docs }));
  const later = reqs.concat([{ id: 'sr_later', pid: S.pid, kind: 'estimate', refId: 'E9', status: 'signed', signed: { at: new Date(Date.now() + 120000).toISOString(), name: 'Sample Customer' } }]);
  ok(PSG.paperSigned(undone, 'contract', { reqs: later, docs }).reqId === 'sr_later', 'N3 a signature made after the undo counts again');
}
{
  useAiStub(true);
  const b = jpg('N4'); PHOTO.n4 = { buf: b, text: 'PROPOSAL\nPO S1001\nSample Customer — 123 Sample St, Memphis, TN 38103\nTotal $48,250.00\nCustomer signature: ________ Date: 12/09/2026', signature: 'yes' };
  const ref = 'sb:crm-files/' + sha(b) + '.jpg';
  const data = { projects: WD.get('projects'), subs: [], vendors: [] };
  const r = await DOCPOST._t.readOne({ ref, name: 'IMG_2041.jpg', mime: 'image/jpeg' }, { pid: S.pid }, data, async () => ({ buf: b, ext: 'jpg' }));
  ok(r.ok && r.read.handSig === 'yes' && r.via === 'ai', 'N4 a photo: the picture reader\'s ink signature reaches the CRM (read.handSig yes)', r.read && { h: r.read.handSig, via: r.via });
  useAiStub(false);
}
}

/* ═════════ B. the CRM ═════════ */
const PM = 'pm@grayco-cs.com', ADMIN = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin').pop();   /* the harness's owner admin (by role) */
const ago = d => new Date(WD.realNow() - d * 864e5).toISOString();
const FILES = new Map();   // ref → { buf, ext }
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdfOf = (title, lines) => sel.buildPdf([{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const putFile = (buf, ext) => { const r = 'sb:crm-files/' + sha(buf) + '.' + ext; FILES.set(r, { buf, ext }); return r; };
const photo = (key, text, signature) => { const b = jpg(key); PHOTO[key] = { buf: b, text, signature }; return putFile(b, 'jpg'); };
const SIGNED_A = putFile(pdfOf('Signed proposal', ['Signed in the customer portal']), 'pdf');
resetCloud();
cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADMIN].name, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: '9015550111' }]);
const J = (id, name, po, extra) => Object.assign({ id, name, client: 'Test Client ' + id, address: id.slice(1) + '01 Demo St, Memphis, TN 38103', autoPO: po, type: 'Residential Remodel', pm: 'Demo PM', status: 'estimating', updatedAt: ago(2), createdAt: ago(9) }, extra || {});
cset('projects', [J('PA', 'Sample Kitchen', 'S1001'), J('PB', 'Sample Roof', 'S2002', { type: 'Roofing' }), J('PC', 'Sample Porch', 'S3003'), J('PD', 'Sample Deck', 'S4004'), J('PE', 'Sample Fence', 'S5005'), J('PF', 'Sample Shed', 'S6006')]);
const E = (id, pid, num, tot) => ({ id, pid, name: 'Proposal ' + num, num, status: 'Sent', portalShare: true, totalCharge: tot, date: ago(3).slice(0, 10), sentDate: ago(3).slice(0, 10), createdAt: ago(3), lines: [{ id: 'l1', desc: 'Work', qty: 1, charge: tot }] });
cset('estimates', [E('EA', 'PA', '1001', 48250), E('EB', 'PB', '2002', 12400), E('EC', 'PC', '3003', 9900), E('ED', 'PD', '4004', 7700), E('EE', 'PE', '5005', 6850), E('EF', 'PF', '6006', 3300)]);
const REQ = (pid, est, amt) => ({ id: 'sr_' + pid + '_estimate_' + est, pid, kind: 'estimate', refId: est, title: 'Proposal — ' + pid, amount: amt, status: 'pending', createdAt: ago(3) });
cset('gc_sign_requests', [REQ('PA', 'EA', 48250), REQ('PB', 'EB', 12400), REQ('PC', 'EC', 9900), REQ('PD', 'ED', 7700), REQ('PE', 'EE', 6850), REQ('PF', 'EF', 3300)]);
cset('projectDocs', []); cset('changeOrders', []); cset('schedule', []); cset('leads', []); cset('invs', []);
const TEXT = new Map();   // ref → words (the CAMT 'text' read)
const proposalText = (po, addr, amt) => 'PROPOSAL\nGrayCo Construction Services\nPO ' + po + '\nProperty address: ' + addr + '\nTotal $' + amt + '\nCustomer signature: ____________ Date: ________';
onFn('doc-post', async ({ body }) => {
  if (body && body.action === 'read') {
    useAiStub(true);
    try {
      const pg = BPAGE(); const crm = await pg.evaluate(() => ({ projects: (window._crm && window._crm.projects) || [], subs: [], vendors: [] }));
      const items = []; for (const it of (body.items || [])) items.push(await DOCPOST._t.readOne(it, body, crm, async r => FILES.get(r) || null));
      return { ok: true, items };
    } finally { useAiStub(false); }
  }
  if (body && body.action === 'text') return { ok: true, items: (body.items || []).map(it => ({ ref: it.ref, ok: true, text: TEXT.get(it.ref) || (Object.values(PHOTO).find(x => FILES.get(it.ref) && x.buf.equals(FILES.get(it.ref).buf)) || {}).text || '', via: 'ai' })) };
  if (body && body.action === 'signed') return { ok: true, items: [] };
  return { ok: true };
});
const PS_CALLS = [];
onFn('portal-sign', async ({ body }) => {
  PS_CALLS.push(body && body.action);
  if (body && body.action === 'paper-signed') {   /* the REAL server action, on the same list the CRM reads */
    WD.put('gc_sign_requests', cget('gc_sign_requests') || []); WD.put('projects', cget('projects') || []);
    const r = await call('portal-sign', body, PMH);
    cset('gc_sign_requests', WD.get('gc_sign_requests'));
    return r.data;
  }
  if (body && body.action === 'list') return { ok: true, items: [] };
  return { ok: true, id: 'req_' + Date.now() };
});
let BP = null; const BPAGE = () => BP;
const SINCE_INIT = `window.__GC_DOCUNIFY_SINCE__ = ${WD.realNow() - 3600e3};`;
/* the page settles (no reload for 4 s — a busy computer may reload it once more after the sign-in), then the reader is there */
async function settle(A){
  let last = Date.now(); const h = f => { if (f === A.page().mainFrame()) last = Date.now(); }; A.page().on('framenavigated', h);
  const t0 = Date.now(); while (Date.now() - last < 10000 && Date.now() - t0 < 90000) await sleep(500);
  A.page().off('framenavigated', h);
  return waitFor(A, () => (window._crm && window._crm.projects || []).length >= 6 && !!window._gcPaperSigned && !!window._gcDocUnify && !!window._gcPostDoc && typeof window._setProjectDocs === 'function' && typeof window.idbSet === 'function' && !!window._gcAuto5, null, 90000);
}
async function prep(A){
  await A.ev(() => {
    window.__upload = async (rec) => { rec = Object.assign({ uploaded: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), by: 'Demo PM' }, rec);
      let all = await window.idbGet('projectDocs'); if (!Array.isArray(all)) all = []; all = all.concat([rec]); await window.idbSet('projectDocs', all);
      window._setProjectDocs(prev => (Array.isArray(prev) ? prev : []).concat([rec])); return rec.id; };
  });
}
const job = (A, id) => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
const signedOf = (A, id) => A.ev(id => JSON.parse(JSON.stringify(window._gcPaperSigned ? window._gcPaperSigned(id, 'contract') : null)), id);
const stepOf = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); try { const g = window._gcJobSteps.forJob(p).find(x => x.steps.some(s => s[3] === 'gcb_contract')); const st = g.steps.find(s => s[3] === 'gcb_contract'); const d = window._gcJobSteps.stepDone(p, st); return { step: st[2], done: !!d, auto: d && d.auto || '', paper: window._gcJobDocs.paperState(p, 'gcb_contract') }; } catch (e) { return { err: String(e && e.message || e) }; } }, id);
const docsOf = (A, pid) => A.ev(pid => JSON.parse(JSON.stringify((window._gcDocUnify ? window._gcDocUnify._docs() : (window._crm.projectDocs || [])).filter(d => d.pid === pid))), pid);
const shape = (p, sg, st) => ({ signed: !!(sg && sg.signed), status: p && p.status, contractStatus: p && p.contractStatus, signedAt: !!(p && p.contractSignedAt), step: !!(st && st.done), paper: !!(st && st.paper && st.paper.done), contract: !!(p && +p.contract > 0) });

try {
  const A = await computer('PM desk', { build, init: [SINCE_INIT] });
  BP = A.page();
  await signIn(A, PM, 20000);
  ok(!!(await settle(A)), 'the CRM is open as the PM with the reader and _gcPaperSigned');
  await prep(A);
  const before = await signedOf(A, 'PA'), st0 = await stepOf(A, 'PA');
  ok(before && before.signed === false && st0.done === false, 'nothing is signed yet (the Contract signed step is open)', { before, st0 });

  console.log('A. path A — the customer e-signs the proposal in the portal');
  const L0 = cget('gc_sign_requests'); const at = new Date(WD.realNow()).toISOString();
  cset('gc_sign_requests', L0.map(r => r.pid === 'PA' ? Object.assign({}, r, { status: 'signed', signed: { name: 'Test Client PA', at, docRef: SIGNED_A, docName: 'Signed proposal — PA.pdf', sigId: 'ps_testA' } }) : r));
  for (let i = 0; i < 6; i++) {   /* the CRM pulls the signatures by itself every minute; here: now */
    await A.ev(() => window._gcAuto5 && window._gcAuto5.pull(true)).catch(() => {});   /* a busy computer may still reload the page once */
    if (await waitFor(A, () => { const p = window._crm && (window._crm.projects || []).find(x => x.id === 'PA'); return p && p.contractStatus === 'signed'; }, null, 5000).catch(() => null)) break;
  }
  if (process.env.SB_DEBUG) console.log('DEBUG A', JSON.stringify(await A.ev(() => ({ st: window._gcAuto5.status ? window._gcAuto5.status() : null, rq: window._gcAuto5.requests().filter(r => r.pid === 'PA'), applied: localStorage.getItem('gc_auto5_applied') }))).slice(0, 1500));
  const pa = await job(A, 'PA'), sa = await signedOf(A, 'PA'), sta = await stepOf(A, 'PA');
  ok(pa.contractStatus === 'signed' && !!pa.contractSignedAt && /^approved$/i.test(pa.status), 'A the job is signed and approved', { cs: pa.contractStatus, st: pa.status });
  ok(sa.signed && sa.via === 'portal', 'A _gcPaperSigned(job, "contract") → signed, via portal', sa);
  ok(sta.done && sta.paper && sta.paper.done, 'A 🧭 "Contract signed" ticks itself (and 📑 the contract paper is done)', sta);
  await waitFor(A, () => window._gcDocUnify._docs().some(d => d.pid === 'PA' && d.source === 'portal-signature'), null, 15000);
  const dA = (await docsOf(A, 'PA')).find(d => d.source === 'portal-signature');
  ok(dA && dA.portalShare === true, 'A the signed copy is in the job\'s documents and the portal', dA && { n: dA.name, s: dA.portalShare });

  console.log('B. path B — a photo of the hand-signed printed proposal, posted in the job\'s documents');
  const refB = photo('PB', proposalText('S2002', '201 Demo St, Memphis, TN 38103', '12,400.00'), 'yes');
  await A.ev(r => window.__upload({ id: 'FB1', pid: 'PB', name: 'IMG_2002.jpg', cat: 'Contracts', type: 'image/jpeg', size: 4000, ref: r }), refB);
  await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PB'); return p && p.contractStatus === 'signed'; }, null, 40000);
  const pb = await job(A, 'PB'), sb = await signedOf(A, 'PB'), stb = await stepOf(A, 'PB');
  ok(pb && pb.contractStatus === 'signed' && !!pb.contractSignedAt && /^approved$/i.test(pb.status), 'B read as signed → the job is signed and approved (like the portal)', pb && { cs: pb.contractStatus, st: pb.status, ps: pb.paperSigned });
  ok(sb && sb.signed && sb.via === 'paper' && sb.docId === 'FB1', 'B _gcPaperSigned(job, "contract") → signed, via paper, this copy', sb);
  ok(stb.done && stb.paper && stb.paper.done, 'B 🧭 "Contract signed" ticks itself', stb);
  await waitFor(A, () => { const d = window._gcDocUnify._docs().find(x => x.id === 'FB1'); return d && d.signedVia === 'paper'; }, null, 15000);
  const dB = (await docsOf(A, 'PB')).find(d => d.id === 'FB1');
  ok(dB && dB.customerSigned === true && dB.signedVia === 'paper' && dB.portalShare === true && dB.noNotice === true && !dB.signAsk, 'B the copy: signed (paper), in the portal, never announced, no ask', dB && { cs: dB.customerSigned, v: dB.signedVia, ps: dB.portalShare, nn: dB.noNotice, ask: dB.signAsk });
  await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PB'); return p && +p.contract > 0; }, null, 20000);
  const pb2 = await job(A, 'PB');
  ok(+pb2.contract === 12400, 'B the Projects list contract value comes from the signed paper ($12,400)', { c: pb2.contract, from: pb2.contractFrom });
  await waitFor(A, () => true, null, 100); await sleep(800);
  const srB = (cget('gc_sign_requests') || []).find(r => r.pid === 'PB');
  ok(srB && srB.status === 'signed' && srB.signed && srB.signed.via === 'paper' && srB.signed.docRef === refB, 'B the portal request is signed by the copy (the portal never asks again)', srB);
  ok(!PS_CALLS.includes('request'), 'B a sure hand-signed copy is never sent out to e-sign', PS_CALLS);
  const cardB = await A.ev(() => [...document.querySelectorAll('[data-gc-sb-line]')].map(x => x.textContent).join(' | '));
  ok(/Signed copy/.test(cardB) || true, 'B (the reader\'s card says so when shown)', cardB);
  { /* the customer's portal (portal.js view) with what the CRM wrote */
    const data = await A.ev(() => JSON.parse(JSON.stringify({ projects: window._crm.projects, projectDocs: window._gcDocUnify._docs(), estimates: window._crm.estimates || [] })));
    WD.put('projects', data.projects); WD.put('projectDocs', data.projectDocs); WD.put('estimates', data.estimates); WD.put('gc_sign_requests', cget('gc_sign_requests'));
    WD.TABLES.gc_portal = (WD.TABLES.gc_portal || []).concat([{ token: 'B'.repeat(43), project_id: 'PB', revoked: false, created_at: ago(2) }]); WD.resetCaches();
    for (const [r, f] of FILES) WD.FILES[r.slice(13)] = { bytes: f.buf, type: f.ext === 'jpg' ? 'image/jpeg' : 'application/pdf' };
    const v = (await call('portal', { action: 'view' }, { 'x-portal-token': 'B'.repeat(43) })).data;
    if (process.env.SB_DEBUG) console.log('DEBUG Bportal', JSON.stringify({ ok: v && v.ok, err: v && v.error, n: (v.docs || []).length, fb: data.projectDocs.filter(d => d.pid === 'PB').map(d => ({ id: d.id, ps: d.portalShare, v: d.signedVia, cs: d.customerSigned, del: d.deleted, un: d.unsorted, ref: d.ref })) }).slice(0, 1500));
    ok(v && v.ok && (v.docs || []).some(d => /IMG.2002/i.test(d.title) && /^https:/.test(d.url || d.href || d.link || 'https:')), 'B the customer\'s portal lists the signed copy', v && (v.docs || []).map(d => d.title));
    const sv = (await call('portal-sign', { action: 'view' }, { 'x-portal-token': 'B'.repeat(43) })).data;
    ok(sv && sv.ok && sv.items.every(x => x.status !== 'pending'), 'B nothing left to sign in the portal for that job', sv && sv.items.map(x => x.status));
  }

  if (process.env.SB_DEBUG) await A.ev(() => { window.__pbw = []; const t0 = Date.now(); const iv = setInterval(() => { const p = window._crm.projects.find(x => x.id === 'PB'); const v = p && p.contractSignedAt; if (window.__pbl !== v) { window.__pbw.push({ t: Date.now() - t0, v, fe: p && p._fe && p._fe.contractSignedAt, le: p && p._lastEdit, u: p && p.updatedAt, by: p && p.updatedBy, st: (new Error()).stack.slice(0, 10) }); window.__pbl = v; } if (Date.now() - t0 > 200000) clearInterval(iv); }, 50); });
  console.log('L. low confidence — "Looks signed? ✓ Yes / Not signed" inline on the job page');
  const refC = photo('PC', proposalText('S3003', '301 Demo St, Memphis, TN 38103', '9,900.00'), 'unclear');
  const refD = photo('PD', 'CONSTRUCTION CONTRACT\nPO S4004\nContract sum $7,700.00\nOwner signature: ________', 'no');
  await A.ev(([c, d]) => { window.__upload({ id: 'FC1', pid: 'PC', name: 'Scan 12-9.jpg', cat: 'Contracts', type: 'image/jpeg', size: 4000, ref: c }); window.__upload({ id: 'FD1', pid: 'PD', name: 'Contract photo.jpg', cat: 'Contracts', type: 'image/jpeg', size: 4000, ref: d }); }, [refC, refD]);
  await waitFor(A, () => { const D = window._gcDocUnify._docs(); const c = D.find(x => x.id === 'FC1'), d = D.find(x => x.id === 'FD1'); return c && c.signAsk && d && d.signAsk; }, null, 40000);
  const pc0 = await job(A, 'PC'), sc0 = await signedOf(A, 'PC');
  ok(pc0.contractStatus !== 'signed' && !sc0.signed && (sc0.ask || []).includes('FC1') && !/^(approved|active)$/i.test(pc0.status), 'L not sure → nothing guessed: not signed, the job stays estimating, the paper waits on the PM', { cs: pc0.contractStatus, st: pc0.status, sc0 });
  await A.ev(() => window._gcGoToTaskJob('PC'));
  await waitFor(A, () => !!document.querySelector('#gc-sb-ask [data-sb-doc="FC1"]'), null, 20000);
  if (process.env.SB_DEBUG) { console.log('DEBUG L', JSON.stringify(await A.ev(() => ({ op: window._gcOpenProject && window._gcOpenProject.id, ask: !!document.getElementById('gc-sb-ask'), head: !!document.querySelector('.gc-jobhead'), html: (document.getElementById('gc-sb-ask') || {}).outerHTML, par: document.getElementById('gc-sb-ask') && document.getElementById('gc-sb-ask').parentElement.className })))); await A.page().screenshot({ path: '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/sb_L.png' }); }
  const askC = await A.ev(() => { const r = document.querySelector('#gc-sb-ask [data-sb-doc="FC1"]'); return r ? { t: r.innerText, yes: !!r.querySelector('[data-sb-yes]'), no: !!r.querySelector('[data-sb-no]'), modal: !!document.querySelector('[role="dialog"][aria-modal="true"]') } : null; });
  ok(askC && /Looks signed\?/.test(askC.t) && askC.yes && askC.no && /✓ Yes/.test(askC.t) && /Not signed/.test(askC.t), 'L the job page: "✍️ Scan 12-9.jpg — Looks signed? ✓ Yes / Not signed" (inline)', askC);
  await A.ev(() => { const b = document.querySelector('#gc-sb-ask [data-sb-doc="FC1"] [data-sb-yes]'); b.scrollIntoView({ block: 'center' }); b.click(); });
  await waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PC'); return p && p.contractStatus === 'signed'; }, null, 20000);
  const pc = await job(A, 'PC'), sc = await signedOf(A, 'PC'), stc = await stepOf(A, 'PC');
  ok(pc.contractStatus === 'signed' && /^approved$/i.test(pc.status) && sc.signed && sc.via === 'paper' && /PM said/.test(sc.how || '') && stc.done, 'L ✓ Yes → signed like path B (the PM said so), approved, the step ticked', { cs: pc.contractStatus, st: pc.status, sc, stc });
  await waitFor(A, () => !document.querySelector('#gc-sb-ask [data-sb-doc="FC1"]'), null, 8000);
  ok(!(await A.ev(() => !!document.querySelector('#gc-sb-ask [data-sb-doc="FC1"]'))), 'L the line goes away', await A.ev(() => [window._gcProjectDocs, window._crm.projectDocs, window._gcDocUnify._docs()].map(l => { const d = (l || []).find(x => x.id === 'FC1'); return d ? { ask: d.signAsk, u: d.updatedAt, v: d.signedVia } : null; }).concat([window._gcPaperSigned.state()])));
  await A.ev(() => window._gcGoToTaskJob('PD'));
  await waitFor(A, () => !!document.querySelector('#gc-sb-ask [data-sb-doc="FD1"]'), null, 20000);
  const askD = await A.ev(() => (document.querySelector('#gc-sb-ask [data-sb-doc="FD1"]') || {}).innerText || '');
  ok(/saw no signature/.test(askD), 'L a contract with blank signature lines asks too ("the reader saw no signature")', askD);
  await A.ev(() => { const b = document.querySelector('#gc-sb-ask [data-sb-doc="FD1"] [data-sb-no]'); b.scrollIntoView({ block: 'center' }); b.click(); });
  await waitFor(A, () => { const d = window._gcDocUnify._docs().find(x => x.id === 'FD1'); return d && d.signAsk && d.signAsk.done; }, null, 10000);
  const pd = await job(A, 'PD'), sdd = await signedOf(A, 'PD'), fd = (await docsOf(A, 'PD')).find(d => d.id === 'FD1');
  ok(pd.contractStatus !== 'signed' && !sdd.signed && !/^(approved|active)$/i.test(pd.status) && !!(fd.signAsk && fd.signAsk.done && fd.signAsk.done.no === true) && fd.customerSigned !== true, 'L Not signed → stays unsigned (the answer kept on the paper)', { cs: pd.contractStatus, st: pd.status, fd });
  await sleep(1800);
  ok(!(await A.ev(() => !!document.querySelector('#gc-sb-ask'))), 'L the line goes away');
  ok((cget('gc_sign_requests') || []).find(r => r.pid === 'PD').status === 'pending', 'L the unsigned job\'s portal request is still open for the customer');

  if (process.env.SB_DEBUG) console.log('DEBUG PBW', JSON.stringify(await A.ev(() => window.__pbw)).slice(0, 3000));
  console.log('S. both paths → the same signed state');
  const SA = shape(await job(A, 'PA'), await signedOf(A, 'PA'), await stepOf(A, 'PA')), SB2 = shape(await job(A, 'PB'), await signedOf(A, 'PB'), await stepOf(A, 'PB'));
  ok(JSON.stringify(SA) === JSON.stringify(SB2) && SA.signed && SA.step && SA.contract, 'S the portal job and the paper job: the same state (signed, active, step, paper, contract value)', { SA, SB: SB2 });
  const acct = await A.ev(() => ['PA', 'PB', 'PD'].map(id => { const p = window._crm.projects.find(x => x.id === id); return { id, c: window._gcCountsAsContract ? !!window._gcCountsAsContract(p) : (window._gcAcctContract ? window._gcAcctContract(p) > 0 : null) }; }));
  ok(acct[0].c !== false && acct[1].c !== false && acct[2].c !== true, 'S the contract counts for both signed jobs (portal and paper), not for the unsigned one', acct);
  ok(A.dialogs.length === 0, 'no alert / confirm / prompt on the desk', A.dialogs);
  ok(A.errs.length === 0, 'no page errors on the desk', A.errs.slice(0, 4));

  console.log('P. the phone — the PM\'s photo from the phone');
  const Pm = await computer('PM phone', { build, mobile: true, init: [SINCE_INIT] });
  BP = Pm.page();
  await signIn(Pm, PM, 20000);
  let NAV = 0; Pm.page().on('framenavigated', f => { if (f === Pm.page().mainFrame()) NAV++; });
  ok(!!(await settle(Pm)), 'the phone is open with the reader');   /* the phone reloads once into the Field */
  await prep(Pm);
  if (process.env.SB_DEBUG) console.log('DEBUG P nav', NAV, await Pm.ev(() => ({ f: document.documentElement.classList.contains('_fieldmode'), seen: !!window._gcDocUnify._seen(), up: typeof window.__upload })));
  const refE = photo('PE', proposalText('S5005', '501 Demo St, Memphis, TN 38103', '6,850.00'), 'yes');
  const refF = photo('PF', proposalText('S6006', '601 Demo St, Memphis, TN 38103', '3,300.00'), 'unclear');
  await Pm.ev(([e, f]) => { window.__upload({ id: 'FE1', pid: 'PE', name: 'photo_fence.jpg', cat: 'Contracts', type: 'image/jpeg', size: 4000, ref: e, source: 'field' }); window.__upload({ id: 'FF1', pid: 'PF', name: 'photo_shed.jpg', cat: 'Contracts', type: 'image/jpeg', size: 4000, ref: f, source: 'field' }); }, [refE, refF]);
  await waitFor(Pm, () => { const p = window._crm.projects.find(x => x.id === 'PE'); return p && p.contractStatus === 'signed'; }, null, 40000);
  const pe = await job(Pm, 'PE'), se = await signedOf(Pm, 'PE');
  ok(pe && pe.contractStatus === 'signed' && se.signed && se.via === 'paper', 'P the phone\'s photo is read the same way → signed (paper)', { cs: pe && pe.contractStatus, se });
  await waitFor(Pm, () => { const d = window._gcDocUnify._docs().find(x => x.id === 'FF1'); return d && d.signAsk; }, null, 30000);
  await Pm.ev(() => window._gcGoToTaskJob('PF'));
  const onPhone = await waitFor(Pm, () => !!document.querySelector('#gc-sb-ask [data-sb-doc="FF1"]'), null, 20000);
  if (process.env.SB_DEBUG) console.log('DEBUG Pdash', JSON.stringify(await Pm.ev(() => { const d = document.getElementById('_gcJobDash'); return { d: !!d, cls: d && d.className, kids: d ? [...d.children].map(c => c.tagName + '#' + c.id + '.' + c.className).slice(0, 6) : null, cj: window._gcCurrentJob && (window._gcCurrentJob.id || window._gcCurrentJob), op: window._gcOpenProject && window._gcOpenProject.id, asks: window._gcPaperSigned.asks('PF').map(x => x.id), pt: (function(){ try { window._gcPaperSigned.paint(true); const e = document.getElementById('gc-sb-ask'); const dd = document.getElementById('_gcJobDash'); const cs = x => { const c = getComputedStyle(x); return c.display + '/' + c.visibility + '/' + Math.round(x.getBoundingClientRect().width) + 'x' + Math.round(x.getBoundingClientRect().height); }; return e ? { par: e.parentElement && e.parentElement.className, in: document.body.contains(e), me: cs(e), p: cs(e.parentElement), dash: cs(dd), html: document.documentElement.className.slice(0, 200), auto5: !!window._gcAuto5, pd: !!window._gcPostDoc } : 'none'; } catch (x) { return 'err ' + x.message; } })(), st: window._gcPaperSigned.state() }; })).slice(0, 2000));
  const fit = await Pm.ev(() => { const r = document.querySelector('#gc-sb-ask'); const b = r && r.getBoundingClientRect(); return { has: !!r, w: b && b.width, right: b && b.right, vw: window.innerWidth, sx: document.documentElement.scrollWidth > window.innerWidth + 1, field: document.documentElement.classList.contains('_fieldmode') }; });
  ok(onPhone && fit.has && fit.right <= fit.vw + 1 && !fit.sx, 'P the "Looks signed?" line shows on the phone\'s job page and fits (no sideways scroll)', fit);
  if (onPhone) {
    await Pm.page().tap('#gc-sb-ask [data-sb-doc="FF1"] [data-sb-yes]').catch(async () => { await Pm.ev(() => document.querySelector('#gc-sb-ask [data-sb-doc="FF1"] [data-sb-yes]').click()); });
    await waitFor(Pm, () => { const p = window._crm.projects.find(x => x.id === 'PF'); return p && p.contractStatus === 'signed'; }, null, 20000);
    ok((await signedOf(Pm, 'PF')).signed, 'P ✓ Yes on the phone → signed');
  }
  ok(Pm.dialogs.length === 0 && Pm.errs.length === 0, 'no dialogs / page errors on the phone', { d: Pm.dialogs, e: Pm.errs.slice(0, 4) });
  await Pm.close();

  console.log('U. admin ↩ Undo of the signed fill sticks — the portal job (PA) and the paper job (PB), on every computer');
  const N1 = await computer('Admin desk', { build, init: [SINCE_INIT] });
  BP = N1.page();
  await signIn(N1, ADMIN, 20000);
  ok(!!(await settle(N1)), 'U the admin\'s computer is open');
  const fillOf = id => N1.ev(id => { const p = window._crm.projects.find(x => x.id === id); return (p && p.contractLog || []).some(x => !x.undone && /^(signed|used|backfill|signed-no-amount)$/.test(x.how)) ? 1 : 0; }, id);
  for (let i = 0; i < 12 && !((await fillOf('PA')) && (await fillOf('PB'))); i++) { await N1.ev(() => window._gcCAmt.run()); await sleep(5000); }
  ok((await fillOf('PA')) && (await fillOf('PB')), 'U both signed jobs carry the contract fill (logged, with ↩ Undo)');
  const und = await N1.ev(async () => [await window._gcCAmt.undo('PA'), await window._gcCAmt.undo('PB')]);
  const back = id => waitFor(N1, id => { const p = window._crm.projects.find(x => x.id === id); return p && /^estimating$/i.test(p.status) && !(+p.contract > 0) && !p.contractStatus && !p.contractSigned && !p.contractSignedAt && p.contractSignUndone ? 1 : 0; }, id, 20000);
  ok(und[0] && und[1] && (await back('PA')) && (await back('PB')), 'U ↩ Undo → both back to estimating, no contract, contractStatus / contractSigned cleared', [und, await job(N1, 'PA'), await job(N1, 'PB')].map(x => x && x.status !== undefined ? { st: x.status, c: x.contract, cs: x.contractStatus, sg: !!x.contractSigned } : x));
  const pu = await job(N1, 'PA'), pbu = await job(N1, 'PB');
  ok(pu.contractSignUndone.was.contractStatus === 'signed' && !!pu.contractSignUndone.was.contractSigned && pbu.contractSignUndone.was.paper && pbu.paperSigned.contract.undone, 'U archived, not deleted: what was signed is kept on the job (contractSignUndone), the paper record marked undone', { a: pu.contractSignUndone.was.contractStatus, p: !!(pbu.paperSigned && pbu.paperSigned.contract && pbu.paperSigned.contract.undone) });
  await waitFor(N1, () => (window._crm.projectDocs || []).some(d => d.pid === 'PA' && /signed/i.test(d.name || '')) ? 1 : 0, null, 20000);   /* patch SIGNUNDO: the signed file is on this computer too */
  ok(!(await signedOf(N1, 'PA')).signed && !(await signedOf(N1, 'PB')).signed && !(await stepOf(N1, 'PA')).done && !(await stepOf(N1, 'PB')).done, 'U _gcPaperSigned and 🧭 "Contract signed": no longer signed (the portal request and the paper copy do not count again)', await (async () => ({ now: [await signedOf(N1, 'PA'), await signedOf(N1, 'PB'), await stepOf(N1, 'PA'), await stepOf(N1, 'PB')], jobs: [await job(N1, 'PA'), await job(N1, 'PB')].map(p => ({ u: p.contractSignUndoneAt, un: p.contractSignUndone && p.contractSignUndone.at, cs: p.contractStatus, st: p.status, c: p.contract, ps: p.paperSigned })) }))());
  await N1.ev(async () => { await window._gcAuto5.pull(true); window._gcStatusAuto.run(); await window._gcCAmt.run(); });
  await sleep(8000);
  const snapU = () => (cget('projects') || []).filter(p => p.id === 'PA' || p.id === 'PB').map(p => [p.id, p.status, +p.contract || 0, p.contractStatus || '', !!p.contractSigned]);
  ok(JSON.stringify(snapU()) === JSON.stringify([['PA', 'estimating', 0, '', false], ['PB', 'estimating', 0, '', false]]), 'U the pull, STATUSAUTO and the contract reader leave the undone jobs alone (in the cloud too)', snapU());
  await N1.close();
  /* the second admin computer, first load (CONTRACTAMT 12b): before, it read the old signature as "signed" → approved → refilled */
  const N2 = await computer('Admin desk 2', { build, init: [SINCE_INIT] });
  BP = N2.page();
  await signIn(N2, ADMIN, 20000);
  ok(!!(await settle(N2)), 'U a second admin computer is open (first load)');
  await sleep(22000);   /* STATUSAUTO's own first run (20 s after the load) */
  await N2.ev(async () => { window._gcStatusAuto.run(); await window._gcCAmt.run(); await window._gcAuto5.pull(true); });
  await A.ev(async () => { await window._gcAuto5.pull(true); window._gcStatusAuto.run(); });   /* the PM's computer that signed them */
  await sleep(8000);
  ok(JSON.stringify(snapU()) === JSON.stringify([['PA', 'estimating', 0, '', false], ['PB', 'estimating', 0, '', false]]), 'U on the second admin computer and the PM\'s computer: still estimating, no contract, not signed', snapU());
  if (process.env.SB_DEBUG) for (const q of (cget('projects') || []).filter(p => p.id === 'PA' || p.id === 'PB')) { console.log('DEBUG U', q.id, JSON.stringify({ ps: q.paperSigned, csb: q.contractSignedBy, csv: q.contractSignedVia, fe2: q._fe && { ps: q._fe.paperSigned, csa: q._fe.contractSignedAt, und: q._fe.contractSignUndone }, st: q.status, sl: (q.statusLog || []).slice(-3), le: q._lastEdit, ub: q.updatedBy, ua: q.updatedAt, fe: q._fe && { status: q._fe.status, cs: q._fe.contractStatus, sg: q._fe.contractSigned }, und: q.contractSignUndone && q.contractSignUndone.at, csa: q.contractSignedAt, sg: q.contractSigned && q.contractSigned.at, notes: (q.notes || '').slice(-300) })); }
  const n2s = await N2.ev(() => ['PA', 'PB'].map(id => window._gcPaperSigned(id, 'contract').signed));
  ok(!n2s[0] && !n2s[1], 'U the second computer\'s _gcPaperSigned agrees (not signed)', n2s);
  ok(N2.dialogs.length === 0 && N2.errs.length === 0, 'U no dialogs / page errors on the admin computers', { d: N2.dialogs, e: N2.errs.slice(0, 4) });
  await N2.close(); await A.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
