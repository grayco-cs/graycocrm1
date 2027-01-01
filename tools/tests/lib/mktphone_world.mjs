/* mktphone_world.mjs — the made-up company for the Marketing phone tests (from test_MKTACTIVE's world): the CRM page in a phone browser,
   the real server functions against the same in-memory database. Made-up data only. */
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, ACCOUNTS, cset, cget, cloud, resetCloud } = H;
export { sleep, cset, cget, cloud, ACCOUNTS };
import fs from 'fs';
const require = createRequire(import.meta.url);
export const build = path.resolve(process.argv[2] || '.');

/* ── people ── */
export const MM_EMAIL = 'mm@grayco-cs.com', ADMIN = 'owner@grayco-cs.com';
ACCOUNTS[MM_EMAIL] = { pw: 'Mm-Correct-1', id: 'u-mm', role: 'staff' };
export const EMP_EMAIL = 'mktemp@grayco-cs.com', ADMIN_EMAIL = 'owner@grayco-cs.com';
ACCOUNTS[EMP_EMAIL] = { pw: 'Mk-Correct-1', id: 'u-mke', role: 'staff', name: 'Dana Demo' };   /* an active employee whose position is Marketing Manager */
ACCOUNTS[ADMIN] = { pw: 'Ad-Correct-1', id: 'u-adm', role: 'admin', name: 'Owner One' };
export const STAFF = { [ADMIN]: { email: ADMIN, name: 'Owner One', role: 'admin', active: true, profile: null, mkt_active: false },
  'owner2@grayco-cs.com': { email: 'owner2@grayco-cs.com', name: 'Owner Two', role: 'admin', active: true },
  'office@grayco-cs.com': { email: 'office@grayco-cs.com', name: 'Office', role: 'staff', active: true, profile: 'office', mkt_active: false },
  [EMP_EMAIL]: { email: EMP_EMAIL, name: 'Dana Demo', role: 'staff', active: true, profile: null, mkt_active: false },
  [MM_EMAIL]: { email: MM_EMAIL, name: 'Marty Demo', role: 'staff', active: false, profile: 'marketing', mkt_active: true } };
const emailOfTok = tok => { const m = /^utok-(u-[a-z]+)-/.exec(tok || ''); if (!m) return null; return Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === m[1]) || null; };

/* ── made-up data; these strings must never reach the Marketing Manager ── */
const PII = ['Demo Kline', 'kline@demo.example', '9015550100', '(901) 555-0100', '88 Maple Dr', 'Demo Stone', 'stone@demo.example', '12 Oak St', 'State Farm', 'COST-SECRET', 'MARGIN-SECRET', 'lost@demo.example', 'Demo Lostlead'];
const NOW = Date.now(), iso = d => new Date(NOW - d * 864e5).toISOString();
const RM = new Date(Date.UTC(new Date(NOW).getUTCFullYear(), new Date(NOW).getUTCMonth() - 1, 1)).toISOString().slice(0, 7), inRM = d => RM + '-' + String(d).padStart(2, '0') + 'T15:00:00.000Z';
export function seed0(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Owner One', email: ADMIN, role: 'Admin' }, { id: 'u2', name: 'Office', email: 'office@grayco-cs.com', role: 'Office Admin' }, { id: 'u3', name: 'Marty Demo', email: MM_EMAIL, role: 'Marketing Manager' }, { id: 'u4', name: 'Pat PM', email: 'pm@grayco-cs.com', role: 'Project Manager' }]);
  cset('projects', [
    { id: 'PW', name: 'Demo Kline Water', client: 'Demo Kline', clientEmail: 'kline@demo.example', clientPhone: '9015550100', address: '88 Maple Dr, Germantown, TN 38138', status: 'Completed', type: 'Water mitigation', isInsurance: true, carrier: 'State Farm', completedAt: iso(5), marketingOk: true, pm: 'Pat PM', contract: 18400, costNote: 'COST-SECRET', margin: 'MARGIN-SECRET' },
    { id: 'PR', name: 'Demo Stone Roof', client: 'Demo Stone', clientEmail: 'stone@demo.example', address: '12 Oak St, Bartlett, TN 38135', status: 'Completed', type: 'Roofing', completedAt: iso(8), pm: 'Pat PM', contract: 21700 },
    { id: 'PG1', name: 'Demo G Roof', client: 'Demo G', leadId: 'G1', status: 'Active', type: 'Roofing', contract: 12000, createdAt: inRM(6), pm: 'Pat PM' }]);
  cset('gc_photos', [
    { id: 'w1', jobId: 'PW', ref: 'sb:crm-files/w-before.jpg', tag: 'Before', shared: true, at: iso(20) }, { id: 'w2', jobId: 'PW', ref: 'sb:crm-files/w-private.jpg', tag: 'After', shared: false, at: iso(4) },
    { id: 'w3', jobId: 'PW', ref: 'sb:crm-files/w-sub.jpg', tag: 'After', shared: true, source: 'sub', subId: 'S1', at: iso(3) }, { id: 'w4', jobId: 'PW', ref: 'sb:crm-files/w-after.jpg', tag: 'After', shared: true, at: iso(6) }]);
  cset('leads', [
    { id: 'G1', name: 'Demo G', source: 'Google Ads', attrib: { gclid: 'x', utm_campaign: 'g-roof' }, city: 'Bartlett', type: 'Roofing', stage: 'Won', createdAt: inRM(3) },
    { id: 'G2', name: 'Demo G2', source: 'Google Ads', attrib: { gclid: 'x', utm_campaign: 'g-roof' }, city: 'Memphis', type: 'Roofing', stage: 'Contacted', createdAt: inRM(9) },
    { id: 'F1', name: 'Demo F1', source: 'Facebook', attrib: { utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'fb-water' }, city: 'Cordova', type: 'Water damage', stage: 'Lost', createdAt: inRM(5) },
    { id: 'WB1', name: 'Demo Lostlead', email: 'lost@demo.example', city: 'Bartlett', type: 'Roofing', stage: 'Lost', lostAt: iso(45), createdAt: iso(80) }]);
  cset('customers', [{ id: 'C900', name: 'Demo Custview Person', email: 'custview@demo.example', phone: '9015550199' }]);
  cset('gc_approval_queue', JSON.stringify([{ id: 'TY1', kind: 'thank_you', jobId: 'PW', status: 'sent', sentAt: iso(4), createdAt: iso(5), to: 'kline@demo.example', title: 'Thank-you' }]));
  cset('gc_office_tasks', JSON.stringify([]));
  cset('gc_company_address', { current: '4014 Broadway Rd, Bartlett, TN 38135' });
  cset('gc_mkt_admin', { mm: { soldValues: true, approvesStage2: true } });
  cset('gc_mkt_v1', { cfg: { main: { id: 'main', at: iso(1), apprStage: { stage: 2, since: iso(3) } } },
    reviews: { rv1: { id: 'rv1', source: 'google', author: 'Demo K.', rating: 5, text: 'Great water cleanup', date: iso(3).slice(0, 10), at: iso(3) }, rs1: { id: 'rs1', source: 'google', author: 'A B', rating: 5, date: inRM(4).slice(0, 10), at: iso(30) } },
    posts: { pp1: { id: 'pp1', title: 'Tip', status: 'posted', postedAt: inRM(2), at: iso(30) } },
    spend: { s1: { id: 's1', month: RM, date: RM + '-01', channel: 'Google Ads', amount: 300, at: iso(30) }, s2: { id: 's2', month: RM, date: RM + '-01', channel: 'Facebook/Instagram Ads', amount: 150, at: iso(30) } } });
}

/* ── the functions, in this process, against the same database ── */
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', SITE_ORIGIN: 'https://app.local', RESEND_API_KEY: 're_test', MKT2_SECRET: 'a-long-test-secret-123456', OWNER_EMAILS: ADMIN + ',owner2@grayco-cs.com' });
['ANTHROPIC_API_KEY', 'STAFF_EMAILS', 'GOOGLE_SA_EMAIL', 'GOOGLE_SA_KEY'].forEach(k => delete process.env[k]);
export const inbox = new Map([['probe', { key: 'probe', value: 1, updated_at: new Date().toISOString() }]]);
export const mails = [];
function J(st, body){ return { ok: st >= 200 && st < 300, status: st, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(4), headers: { get: () => 'application/json' } }; }
function keysOf(q){ if (q.startsWith('eq.')) return [decodeURIComponent(q.slice(3))]; if (q.startsWith('in.(')) return q.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return null; }
let tick = 0; const stampI = () => new Date(Date.now() + (++tick)).toISOString();
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  let body = null; try { body = typeof init.body === 'string' && /^[\[{]/.test(init.body) ? JSON.parse(init.body) : init.body; } catch (e) { body = init.body; }
  if (u.host === 'api.resend.com') { mails.push(body); return J(200, { id: 'm' + mails.length }); }
  if (u.host !== 'fn.sb.test') return J(404, { error: 'offline' });
  if (u.pathname === '/auth/v1/user') { const e = emailOfTok(String(hd.Authorization || hd.authorization || '').replace('Bearer ', '')); return e ? J(200, { id: ACCOUNTS[e].id, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3), role = (u.searchParams.get('role') || '').slice(3); let rows = e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF); if (role) rows = rows.filter(r => r.role === role); return J(200, rows.map(r => Object.assign({}, r))); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return J(200, { signedURL: '/object/sign/' + u.pathname.split('/sign/')[1] + '?token=t' });
  if (u.pathname.startsWith('/storage/v1/')) return J(200, { Key: 'ok' });
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); const rows = (ks || [...cloud.keys()]).map(k => cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })); return J(200, rows); }
    if (m === 'PATCH') { const k = (keysOf(u.searchParams.get('key') || '') || [])[0], at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''), cur = cloud.get(k); if (!cur || (at && cur.updated_at !== at)) return J(200, []); let v = body.value; if (typeof v === 'string' && /^[\[{]/.test(v) && !['gc_office_tasks', 'gc_approval_queue'].includes(k)) { try { v = JSON.parse(v); } catch (e) {} } cset(k, v); cloud.get(k).updated_at = body.updated_at && body.updated_at !== at ? body.updated_at : stampI(); return J(200, [{ key: k, updated_at: cloud.get(k).updated_at }]); }
    if (m === 'POST' || m === 'PATCH') { const rows = Array.isArray(body) ? body : [body]; rows.forEach(b => { let v = b.value; if (typeof v === 'string' && /^[\[{]/.test(v) && !['gc_office_tasks', 'gc_approval_queue'].includes(b.key)) { try { v = JSON.parse(v); } catch (e) {} } cset(b.key || (u.searchParams.get('key') || '').slice(3), v); }); return J(m === 'POST' ? 201 : 200, []); }
    if (m === 'DELETE') return J(204, []);
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv' || u.pathname === '/rest/v1/gc_social_tokens') {
    if (m === 'GET') { const ks = keysOf(u.searchParams.get('key') || ''); return J(200, (ks || [...inbox.keys()]).map(k => inbox.get(k)).filter(Boolean)); }
    const k0 = (keysOf(u.searchParams.get('key') || '') || [])[0];
    if (m === 'PATCH') { const at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''), cur = inbox.get(k0); if (!cur || (at && cur.updated_at !== at)) return J(200, []); inbox.set(k0, { key: k0, value: body.value, updated_at: stampI() }); return J(200, [inbox.get(k0)]); }
    const b = Array.isArray(body) ? body[0] : body; if (b && b.key) inbox.set(b.key, { key: b.key, value: b.value, updated_at: stampI() }); return J(201, b ? [inbox.get(b.key)] : []);
  }
  if (u.pathname === '/rest/v1/gc_news_suppress') return J(200, []);
  return J(m === 'GET' ? 200 : 201, []);
};
const F = path.join(build, 'netlify/functions'), LIVE = {};
['soc', 'mkt', 'mkt2', 'referral', 'portal', 'staff-admin', 'x10', 'comms', 'bid-inbox', 'website-intake', 'plan-nightly', 'cust-care', 'portal-extra', 'social-post', 'send-email', 'mkt-report', 'review-queue', 'mkt-public', 'ai-assist', 'integrations', 'lead-source', 'mail-center', 'texts', 'photo-tag', 'automation-pause', 'storage-usage', 'crm-health', 'mkt-feat', 'mkt-connect', 'site-edit'].forEach(n => { try { LIVE[n] = require(F + '/' + n + '.js'); } catch (e) { if (!/Cannot find module/.test(String(e))) console.log('  (not loadable: ' + n + ': ' + String(e).slice(0, 80) + ')'); } });
const MF = require(F + '/_lib/mktfeat.js'), WB = require(F + '/_lib/winback.js');
export const seen = [], calls = [];
async function fnRoute(c, who){
  await c.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname.startsWith('/.netlify/functions/'); }, async r => {
    const req = r.request(), u = new URL(req.url()), name = u.pathname.split('/').pop(), h = req.headers();
    const mod = LIVE[name]; let op = ''; try { const b = JSON.parse(req.postData() || '{}'); op = b.op || b.action || ''; if (b.action && b.op) op = b.action + '.' + b.op; } catch (e) {}
    if (!mod) { calls.push({ who, name, op, status: 'nofn', t: Date.now() }); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    const ev = { httpMethod: req.method(), path: u.pathname, headers: Object.assign({ origin: 'https://app.local' }, h), queryStringParameters: Object.fromEntries(u.searchParams), body: req.postData() || '' };
    let res; try { res = await mod.handler(ev); } catch (e) { res = { statusCode: 500, body: JSON.stringify({ error: 'THROW ' + String(e && e.message) }) }; }
    res = res || { statusCode: 500, body: '{"error":"no response"}' };
    const bodyTxt = res.isBase64Encoded ? '' : String(res.body || '');
    calls.push({ who, name, op, status: res.statusCode, t: Date.now() });
    if (/utok-u-mm-/.test(h.authorization || '')) seen.push({ where: 'fn:' + name + ':' + op, status: res.statusCode, body: bodyTxt });
    return r.fulfill({ status: res.statusCode || 200, headers: Object.assign({ 'content-type': 'application/json' }, res.headers || {}), body: bodyTxt });
  });
}
const MM_KEYS = ['users', 'gc_company_address', 'gc_epoch', 'gc_mkt_admin', 'gc_automation_pause', 'customers'];   /* MMCUST (owner 11/10): customers too */   /* docs/marketing-role.sql (users: until MKTFIX6 drops it) */
async function dbRoutes(c, isMM){
  await c.ctx.route(u => /supabase\.co$/.test(new URL(u).host), async r => {
    const req = r.request(), u = new URL(req.url()), a = req.headers()['authorization'] || '', e = emailOfTok(a.replace(/^Bearer /, ''));
    const Jr = (st, b) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname.startsWith('/auth/')) return r.fallback();
    if (u.pathname === '/rest/v1/gc_staff') return Jr(200, e && STAFF[e] ? [STAFF[e]] : e ? [{ email: e, role: ACCOUNTS[e].role, active: true, name: '' }] : []);
    if (!isMM || !/utok-u-mm-/.test(a)) return r.fallback();
    /* the database answers him like docs/marketing-role.sql: four keys to read, nothing to write */
    let out;
    if (u.pathname === '/rest/v1/gc_kv' && req.method() === 'GET') { const ks = keysOf(u.searchParams.get('key') || '') || [...cloud.keys()]; out = ks.filter(k => MM_KEYS.includes(k)).map(k => cloud.get(k)).filter(Boolean).map(x => ({ key: x.key, value: x.value, updated_at: x.updated_at })); }
    else if (req.method() === 'GET' || req.method() === 'HEAD') out = [];
    else return Jr(403, { code: '42501', message: 'new row violates row-level security policy' });
    seen.push({ where: 'db:' + u.pathname, status: 200, body: JSON.stringify(out) });
    return Jr(200, out);
  });
}

/* the phone's own day: jobs going on, photos, posts in every state, a review without an answer, a to-do due today, leads */
export const day = d => new Date(Date.now() - d * 864e5).toISOString();
const ctDay = d => { const x = new Date(Date.now() - d * 864e5); return x.toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); };
export function seed(o = {}){
  seed0(); const P = cget('projects'), U = cget('users');
  U.push({ id: 'u5', name: 'Dana Demo', email: EMP_EMAIL, role: 'Marketing Manager', active: true }); cset('users', U);
  P.forEach(p => { if (p.id === 'PW') p.mktPhotoOk = true; });
  P.push({ id: 'A1', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN 38135', status: 'active', type: 'Remodel', pm: 'Pat PM', contract: 54321, percentComplete: 90, jobStage: 'punch', notes: 'Cabinets go in Friday, balance $54,321' },
    { id: 'A2', mktPhotoOk: true, name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN 38104', status: 'In Progress', type: 'Roofing', pm: 'Pat PM', contract: 65432 },
    { id: 'A3', name: 'Demo Fir Deck', client: 'Demo Fir', address: '300 Demo Fir Rd, Cordova, TN 38016', status: 'approved', type: 'Deck', pm: 'Pat PM' },
    { id: 'A4', name: 'Demo Birch Bathroom', client: 'Demo Birch', address: '400 Demo Birch Ln, Germantown, TN 38138', status: 'active', type: 'Bathroom remodel', pm: 'Pat PM', contract: 22222 },
    { id: 'B1', name: 'Demo Bidding Tower', address: '1 Bid Way', status: 'bidding' }, { id: 'B2', name: 'Demo Lost Tower', address: '2 Lost Way', status: 'lost' });
  cset('projects', P);
  const G = cget('gc_photos'), n = o.photos || 26; for (let i = 0; i < n; i++) G.push({ id: 'e' + i, jobId: i % 5 === 4 ? 'A4' : 'A2', ref: 'sb:crm-files/elm' + i + '.jpg', tag: i % 2 ? 'After' : 'Before', at: day(3 + i * .7), by: 'Pat PM', shared: true }); cset('gc_photos', G);
  const D = cget('gc_mkt_v1'); D.posts = Object.assign({}, D.posts, o.posts === null ? {} : {
    p_back: { id: 'p_back', title: 'Elm roof, new shingles', caption: 'A fresh roof before the storm season. Call us for a free inspection.', networks: ['facebook', 'gbp'], status: 'rejected', reason: 'Please use the picture from the street', photoRef: 'sb:crm-files/elm1.jpg', jobId: 'A2', createdAt: day(2), at: day(1) },
    p_nopic: { id: 'p_nopic', title: 'Storm tips', caption: 'Three things to look at after a storm.', networks: ['facebook'], status: 'draft', photoRef: '', createdAt: day(2), at: day(2) },
    p_wait: { id: 'p_wait', title: 'Birch bathroom, finished', caption: 'New tile, new light.', networks: ['facebook', 'instagram'], status: 'waiting', photoRef: 'sb:crm-files/elm4.jpg', jobId: 'A4', scheduleAt: day(-1), createdAt: day(1), at: day(1) },
    p_sched: { id: 'p_sched', title: 'Team photo', caption: 'Meet the crew.', networks: ['facebook'], status: 'approved', photoRef: 'sb:crm-files/elm3.jpg', scheduleAt: day(-2), createdAt: day(3), at: day(1) } });
  D.reviews.rv2 = { id: 'rv2', source: 'google', author: 'Demo P.', rating: 4, text: 'Nice crew, on time every day.', date: ctDay(1), at: day(1) };
  Object.assign(D.reviews.rv1, { replyStatus: 'posted', reply: 'Thank you!' }); Object.assign(D.reviews.rs1, { replyStatus: 'posted', reply: 'Thanks!' });
  cset('gc_mkt_v1', D);
  cset('gc_office_tasks', JSON.stringify(o.tasks === null ? [] : [{ id: 'T1', label: 'Post the Germantown before and after', due: ctDay(0), addedBy: 'Owner One', addedByEmail: ADMIN, addedAt: day(1), updatedAt: day(1), done: false, kind: 'assigned', assignees: [MM_EMAIL, EMP_EMAIL], assignee: 'Marty Demo', forMarketing: true, source: 'marketing' }]));
}
/* Google leads: made-up callers; hours = how long ago Google sent it (Google wants the answer within 48 h) */
export function seedLeads(o = {}){
  const L = (id, name, ph, hours, job, city, x) => ({ id, title: 'Google LSA call', source: 'Google LSA', status: 'new', address: '77 Secret Ln, ' + city + ', TN 38134', contact: { name, phone: '(901) 555-' + ph, email: name.split(' ')[0].toLowerCase() + '@demo.example' }, receivedAt: day(hours / 24), notes: x && x.notes || [], pm: x && x.pm || '', pmEmail: '',
    leadExtra: Object.assign({ leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: day(hours / 24), receivedAt: day(hours / 24), lsaJob: job, lsaLink: 'https://ads.google.com/localservices/leads/demo-' + id }, x && x.e || {}) });
  const l = o.none ? [] : [L('LI-1', 'Demo Ada', '0171', 5, 'Water damage', 'Bartlett', { e: { callRecs: [{ rsid: 'RE' + 'a'.repeat(32), kind: 'call', dur: 60 }], callTranscript: { summary: 'Asks for help with a wet kitchen floor.', text: 'SECRET-WORDS' } } }), L('LI-2', 'Demo Ben', '0172', 41, 'Roof repair', 'Memphis', { pm: 'Pat PM', notes: ['[12/27 Pat PM] wants a small roof patch, about $1,250'] }), L('LI-3', 'Demo Cy', '0173', 20, 'Deck', 'Cordova'), L('LI-4', 'Demo Di', '0174', 30, 'Bathroom', 'Arlington', { e: { lsaCheck: 'good', lsaDecidedBy: 'Pat PM' } })];
  inbox.set('gc_lead_inbox', { key: 'gc_lead_inbox', value: l, updated_at: new Date().toISOString() }); cset('gc_lead_inbox', l);
}
export const PICFILES = fs.readdirSync(path.join(build, 'img')).filter(f => /\.jpe?g$/i.test(f)).slice(0, 3).map(f => path.join(build, 'img', f));
const PICS = ['img', 'website', 'training'].flatMap(d => { try { return fs.readdirSync(path.join(build, d)).filter(f => /\.jpe?g$/i.test(f)).map(f => path.join(build, d, f)); } catch (e) { return []; } });
export const pics = process.env.GC_PICS ? process.env.GC_PICS.split(',') : PICS;
export async function launch(email, opt = {}){
  let c, tries = 0;
  for (;;) { try { c = await computer(email.split('@')[0] + (opt.tag || ''), Object.assign({ build, mobile: true }, opt)); break; } catch (e) { if (++tries > 4) throw e; await sleep(5000); } }
  await fnRoute(c, email === MM_EMAIL ? 'mm' : email === EMP_EMAIL ? 'emp' : 'admin'); await dbRoutes(c, email === MM_EMAIL);
  await c.ctx.route(u => /\/storage\/v1\/object\/(sign|authenticated)\//.test(new URL(u).pathname), r => { const u = new URL(r.request().url()).pathname, n = [...u.replace(/\?.*/, '')].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 9973, 7); if (r.request().method() === 'POST') return r.fallback();
    if (pics.length && opt.real) return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(pics[n % pics.length]) });
    return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(' + n % 360 + ',35%,72%)"/><path d="M120 480V280L400 120l280 160v200z" fill="hsl(' + n % 360 + ',30%,45%)"/></svg>' }); });
  await signIn(c, email, 14000);
  return c;
}
export async function until(fn, ms = 30000){ const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; }
