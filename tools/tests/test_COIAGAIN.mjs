// test_COIAGAIN.mjs <build-dir> — patch COIAGAIN (owner 12/3: "I ALREADY CLICKED THESE TO CONFIRM FOR TRUTH WHATS GOING ON").
//   The real cause (live data, 12/3): the server read of the sub's W-9 / COI was closed ('applied') and the sub had w9ReadAt /
//   coiReadAt, but the sub's file objects were lost from the cloud copies (an older copy of the sub won a sync) and the sub-portal
//   paper was filed onto the sub again as a fresh file with no read mark → the card came back on every computer.
//   Node: sub-doc-read closedOf (no read values) and _lib/subdocdeny.js (a deny before any read leaves a 'rejected' stub).
//   Browser (offline harness, made-up data):
//   1. desk A: Read & confirm a sub-portal COI → gone.
//   2. the churn: the cloud's copy of the sub loses the file, the paper is filed again (same file, no read mark) → desk B (another
//      computer, fresh) and desk A after a reload: the card does not come back.
//   3. a sub whose W-9 was confirmed days ago (w9ReadAt) and whose server record is gone: its re-filed W-9 is not listed (self-heal).
//   4. a genuinely new file for the same sub → listed, the card says "new upload <date>".
//   5. ✕ Deny on a file nobody read yet → on another computer the re-filed copy is not listed either.
// Usage: node test_COIAGAIN.mjs <dir with index.html + netlify/>   (GC_HARNESS = the offline harness_N.mjs; NOBROWSER=1: node part only)
import { pathToFileURL } from 'url'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const HEX = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const REF_A = HEX('a'), REF_B = HEX('b'), REF_C = HEX('c'), REF_D = HEX('d'), REF_E = HEX('e');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const day = d => { const t = new Date(Date.now() - d * 864e5); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };

console.log('A. server');
{
  const SDR = require(path.join(build, 'netlify/functions/sub-doc-read.js'));
  const cl = SDR._core && SDR._core.closedOf ? SDR._core.closedOf([{ id: 'sd_1', ref: REF_A, status: 'applied', subId: 'S1', kind: 'coi', fields: { insPolicy: 'X' }, tinMasked: '**-***1234', doneBy: 'o@example.com', doneAt: ago(1) }, { id: 'sd_2', ref: REF_B, status: 'new' }]) : null;
  ok(Array.isArray(cl) && cl.length === 1 && cl[0].ref === REF_A && cl[0].status === 'applied' && !('fields' in cl[0]) && !('tinMasked' in cl[0]) && !('doneBy' in cl[0]), 'closedOf: decided files only, by ref, no read values / tax id / who', cl);
  const SD = require(path.join(build, 'netlify/functions/_lib/subdocdeny.js'));
  let reads = [{ id: 'sd_x', ref: REF_C, status: 'applied' }];
  const deps = { readsUpdate: async fn => { const r = fn(reads); if (!r) return { ok: false }; reads = r.list; return { ok: r.check(r.list) }; }, hub: null, crmSubs: async () => [], sendMail: async () => true, sendSms: async () => ({ ok: true }), optout: async () => ({}), portalLink: async () => '', bidsUrl: '' };
  const r = await SD.reject({ act: 'reject', ref: REF_D, subId: 'S9', kind: 'w9', reason: 'Wrong company name', fileName: 'W9.pdf' }, { email: 'o@example.com' }, deps);
  const st = reads.find(x => x.ref === REF_D);
  ok(r.read && st && st.status === 'rejected' && st.stub === true && st.id === 'sd_' + 'd'.repeat(20), 'a deny before any read leaves a rejected stub for the file', { r: r.read, st });
  await SD.reject({ act: 'reject', ref: REF_D, subId: 'S9', kind: 'w9', reason: 'again' }, {}, deps);
  ok(reads.filter(x => x.ref === REF_D).length === 1, 'denying it again adds nothing');
}
if (process.env.NOBROWSER) { console.log((fail ? 'FAILED ' : 'ALL PASS ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }

const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs').href);
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
const paper = (id, ref, name, kind, d) => ({ id, ref, name, type: 'application/pdf', kind, exp: '', date: day(d), source: 'sub-portal' });
const SUBS = () => [
  { id: 'S1', name: 'Demo Construction LLC', trade: 'Framing', isSub: true, updatedAt: ago(5), files: [paper('SPF_e1', REF_A, '26-27 COI Demo.pdf', 'coi', 0)] },
  { id: 'S2', name: 'Demo Concrete LLC', trade: 'Concrete', isSub: true, w9: true, w9ReadAt: ago(1), w9ReadBy: 'Office', updatedAt: ago(1), files: [paper('SPF_e2', REF_B, 'W9 Demo.pdf', 'w9', 3)] },
  { id: 'S3', name: 'Demo Paint Co', trade: 'Paint', isSub: true, updatedAt: ago(5), files: [paper('SPF_e3', REF_D, 'Paint W9.pdf', 'w9', 0)] }];
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
H.cset('subs', SUBS()); H.cset('vendors', SUBS());
['projects', 'invs', 'leads', 'customers', 'projectDocs', 'punch', 'expenses'].forEach(k => H.cset(k, []));
/* the server as patched: ?list=1 → open reads + the decided files (closed); an old server ignores nothing new from the page */
const SRV = { reads: [] };
H.onFn('sub-doc-read', ({ method, query, body }) => {
  if (method === 'GET' && query.list) return { ok: true, items: SRV.reads.filter(r => r.status === 'new' && !r.stub), closed: SRV.reads.filter(r => r.status !== 'new').map(r => ({ id: r.id, ref: r.ref, subId: r.subId, kind: r.kind, status: r.status, at: r.at, doneAt: r.doneAt })) };
  const b = body || {};
  if (b.act === 'done') { const r = SRV.reads.find(x => x.id === b.id); if (r && r.status === 'new') { r.status = b.dismiss ? 'dismissed' : 'applied'; r.doneAt = new Date().toISOString(); } return { ok: true }; }
  if (b.act === 'reject') { let hit = SRV.reads.filter(r => r.id === b.id || r.ref === b.ref); if (!hit.length) SRV.reads.push({ id: 'sd_' + b.ref.slice(13, 33), ref: b.ref, subId: b.subId, kind: b.kind, status: 'rejected', stub: true, doneAt: new Date().toISOString() }); else hit.forEach(r => { r.status = 'rejected'; }); return { ok: true }; }
  if (b.act) return { ok: true };
  const id = 'sd_' + b.ref.slice(13, 33); let r = SRV.reads.find(x => x.id === id);
  if (!r) { r = { id, at: new Date().toISOString(), subId: b.subId, name: b.name, ref: b.ref, kind: b.kind, fields: b.kind === 'w9' ? { legalName: 'Demo LLC' } : { insCarrier: 'Demo Mutual', insPolicy: 'GL-1', insExp: '2027-03-01' }, status: 'new', source: b.source }; SRV.reads.push(r); }
  return { ok: true, read: r };
});
const list = v => typeof v === 'string' ? JSON.parse(v) : v;
const refsOn = c => c.ev(() => window._gcAUTAI.subDocs().map(x => x.ref.slice(13, 14)).sort().join(''));
async function ready(c, nm){ ok(await H.signIn(c, ADMIN, 25000), nm + ': admin signs in'); /* the made-up subs themselves must be on this computer: "3 or more subs" was already true of the CRM's built-in starter list of
     suppliers (Home Depot Pro, Lowe's Pro, … ids V1–V45) before the cloud's copy arrived — the scan then saw no papers (flaky) */
  await H.waitFor(c, () => !!window._gcAUTAI && !!window._gcCoiAppr && !!window._gcPullNow && ['S1', 'S2', 'S3'].every(id => (window._crm && window._crm.subs || []).some(x => x && x.id === id)), null, 30000); await H.sleep(1000); }
async function scan(c){ await c.ev(() => window._gcAUTAI.scanSubDocs()); await H.sleep(1500); return refsOn(c); }
/* the real-world churn: an older copy of the sub (without the file) wins the cloud, then the paper is filed onto it again (no read mark) */
function churn(id, f){
  for (const k of ['vendors', 'subs']) H.cset(k, list(H.cget(k)).map(x => x && x.id === id ? Object.assign({}, x, { files: [], updatedAt: new Date(Date.now() + 500).toISOString() }) : x));
  for (const k of ['vendors', 'subs']) H.cset(k, list(H.cget(k)).map(x => x && x.id === id ? Object.assign({}, x, { files: [f], updatedAt: new Date(Date.now() + 1500).toISOString() }) : x));
}

const A = await H.computer('DeskA', { build });
try {
  console.log('1. desk A: Read & confirm');
  await ready(A, 'desk A');
  const r0 = await scan(A);
  ok(r0 === 'ad', 'desk A lists the new COI (the W-9 confirmed days ago is not listed)', r0);
  await A.ev(r => window._gcAUTAI.openSubDoc(r), REF_A);
  ok(await H.waitFor(A, () => !!document.getElementById('_gcSdOk'), null, 15000), 'the read values show');
  await A.page().click('#_gcSdOk'); await H.sleep(2500);
  ok(!/a/.test(await refsOn(A)) && SRV.reads.find(r => r.ref === REF_A).status === 'applied', 'confirmed: gone here, the server read closed');
  console.log('2. the file is lost from the cloud copy and filed again from the sub portal');
  churn('S1', paper('SPF_e1', REF_A, '26-27 COI Demo.pdf', 'coi', 0));
  await A.ev(() => window._gcPullNow(true)); await H.sleep(3000);
  ok(!/a/.test(await scan(A)), 'desk A after the pull + re-scan: still gone', await refsOn(A));
} finally { await A.b.close().catch(() => {}); }

churn('S1', paper('SPF_e1', REF_A, '26-27 COI Demo.pdf', 'coi', 0));   /* the computer that files sub-portal papers files it again (its cloud copy has no such file) */
const B = await H.computer('DeskB', { build });
try {
  await ready(B, 'desk B');
  const lb = await B.ev(() => (window._crm.subs.find(x => x.id === 'S1') || {}).files || []);
  ok(lb.length === 1 && !lb[0].aiRead, 'desk B holds the re-filed copy (no read mark) — the case that came back', lb.map(f => ({ ref: f.ref.slice(13, 14), read: !!f.aiRead })));
  const rb = await scan(B);
  ok(!/a/.test(rb), 'desk B: the COI confirmed on desk A is not listed', rb);
  ok(!/b/.test(rb), 'desk B: a W-9 the sub record says was read days ago is not listed (self-heal, no server record)', rb);
  const ib = await B.ev(() => window._gcCoiAppr.items().map(x => x.ref.slice(13, 14)).join(''));
  ok(!/[ab]/.test(ib), '✅ Approvals on desk B has no card for them', ib);
  console.log('4. a genuinely new file');
  for (const k of ['vendors', 'subs']) H.cset(k, list(H.cget(k)).map(x => x && x.id === 'S1' ? Object.assign({}, x, { files: x.files.concat([paper('SPF_e9', REF_E, '27-28 COI Demo.pdf', 'coi', 0)]), updatedAt: new Date(Date.now() + 2500).toISOString() }) : x));
  await B.ev(() => window._gcPullNow(true)); await H.sleep(3000);
  const rn = await scan(B);
  ok(/e/.test(rn) && !/a/.test(rn), 'the new COI is listed, the confirmed one is not', rn);
  const it = await B.ev(() => { const r = window._gcCoiAppr.rows().find(x => /27-28/.test(x.title)); return r ? r.chain : null; });
  ok(it && /^new upload \d{1,2}\/\d{1,2} · not read yet/.test(it), 'its card says "new upload <date>"', it);
  console.log('4b. the file list does not churn (patch REDFIX)');
  const mg = await B.ev(([ra, re]) => {
    const f = (ref, n) => ({ id: 'SPF_' + n, ref, name: n + '.pdf', kind: 'coi', date: '2026-12-01', source: 'sub-portal' });
    const stale = { id: 'SX', name: 'Demo Merge Co', isSub: true, files: [f(ra, 'old')], updatedAt: '2026-12-04T10:00:05.000Z' };   /* a desk's copy, re-saved later */
    const cloud = { id: 'SX', name: 'Demo Merge Co', isSub: true, files: [f(ra, 'old'), f(re, 'new')], updatedAt: '2026-12-04T10:00:00.000Z' };   /* the sub portal filed a new paper */
    const one = window._gcUnionMerge('vendors', [stale], [cloud])[0];
    const gone = Object.assign({}, stale, { filesGone: window._gcSubFileGone([], f(re, 'new')) });   /* removed on purpose with the ✕ */
    const two = window._gcUnionMerge('vendors', [gone], [cloud])[0];
    const back = window._gcUnionMerge('vendors', [cloud], [gone])[0];
    return { one: one.files.map(x => x.name), two: two.files.map(x => x.name), back: back.files.map(x => x.name), gone: (back.filesGone || []).length };
  }, [REF_A, REF_C]);
  ok(mg && mg.one.join() === 'old.pdf,new.pdf', 'a newer-stamped older copy of a sub does not drop the file the sub portal just filed', mg);
  ok(mg && mg.two.join() === 'old.pdf' && mg.back.join() === 'old.pdf' && mg.gone === 1, 'a file removed on purpose (the ✕, noted in filesGone) is not brought back, whichever copy is newer', mg);
  console.log('5. ✕ Deny a file nobody read');
  ok(/d/.test(rn), 'the paint W-9 is waiting', rn);
  const itD = await B.ev(() => window._gcCoiAppr.items().find(x => x.ref.indexOf('dddd') > 0));
  await B.ev(x => window._gcCoiAppr.deny(x, 'Wrong company name'), itD); await H.sleep(2000);
  ok(!/d/.test(await refsOn(B)) && SRV.reads.some(r => r.ref === REF_D && r.status === 'rejected'), 'denied: gone, the server keeps the decision');
} finally { await B.b.close().catch(() => {}); }

churn('S3', paper('SPF_e3', REF_D, 'Paint W9.pdf', 'w9', 0));
const C = await H.computer('Phone', { build, mobile: true, init: "try{localStorage.setItem('grayco_view','field')}catch(e){}" });
try {
  await ready(C, 'phone');
  const rc = await scan(C);
  ok(!/[abd]/.test(rc) && /e/.test(rc), 'a third device: confirmed / denied / read ones stay gone after the paper is filed again; only the new one waits', rc);
  const errs = C.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::/i.test(e));
  ok(errs.length === 0, 'no page errors', errs.slice(0, 5));
} finally { await C.b.close().catch(() => {}); }
console.log((fail ? 'FAILED ' : 'ALL PASS ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
