// test_LEADAUTO_fn.mjs — patch LEADAUTO (owner 12/23): "Steven added a lead into system and it auto to Grayco lead … if it's in our system already it's
// Grayco, if it's first entry from … a pms profile it needs to be qualified correctly" — nothing for the owner to check. The server's answer for leads a
// PM just typed in, against every store. Made-up data; fetch is mocked, nothing leaves this computer. Run with TZ=America/Chicago.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), FN = path.resolve('netlify/functions');
let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? '✓ ' : '✗ FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const RealDate = Date, NOW = RealDate.parse('2026-12-28T16:00:00Z');
global.Date = class extends RealDate { constructor(...a){ super(...(a.length ? a : [NOW])); } static now(){ return NOW; } };
const ago = d => new Date(NOW - d * 864e5).toISOString(), just = new Date(NOW - 5000).toISOString();
const U = { pm: 'pm.person@demo.test', own: 'owner.person@demo.test', est: 'est.person@demo.test', sup: 'sup.person@demo.test' };
const mk = (id, o) => Object.assign({ id, createdAt: just, intakeBy: { name: 'Demo PM', kind: 'pm', at: just }, intakeConfirm: { state: 'pending' }, pm: 'Demo PM', assignedBy: 'Demo PM', assignedAt: just, leadOrigin: 'grayco', leadSource: 'GrayCo', commissionSource: 'company' }, o);
const KV = {
  users: [{ id: 'u5', name: 'Demo PM', email: U.pm, role: 'Project Manager', active: true, phone: '901-555-7001' }, { id: 'u1', name: 'Demo Owner', email: U.own, role: 'Admin', active: true }, { id: 'u6', name: 'Demo Estimator', email: U.est, role: 'Estimator', active: true }, { id: 'u7', name: 'Demo Super', email: U.sup, role: 'Superintendent', active: true }],
  leads: [{ id: 'LOLD', name: 'Ada Lostcause', phone: '(901) 555-0101', address: '10 Old Rd, Memphis TN', stage: 'Lost', createdAt: ago(200) },
    { id: 'LMINE', name: 'Bo Repeatmine', phone: '901-555-0202', address: '20 Mine St', pm: 'Demo PM', commissionSource: 'self', ownLead: true, leadOwner: 'Demo PM', createdAt: ago(30), ownLeadClaim: { pm: 'Demo PM', state: 'confirmed' } }],
  customers: [{ id: 'C1', name: 'Cora Customer', email: 'cora@demo.test', createdAt: ago(400) }],
  projects: [{ id: 'PRJ1', name: 'Dell Porch', address: '44 Harbor View Dr, Memphis, TN', createdAt: ago(90) }],
  gc_call_log: [{ id: 'CALL1', from: '+19015550505', at: ago(2), dir: 'in' }],
  gc_text_log: [{ id: 'T1', at: new Date(NOW - 90000).toISOString(), from: '9015557001', body: 'New lead Newt Fresh 901-555-0909', by: 'Demo PM' }], gc_lead_origin: [] };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
let ME = U.pm;
global.fetch = async (url, init) => { const u = decodeURIComponent(String(url)), J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
  if (u.includes('/auth/v1/user')) return J({ email: ME });
  if (u.includes('/rest/v1/gc_staff')) { const x = KV.users.find(y => y.email === ME); return J([{ email: ME, name: x.name, role: ME === U.own ? 'admin' : 'staff', active: true }]); }
  if (u.includes('/rest/v1/gc_kv') && (!init || !init.method || init.method === 'GET')) { const m = /key=in\.\(([^)]*)\)/.exec(u); return J((m ? m[1].split(',').map(k => k.replace(/"/g, '')) : []).filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] }))); }
  if (u.includes('/rest/v1/gc_kv')) { const rows = JSON.parse(init.body); (Array.isArray(rows) ? rows : [rows]).forEach(r => { KV[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; }); return J(null, 201); }
  return J([]); };
const LS = require(path.join(FN, 'lead-source.js')), GO = require(path.join(FN, '_lib/lead-origin.js'));
const ask = async (me, leads) => { ME = me; const r = await LS.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer t', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ action: 'origin-auto', leads }) }); return Object.assign({ status: r.statusCode }, JSON.parse(r.body)); };
const slim = l => Object.assign({}, l, { by: l.intakeBy.name });
const L = { fresh: mk('LNEW', { name: 'Newt Fresh', phone: '901-555-0909', address: '99 Brand New Ln, Memphis TN', email: 'newt@demo.test' }),
  lost: mk('L2', { name: 'Someone Else', phone: '9015550101' }), cust: mk('L3', { name: 'C. Person', email: 'CORA@demo.test' }), place: mk('L4', { name: 'Zed Neighborly', address: '44 Harbor View Drive' }),
  called: mk('L5', { name: 'Calla Phoned', phone: '901 555 0505' }), sent: mk('L6', { name: 'Gifted Lead', phone: '901-555-0606', intakeChannel: 'office_call' }), mine: mk('L7', { name: 'Bo Repeatmine', phone: '901-555-0202' }), ref: mk('L8', { name: 'Refugio Friendly', phone: '901-555-0808', intakeChannel: 'ref_customer' }) };
const r = await ask(U.pm, Object.values(L).map(slim)), A = r.answers || {};
ok('1 the PM enters someone who was never in the system → his own lead', A.LNEW && A.LNEW.own === true && A.LNEW.pm === 'Demo PM', A.LNEW);
ok('2 same phone as an old lost lead → GrayCo', A.L2 && A.L2.own === false && /already in our system — same phone/.test(A.L2.why), A.L2);
ok('3 same e-mail as a customer → GrayCo', A.L3 && A.L3.own === false && /same e-?mail/.test(A.L3.why), A.L3);
ok('4 same address as a job (Dr / Drive) → GrayCo', A.L4 && A.L4.own === false && /same address/.test(A.L4.why), A.L4);
ok('5 called the GrayCo number two days ago → GrayCo', A.L5 && A.L5.own === false, A.L5);
ok('6 the PM picked "Phone call to office" → GrayCo', A.L6 && A.L6.own === false && /came in through/.test(A.L6.why), A.L6);
ok('7 his own customer from before → still his', A.L7 && A.L7.own === true, A.L7);
ok('8 a referral he picked, new to us → his', A.L8 && A.L8.own === true, A.L8);
ok('9 the answer never tells whose record matched', !/Lostcause|Cora|Dell Porch|555/.test(JSON.stringify(A)), A);
ok('10 the answers are written down (who, when, why)', (KV.gc_lead_origin.find(x => x.id === 'L2') || { own: [] }).own.some(z => z.action === 'origin-auto' && z.state === 'grayco'));
const e = await ask(U.est, [slim(mk('LE', { name: 'Este Fresh', phone: '901-555-1111', intakeBy: { name: 'Demo Estimator', kind: 'estimator' } }))]), u = await ask(U.sup, [slim(mk('LS', { name: 'Soop Fresh', phone: '901-555-1212', intakeBy: { name: 'Demo PM', kind: 'pm' } }))]);
ok('11 not entered by a PM (estimator, superintendent — by who is signed in) → GrayCo', e.answers.LE.own === false && u.answers.LS.own === false, { e: e.answers, u: u.answers });
const ad = await ask(U.own, [slim(mk('LX', { name: 'Late Fresh', phone: '901-555-1313' }))]);
ok('12 an admin\'s page can finish it for a PM\'s lead (the PM\'s computer was off)', ad.answers.LX.own === true && ad.answers.LX.pm === 'Demo PM', ad.answers);
/* the lead itself */
const own = GO.autoDecide(L.fresh, A.LNEW).lead, gc = GO.autoDecide(L.lost, A.L2).lead;
ok('13 the lead: the PM\'s, with the pay fields an admin\'s OK writes', GO.originOf(own) === 'pm' && own.commissionSource === 'self' && own.leadOwner === 'Demo PM' && own.ownLeadClaim.state === 'confirmed' && !GO.legacyOwn(own));
ok('14 …or GrayCo\'s, with the reason', GO.originOf(gc) === 'grayco' && gc.commissionSource === 'company' && !gc.pmOwn && /already in our system/.test(GO.lockReason(gc, {})), gc);
ok('15 nothing left for an admin to check', [own, gc].every(x => x.intakeConfirm.state === 'confirmed' && !GO.autoNeed(x)) && GO.check({ leads: [own, gc] }).items.filter(i => i.kind !== 'stage_ahead').length === 0, GO.check({ leads: [own, gc] }).items);
const adm = { name: 'Demo Owner', kind: 'admin' }, back = GO.decideOwn(own, adm, 'grayco').lead, up = GO.decideOwn(gc, adm, 'approve').lead;
ok('16 an admin can switch it either way with one press, and it stays', GO.originOf(back) === 'grayco' && GO.originOf(up) === 'pm' && up.leadOwner === 'Demo PM' && !GO.autoNeed(back) && !GO.autoNeed(up), { b: back.pmOwn, u: up.pmOwn });
ok('17 left alone: an older lead, an office lead, one an admin decided', !GO.autoNeed(mk('O', { createdAt: '2026-12-10T12:00:00Z' })) && !GO.autoNeed(mk('O', { intakeBy: { name: 'x', kind: 'office' } })) && !GO.autoNeed(mk('O', { pmOwn: { state: 'rejected' } })));
console.log(bad ? 'FAILED ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
