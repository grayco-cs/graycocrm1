// test_MKTADDPHOTO_fn.mjs [build-dir] — patch MKTADDPHOTO (owner 12/28: "Marketing can upload their photos into our Grayco photos too").
// The real soc.js handler (and the readers of the photo list) against an in-memory database with a real conditional save; made-up data, no network:
//   1. both marketing sign-ins add a picture to an active, a completed and an archived job, and one without a job
//   2. refused: a job that is not there, a deleted one, not a picture, too big, everybody who is not the Marketing Manager
//   3. no doubles, no loss: the same file twice, sent again after a lost answer, 14 pictures at once with a colleague saving too, storage / database down
//   4. nobody outside sees it: customer portal, sub links, website, welcome text; no message goes out
//   5. he changes and removes his own only; one the office showed to the customer stays   6. his list, the album, posts as before
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import crypto from 'crypto';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), F = path.join(ROOT, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  ' + String(JSON.stringify(x)).slice(0, 400) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', CC_BACKOFF_MS: '0' });
['STAFF_EMAILS', 'OWNER_EMAILS', 'LEAD_ADMINS', 'ANTHROPIC_API_KEY', 'COMPANYCAM_TOKEN'].forEach(k => delete process.env[k]);
/* ── people ── */
const STAFF = {
  'mm1@demo.example': { email: 'mm1@demo.example', name: 'Demo Marketing One', role: 'staff', active: false, profile: 'marketing', mkt_active: true },
  'mm2@demo.example': { email: 'mm2@demo.example', name: 'Demo Marketing Two', role: 'staff', active: true, profile: null },
  'mmsup@demo.example': { email: 'mmsup@demo.example', name: 'Demo Mixed', role: 'staff', active: true, profile: 'superintendent' },
  'mmoff@demo.example': { email: 'mmoff@demo.example', name: 'Demo Off', role: 'staff', active: false, profile: null },
  'mmgone@demo.example': { email: 'mmgone@demo.example', name: 'Demo Gone', role: 'staff', active: true, profile: null },
  'pm@demo.example': { email: 'pm@demo.example', name: 'Demo PM', role: 'staff', active: true, profile: null },
  'super@demo.example': { email: 'super@demo.example', name: 'Demo Super', role: 'staff', active: true, profile: 'superintendent' },
  'office@demo.example': { email: 'office@demo.example', name: 'Demo Office', role: 'staff', active: true, profile: 'office' },
  'admin@demo.example': { email: 'admin@demo.example', name: 'Demo Admin', role: 'admin', active: true, profile: null } };
const USERS = [['mm1', 'Marketing Manager'], ['mm2', 'Marketing Manager'], ['mmsup', 'Marketing Manager'], ['mmoff', 'Marketing Manager'], ['pm', 'Project Manager'], ['super', 'Superintendent'], ['office', 'Office Admin'], ['admin', 'Admin']]
  .map(x => ({ id: 'u-' + x[0], name: 'Demo ' + x[0], email: x[0] + '@demo.example', role: x[1] })).concat([{ id: 'u-g', name: 'Demo Gone', email: 'mmgone@demo.example', role: 'Marketing Manager', departed: true }]);
/* ── the database ── */
const kv = new Map(), FILES = new Map(), log = { out: [], kv: [], sign: 0, cc: [], writes: [], other: [] }; let NOFILES = false, NOWRITE = false, LOSE = false, SLOW = 0, tick = 0, bytes = 0;
const put = (k, v) => kv.set(k, { key: k, value: v, updated_at: new Date(1.8e12 + (++tick) * 1000).toISOString() });
const OUTSIDE = new Set(['cust@demo.example', 'sub@demo.example']);   /* a customer and a sub, signed in at the portals: no staff row */
let BREAK = null;   /* the database does not answer for these keys */
const GONE = new Set();   /* files that are not in storage any more */
const J = (st, b) => ({ ok: st < 300, status: st, json: async () => JSON.parse(JSON.stringify(b)), text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(); let body = null; try { body = JSON.parse(init.body); } catch (e) {}
  if (u.host === 'api.companycam.com') { log.cc.push(u.pathname); const id = u.pathname.split('/').pop(); return id === '9104' ? J(404, {}) : J(200, { id: +id, uris: [{ type: 'web', uri: 'https://img.cc.test/fresh/' + id + '.jpg' }, { type: 'thumbnail', uri: 'https://img.cc.test/fresh/t' + id + '.jpg' }] }); }
  if (u.host !== 'fn.sb.test') { log.out.push(u.host); throw new Error('no network in this test: ' + u.host); }
  if (u.pathname === '/auth/v1/user') { const e = String((init.headers || {}).Authorization || '').replace('Bearer tok-', ''); return STAFF[e] || OUTSIDE.has(e) ? J(200, { id: 'id-' + e, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3); return J(200, e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF)); }
  if (u.pathname.startsWith('/storage/v1/object/sign/crm-files')) { log.sign++; const one = decodeURIComponent(u.pathname.split('/sign/crm-files')[1].replace(/^\//, ''));
    if (one) return GONE.has(one) ? J(400, { error: 'not_found' }) : J(200, { signedURL: '/object/sign/crm-files/' + one + '?token=t' });
    return J(200, (body.paths || []).map(p => GONE.has(p) ? { error: 'Either the object does not exist or you do not have access to it', path: p, signedURL: null } : { error: null, path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' })); }
  if (u.pathname === '/rest/v1/gc_kv' && m === 'GET') { const q = u.searchParams.get('key') || '', sel = u.searchParams.get('select') || '*';
    const ks = q.startsWith('eq.') ? [q.slice(3)] : q.startsWith('in.(') ? q.slice(4, -1).split(',').map(x => decodeURIComponent(x.replace(/^"|"$/g, ''))) : [...kv.keys()];
    if (BREAK && BREAK.test(ks.join())) return J(500, {}); const rows = ks.map(k => kv.get(k)).filter(Boolean).slice(0, 1000).map(r => { const o = {}; ['key', 'value', 'updated_at'].forEach(f => { if (sel === '*' || sel.split(',').includes(f)) o[f] = r[f]; }); return o; }); log.kv.push(sel + ' ' + ks.length); const t = JSON.stringify(rows); bytes += t.length; return J(200, rows); }
  if (u.pathname.startsWith('/storage/v1/object/crm-files/') && m === 'POST') { if (NOFILES) return J(500, {}); FILES.set(u.pathname.split('/').pop(), init.body.length); return J(200, { Key: 'ok' }); }
  if (u.pathname === '/rest/v1/gc_kv' && (m === 'PATCH' || m === 'POST')) { const b = Array.isArray(body) ? body[0] : body, k = m === 'PATCH' ? decodeURIComponent((u.searchParams.get('key') || '').slice(3)) : b.key; if (NOWRITE) return J(503, {}); await new Promise(r => setTimeout(r, Math.random() * 6)); if (SLOW && k === 'gc_photos') { const ms = SLOW; SLOW = 0; await new Promise(r => setTimeout(r, ms)); }
    const cur = kv.get(k), at = u.searchParams.get('updated_at'); if (m === 'PATCH' && (!cur || (at && at.replace(/^eq\./, '') !== cur.updated_at))) return J(200, []); if (m === 'POST' && cur && !/on_conflict/.test(u.search)) return J(409, { code: '23505' });
    log.writes.push(k); kv.set(k, { key: k, value: b.value, updated_at: b.updated_at || new Date(Date.now() + (++tick)).toISOString() }); if (LOSE && k === 'gc_photos') { LOSE = false; throw new Error('the answer got lost'); } return J(m === 'POST' ? 201 : 200, [kv.get(k)]); }
  if (m !== 'GET') { log.other.push(m + ' ' + u.pathname); return J(201, []); }
  return J(200, []);
};
const soc = require(F + '/soc.js');
const ev = (who, m, body, q) => ({ httpMethod: m, headers: who ? { authorization: 'Bearer tok-' + who + '@demo.example' } : {}, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' });
const call = async (who, body) => { const r = await soc.handler(ev(who, 'POST', body)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, j, txt: String(r.body || '') }; };
const ids = r => ((r.j || {}).photos || []).map(p => p.id), same = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
const day = n => new Date(Date.now() - n * 864e5).toISOString(), H = c => c.repeat(64), sb = n => 'sb:crm-files/' + n;
const photos = () => { const v = kv.get('gc_photos').value; return typeof v === 'string' ? JSON.parse(v) : v; };
/* a small real picture (a colour of its own) */
const zlib = require('zlib'), crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); const o = Buffer.alloc(8 + d.length + 4); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + d.length); return o; };
const png = n => { const h = Buffer.alloc(13); h.writeUInt32BE(4, 0); h.writeUInt32BE(3, 4); h[8] = 8; h[9] = 2; return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: 3 }, () => Buffer.from([0, ...Array.from({ length: 4 }, () => [n & 255, n >> 8, 90]).flat()]))))), chunk('IEND', Buffer.alloc(0))]); };
const url = b => 'data:image/png;base64,' + b.toString('base64'), sha = t => crypto.createHash('sha256').update(t).digest('hex');
let N = 0; const pic = (o = {}) => { const n = ++N; return Object.assign({ op: 'mm_addphoto', jobId: 'JA', dataUrl: url(png(n)), thumb: url(png(5000 + n)), srcHash: sha('phone file ' + n), at: day(3), name: 'IMG_' + n + '.HEIC' }, o); };
function seed(){
  kv.clear(); FILES.clear(); put('users', USERS); put('gc_mkt_v1', {}); put('leads', []); put('gc_deleted_projects', [{ id: 'JY' }]);
  put('projects', [
    { id: 'JA', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN', status: 'Active', type: 'Remodel', contract: 54321, createdFrom: 'GrayCo Photos (phone Home)', createdAt: day(1) },
    { id: 'JC', name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN', status: 'Completed', type: 'Roofing', completedAt: day(20), marketingOk: true },
    { id: 'JZ', name: 'Demo Ash Bath', address: '300 Demo Ash', status: 'Closed', archived: true }, { id: 'JX', name: 'Demo Deleted', status: 'Active', deleted: true }, { id: 'JY', name: 'Demo Removed', status: 'Active' }]);
  put('gc_photos', [{ id: 'g1', jobId: 'JA', ref: sb(H('a') + '.jpg'), tag: 'During', at: day(2), by: 'Demo PM', byKey: 'pm@demo.example', shared: true, note: 'Demo note' },
    { id: 'old1', jobId: 'JA', ref: sb('old1.jpg'), source: 'marketing', by: 'Demo Marketing One', shared: false, at: day(5) }, { id: 'old2', jobId: 'JA', ref: sb('old2.jpg'), source: 'marketing', by: 'Demo Marketing Two', shared: false, at: day(5) }]);
}
let r;
console.log('1. both sign-ins, every kind of job');
seed(); for (const who of ['mm1', 'mm2']) for (const [job, what] of [['JA', 'an active job'], ['JC', 'a completed job'], ['JZ', 'an archived job'], ['gc_general', 'no job (GrayCo in general)']]) {
  const n0 = photos().length, b = pic({ jobId: job, tag: 'After', note: 'Demo ' + what }); r = await call(who, b); const x = photos().slice(-1)[0];
  ok(r.st === 200 && r.j.ok && !r.j.dup && photos().length === n0 + 1 && x.jobId === job && x.note === 'Demo ' + what && x.byKey === who + '@demo.example' && /^Demo Marketing/.test(x.by) && FILES.has(x.ref.slice(13)) && FILES.has(String(x.thumbRef).slice(13)), who + ': ' + what, [r.st, r.j, x]); }
{ const x = photos().filter(q => q.byKey === 'mm1@demo.example'); ok(x.length === 4 && x.every(q => q.source === 'marketing' && q.shared === false && q.hideSubs === true && q.shareSet == null && q.updatedAt && q.addedAt && q.hash && q.srcHash), 'marked: from marketing, not for the customer, not for subs, who and when', x[0]);
  ok((x[0] || {}).tag === 'After' && (x[3] || {}).tag === '', 'before / during / after belongs to a job'); ok(x[0] && x[0].at.slice(0, 10) === day(3).slice(0, 10) && x[0].addedAt.slice(0, 10) === day(0).slice(0, 10), 'the day it was taken and the day it came in', x[0]); }
for (const [at, why] of [['', 'no date'], ['1970-01-01T00:00:00Z', 'a camera with no clock'], [day(-40), 'a day that is not here yet'], ['nonsense', 'nonsense']]) { r = await call('mm1', pic({ at })); ok(r.st === 200 && Math.abs(Date.parse(photos().slice(-1)[0].at) - Date.now()) < 60000, 'taken: ' + why + ' → today', photos().slice(-1)[0].at); }
r = await call('mm1', pic({ tag: 'Sold!', thumb: 'data:image/png;base64,AAAA', srcHash: 'x' })); ok(r.st === 200 && photos().slice(-1)[0].tag === '' && photos().slice(-1)[0].thumbRef === '', 'a choice we do not have and a broken small picture: saved without them', r.j);

console.log('2. refused');
const same0 = JSON.stringify(photos()); const same1 = () => JSON.stringify(photos()) === same0;
for (const [b, w] of [[{ jobId: 'NOPE' }, 'a job that is not there'], [{ jobId: 'JX' }, 'a deleted job'], [{ jobId: 'JY' }, 'a job on the deleted list'], [{ jobId: '' }, 'no choice at all']]) { r = await call('mm1', pic(b)); ok(r.st === 404 && r.j.ok === false && r.j.final && same1(), w, r.st); }
for (const [d, w] of [['data:image/jpeg;base64,' + Buffer.from('<script>x</script>').toString('base64'), 'a web page called a picture'], ['data:application/pdf;base64,JVBERi0=', 'a PDF'], ['data:video/mp4;base64,AAAA', 'a video'], ['data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64'), 'an SVG'], ['', 'nothing']]) { r = await call('mm1', pic({ dataUrl: d })); ok(r.st === 400 && r.j.final && same1(), w, r.st); }
{ const big = Buffer.concat([png(1), Buffer.alloc(4.6 * 1024 * 1024)]); r = await call('mm1', pic({ dataUrl: url(big) })); ok(r.st === 413 && same1(), 'too big: it says so', [r.st, r.j]); }
{ const nf = FILES.size; for (const who of ['pm', 'super', 'office', 'admin', 'mmsup', 'mmoff', 'mmgone', 'cust', 'sub', null]) for (const op of ['mm_addphoto', 'mm_editphoto', 'mm_delphoto']) { r = await call(who, Object.assign(pic(), { op, id: 'old1' })); ok(r.st >= 400 && same1(), (who || 'no sign-in') + ' · ' + op + ': refused', r.st); } ok(FILES.size === nf, '… and no file was stored for them'); }

console.log('3. no doubles, no loss');
seed(); { const b = pic(); await call('mm1', b); r = await call('mm1', b); ok(r.st === 200 && r.j.dup === true && photos().length === 4, 'the same picture twice is one photo', r.j); r = await call('mm1', Object.assign({}, b, { dataUrl: url(png(9999)) })); ok(r.j.dup === true && photos().length === 4, '… also when the phone made it smaller in another way (the same file)', r.j);
  r = await call('mm1', Object.assign({}, b, { jobId: 'JC' })); ok(r.j.ok && !r.j.dup && photos().length === 5, '… on another job it is that job’s photo', r.j); }
{ const b = pic(); LOSE = true; r = await call('mm1', b); const n = photos().length; const r2 = await call('mm1', b); ok(n === 6 && r2.st === 200 && photos().length === 6, 'the answer got lost and he tries again: one photo', [r.st, n, photos().length]); }
{ const n0 = photos().length, K = require(F + '/portal.js')._core, L = Array.from({ length: 14 }, (_, i) => pic({ jobId: i % 2 ? 'JA' : 'gc_general' }));
  const R = await Promise.all(L.map((b, i) => call(i % 3 ? 'mm1' : 'mm2', b)).concat([K.kvListUpdate('gc_photos', l => ({ list: l.concat([{ id: 'pmshot', jobId: 'JA', ref: sb('pm.jpg'), at: day(0), by: 'Demo PM' }]), check: x => x.some(q => q.id === 'pmshot') }))]));
  const said = R.slice(0, 14).filter(x => x.j.ok).length, P = photos(); ok(said === 14 && P.length === n0 + 15 && P.some(x => x.id === 'pmshot') && new Set(P.map(x => x.id)).size === P.length, '14 pictures at once and a colleague’s photo: all there, each once', { said, now: P.length - n0 });
  const b = pic(), RR = await Promise.all([call('mm1', b), call('mm1', b), call('mm1', b)]); ok(RR.every(x => x.j.ok) && photos().length === n0 + 16, 'the same picture sent three times at once: one photo', photos().length - n0); }
{ const n0 = photos().length; NOFILES = true; r = await call('mm1', pic()); NOFILES = false; ok(r.st >= 500 && !r.j.ok && !r.j.final && photos().length === n0, 'the storage does not answer: "not saved", nothing in the list', r.j); NOWRITE = true; r = await call('mm1', pic()); NOWRITE = false; ok(r.st >= 500 && !r.j.ok && photos().length === n0, 'the database does not answer: "not saved"', r.j);
  BREAK = /^projects/; r = await call('mm1', pic()); BREAK = null; ok(r.st >= 500 && !r.j.ok && !r.j.final, 'the jobs cannot be read: try again, not "that job is gone"', [r.st, r.j]); }

/* the check of 12/28: somebody else's save is still on its way (a long list, a slow line) when his picture comes in */
{ const K = require(F + '/portal.js')._core, SP = require(F + '/sub-photos.js')._core, wait = ms => new Promise(r => setTimeout(r, ms)), rec = id => ({ id, jobId: 'JA', ref: sb(id + '.jpg'), at: day(0), updatedAt: day(0), by: 'Demo', hash: sha(id), source: 'customer' });
  const app = {}; { const fs = require('fs'), h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), i = h.indexOf('function stampOf(r){ return s(r && (r.updatedAt || r.at)); }\nfunction mergeLists('), z = h.indexOf('\nvar PH = SyncList(KEY_PH', i), g = h.indexOf('<script id="gc-patch-ifsame">'), W = { fetch: (u, o) => globalThis.fetch(u, o) };
    new Function('window', h.slice(h.indexOf('>', g) + 1, h.indexOf('</script>', g)))(W);   /* the app's own save guard, then its photo list */
    app.list = new Function('window', 's', 'arr', 'iall', 'iget', 'iput', 'iputMany', 'emit', 'later', 'nowIso', 'ready', 'online', 'creds', 'myKey', h.slice(i, z) + '\nreturn SyncList("gc_photos", "recs");')(W, v => v == null ? '' : String(v).trim(), v => Array.isArray(v) ? v : [], async () => [], async () => null, async () => {}, async () => {}, () => {}, () => 0, () => new Date().toISOString(), () => true, () => true, () => ({ u: 'https://fn.sb.test', k: 'k' }), () => 'admin@demo.example'); }
  const L = app.list; await L.load(); await L.pull(true); await L.save(Object.assign(rec('adminnote'), { source: 'camera' }));
  const who = [['an admin’s page, open since the morning, saves', () => L.push(), 'adminnote'], ['a customer adds a photo in the portal', () => K.photoRecAdd(rec('ph_cust_1')), 'ph_cust_1'], ['a sub adds a photo', () => SP.addRecord(rec('ph_sub_1')), 'ph_sub_1']];
  for (const [w, go, id] of who) { SLOW = 900; let g; try { g = Promise.resolve(go()).catch(e => e); } catch (e) { g = Promise.resolve(e); } await wait(80); const b = pic(), r1 = await call('mm1', b); await g; for (let i = 0; i < 3 && id === 'adminnote' && !photos().some(x => x.id === id); i++) await L.push();   /* the app tries again by itself */ SLOW = 0;
    ok(r1.j.ok && photos().some(x => x.id === r1.j.photo.id) && photos().some(x => x.id === id), w + ' at the same moment: his picture and theirs are both there', [r1.j.ok, r1.j.photo && photos().some(x => x.id === r1.j.photo.id), photos().some(x => x.id === id)]); } }

console.log('4. nobody outside sees it, nothing is sent');
seed(); log.out = []; log.writes = []; log.other = []; for (const j of ['JA', 'JC', 'gc_general']) await call('mm1', pic({ jobId: j, tag: 'After', at: day(0) })); ok(log.writes.every(k => k === 'gc_photos') && !log.other.length && !log.out.length, 'an upload writes the photo list and nothing else; no text, e-mail or task', [log.writes, log.other, log.out]);
{ const P = require(F + '/portal.js')._core; for (const j of ['JA', 'JC', 'gc_general']) { const L = await P.grayCoPhotos(j, photos()); ok(L.map(x => x.id).join() === (j === 'JA' ? 'g1' : ''), 'customer portal: only what was there (' + j + ')', L.map(x => x.id)); }
  { const L2 = photos().map(x => x.source === 'marketing' && x.jobId === 'JA' ? Object.assign({}, x, { at: day(3), shared: true, shareSet: true }) : x), up2 = L2.find(x => x.byKey === 'mm1@demo.example' && x.jobId === 'JA'), S2 = await P.grayCoPhotos('JA', L2); ok(S2.some(x => x.id === up2.id) && !/marketing/i.test(JSON.stringify(S2)), 'customer portal: there once a staff member shows it, as any photo of ours', S2.map(x => x.id)); }
  const SP = require(F + '/sub-photos.js')._core, L = await SP.jobPhotos({ gc_photos: photos() }, { id: 'JA' }, 'sub', { id: 'S1' }), T = JSON.stringify(L), up = photos().find(x => x.byKey === 'mm1@demo.example' && x.jobId === 'JA'); ok(T.includes(H('a')) && up && !T.includes(up.ref.slice(13)), 'sub links: the team’s photo is there, the marketing one is not', T.slice(0, 300));
  const W = require(F + '/_lib/welcome.js'); ok(typeof W.eventOf === 'function' && !W.eventOf({ gc_photos: photos().filter(x => x.source === 'marketing') }, { id: 'JA', createdFrom: 'GrayCo Photos (phone Home)' }, 0, null), 'the welcome text does not count it as the first photos of a job'); ok(typeof W.eventOf === 'function' && !!W.eventOf({ gc_photos: photos() }, { id: 'JA' }, 0, null), '… a photo of the team still does');
  const S = await require(F + '/_lib/mkt2.js').siteData(); ok(JSON.stringify(S.photos || {}) === '{}', 'our website: a marketing upload does not go there by itself, also on a job whose customer said yes', S.photos); put('gc_photos', photos().map(x => x.jobId === 'JC' ? Object.assign({}, x, { shared: true, shareSet: true }) : x)); delete require.cache[require.resolve(F + '/_lib/mkt2.js')]; const S2 = await require(F + '/_lib/mkt2.js').siteData(); ok(Object.keys(S2.photos || {}).length === 1, '… only once the office shows it', S2.photos); }

console.log('5. his own, and only his own');
seed(); r = await call('mm1', pic({ note: 'first' })); const id = r.j.photo.id, of = i => photos().find(x => x.id === i); ok(r.j.photo.mine === true, 'it is marked as his');
r = await call('mm1', { op: 'mm_editphoto', id, note: 'Demo kitchen, new light', tag: 'During' }); ok(r.st === 200 && of(id).note === 'Demo kitchen, new light' && of(id).tag === 'During' && of(id).jobId === 'JA' && r.j.photo.note === 'Demo kitchen, new light', 'he changes the note and the choice', r.j);
r = await call('mm1', { op: 'mm_editphoto', id, jobId: 'JC' }); ok(r.st === 200 && of(id).jobId === 'JC' && of(id).note === 'Demo kitchen, new light' && of(id).shared === false, 'he moves it to another job, the note stays', r.j); r = await call('mm1', { op: 'mm_editphoto', id, jobId: 'gc_general' }); ok(r.st === 200 && of(id).jobId === 'gc_general' && of(id).tag === '', '… and to no job'); await call('mm1', { op: 'mm_editphoto', id, jobId: 'JA' });
r = await call('mm1', { op: 'mm_editphoto', id, jobId: 'NOPE' }); ok(r.st === 404 && of(id).jobId === 'JA', 'not to a job that is not there', r.st);
for (const [i, w] of [['g1', 'a photo of the PM'], ['old2', 'the other marketing person’s photo']]) for (const op of ['mm_editphoto', 'mm_delphoto']) { r = await call('mm1', { op, id: i, note: 'x', jobId: 'JC' }); ok(r.st === 403 && !of(i).deleted && of(i).note !== 'x' && of(i).jobId === 'JA', w + ' · ' + op + ': refused', r.st); }
r = await call('mm1', { op: 'mm_editphoto', id: 'old1', note: 'mine from before' }); ok(r.st === 200 && of('old1').note === 'mine from before', 'one he added before this change is his too', r.j);
put('gc_photos', photos().map(x => x.id === id ? Object.assign({}, x, { shared: true, shareSet: true, updatedAt: new Date().toISOString() }) : x)); for (const op of ['mm_editphoto', 'mm_delphoto']) { r = await call('mm1', { op, id, note: 'y' }); ok(r.st === 409 && of(id).note !== 'y' && !of(id).deleted, 'one the office showed to the customer: ' + op + ' asks him to ask the office', r.j); } put('gc_photos', photos().map(x => x.id === id ? Object.assign({}, x, { shared: false }) : x));
{ const b = pic(); r = await call('mm1', b); const d = r.j.photo.id; r = await call('mm1', { op: 'mm_delphoto', id: d }); const x = of(d); ok(r.st === 200 && x && x.deleted === true && x.deletedAt && x.deletedBy === 'Demo Marketing One' && x.ref && FILES.has(x.ref.slice(13)), 'removed: marked, not erased; the file stays', x);
  r = await call('mm1', { op: 'mm_delphoto', id: d }); ok(r.st === 200, '… twice is fine', r.st); r = await call('mm1', { op: 'mm_photos' }); ok(!ids(r).includes(d), '… and gone from his list'); r = await call('mm1', b); ok(r.j.ok && !r.j.dup && r.j.photo.id !== d && of(r.j.photo.id).deleted !== true && of(d).deleted === true, 'the same picture added again later is there again', r.j);
  r = await call('mm1', { op: 'mm_editphoto', id: d, note: 'z' }); ok(r.st === 404, 'a removed one cannot be changed', r.st); }
{ const b = pic(); const a1 = (await call('mm1', b)).j.photo.id; await call('mm1', Object.assign({}, b, { jobId: 'JC' })); r = await call('mm1', { op: 'mm_editphoto', id: a1, jobId: 'JC' }); ok(r.st === 409 && of(a1).jobId === 'JA', 'moved to a job that has the same picture: it says so', r.j); }

console.log('6. his list, the album, posts');
seed(); const G = (await call('mm1', pic({ jobId: 'gc_general', note: 'Demo truck, paid $54,321' }))).j.photo.id, A = (await call('mm1', pic())).j.photo.id, C = (await call('mm1', pic({ jobId: 'JC', tag: 'After' }))).j.photo.id;
r = await call('mm1', { op: 'mm_photos' }); const Pm = {}; r.j.photos.forEach(p => { Pm[p.id] = p; }); ok(ids(r).length === 6 && Pm[G] && Pm[G].u && r.j.jobs.gc_general && r.j.jobs.gc_general.name === 'GrayCo in general' && r.j.counts.all === 6 && r.j.counts.active === 4 && r.j.counts.done === 1, 'his list: the job photos and the album; Active and Completed count jobs only', r.j.counts);
ok(Pm[G].mine === true && Pm[A].mine === true && Pm.old1.mine === true && !Pm.g1.mine && !Pm.old2.mine, 'his own are marked for him'); ok(!/54,?321/.test(r.txt), 'an amount in a note is masked');
r = await call('mm1', { op: 'mm_photos', job: 'gc_general' }); ok(ids(r).join() === G && r.j.jobs.gc_general, 'the album by itself'); r = await call('mm1', { op: 'mm_files', ids: [G], big: true }); ok(!!(r.j.byId || {})[G], '… its pictures open'); r = await call('mm1', { op: 'mm_file', ref: Pm[G] && of(G).ref }); ok(r.st === 200, '… also in a post'); r = await call('mm1', { op: 'mm_jobsfull', slim: 1 }); ok(r.j.jobs.length === 3 && !r.j.jobs.some(j => j.id === 'gc_general'), 'the jobs list has no made-up job');
r = await call('mm2', { op: 'mm_photos' }); ok(ids(r).length === 6 && r.j.photos.find(p => p.id === 'old2').mine && !r.j.photos.find(p => p.id === G).mine, 'the other sign-in sees them too, and only his own are his');
r = await call('mm1', { op: 'mm_jobs' }); ok([G, C, A, 'g1'].every(x => ids(r).includes(x)) && !ids(r).some(x => { const q = of(x); return !q || q.deleted || q.tag === 'Damage'; }), 'for a post: the pictures of every job (owner 12/28: no customer OK is needed) and his general ones', ids(r));
put('gc_photos', photos().map(x => x.id === C ? Object.assign({}, x, { tag: 'Damage' }) : x)); r = await call('mm1', { op: 'mm_jobs' }); ok(!ids(r).includes(C) && ids(r).includes(G), '… never one of damage', ids(r));
put('projects', kv.get('projects').value.map(p => p.id === 'JA' ? Object.assign({}, p, { marketingOk: false }) : p));
{ const PC = require(F + '/_lib/postcal.js'); ok(typeof PC.pictureFor === 'function' && (await PC.pictureFor(of(G).ref)).ok === true && (await PC.pictureFor(of(A).ref)).ok === true, 'the post calendar takes his general picture and one of a job', [await PC.pictureFor(of(G).ref), await PC.pictureFor(of(A).ref)]); }
console.log('MKTADDPHOTO_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
