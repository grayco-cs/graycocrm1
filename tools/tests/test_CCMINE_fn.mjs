/* patch CCMINE (owner 12/23: "company cam isnt tranfering some of biffles jobs"). Made-up data, nothing leaves the machine.
   A PM's CompanyCam project with no customer phone waited on a list the PM could not see; "＋ Create job" on it never made the job;
   and one at a place already in the CRM came in with no PM and nobody was told. */
import { kvCond } from './lib/kvcond.mjs';
import { createRequire } from 'module'; import path from 'path'; const require = createRequire(import.meta.url), FN = path.resolve(process.argv[2] || '.', 'netlify/functions');
let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
Object.assign(process.env, { COMPANYCAM_TOKEN: 'X'.repeat(40), SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CC_BACKOFF_MS: '0' });
const T = s => Math.floor(Date.parse(s) / 1000), pr = (id, name, st, cr, ct) => ({ id, name, address: { street_address_1: st, city: 'Memphis', state: 'TN' }, created_at: T('2026-12-02T00:00:00Z'), status: 'active', creator_id: cr[0], creator_name: cr[1], creator_type: 'User', ...(ct ? { primary_contact: ct } : {}) });
const PM = ['91', 'Stan Demo'], OTHER = ['92', 'Pat Else'];
const CC = [pr(8101, 'Demo Porch', '11 Zedd Ln', PM), pr(8102, 'Else Fence', '12 Else Ave', OTHER), pr(8103, 'Old Place Deck', '13 Oldplace Ct', PM, { name: 'Dee Demo', phone_number: '9015550177' })];
const KV = { projects: [{ id: 'J9', name: 'Oldplace roof 2025', address: '13 Oldplace Ct, Memphis, TN', client: 'Dee Demo', status: 'completed', completionDate: '2026-03-01', createdAt: '2026-01-05T00:00:00Z' }], leads: [], customers: [],
  users: [{ id: 'u1', name: 'Stanley Demo', email: 'stan@grayco.test', role: 'Project Manager', active: true }, { id: 'u2', name: 'Pat Else', email: 'pat@grayco.test', role: 'Project Manager', active: true }, { id: 'u3', name: 'Olive Office', email: 'olive@grayco.test', role: 'Office', active: true }], gc_epoch: { epoch: 'e1' } };
let ME = 'stan@grayco.test';
global.fetch = async (url, init) => { const u = String(url), J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
  if (u.includes('/auth/v1/user')) return J({ email: ME }); if (u.includes('/rest/v1/gc_staff')) return J([{ email: ME, role: 'staff', active: true }]);
  if (u.includes('companycam.com/v2/company')) return J({ id: 1, name: 'Demo Co' }); if (u.includes('companycam.com/v2/projects')) return J(+(new URL(u).searchParams.get('page') || 1) === 1 ? CC : []);
  if (/v2\/users\/91/.test(u)) return J({ id: 91, first_name: 'Stan', last_name: 'Demo', email_address: 'stan@grayco.test' }); if (/v2\/users/.test(u)) return J({}, 404);
  if (u.startsWith('https://sb.test/rest/v1/gc_kv')) { { const c = kvCond(KV, u, init); if (c) return c; } if (init && init.method === 'POST') { JSON.parse(init.body).forEach(r => { KV[r.key] = r.value; }); return J([], 201); }
    const d = decodeURIComponent(u), m = /key=in\.\(([^)]*)\)/.exec(d), m2 = /key=eq\.([^&]*)/.exec(d), ks = m ? m[1].split(',').map(x => x.replace(/"/g, '')) : m2 ? [m2[1]] : []; return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] }))); }
  return u.startsWith('https://sb.test') ? J([]) : J({}, 404); };
const SYNC = require(path.join(FN, 'companycam-sync.js')), WH = require(path.join(FN, 'companycam-webhook.js')), H = { authorization: 'Bearer t', origin: 'https://crm.grayco-cs.com' };
const get = async () => JSON.parse((await WH.handler({ httpMethod: 'GET', queryStringParameters: { proxy: 'sync' }, headers: H })).body), post = b => WH.handler({ httpMethod: 'POST', queryStringParameters: { proxy: 'review' }, headers: H, body: JSON.stringify(b) });
const J = id => KV.projects.find(p => p.id === 'PRJcc_' + id), R = (id, k) => (KV.gc_cc_review || []).find(x => x.cc === String(id) && (!k || x.kind === k));
await SYNC._t.run({ person: true });
ok('1 no phone: not a job yet, on the list with who made it (matched by e-mail: "Stan" in CompanyCam, "Stanley" in the CRM)', !J(8101) && R(8101, 'contact') && R(8101, 'contact').crm === 'Stanley Demo', R(8101));
let g = await get(); ok('2 the PM sees their own waiting project, and nobody else\'s', g.mine === true && g.review.length >= 1 && g.review.every(x => x.crm === 'Stanley Demo') && g.review.some(x => x.cc === '8101') && !JSON.stringify(g.review).includes('Else'), g.review);
ok('2b …and a PM still cannot ask for a full sync', (await WH.handler({ httpMethod: 'POST', queryStringParameters: { proxy: 'syncnow' }, headers: H, body: '{}' })).statusCode === 403);
ok('3 a PM cannot answer another PM\'s project', (await post({ cc: '8102', act: 'contact', phone: '9015550100', kind: 'contact' })).statusCode === 403 && !!R(8102));
let r = await post({ cc: '8101', act: 'make', kind: 'contact' }), b = JSON.parse(r.body); ok('4 "Create job" with no phone says what is missing (it used to say "within 15 minutes" and never came)', b.ok === false && /phone or an e-mail/i.test(b.error) && !!R(8101), b);
ok('5 the PM types the phone', JSON.parse((await post({ cc: '8101', act: 'contact', phone: '901-555-0142', kind: 'contact' })).body).ok === true);
await SYNC._t.run({ person: true }); ok('6 …and it is a job with that phone, on that PM, own lead waiting for an admin', J(8101) && J(8101).clientPhone === '9015550142' && J(8101).pm === 'Stanley Demo' && !R(8101, 'contact'), J(8101));
if (!J(8103)) { ME = 'olive@grayco.test'; await post({ cc: '8103', act: 'make', kind: '' }); await SYNC._t.run({ person: true }); }
ok('7 a project at a place already in the CRM: the job has no PM (owner rule) AND is on the list to pick one, naming who made it', J(8103) && !J(8103).pm && R(8103, 'pm') && /Stanley Demo/.test(R(8103, 'pm').why), { j: J(8103), r: R(8103) });
KV.projects = KV.projects.map(p => p.id === 'PRJcc_8103' ? { ...p, pm: 'Stanley Demo' } : p); await SYNC._t.run({ person: true }); ok('8 …off the list once it has a PM', !R(8103, 'pm'), R(8103));
ME = 'olive@grayco.test'; g = await get(); ok('9 the office sees everyone\'s', !g.mine && g.review.some(x => x.cc === '8102'), g.review);
console.log('CCMINE_fn: ' + (bad ? bad + ' failed' : 'all passed')); process.exit(bad ? 1 : 0);
