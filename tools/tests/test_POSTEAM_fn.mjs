// test_POSTEAM_fn.mjs [worktree] — patch POSTEAM, the server and the shared rules (netlify/functions/_lib/positions-team.js,
// positions-store.js, seats.js, positions.js; notifyprefs / terminate / bid-inbox hooks). Node only; a mocked Supabase (gc_staff,
// gc_positions, gc_position_cfg, gc_position_audit, gc_kv, sign-in admin) in this process. Made-up people, titles only.
//   A. the shared rules = today's: alert kinds = notifyprefs KINDS; each built-in's alert table = notifyprefs.defaults(role);
//      LEGACY fields derive the preset (positions-core); notifyprefs.roleOf agrees; CAP_INFO = the catalog; the page block = the file
//   B. the preview: tabs / data / approvals / alerts / routing / quiet hours per position; extras show
//   C. the guards: Owners only for owner-only powers, extras, Owner / Executive positions; no self-edit; Executives need positions.manage
//   D. ➕ Add a person (positions.js): Owner adds an Estimator → gc_staff (profile estimator, position_id), a sign-in with "choose your
//      own", the temporary password once, the people-list record, audit; Executive without 👥 Team access → refused; with it → staff
//      positions only, no extras; a second / third Estimator needs no change; duplicate → refused; before docs/positions.sql → still
//      added with today's fields, and a note
//   E. the editor: change the Estimator alert table → the row (diff), audit, notifyprefs uses it for every Estimator (and nobody else);
//      the person's own switch still wins; Reset to default; a custom position (works like PM) → assign → profile pm; payroll power →
//      the payroll flag for everyone in it; archive refused while someone holds it
//   F. many people: 3 estimators, no seat → bids to the least-busy estimator (never a PM); seat → the seat; spread → least-busy;
//      MYSCOPE keeps each estimator to his own bids; insurance with no seat → nobody unless "spread"; 2 PMs on a job → TERMINATE one
//      takes off only that one (the To assign list gets it), UNDO gives it back
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(WT, 'netlify/functions'), LIB = FN + '/_lib/';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'LEAD_ADMINS', 'STAFF_EMAILS', 'SUPABASE_SERVICE_ROLE_KEY', 'TWILIO_ACCOUNT_SID', 'RESEND_API_KEY', 'LEAD_HOLD', 'BID_PORTAL_AUTO'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ── mocked Supabase ── */
let READY = true;
const TB = { gc_staff: [], gc_positions: [], gc_position_cfg: [], gc_position_audit: [], gc_exec_audit: [], gc_kv: [] };
const AUTHU = [], TOK = {};
const dv = v => decodeURIComponent(String(v || ''));
function res(status, body){ const t = typeof body === 'string' ? body : JSON.stringify(body == null ? null : body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, headers: { get: () => 'application/json' } }; }
function filt(rows, q){
  for (const [k, v0] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    const v = String(v0);
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dv(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dv(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
const NEWCOLS = ['position_id', 'cap_add', 'cap_remove', 'start_date', 'pay_kind'];
const KEYOF = { gc_staff: 'email', gc_positions: 'id', gc_position_cfg: 'id', gc_kv: 'key' };
global.fetch = async function(url, opts){
  opts = opts || {}; const u = new URL(String(url)), m = (opts.method || 'GET').toUpperCase(), h = opts.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || h.authorization || '').replace(/^Bearer\s+/, ''); return TOK[t] ? res(200, { id: 'id-' + TOK[t], email: TOK[t] }) : res(401, {}); }
  if (u.pathname === '/auth/v1/admin/users') {
    if (m === 'GET') return res(200, { users: AUTHU });
    const b = JSON.parse(opts.body || '{}'); if (AUTHU.some(x => x.email === b.email)) return res(422, { msg: 'already registered' });
    AUTHU.push(Object.assign({ id: 'au-' + AUTHU.length }, b)); return res(200, { id: 'au-' + (AUTHU.length - 1) });
  }
  if (/^\/auth\/v1\/admin\/users\//.test(u.pathname)) return res(200, {});
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm && tm[1] === 'gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  if (!tm || !(tm[1] in TB)) return res(200, []);
  const tb = tm[1];
  if (!READY && /^gc_position/.test(tb)) return res(404, { code: 'PGRST205', message: 'Could not find the table in the schema cache' });
  if (m === 'GET') return res(200, JSON.parse(JSON.stringify(filt(TB[tb], u.searchParams))));
  let b = {}; try { b = JSON.parse(opts.body || '{}'); } catch (e) {}
  if (!READY && tb === 'gc_staff' && [].concat(b).some(x => x && NEWCOLS.some(c => c in x))) return res(400, { message: "Could not find the 'position_id' column of 'gc_staff' in the schema cache" });
  if (m === 'POST') {
    if (tb === 'gc_staff') b = [].concat(b).map(row => Object.assign({ admin_tier: null, exec_title: null, exec_grants: {}, exec_code: null, exec_locked_at: null, payroll: false, profile: null, mkt_active: false }, row));
    [].concat(b).forEach(row => { const k = KEYOF[tb]; const i = k ? TB[tb].findIndex(r => r[k] === row[k]) : -1; if (i > -1 && /merge-duplicates/.test(String(h.Prefer || ''))) TB[tb][i] = Object.assign({}, TB[tb][i], row); else TB[tb].push(Object.assign({}, row)); });
    return res(201, null);
  }
  if (m === 'PATCH') { const rows = filt(TB[tb], u.searchParams); rows.forEach(r => Object.assign(r, b)); return res(200, JSON.parse(JSON.stringify(rows))); }
  if (m === 'DELETE') { const rows = filt(TB[tb], u.searchParams); TB[tb] = TB[tb].filter(r => rows.indexOf(r) < 0); return res(204, ''); }
  return res(405, {});
};

const CORE = require(LIB + 'positions-core.js'), T = require(LIB + 'positions-team.js'), NP = require(LIB + 'notifyprefs.js');
const E = require(LIB + 'exec.js'), PS = require(LIB + 'positions-store.js'), SE = require(LIB + 'seats.js'), MS = require(LIB + 'myscope.js');
const CAT = JSON.parse(fs.readFileSync(WT + '/docs/positions-catalog.json', 'utf8'));
let USERS = [];
E._D.people = async () => ({ users: USERS, staff: TB.gc_staff });
try { require(LIB + 'smsalert.js')._D.people = async () => ({ users: USERS, staff: TB.gc_staff }); } catch (e) {}
const staffRow = (email, name, role, extra) => Object.assign({ email, name, role: role || 'staff', active: true, admin_tier: null, exec_grants: {}, payroll: false, profile: null, mkt_active: false, position_id: null, cap_add: [], cap_remove: [] }, extra || {});
function world(){
  TB.gc_staff = [staffRow('ann.owner@grayco-cs.com', 'Ann Owner', 'admin'), staffRow('ben.owner@grayco-cs.com', 'Ben Owner', 'admin'),
    staffRow('gm@grayco-cs.com', 'Gus Manager', 'admin', { admin_tier: 'executive', exec_title: 'General Manager', exec_grants: { team: false } }),
    staffRow('olive@grayco-cs.com', 'Olive Office', 'staff', { profile: 'office' }), staffRow('pat@grayco-cs.com', 'Pat Miller', 'staff', { profile: 'pm' })];
  USERS = [{ name: 'Ann Owner', email: 'ann.owner@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true }, { name: 'Ben Owner', email: 'ben.owner@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 2', active: true },
    { name: 'Gus Manager', email: 'gm@grayco-cs.com', role: 'Admin', active: true }, { name: 'Olive Office', email: 'olive@grayco-cs.com', role: 'Office', active: true }, { name: 'Pat Miller', email: 'pat@grayco-cs.com', role: 'Project Manager', active: true }];
  TB.gc_positions = []; TB.gc_position_cfg = []; TB.gc_position_audit = []; TB.gc_exec_audit = []; AUTHU.length = 0; PS.forget();
  Object.keys(E).forEach(() => {}); try { ['ann.owner@grayco-cs.com', 'ben.owner@grayco-cs.com', 'gm@grayco-cs.com', 'olive@grayco-cs.com', 'pat@grayco-cs.com'].forEach(e => E.forget(e)); } catch (e) {}
}
world();
['ann.owner@grayco-cs.com', 'gm@grayco-cs.com', 'olive@grayco-cs.com', 'pat@grayco-cs.com'].forEach(e => { TOK['tok-' + e.split('@')[0]] = e; });
const H = require(FN + '/positions.js');
async function call(tok, method, body, q){
  const r = await H.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' });
  let j = {}; try { j = JSON.parse(r.body); } catch (e) {} j._status = r.statusCode; return j;
}

section('A. the shared rules = today\'s');
ok(eq(T.ALERT_KINDS.map(k => [k.id, k.text]), NP.KINDS.map(k => [k.id, k.text])), 'alert kinds = notifyprefs KINDS (same order, same text switch)');
ok(T.ALERT_KINDS.filter(k => k.noMail).map(k => k.id).join() === NP.KINDS.filter(k => !k.mail).map(k => k.id).join(), 'kinds with no e-mail = notifyprefs');
Object.keys(CORE.PRESETS).forEach(id => {
  const role = T.npRoleOf(id), a = T.alertDefaults(id), never = role === 'owner', d = NP.defaults(role, never);
  ok(NP.KINDS.every(k => !k.text || k.choice || (a[k.id].level === 'text') === !!d.text[k.text]) && NP.MAIL_KINDS.every(k => k === 'system' || !!d.mail[k] === !!a[k].mail),
    'preset ' + id + ': alert table = notifyprefs.defaults(' + role + ')', { a, d });
  const back = NP.effective({}, role, false, T.npDefaults(T.effective({}, id))), base = NP.effective({}, role, never);
  ok(NP.TEXT_BOOL.every(f => !!back[f] === !!base[f]) && NP.MAIL_KINDS.every(k => k === 'system' || !!back.mail[k] === !!base.mail[k]), 'preset ' + id + ': the table read back through notifyprefs.effective = today', { back, base });
});
Object.keys(T.LEGACY).forEach(id => {
  const L = T.LEGACY[id], p = T.effective({}, id);
  const d = CORE.derive({ ok: true, active: !L.restricted, role: L.role, profile: L.profile, payroll: L.payroll, mkt_active: !!L.restricted, email: 'x@grayco-cs.com', peopleRole: L.peopleRole, payType: L.payType || '', title: p.title, ownerEmails: L.tier === 'owner' ? ['x@grayco-cs.com'] : [] });
  ok(d.preset === (T.DERIVES_AS[id] || id), id + ': today\'s fields derive ' + (T.DERIVES_AS[id] || id), d.preset);
  ok(NP.roleOf({ role: L.peopleRole, title: p.title, payType: L.payType }, L.role, L.tier === 'owner') === T.npRoleOf(id), id + ': notifyprefs.roleOf = ' + T.npRoleOf(id));
});
ok(eq(Object.keys(T.LEGACY).sort(), Object.keys(CORE.PRESETS).sort()), 'every built-in has its fields');
ok(T.PICKER.every(o => CORE.PRESETS[o.id]) && ['owner', 'executive', 'office_manager', 'pm', 'senior_pm', 'superintendent', 'estimator', 'senior_estimator', 'roofing_manager', 'marketing_manager', 'sales_canvasser', 'insurance_pm', 'bookkeeper', 'field_tech'].every(id => T.PICKER.some(o => o.id === id)), 'the picker has the owner\'s 14 positions');
ok(eq(Object.keys(T.CAP_INFO), CAT.capabilities.map(c => c.id)) && CAT.capabilities.every(c => T.CAP_INFO[c.id][1] === c.label), 'capability labels = the catalog');
const HTML = fs.readFileSync(WT + '/index.html', 'utf8');
const blk = /<script id="gc-patch-posteam">[\s\S]*?\/\* ── positions-team\.js \(begin\) ── \*\/\n([\s\S]*?)\n\/\* ── positions-team\.js \(end\) ── \*\//.exec(HTML);
ok(blk && blk[1] === fs.readFileSync(LIB + 'positions-team.js', 'utf8').replace(/\n+$/, ''), 'the page carries positions-team.js word for word');
ok(HTML.indexOf('<script id="gc-patch-posaccess">') < HTML.indexOf('<script id="gc-patch-posteam">'), 'after the positions core');
ok(!/\b(Wesley|Nick|Glenn|Steven|Malcolm)\b/.test(fs.readFileSync(LIB + 'positions-team.js', 'utf8') + fs.readFileSync(LIB + 'positions-store.js', 'utf8') + fs.readFileSync(LIB + 'seats.js', 'utf8') + fs.readFileSync(FN + '/positions.js', 'utf8')), 'no person named in the new code');

section('B. the preview');
const pvE = T.preview(T.effective({}, 'estimator'));
ok(pvE.tabs.desk.some(x => /Estimate Builder/.test(x)) && pvE.data.every(x => x.value === 'own') && pvE.access.mySCOPE, 'Estimator: his tabs, only his own data', pvE);
ok(pvE.alerts.find(a => a.kind === 'assigned').level === 'text' && pvE.alerts.find(a => a.kind === 'bids').level === 'inapp' && !pvE.alerts.find(a => a.kind === 'bids').mail, 'Estimator: a text for leads assigned to him; no bid-invitation e-mails (owner 12/1)');
ok(pvE.routes.some(r => /never to a PM/.test(r)) && pvE.routes.some(r => /least-busy/.test(r)), 'Estimator: bids routing named, never to a PM');
ok(/6 PM/.test(pvE.quiet) && /9 PM/.test(T.preview(T.effective({}, 'owner')).quiet), 'quiet hours: employees to 6 PM, Owners to 9 PM');
const pvO = T.preview(T.effective({}, 'office'));
ok(pvO.approvals.some(a => /Customer e-mails/.test(a)) && pvO.routes.some(r => /LSA rating/.test(r)) && pvO.data.every(x => x.value === 'all'), 'Office: customer approvals, the LSA To-Do, all data');
ok(T.preview(T.effective({}, 'roofing_manager')).routes.some(r => /suggestion/.test(r)) && T.preview(T.effective({}, 'owner')).routes.some(r => /suggests the Roofing Manager/.test(r)), 'roofing: an Owner suggestion, never automatic');
ok(T.preview(T.effective({}, 'marketing_manager')).access.restricted, 'Marketing Manager: marketing only');
ok(T.preview(T.effective({}, 'pm'), { extras: { add: ['money.margins'] } }).extras.join() === 'money.margins', 'extras show in the preview');
ok(T.preview(T.effective({}, 'bookkeeper')).access.payroll && T.legacyFor(T.effective({}, 'bookkeeper')).payroll, 'Bookkeeper: payroll (the flag)');

section('C. the guards');
const own = { email: 'ann.owner@grayco-cs.com', owner: true, exec: false, caps: CORE.PRESETS.owner.caps };
const exe = { email: 'gm@grayco-cs.com', owner: false, exec: true, caps: CORE.PRESETS.executive.caps.filter(c => c !== 'positions.manage'), grants: { team: true } };
const exeM = Object.assign({}, exe, { caps: exe.caps.concat(['positions.manage']), positionId: 'executive' });
const pm = T.effective({}, 'pm'), pm2 = Object.assign({}, pm, { caps: pm.caps.concat(['money.margins']) });
ok(T.guardEdit(own, pm, pm2) === '', 'an Owner edits a position');
ok(/Only an Owner/.test(T.guardEdit(exe, pm, pm2)), 'an Executive without positions.manage cannot');
ok(T.guardEdit(exeM, pm, pm2) === '', 'with positions.manage he can (powers he has)');
ok(/owner-only/.test(T.guardEdit(exeM, pm, Object.assign({}, pm, { caps: pm.caps.concat(['money.bank']) }))), '… never an owner-only power');
ok(/never/.test(T.guardEdit(own, pm, Object.assign({}, pm, { caps: pm.caps.concat(['secrets.view']) }))), 'never-grantable: not even an Owner');
ok(/Owner/.test(T.guardEdit(exeM, T.effective({}, 'executive'), T.effective({}, 'executive'))), 'the Executive position: Owners only (and nobody edits their own)');
ok(/never edited/.test(T.guardEdit(own, T.effective({}, 'owner'), T.effective({}, 'owner'))), 'the Owner position is never edited');
ok(/Owners only/.test(T.guardAssign(exe, { email: 'x@grayco-cs.com' }, pm, { add: ['money.margins'] })), 'per-person extras: Owners only');
ok(/Only an Owner makes/.test(T.guardAssign(exe, { email: 'x@grayco-cs.com' }, T.effective({}, 'executive'), {})), 'Owner / Executive positions: Owners only');
ok(/Owner changes an Owner/.test(T.guardAssign(exe, { email: 'ben.owner@grayco-cs.com', owner: true }, pm, {})), 'an Executive never changes an Owner');
ok(/own position/.test(T.guardAssign(exe, { email: 'gm@grayco-cs.com' }, pm, {})), 'nobody changes their own position');

section('D. ➕ Add a person');
(async () => {
  let r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Eli Estimator', email: 'eli@grayco-cs.com', cell: '(901) 555-0101', title: '', position: 'estimator', startDate: '2026-12-15', pay: 'salary', extras: { add: ['money.margins'] } });
  const row = TB.gc_staff.find(x => x.email === 'eli@grayco-cs.com');
  ok(r.ok && row && row.profile === 'estimator' && row.role === 'staff' && row.position_id === 'estimator' && eq(row.cap_add, ['money.margins']) && row.start_date === '2026-12-15' && row.pay_kind === 'salary', 'Owner adds an Estimator: gc_staff with the profile, the position, the extra, start date, pay', { r, row });
  const au = AUTHU.find(x => x.email === 'eli@grayco-cs.com');
  ok(au && au.app_metadata && au.app_metadata.must_change_password === true && r.tempPassword && au.password === r.tempPassword && r.tempPassword.length === 16, 'the normal sign-in: temporary password once, "choose your own" at first sign-in');
  ok(r.person && r.person.role === 'Estimator' && r.person.title === 'Estimator' && r.person.payType === 'salary' && r.person.positionId === 'estimator' && r.person.phone === '(901) 555-0101', 'the people-list record for the page', r.person);
  ok(TB.gc_position_audit.some(a => a.action === 'add-person' && a.staff_email === 'eli@grayco-cs.com' && a.actor === 'ann.owner@grayco-cs.com'), 'logged (who, whom, what)');
  ok(CORE.derive(require(LIB + 'access.js').inputOf(row, USERS.concat([r.person]), row.email, {})).preset === 'estimator', 'derive(today\'s fields) of the new person = Estimator (every check treats him so)');
  r = await call('tok-gm', 'POST', { action: 'add-person', name: 'Ed Two', email: 'ed2@grayco-cs.com', position: 'estimator' });
  ok(r._status === 403 && /Team access/.test(r.error) && !TB.gc_staff.some(x => x.email === 'ed2@grayco-cs.com'), 'an Executive without 👥 Team access → refused, nothing written', r);
  TB.gc_staff.find(x => x.email === 'gm@grayco-cs.com').exec_grants = { team: true }; E.forget('gm@grayco-cs.com');
  r = await call('tok-gm', 'POST', { action: 'add-person', name: 'Ed Two', email: 'ed2@grayco-cs.com', position: 'estimator', extras: { add: ['money.margins'] } });
  ok(r._status === 403 && /Owners only/.test(r.error), 'an Executive: no per-person extras', r);
  r = await call('tok-gm', 'POST', { action: 'add-person', name: 'Ed Two', email: 'ed2@grayco-cs.com', position: 'executive' });
  ok(r._status === 403, 'an Executive: never an Owner / Executive position', r);
  r = await call('tok-gm', 'POST', { action: 'add-person', name: 'Ed Two', email: 'ed2@grayco-cs.com', position: 'estimator' });
  const r3 = await call('tok-gm', 'POST', { action: 'add-person', name: 'Ed Three', email: 'ed3@grayco-cs.com', position: 'senior_estimator' });
  ok(r.ok && r3.ok && TB.gc_staff.filter(x => x.profile === 'estimator').length === 3, 'with the switch: a second and a third Estimator — no code change');
  r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Eli Again', email: 'eli@grayco-cs.com', position: 'pm' });
  ok(r._status === 409, 'the same e-mail twice → "already on the team"', r);
  r = await call('tok-pat', 'POST', { action: 'add-person', name: 'X', email: 'x1@grayco-cs.com', position: 'pm' });
  ok(r._status === 403 && !TB.gc_staff.some(x => x.email === 'x1@grayco-cs.com'), 'a PM cannot add people', r);
  r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Gina GM', email: 'gina@grayco-cs.com', position: 'executive', title: 'COO' });
  const gr = TB.gc_staff.find(x => x.email === 'gina@grayco-cs.com');
  ok(r.ok && gr && gr.role === 'admin' && gr.admin_tier === 'executive' && gr.exec_title === 'COO', 'an Owner adds an Executive (never an Owner for a moment)', gr);
  r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Mo Marketing', email: 'mo@example.com', position: 'marketing_manager' });
  const mr = TB.gc_staff.find(x => x.email === 'mo@example.com');
  ok(r.ok && mr.active === false && mr.mkt_active === true && mr.profile === 'marketing', 'Marketing Manager: the restricted shape (never active staff)', mr);
  r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Bo Books', email: 'bo@grayco-cs.com', position: 'bookkeeper' });
  ok(r.ok && TB.gc_staff.find(x => x.email === 'bo@grayco-cs.com').payroll === true && TB.gc_staff.find(x => x.email === 'bo@grayco-cs.com').profile === 'office', 'Bookkeeper: office profile + payroll flag');
  const L = await call('tok-ann.owner', 'GET', null, { action: 'list' });
  ok(L.ok && L.ready && L.positions.find(p => p.id === 'estimator').holders === 2 && L.positions.find(p => p.id === 'senior_estimator').holders === 1 && L.me.owner && L.me.canManage && L.positions.every(p => p.preview && p.preview.alerts.length), 'the list: holders per position, previews, my rights', L.positions && L.positions.map(p => [p.id, p.holders]));
  ok((await call('tok-pat', 'GET', null, { action: 'list' }))._status === 403, 'a PM cannot read it');
  ok((await call('tok-olive', 'GET', null, { action: 'list' })).ok, 'the office can read it');

  /* before docs/positions.sql */
  READY = false; PS.forget();
  r = await call('tok-ann.owner', 'POST', { action: 'add-person', name: 'Paula PM', email: 'paula@grayco-cs.com', position: 'pm', pay: 'hourly' });
  const pr = TB.gc_staff.find(x => x.email === 'paula@grayco-cs.com');
  ok(r.ok && pr && pr.profile === 'pm' && !('position_id' in pr) && /positions\.sql/.test(r.note || ''), 'before docs/positions.sql: still added with today\'s fields, and a note', { r, pr });
  r = await call('tok-ann.owner', 'POST', { action: 'save', id: 'pm', title: 'Project Manager' });
  ok(r._status === 409 && /positions\.sql/.test(r.error), 'saving a position before it → "Run docs/positions.sql first"');
  READY = true; PS.forget();

  section('E. the editor');
  const est = T.effective({}, 'estimator'), alerts = JSON.parse(JSON.stringify(est.alerts));
  alerts.bids = { level: 'text', mail: false }; alerts.assigned = { level: 'push', mail: true };
  r = await call('tok-ann.owner', 'POST', { action: 'save', id: 'estimator', alerts, caps: est.caps });
  const prow = TB.gc_positions.find(x => x.id === 'estimator');
  ok(r.ok && prow && prow.builtin && prow.data.alerts.bids.level === 'text' && eq(prow.data.caps_add, []) && prow.version === 1, 'saved as the built-in\'s diff (version 1)', prow);
  ok(TB.gc_position_audit.some(a => a.action === 'save' && a.position_id === 'estimator' && a.before && a.after), 'logged with before / after');
  PS.forget();
  let W = await NP.world();
  const e1 = W.eff('eli@grayco-cs.com'), p1 = W.eff('pat@grayco-cs.com');
  ok(e1.bids === true && e1.newMine === false && e1.mail.assigned === true, 'notifyprefs: every Estimator now gets bid texts, no assigned text, the assigned e-mail', e1);
  ok(W.eff('ed2@grayco-cs.com').bids === true, '… the second Estimator too (the whole position)');
  ok(p1.newMine === true && !p1.bids, 'a PM is unchanged', p1);
  W = NP.build({ people: { 'eli@grayco-cs.com': { set: ['t:bids'], bids: false, on: true } } }, { users: USERS, staff: TB.gc_staff }, [], PS.byEmail({ users: USERS, staff: TB.gc_staff }, await PS.load({ fresh: true })));
  ok(W.eff('eli@grayco-cs.com').bids === false, 'his own ✗ still wins over the table');
  r = await call('tok-gm', 'POST', { action: 'save', id: 'estimator', alerts: T.alertDefaults('estimator') });
  ok(r._status === 403, 'an Executive without positions.manage cannot edit', r);
  r = await call('tok-ann.owner', 'POST', { action: 'save', id: 'estimator', alerts, version: 0 });
  ok(r._status === 409 && /changed this position/.test(r.error), 'an out-of-date save is refused (someone else changed it)');
  r = await call('tok-ann.owner', 'POST', { action: 'reset', id: 'estimator' });
  PS.forget(); W = await NP.world();
  ok(r.ok && !TB.gc_positions.some(x => x.id === 'estimator') && W.eff('eli@grayco-cs.com').newMine === true && !W.eff('eli@grayco-cs.com').bids, 'Reset to default → today\'s defaults again', { e: W.eff('eli@grayco-cs.com'), rows: TB.gc_positions });
  r = await call('tok-ann.owner', 'POST', { action: 'create', title: 'Service Manager', base: 'pm' });
  const sid = r.position && r.position.id;
  ok(r.ok && /^p_service_manager_/.test(sid) && r.position.base === 'pm' && r.position.custom, 'a custom position (works like PM)', r);
  r = await call('tok-ann.owner', 'POST', { action: 'assign', email: 'paula@grayco-cs.com', position: sid });
  ok(r.ok && TB.gc_staff.find(x => x.email === 'paula@grayco-cs.com').position_id === sid && TB.gc_staff.find(x => x.email === 'paula@grayco-cs.com').profile === 'pm', 'assign it → position_id + today\'s fields (profile pm)', r);
  const sp = T.effective({ custom: { [sid]: TB.gc_positions.find(x => x.id === sid).data } }, sid);
  r = await call('tok-ann.owner', 'POST', { action: 'save', id: sid, caps: sp.caps.concat(['approvals.customer']) });
  PS.forget(); W = await NP.world();
  ok(r.ok && NP.dutyList(W, 'cust', ['olive@grayco-cs.com']).indexOf('paula@grayco-cs.com') > -1 && NP.dutiesOf(W, 'paula@grayco-cs.com').cust === true, 'approvals follow the position: customer approvals added for its holder');
  ok(NP.dutyList(W, 'cust', ['olive@grayco-cs.com']).indexOf('olive@grayco-cs.com') > -1 && NP.dutyList(W, 'cust', ['olive@grayco-cs.com']).length === 2, '… the office keeps hers');
  r = await call('tok-ann.owner', 'POST', { action: 'archive', id: sid, on: true });
  ok(r._status === 409 && /holds/.test(r.error), 'archive refused while someone holds it');
  /* the payroll power → the payroll flag for every holder of an office position */
  r = await call('tok-ann.owner', 'POST', { action: 'assign', email: 'olive@grayco-cs.com', position: 'office' });
  const off = T.effective({}, 'office');
  r = await call('tok-ann.owner', 'POST', { action: 'save', id: 'office', caps: off.caps.concat(['payroll.prepare']) });
  ok(r.ok && r.synced === 1 && TB.gc_staff.find(x => x.email === 'olive@grayco-cs.com').payroll === true, 'the payroll power on Office → the payroll flag for everyone in it (1 updated)', r);
  r = await call('tok-ann.owner', 'POST', { action: 'reset', id: 'office' });
  ok(r.ok && TB.gc_staff.find(x => x.email === 'olive@grayco-cs.com').payroll === false, 'reset → the flag off again');
  r = await call('tok-gm', 'POST', { action: 'assign', email: 'gm@grayco-cs.com', position: 'pm' });
  ok(r._status === 403, 'nobody changes their own position');
  r = await call('tok-gm', 'POST', { action: 'routing', slot: 'bid', mode: 'spread' });
  ok(r._status === 403, 'routing: Owners only');
  const hist = await call('tok-ann.owner', 'GET', null, { action: 'history' });
  ok(hist.ok && hist.audit.length >= 8, 'history lists the changes', hist.audit && hist.audit.length);

  section('F. many people in one position');
  const BIDS = n => Array.from({ length: n }, (_, i) => ({ id: 'old' + i, estimatorEmail: i < 2 ? 'eli@grayco-cs.com' : 'ed2@grayco-cs.com', assignedAt: new Date(Date.now() - 864e5).toISOString() }));
  const ests = [{ name: 'Eli Estimator', email: 'eli@grayco-cs.com' }, { name: 'Ed Two', email: 'ed2@grayco-cs.com' }, { name: 'Ed Three', email: 'ed3@grayco-cs.com' }];
  let pk = SE.bidPick({ email: '', ambiguous: true, candidates: ests }, BIDS(3), 'seat');
  ok(pk && pk.email === 'ed3@grayco-cs.com' && pk.how === 'least-busy', '3 estimators, no seat → the least-busy estimator (not "nobody")', pk);
  pk = SE.bidPick({ email: 'eli@grayco-cs.com', name: 'Eli Estimator', candidates: ests }, BIDS(3), 'seat');
  ok(pk.email === 'eli@grayco-cs.com' && pk.label === 'Senior Estimator', 'a Senior Estimator seat → the seat (as today)');
  pk = SE.bidPick({ email: 'eli@grayco-cs.com', candidates: ests }, BIDS(3), 'spread');
  ok(pk.email === 'ed3@grayco-cs.com', '"spread" → least-busy even with a seat');
  ok(SE.bidPick({ email: '', none: true, candidates: [] }, [], 'seat') === null, 'no estimator at all → nobody (the Owners assign), never a PM');
  ok(SE.bidPick({ email: 'one@grayco-cs.com', name: 'One', candidates: [{ email: 'one@grayco-cs.com' }] }, [], 'spread').email === 'one@grayco-cs.com', 'one estimator → him');
  ok(SE.rolePick('insurance', null, [{ email: 'i1@grayco-cs.com' }], [], 'seat') === null, 'insurance, no seat, "seat" mode → nobody (as today)');
  ok(SE.rolePick('insurance', null, [{ email: 'i2@grayco-cs.com' }, { email: 'i1@grayco-cs.com' }], [{ pmEmail: 'i1@grayco-cs.com', assignedAt: new Date().toISOString() }], 'spread').email === 'i2@grayco-cs.com', '"spread" → the least-busy insurance manager');
  ok(SE.rolePick('roofing', null, [{ email: 'r1@grayco-cs.com' }, { email: 'r2@grayco-cs.com' }], [], 'spread') === null, 'roofing with no seat → nobody even if "spread" is stored (suggested to an Owner, never automatic)');
  ok(!T.ROUTING.roofing.modes.spread, 'roofing offers no "spread" mode');
  ok(SE.rolePick('roofing', { name: 'R', email: 'r@grayco-cs.com', label: 'Senior Roofing PM' }, [], [], 'spread').email === 'r@grayco-cs.com', 'a seat always wins for insurance / roofing');
  /* holders from the store */
  PS.forget(); const st = await PS.load({ fresh: true });
  const hEst = PS.holders(['estimator', 'senior_estimator'], st, { users: USERS, staff: TB.gc_staff }).map(x => x.email).sort();
  ok(eq(hEst, ['ed2@grayco-cs.com', 'ed3@grayco-cs.com', 'eli@grayco-cs.com']), 'the store finds every estimator (position or profile)', hEst);
  /* MYSCOPE: each estimator only his own */
  const idx = MS.index({ users: USERS.concat([{ name: 'Eli Estimator', email: 'eli@grayco-cs.com', role: 'Estimator' }, { name: 'Ed Two', email: 'ed2@grayco-cs.com', role: 'Estimator' }, { name: 'Ed Three', email: 'ed3@grayco-cs.com', role: 'Estimator', title: 'Senior Estimator' }]), staff: TB.gc_staff }, ['ann.owner@grayco-cs.com', 'ben.owner@grayco-cs.com']);
  ok(['eli@grayco-cs.com', 'ed2@grayco-cs.com', 'ed3@grayco-cs.com'].every(e => idx[e] && idx[e].family === 'estimator'), 'MYSCOPE: all three estimators are scoped to their own bids');
  const fw = MS.filterWant(['eli@grayco-cs.com', 'ed2@grayco-cs.com', 'ed3@grayco-cs.com', 'ann.owner@grayco-cs.com'], { mine: ['ed2@grayco-cs.com'] }, idx);
  ok(eq(fw.keep.sort(), ['ann.owner@grayco-cs.com', 'ed2@grayco-cs.com']), 'an alert for Ed Two\'s bid reaches Ed Two (and the Owner) — not the other estimators', fw);
  /* the whole path: bid-inbox routeLead with 3 estimators and no seat */
  const BI = require(FN + '/bid-inbox.js');
  const inbox = [{ id: 'LI-new', title: 'City hall reroof — invitation to bid', type: 'Commercial', leadKind: 'Commercial', status: 'new', source: 'BuildingConnected', receivedAt: new Date().toISOString() }].concat(BIDS(3).map(x => Object.assign({ status: 'imported' }, x)));
  TB.gc_kv = [{ key: 'gc_lead_inbox', value: inbox, updated_at: new Date(Date.now() - 5000).toISOString() }, { key: 'users', value: USERS, updated_at: new Date().toISOString() }, { key: 'gc_lead_inbox_settings', value: {}, updated_at: new Date().toISOString() }];
  try { require(LIB + 'estimator.js')._reset(); } catch (e) {}
  const rl = await BI._lib.routeLead('LI-new');
  const it = (TB.gc_kv.find(x => x.key === 'gc_lead_inbox').value || []).find(x => x.id === 'LI-new');
  const to = it && it.hold && it.hold.email;
  /* LEADSADM (owner 12/9: "All leads go through admin"): the least-busy estimator is only SUGGESTED — never assigned, and never released at
     5 PM (the 5 PM lead-estimator rule needs ONE lead estimator: a seat or the only estimator, never "spread") */
  ok(to === 'ed3@grayco-cs.com' && !it.pm && !it.estimator && !it.estimatorEmail && it.hold.adminOnly === true && !it.hold.autoEst && !it.hold.until, 'bid-inbox: a new bid with 3 estimators and no seat → the least-busy estimator is suggested only (not assigned, no 5 PM release, no PM)', { rl, it });

  /* TERMINATE with 2 PMs on one job: only that one comes off; the job goes on the Owners' To assign list; UNDO gives it back */
  const TM = require(LIB + 'terminate.js');
  E._D.text = async () => ({ sent: 0 });
  USERS.push({ id: 'u-paula', name: 'Paula PM', email: 'paula@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'u-eli', name: 'Eli Estimator', email: 'eli@grayco-cs.com', role: 'Estimator', active: true });
  const now = new Date().toISOString();
  TB.gc_kv.push({ key: 'projects', value: [{ id: 'J1', name: 'Two-PM job', pm: 'Pat Miller, Paula PM', status: 'Active' }, { id: 'J2', name: 'Paula only', pm: 'Paula PM', pmEmail: 'paula@grayco-cs.com', status: 'Active' }], updated_at: now },
    { key: 'leads', value: [{ id: 'L1', name: 'Roof bid', estimator: 'Eli Estimator', coAssignees: [{ name: 'Paula PM', email: 'paula@grayco-cs.com', role: 'roofing' }, { name: 'Pat Miller', email: 'pat@grayco-cs.com' }], stage: 'New' }], updated_at: now },
    { key: 'estimates', value: [], updated_at: now }, { key: 'schedule', value: [], updated_at: now }, { key: 'gc_office_tasks', value: [], updated_at: now }, { key: 'gc_approval_queue', value: [], updated_at: now }, { key: 'gc_owner_assign', value: [], updated_at: now }, { key: 'gc_terminations', value: [], updated_at: now });
  TM._D.inboxCas = async fn => { const row = TB.gc_kv.find(x => x.key === 'gc_lead_inbox'); const nv = fn(JSON.parse(JSON.stringify(row.value))); if (nv !== undefined) row.value = nv; return { ok: true }; };
  const tr = await TM.terminate('ann.owner@grayco-cs.com', 'Paula PM', {});
  const pj = TB.gc_kv.find(x => x.key === 'projects').value, ld = TB.gc_kv.find(x => x.key === 'leads').value, oa = TB.gc_kv.find(x => x.key === 'gc_owner_assign').value;
  const v = x => typeof x === 'string' ? JSON.parse(x) : x;
  const J1 = v(pj).find(x => x.id === 'J1'), J2 = v(pj).find(x => x.id === 'J2'), L1 = v(ld).find(x => x.id === 'L1');
  ok(tr && (tr.ok || tr.handled) && J1.pm === 'Pat Miller' && J2.pm === '', 'TERMINATE with 2 PMs on a job: only the terminated PM comes off; the other PM stays', { tr: tr && (tr.reply || tr.error), J1: J1.pm, J2: J2.pm });
  ok(L1.estimator === 'Eli Estimator' && L1.coAssignees.length === 1 && L1.coAssignees[0].email === 'pat@grayco-cs.com', 'a lead\'s second people: only the terminated one comes off', L1.coAssignees);
  const oaL = v(oa);
  ok(oaL.some(x => x.recId === 'J1') && oaL.some(x => x.recId === 'J2') && oaL.some(x => x.recId === 'L1'), 'every touched item is on the Owners\' 📥 To assign list', oaL.map(x => x.recId));
  const code = tr && tr.code || (oaL[0] || {}).code;
  const un = await TM.undo('ann.owner@grayco-cs.com', code);
  const J1b = v(TB.gc_kv.find(x => x.key === 'projects').value).find(x => x.id === 'J1'), L1b = v(TB.gc_kv.find(x => x.key === 'leads').value).find(x => x.id === 'L1');
  ok(J1b.pm === 'Pat Miller, Paula PM' && L1b.coAssignees.length === 2, 'UNDO gives the shared job and the lead back as they were', { un: un && (un.reply || un.error), pm: J1b.pm, co: L1b.coAssignees });
  section('done');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
