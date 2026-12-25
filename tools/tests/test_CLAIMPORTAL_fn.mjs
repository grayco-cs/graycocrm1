/* patch CLAIMWAY (owner 12/24: "all estimates from adjuster and final ones from us show in the insurance customer portal") — node tools/tests/test_CLAIMPORTAL_fn.mjs [dir]
   The customer's page of an insurance job: every version of the adjuster's estimate, the newest first with its date, also one that is only on the claim; OUR FINAL one; never our other ones. Made-up people and papers only. */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const KV = {}, OUT = [], res = (s, b) => ({ ok: s < 400, status: s, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) }); let tick = 0;
globalThis.fetch = async (url, o) => {
  o = o || {}; const u = new URL(String(url)), m = (o.method || 'GET').toUpperCase(); if (u.host !== 'sb.test') { OUT.push(u.host); return res(404, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || ''), ks = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')]; return res(200, ks.filter(x => KV[x]).map(x => KV[x]));
  }
  if (/object\/sign/.test(u.pathname)) return res(200, (JSON.parse(o.body || '{}').paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); return res(200, []);
};
const { _core: C } = require(path.join(ROOT, 'netlify/functions/portal.js')), T = '2026-12-24T15:00:00.000Z'; let n = 0;
KV.gc_portal_gate = { key: 'gc_portal_gate', value: JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00.000Z', gf: {} }, { id: 'd:clmest_0', pid: 'J1', type: 'd', st: 'rejected', at: T, decidedAt: T }, { id: 'd:ok1', pid: 'J1', type: 'd', st: 'approved', at: T, decidedAt: T }]), updated_at: T };
const f = (name, x) => { n++; return Object.assign({ id: 'fdoc_' + n, pid: 'J1', projectId: 'J1', name, fileName: name, cat: 'document', type: 'application/pdf', size: 900, ref: 'sb:crm-files/' + String(n).padStart(64, '0') + '.pdf', uploaded: '2026-12-24', uploadedAt: T, by: 'Pat Demo', source: 'field', savedAt: T, updatedAt: T }, x); };
const view = async (job, x) => { const data = Object.assign({ projects: [job], projectDocs: [], users: [], customers: [], estimates: [], gc_claims: [], invs: [], cos: [], leads: [], schedule: [], punch: [] }, x); Object.keys(data).forEach(k => { KV[k] = { key: k, value: JSON.stringify(data[k]), updated_at: T }; }); return C.buildView(data, job, {}); };
const R = c => 'sb:crm-files/' + c.repeat(64) + '.pdf', J = x => Object.assign({ id: 'J1', name: 'Demo Water Loss', client: 'Dana Demo', address: '1 Demo St', status: 'active', type: 'Insurance Claim', isInsurance: true, pm: 'Pat Demo', createdAt: T }, x);
const e = (id, side, day, x) => Object.assign({ id, side, version: 1, label: 'v', fileName: id + '.pdf', fileRef: R(id), importedAt: '2026-12-' + day + 'T15:00:00.000Z', totals: { rcv: 9876.54, acv: 8000, recDep: 1876.54 }, header: {} }, x);
const cl = x => Object.assign({ id: 'C1', projectId: 'J1', insured: 'Dana Demo', carrier: 'Example Mutual', claimNumber: 'SMP-1', notes: [{ id: 'n', internal: true, text: 'INTERNAL-NOTE' }], supplements: [{ id: 'S', status: 'draft', total: 4321 }] }, x);
const list = v => (v.docs || []).map(d => d.title), page = v => JSON.stringify(v), url = (v, c) => page(v).includes(c.repeat(64));
let E = [e('a', 'carrier', '02'), e('b', 'carrier', '10'), e('c', 'grayco', '05'), e('d', 'grayco', '12')], v = await view(J(), { gc_claims: [cl({ estimates: E })] });
ok('both versions of the adjuster show, only from the claim, the newest first, with the date', list(v).filter(t => /^Insurance company estimate/.test(t)).join('|') === 'Insurance company estimate, version 2|Insurance company estimate, version 1' && (v.docs || []).filter(d => /^Insurance company/.test(d.title)).map(d => d.date).join() === '2026-12-10,2026-12-02', list(v));
ok('they open and stand under the insurance company', url(v, 'a') && url(v, 'b') && (v.docs || []).filter(d => /^Insurance company estimate/.test(d.title)).every(d => d.group === 'carrier'), v.docs);
ok('ours do not show while none is marked final', !url(v, 'c') && !url(v, 'd'), list(v)); ok('no note, no supplement amount', !/INTERNAL-NOTE|4,?321/.test(page(v)));
v = await view(J(), { gc_claims: [cl({ estimates: E, finalEstId: 'd', finalEstAt: T })] }); ok('marked final: that one shows, the earlier one of ours does not', url(v, 'd') && !url(v, 'c') && list(v).includes('Our final estimate'), list(v));
v = await view(J(), { gc_claims: [cl({ estimates: E, finalEstId: 'd', finalEstAt: T })], projectDocs: [f('SMITH sample.pdf', { ref: R('b') }), f('Scan 4.pdf', { ref: R('c') }), f('Sample file.pdf', { ref: R('d') })] });
ok('also filed on the job: each stands there once, under its real name; ours that is not final waits though its file name says nothing', url(v, 'b') && url(v, 'd') && !url(v, 'c') && list(v).filter(t => /version 2/.test(t)).length === 1 && !list(v).some(t => /SMITH|Scan|Sample file/.test(t)), list(v));
v = await view(J(), { gc_claims: [cl({ estimates: [e('a', 'carrier', '02', { portalShare: false }), e('b', 'carrier', '10', { deleted: true }), e('c', '', '11'), e('d', 'carrier', '12', { header: { company: 'GrayCo Construction' } }), e('f', 'carrier', '13', { fileRef: 'sb:crm-files/' + 'f'.repeat(64) + '.esx' })] })] });
ok('switched off, deleted, whose is not known, ours read as theirs, an ESX file: none shows', !list(v).some(t => /estimate/i.test(t)) && !'abcdf'.split('').some(c => url(v, c)), list(v));
v = await view(J(), { gc_claims: [cl({ estimates: [e('0', 'carrier', '02')] })] }); ok('a no in Approvals wins', !list(v).some(t => /estimate/i.test(t)), list(v));
/* patch INSEND: a supplement shows only when a person switched it on, and only after it went out */
{ const sp = (id, c, x) => Object.assign({ id, ref: R(c), status: 'sent', sentAt: T, at: T, total: 777.77 }, x), file = c => f('Supplement request.pdf', { ref: R(c), portalShare: false, internal: true, kind: 'supplement', cat: 'Insurance (internal)' });
  v = await view(J(), { gc_claims: [cl({ estimates: [], supplements: [sp('S1', '1'), sp('S2', '2', { portalShare: true }), sp('S3', '3', { portalShare: true, status: 'review', sentAt: '' })] })], projectDocs: [file('1'), file('2'), file('3')] });
  ok('supplements: only the one that is switched on and went out', !url(v, '1') && url(v, '2') && !url(v, '3') && list(v).filter(x => x === 'Supplement to our estimate').length === 1 && !/777/.test(page(v)), list(v));
  v = await view(J(), { gc_claims: [cl({ estimates: [e('d', 'grayco', '12', { label: 'Supplement 1' })], finalEstId: 'd', finalEstAt: T })] }); ok('a supplement is never the final one', !url(v, 'd'), list(v)); }
v = await view(J({ isInsurance: false, type: 'Kitchen Remodel' }), { gc_claims: [] }); ok('a job that is no claim is as before', !/claimSide|clmest/.test(page(v)));
/* the office's list: papers of ours nobody sent, approved or signed that a customer can already see */
{ const old = f('Contract roof.pdf', { id: 'old1', uploaded: '2026-12-20', uploadedAt: '2026-12-20T15:00:00.000Z' }), oct = f('Demo siding proposal.pdf', { id: 'oct1', uploaded: '2026-10-01', uploadedAt: '2026-10-01T15:00:00.000Z', source: 'x' }), sent = f('Proposal gutters.pdf', { id: 'sent1', uploaded: '2026-12-20', uploadedAt: '2026-12-20T15:00:00.000Z', sentPdf: true }), pic = f('Warranty letter.pdf', { id: 'let1', uploaded: '2026-12-20', uploadedAt: '2026-12-20T15:00:00.000Z' });
  KV.gc_portal_gate = { key: 'gc_portal_gate', value: JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00.000Z', gf: { J1: ['d:oct1'] } }]), updated_at: T };
  const job = J({ isInsurance: false, type: 'Roof Replacement', name: 'Demo Roof' }), x = { projectDocs: [old, oct, sent, pic] }; KV.users = undefined; delete KV.users;
  let L = await C.gateSeen(); await view(job, x); L = await C.gateSeen(); const keys = () => (L.jobs || []).flatMap(j => j.rows.map(r => r.key)).sort().join();
  ok('the list has the two nobody sent; not the sent one, not the letter', L.ok && keys() === 'd:oct1,d:old1' && L.n === 2, L);
  v = await view(job, x); ok('until somebody decides both stay in the portal', list(v).filter(t => /roof|siding/i.test(t)).length === 2, list(v));
  const h = await C.gateSeenSet('J1', ['d:oct1', 'd:sent1'], true, 'office@crm.test'), k = await C.gateSeenSet('J1', ['d:old1'], false, 'office@crm.test'); L = await C.gateSeen(); v = await view(job, x);
  ok('Hide takes that one away, Keep leaves the other, both are off the list, a sent one cannot be hidden here', h.ok && h.n === 1 && k.ok && L.n === 0 && !list(v).some(t => /siding/i.test(t)) && list(v).some(t => /roof/i.test(t)) && list(v).some(t => /gutters/i.test(t)), [h, k, L, list(v)]); ok('nobody was contacted', !OUT.length, OUT); }
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
