/* lib/mailopen_world.mjs — the made-up world for test_MAILOPEN_fn.mjs and test_MAILOPEN.mjs (patch MAILOPEN): one in-memory database behind the REAL
   functions subportal.js (bid site), bid-hub.js (CRM) and mail-open.js (the page a staff e-mail opens). Every e-mail is kept in MAIL, nothing leaves the
   machine. Made-up people, companies, jobs and questions only. */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're_test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'LEAD_ADMINS', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'PORTAL_AUTO_EMAIL', 'STAFF_EMAILS', 'PORTAL_MAIL_OFF', 'BID_INTENT_SECRET', 'BIDS_URL', 'CRM_URL', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
/* noon in Memphis on a working day, wherever and whenever the test runs */
const REAL = Date.now, BASE = Date.parse('2026-12-28T18:00:00Z'), T0 = REAL(); let SHIFT = 0;
Date.now = () => BASE + (REAL() - T0) + SHIFT;
const D0 = Date; globalThis.Date = class extends D0 { constructor(...a){ if (a.length) super(...a); else super(D0.now()); } }; globalThis.Date.now = D0.now;
export const clock = { forward: ms => { SHIFT += ms; }, back: () => { SHIFT = 0; } };
const now = new Date().toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
export const E = { owner: 'olive@grayco-cs.com', pat: 'pat@grayco-cs.com', eve: 'eve@grayco-cs.com', quinn: 'quinn@grayco-cs.com', sam: 'sam@grayco-cs.com', mia: 'mia@grayco-cs.com', off: 'fern@grayco-cs.com', box: 'office@grayco-cs.com',
  A: 'al@alphadrywall.test', C: 'cy@charliedrywall.test', S: 'sue@sierrasupply.test' };
const P = (id, name, email, role, prof, staff) => ({ u: { id, name, email, role, active: true }, s: { email, role: staff || 'staff', active: true, name, profile: prof || '' } });
const PEOPLE = [P('u1', 'Olive Owner', E.owner, 'Admin', '', 'admin'), P('u2', 'Pat Manager', E.pat, 'Project Manager'), P('u3', 'Eve Estimator', E.eve, 'Estimator', 'estimator'), P('u4', 'Quinn Manager', E.quinn, 'Project Manager'),
  P('u5', 'Sam Super', E.sam, 'Superintendent'), P('u6', 'Mia Market', E.mia, 'Marketing Manager', 'marketing'), P('u7', 'Fern Office', E.off, 'Office Manager', 'office')];
export const KV = {}, T = {}, MAIL = [], OUT = [];
const spRow = (collection, id, data, x) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now }, x || {});
export const sp = (c, id) => { const r = T.sp_rows.find(x => x.key === c + '/' + id); return r && r.data; };
const U = { A: { id: 'u_a', role: 'sub', approved: true, email: E.A, name: 'Al Alpha', company: 'Alpha Drywall LLC', phone: '901-555-0161', trades: ['Drywall'], tradesSought: 'Drywall' },
  C: { id: 'u_c', role: 'sub', approved: true, email: E.C, name: 'Cy Charlie', company: 'Charlie Drywall Inc', phone: '901-555-0163', trades: ['Drywall'] },
  S: { id: 'u_s', role: 'supplier', approved: true, email: E.S, name: 'Sue Sierra', company: 'Sierra Supply Co', phone: '901-555-0165', trades: ['Drywall'] } };
export function reset(){
  Object.keys(KV).forEach(k => delete KV[k]); Object.keys(T).forEach(k => delete T[k]); MAIL.length = 0; OUT.length = 0; clock.back();
  Object.assign(KV, { users: PEOPLE.map(p => ({ ...p.u })), leads: [], vendors: [], gc_job_messages: [], gc_office_tasks: [], gc_automation_pause: { on: false }, gc_notify_told: {}, gc_sub_urgent: { kinds: { qa_answer: true } },   /* the switch "Question answered" ON: the subs get it by e-mail too (off = on the bid site only, as the owner set it) */
   
    projects: [{ id: 'P1', name: 'Foxtrot Demo Clinic', address: '600 Foxtrot Ave, Memphis, TN 38117', client: 'Foxtrot Health LLC', status: 'estimating', pm: 'Pat Manager', createdAt: now, updatedAt: now }] });
  Object.assign(T, { gc_portal_lock: [], gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal: [], gc_portal_code: [], gc_staff: PEOPLE.map(p => ({ ...p.s })), sp_rows: [] });
  Object.values(U).forEach(u => T.sp_rows.push(spRow('users', u.id, { ...u }, { user_id: u.id, email: u.email })));
  const j = (id, x) => T.sp_rows.push(spRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', tradesSought: 'Drywall', bidDueDate: day(6), bidDueTime: '14:00' }, x), { job_id: id }));
  j('J1', { title: 'Foxtrot Demo Clinic interiors', address: '600 Foxtrot Ave, Memphis, TN 38117', ourDue: day(8), questionsDue: day(4), scope: 'Interior build-out.', crmProjectId: 'P1', estimatorId: 'st_eve', wantMaterials: true, materialsOpen: true, estValue: 98765,
    tradeScopes: [{ id: 'ts1', trade: 'Drywall', scope: 'Hang, tape and finish to Level 4.\nCorridor walls to deck, one-hour rated.\nExam rooms: moisture board at wet walls.' }, { id: 'ts2', trade: 'Paint', scope: 'PAINT-SCOPE-ONLY two coats.' }], internalNotes: 'INTERNAL-NOTE-ZZ' });
  j('J2', { title: 'Golf Demo Office', tradeScopes: [] });   /* nobody on it: its alerts go to the office */
  T.sp_rows.push(spRow('invites', 'i1', { id: 'i1', jobId: 'J1', email: E.A }, { job_id: 'J1', email: E.A }), spRow('invites', 'i2', { id: 'i2', jobId: 'J1', email: E.C }, { job_id: 'J1', email: E.C }));
  const papers = [{ id: 'd1', type: 'w9' }, { id: 'd2', type: 'insurance_general', expirationDate: day(200) }, { id: 'd3', type: 'insurance_workers_comp', expirationDate: day(150) }];
  ['u_a', 'u_c'].forEach(id => T.sp_rows.push(spRow('subdocs', id, { items: papers }, { user_id: id })));
  try { mod('subportal')._bidnocust.fresh(); } catch (e) {} try { mod('_lib/mailguard')._reset(); } catch (e) {}
}
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => typeof body === 'string' ? JSON.parse(body || 'null') : body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const val = v => decodeURIComponent(String(v || '')).replace(/^eq\./, ''), inl = v => decodeURIComponent(String(v || '')).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const parse = v => typeof v === 'string' && /^[\[{]/.test(v) ? JSON.parse(v) : v;
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {}, hget = k => typeof hd.get === 'function' ? hd.get(k) || '' : hd[k] || hd[k.toLowerCase()] || '';
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'mail' + MAIL.length }); }
  if (u.host !== 'sb.test') { OUT.push(u.host); return res(404, {}); }
  if (u.pathname === '/auth/v1/user') { const mm = /^Bearer tok:(.+)$/.exec(String(hget('Authorization'))); return mm ? res(200, { id: 'auth-' + mm[1].split('@')[0], email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_guard_kv') return res(404, {});
  if (u.pathname.startsWith('/rest/v1/rpc/')) return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv' || u.pathname === '/rest/v1/gc_lead_inbox_kv') {
    if (m === 'POST') { [].concat(JSON.parse(init.body)).forEach(r => { KV[r.key] = parse(r.value); }); return res(201, []); }
    if (m === 'PATCH') { const k = val(q.get('key')); KV[k] = parse(JSON.parse(init.body).value); return res(200, [{ key: k, value: KV[k], updated_at: now }]); }
    const k = q.get('key') || '', keys = k.startsWith('in.') ? inl(k) : [val(k)];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: JSON.parse(JSON.stringify(KV[x])), updated_at: 'T0' })));
  }
  let mm;
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) return res(200, (JSON.parse(init.body).paths || []).map(p => ({ path: p, signedURL: '/object/sign/' + mm[1] + '/' + p + '?token=signed' })));
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm && T[tm[1]]) {
    const tb = T[tm[1]];
    if (m === 'POST') { const merge = /merge-duplicates/.test(hget('Prefer')) && (q.get('on_conflict') || 'key'); [].concat(JSON.parse(init.body)).forEach(r => { const i = merge && r[merge] !== undefined ? tb.findIndex(x => x[merge] === r[merge]) : -1; if (i >= 0) tb[i] = { ...tb[i], ...r }; else tb.push({ created_at: new Date().toISOString(), ...r }); }); return res(201, JSON.parse(init.body)); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === val(v)); else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k]))); else if (v === 'is.null') rows = rows.filter(r => r[k] == null); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    return res(200, JSON.parse(JSON.stringify(rows)));
  }
  return res(200, []);
};
const JMN = require(path.join(FN, '_lib/jobmsgnotify.js')); const ST = {};
Object.assign(JMN._D, { data: async () => ({ users: KV.users, projects: KV.projects }), away: async () => ({}), quiet: async () => false, push: async e => ({ to: e.slice() }), text: async o => ({ to: o.only.slice() }), stateCas: async f => f(ST) });
export function mod(n){ return require(path.join(FN, n + '.js')); }
export const has = n => fs.existsSync(path.join(FN, n + '.js'));
const SP = mod('subportal'), BH = mod('bid-hub');
let ipN = 0; const ip = () => '10.7.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
/* the bid site, signed in as somebody */
export const site = async (email, action, body) => { const r = await SP.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer tok:' + email, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify({ action, ...(body || {}) }) }); return { code: r.statusCode, j: JSON.parse(r.body) }; };
/* the CRM, signed in as somebody */
export const hub = async (email, body) => { const r = await BH.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok:' + email }, queryStringParameters: {}, body: JSON.stringify(body) }); return { code: r.statusCode, j: JSON.parse(r.body) }; };
/* what the sub does on the bid site */
export const ask = async (who, job, id, body, files) => { const r = await site(who, 'save', { key: 'questions', upsert: [{ id, jobId: job, body, attachments: files || [] }] }); if (r.code !== 200) throw new Error('ask ' + r.code + ' ' + JSON.stringify(r.j)); return r; };
export const save = async (who, key, rec) => { const r = await site(who, 'save', { key, upsert: [rec] }); if (r.code !== 200) throw new Error(key + ' ' + r.code + ' ' + JSON.stringify(r.j)); return r; };
/* the e-mail in somebody's mailbox, and the address behind its button */
export const mailTo = (to, re) => MAIL.filter(m => [].concat(m.to).some(x => x === to) && (!re || re.test(m.subject)));
export const button = (m, label) => { const a = [...String(m.html).matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].find(x => !label || x[2] === label); return a ? a[1].replace(/&amp;/g, '&') : ''; };
/* a phone that opens that address with no sign-in at all (what Netlify does with it) */
export async function open(href, o){
  o = o || {}; const u = new URL(href), f = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
  if (!f || !has(f[1])) return { code: 0, page: '', front: true, u };
  const h = { host: u.host, 'x-nf-client-connection-ip': o.ip || ip(), 'user-agent': 'iPhone', ...(o.headers || {}) };
  const r = await mod(f[1]).handler({ httpMethod: o.method || 'GET', headers: h, queryStringParameters: Object.fromEntries(u.searchParams), body: o.body == null ? null : typeof o.body === 'string' ? o.body : JSON.stringify(o.body) });
  return { code: r.statusCode, page: r.body, h: r.headers || {}, u, j: (() => { try { return JSON.parse(r.body); } catch (e) { return null; } })() };
}
/* the fields the page itself sends with a button */
export const fields = p => { const g = k => { const m = new RegExp('data-' + k + '="([^"]*)"').exec(p); return m ? m[1] : ''; }; return { v: g('v'), n: g('n') }; };
export async function press(href, body, o){ o = o || {}; const g = o.from || await open(href, o), u = new URL(href); return open(u.origin + u.pathname, { ...o, method: 'POST', headers: { 'content-type': 'application/json', origin: u.origin, 'sec-fetch-site': 'same-origin', ...(o.headers || {}) }, body: { t: u.searchParams.get('t'), ...fields(g.page), ...body } }); }
