/* patch DOORGUARD: every position the CRM gives out still opens the doors it works with, however its role is written down: the built-in "Mitigation", an old
   spelling, or only the profile in Team access. Made-up people and data only (sec28_world.cjs). */
import { createRequire } from 'module';
const require = createRequire(import.meta.url), F = require('./sec28_world.cjs'), out = console.log; process.env.RESEND_API_KEY = 'made-up'; process.env.CUSTQUIET_OFF = '1'; console.warn = console.error = () => {};
let bad = 0; const ok = (c, m) => { if (!c) bad++; out((c ? '  ok   ' : '  FAIL ') + m); }, D = '@grayco-cs.com', users = [], staff = [];
const add = (k, role, profile) => { F.login('T_' + k, k + D); staff.push({ email: k + D, name: 'Made ' + k, role: 'staff', active: true, profile: profile || null }); if (role != null) users.push({ id: 'u_' + k, email: k + D, name: 'Made ' + k, role, active: true }); };
const PRICE = [['mit', 'Mitigation', 'mitigation'], ['mit2', 'Mitigation'], ['ins', 'Insurance'], ['pmdot', 'P.M.'], ['pmprof', '', 'pm'], ['pmnorow', null, 'pm'], ['estprof', '', 'estimator'], ['insprof', '', 'insurance'], ['mitprof', '', 'mitigation'], ['offprof', null, 'office']];
const SUB = [['apmprof', '', 'apm'], ['supprof', '', 'super']], NONE = [['field', 'Field Crew'], ['canv', 'Canvasser'], ['fieldprof', '', 'field'], ['blank', ''], ['norow', null]];
[...PRICE, ...SUB, ...NONE].forEach(x => add(...x)); F.T.gc_staff = staff; F.kv('users', users);
F.kv('projects', [{ id: 'PRJ1', name: 'Made Up Kitchen', customer: 'Pat Example', customerEmail: 'pat@example.test', pm: 'Somebody', status: 'active', createdAt: '2026-05-01' }]); F.kv('subs', [{ id: 'SUB1', name: 'Made Up Drywall', email: 'sub@example.test' }]);
F.T.gc_portal = [{ token: 'A'.repeat(43), project_id: 'PRJ1', revoked: false, created_at: '2026-06-01' }];
F.T.sp_rows = [{ key: 'jobs/J1', collection: 'jobs', id: 'J1', data: { id: 'J1', title: 'Made Up School', status: 'open', crmProjectId: 'PRJ1', createdAt: '2026-11-01' } }];
const call = async (fn, b, k) => (await F.fn(fn).handler(F.ev(b, 'T_' + k))).statusCode, no = c => c === 401 || c === 403 || c === 503;
const mail = (from, to) => ({ to, from, subject: 'Hello', html: '<p>Made up</p>' });
const DOORS = { 'the customer\'s portal link': k => call('portal', { action: 'status', projectId: 'PRJ1' }, k), 'a paper to sign': k => call('portal-sign', { action: 'list', pid: 'PRJ1' }, k), 'an invoice from billing@': k => call('send-email', mail('billing', 'pat@example.test'), k),
  'an estimate': k => call('send-email', { mode: 'estimate', estId: 'E1', to: ['pat@example.test'], subject: 'x', html: '<p>x</p>' }, k), 'the sub\'s papers': k => call('portal-access', { action: 's-scopes', projectId: 'PRJ1' }, k), 'the GC portal of a job': k => call('gc-portal', { action: 'gcp-state', projectId: 'PRJ1' }, k),
  'an edit on the bid site': k => call('subportal', { action: 'save', key: 'jobs', upsert: [{ id: 'J1', title: 'Made Up School 2', status: 'open', crmProjectId: 'PRJ1', createdAt: '2026-11-01' }] }, k) };
const SUBDOOR = ['a paper to sign', 'the sub\'s papers', 'an edit on the bid site'];
for (const d of Object.keys(DOORS)) {
  for (const [k, r, p] of PRICE) { const c = await DOORS[d](k); ok(!no(c), d + ': role "' + (r == null ? 'none' : r) + '"' + (p ? ', profile ' + p : '') + ' (' + c + ')'); }
  for (const [k, r, p] of SUB) { const c = await DOORS[d](k); ok(SUBDOOR.includes(d) ? !no(c) : no(c), d + ': profile ' + p + (SUBDOOR.includes(d) ? '' : ' stays closed') + ' (' + c + ')'); }
  for (const [k, r, p] of NONE) { const c = await DOORS[d](k); ok(no(c), d + ' stays closed: role "' + (r == null ? 'none' : r) + '"' + (p ? ', profile ' + p : '') + ' (' + c + ')'); }
}
out(bad ? '✗ SECROLES_fn: ' + bad + ' failed' : '✓ SECROLES_fn'); process.exit(bad ? 1 : 0);
