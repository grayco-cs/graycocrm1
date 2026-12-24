/* patch OFFERDRAFT (owner 12/24: "no drafts should show to customers anywhere") — node tools/tests/test_OFFERDRAFT_fn.mjs [dir]
   Every kind of job: a paper of ours that a customer takes for an offer or a bill (proposal, estimate, quote, contract, change order, invoice, receipt)
   is in the portal only when it was sent, approved or signed, or a person switched it on. A file somebody only put on the job waits for the PM.
   Also the other doors: the estimate view, change orders, Google Docs, links. Made-up people and files, a mocked cloud, nothing leaves the machine. */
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
KV.gc_portal_gate = { key: 'gc_portal_gate', value: JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00.000Z', gf: {} }, { id: 'd:ok1', pid: 'J1', type: 'd', st: 'approved', at: T, decidedAt: T }]), updated_at: T };
const f = (name, x) => { n++; return Object.assign({ id: 'fdoc_' + n, pid: 'J1', projectId: 'J1', name, fileName: name, cat: 'document', type: 'application/pdf', size: 900, ref: 'sb:crm-files/' + String(n).padStart(64, '0') + '.pdf', uploaded: '2026-12-24', uploadedAt: T, by: 'Pat Demo', source: 'field', savedAt: T, updatedAt: T }, x); };
const view = async (job, x) => { const data = Object.assign({ projects: [job], projectDocs: [], users: [], customers: [], estimates: [], gc_claims: [], invs: [], cos: [], leads: [], schedule: [], punch: [] }, x); Object.keys(data).forEach(k => { KV[k] = { key: k, value: JSON.stringify(data[k]), updated_at: T }; }); return C.buildView(data, job, {}); };
const names = v => (v.docs || []).map(d => d.title).sort(), J = x => Object.assign({ id: 'J1', name: 'Demo Kitchen', client: 'Dana Demo', address: '1 Demo St', status: 'active', type: 'Kitchen Remodel', isInsurance: false, pm: 'Pat Demo', createdAt: T }, x), has = (l, w) => l.includes(w);
const DRAFT = () => [f('Proposal draft.pdf'), f('Kitchen_proposal_v3.pdf'), f('KitchenProposal.pdf'), f('Contract draft.pdf'), f('Change order 2.pdf'), f('Invoice 3 draft.pdf'), f('Receipt cabinets.pdf'), f('Scan 1.pdf', { cat: 'Proposal' }), f('Scan 2.pdf', { kind: 'contract' }), f('Proposal zip.pdf', { source: 'zip-import' }), f('Contract not signed.pdf')];
const KEEP = () => [f('Work authorization signed.pdf'), f('Signed_proposal.pdf'), f('Contract signed.pdf'), f('Proposal executed.pdf'), f('Contract read by the CRM.pdf', { bsSign: true, bsSigned: 'signed', signed: true }), f('Proposal switched on.pdf', { portalShare: true, portalLive: true }), f('Proposal as sent.pdf', { source: 'estimate-sent', sentPdf: true }), f('Proposal approved.pdf', { id: 'ok1' }), f('Proposal the customer signed here.pdf', { source: 'portal-signature', signedAt: T, signedBy: 'Dana Demo' }),
  f('Certificate of completion.pdf'), f('Warranty.pdf'), f('Final inspection.pdf'), f('Lien waiver.pdf'), f('Welcome packet.pdf'), f('Inspection report.pdf')];
for (const [w, job] of [['a home job', J()], ['a commercial job for a GC', J({ type: 'Commercial', customerType: 'GC' })], ['an insurance job', J({ type: 'Insurance Restoration', isInsurance: true })]]) {
  console.log(w); let l = names(await view(job, { projectDocs: DRAFT() })); ok('no draft, unsent offer or bill is in Documents', l.length === 0, l);
  const D = DRAFT(), pend = []; D.forEach(d => C.gateAllows({ ok: true, map: {}, gf: {} }, job, 'd:' + d.id, d, pend, { type: 'd', title: d.name, refId: d.id })); ok('the PM is asked for each', pend.length === D.length, pend.length);
  const K = KEEP(), gone = []; for (const d of K) { l = names(await view(job, { projectDocs: [d] })); if (!has(l, d.name.replace('.pdf', '').replace(/_/g, ' '))) gone.push(d.name); }   /* one by one: together, a newer version replaces an older one */
  ok('signed, sent, approved and switched-on papers are there', !gone.length, gone);
}
console.log('from before the rule'); { const old = x => Object.assign({ uploadedAt: '2026-12-10T15:00:00.000Z', savedAt: '2026-12-10T15:00:00.000Z', uploaded: '2026-12-10' }, x), l = names(await view(J(), { projectDocs: [f('Contract kitchen.pdf', old()), f('Final invoice.pdf', old()), f('Proposal draft.pdf', old()), f('Contract not signed.pdf', old())] }));
  ok('what the customer had stays, only what is called a draft goes', l.join() === 'Contract kitchen,Final invoice', l); }
console.log('the other doors');
const E = (id, status, x) => Object.assign({ id, pid: 'J1', projectId: 'J1', name: 'Estimate ' + id, status, total: 5000, items: [{ desc: 'Work', qty: 1, unit: 'LS', price: 5000, total: 5000 }], createdAt: T }, x);
let bad = ['draft', 'Draft', '', 'not sent', 'unsent', 'unsigned', 'not signed', 'not approved', 'unapproved', 'waiting for approval', 'pending approval', 'needs approval', 'pm_approved', 'rejected after sent', 'in review'], v;
for (const st of bad) { v = await view(J(), { estimates: [E('E1', st)] }); const l = names(v); const pr = (v.proposal || (v.estimates || [])[0] || (v.proposals || [])[0]); ok('estimate view: status "' + st + '" is not shown', !l.length && !pr, [l, pr && Object.keys(pr)]); }
for (const st of ['sent', 'Sent', 'signed', 'approved', 'accepted', 'won']) { v = await view(J(), { estimates: [E('E1', st, { portalShare: true, sentDate: '2026-12-22', emailedAt: T })], projectDocs: [f('Estimate E1.pdf', { estimateId: 'E1', source: 'estimate-sent', sentPdf: true })] }); ok('… "' + st + '" is', names(v).length + (v.proposals || []).length + (v.estimates || []).length > 0 || !!v.proposal, [v.estimates, v.office]); }
v = await view(J(), { estimates: [E('E1', 'sent', { portalShare: true })], projectDocs: [f('Estimate E1 DRAFT.pdf', { estimateId: 'E1', source: 'estimate-upload' })] }); ok('a sent estimate never opens a file called a draft', !/"url":"[^"]*0{20}/.test(JSON.stringify([v.docs, v.estimates])), [v.docs, v.estimates]);
const CO = st => ({ id: 'CO1', pid: 'J1', projectId: 'J1', desc: 'Extra window', amt: 900, status: st, createdAt: T });
for (const st of ['draft', 'pending', 'pending approval', 'waiting for approval', 'not approved', 'unsigned', 'needs-sign', 'unapproved', 'not signed']) { v = await view(J(), { cos: [CO(st)] }); ok('change order "' + st + '" is not shown', !/Extra window/.test(JSON.stringify(v)), (v.changeOrders || v.cos || []).slice(0, 1)); }
for (const st of ['approved', 'Approved', 'signed', 'accepted']) { v = await view(J(), { cos: [CO(st)] }); ok('… "' + st + '" is', /Extra window/.test(JSON.stringify(v))); }
const IV = (st, x) => Object.assign({ id: 'I1', pid: 'J1', projectId: 'J1', invoiceNum: 'INV-77', amount: 700, total: 700, status: st, customer: 'Dana Demo', date: '2026-12-22', createdAt: T }, x);
for (const st of ['draft', 'Draft', 'pending_pm', 'ready_for_review', 'pending approval', 'pm_review']) { v = await view(J(), { invs: [IV(st)] }); ok('invoice "' + st + '" is not shown', !/INV-I1/.test(JSON.stringify(v)), (v.invoices || []).slice(0, 1)); }
v = await view(J(), { invs: [IV('sent', { emailedAt: T, sentAt: T })] }); ok('… a sent one is', /INV-I1/.test(JSON.stringify(v)), v.money);
v = await view(J({ gdocUrl: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit' }), {}); ok('a Google Doc proposal waits for the PM', !/docs\.google/.test(JSON.stringify(v)));
v = await view(J({ portalLinks: [{ id: 'L1', title: 'Proposal draft', url: 'https://example.test/p', at: T }] }), {}); ok('a link waits for the PM', !/example\.test/.test(JSON.stringify(v)));
console.log('one card for several papers');
const card = async docs => { delete KV.gc_approval_queue; KV.gc_portal_gate = { key: 'gc_portal_gate', value: JSON.stringify([{ id: '_meta', since: '2026-10-24T00:00:00.000Z', gf: {} }]), updated_at: new Date(Date.UTC(2031, 0, 1) + (++tick)).toISOString() };
  await C.gateQueue({ projects: [J()], projectDocs: docs, users: [], subs: [], vendors: [] }, J(), docs.map(d => ({ key: 'd:' + d.id, type: 'd', title: d.name, refId: d.id }))); const q = KV.gc_approval_queue ? [].concat(typeof KV.gc_approval_queue.value === 'string' ? JSON.parse(KV.gc_approval_queue.value) : KV.gc_approval_queue.value) : []; return q.find(x => x.meta && x.meta.batch); };
let D = [f('Moisture readings.pdf'), f('Proposal draft.pdf'), f('Inspection report.pdf'), f('Estimate v2.pdf')], c = await card(D), left = c ? D.filter(d => (c.meta.gateSkip || []).includes('d:' + d.id)).map(d => d.name) : 'no card';
ok('a card with 4 papers names each; the two offers start left out', c && c.meta.rows.length === 4 && left.join() === 'Proposal draft.pdf,Estimate v2.pdf', left);
D = [f('Estimate draft.pdf'), f('Estimate final.pdf')]; c = await card(D); left = c ? D.filter(d => (c.meta.gateSkip || []).includes('d:' + d.id)).map(d => d.name) : 'no card';
ok('only offers on the card: just the draft starts left out', String(left) === 'Estimate draft.pdf', left);
ok('nothing went out', !OUT.length, OUT);
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
