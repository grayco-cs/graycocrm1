// test_TERMINATE_fn.mjs [build-dir] — patch TERMINATE, the server side (netlify/functions/_lib/terminate.js, exec.js lockOut,
// exec-admin.js toassign / term-assign, missed-call.js hook). Made-up people, a mocked Supabase (gc_staff, gc_kv with
// compare-and-set, the lead inbox, auth admin, gc_exec_audit) in this process; texts are recorded, never sent.
//   A. only an Owner's cell: anyone else's "TERMINATE …" goes on as a normal text (null)
//   B. ambiguity ("which one?" with title + first name + last initial), no match, refuse an Owner, refuse self — nothing changed
//   C. TERMINATE: locked out (Team access off, sign-in banned, sessions ended), the record archived (kept), every open job / lead /
//      inbox lead / to-do / estimate / approval / scheduled item off them with the previous assignee kept, closed ones untouched,
//      jobs kept in pieces (chunked) handled, the Owner To-Do + the To assign list, the reply, one text to the other Owner, audit
//   D. exec-admin: the To assign list (Owners only) and a one-tap assign
//   E. UNDO <code>: unlocked, unarchived, untouched items given back, a reassigned one kept; twice → already; after 24 h → refused
//   F. before docs/executive-role.sql (no tier columns, no gc_exec_end_sessions, no audit table): still locks + archives, the reply
//      names what could not be done
//   G. missed-call.js: the text goes through the hook; a retried Twilio message is handled once
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', CRM_URL: 'https://crm.grayco-cs.com', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+19015550000' });
['OWNER_EMAILS', 'LEAD_ADMINS', 'STAFF_EMAILS', 'SUPABASE_SERVICE_ROLE_KEY', 'SMS_ALERTS_OFF'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const section = t => console.log('== ' + t);

let READY = true, NOW = Date.parse('2026-12-08T15:00:00Z');
const T = { gc_staff: [], gc_kv: [], gc_exec_audit: [], gc_lead_inbox_kv: [], gc_portal_session: [] };
const AUTHU = [], BANS = {}, RPC = [], SMS = [];
let tick = 0; const stamp = () => new Date(NOW + (++tick)).toISOString();
function res(status, body){ const t = typeof body === 'string' ? body : JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, headers: { get: () => 'application/json' } }; }
const dv = v => decodeURIComponent(String(v || ''));
function filt(rows, q){
  for (const [k, v0] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    const v = String(v0);
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dv(v.slice(3)));
    else if (v.startsWith('gte.')) rows = rows.filter(r => String(r[k] || '') >= dv(v.slice(4)));
    else if (v.startsWith('in.')) { const l = dv(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
const NOTEXIST = ['admin_tier', 'exec_title', 'exec_grants', 'exec_code', 'exec_locked_at', 'exec_lock_how'];
global.fetch = async function(url, opts){
  opts = opts || {}; const u = new URL(String(url)); const m = (opts.method || 'GET').toUpperCase();
  const h = opts.headers || {}; const auth = String(h.Authorization || h.authorization || '');
  if (/api\.twilio\.com/.test(u.host)) { const b = new URLSearchParams(String(opts.body || '')); SMS.push({ to: b.get('To'), body: b.get('Body') }); return res(201, { sid: 'SM' + SMS.length }); }
  if (/api\.resend\.com/.test(u.host)) return res(200, { id: 'em' });
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, {}); }
  if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: AUTHU });
  const um = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(u.pathname);
  if (um && m === 'PUT') { const b = JSON.parse(opts.body || '{}'); BANS[dv(um[1])] = b.ban_duration; return res(200, {}); }
  if (u.pathname === '/rest/v1/rpc/gc_exec_end_sessions') { if (!READY) return res(404, { code: 'PGRST202', message: 'Could not find the function' }); RPC.push(JSON.parse(opts.body || '{}').p_email); return res(200, 2); }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm && tm[1] in T) {
    const tb = tm[1];
    if (!READY && tb === 'gc_exec_audit') return res(404, { code: 'PGRST205', message: 'schema cache' });
    if (m === 'GET') return res(200, JSON.parse(JSON.stringify(filt(T[tb], u.searchParams))));
    let b = {}; try { b = JSON.parse(opts.body || '{}'); } catch (e) {}
    if (m === 'PATCH') {
      if (!READY && tb === 'gc_staff' && Object.keys(b).some(k => NOTEXIST.includes(k))) return res(400, { message: "Could not find the 'exec_locked_at' column of 'gc_staff' in the schema cache" });
      const hit = filt(T[tb], u.searchParams); hit.forEach(r => Object.assign(r, JSON.parse(JSON.stringify(b)))); return res(200, hit);
    }
    if (m === 'POST') {
      const rows = (Array.isArray(b) ? b : [b]).map(r => Object.assign(tb === 'gc_exec_audit' ? { at: stamp() } : {}, JSON.parse(JSON.stringify(r))));
      rows.forEach(r => { const ex = r.key ? T[tb].find(x => x.key === r.key) : null; if (ex) Object.assign(ex, r); else T[tb].push(r); });
      return res(201, rows);
    }
  }
  if (/^\/rest\/v1\//.test(u.pathname)) return res(m === 'GET' ? 200 : 201, []);
  return res(200, {});
};
const kvSet = (key, value, tb) => { const t = T[tb || 'gc_kv']; const ex = t.find(x => x.key === key); const row = { key, value: JSON.parse(JSON.stringify(value)), updated_at: stamp() }; if (ex) Object.assign(ex, row); else t.push(row); };
const kv = (key, tb) => { const r = T[tb || 'gc_kv'].find(x => x.key === key); if (!r) return null; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; };
/* the page's own rule for a list in pieces (fingerprints and count from index.html): null = not whole, the page shows its old copy until somebody saves */
const PAGE = fs.readFileSync(BUILD + '/index.html', 'utf8').split('\n'), SIG = (() => { const i = PAGE.findIndex(l => l.startsWith('window._gcChunkSig = function')), up = rx => { for (let k = i; k > i - 400; k--) if (rx.test(PAGE[k])) return PAGE[k]; throw new Error('page rule not found ' + rx); };
  return new Function('const s = v => v == null ? "" : String(v), cv = v => JSON.stringify(v === undefined ? null : v), window = {};' + up(/^function h32\(/) + up(/^function stampOf\(/) + PAGE[i] + 'return window._gcChunkSig;')(); })();
const pageReads = key => { const m = kv(key + '__manifest'); let out = []; for (let i = 0; i < m.count; i++) { const c = kv(key + '__chunk' + i); if (!Array.isArray(c) || (Array.isArray(m.sig) && m.sig[i] !== SIG(c))) return null; out = out.concat(c); } return typeof m.total === 'number' && m.total !== out.length ? null : out; };
const recOf = (key, id) => { const out = []; ['', '__chunk0', '__chunk1'].forEach(sfx => { const l = kv(key + sfx); if (Array.isArray(l)) l.forEach(x => out.push(x)); }); return out.find(x => x && x.id === id); };

const USERS = () => [
  { id: 'U1', name: 'Owner Alpha', email: 'own1@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', phone: '9015550101', active: true, updatedAt: '2026-11-01T00:00:00Z' },
  { id: 'U2', name: 'Owner Beta', email: 'own2@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 2', phone: '9015550102', active: true },
  { id: 'U3', name: 'Demo Gm', email: 'gm@grayco-cs.com', role: 'Admin', adminTier: 'executive', phone: '9015550103', active: true },
  { id: 'U4', name: 'Pat Builder', email: 'pm@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', phone: '9015550104', active: true, status: 'active' },
  { id: 'U5', name: 'Pat Other', email: 'pat2@grayco-cs.com', role: 'Estimator', title: 'Estimator', phone: '9015550105', active: true },
  { id: 'U6', name: 'Demo Pmtwo', email: 'pm2@grayco-cs.com', role: 'Project Manager', phone: '9015550106', active: true },
  { id: 'U7', name: 'Sam Super', email: 'super@grayco-cs.com', role: 'Superintendent', title: 'Superintendent', phone: '9015550107', active: true },
  { id: 'U8', name: 'Office Desk', email: 'office@grayco-cs.com', role: 'Office', phone: '9015550108', active: true }
];
function world(){
  for (const k in T) T[k] = [];
  T.gc_staff = [
    { email: 'own1@grayco-cs.com', name: 'Owner Alpha', role: 'admin', active: true },
    { email: 'own2@grayco-cs.com', name: 'Owner Beta', role: 'admin', active: true },
    { email: 'gm@grayco-cs.com', name: 'Demo Gm', role: 'admin', active: true, admin_tier: 'executive', exec_title: 'General Manager', exec_code: 'XGM12' },
    { email: 'pm@grayco-cs.com', name: 'Pat Builder', role: 'staff', active: true },
    { email: 'pat2@grayco-cs.com', name: 'Pat Other', role: 'staff', active: true },
    { email: 'pm2@grayco-cs.com', name: 'Demo Pmtwo', role: 'staff', active: true },
    { email: 'super@grayco-cs.com', name: 'Sam Super', role: 'staff', active: true },
    { email: 'office@grayco-cs.com', name: 'Office Desk', role: 'staff', active: true, profile: 'office' }
  ].map(r => READY ? Object.assign({ admin_tier: null, exec_title: null, exec_grants: {}, exec_code: null, exec_locked_at: null, exec_lock_how: null }, r) : (({ admin_tier, exec_title, exec_grants, exec_code, exec_locked_at, exec_lock_how, ...x }) => x)(r));
  AUTHU.length = 0; T.gc_staff.forEach((r, i) => AUTHU.push({ id: 'auth-' + i, email: r.email })); for (const k in BANS) delete BANS[k]; RPC.length = 0; SMS.length = 0; TEXTS.length = 0;
  kvSet('users', USERS());
  /* the job list kept in pieces, as the CRM does with a big list */
  kvSet('projects__chunk0', [
    { id: 'P1', name: 'Sample Reroof', autoPO: 'S101', pm: 'Pat Builder', pmEmail: 'pm@grayco-cs.com', status: 'Active', updatedAt: '2026-12-01T00:00:00Z' },
    { id: 'P2', name: 'Old Job', autoPO: 'S102', pm: 'Pat Builder', status: 'Completed', updatedAt: '2026-10-01T00:00:00Z' }]);
  kvSet('projects__chunk1', [
    { id: 'P3', name: 'Sample Siding', autoPO: 'S103', pm: 'Demo Pmtwo', superintendent: 'Pat Builder', apm: 'Pat Builder, Office Desk', status: 'Signed' },
    { id: 'P4', name: 'Other Job', pm: 'Demo Pmtwo', status: 'Active' }]);
  kvSet('projects__manifest', { chunked: true, count: 2, total: 4, at: '2026-12-01T00:00:00Z', gen: 'g1', sig: ['projects__chunk0', 'projects__chunk1'].map(k => SIG(kv(k))) });   /* as the page writes it: with fingerprints */
  kvSet('leads', JSON.stringify([{ id: 'L1', name: 'Lead One', pm: 'Pat Builder', stage: 'contacted' }, { id: 'L2', name: 'Lead Two', pm: 'Pat Builder', stage: 'won' }]));
  kvSet('estimates', JSON.stringify([{ id: 'E1', name: 'Roof est', estimator: 'Pat Builder', estimatorEmail: 'pm@grayco-cs.com', status: 'draft' }, { id: 'E2', name: 'Sent est', estimator: 'Pat Builder', status: 'sent' }]));
  kvSet('schedule', [{ id: 'S1', title: 'Tear-off', date: '2026-12-10', assignee: 'Pat Builder' }, { id: 'S2', title: 'Old', date: '2026-11-01', assignee: 'Pat Builder' }]);
  kvSet('gc_office_tasks', JSON.stringify([
    { id: 'T1', label: 'Call the adjuster', assignees: ['pm@grayco-cs.com'], assignee: 'Pat', done: false },
    { id: 'T2', label: 'Done thing', assignees: ['pm@grayco-cs.com'], done: true },
    { id: 'T3', label: 'Shared thing', assignees: ['pm@grayco-cs.com', 'office@grayco-cs.com'], done: false },
    { id: 'T4', label: 'Not his', assignees: ['office@grayco-cs.com'], done: false }]));
  kvSet('gc_approval_queue', JSON.stringify([
    { id: 'A1', kind: 'final_invoice', title: 'Final invoice', jobName: 'Sample Reroof', pm: 'Pat Builder', pmEmail: 'pm@grayco-cs.com', steps: ['pm', 'admin'], step: 'pm', status: 'waiting' },
    { id: 'A2', kind: 'receipt', pm: 'Pat Builder', pmEmail: 'pm@grayco-cs.com', steps: ['pm'], step: 'pm', status: 'sent' }]));
  kvSet('gc_lead_inbox', [{ id: 'I1', title: 'Inbox lead', status: 'imported', pm: 'Pat Builder', pmEmail: 'pm@grayco-cs.com', rev: 1 }, { id: 'I2', title: 'Gone', status: 'dismissed', pm: 'Pat Builder', rev: 1 }], 'gc_lead_inbox_kv');
}

const E = require(FN + '/_lib/exec.js');
const TEXTS = [];
E._D.text = async (emails, text) => { TEXTS.push({ to: emails.slice().sort(), text }); return { sent: emails.length }; };
E._D.people = async () => ({ users: kv('users') || [], staff: T.gc_staff });
E._D.now = () => NOW;
const TM = require(FN + '/_lib/terminate.js');
TM._D.sleep = async () => {};
const forget = () => ['own1@grayco-cs.com', 'own2@grayco-cs.com', 'gm@grayco-cs.com', 'pm@grayco-cs.com', 'pm2@grayco-cs.com', 'super@grayco-cs.com'].forEach(E.forget);
const sent = []; const send = (to, t) => { sent.push({ to, t }); };
const staffRow = e => T.gc_staff.find(r => r.email === e);
const userOf = id => (kv('users') || []).find(u => u.id === id);
const authId = e => AUTHU.find(a => a.email === e).id;
world(); forget();

/* ── A ── */
section('A. only an Owner\'s cell');
{
  let x = await TM.smsTerminate('+19015550106', 'TERMINATE Pat Builder', send);
  ok(x === null && staffRow('pm@grayco-cs.com').active === true && sent.length === 0, 'a PM\'s cell texting TERMINATE does nothing here (the normal text path goes on)', x);
  x = await TM.smsTerminate('+19015550103', 'TERMINATE Pat Builder', send);
  ok(x === null && staffRow('pm@grayco-cs.com').active === true, 'an Executive\'s cell is not an Owner\'s either', x);
  x = await TM.smsTerminate('+19015550101', 'terminator 2 is a good movie', send);
  ok(x === null, 'a text that is not the command is not handled');
  x = await TM.smsTerminate('+19015550101', 'UNDO hello', send);
  ok(x === null, '"UNDO" without a termination code is not handled');
}

/* ── B ── */
section('B. which one / refusals — nothing changes');
{
  const before = JSON.stringify(T.gc_kv);
  let x = await TM.smsTerminate('+19015550101', 'terminate pat', send);
  const t = sent.pop().t;
  ok(x && x.handled && !x.terminated && x.many === 2 && /which one\?/i.test(t) && /Project Manager Pat B\./.test(t) && /Estimator Pat O\./.test(t), 'two Pats → "which one?" with title + first name + last initial', t);
  ok(JSON.stringify(T.gc_kv) === before && staffRow('pm@grayco-cs.com').active === true && !Object.keys(BANS).length, '… and nothing changed');
  x = await TM.smsTerminate('+19015550101', 'TERMINATE Nobody Here', send);
  ok(x && !x.terminated && /no active employee/i.test(sent.pop().t), 'no match → says so, nothing done');
  x = await TM.smsTerminate('+19015550101', 'TERMINATE Owner Beta', send);
  ok(x && !x.terminated && /is an Owner/.test(sent.pop().t) && staffRow('own2@grayco-cs.com').active === true, 'an Owner is never terminated');
  x = await TM.smsTerminate('+19015550101', 'TERMINATE Owner Alpha', send);
  ok(x && !x.terminated && /cannot terminate yourself/.test(sent.pop().t), 'the Owner who texts cannot terminate himself');
  ok(JSON.stringify(T.gc_kv) === before && !TEXTS.length, 'still nothing changed, nobody texted');
}

/* ── C ── */
section('C. TERMINATE');
let CODE = '';
{
  const x = await TM.smsTerminate('+19015550101', 'Terminate employee pat builder.', send, 'SMsid1');
  const t = sent.pop().t; CODE = x.code;
  ok(x && x.terminated === true && /^T[A-Z0-9]{4}$/.test(CODE), 'handled, with an UNDO code', x);
  ok(staffRow('pm@grayco-cs.com').active === false && staffRow('pm@grayco-cs.com').exec_lock_how === 'terminated' && BANS[authId('pm@grayco-cs.com')] === '876000h' && RPC.includes('pm@grayco-cs.com'), 'locked out: Team access off (row kept), sign-in banned, sessions ended');
  ok(T.gc_staff.length === 8, 'the Team access row is kept (never deleted)');
  const u = userOf('U4');
  ok(u && u.status === 'terminated' && u.active === false && u.departed === true && u.termArchive && u.termArchive.code === CODE && u.name === 'Pat Builder', 'the people-list record is archived (kept, status terminated)', u);
  const p1 = recOf('projects', 'P1'), p2 = recOf('projects', 'P2'), p3 = recOf('projects', 'P3'), p4 = recOf('projects', 'P4');
  ok(p1.pm === '' && p1.pmEmail === '' && p1.termAssign.was.pm === 'Pat Builder' && p1.termAssign.was.pmEmail === 'pm@grayco-cs.com' && p1.updatedAt > '2026-12-08' && p1._fe && p1._fe.pm && p1._fe.pm.v === '', 'open job: PM cleared, the previous PM kept (termAssign.was), stamped newer, the cleared field recorded', p1);
  ok(p2.pm === 'Pat Builder' && !p2.termAssign, 'completed job untouched');
  ok(p3.superintendent === '' && p3.apm === 'Office Desk' && p3.pm === 'Demo Pmtwo' && p3.termAssign.was.superintendent === 'Pat Builder' && p3.termAssign.was.apm === 'Pat Builder, Office Desk', 'job in the second piece: super cleared, off the APM list, the PM untouched', p3);
  ok(!p4.termAssign, 'someone else\'s job untouched');
  ok(typeof T.gc_kv.find(r => r.key === 'leads').value === 'string', 'a list kept as text stays text');
  const l1 = recOf('leads', 'L1'), l2 = recOf('leads', 'L2');
  ok(l1.pm === '' && l1.termAssign.was.pm === 'Pat Builder' && l2.pm === 'Pat Builder', 'open lead moved, won lead untouched');
  const e1 = recOf('estimates', 'E1'), e2 = recOf('estimates', 'E2');
  ok(e1.estimator === '' && e1.estimatorEmail === '' && e1.termAssign.was.estimator === 'Pat Builder' && e2.estimator === 'Pat Builder', 'estimate in progress moved, sent estimate untouched');
  const s1 = recOf('schedule', 'S1'), s2 = recOf('schedule', 'S2');
  ok(s1.assignee === '' && s1.termAssign.was.assignee === 'Pat Builder' && s2.assignee === 'Pat Builder', 'scheduled item from today on moved, a past one untouched');
  const tasks = kv('gc_office_tasks'), T1 = tasks.find(z => z.id === 'T1'), T2 = tasks.find(z => z.id === 'T2'), T3 = tasks.find(z => z.id === 'T3'), T4 = tasks.find(z => z.id === 'T4');
  ok(T1.assignees.sort().join() === 'own1@grayco-cs.com,own2@grayco-cs.com' && T1.termAssign.was.assignees[0] === 'pm@grayco-cs.com', 'his own to-do → the Owners, the previous assignee kept', T1);
  ok(T2.assignees[0] === 'pm@grayco-cs.com' && !T2.termAssign, 'a finished to-do untouched');
  ok(T3.assignees.join() === 'office@grayco-cs.com' && T3.termAssign.moved === false, 'a shared to-do: just him taken off');
  ok(!T4.termAssign, 'someone else\'s to-do untouched');
  const todo = tasks.find(z => z.id === 'TERM_' + CODE);
  ok(todo && !todo.done && todo.assignees.sort().join() === 'own1@grayco-cs.com,own2@grayco-cs.com' && /Project Manager Pat/.test(todo.label) && /To assign/.test(todo.note), 'ONE Owner To-Do for the whole list (the phone shows it)', todo);
  const a1 = kv('gc_approval_queue').find(z => z.id === 'A1'), a2 = kv('gc_approval_queue').find(z => z.id === 'A2');
  ok(a1.step === 'admin' && a1.steps.join() === 'admin' && a1.pmEmail === '' && a1.termAssign.was.pmEmail === 'pm@grayco-cs.com' && a2.pmEmail === 'pm@grayco-cs.com', 'an approval waiting on him → the Owners\' step; a sent one untouched', a1);
  const inb = kv('gc_lead_inbox', 'gc_lead_inbox_kv'), i1 = inb.find(z => z.id === 'I1'), i2 = inb.find(z => z.id === 'I2');
  ok(i1.pm === '' && i1.termAssign.was.pm === 'Pat Builder' && i1.rev === 2 && i2.pm === 'Pat Builder', 'an open lead in the inbox moved; a dismissed one untouched');
  const q = kv('gc_owner_assign');
  ok(Array.isArray(q) && q.length === 8 && q.every(z => z.status === 'open' && z.code === CODE && z.wasName === 'Pat Builder') && ['job', 'lead', 'inbox', 'estimate', 'schedule', 'todo', 'approval'].every(k => q.some(z => z.kind === k)), 'the To assign list: one line per item of every kind', q && q.map(z => z.kind));
  ok(/^GrayCo: Project Manager Pat terminated: locked out, account archived, 2 jobs \/ 2 leads \/ 1 to-do \/ 1 estimate \/ 1 approval \/ 1 scheduled item moved to you to assign \(CRM → ⚙ Admin → 📥 To assign\)\./.test(t) && new RegExp('Reply UNDO ' + CODE + ' within 24 h to reverse\\.').test(t) && !/Not done/.test(t), 'the reply to the Owner', t);
  ok(TEXTS.length === 1 && TEXTS[0].to.join() === 'own2@grayco-cs.com' && /Pat was terminated/.test(TEXTS[0].text), 'the other Owner gets one text', TEXTS);
  ok(SMS.length === 0 && sent.every(z => z.to === '9015550101'), 'nobody else is texted (no customer, no sub)');
  ok(T.gc_exec_audit.some(r => r.action === 'terminate' && r.target === 'pm@grayco-cs.com' && r.actor_email === 'own1@grayco-cs.com' && r.cnt === 8), 'audit-logged', T.gc_exec_audit);
  const y = await TM.smsTerminate('+19015550101', 'Terminate employee pat builder.', send, 'SMsid1');
  ok(y && y.skipped === 'already handled' && !sent.length, 'the same Twilio message again → handled once');
}

/* ── D ── */
ok(!!pageReads('projects') && pageReads('projects').length === 4, 'the job list in pieces is whole for the CRM page after TERMINATE', kv('projects__manifest'));

section('D. exec-admin: To assign');
{
  const H = require(FN + '/exec-admin.js').handler;
  const ev = (who, method, qs, body) => ({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok-' + who }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' });
  const call = async e => { const r = await H(e); return { code: r.statusCode, body: JSON.parse(r.body || '{}') }; };
  let r = await call(ev('gm@grayco-cs.com', 'GET', { action: 'toassign' }));
  ok(r.code === 403, 'an Executive does not get the list (Owners only)', r);
  r = await call(ev('own2@grayco-cs.com', 'GET', { action: 'toassign' }));
  ok(r.code === 200 && r.body.open.length === 8 && r.body.people.some(p => p.email === 'pm2@grayco-cs.com') && !r.body.people.some(p => p.email === 'pm@grayco-cs.com'), 'an Owner gets the open items and the active people (not the terminated one)', r.body.people);
  const p1q = r.body.open.find(z => z.kind === 'job' && z.recId === 'P1');
  r = await call(ev('gm@grayco-cs.com', 'POST', null, { action: 'term-assign', id: p1q.id, email: 'pm2@grayco-cs.com' }));
  ok(r.code === 403 && recOf('projects', 'P1').pm === '', 'an Executive cannot assign');
  r = await call(ev('own2@grayco-cs.com', 'POST', null, { action: 'term-assign', id: p1q.id, email: 'pm@grayco-cs.com' }));
  ok(r.code === 400, 'never to the terminated person (not active)');
  r = await call(ev('own2@grayco-cs.com', 'POST', null, { action: 'term-assign', id: p1q.id, email: 'pm2@grayco-cs.com' }));
  const p1 = recOf('projects', 'P1');
  ok(r.code === 200 && p1.pm === 'Demo Pmtwo' && p1.pmEmail === 'pm2@grayco-cs.com' && p1.termAssign.assignedTo === 'Demo Pmtwo' && p1.termAssign.was.pm === 'Pat Builder', 'one tap: the job\'s PM is the new person, the old one still on record', p1);
  ok(kv('gc_owner_assign').find(z => z.id === p1q.id).status === 'assigned' && T.gc_exec_audit.some(z => z.action === 'terminate-assign'), 'the line is marked assigned and audit-logged');
  const t1q = kv('gc_owner_assign').find(z => z.kind === 'todo');
  r = await call(ev('own1@grayco-cs.com', 'POST', null, { action: 'term-assign', id: t1q.id, email: 'office@grayco-cs.com' }));
  ok(r.code === 200 && kv('gc_office_tasks').find(z => z.id === 'T1').assignees.join() === 'office@grayco-cs.com', 'a to-do goes to the person picked');
  r = await call(ev('own1@grayco-cs.com', 'POST', null, { action: 'term-assign', id: t1q.id, email: 'pm2@grayco-cs.com' }));
  ok(r.code === 409, 'an item already assigned is not assigned twice');
}

/* ── E ── */
section('E. UNDO');
{
  let x = await TM.smsTerminate('+19015550106', 'UNDO ' + CODE, send);
  ok(x === null && staffRow('pm@grayco-cs.com').active === false, 'UNDO from a cell that is not an Owner\'s does nothing');
  x = await TM.smsTerminate('+19015550102', 'undo ' + CODE.toLowerCase(), send);
  const t = sent.pop().t;
  ok(x && x.undo === true, 'the other Owner can UNDO within 24 h', x);
  ok(staffRow('pm@grayco-cs.com').active === true && BANS[authId('pm@grayco-cs.com')] === 'none' && staffRow('pm@grayco-cs.com').exec_locked_at == null, 'unlocked: Team access and sign-in back');
  const u = userOf('U4');
  ok(u.active === true && u.status === 'active' && u.departed === false && u.termArchive.undoneAt, 'the record is active again', u);
  const p1 = recOf('projects', 'P1'), p3 = recOf('projects', 'P3');
  ok(p1.pm === 'Demo Pmtwo', 'a job an Owner reassigned meanwhile stays with the new person');
  ok(p3.superintendent === 'Pat Builder' && p3.apm === 'Pat Builder, Office Desk' && p3._fe.superintendent.v === 'Pat Builder', 'an untouched job is given back');
  ok(recOf('leads', 'L1').pm === 'Pat Builder' && recOf('estimates', 'E1').estimatorEmail === 'pm@grayco-cs.com' && recOf('schedule', 'S1').assignee === 'Pat Builder', 'lead, estimate, scheduled item given back');
  const tasks = kv('gc_office_tasks');
  ok(tasks.find(z => z.id === 'T1').assignees.join() === 'office@grayco-cs.com' && tasks.find(z => z.id === 'T3').assignees.join() === 'pm@grayco-cs.com,office@grayco-cs.com', 'a to-do reassigned meanwhile stays; the shared one is his again');
  ok(tasks.find(z => z.id === 'TERM_' + CODE).done === true, 'the Owner To-Do is closed');
  const a1 = kv('gc_approval_queue').find(z => z.id === 'A1');
  ok(a1.step === 'pm' && a1.pmEmail === 'pm@grayco-cs.com' && a1.steps.join() === 'pm,admin', 'the approval waits on him again');
  ok(kv('gc_lead_inbox', 'gc_lead_inbox_kv').find(z => z.id === 'I1').pm === 'Pat Builder', 'the inbox lead is his again');
  const q = kv('gc_owner_assign');
  ok(q.filter(z => z.status === 'undone').length === 6 && q.filter(z => z.status === 'assigned').length === 2 && !q.some(z => z.status === 'open'), 'the list: given back / assigned, nothing left open', q.map(z => z.status));
  ok(/undone — Project Manager Pat unlocked, account active again, 6 items given back \(2 items already reassigned stay\)/.test(t), 'the reply', t);
  ok(TEXTS.some(z => z.to.join() === 'own1@grayco-cs.com' && /undid the termination/.test(z.text)), 'the other Owner is told');
  x = await TM.smsTerminate('+19015550101', 'UNDO ' + CODE, send);
  ok(x && x.undo === false && /already undone/.test(sent.pop().t), 'UNDO twice → already undone');
  x = await TM.smsTerminate('+19015550101', 'TERMINATE Sam Super', send);
  sent.pop(); const c2 = x.code;
  NOW += 25 * 3600e3;
  x = await TM.smsTerminate('+19015550101', 'UNDO ' + c2, send);
  ok(x && x.undo === false && /more than 24 h/.test(sent.pop().t) && staffRow('super@grayco-cs.com').active === false, 'after 24 h → refused, still locked');
  x = await TM.smsTerminate('+19015550101', 'UNDO TZZZZ', send);
  ok(x && x.undo === false && /no termination/.test(sent.pop().t), 'an unknown code → says so');
}

/* ── F ── */
ok(!!pageReads('projects') && pageReads('projects').length === 4, 'the job list in pieces is whole for the CRM page after a new PM and UNDO', kv('projects__manifest'));

section('F. before docs/executive-role.sql');
{
  READY = false; NOW = Date.parse('2026-12-08T15:00:00Z'); world(); forget();
  const x = await TM.smsTerminate('+19015550101', 'TERMINATE Sam', send);
  const t = sent.pop().t;
  ok(x && x.terminated === true && staffRow('super@grayco-cs.com').active === false && BANS[authId('super@grayco-cs.com')] === '876000h', 'still locks out (Team access off with the columns missing, sign-in banned)', staffRow('super@grayco-cs.com'));
  ok(userOf('U7').status === 'terminated', 'still archives');
  ok(/Superintendent Sam terminated/.test(t) && /Not done: open sessions could not be ended \(run docs\/executive-role\.sql\)/.test(t), 'the reply names what could not be done', t);
  const y = await TM.smsTerminate('+19015550101', 'UNDO ' + x.code, send);
  ok(y && y.undo === true && staffRow('super@grayco-cs.com').active === true && BANS[authId('super@grayco-cs.com')] === 'none', 'UNDO works without the SQL too', sent.pop());
  READY = true;
}

/* ── G ── */
section('G. missed-call.js hook');
{
  world(); forget();
  const MC = require(FN + '/missed-call.js')._test;
  const r = await MC.inboundSms({ From: '+19015550102', Body: 'TERMINATE Demo Pmtwo', MessageSid: 'SMg1' });
  ok(r && r.terminate === true && r.terminated === true && staffRow('pm2@grayco-cs.com').active === false, 'a text to the GrayCo number from an Owner\'s cell terminates', r);
  ok(SMS.length === 1 && /9015550102/.test(SMS[0].to) && /Demo terminated|Project Manager Demo terminated/.test(SMS[0].body), 'the reply goes back to that Owner\'s cell only', SMS);
  const r2 = await MC.inboundSms({ From: '+19015550104', Body: 'TERMINATE Demo Pmtwo', MessageSid: 'SMg2' });
  ok(!(r2 && r2.terminate), 'from a PM\'s cell the hook does nothing', r2);
}

console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
