/* netlify/functions/_lib/qarchive.js — patch QARCHIVE: 🗄 Quarterly archive (owner 12/16). Rules: /qarchive-core.js.
   DATA STAYS in the CRM; stored FILES of finished jobs leave CRM storage once they are safely in the quarter's ZIP on the company
   computer (verified 100%, an Admin's "✅ Saved — remove files from storage", then a 30-day window with ↩ Cancel). Photos leave
   1 year after the job's completion, in their own ZIP. Admins only.

   STATE (gc_kv): "gc_qarchive" = { v, rules, runs: { qid: { docs, photos, practice: [] } }, done: { sweepKey: at }, pending, index:
   { qid: [{ pid, name, address, po, kind }] }, marks: [], log } — small; each quarter's file list sits in its own key
   "gc_qarchive__<qid>_<kind>" (the 5x-scale concern: the main key does not grow with files).

   THE ZIP is built in the Admin's browser (streamed file by file into Blob parts of ≤ 2 GB — no function time limit), from what this
   server answers ('scope', 'packs'); verification re-reads the ZIP there and compares it with a FRESH answer from this server.
   The daily sweep (jobarchive-scheduled → jobarchive-background 'tick' → qarchive tick):
     · practice days (the last day of a quarter's first two months — Jan 31, Feb 28) and the quarter end (Mar 31 …): a data check
       (scope, money to the cent, file records with no stored file) → the report on the card + the Admins' bell; the run is marked
       "due" so the next Admin who opens ⚙ Admin → 🗄 Quarterly archive builds and verifies it (practice = nothing is removed);
     · removal: a quarter whose 30-day window has passed → each file is deleted from storage only if its job still qualifies, its
       record still carries the stub, and no other record uses the same stored object. Records are never deleted.
   Never e-mails the ZIP; never contacts a customer or a sub. */
'use strict';
const crypto = require('crypto');
const CORE = require('../../../qarchive-core.js');
const KEY = 'gc_qarchive';
const FKEY = function(qid, kind){ return 'gc_qarchive__' + String(qid).replace(/[^0-9Q-]/g, '') + '_' + (kind === 'photos' ? 'photos' : 'docs'); };
const EXTRA = ['schedule', 'gc_photos', 'gc_warranty_tickets', 'warrClaims', 'warrs', 'gc_approval_queue', 'gc_sign_requests', 'rfis', 'gc_submittals_index', 'invoicePayments', 'logs', 'gc_daily_logs', 'gc_job_messages', 'expenses'];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function iso(ms){ return new Date(ms).toISOString(); }
function centralDay(ms){ const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
function sha256(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function fmtSize(n){ n = +n || 0; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'; return (n / 1073741824).toFixed(1) + ' GB'; }
function kindOf(k){ return k === 'photos' ? 'photos' : 'docs'; }

/* ── the real connections (tests pass their own D) ── */
function realDeps(){
  const JAL = require('./jobarchive.js'), base = JAL.realDeps(), DR = require('./jobarchive-drive.js');
  const core = function(){ return require('../portal.js')._core; };
  function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
  function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
  function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
  function enc(path){ return String(path).split('/').map(encodeURIComponent).join('/'); }
  return {
    now: function(){ return Date.now(); },
    data: async function(){ const C = core(), d = Object.assign({}, await C.crmData(true)); try { Object.assign(d, await C.kvRead(EXTRA)); } catch (e) {} d.projects = arr(d.projects).filter(function(p){ return p && p.id != null && C.findProject(d, p.id); }); return d; },
    kvGet: base.kvGet, kvCas: base.kvCas,
    photosUpdate: async function(fn){ return core().kvListUpdate('gc_photos', fn); },
    storage: {
      get: base.storage.get, del: base.storage.del,
      signUpload: async function(bucket, path){ const r = await fetch(sbUrl() + '/storage/v1/object/upload/sign/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: '{}' }); const j = await r.json().catch(function(){ return {}; }); const u = s(j.url); if (!r.ok || !u) throw new Error('the file store did not open the upload (' + r.status + ')'); return sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; }
    },
    drive: { status: function(){ return DR.status(); }, folder: function(y, n, k){ return DR.folder(y, n, k); }, session: function(f, n, size, t, o){ return DR.uploadSession(f, n, size, t, o); }, meta: function(id){ return DR.meta(id); } },
    bell: async function(emails, o){ try { return await require('./stafftext.js').bell(emails, o); } catch (e) { return { added: [] }; } },
    origin: function(){ return (s(process.env.URL) || s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
  };
}

/* ── ledger ── */
function ledger(v){ const L = obj(v); L.v = 1; L.rules = CORE.rulesOf(L.rules); L.runs = obj(L.runs); L.done = obj(L.done); L.index = obj(L.index); L.marks = Array.isArray(L.marks) ? L.marks : []; L.log = Array.isArray(L.log) ? L.log : []; return L; }
function logIn(L, at, what, who){ L.log.push({ at: at, what: s(what).slice(0, 300), who: s(who) }); if (L.log.length > 600) L.log = L.log.slice(-600); }
async function update(D, fn){ let res; await D.kvCas(KEY, function(v){ const L = ledger(v); res = fn(L); return res === false ? undefined : L; }); return res; }
function runOf(L, qid){ const r = L.runs[qid] = obj(L.runs[qid]); r.practice = Array.isArray(r.practice) ? r.practice : []; return r; }
function adminsOf(data){ return arr(data.users).filter(function(u){ return u.active !== false && u.departed !== true && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)) && (/^(admin|administrator|owner)\b/i.test(s(u.role)) || low(u.payType) === 'owner') && /@/.test(s(u.email)); }).map(function(u){ return low(u.email); }); }
function roleOf(who){ const R = require('./staff-role.js'); const mkt = who && (who.marketing === true || /marketing/i.test(s(who.role)) || low(who.profile) === 'marketing'); return { admin: !!R.isAdmin(who), mkt: !!mkt }; }

/* the cut-off a run uses: practice = today (the quarter so far); real = the quarter end (only once it has come) */
function cutoffOf(L, qid, practice, today){
  const q = CORE.quarterById(qid); if (!q) return { error: 'Which quarter?' };
  if (practice) return { cutoff: today < q.end ? today : q.end, q: q };
  if (today < q.end) return { error: 'The ' + qid + ' archive can be built on ' + CORE.fmtDay(q.end) + ' (the quarter end). Use 🧪 Practice archive until then.' };
  if (qid < L.rules.firstQuarter) return { error: 'The first real archive is ' + L.rules.firstQuarter + '.' };
  return { cutoff: q.end, q: q };
}
function packsFor(data, pids, rules, kind){ const P = {}; arr(data.projects).forEach(function(p){ P[s(p.id)] = p; }); return pids.map(function(pid){ return P[pid] ? CORE.jobPack(P[pid], data, rules, kind) : null; }).filter(Boolean); }
/* the data check (no file bytes): money to the cent, file records with no stored file */
function preflight(data, cutoff, rules, kind){
  const sc = CORE.scope(data, cutoff, rules, kind), packs = packsFor(data, sc.jobs.map(function(j){ return j.pid; }), rules, kind), problems = [];
  let files = 0, bytes = 0, links = 0;
  packs.forEach(function(x){
    if (x.recon && !x.recon.ok) x.recon.why.forEach(function(w){ problems.push({ what: 'money does not reconcile: ' + w, pid: x.pid, job: x.name }); });
    x.files.forEach(function(f){ if (f.missing) problems.push({ what: 'a file record has no stored file: ' + f.name, pid: x.pid, job: x.name }); else { files++; bytes += f.size || 0; } });
    links += arr(x.links).length;
  });
  return { at: '', cutoff: cutoff, kind: kind, jobs: packs.length, files: files, bytes: bytes, links: links, kept: sc.kept.length, leads: sc.leads.length, problems: problems.slice(0, 200), problemCount: problems.length, ok: !problems.length };
}

/* ════ the daily sweep ════ */
async function tick(D){
  const now = D.now(), at = iso(now), today = centralDay(now), out = { today: today, runs: [], removed: 0 };
  const L0 = ledger(await D.kvGet(KEY)), dues = CORE.due(today, L0.done, L0.rules);
  let data = null;
  for (const d of dues) {
    data = data || await D.data();
    const pf = { docs: preflight(data, d.cutoff, L0.rules, 'docs'), photos: preflight(data, d.cutoff, L0.rules, 'photos') };
    pf.docs.at = pf.photos.at = at;
    await update(D, function(L){ if (L.done[d.key]) return false; L.done[d.key] = at; const r = runOf(L, d.qid);
      if (d.kind === 'practice') { r.practice.push({ at: at, cutoff: d.cutoff, auto: true, preflight: pf }); if (r.practice.length > 12) r.practice = r.practice.slice(-12); }
      else { ['docs', 'photos'].forEach(function(k){ r[k] = Object.assign(obj(r[k]), { state: obj(r[k]).state && /scheduled|removed/.test(r[k].state) ? r[k].state : 'due', cutoff: d.cutoff, preflight: pf[k], dueAt: at }); }); }
      L.pending = { kind: d.kind, qid: d.qid, cutoff: d.cutoff, at: at };
      logIn(L, at, (d.kind === 'practice' ? '🧪 practice check ' : '🗄 quarter-end check ') + d.qid + ': ' + pf.docs.jobs + ' jobs, ' + pf.docs.files + ' files, ' + pf.photos.files + ' photos, ' + (pf.docs.problemCount + pf.photos.problemCount) + ' problem(s)', 'server'); });
    const n = pf.docs.problemCount + pf.photos.problemCount;
    await D.bell(adminsOf(data), { key: 'qarchive:' + d.key, kind: 'qarchive',
      title: (d.kind === 'practice' ? '🧪 Practice archive ' : '🗄 Quarterly archive ready to build — ') + d.qid + ': ' + pf.docs.jobs + ' jobs · ' + pf.docs.files + ' files' + (n ? ' · ' + n + ' to fix' : ' · totals match'),
      body: (d.kind === 'practice' ? 'Nothing is removed. ' : '') + 'Open ⚙ Admin → 🗄 Quarterly archive: it builds and verifies the ZIP on your computer.' + (n ? ' Fix the listed problems during the quarter.' : ''), link: '#gcadm=qarchive' });
    out.runs.push({ kind: d.kind, qid: d.qid, problems: n });
  }
  /* removal after the 30-day window */
  for (const qid of Object.keys(L0.runs)) for (const kind of ['docs', 'photos']) {
    const r = obj(L0.runs[qid])[kind]; if (!r || r.state !== 'scheduled' || !(s(r.removeOn) && today >= r.removeOn)) continue;
    data = data || await D.data();
    const F = obj(await D.kvGet(FKEY(qid, kind))), entry = { kind: kind, zip: r.zip, files: arr(F.files) };
    const res = CORE.removable(entry, data, today, L0.rules), del = res.del, done = {};
    let freed = 0;
    for (let i = 0; i < del.length; i += 100) {
      const chunk = del.slice(i, i + 100), byBucket = {};
      chunk.forEach(function(f){ const m = /^sb:([^/]+)\/(.+)$/.exec(s(f.ref)); if (m) (byBucket[m[1]] = byBucket[m[1]] || []).push({ f: f, path: m[2] }); });
      for (const b of Object.keys(byBucket)) { try { await D.storage.del(b, byBucket[b].map(function(x){ return x.path; })); byBucket[b].forEach(function(x){ done[x.f.src + ':' + x.f.id] = 1; freed += +x.f.size || 0; }); } catch (e) { out.error = s(e && e.message); } }
    }
    const kept = {}; res.keep.forEach(function(k){ kept[k.f.src + ':' + k.f.id] = k.why; });
    await D.kvCas(FKEY(qid, kind), function(v){ const G = obj(v); G.files = arr(G.files).map(function(f){ const k = f.src + ':' + f.id; if (done[k]) return Object.assign({}, f, { removed: at }); if (kept[k] && !f.removed) return Object.assign({}, f, { kept: kept[k], cancelled: true }); return f; }); return G; });
    /* a kept file's stub comes off its record (photos here; documents through the next Admin page — marks) */
    const keptList = res.keep.map(function(k){ return k.f; });
    if (keptList.some(function(f){ return f.src === 'gc_photos'; })) await stubsOff(D, keptList.filter(function(f){ return f.src === 'gc_photos'; }).map(function(f){ return f.id; }));
    await update(D, function(L){ const x = runOf(L, qid)[kind]; if (!x) return false; x.state = 'removed'; x.removedAt = at; x.removedFiles = Object.keys(done).length; x.freed = freed; x.keptFiles = keptList.length;
      keptList.filter(function(f){ return f.src === 'projectDocs'; }).forEach(function(f){ L.marks.push({ op: 'clear', id: f.id, zip: x.zip }); });
      if (L.marks.length > 5000) L.marks = L.marks.slice(-5000);
      logIn(L, at, '🗑 ' + qid + ' ' + kind + ': ' + Object.keys(done).length + ' file(s) removed from storage (' + fmtSize(freed) + ')' + (keptList.length ? ', ' + keptList.length + ' kept (job reopened / file used elsewhere)' : ''), 'server'); });
    out.removed += Object.keys(done).length;
    await D.bell(adminsOf(data), { key: 'qarchive:removed:' + qid + ':' + kind, kind: 'qarchive', title: '🗄 ' + qid + (kind === 'photos' ? ' photos' : ' documents') + ': ' + Object.keys(done).length + ' files removed from storage (' + fmtSize(freed) + ' freed)', body: 'They are in ' + r.zip + ' on the company computer. Restore any file from ⚙ Admin → 🗄 Quarterly archive or the job page.', link: '#gcadm=qarchive' });
  }
  return out;
}
async function stubsOff(D, ids){
  const want = {}; ids.forEach(function(id){ want[s(id)] = 1; });
  return D.photosUpdate(function(l){ let n = 0; const out = l.map(function(x){ if (x && want[s(x.id)] && x.qArchive) { n++; const c = Object.assign({}, x); delete c.qArchive; return c; } return x; });
    return n ? { list: out, check: function(a){ return !a.some(function(x){ return x && want[s(x.id)] && x.qArchive; }); } } : null; });
}

/* ════ the CRM page's door (Admins) ════ */
async function act(D, who, b){
  const a = s(b.action), R = roleOf(who), now = D.now(), at = iso(now), today = centralDay(now), name = s(who && (who.name || who.email));
  if (a === 'mkt-keep') {   /* ⭐ Keep for marketing (Admins and the Marketing Manager) */
    if (!R.admin && !R.mkt) return { code: 403, ok: false, error: 'Admins and marketing only.' };
    const ids = [].concat(b.ids || []).map(s).filter(Boolean).slice(0, 2000), on = b.on !== false, want = {}; ids.forEach(function(id){ want[id] = 1; });
    const r = await D.photosUpdate(function(l){ let n = 0; const out = l.map(function(x){ if (!x || !want[s(x.id)] || !!x.mktKeep === on) return x; n++; const c = Object.assign({}, x, on ? { mktKeep: true, mktKeepBy: name, mktKeepAt: at } : {}); if (!on) { delete c.mktKeep; delete c.mktKeepBy; delete c.mktKeepAt; } return c; });
      return n ? { list: out, check: function(a2){ return a2.filter(function(x){ return x && want[s(x.id)]; }).every(function(x){ return !!x.mktKeep === on; }); }, result: n } : null; });
    return { ok: r.ok !== false, changed: r.result || 0 };
  }
  if (!R.admin) return { code: 403, ok: false, error: 'The quarterly archive is for Admins.' };
  const L = ledger(await D.kvGet(KEY));
  let dataMemo = null; const data = async function(){ return dataMemo || (dataMemo = await D.data()); };

  if (a === 'state') {
    const q = CORE.quarterOf(today), drive = await D.drive.status().catch(function(e){ return { connected: false, setup: s(e && e.message) }; });
    let real = CORE.quarterOf(today) ; if (today !== real.end) real = CORE.prevQuarter(real);
    const readyReal = real.id >= L.rules.firstQuarter ? real.id : '';
    return { ok: true, today: today, rules: L.rules, defaults: CORE.DEFAULT_RULES, quarter: q, practiceDays: CORE.practiceDays(q), realQuarter: readyReal, nextReal: readyReal ? '' : CORE.quarterById(L.rules.firstQuarter).end,
      drive: { connected: !!drive.connected, account: s(drive.account) }, runs: L.runs, pending: L.pending || null, marks: L.marks.slice(-2000), log: L.log.slice(-40).reverse() };
  }
  if (a === 'rules') {
    const nr = CORE.rulesOf(Object.assign({}, L.rules, obj(b.rules)));
    await update(D, function(X){ X.rules = nr; logIn(X, at, 'rules saved', name); });
    return { ok: true, rules: nr };
  }
  if (a === 'scope' || a === 'packs') {
    const kind = kindOf(b.kind), c = cutoffOf(L, s(b.qid), !!b.practice, today); if (c.error) return { ok: false, error: c.error };
    const d = await data();
    if (a === 'scope') { const sc = CORE.scope(d, c.cutoff, L.rules, kind); return { ok: true, qid: c.q.id, kind: kind, practice: !!b.practice, cutoff: c.cutoff, name: CORE.zipBase(c.q.id, kind), jobs: sc.jobs, kept: sc.kept, leads: sc.leads, rules: L.rules }; }
    const sc = CORE.scope(d, c.cutoff, L.rules, kind), inScope = {}; sc.jobs.forEach(function(j){ inScope[j.pid] = 1; });
    const pids = [].concat(b.pids || []).map(s).filter(function(p){ return inScope[p]; }).slice(0, 25);
    const leadIds = {}; [].concat(b.leads || []).map(s).slice(0, 50).forEach(function(id){ leadIds[id] = 1; });
    const leads = kind === 'docs' ? sc.leads.filter(function(l){ return leadIds[l.id]; }).map(function(l){ const rec = arr(d.leads).find(function(x){ return s(x.id) === l.id; }); return rec ? Object.assign(CORE.leadPack(rec, d), { name: l.name, status: l.status, at: l.at, address: l.address }) : null; }).filter(Boolean) : [];
    let payroll = null; if (b.csv && kind === 'docs') payroll = CORE.csvs([], d, c.q.id, c.cutoff)['Accounting/payroll.csv'];
    return { ok: true, cutoff: c.cutoff, packs: packsFor(d, pids, L.rules, kind), leads: leads, payrollCsv: payroll };
  }
  if (a === 'report') {   /* the page's verification report (practice or real) */
    const kind = kindOf(b.kind), qid = s(b.qid), rep = obj(b.report), practice = !!b.practice;
    if (!CORE.quarterById(qid)) return { ok: false, error: 'Which quarter?' };
    const keep = { at: at, by: name, cutoff: s(b.cutoff), ok: rep.ok === true, summary: s(rep.summary).slice(0, 200), jobs: +rep.jobs || 0, files: +rep.files || 0, bytes: +rep.bytes || 0,
      problems: arr(rep.problems).slice(0, 200), problemCount: arr(rep.problems).length, parts: arr(b.parts).slice(0, 40).map(function(p){ return { name: s(p.name), size: +p.size || 0, sha256: s(p.sha256) }; }), links: +b.links || 0, kept: +b.kept || 0, removable: +b.removable || 0, freeBytes: +b.freeBytes || 0 };
    const jobs = arr(b.jobs).slice(0, 5000).map(function(j){ return { pid: s(j.pid), name: s(j.name).slice(0, 120), address: s(j.address).slice(0, 160), po: s(j.po).slice(0, 40), kind: kind }; });
    await update(D, function(X){ const r = runOf(X, qid);
      if (practice) { r.practice.push(Object.assign({ kind: kind }, keep)); if (r.practice.length > 12) r.practice = r.practice.slice(-12); }
      else { const cur = obj(r[kind]); if (/^(scheduled|removed)$/.test(cur.state)) return false;
        r[kind] = Object.assign(cur, { state: keep.ok ? 'verified' : 'failed', report: keep, zip: CORE.zipBase(qid, kind), cutoff: keep.cutoff });
        if (keep.ok) X.index[qid + ':' + kind] = jobs; }
      if (X.pending && X.pending.qid === qid && (practice ? X.pending.kind === 'practice' : X.pending.kind === 'real')) X.pending = null;
      logIn(X, at, (practice ? '🧪 practice ' : '🗄 ') + qid + ' ' + kind + ' verified: ' + keep.summary, name); });
    const d = await data();
    await D.bell(adminsOf(d), { key: 'qarchive:rep:' + qid + ':' + kind + ':' + at.slice(0, 16), kind: 'qarchive', title: (practice ? '🧪 Practice ' : '🗄 ') + CORE.zipBase(qid, kind) + ': ' + keep.summary, body: keep.ok ? (practice ? 'Practice only — nothing was removed.' : 'Save the ZIP on the company computer, then tap ✅ Saved — remove files from storage.') : keep.problemCount + ' problem(s) listed on ⚙ Admin → 🗄 Quarterly archive.', link: '#gcadm=qarchive' });
    return { ok: true, saved: keep };
  }
  if (a === 'confirm-files') {   /* the verified files, in batches, before ✅ Saved */
    const kind = kindOf(b.kind), qid = s(b.qid), r = obj(obj(L.runs[qid])[kind]);
    if (r.state !== 'verified') return { ok: false, error: 'Verify the ZIP first (100% is required).' };
    const files = arr(b.files).slice(0, 1000).map(function(f){ return { src: f.src === 'gc_photos' ? 'gc_photos' : 'projectDocs', id: s(f.id), pid: s(f.pid), ref: s(f.ref), sha256: low(f.sha256), size: +f.size || 0, path: s(f.path), name: s(f.name), thumb: /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(f.thumb)) ? s(f.thumb) : '' }; })
      .filter(function(f){ return f.id && /^[0-9a-f]{64}$/.test(f.sha256) && /^sb:/.test(f.ref); });
    await D.kvCas(FKEY(qid, kind), function(v){ const G = obj(v); if (b.first) G.files = []; G.files = arr(G.files).concat(files); G.zip = CORE.zipBase(qid, kind); return G; });
    return { ok: true, added: files.length };
  }
  if (a === 'confirm') {   /* "✅ Saved — remove files from storage" */
    const kind = kindOf(b.kind), qid = s(b.qid), r = obj(obj(L.runs[qid])[kind]);
    if (r.state !== 'verified' || !obj(r.report).ok) return { ok: false, error: 'Only a ZIP verified 100% can be removed from the CRM.' };
    const F = obj(await D.kvGet(FKEY(qid, kind))), files = arr(F.files);
    if (!files.length || files.length !== (+b.total || 0) || files.length !== (+obj(r.report).removable || 0)) return { ok: false, error: 'The file list does not match the verified ZIP (' + files.length + ' ≠ ' + (+obj(r.report).removable || 0) + ') — build again.' };
    const removeOn = CORE.ymd(new Date(Date.parse(today + 'T12:00:00Z') + L.rules.windowDays * 864e5).toISOString()), zip = CORE.zipBase(qid, kind);
    const stub = function(f){ return { zip: zip, path: f.path, sha256: f.sha256, size: f.size, at: at, removeOn: removeOn, state: 'scheduled', qid: qid, kind: kind, thumb: f.thumb || undefined }; };
    const ph = files.filter(function(f){ return f.src === 'gc_photos'; }), want = {}; ph.forEach(function(f){ want[f.id] = f; });
    if (ph.length) { const pr = await D.photosUpdate(function(l){ let n = 0; const out = l.map(function(x){ const f = x && want[s(x.id)]; if (!f) return x; n++; return Object.assign({}, x, { qArchive: stub(f) }, f.thumb ? { thumbRef: f.thumb } : {}); });   /* the small copy stays for marketing */
        return n ? { list: out, check: function(a2){ return a2.filter(function(x){ return x && want[s(x.id)]; }).every(function(x){ return x.qArchive && x.qArchive.zip === zip; }); } } : null; });
      if (pr && pr.ok === false) return { ok: false, error: 'Could not mark the photos (' + s(pr.error) + ') — try again.' }; }
    let freed = 0; files.forEach(function(f){ freed += f.size; });
    await update(D, function(X){ const x = runOf(X, qid)[kind]; x.state = 'scheduled'; x.confirmedAt = at; x.confirmedBy = name; x.removeOn = removeOn; x.files = files.length; x.bytes = freed; x.zip = zip;
      logIn(X, at, '✅ ' + zip + ' saved on the company computer — ' + files.length + ' file(s) (' + fmtSize(freed) + ') scheduled for removal on ' + removeOn, name); });
    return { ok: true, removeOn: removeOn, zip: zip, docStubs: files.filter(function(f){ return f.src === 'projectDocs'; }).map(function(f){ return { id: f.id, stub: stub(f) }; }) };
  }
  if (a === 'cancel') {   /* ↩ Cancel inside the 30-day window */
    const kind = kindOf(b.kind), qid = s(b.qid), r = obj(obj(L.runs[qid])[kind]);
    if (r.state !== 'scheduled') return { ok: false, error: 'Nothing is scheduled for removal.' };
    if (today >= s(r.removeOn)) return { ok: false, error: 'The window has passed; restore files from the ZIP instead.' };
    const F = obj(await D.kvGet(FKEY(qid, kind))), files = arr(F.files);
    await stubsOff(D, files.filter(function(f){ return f.src === 'gc_photos'; }).map(function(f){ return f.id; }));
    await D.kvCas(FKEY(qid, kind), function(v){ const G = obj(v); G.files = arr(G.files).map(function(f){ return Object.assign({}, f, { cancelled: true }); }); return G; });
    await update(D, function(X){ const x = runOf(X, qid)[kind]; x.state = 'cancelled'; x.cancelledAt = at; x.cancelledBy = name; logIn(X, at, '↩ ' + x.zip + ': removal cancelled — every file stays in the CRM', name); });
    return { ok: true, docIds: files.filter(function(f){ return f.src === 'projectDocs'; }).map(function(f){ return f.id; }) };
  }
  if (a === 'files') {   /* a job's archived files (job page / restore) */
    const pid = s(b.pid), out = [];
    for (const k of Object.keys(L.runs)) for (const kind of ['docs', 'photos']) { const r = obj(L.runs[k])[kind]; if (!r || !/^(scheduled|removed)$/.test(r.state)) continue;
      const F = obj(await D.kvGet(FKEY(k, kind))); arr(F.files).forEach(function(f){ if (f.pid === pid && !f.cancelled && !f.restored) out.push(Object.assign({ qid: k, kind: kind, zip: r.zip, removeOn: r.removeOn, removed: !!f.removed }, f)); }); }
    return { ok: true, files: out };
  }
  if (a === 'restore-sign' || a === 'restore-done') {   /* "Restore file": the SHA-256 must match the archived one */
    const kind = kindOf(b.kind), qid = s(b.qid), F = obj(await D.kvGet(FKEY(qid, kind))), f = arr(F.files).find(function(x){ return x.src === s(b.src) && x.id === s(b.id); });
    if (!f) return { ok: false, error: 'That file is not in this archive.' };
    if (a === 'restore-sign' && low(b.sha256) !== f.sha256) return { ok: false, refused: true, error: 'This is not the archived file — its SHA-256 fingerprint does not match. Pick the file from ' + s(F.zip) + '.' };
    const m = /^sb:([^/]+)\/(.+)$/.exec(f.ref); if (!m) return { ok: false, error: 'No stored file on that record.' };
    if (a === 'restore-sign') {
      if (!f.removed) { const cur = await D.storage.get(m[1], m[2]); if (cur && sha256(cur) === f.sha256) return { ok: true, inStorage: true }; }
      return { ok: true, url: await D.storage.signUpload(m[1], m[2]) };
    }
    const back = await D.storage.get(m[1], m[2]);
    if (!back || sha256(back) !== f.sha256) { if (back) { try { await D.storage.del(m[1], [m[2]]); } catch (e) {} } return { ok: false, refused: true, error: 'The uploaded file does not match the archived SHA-256 — it was not kept.' }; }
    await D.kvCas(FKEY(qid, kind), function(v){ const G = obj(v); G.files = arr(G.files).map(function(x){ return x.src === f.src && x.id === f.id ? Object.assign({}, x, { restored: at, restoredBy: name }) : x; }); return G; });
    if (f.src === 'gc_photos') await stubsOff(D, [f.id]);
    await update(D, function(X){ logIn(X, at, '↩ restored ' + f.path + ' (' + qid + ') — SHA-256 matches', name); });
    return { ok: true, restored: f.id, src: f.src };
  }
  if (a === 'search') {   /* "Find in archives" */
    const q = low(b.q); if (q.length < 2) return { ok: true, hits: [] };
    const hits = []; Object.keys(L.index).forEach(function(k){ const p = k.split(':'); arr(L.index[k]).forEach(function(j){ if (low(j.name + ' ' + j.address + ' ' + j.po).indexOf(q) >= 0) hits.push(Object.assign({ qid: p[0], kind: p[1], zip: CORE.zipBase(p[0], p[1]), state: obj(obj(L.runs[p[0]])[p[1]]).state || '' }, j)); }); });
    return { ok: true, hits: hits.slice(0, 100) };
  }
  if (a === 'marks-done') { const ids = {}; [].concat(b.ids || []).map(s).forEach(function(id){ ids[id] = 1; }); await update(D, function(X){ const n = X.marks.length; X.marks = X.marks.filter(function(m){ return !ids[m.id]; }); return X.marks.length === n ? false : true; }); return { ok: true }; }
  if (a === 'drive-start' || a === 'drive-done') {   /* the copy in the company Google Drive (jobarchive's connection) */
    const st = await D.drive.status().catch(function(){ return {}; });
    if (!st.connected) return { ok: false, notConnected: true, error: 'Google Drive is not connected (💎 → 📦 Archive → 🔌 Connect Google Drive, an Owner).' };
    const qid = s(b.qid), kind = kindOf(b.kind), nm = s(b.name);
    if (!/^GrayCo-(Archive|Photos)-\d{4}-Q[1-4](-part\d+-of-\d+)?\.zip$/.test(nm)) return { ok: false, error: 'Bad name.' };
    if (a === 'drive-start') { const fo = await D.drive.folder(qid.slice(0, 4), 'Quarterly archives', 'qarchive'); return { ok: true, url: await D.drive.session(fo.id, nm, +b.size || 0, 'application/zip', D.origin()), folder: fo.url }; }
    const mt = await D.drive.meta(s(b.fileId)).catch(function(){ return null; });
    if (!mt || +mt.size !== (+b.size || -1)) return { ok: false, error: 'The Drive copy is not complete (size differs) — try again.' };
    await update(D, function(X){ const x = runOf(X, qid)[kind] = obj(runOf(X, qid)[kind]); x.drive = arr(x.drive).filter(function(d){ return d.name !== nm; }).concat([{ name: nm, id: s(mt.id), size: +mt.size, link: s(mt.webViewLink), at: at }]); logIn(X, at, '☁ ' + nm + ' copied to Google Drive', name); });
    return { ok: true, link: s(mt.webViewLink) };
  }
  return { code: 400, ok: false, error: 'Unknown action' };
}

module.exports = { KEY, FKEY, EXTRA, realDeps, tick, act, preflight, centralDay, _t: { sha256 } };
