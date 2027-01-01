'use strict';
/* patch MKTPHOTOS (owner 12/28: "Marketing should be able to see all our photos for all jobs active and completed").
   The Marketing Manager's GrayCo Photos: the photos an admin has there (index.html, the GrayCo Photos app), read only, on the server.
   A job's photos are
     · its GrayCo photos (gc_photos), the same picture twice shown once;
     · the photos of its first visit, filed under its lead (the same links as the app: lead id on the job, job id on the lead);
     · its CompanyCam photos, from the index the server keeps (gc_kv "ccidx:<project>"): our own copy first, else CompanyCam's link.
   Photos of an open lead, of a CompanyCam project no job uses, of a deleted job, and deleted photos are not in it.
   Nobody publishes from here: the pictures he can pick for a post stay mm.js photos() (the customer said yes).
   A page of the list is about 60 photos with their small-picture links. The lists are kept in memory between calls and read again only when
   their "updated_at" changed (asked on every call), so a deleted photo is gone at once and page 2 costs next to nothing.
   Never writes. Amounts typed into a caption are masked before they are searched or sent. */
const SEC = { all: 1, active: 1, done: 1 }, MA = require('./mktadd.js');   /* patch MKTADDPHOTO: + the album without a job, and which ones are his */
const KEYS = ['projects', 'gc_photos', 'gc_deleted_projects', 'leads'], PIECES = 24;
const TAGS = ['Before', 'During', 'Damage', 'After', 'Punch'];
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []); }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function https(u){ const t = s(u); return /^https:\/\/[^\s"'<>]+$/i.test(t) ? t : ''; }
const MM = function(){ return require('./mm.js'); };
function sbUrl(){ return (s(process.env.SUPABASE_URL) || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function H(){ const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }); }

/* ── the same rules as the GrayCo Photos app (index.html: sectionOf, excluded, vpLeadIds, ccIdsOf) ── */
function excluded(p){ return /\b(lost|dead|cancel+ed|void|spam|junk|duplicate)\b/i.test(s(p.status) + ' ' + s(p.stage)); }
function sectionOf(p){
  if (excluded(p)) return '';
  const st = low(p.status) + ' ' + low(p.stage);
  if (/complete|closed|done|paid in full|finished|warranty/.test(st) || p.paidInFull === true) return 'done';
  if (/active|approved|progress|on.?hold|hold|contract|scheduled|won|started|punch|final/.test(st)) return 'active';
  if (/bid|estimat|proposal|quote|sent|negotiat|pending|prospect|lead|new|appointment|site visit/.test(st)) return '';
  return num(p.contract || p.contractAmount) > 0 ? 'active' : '';
}
const CC_FIELDS = ['ccProjectId', 'companyCamId', 'companycamId', 'ccamId', 'ccId', 'companyCamUrl', 'ccamUrl', 'ccUrl', 'ccProjectUrl', 'sourceUrl'];
function ccIds(r){
  const V = require('./visitportal.js'), out = [], add = function(v){ const x = V.ccIdFromAny(v); if (x && out.indexOf(x) < 0) out.push(x); };
  CC_FIELDS.slice(0, 9).forEach(function(f){ add(r[f]); }); if (!out.length) add(r.id);
  add(r.sourceUrl); arr(r.ccMoreIds).forEach(add); return out;
}
function leadIndex(L){ const by = {}, job = {}; arr(L).forEach(function(l){ if (!l || !l.id || l.deleted === true) return; by[s(l.id)] = l; ['projectId', 'pid', 'fromProjectId', 'convertedTo', 'jobId'].forEach(function(k){ const v = s(l[k]); if (v) (job[v] = job[v] || []).push(s(l.id)); }); }); return { by: by, job: job }; }
function leadIds(p, ix){ const pid = s(p.id), out = []; ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom'].forEach(function(k){ const v = p[k]; if ((typeof v === 'string' || typeof v === 'number') && s(v) && s(v) !== pid && out.indexOf(s(v)) < 0) out.push(s(v)); }); (ix.job[pid] || []).forEach(function(id){ if (id !== pid && out.indexOf(id) < 0) out.push(id); }); return out.slice(0, 10); }

/* the jobs with what links photos to them */
function jobsOf(base){
  const live = {}; MM().jobsFull(base).forEach(function(j){ live[j.id] = j; });
  const lx = leadIndex(base.leads), out = [];
  arr(base.projects).forEach(function(p){ const j = p && live[s(p.id)]; if (!j || j.used) return; j.used = 1; const L = leadIds(p, lx), cc = ccIds(p);
    L.forEach(function(id){ const l = lx.by[id]; if (l) ccIds(Object.assign({}, l, { id: '' })).forEach(function(x){ if (cc.indexOf(x) < 0) cc.push(x); }); });
    const mask = MM().maskDollar, name = mask(j.name), address = mask(j.address);
    out.push({ id: j.id, name: name, address: address, sec: sectionOf(p), leads: L, cc: cc, find: low([name, mask(j.client), address, j.type, j.po, j.pm].join(' ')) }); });
  out.push({ id: MA.GENERAL, name: MA.GENERAL_NAME, address: '', sec: '', leads: [], cc: [], find: 'grayco in general marketing team office trucks events' });   /* patch MKTADDPHOTO */
  return out;
}
/* every photo once, newest first: { id, at, jobs: [numbers], tag, note, by, small: [refs], big: [refs], why } */
function build(base, rows){
  const mask = MM().maskMoney, jobs = jobsOf(base), owner = {}, refs = {}, by = {}, out = [];
  const own = function(id, i){ (owner[id] = owner[id] || []).indexOf(i) < 0 && owner[id].push(i); };
  jobs.forEach(function(j, i){ own(j.id, i); }); jobs.forEach(function(j, i){ j.leads.forEach(function(l){ own(l, i); }); });
  const put = function(o){ const cur = by[o.id]; if (cur) { o.jobs.forEach(function(i){ if (cur.jobs.indexOf(i) < 0) cur.jobs.push(i); }); return; } by[o.id] = o; o.find = low(o.tag + ' ' + o.note); o.big.concat(o.small).forEach(function(r){ if (/^sb:/.test(r)) refs[r] = 1; }); out.push(o); };
  const only = function(L){ return L.map(s).filter(function(x, i, a){ return x && a.indexOf(x) === i; }); }, seen = {};
  arr(base.gc_photos).filter(function(r){ return r && s(r.id) && r.deleted !== true && r.source !== 'ccflag' && owner[s(r.jobId)]; })
    .sort(function(a, b){ return s(a.addedAt || a.at) < s(b.addedAt || b.at) ? -1 : 1; })
    .forEach(function(r){
      const jid = s(r.jobId), k = r.hash ? jid + '|' + r.hash : r.srcHash ? jid + '|s' + r.srcHash : ''; if (k && seen[k]) { [r.ref, r.thumbRef].forEach(function(f){ if (/^sb:/.test(s(f))) refs[s(f)] = 1; }); return; } if (k) seen[k] = 1; if (r.srcHash && r.hash) seen[jid + '|s' + r.srcHash] = 1;
      const big = only([r.annotatedRef, r.ref]);
      put({ id: s(r.id), at: s(r.at || r.takenAt || r.addedAt), jobs: owner[jid].slice(), tag: MM().maskDollar(r.tag), note: mask(r.note || r.caption).slice(0, 200), by: s(r.by || r.byName), small: only([r.thumbRef].concat(r.annotatedRef && !r.thumbRef ? [r.annotatedRef] : [], [r.ref])), big: big, why: !big.length && !s(r.thumbRef) ? 'phone' : r.qArchive ? 'away' : '', own: r.source === 'marketing' ? { source: r.source, byKey: s(r.byKey), by: s(r.by) } : null, shown: r.shared === true }); });
  const CP = require('./cc-photos.js');
  jobs.forEach(function(j, i){ j.cc.forEach(function(c){ const row = rows[c]; if (!row || !Array.isArray(row.ph)) return;
    CP.unpackRow(row).forEach(function(x){ const web = https(x.web); if (!x.id || !web) return; const ok = function(f){ return /^[0-9a-f]{64}\.(jpe?g|png|webp)$/.test(s(f)) ? 'sb:crm-files/' + f : ''; };
      put({ id: 'cc_' + x.id, at: x.at ? new Date(x.at * 1000).toISOString() : '', jobs: [i], tag: TAGS.indexOf(x.tag) >= 0 ? x.tag : '', note: mask(x.note).slice(0, 200), by: x.by || 'CompanyCam', small: only([ok(x.gthumb), ok(x.gpath), https(x.thumb) || web]), big: only([ok(x.gpath), web]), cc: x.id, why: '' }); }); }); });
  out.sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  const at = {}; jobs.forEach(function(j, i){ at[j.id] = i; });
  return { jobs: jobs, at: at, photos: out, by: by, refs: refs };
}

/* ── reading: again only what changed ── */
let C = { v: {}, st: {}, cc: {}, ccSt: {}, ccAt: 0, ix: null };
async function stamps(keys){
  const out = {}, part = []; for (let i = 0; i < keys.length; i += 80) part.push(keys.slice(i, i + 80));
  await Promise.all(part.map(async function(p){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,updated_at&key=in.(' + p.map(function(k){ return '"' + encodeURIComponent(k) + '"'; }).join(',') + ')', { headers: H() }); if (!r.ok) throw new Error('gc_kv read ' + r.status); arr(await r.json()).forEach(function(x){ if (x && x.key) out[x.key] = s(x.updated_at) || 'x'; }); }));
  return out;
}
async function values(keys){
  const out = {}, part = []; for (let i = 0; i < keys.length; i += 40) part.push(keys.slice(i, i + 40));
  await Promise.all(part.map(async function(p){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + p.map(function(k){ return '"' + encodeURIComponent(k) + '"'; }).join(',') + ')', { headers: H() }); if (!r.ok) throw new Error('gc_kv read ' + r.status); arr(await r.json()).forEach(function(x){ if (x && x.key) { let v = x.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } out[x.key] = v; } }); }));
  return out;
}
/* a big list may be kept in pieces (<key>__manifest + <key>__chunkN, the newer of the two counts; the _lib/mkt.js rule). Strict: a read that
   failed or a piece that is missing is an error ("Try again"), never an empty list that would then be kept in memory */
async function lists(need, st){
  const one = await values(need.concat(need.map(function(k){ return k + '__manifest'; }))), out = {};
  for (const k of need) {
    const m = one[k + '__manifest'];
    if (!(m && m.chunked && +m.count > 0 && (one[k] === undefined || s(st[k + '__manifest']) >= s(st[k])))) { out[k] = one[k] == null ? [] : one[k]; continue; }
    const names = Array.from({ length: Math.min(+m.count, 200) }, function(_, i){ return k + '__chunk' + i; }), v = await values(names); let all = [];
    names.forEach(function(x){ if (!Array.isArray(v[x])) throw new Error(k + ': a piece is missing'); all = all.concat(v[x]); }); out[k] = all;
  }
  return out;
}
async function index(){
  const pc = function(k){ return Array.from({ length: PIECES }, function(_, i){ return k + '__chunk' + i; }); }, st = await stamps([].concat.apply([], KEYS.map(function(k){ return [k, k + '__manifest'].concat(pc(k)); })));
  const sig = function(k){ return [k, k + '__manifest'].concat(pc(k)).map(function(x){ return st[x] || ''; }).join('|'); };
  const need = KEYS.filter(function(k){ return C.st[k] !== sig(k) || !(k in C.v); }); let fresh = !C.ix;
  if (need.length) { const d = await lists(need, st); C.ix = null; /* made again below; also when the next read fails */ need.forEach(function(k){ C.v[k] = d[k]; C.st[k] = sig(k); }); fresh = true; C.ccAt = 0; }
  if (Date.now() - C.ccAt > 60000) {   /* the CompanyCam index: written by the server every 15 minutes */
    const seen = {}; jobsOf(C.v).forEach(function(j){ j.cc.forEach(function(c){ seen[c] = 1; }); });
    const ids = Object.keys(seen), cs = ids.length ? await stamps(ids.map(function(c){ return 'ccidx:' + c; })) : {}, get = ids.filter(function(c){ return cs['ccidx:' + c] && C.ccSt[c] !== cs['ccidx:' + c]; });
    if (get.length) { const rows = await values(get.map(function(c){ return 'ccidx:' + c; })); C.ix = null; get.forEach(function(c){ C.cc[c] = rows['ccidx:' + c] || null; C.ccSt[c] = cs['ccidx:' + c]; }); fresh = true; }
    Object.keys(C.cc).forEach(function(c){ if (!cs['ccidx:' + c]) { delete C.cc[c]; delete C.ccSt[c]; C.ix = null; fresh = true; } });
    C.ccAt = Date.now();
  }
  if (fresh) C.ix = build(C.v, C.cc);
  return C.ix;
}

/* ── picture links ── */
async function sign(M, refs){
  const want = refs.filter(function(r, i, a){ return /^sb:crm-files\/./.test(r) && a.indexOf(r) === i; }), out = {}; if (!want.length) return out;
  let done = false;
  try { const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: 3600, paths: want.map(function(x){ return x.slice(13); }) }) }), j = r.ok ? await r.json() : null;
    if (Array.isArray(j)) { done = true; j.forEach(function(x){ const u = s(x && (x.signedURL || x.signedUrl)); if (u && x.path) out['sb:crm-files/' + x.path] = /^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; }); } } catch (e) {}
  if (!done) await Promise.all(want.slice(0, 60).map(async function(x){ const u = await M.signRef(x, 3600); if (u) out[x] = u; }));
  return out;
}
/* the first file of each photo that is there: { photo id: link } */
async function links(M, L, big){
  const out = {}; let left = L.map(function(p){ return { p: p, c: (big ? p.big : p.small).slice() }; });
  for (let i = 0; i < 4 && left.length; i++) { const got = await sign(M, left.map(function(x){ return x.c[0] || ''; }));
    left = left.filter(function(x){ const r = x.c.shift() || '', u = /^https:/.test(r) ? r : got[r]; if (u) { out[x.p.id] = u; return false; } return x.c.length > 0; }); }
  return out;
}
/* a CompanyCam link that stopped working → the one CompanyCam gives now (a few at a time, nothing is stored) */
async function freshCC(L, big){
  const A = require('./cc-api.js'), t = A.cleanToken(process.env.COMPANYCAM_TOKEN).token, out = {}; if (!t) return out;
  await Promise.all(L.slice(0, 12).map(async function(p){ try { const g = await A.getRetry(A.CC_API + '/photos/' + encodeURIComponent(p.cc), t), j = g && g.r ? await g.r.json() : null, by = {}; arr(j && j.uris).forEach(function(u){ if (u && u.type) by[u.type] = https(u.uri || u.url); });
    const u = big ? by.web || by.original || by.large : by.thumbnail || by.web; if (u) out[p.id] = u; } catch (e) {} }));
  return out;
}

/* ── what soc.js answers ── */
async function list(M, b, who){
  const ix = await index(), f = SEC[b.f] ? b.f : 'all', q = low(b.q).slice(0, 120), one = s(b.job), n = Math.max(1, Math.min(120, Math.floor(+b.n) || 60)), skip = Math.max(0, Math.floor(+b.skip) || 0);
  const J = ix.jobs, hit = J.map(function(j){ return !q || j.find.indexOf(q) >= 0; }), oi = one ? ix.at[one] : -1, c = { all: 0, active: 0, done: 0 }, L = [];
  ix.photos.forEach(function(p){
    if (one && (oi == null || p.jobs.indexOf(oi) < 0)) return; const js = one ? [oi] : p.jobs, m = p.find.indexOf(q) >= 0 ? js : js.filter(function(i){ return hit[i]; }); if (!m.length) return;
    const ac = m.some(function(i){ return J[i].sec === 'active'; }), dn = m.some(function(i){ return J[i].sec === 'done'; }); c.all++; if (ac) c.active++; if (dn) c.done++;
    if (f === 'active' ? ac : f === 'done' ? dn : true) L.push([p, f === 'all' ? m[0] : m.filter(function(i){ return J[i].sec === f; })[0]]); });
  const page = L.slice(skip, skip + n), u = await links(M, page.map(function(x){ return x[0]; }), false), jobs = {};
  page.forEach(function(x){ const j = J[x[1]]; jobs[j.id] = { name: j.name, address: j.address }; }); if (one && oi != null) jobs[one] = { name: J[oi].name, address: J[oi].address };
  const gi = ix.at[MA.GENERAL], gen = one ? 0 : ix.photos.filter(function(p){ return p.jobs.indexOf(gi) >= 0; }).length;
  return { ok: true, gen: gen, total: L.length, counts: c, next: skip + n < L.length ? skip + n : 0, jobs: jobs, photos: page.map(function(x){ const p = x[0], o = { id: p.id, jobId: J[x[1]].id, at: p.at, tag: p.tag, note: p.note, by: p.by, u: u[p.id] || '' }; if (p.why) o.why = p.why; if (p.own && MA.mine(p.own, who)) { o.mine = true; if (p.shown) o.shown = true; } return o; }) };
}
/* links for photos of the list, by photo (ids) — or, for a page opened before this, by file (refs) */
async function files(M, b){
  const ix = await index(), big = b.big === true, out = { ok: true, urls: {}, byId: {}, why: {} };
  const L = (Array.isArray(b.ids) ? b.ids : []).slice(0, 60).map(function(x){ return ix.by[s(x)]; }).filter(Boolean), again = b.again === true;
  if (L.length) { const cc = again ? L.filter(function(p){ return p.cc; }).slice(0, 12) : []; out.byId = Object.assign(await links(M, L.filter(function(p){ return cc.indexOf(p) < 0; }), big), cc.length ? await freshCC(cc, big) : {}); L.forEach(function(p){ if (!out.byId[p.id]) out.why[p.id] = p.why || 'gone'; }); }
  const refs = (Array.isArray(b.refs) ? b.refs : []).map(String).slice(0, 60).filter(function(r){ return ix.refs[r]; }); if (refs.length) out.urls = await sign(M, refs);
  return out;
}
/* the jobs; slim: how many photos, the newest day, the newest and the newest "after" picture of each instead of every photo */
async function jobsFull(M, b){
  const ix = await index(), jobs = MM().jobsFull(C.v);
  if (b.slim) { const ph = {}; ix.photos.forEach(function(p){ p.jobs.forEach(function(i){ const k = ix.jobs[i].id, x = ph[k] = ph[k] || [0, p.at, '', '']; x[0]++; if (!x[2] && p.small.length) x[2] = p.id; if (!x[3] && p.tag === 'After' && p.small.length) x[3] = p.id; }); }); if (b.slim !== 2) jobs.forEach(function(j){ delete j.notes; }); return { ok: true, jobs: jobs, ph: ph, photos: [] }; }
  const all = MM().photosAll(C.v).sort(function(a, x){ return a.at < x.at ? 1 : -1; }), out = []; let size = JSON.stringify(jobs).length; for (const p of all) { size += JSON.stringify(p).length + 1; if (size > 4.5e6) break; out.push(p); }   /* an answer stays under the 6 MB a function may send */
  return { ok: true, jobs: jobs, photos: out };
}
module.exports = { list, files, jobsFull, index, build, sectionOf, _reset: function(){ C = { v: {}, st: {}, cc: {}, ccSt: {}, ccAt: 0, ix: null }; } };
