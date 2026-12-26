/* made-up world for test_MAILFILE_fn / test_MYEMAIL_fn / test_MYEMAIL_ui: the database, Google (each token opens ONE mailbox, as the real
   one does), Resend. Invented people, jobs and mail only; nothing leaves this machine: an address that is not listed here is refused. */
import crypto from 'crypto';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
export const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FN = path.join(ROOT, 'netlify/functions');
export const DOM = '@grayco-cs.com';
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
export const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
export function google(on){ if (on) Object.assign(process.env, { GOOGLE_SA_EMAIL: 'crm-test@sample-project.iam.gserviceaccount.com', GOOGLE_SA_KEY: PEM }); else { delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_KEY; } }
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're_test', GMAIL_DOMAIN: 'grayco-cs.com' });
['APPRSEND_OFF', 'OWNER_EMAILS', 'LEAD_ADMINS', 'STAFF_EMAILS', 'MAIL_LOG_CRM'].forEach(k => delete process.env[k]);
google(true);

export const W = { T: { gc_kv: {}, gc_lead_inbox_kv: {} }, FILES: {}, BOX: {}, SENT: [], RESEND: [], OUT: [], TOK: [], READ: [], sendScope: true, sendFail: '', staffDown: false, usersDown: false, writes: 0 };
export const STAFF = [
  { email: 'pat.pm' + DOM, name: 'Pat Miller', role: 'staff', profile: 'pm', active: true },
  { email: 'ann.apm' + DOM, name: 'Ann Apple', role: 'staff', profile: 'apm', active: true },
  { email: 'sam.super' + DOM, name: 'Sam Stone', role: 'staff', profile: 'super', active: true },
  { email: 'ada.admin' + DOM, name: 'Ada Lane', role: 'admin', active: true },
  { email: 'gone.guy' + DOM, name: 'Gone Guy', role: 'staff', active: false },
  { email: 'left.lee' + DOM, name: 'Left Lee', role: 'staff', active: true },
  { email: 'home.hal@mail.test', name: 'Home Hal', role: 'staff', active: true }];
export function kv(k, v){ if (v === undefined) { const r = W.T.gc_kv[k]; return r ? (typeof r.value === 'string' ? JSON.parse(r.value) : r.value) : null; } W.T.gc_kv[k] = { value: JSON.stringify(v), updated_at: stamp() }; }
export function svc(k, v){ if (v === undefined) { const r = W.T.gc_lead_inbox_kv[k]; return r ? r.value : null; } W.T.gc_lead_inbox_kv[k] = { value: v, updated_at: stamp() }; }
let tick = 0; function stamp(){ tick++; return new Date(Date.UTC(2026, 0, 1) + tick * 1000).toISOString().replace(/Z$/, '000+00:00'); }
export function seed(){
  W.T.gc_kv = {}; W.T.gc_lead_inbox_kv = {}; W.FILES = {}; W.BOX = {}; W.SENT = []; W.RESEND = []; W.OUT = []; W.TOK = []; W.READ = []; W.sendScope = true; W.sendFail = ''; W.staffDown = false;
  kv('users', STAFF.map((u, i) => ({ id: 'u' + i, name: u.name, email: u.email, role: { pm: 'Project Manager', apm: 'Assistant PM', super: 'Superintendent' }[u.profile] || (u.role === 'admin' ? 'Admin' : 'Laborer'), active: u.email !== 'left.lee' + DOM, status: u.email === 'left.lee' + DOM ? 'Terminated' : '' })));
  kv('projects', [{ id: 'P1', name: 'Oak Kitchen', client: 'Jo Reed', email: 'jo@reed.test', po: 'S251', pm: 'Pat Miller', status: 'Active' }, { id: 'P2', name: 'Elm Roof', client: 'Al Dunn', email: 'al@dunn.test', superName: 'Sam Stone', superEmail: 'sam.super' + DOM, status: 'Active' },
    { id: 'PD', name: 'Old deleted', deleted: true }, { id: 'PA', name: 'Old archived', status: 'Archived' }, { id: 'PX', name: 'In the deleted list' }]);
  kv('gc_deleted_projects', [{ id: 'PX' }]); kv('customers', []); kv('leads', []); kv('gc_automation_pause', { on: false });
}
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
/* put a made-up e-mail in a mailbox */
export function mail(box, o){
  box = box.indexOf('@') > 0 ? box : box + DOM; W.BOX[box] = W.BOX[box] || [];
  const id = o.id || 'g' + (W.BOX[box].length + 1) + '_' + box.split('@')[0].replace(/\W/g, ''), headers = Object.assign({ From: o.from, To: o.to || box, Subject: o.subject, 'Message-ID': o.mid || '<' + id + '@mail.test>' }, o.cc ? { Cc: o.cc } : {}, o.headers || {});
  const parts = [{ mimeType: 'text/plain', body: { data: b64u(o.text || 'Hello there') } }].concat(o.html ? [{ mimeType: 'text/html', body: { data: b64u(o.html) } }] : [], (o.files || []).map((f, i) => ({ filename: f.name, mimeType: f.type, body: { size: f.bytes.length, attachmentId: id + '_a' + i }, _bytes: f.bytes })));
  const m = { id, threadId: o.thread || 't_' + id, labelIds: o.labels || (o.out ? ['SENT'] : ['INBOX']), snippet: (o.text || 'Hello there').slice(0, 80), internalDate: String(Date.parse(o.at)), payload: { mimeType: 'multipart/mixed', headers: Object.keys(headers).map(k => ({ name: k, value: headers[k] })), parts } };
  W.BOX[box].push(m); return m;
}
const R = (b, st, h) => new Response(typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b), { status: st || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}) });
const strip = m => JSON.parse(JSON.stringify(m, (k, v) => k === '_bytes' ? undefined : v));
export async function fakeFetch(u, o){
  u = String(u && u.url || u); o = o || {}; const x = new URL(u), meth = String(o.method || 'GET').toUpperCase(), H = o.headers || {}, auth = String(H.Authorization || H.authorization || '');
  if (x.host === 'sb.test') {
    if (x.pathname === '/auth/v1/user') { const e = /^Bearer tok-(.+)$/.exec(auth); return e ? R({ id: 'x', email: e[1].indexOf('@') > 0 ? e[1] : e[1] + DOM }) : R({}, 401); }
    if (x.pathname.startsWith('/storage/v1/object/crm-files/')) { if (meth === 'GET') { const f = W.FILES[x.pathname.split('/').pop()]; return f ? R(f) : R({}, 404); } W.FILES[x.pathname.split('/').pop()] = Buffer.from(o.body || ''); return R({}); }
    const t = x.pathname.split('/').pop();
    if (t === 'gc_staff') { if (W.staffDown) return R({}, 500); const e = /^eq\.(.+)$/.exec(x.searchParams.get('email') || ''); return R(STAFF.filter(s => !e || s.email === e[1])); }
    if (t === 'gc_admin_kv') W.T.gc_admin_kv = W.T.gc_admin_kv || {};
    const T = W.T[t]; if (!T) return R({ code: 'PGRST205', message: 'does not exist' }, 404);
    const key = x.searchParams.get('key') || '', one = /^eq\.([\s\S]+)$/.exec(key), many = /^in\.\((.*)\)$/.exec(key);
    if (meth === 'GET') { const ks = one ? [one[1]] : many ? many[1].split(',').map(k => k.replace(/"/g, '')) : x.searchParams.get('limit') === '1' ? Object.keys(T).slice(0, 1) : /^like\./.test(key) ? Object.keys(T).filter(k => k.startsWith(key.slice(5).replace(/[*%].*$/, ''))) : Object.keys(T); return R(ks.filter(k => T[k]).map(k => ({ key: k, value: T[k].value, updated_at: T[k].updated_at }))); }
    W.writes++; const b = JSON.parse(o.body), up = /merge-duplicates/.test(String(H.Prefer || ''));
    if (meth === 'POST') { const l = Array.isArray(b) ? b : [b]; for (const r of l) { if (T[r.key] && !up) return R({ code: '23505' }, 409); T[r.key] = { value: r.value, updated_at: r.updated_at || stamp() }; } return R(l, 201); }
    if (meth === 'PATCH') { const k = one[1], at = /^eq\.(.+)$/.exec(x.searchParams.get('updated_at') || ''); if (!T[k] || (at && T[k].updated_at !== at[1])) return R([]); T[k] = { value: b.value, updated_at: b.updated_at || stamp() }; return R([{ key: k, value: T[k].value, updated_at: T[k].updated_at }]); }
    return R({}, 405);
  }
  if (x.host === 'oauth2.googleapis.com') {
    /* a person's own Connect Google (patch MKTCONNECT): W.OAUTH = { who, scope, dead } is what he picked at Google */
    { const b = new URLSearchParams(o.body), g = b.get('grant_type'), a = W.OAUTH || {}; if (g === 'authorization_code' || g === 'refresh_token') { W.TOK.push({ own: g }); if (a.dead) return R({ error: 'invalid_grant' }, 400); const sc = a.scope || 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send', who = g === 'refresh_token' ? b.get('refresh_token').replace(/^rt-/, '') : a.who; return R({ access_token: who + '|OWN ' + sc, refresh_token: g === 'refresh_token' ? undefined : 'rt-' + who, expires_in: 3600, scope: sc, id_token: 'h.' + b64u(JSON.stringify({ email: who, email_verified: true })) + '.s' }); } }
    const j = JSON.parse(Buffer.from(new URLSearchParams(o.body).get('assertion').split('.')[1], 'base64').toString()); W.TOK.push({ sub: j.sub, scope: j.scope });
    if (/gmail\.send/.test(j.scope) && !W.sendScope) return R({ error: 'unauthorized_client' }, 401);
    return R({ access_token: j.sub + '|' + j.scope, expires_in: 3600 });
  }
  if (x.host === 'gmail.googleapis.com') {
    const [box, scope] = auth.replace(/^Bearer /, '').split('|'), p = x.pathname.replace('/gmail/v1/users/me', ''), L = W.BOX[box] || [];
    if (p === '/messages/send') { if (!/gmail\.send/.test(scope)) return R({}, 403); if (W.sendFail === 'net') throw new Error('socket hang up'); if (W.sendFail) return R({}, +W.sendFail); const b = JSON.parse(o.body); W.SENT.push({ box, threadId: b.threadId, raw: Buffer.from(b.raw, 'base64').toString() }); return R({ id: 'sent' + W.SENT.length, threadId: b.threadId || 'tnew' }); }
    if (W.gmailOff && /^OWN/.test(scope)) return R({ error: { code: 403, message: 'Gmail API has not been used in project 1 before or it is disabled.' } }, 403);
    if (/gmail\.send/.test(scope) && !/gmail\.readonly/.test(scope)) return R({}, 403);
    if (p === '/profile') return R({ historyId: '100' }); if (p === '/history') return R({ historyId: '101', history: L.map(m => ({ messagesAdded: [{ message: { id: m.id } }] })) });
    if (p === '/messages') { W.READ.push({ box, list: x.searchParams.get('q') }); return R({ messages: L.slice().reverse().map(m => ({ id: m.id })) }); }
    let m = /^\/messages\/([^/]+)\/attachments\/(.+)$/.exec(p); if (m) { const g = L.find(y => y.id === m[1]), a = g && g.payload.parts.find(q => q.body.attachmentId === decodeURIComponent(m[2])); return a ? R({ data: b64u(a._bytes) }) : R({}, 404); }
    m = /^\/messages\/([^/]+)$/.exec(p); if (m) { W.READ.push({ box, id: m[1] }); const g = L.find(y => y.id === decodeURIComponent(m[1])); return g ? R(strip(g)) : R({ error: { message: 'Not found' } }, 404); }
    m = /^\/threads\/([^/]+)$/.exec(p); if (m) { W.READ.push({ box, thread: m[1] }); const g = L.filter(y => y.threadId === decodeURIComponent(m[1])); return g.length ? R({ messages: g.map(strip) }) : R({ error: { message: 'Not found' } }, 404); }
    return R({}, 404);
  }
  if (x.host === 'api.resend.com') { W.RESEND.push(JSON.parse(o.body || 'null')); return R({ id: 're' + W.RESEND.length }); }
  W.OUT.push(u); return R({ error: 'not in the made-up world' }, 599);
}
globalThis.fetch = fakeFetch;
export function tests(name){
  const L = []; return { ok: (n, c, i) => { L.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (c || i === undefined ? '' : '  ' + String(JSON.stringify(i)).slice(0, 500))); }, end: () => { const bad = L.filter(v => !v).length; console.log(name + ': ' + (L.length - bad) + ' passed, ' + bad + ' failed'); process.exitCode = bad ? 1 : 0; } };
}
