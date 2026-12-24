/* patch INSDRAFT (owner 12/24: "all estimates from adjuster and final ones from us show in the insurance customer portal") — node tools/tests/test_INSDRAFT_fn.mjs [dir]
   A person puts files on an insurance job (GrayCo Field, a ZIP). A draft estimate, scope or supplement of ours must not be in the customer's
   portal by its name; it waits for the PM on ✅ Approvals. Everything else on that page, and every other kind of job, stays exactly as it was.
   Made-up people and files, a mocked cloud, nothing leaves the machine. */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const KV = {}, OUT = [], res = (s, b) => ({ ok: s < 400, status: s, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) }); let tick = 0;
globalThis.fetch = async (url, o) => {
  o = o || {}; const u = new URL(String(url)), m = (o.method || 'GET').toUpperCase(); if (u.host !== 'sb.test') { OUT.push(u.host); return res(404, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || ''), ks = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')]; return res(200, ks.filter(x => KV[x]).map(x => KV[x]));
  }
  if (/object\/sign/.test(u.pathname)) return res(200, (JSON.parse(o.body || '{}').paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); return res(200, []);
};
const { _core: C } = require(path.join(ROOT, 'netlify/functions/portal.js')), T = '2026-12-23T15:00:00.000Z'; let n = 0;
const f = (name, x) => { n++; return Object.assign({ id: 'fdoc_' + n, pid: 'J1', projectId: 'J1', name, fileName: name, cat: 'document', type: 'application/pdf', size: 900, ref: 'sb:crm-files/' + String(n).padStart(64, '0') + '.pdf', uploaded: '2026-12-23', uploadedAt: T, by: 'Pat Demo', source: 'field', savedAt: T, updatedAt: T }, x); };
const show = async (job, docs, x) => { n = n; const data = Object.assign({ projects: [job], projectDocs: docs, users: [], customers: [], estimates: [], gc_claims: [], invs: [], cos: [], leads: [], schedule: [], punch: [] }, x); Object.keys(data).forEach(k => { KV[k] = { key: k, value: JSON.stringify(data[k]), updated_at: T }; });
  const v = await C.buildView(data, job, {}); return (v.docs || []).map(d => d.title + ' [' + (d.group || '') + ']').sort(); };
const GATE = rows => { KV.gc_portal_gate = { key: 'gc_portal_gate', value: JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00.000Z', gf: {} }].concat(rows || [])), updated_at: T }; return C.gateFresh ? C.gateFresh() : null; };
const J = x => Object.assign({ id: 'J1', name: 'Demo Fire', client: 'Dana Demo', address: '1 Demo St', status: 'active', type: 'Insurance Restoration', isInsurance: true, pm: 'Pat Demo', createdAt: T }, x), has = (l, w) => l.some(x => x.startsWith(w));
GATE([{ id: 'd:ok1', pid: 'J1', type: 'd', st: 'approved', at: T, decidedAt: T }]);

console.log('1. ours, not final: never by itself');
const DRAFT = [f('GrayCo estimate DRAFT.pdf'), f('Demo rough estimate v1.pdf'), f('Xactimate estimate - ours not approved.pdf'), f('GrayCo estimate zip.pdf', { source: 'zip-import' }), f('Supplement draft.pdf'), f('Scope of work ours.pdf'), f('Estimate not signed.pdf'), f('Insurance estimate.pdf'), f('Smith_estimate_final.pdf'), f('SmithEstimate.pdf'), f('ROUGH_PROJECTED-SUPPLEMENT.pdf'), f('Quote kitchen.pdf'), f('Proposal draft.pdf'), f('Water mitigation estimate draft.pdf'),
  f('Scan 14.pdf', { cat: 'Estimates' }), f('Scan 15.pdf', { kind: 'estimate' }), f('Scan 16.pdf', { insKind: 'supplement' }), f('Scan 17.pdf', { title: 'Our estimate' })];
let l = await show(J(), DRAFT); ok('no draft is on the customer’s page', l.length === 0, l);
l = await show(J({ type: '', isInsurance: undefined }), DRAFT, { gc_claims: [{ id: 'C1', projectId: 'J1', carrier: 'Example Mutual' }] }); ok('… also when the job is insurance only by its claim', l.length === 0, l);
const pend = []; DRAFT.forEach(d => C.gateAllows({ ok: true, map: {}, gf: {} }, J(), 'd:' + d.id, d, pend, { type: 'd', title: d.name, refId: d.id })); ok('the PM is asked for each of them (✅ Approvals), nothing gets lost', pend.length === DRAFT.length, pend.length);

console.log('2. what the customer has stays');
const KEEP = [f('Work authorization.pdf'), f('Signed estimate.pdf'), f('Demo_estimate_SIGNED.pdf'), f('Inspection report.pdf'), f('Warranty certificate.pdf'), f('Change order 1.pdf', { portalShare: true, portalLive: true }), f('Repair contract signed.pdf'), f('Repair contract.pdf'), f('Certificate of completion.pdf'), f('Final invoice.pdf', { sentPdf: true }), f('Damage photos.pdf'), f('Moisture readings.pdf'), f('Mortgage endorsement.pdf'), f('Carrier approval letter.pdf'), f('Statement of loss.pdf'),
  f('GrayCo estimate switched on.pdf', { portalShare: true, portalLive: true }), f('GrayCo estimate as sent.pdf', { source: 'estimate-sent', sentPdf: true }), f('Adjuster estimate marked.pdf', { insKind: 'carrier' }), f('Adjuster estimate from the mail.pdf', { side: 'carrier' }), f('GrayCo estimate approved.pdf', { id: 'ok1' }), f('Our estimate the customer signed here.pdf', { source: 'portal-signature', signedAt: T, signedBy: 'Dana Demo' })];
l = await show(J(), KEEP); KEEP.forEach(d => { const w = d.name.replace('.pdf', '').replace(/_/g, ' '); ok('still there: ' + w, has(l, w)); });
l = await show(J(), [f('GrayCo estimate switched off.pdf', { portalShare: false }), f('Kitchen notes.pdf')]); ok('switched off and plain files stay out', l.length === 0, l);

console.log('3. other jobs');
l = await show(J({ type: 'Kitchen Remodel', isInsurance: false }), DRAFT.concat(KEEP)); console.log('    PLAIN ' + JSON.stringify(l)); ok('a job that is not insurance has its papers', l.length > 5, l);
ok('nothing went out', !OUT.length, OUT);
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
