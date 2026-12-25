// test_INSDOORS_fn.mjs — 24 Dec (coordinator's OK): what a PM may do on his own job, the Insurance PM may do on his own job, by the exact names of his
// position; never on another PM's job; an "Insurance Coordinator / Billing / Assistant", a superintendent and a field person stay out; and nothing goes to
// a customer because of it. The real functions on a made-up database and mail service. Made-up people. Usage: node tools/tests/test_INSDOORS_fn.mjs [root]
import path from 'path'; import { createRequire } from 'module';
/* the test's day is always a Tuesday, 10 AM: after 5 PM an e-mail to a customer waits for the morning and the last check counted none */
{ const R = Date, off = R.parse('2026-12-22T10:00:00-06:00') - R.now(); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }
const ROOT = path.resolve(process.argv[2] || '.'), req = createRequire(path.join(ROOT, 'x.js')), FN = ROOT + '/netlify/functions/';
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
Object.assign(process.env, { SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't', SUPABASE_URL: 'https://sb.test', RESEND_API_KEY: 're_test' }); for (const k of ['URL', 'OWNER_EMAILS', 'STAFF_EMAILS', 'ANTHROPIC_API_KEY']) delete process.env[k];
const D = '@grayco-cs.com', T = { gc_kv: {}, gc_guard_kv: {}, gc_portal_notice: {}, gc_portal_links: {} }, hits = {}, out = []; let tick = 0;
const PPL = [['admin', 'Admin', '', 'admin'], ['office', 'Office', '', 'office'], ['pmown', 'Project Manager'], ['pmother', 'Project Manager'], ['ipm', 'Insurance', 'insurance'], ['ipm2', 'Insurance Restoration Manager'], ['sipm', 'Senior Insurance PM', 'insurance'], ['coord', 'Insurance Coordinator'], ['bill', 'Insurance Billing'], ['iasst', 'Insurance Assistant'], ['super', 'Superintendent', 'super'], ['field', 'Crew Lead', 'field'], ['gone', 'Insurance', '', 'staff', false]];
const STAFF = PPL.map(([id, r, p, sr]) => ({ email: id + D, name: 'Demo ' + id, role: sr || 'staff', profile: p || '', active: true })), USERS = PPL.map(([id, role, , , act]) => ({ id, name: 'Demo ' + id, email: id + D, role, active: act !== false }));
const J = (v, st = 200) => new Response(JSON.stringify(v), { status: st, headers: { 'content-type': 'application/json' } }), stamp = () => new Date(Date.now() + (++tick)).toISOString();
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const U = new URL(u), q = U.searchParams, m = o.method || 'GET';
  if (u.includes('/auth/v1/user')) { const t = String((o.headers || {}).Authorization || '').slice(7); return STAFF.some(x => x.email === t + D) ? J({ id: t, email: t + D }) : J({}, 401); }
  if (U.host !== 'sb.test') { out.push(U.host + ' ' + String(o.body || '').slice(0, 400)); return J({ id: 'x' }); }
  if (u.includes('/rpc/gc_guard_hit')) { const b = JSON.parse(o.body); hits[b.p_k] = (hits[b.p_k] || 0) + b.p_n; return J(hits[b.p_k]); }
  const tb = U.pathname.split('/').pop(); if (tb === 'gc_staff') { const e = q.get('email'); return J(e ? STAFF.filter(x => 'eq.' + x.email === e) : STAFF); }
  if (tb !== 'gc_kv' && tb !== 'gc_guard_kv') return J([]);
  const R = T[tb], key = String(q.get('key') || ''), one = key.replace(/^eq\./, ''); if (m === 'GET') { const ks = /^in\./.test(key) ? key.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')) : key ? [one] : Object.keys(R); return J(ks.filter(k => R[k]).map(k => ({ key: k, value: R[k].value, updated_at: R[k].updated_at }))); }
  const b = JSON.parse(o.body || '{}'); if (m === 'POST') { for (const x of [].concat(b)) { if (R[x.key] && !q.get('on_conflict')) return J({}, 409); R[x.key] = { value: x.value, updated_at: x.updated_at || stamp() }; } return J([].concat(b), 201); }
  if (m === 'PATCH') { const r = R[one], at = q.get('updated_at'); if (!r || (at && at !== 'eq.' + r.updated_at)) return J([]); R[one] = { value: b.value, updated_at: b.updated_at || stamp() }; return J([R[one]]); } return J([]);
};
const put = (k, v) => { T.gc_kv[k] = { value: v, updated_at: stamp() }; }, h = f => 'sb:crm-files/' + f.repeat(64) + '.pdf';
const own = id => ({ id: 'J_' + id, name: 'Demo job of ' + id, client: 'Home ' + id, pm: 'Demo ' + id, clientEmail: id + '@owner-example.com', status: 'active' });
put('gc_automation_pause', { on: false });   /* r341: no setting = paused */
put('users', USERS); put('projects', PPL.map(x => own(x[0])).concat([{ ...own('left'), pm: 'Demo pmother', pmEmail: 'ipm' + D }]));
put('projectDocs', PPL.map(([id], i) => ({ id: 'D_' + id, pid: 'J_' + id, name: 'Contract ' + id + '.pdf', ref: h('0123456789abcdef'[i]) })));
/* already waiting before anybody presses: none of it may go out */
put('gc_approval_queue', [{ id: 'w1', kind: 'portal_docs', status: 'waiting', jobId: 'J_ipm', to: 'ipm@owner-example.com', subject: 'waiting since yesterday', html: 'x', at: stamp() }]); put('gc_auto_emails', []);
const call = async (f, who, body) => { try { const c = req(FN + 'portal.js'); if (c._core && c._core.crmData) await c._core.crmData(true); } catch (e) {} const r = await req(FN + f).handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + who, origin: 'https://crm.grayco-cs.com', 'x-nf-client-connection-ip': '10.0.0.' + (n % 250) }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, j }; };
const RULE = who => ({ op: 'save', rule: { name: 'Hello from ' + who, trigger: { type: 'status', status: 'Completed' }, to: 'customer', subject: 'Hi', body: 'Hello', applies: { all: true } } });
const DOORS = {
  'read a contract': (w, j) => call('contract-read.js', w, { ref: h('0123456789abcdef'[PPL.findIndex(x => 'J_' + x[0] === j)] || 'f'), name: 'c.pdf' }),
  'tell the customer about papers': (w, j) => call('portal.js', w, { action: 'share-notice', projectId: j, email: true, files: [{ name: 'Color sheet.pdf' }], batch: 'b' + w + j }),
  'what the customer sees': (w, j) => call('portal-cfg.js', w, { action: 'get', projectId: j }),
  'automatic e-mail, look at it': (w, j) => call('auto-emails.js', w, { op: 'preview', pid: j, rule: RULE(w).rule }) };
const yes = r => r.st === 200 && r.j.ok === true, no = r => r.st === 403 && !r.j.ok;
for (const [d, go] of Object.entries(DOORS)) {
  for (const w of ['pmown', 'ipm', 'ipm2', 'sipm']) { const r = await go(w, 'J_' + w); ok(d + ': ' + w + ', his own job: allowed', yes(r), r); }
  for (const w of ['ipm', 'ipm2', 'sipm']) for (const j of ['J_pmother', 'J_left']) { if (j === 'J_left' && d === 'read a contract') continue; const r = await go(w, j); ok(d + ': ' + w + ', ' + (j === 'J_left' ? 'a job he had before' : 'another PM\'s job') + ': refused', no(r), r); }
  for (const w of ['coord', 'bill', 'iasst', 'super', 'field', 'gone']) { const r = await go(w, 'J_' + w); ok(d + ': ' + w + ', also when typed in as the job\'s PM: refused', no(r), r); }
  for (const w of ['admin', 'office']) ok(d + ': ' + w + ': as before', yes(await go(w, 'J_pmother')));
}
/* an automatic e-mail he makes is for his own jobs only, like any PM's */
let r = await call('auto-emails.js', 'ipm', RULE('ipm')); ok('an automatic e-mail he makes: saved, tied to his own jobs', yes(r) && r.j.rule.pmOnly === 'ipm' + D, r);
r = await call('auto-emails.js', 'coord', RULE('coord')); ok('an Insurance Coordinator makes none', no(r), r);
r = await call('auto-emails.js', 'ipm', { op: 'list' }); ok('the jobs he can pick from: only his', yes(r) && r.j.jobs.map(x => x.id).join() === 'J_ipm', r.j.jobs);
r = await call('portal-cfg.js', 'ipm', { action: 'set', projectId: 'J_ipm', key: 'photos', value: 'off' }); ok('all jobs of a customer: still only the office or an admin', r.st >= 400 && !r.j.ok, r);
/* the places that needed no change: how his customer is reached and his bid job go by whose job it is; the welcome and the archive are not open to a PM today either, so not to him */
{ const B = req(FN + 'bid-hub.js')._test, REACH = (w, j) => call('contact-pref.js', w, { what: 'reach', kind: 'customer', id: 'C' + j, name: 'Home ' + j.slice(2), pid: j, email: j.slice(2) + '@owner-example.com', ch: ['email'] });
  for (const w of ['pmown', 'ipm', 'ipm2', 'sipm']) { const a = await REACH(w, 'J_' + w), b = await REACH(w, 'J_pmother'); ok('how the customer hears from us: ' + w + ': his own job yes, another PM\'s no', yes(a) && no(b), [a, b]);
    const me = { email: w + D, name: 'Demo ' + w, role: 'staff' }, c = await B.posterRole(me, { pid: 'J_' + w }, null), d = await B.posterRole(me, { pid: 'J_pmother' }, null); ok('the job\'s bid page: ' + w + ': his own job yes, another PM\'s no', c === 'pm' && d === '', [c, d]);
    ok('sending a welcome by hand: ' + w + ': the same as today for a PM (office and admins)', !req(FN + '_lib/welcome.js').canSend(me)); 
    const e = await call('jobarchive.js', w, { action: 'approve', pids: ['J_' + w] }); ok('archiving: ' + w + ': still an admin only', no(e), e); }
  for (const w of ['super', 'coord', 'field']) { const b = await REACH(w, 'J_pmother'), d = await B.posterRole({ email: w + D, name: 'Demo ' + w, role: 'staff' }, { pid: 'J_pmother' }, null); ok('both: ' + w + ', somebody else\'s job: refused', no(b) && d === '', [b, d]); } }
/* a freshly added contract that is on no job yet: read, as for a PM today */
r = await call('contract-read.js', 'ipm', { ref: h('f'), name: 'new.pdf' }); ok('a contract that is on no job yet: read, as for a PM', yes(r), r);
/* nothing goes out by itself: only what the job's own PM pressed for his own customer went; what was waiting still waits */
const Q = () => { let v = T.gc_kv.gc_approval_queue.value; if (typeof v === 'string') v = JSON.parse(v); return Array.isArray(v) ? v : v.items || []; }, to = out.map(x => (x.match(/"to":\["([a-z0-9]+)@owner/) || [])[1]);
ok('only the presses of a job\'s own PM (or the office, an admin) went to that job\'s customer', to.length === 6 && to.every(x => ['pmown', 'ipm', 'ipm2', 'sipm', 'pmother'].includes(x)) && ['ipm', 'ipm2', 'sipm'].every(x => to.filter(y => y === x).length === 1), out);
ok('what was waiting before still waits', Q().find(x => x.id === 'w1').status === 'waiting', Q().map(x => [x.id, x.status]));
{ const k = out.length; for (const f of ['_lib/autoemail.js', '_lib/welcome.js']) { try { const r = await req(FN + f).tick({}); if (process.env.SHOW) console.log(f, JSON.stringify(r).slice(0, 300)); } catch (e) { ok(f + ' runs', false, String(e).slice(0, 200)); } } ok('the regular runs after it (automatic e-mails, welcomes): nothing goes out because he is known as a PM now', out.length === k && Q().find(x => x.id === 'w1').status === 'waiting', out.slice(k)); }
/* data-entry mode: his press waits like everybody's */
put('gc_automation_pause', { on: true }); req(FN + '_lib/pause.js').reset();
{ const k = out.length, x = await call('portal.js', 'ipm', { action: 'share-notice', projectId: 'J_ipm', email: true, files: [{ name: 'Tile sheet.pdf' }], batch: 'paused1' }), y = await call('portal.js', 'pmown', { action: 'share-notice', projectId: 'J_pmown', email: true, files: [{ name: 'Tile sheet.pdf' }], batch: 'paused2' });
  const c = id => (Q().find(z => z.id === id) || {}).status; ok('data-entry mode: his press sends nothing to the customer, the same as any PM\'s', out.length === k && c('appr_docs_J_ipm_share_paused1') === c('appr_docs_J_pmown_share_paused2'), [x.j, y.j, out.slice(k), c('appr_docs_J_ipm_share_paused1')]); }
console.log('INSDOORS: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
