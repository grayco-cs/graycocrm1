// wholepath_world.mjs — the made-up world for test_WHOLEPATH_A … D (owner 12/24: "run all tests … make sure all of this works … work together").
// ONE database for everything: the CRM page (harness_demo.mjs) and the REAL netlify functions (the customer portal, the bid site, texts, mail, claims) read
// and write the same rows. Every text and e-mail is caught in SENT and never leaves this computer. Made-up people only.
//   The clock says Tuesday 5 January 2027, 10 AM in Memphis (after the start on 4 January, and after data-entry mode ends by itself).
//   save(name) / load(name): the world after a part, so the next part goes on where the last one stopped (GC_WHOLE_DIR).
import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), SHOTS = process.argv[3] || process.env.GC_SHOTS || '', DIR = process.env.GC_WHOLE_DIR || path.join(process.env.TMPDIR || '/tmp', 'wholepath');
fs.mkdirSync(DIR, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

/* a busy computer is slow, not broken: every wait grows with the load */
export const SLOW = Math.min(4, Math.max(1, os.loadavg()[0] / 10));
/* ── the clock: here and in every page the same made-up day ── */
const T0 = Date.parse(process.env.GC_WHOLE_NOW || '2027-01-05T16:00:00Z'), RD = Date; let OFF = T0 - RD.now();
export const laterBy = ms => { OFF += ms; };                /* time goes on (between two people, never while a page is open) */
function shim(RD, now){ function SD(...a){ if (!new.target) return new RD(now()).toString(); return a.length ? new RD(...a) : new RD(now()); } SD.prototype = RD.prototype; SD.now = now; SD.parse = RD.parse; SD.UTC = RD.UTC; return SD; }
globalThis.Date = shim(RD, () => RD.now() + OFF);
const CLOCK = () => `(() => { const RD = Date, OFF = ${OFF}, now = () => RD.now() + OFF; ${shim.toString()} window.Date = shim(RD, now); })();`;

export const H = await import(pathToFileURL(path.join(BUILD, 'tools/tests/lib/wN/harness_demo.mjs')).href);
const B = await import('./officefix_bridge.mjs');
export const day = d => new Date(Date.now() + (d || 0) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), iso = d => new Date(Date.now() + (d || 0) * 864e5).toISOString(), sleep = H.sleep;

/* ── the people, each with a role ── */
export const P = { owner: ['olive.owner@grayco-cs.com', 'Olive Owner', 'Admin', 'admin', ''], office: ['oscar.office@grayco-cs.com', 'Oscar Office', 'Office Manager', 'office', 'office'], pm: ['pat.sample@grayco-cs.com', 'Pat Sample', 'Project Manager', 'staff', 'pm'], pm2: ['quinn.other@grayco-cs.com', 'Quinn Other', 'Project Manager', 'staff', 'pm'],
  ipm: ['ida.claims@grayco-cs.com', 'Ida Claims', 'Senior Insurance Project Manager', 'staff', 'senior_insurance_pm'], apm: ['andy.assist@grayco-cs.com', 'Andy Assist', 'Assistant Project Manager', 'staff', 'apm'], sup: ['sam.super@grayco-cs.com', 'Sam Super', 'Superintendent', 'staff', 'super'],
  est: ['eve.estimate@grayco-cs.com', 'Eve Estimate', 'Estimator', 'staff', 'estimator'], mkt: ['mia.market@grayco-cs.com', 'Mia Market', 'Marketing Manager', 'staff', 'marketing'] };
for (const k of Object.keys(H.ACCOUNTS)) delete H.ACCOUNTS[k];
for (const [k, v] of Object.entries(P)) H.ACCOUNTS[v[0]] = { id: 'u-' + k, name: v[1], role: v[3], profile: v[4] };
export const MAILS = P, STAFF = Object.entries(P).map(([k, v], i) => ({ email: v[0], name: v[1], role: v[3], profile: v[4], active: true, phone: '90155501' + (10 + i) }));
const USERS = () => Object.entries(P).map(([k, v], i) => Object.assign({ id: 'u-' + k, name: v[1], email: v[0], role: v[2], title: v[2], phone: '90155501' + (10 + i), workPhone: '90155501' + (10 + i), active: true, created: '2026-01-05' }, k === 'owner' ? { payType: 'owner' } : k === 'pm' || k === 'pm2' ? { payType: 'salary_commission', payRate: 60000 } : { payType: 'salary' }));

/* ── the servers' side ── */
export const SENT = [], EXT = [], INBOX = {}; let VIA = '';
const bridge = B.installBridge({ build: BUILD, cloud: H.cloud, accounts: H.ACCOUNTS, staffRows: STAFF });
Object.assign(process.env, { RESEND_API_KEY: 're_test_only', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'test-only', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550000', CLAIM_INBOX_INLINE: '1', CLAIM_INBOX_TOKEN: 'tok-test', OWNER_EMAILS: P.owner[0], SUPABASE_SERVICE_KEY: 'svc-test-fake' });
['PORTAL_MAIL_OFF', 'CUST_QUIET_OFF', 'URL', 'DEPLOY_PRIME_URL', 'ANTHROPIC_API_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'COMPANYCAM_TOKEN', 'PORTAL_BASE_URL'].forEach(k => delete process.env[k]);
bridge.tables.set('gc_lead_inbox_kv', H.tables.gc_lead_inbox_kv); bridge.tables.set('gc_admin_kv', H.adminCloud);
const KEYED = /^gc_(kv|lead_inbox_kv|admin_kv|guard_kv)$/, T = n => { if (!bridge.tables.has(n)) bridge.tables.set(n, new Map()); return bridge.tables.get(n); }, hits = {};
const R = (status, body, h) => new Response(body == null ? null : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: Object.assign({ 'content-type': 'application/json' }, h || {}) });
const get1 = (row, f) => { const m = f.split(/->>?/); let v = row[m[0]]; for (const k of m.slice(1)) { if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} v = v == null ? null : v[k.replace(/'/g, '')]; } return v; };
function cond(v, op){ const x = v == null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v); if (op.startsWith('not.')) return !cond(v, op.slice(4)); const i = op.indexOf('.'), k = op.slice(0, i), a = op.slice(i + 1);
  if (k === 'eq') return x === a; if (k === 'neq') return x !== a; if (k === 'is') return a === 'null' ? v == null : String(v) === a; if (k === 'in') return a.replace(/^\(|\)$/g, '').split(',').map(y => y.replace(/^"|"$/g, '')).includes(x);
  if (k === 'like' || k === 'ilike') return x != null && new RegExp('^' + a.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', k === 'ilike' ? 'i' : '').test(x); if (x == null) return false; return k === 'gt' ? x > a : k === 'gte' ? x >= a : k === 'lt' ? x < a : k === 'lte' ? x <= a : true; }
const NOT = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and']); let tick = 0; const stamp = () => new Date(Date.now() + (++tick % 900)).toISOString();
async function sb(u, init){
  const m = String(init.method || 'GET').toUpperCase(), h = new Headers(init.headers || {}), q = u.searchParams, pref = h.get('prefer') || '';
  if (u.pathname === '/auth/v1/user') { const e = bridge.emailOf(h.get('authorization')); return e ? R(200, { id: 'id-' + e, email: e }) : R(401, { msg: 'bad jwt' }); }
  if (u.pathname.startsWith('/auth/')) return R(200, { id: 'id-new', user: { id: 'id-new' }, users: [] });
  if (u.pathname.startsWith('/storage/v1/')) { const s = /\/object\/(?:(public|authenticated|sign|info|list)\/)?(.+)$/.exec(decodeURIComponent(u.pathname)); if (!s) return R(200, []); const b = init.body;
    if (s[1] === 'sign') { let j = {}; try { j = JSON.parse(b || '{}'); } catch (e) {} return R(200, j.paths ? j.paths.map(p => ({ path: p, signedURL: '/object/authenticated/' + s[2] + '/' + p })) : { signedURL: '/object/authenticated/' + s[2] }); }
    if (m === 'POST' || m === 'PUT') { H.storage.set(s[2], { body: Buffer.isBuffer(b) ? b : b instanceof Uint8Array ? Buffer.from(b) : Buffer.from(String(b == null ? '' : b)), type: h.get('content-type') || '', at: Date.now() }); return R(200, { Key: s[2] }); }
    const o = H.storage.get(s[2]); return o ? R(200, new Uint8Array(o.body), { 'content-type': o.type || 'application/octet-stream' }) : R(404, { error: 'not found' }); }
  if (/\/rpc\/gc_guard_hit$/.test(u.pathname)) { const b = JSON.parse(init.body); return R(200, hits[b.p_k] = (hits[b.p_k] || 0) + (b.p_n || 1)); } if (u.pathname.includes('/rpc/')) return R(404, { message: 'no such function' });
  const name = u.pathname.split('/').pop(), t = T(name), pk = name === 'gc_staff' ? 'email' : KEYED.test(name) || name === 'sp_rows' ? 'key' : 'id', f = [...q.entries()].filter(([k]) => !NOT.has(k)), pick = () => [...t.values()].filter(r => f.every(([k, op]) => cond(get1(r, k), op)));
  if (m === 'GET' || m === 'HEAD') { let l = pick(); const n = l.length, o = (q.get('order') || '').split(',')[0].split('.'); if (o[0]) l = l.slice().sort((a, b) => (String(get1(a, o[0])) < String(get1(b, o[0])) ? -1 : 1) * (o[1] === 'desc' ? -1 : 1)); const a = +q.get('offset') || 0, c = +q.get('limit'); l = l.slice(a, c ? a + c : undefined); if (h.get('accept') === 'application/vnd.pgrst.object+json') return R(200, l[0] || null); return R(200, m === 'HEAD' ? null : l, { 'content-range': '0-' + Math.max(0, l.length - 1) + '/' + n }); }
  let b = null; try { b = JSON.parse(init.body || 'null'); } catch (e) {} const want = /return=representation/.test(pref);
  if (m === 'DELETE') { const l = pick(); l.forEach(r => t.delete(r[pk])); return R(200, want ? l : null); }
  if (m === 'PATCH') { const l = pick(); l.forEach(r => { Object.assign(r, b || {}); if (!(b && b.updated_at) && KEYED.test(name)) r.updated_at = stamp(); }); return want || KEYED.test(name) ? R(200, l) : R(204, null); }
  const out = []; for (const row of [].concat(b || [])) { let id = row[pk]; const oc = q.get('on_conflict'); if (id == null && oc) { const ex = [...t.values()].find(r => oc.split(',').every(c => String(r[c]) === String(row[c]))); if (ex) id = ex[pk]; } const was = id != null && t.get(id); if (was && /ignore-duplicates/.test(pref)) continue; if (was && !oc && !/merge-duplicates/.test(pref)) return R(409, { code: '23505' }); if (id == null) id = 'row-' + (++tick) + '-' + Date.now();
    const n = Object.assign({}, was || (KEYED.test(name) ? {} : { created_at: iso() }), row, { [pk]: id }); if (KEYED.test(name) && !row.updated_at) n.updated_at = stamp(); t.set(id, n); out.push(n); } return R(201, want ? out : null);
}
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url || String(input)); init = init || (typeof input === 'object' && !(input instanceof URL) ? { method: input.method, headers: input.headers, body: input.method === 'GET' ? undefined : await input.text() } : {}); await new Promise(r => setImmediate(r)); const m = String(init.method || 'GET').toUpperCase();
  if (/supabase\.co$/.test(u.host)) return sb(u, init);
  if (u.host === 'api.twilio.com') { if (m === 'POST' && /Messages\.json$/.test(u.pathname)) { const p = Object.fromEntries(new URLSearchParams(String(init.body))); SENT.push({ ch: 'text', at: iso(), via: VIA, to: p.To, from: p.From, text: p.Body, step: STEP }); return R(201, { sid: 'SM' + SENT.length, status: 'queued' }); } return R(200, { sid: 'x', messages: [], incoming_phone_numbers: [] }); }
  if (u.host === 'api.resend.com') { if (m === 'POST' && /^\/emails/.test(u.pathname)) { for (const e of [].concat(JSON.parse(init.body))) SENT.push({ ch: 'mail', at: iso(), via: VIA, to: [].concat(e.to || []).concat(e.cc || [], e.bcc || []), from: e.from, subject: e.subject, text: String(e.html || e.text || '').replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 6000), html: e.html || '', files: (e.attachments || []).map(a => a.filename), step: STEP }); return R(200, { id: 'em_' + SENT.length }); }
    const p = u.pathname.split('/'), x = INBOX[decodeURIComponent(p[3] || '')]; return x ? R(200, p[4] ? { data: x.attachments || [] } : x) : R(404, {}); }
  if (/^(portal|crm|bids)\.grayco-cs\.com$/.test(u.host) && !/^\/\.netlify/.test(u.pathname)) return R(200, null);   /* our own pages answer */
  if (u.host === 'files.test') return R(200, PDF, { 'content-type': 'application/pdf' });
  EXT.push({ host: u.host, p: u.pathname, m }); return R(/companycam/.test(u.host) ? 200 : 503, /companycam/.test(u.host) ? [] : { error: 'offline' });
};
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const NODELOG = console.log; if (!process.env.GC_WHOLE_LOUD) { console.warn = () => {}; console.error = () => {}; const say = console.log; console.log = (...a) => { if (/^\s*(\{|\[)|^\[[\w -]+\]/.test(String(a[0]))) return; say(...a); }; }
/* one call to a real function. who: a staff key, '' = nobody; hd: more headers (the customer's link code …) */
export async function call(name, body, who, hd, get){ VIA = name; const r = await bridge.call({ method: get ? 'GET' : 'POST', name, search: get ? '?' + new URLSearchParams(body).toString() : hd && hd.$q || '', headers: Object.assign({ 'content-type': 'application/json' }, who ? { authorization: 'Bearer ntok:' + P[who][0] } : {}, hd || {}), body: get ? null : JSON.stringify(body) }); let d = {}; try { d = JSON.parse(String(r.body)); } catch (e) { d = { raw: String(r.body).slice(0, 300) }; } return { status: r.status, data: d }; }
/* a server program that runs by the clock */
export async function clockRun(name){ VIA = name; const f = createRequire(path.join(BUILD, 'x.js'))(path.join(BUILD, 'netlify/functions', name + '.js')); const r = await f.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ next_run: new Date(Date.now() + 3e5).toISOString() }), queryStringParameters: {} }, {}); let d = {}; try { d = JSON.parse(r.body); } catch (e) {} if (r.statusCode >= 400 || /Scheduled only/.test(d.error || '')) throw new Error('the clock was refused: ' + (d.error || r.statusCode)); return d; }
export const lib = n => createRequire(path.join(BUILD, 'x.js'))(path.join(BUILD, 'netlify/functions/_lib', n + '.js'));

/* ── the rows ── */
export function rows(k){ let v = H.cget(k); const man = H.cget(k + '__manifest'); if (typeof man === 'object' && man && man.chunked) { v = []; for (let i = 0; i < man.count; i++) { let c = H.cget(k + '__chunk' + i); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } } if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; }
export const row = (k, f) => rows(k).find(typeof f === 'function' ? f : x => x && String(x.id) === String(f));
export async function until(f, ms, every){ const t = RD.now(); let v; for (;;) { try { v = await f(); } catch (e) { v = null; } if (v || RD.now() - t > (ms || 20000) * SLOW) return v; await sleep(every || 400); } }
export function fresh(){ H.resetCloud(); SENT.length = 0; for (const [n, t] of bridge.tables) if (!['gc_kv', 'gc_staff', 'gc_lead_inbox_kv', 'gc_admin_kv'].includes(n)) t.clear();
  H.cset('users', USERS()); for (const k of ['customers', 'leads', 'projects', 'estimates', 'schedule', 'invs', 'cos', 'changeOrders', 'expenses', 'projectPayments', 'projectDocs', 'dailyLogs', 'punch', 'vendors', 'timesheets', 'gc_photos', 'gc_claims', 'gc_claim_inbox', 'gc_sign_requests', 'gc_portal_payments']) H.cset(k, []);
  H.cset('subs', [{ id: 'SUBT', name: 'Demo Tile Co', company: 'Demo Tile Co', contact: 'Tia Tile', trade: 'Tile', isSub: true, email: 'tia@demo-tile.test', phone: '9015550301', w9: true, coi: true, coiExp: '2027-12-01', wc: true, wcExp: '2027-12-01' }, { id: 'SUBE', name: 'Demo Volt Electric', company: 'Demo Volt Electric', contact: 'Vic Volt', trade: 'Electrical', isSub: true, email: 'vic@demo-volt.test', phone: '9015550302', w9: true, coi: true, coiExp: '2027-12-01', wc: true, wcExp: '2027-12-01' }]); }
export function save(n){ const o = { cloud: [...H.cloud.values()], admin: [...H.adminCloud.values()], tb: [...bridge.tables].filter(([k]) => !['gc_kv', 'gc_admin_kv', 'gc_staff'].includes(k)).map(([k, t]) => [k, [...t]]), other: H.tables.other, st: [...H.storage].map(([k, v]) => [k, v.body.toString('base64'), v.type]), sent: SENT.map(x => Object.assign({}, x, { html: '' })), off: OFF - (T0 - RD.now()), state: STATE }; fs.writeFileSync(path.join(DIR, n + '.json'), JSON.stringify(o)); }
export function load(n){ const f = path.join(DIR, n + '.json'); if (!fs.existsSync(f)) return false; const o = JSON.parse(fs.readFileSync(f, 'utf8')); H.resetCloud(); o.cloud.forEach(r => H.cloud.set(r.key, r)); o.admin.forEach(r => H.adminCloud.set(r.key, r)); o.tb.forEach(([k, l]) => { const t = T(k); t.clear(); l.forEach(([a, b]) => t.set(a, b)); }); H.tables.other = o.other; o.st.forEach(([k, b, ty]) => H.storage.set(k, { body: Buffer.from(b, 'base64'), type: ty, at: Date.now() })); SENT.length = 0; SENT.push(...o.sent); Object.assign(STATE, o.state); return true; }
export const STATE = {};   /* what the parts tell each other: the ids of the lead, the job, the papers */

/* ── the steps ── */
let STEP = '', n = 0, bad = 0; const TABLE = [];
export const step = t => { STEP = t; NODELOG('\n' + t); };
export const ok = (m, c, i) => { n++; if (!c) bad++; TABLE.push([STEP, c ? 'works' : 'BROKEN', m]); NODELOG((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i === null ? null : i).slice(0, 900))); return !!c; };
export const waits = (m, why) => { TABLE.push([STEP, why, m]); NODELOG('  – ' + m + ' — ' + why); };      /* not built yet, or on a branch that is not joined: said, never faked */
export const note = m => NODELOG('    ' + m);
export async function part(name, needs, f){ try { if (needs && !load(needs)) { NODELOG('the part before this one (' + needs + ') has not run: run it first'); process.exit(2); } if (!needs) fresh(); await f(); } catch (e) { ok('the part runs to its end', false, String(e && e.stack || e).slice(0, 700)); } save(name); fs.writeFileSync(path.join(DIR, name + '.table.json'), JSON.stringify(TABLE)); NODELOG('\n' + name + ': ' + (n - bad) + ' of ' + n + ' work' + (TABLE.length > n ? ', ' + (TABLE.length - n) + ' not built yet or waiting' : '')); process.exit(bad ? 1 : 0); }

/* ── a person at a computer or a phone ── */
const PAGE = `window.__setv = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
window.__byLabel = (txt, root) => { const L = [...(root || document).querySelectorAll('label, div, span')].filter(x => __vis(x) && x.children.length <= 3 && new RegExp('^\\\\s*' + txt, 'i').test((x.innerText || '').trim())); for (const l of L) { const i = l.querySelector('input,select,textarea') || (l.nextElementSibling && l.nextElementSibling.matches && l.nextElementSibling.matches('input,select,textarea') ? l.nextElementSibling : null) || (l.parentElement && l.parentElement.querySelector('input,select,textarea')); if (i && __vis(i)) return i; } return null; };
window.__press = (rx, sel) => { const b = [...document.querySelectorAll(sel || 'button, a, [role=button]')].filter(x => __vis(x) && new RegExp(rx).test((x.innerText || '').replace(/\\s+/g, ' ').trim())).pop(); if (b) b.click(); return b ? b.innerText.trim().slice(0, 60) : null; };
document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);
try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
export async function open(who, o){ o = o || {}; const c = await H.computer(who + (o.phone ? '-phone' : ''), Object.assign({ build: BUILD, init: [CLOCK(), PAGE] }, o.phone ? { mobile: true } : { viewport: { width: 1440, height: 900 } })); await B.routeFunctions(c, { call: async a => { VIA = a.name; return bridge.call(a); } });
  for (const [rx, f] of [[/html2pdf/, 'html2pdf.bundle.min.js'], [/jspdf\.umd\.min\.js/, 'jspdf.umd.min.js']]) await c.ctx.route(u => rx.test(String(u)), r => r.fulfill({ path: path.join(HERE, 'lib/slice3/vendor', f), contentType: 'text/javascript' }));
  await c.goto(); const inn = await H.signIn(c, P[who][0], 60000 * SLOW); await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.users || []).length > 3 && document.readyState === 'complete' && window._gcSendPm && window._gcEstPdf && window._gcQuickEst), null, 120000); await sleep((o.settle || 5000) * Math.sqrt(SLOW));
  c.who = who; c.inn = inn; c.shot = async f => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, f + '.png') }).catch(() => {}); }; c.view = v => c.act(v => window._setView(v), v); c.text = () => c.ev(() => document.body.innerText.replace(/\s+/g, ' ')); c.act = async (f, a) => { await c.page().keyboard.press('Shift').catch(() => {}); return c.ev(f, a); };   /* the phone sends only what a person did: a real key first */
  c.tap = (sel, ms) => c.page().locator(sel).locator('visible=true').last().click({ timeout: (ms || 15000) * SLOW }).then(() => true, e => { note('tap ' + sel + ': ' + String(e.message).split('\n')[0]); return false; });
  c.press = (rx, sel) => c.act(([r, s]) => window.__press(r, s), [rx, sel || '']); c.wait = (f, a, ms) => H.waitFor(c, f, a, (ms || 20000) * SLOW); c.has = (rx, ms) => H.waitFor(c, r => new RegExp(r).test(document.body.innerText), rx, (ms || 15000) * SLOW);
  c.job = id => c.ev(id => window._openJobDetail(window._crm.projects.find(p => String(p.id) === String(id))), id); c.done = async () => { const e = c.errs.filter(x => !/ResizeObserver|Failed to fetch|NetworkError|AbortError|net::ERR/i.test(x)); ok(P[who][2] + ': no page errors, no blocking pop-ups', !e.length && !c.dialogs.length, [e, c.dialogs]); await c.close().catch(() => {}); }; return c; }
/* the customer's own page, on a phone */
export async function customer(url){ const c = await H.computer('customer', { build: BUILD, mobile: true, init: [CLOCK()] }); await B.routeFunctions(c, { call: async a => { VIA = a.name; return bridge.call(a); } }); await c.page().goto('http://app.local/portal.html' + (url.includes('#') ? url.slice(url.indexOf('#')) : ''), { waitUntil: 'domcontentloaded', timeout: 120000 }); await sleep(4000 * Math.sqrt(SLOW)); c.text = () => c.ev(() => document.body.innerText.replace(/\s+/g, ' ')); c.wait = (f, a, ms) => H.waitFor(c, f, a, (ms || 20000) * SLOW); c.has = (rx, ms) => H.waitFor(c, r => new RegExp(r).test(document.body.innerText), rx, (ms || 15000) * SLOW); c.shot = async f => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, f + '.png') }).catch(() => {}); }; return c; }
export const DBT = n => T(n);
export const to10 = v => String(v || '').replace(/\D/g, '').slice(-10), sentTo = who => SENT.filter(x => x.ch === 'text' ? to10(x.to) === to10(who) : x.to.some(t => String(t).toLowerCase().includes(String(who).toLowerCase())));
