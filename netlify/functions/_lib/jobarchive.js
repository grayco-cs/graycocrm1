/* netlify/functions/_lib/jobarchive.js — patch JOBARCHIVE: the quarterly archive of finished jobs' FILES into the company Google
   Drive (owner decisions 12/14, revised: no PM e-mail / download step). All job DATA stays in the CRM forever; only file objects
   leave CRM storage, and only after the job's ZIP is safely in Google Drive and checked. Rules: /jobarchive-core.js.

   FLOW (ledger gc_kv "gc_jobarchive" = { v, jobs: { pid: entry }, batches: { id: batch }, log: [] };
         each job's file list in gc_kv "gc_jobarchive__<pid>"):
     tick (daily, jobarchive-scheduled.js → jobarchive-background.js)
       · Google Drive not connected → nothing (the 📦 Archive page says "Connect Google Drive");
       · on / after the 5th day after a quarter end, once per quarter: the jobs whose run date has come (PM closeout or Admin waiver /
         last payment + 3 months, rounded up to the quarter end, + 5 days) → "waiting" (Admin approval card + one admin To-Do /
         staff e-mail), or "skipped" with the reasons (anything still open);
       · temporary restore copies (bucket crm-archive, tmp/) older than a day are deleted.
     approve (Admin) / now (Admin, "Archive this job now") → build (background):
       1. re-check every blocker; 2. one ZIP per job (parts of ≤ JOBARCHIVE_PART_MB, default 45 MB, only for huge jobs) organized by
       the job's folders, with manifest.csv; 3. upload each part + manifest.csv to "GrayCo Job Archives/<year>/<Job name – PO#>/";
       4. verify each upload: Drive file id + size + MD5 = ours; 5. only then delete the job's file objects from CRM storage —
       EXCEPT any file published to the customer portal (customers keep every paper of every job) and any file another record still
       uses; 6. every record stays, marked "Archived <date> — Google Drive" with the Drive folder link (staff only).
     restore: the page reads the ZIP (uploaded, or pulled from Drive through a 10-minute private copy) and puts each file back
       through manifest.csv; or single files go back into their records.
   Never contacts a customer or a sub. The approval notice is a staff e-mail (auto-common.staffMail: quiet hours, Away, staff-only). */
'use strict';
const crypto = require('crypto');
const zlib = require('zlib');
const CORE = require('../../../jobarchive-core.js');
const KEY = 'gc_jobarchive';
const FKEY = function(pid){ return 'gc_jobarchive__' + String(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); };
const BUCKET = 'crm-archive';
const EXTRA = ['schedule', 'gc_photos', 'gc_warranty_tickets', 'warrClaims', 'gc_approval_queue', 'gc_sign_requests', 'rfis', 'gc_submittals_index', 'invoicePayments'];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function iso(ms){ return new Date(ms).toISOString(); }
function centralDay(ms){ const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
function partMax(){ const n = parseFloat(process.env.JOBARCHIVE_PART_MB || ''); return (isFinite(n) && n >= 1 ? n : 45) * 1048576; }

/* ── ZIP (no dependencies): write (deflate or store) and read the central directory ─────────────────────────────── */
const CRC_T = (function(){ const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf){ let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function dosTime(d){ d = d || new Date(); return { t: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), d: ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() }; }
function zipBuild(entries, when){
  const parts = [], cen = []; let off = 0; const dt = dosTime(when);
  entries.forEach(function(e){
    const name = Buffer.from(e.path, 'utf8'), raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data), crc = e.crc != null ? e.crc : crc32(raw);
    let body = raw, method = 0;
    if (!/\.(jpe?g|png|gif|webp|heic|zip|rar|7z|mp4|mov|gz)$/i.test(e.path) && raw.length > 64) { const z = zlib.deflateRawSync(raw, { level: 6 }); if (z.length < raw.length) { body = z; method = 8; } }
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8); h.writeUInt16LE(dt.t, 10); h.writeUInt16LE(dt.d, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(method, 10); c.writeUInt16LE(dt.t, 12); c.writeUInt16LE(dt.d, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, name, body); cen.push(c, name); off += 30 + name.length + body.length;
  });
  const cd = Buffer.concat(cen), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat(parts.concat([cd, end]));
}
function zipList(buf){
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('not a ZIP (no directory)');
  const n = buf.readUInt16LE(e + 10), size = buf.readUInt32LE(e + 12); let p = buf.readUInt32LE(e + 16); const out = [];
  if (p + size > buf.length) throw new Error('ZIP directory out of range');
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP directory damaged');
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    out.push({ path: buf.slice(p + 46, p + 46 + nl).toString('utf8'), crc: buf.readUInt32LE(p + 16), csize: buf.readUInt32LE(p + 20), size: buf.readUInt32LE(p + 24), method: buf.readUInt16LE(p + 10), off: buf.readUInt32LE(p + 42) });
    p += 46 + nl + xl + cl;
  }
  return out;
}
function zipRead(buf, ent){
  const nl = buf.readUInt16LE(ent.off + 26), xl = buf.readUInt16LE(ent.off + 28), st = ent.off + 30 + nl + xl, body = buf.slice(st, st + ent.csize);
  return ent.method === 8 ? zlib.inflateRawSync(body) : body;
}
function sha256(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function md5(b){ return crypto.createHash('md5').update(b).digest('hex'); }

/* the background function's own signature (nothing else can start it) */
function secret(){ return 'gc-jobarchive|' + s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function bgSign(op, pids, ts){ return crypto.createHmac('sha256', secret() + '|bg').update(op + '|' + [].concat(pids || []).join(',') + '|' + ts).digest('hex'); }
function bgOk(op, pids, ts, sig){ if (!(Math.abs(Date.now() - (+ts || 0)) < 15 * 60e3)) return false; const a = Buffer.from(bgSign(op, pids, ts)), b = Buffer.from(s(sig)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ── the real connections (tests pass their own D) ─────────────────────────────────────────────────────────────── */
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
function enc(path){ return String(path).split('/').map(encodeURIComponent).join('/'); }
function realDeps(){
  const core = function(){ return require('../portal.js')._core; };
  const DR = require('./jobarchive-drive.js');
  async function kvRow(key){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: SH() }); if (!r.ok) throw new Error('gc_kv read ' + r.status); const a = await r.json(); return a && a[0] ? { value: obj(a[0].value), at: s(a[0].updated_at) } : { value: {}, at: '' }; }
  async function kvPut(key, value){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: SH({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: key, value: JSON.stringify(value), updated_at: new Date().toISOString() }) }); if (!r.ok) throw new Error('gc_kv write ' + r.status); return true; }
  return {
    now: function(){ return Date.now(); },
    data: async function(){ const C = core(), d = Object.assign({}, await C.crmData(true)); try { Object.assign(d, await C.kvRead(EXTRA)); } catch (e) {} d.projects = arr(d.projects).filter(function(p){ return p && p.id != null && C.findProject(d, p.id); }); return d; },
    kvGet: async function(key){ return (await kvRow(key)).value; },
    kvCas: async function(key, fn){
      for (let t = 0; t < 6; t++) {
        const cur = await kvRow(key), next = fn(JSON.parse(JSON.stringify(cur.value)));
        if (next === undefined || next === null) return cur.value;
        const again = await kvRow(key); if (again.at !== cur.at) { await new Promise(function(r){ setTimeout(r, 150 + 200 * t); }); continue; }
        await kvPut(key, next); return next;
      }
      throw new Error('the archive list is busy — try again');
    },
    photosMark: async function(ids, mark){ const C = core(); return C.kvListUpdate('gc_photos', function(l){ let n = 0; const out = l.map(function(x){ if (x && ids.indexOf(s(x.id)) >= 0 && !x.fileArchive) { n++; return Object.assign({}, x, { fileArchive: mark }); } return x; }); return n ? { list: out, check: function(a){ return a.filter(function(x){ return x && ids.indexOf(s(x.id)) >= 0 && x.fileArchive; }).length >= n; } } : null; }); },
    /* is this file published to the customer portal? (the portal's own rules; a doubt keeps the file) */
    published: function(data, f){
      try {
        const C = core(), shownEst = {}; arr(data.estimates).forEach(function(e){ shownEst[s(e.id)] = 1; });
        if (f.kind === 'photo') { const r = arr(data.gc_photos).find(function(x){ return s(x.id) === f.id; }) || {}; return r.shared === true || (r.shared == null && s(r.tag) !== 'Damage'); }
        const d = arr(data.projectDocs).find(function(x){ return s(x.id) === f.id; }); if (!d) return false;
        return !!(C.docShown(d, f.pid, shownEst) || C.insDocShown(d, f.pid, shownEst));
      } catch (e) { return true; }
    },
    storage: {
      get: async function(bucket, path){ const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { headers: SH() }); if (r.status === 404 || r.status === 400) return null; if (!r.ok) throw new Error('the file store answered ' + r.status); return Buffer.from(await r.arrayBuffer()); },
      put: async function(bucket, path, buf, type){ const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': type || 'application/zip', 'x-upsert': 'true' }), body: buf }); if (!r.ok) throw new Error('could not store the copy (' + r.status + ') — run docs/jobarchive.sql first'); return true; },
      del: async function(bucket, paths){ if (!paths.length) return 0; const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket, { method: 'DELETE', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) }); if (!r.ok) throw new Error('the file store answered ' + r.status); const j = await r.json().catch(function(){ return []; }); return Array.isArray(j) ? j.length : 0; },
      sign: async function(bucket, path, secs){ const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: secs || 600 }) }); const j = await r.json().catch(function(){ return {}; }); const u = s(j.signedURL || j.signedUrl); if (!r.ok || !u) throw new Error('could not sign (' + r.status + ')'); return sbUrl() + '/storage/v1' + (u.charAt(0) === '/' ? u : '/' + u); }
    },
    drive: { status: function(){ return DR.status(); }, folder: function(y, n, pid){ return DR.folder(y, n, pid); }, upload: function(f, n, b, t){ return DR.upload(f, n, b, t); }, meta: function(id){ return DR.meta(id); }, download: function(id){ return DR.download(id); } },
    mail: async function(to, subject, html){ const A = require('./auto-common.js'); return A.staffMail(to, subject, A.shell(subject, html)); },
    todo: async function(id, label, note){ try { return await core().officeTodo(id, label, note, { kind: 'jobarchive' }); } catch (e) { return false; } },
    invoicePdf: function(doc){ return require('./invoice-pdf.js').build(doc); },
    kick: async function(op, pids){ const ts = Date.now(), base = (s(process.env.URL) || s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); try { await fetch(base + '/.netlify/functions/jobarchive-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op, pids: pids || [], ts: ts, sig: bgSign(op, pids || [], ts) }) }); return true; } catch (e) { return false; } }
  };
}

/* ── ledger helpers ── */
function ledger(v){ const L = obj(v); L.v = 2; L.jobs = obj(L.jobs); L.batches = obj(L.batches); L.log = Array.isArray(L.log) ? L.log : []; L.tmp = Array.isArray(L.tmp) ? L.tmp : []; return L; }
function logIn(L, at, what, pid, who){ L.log.push({ at: at, what: s(what).slice(0, 300), pid: s(pid), who: s(who) }); if (L.log.length > 2000) L.log = L.log.slice(-2000); }
async function update(D, fn){ let res; await D.kvCas(KEY, function(v){ const L = ledger(v); res = fn(L); return res === false ? undefined : L; }); return res; }
function summary(files){ const a = arr(files); return { count: a.length, bytes: a.reduce(function(t, f){ return t + (+f.size || 0); }, 0) }; }
function proj(data, pid){ return arr(data.projects).find(function(p){ return s(p.id) === s(pid); }) || null; }
function jobLabel(p, e){ return [s((p && (p.autoPO || p.po)) || (e && e.po)), s((p && p.name) || (e && e.name))].filter(Boolean).join(' ') || 'job'; }
function jobFolder(p){ const n = s(p && (p.name || p.title)) || 'Job', po = s(p && (p.autoPO || p.po)); return (n + (po ? ' – ' + po : '')).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 120); }
async function driveOn(D){ try { const st = await D.drive.status(); return st && st.connected ? st : null; } catch (e) { return null; } }

/* ════ tick: the daily run ═══════════════════════════════════════════════════════════════════════════════════════ */
async function tick(D){
  const now = D.now(), at = iso(now), today = centralDay(now), run = CORE.currentRun(today), out = { at: at, today: today, quarter: run.quarter, batch: null, tmpDeleted: 0 };
  /* temporary restore copies (a day) */
  const L0 = ledger(await D.kvGet(KEY)), old = L0.tmp.filter(function(t){ return now - Date.parse(t.at) > 864e5; });
  if (old.length) { try { out.tmpDeleted = await D.storage.del(BUCKET, old.map(function(t){ return t.path; })); } catch (e) {} await update(D, function(L){ L.tmp = L.tmp.filter(function(t){ return !old.some(function(o){ return o.path === t.path; }); }); }); }
  if (!(await driveOn(D))) { out.drive = 'not connected — nothing archived'; return out; }
  if (!run.due || L0.batches[run.quarter]) return out;
  const data = await D.data(), add = { waiting: [], skipped: [] };
  for (const p of arr(data.projects)) {
    const cur = L0.jobs[s(p.id)]; if (cur && /^(waiting|approved|building|archived|restored)$/.test(cur.state)) continue;   /* a restored job stays restored */
    const ev = CORE.evaluate(p, data, today); if (!ev.sched || ev.sched.runOn > today) continue;
    if (ev.blockers.length) { add.skipped.push({ pid: ev.pid, why: ev.blockers, name: ev.name, po: ev.po }); continue; }
    const f = summary(CORE.jobFiles(ev.pid, data));
    add.waiting.push({ pid: ev.pid, name: ev.name, po: ev.po, pm: ev.pm, finished: ev.finished, runOn: ev.sched.runOn, files: f.count, bytes: f.bytes });
  }
  await update(D, function(L){
    if (L.batches[run.quarter]) return false;
    L.batches[run.quarter] = { id: run.quarter, quarterEnd: run.quarterEnd, createdAt: at, pids: add.waiting.map(function(x){ return x.pid; }), skipped: add.skipped.map(function(x){ return x.pid; }) };
    add.waiting.forEach(function(x){ L.jobs[x.pid] = Object.assign({}, L.jobs[x.pid] || {}, x, { state: 'waiting', batch: run.quarter, at: at, error: '' }); });
    add.skipped.forEach(function(x){ L.jobs[x.pid] = Object.assign({}, L.jobs[x.pid] || {}, x, { state: 'skipped', batch: run.quarter, at: at }); });
    logIn(L, at, 'quarterly batch ' + run.quarter + ': ' + add.waiting.length + ' waiting for approval, ' + add.skipped.length + ' skipped', '', 'server');
  });
  out.batch = { waiting: add.waiting.length, skipped: add.skipped.length };
  if (add.waiting.length) {
    const tot = add.waiting.reduce(function(t, x){ return { n: t.n + x.files, b: t.b + x.bytes }; }, { n: 0, b: 0 });
    await D.todo('jobarchive_' + run.quarter, '📦 Approve the quarterly file archive — ' + add.waiting.length + ' finished job(s)', '💎 → 📦 Archive: ' + tot.n + ' files (' + CORE.fmtSize(tot.b) + ') go to Google Drive. Nothing is removed until you approve.');
    const A = CORE.admins(data.users).map(function(a){ return a.email; });
    if (A.length) await D.mail(A, '📦 Quarterly file archive waiting for approval — ' + add.waiting.length + ' job(s)',
      '<p>The ' + esc(run.quarter) + ' file archive is ready for your approval: <b>' + add.waiting.length + '</b> finished job(s), ' + tot.n + ' files (' + esc(CORE.fmtSize(tot.b)) + ').' + (add.skipped.length ? ' ' + add.skipped.length + ' job(s) were skipped (something is still open).' : '') + '</p>' +
      '<p>Open the CRM → 💎 → <b>📦 Archive</b> to review and approve. Each job’s files then go into Google Drive (GrayCo Job Archives), are checked there, and only then leave CRM storage — files the customer portal shows stay. All job records stay in the CRM.</p>');
  }
  return out;
}

/* ════ build: ZIP → Google Drive → verify → remove (except portal papers) ═══════════════════════════════════════ */
async function fileBytes(D, f){
  if (f.where.kind === 'ref') return D.storage.get(f.where.bucket, f.where.path);
  if (f.where.kind === 'data') { const m = /^data:[^,]*?(;base64)?,([\s\S]*)$/.exec(f.where.value); if (!m) return null; return m[1] ? Buffer.from(m[2], 'base64') : Buffer.from(decodeURIComponent(m[2]), 'utf8'); }
  return null;
}
function invoicePdfs(D, p, data){
  const out = [];
  arr(data.invs).filter(function(i){ return s(i.pid || i.projectId) === s(p.id) && i.deleted !== true; }).forEach(function(i, k){
    try {
      const lines = arr(i.lines || i.items).map(function(l){ return { desc: s(l.desc || l.description || l.name), amt: +(l.amt != null ? l.amt : (l.amount != null ? l.amount : l.total)) || 0 }; });
      const buf = D.invoicePdf({ number: s(i.number || i.invNo || i.id), date: CORE.ymd(i.date || i.createdAt), due: CORE.ymd(i.due || i.dueDate), status: s(i.status), client: s(i.client || p.client || p.customer), job: s(p.name), jobAddress: s(p.address), po: s(p.autoPO), lines: lines, total: +i.total || +i.amount || 0, paid: +i.paid || 0, balance: +i.balance || 0, pm: s(p.pm) });
      const no = (s(i.number || i.invNo) || String(k + 1)).replace(/[\\\/:*?"<>|]+/g, '-');
      if (buf && buf.length) out.push({ id: '', kind: 'generated', folder: 'Invoices', name: 'Invoice ' + no + '.pdf', zipPath: 'Invoices/Invoice ' + no + ' (CRM copy).pdf', size: buf.length, by: 'CRM', at: CORE.ymd(i.date || i.createdAt), bytes: buf });
    } catch (e) {}
  });
  return out;
}
async function build(D, pids, who){
  const now = D.now(), at = iso(now), today = centralDay(now), res = [];
  if (!(await driveOn(D))) return [{ ok: false, error: 'Google Drive is not connected' }];
  const data = await D.data();
  for (const pid of [].concat(pids || [])) {
    const e0 = ledger(await D.kvGet(KEY)).jobs[pid];
    if (!e0 || e0.state !== 'approved') { res.push({ pid: pid, skipped: 'not approved' }); continue; }
    const p = proj(data, pid), why = p ? CORE.blockers(p, data, today) : ['the job is gone'];
    if (why.length) { await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; Object.assign(x, { state: 'skipped', why: why, at: at }); logIn(L, at, 'skipped at build: ' + why.join('; '), pid, 'server'); }); res.push({ pid: pid, skipped: why }); continue; }
    await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; x.state = 'building'; x.buildStartedAt = at; x.error = ''; });
    try { res.push(Object.assign({ pid: pid }, await archiveJob(D, data, p, at, who))); }
    catch (x) {
      await update(D, function(L){ const y = L.jobs[pid]; if (!y) return false; y.state = 'failed'; y.error = s(x && x.message).slice(0, 200); logIn(L, at, 'not archived (nothing removed): ' + y.error, pid, 'server'); });
      res.push({ pid: pid, ok: false, error: s(x && x.message) });
    }
  }
  return res;
}
async function archiveJob(D, data, p, at, who){
  const pid = s(p.id), files = CORE.jobFiles(pid, data), got = [], missing = [];
  for (const f of files) { const b = await fileBytes(D, f).catch(function(){ return null; }); if (!b) { missing.push({ id: f.id, name: f.name, folder: f.folder }); continue; } got.push(Object.assign({}, f, { bytes: b, size: b.length, crc: crc32(b), sha256: sha256(b) })); }
  invoicePdfs(D, p, data).forEach(function(g){ g.crc = crc32(g.bytes); g.sha256 = sha256(g.bytes); got.push(g); });
  const max = partMax(), groups = [[]]; let size = 0;
  got.forEach(function(f){ if (size + f.size > max && groups[groups.length - 1].length) { groups.push([]); size = 0; } groups[groups.length - 1].push(f); size += f.size; f.part = groups.length; });
  /* 1 · the Drive folder: GrayCo Job Archives/<year finished>/<Job name – PO#> */
  const ev = CORE.evaluate(p, data, at.slice(0, 10)), year = (ev.finished || at).slice(0, 4), name = jobFolder(p);
  const folder = await D.drive.folder(year, name, pid);
  /* 2 · upload each part + manifest.csv, 3 · verify each upload (id + size + MD5) */
  const up = [], stamp = at.slice(0, 10);
  async function put(fname, buf, type){
    const r = await D.drive.upload(folder.id, fname, buf, type);
    const m = await D.drive.meta(r.id);
    if (!m || m.trashed || s(m.id) !== s(r.id) || +m.size !== buf.length || low(m.md5Checksum) !== md5(buf)) throw new Error('Google Drive copy of ' + fname + ' did not check out (size / checksum)');
    up.push({ name: fname, id: r.id, size: buf.length, md5: md5(buf), link: s(m.webViewLink || r.webViewLink) }); return r.id;
  }
  const parts = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], entries = g.map(function(f){ return { path: f.zipPath, data: f.bytes, crc: f.crc }; });
    entries.push({ path: 'manifest.csv', data: Buffer.from('﻿' + CORE.manifestCsv(g), 'utf8') });
    const zip = zipBuild(entries, new Date(Date.parse(at))), zname = name + ' — files ' + stamp + (groups.length > 1 ? ' (part ' + (i + 1) + ' of ' + groups.length + ')' : '') + '.zip';
    /* the ZIP itself must read back: every file with its CRC-32 */
    const by = {}; zipList(zip).forEach(function(z){ by[z.path] = z; }); g.forEach(function(f){ const z = by[f.zipPath]; if (!z || z.crc !== f.crc || z.size !== f.size) throw new Error('the ZIP did not check out (' + f.name + ')'); });
    const id = await put(zname, zip, 'application/zip');
    parts.push({ n: i + 1, name: zname, driveId: id, size: zip.length, sha256: sha256(zip), count: g.length });
  }
  await put('manifest.csv', Buffer.from('﻿' + CORE.manifestCsv(got), 'utf8'), 'text/csv');
  /* 4 · remove from CRM storage — never a portal paper, never a file another record still uses */
  const mine = {}; got.forEach(function(f){ if (f.id) mine[f.kind + ':' + f.id] = 1; });
  const others = JSON.stringify([data.projects, data.estimates, data.invs, data.invoices, data.changeOrders, data.cos, arr(data.projectDocs).filter(function(d){ return !mine['doc:' + s(d.id)]; }), arr(data.gc_photos).filter(function(d){ return !mine['photo:' + s(d.id)]; })]);
  const del = {}, keptPortal = [], keptShared = [];
  got.forEach(function(f){
    if (f.kind === 'generated' || !f.where || f.where.kind !== 'ref') return;
    if (D.published(data, Object.assign({ pid: pid }, f))) { f.keptPortal = true; keptPortal.push(f.name); return; }
    if (others.indexOf(f.where.path.slice(0, 64)) >= 0) { f.keptShared = true; keptShared.push(f.name); return; }
    (del[f.where.bucket] = del[f.where.bucket] || []).push(f.where.path);
  });
  got.forEach(function(f){ if (f.kind !== 'generated' && f.where && f.where.kind === 'data' && D.published(data, Object.assign({ pid: pid }, f))) { f.keptPortal = true; keptPortal.push(f.name); } });
  let removed = 0;
  for (const b of Object.keys(del)) { const uniq = del[b].filter(function(x, i, a){ return a.indexOf(x) === i; }); for (let i = 0; i < uniq.length; i += 100) removed += await D.storage.del(b, uniq.slice(i, i + 100)); }
  const note = CORE.archivedNote(at);
  const list = got.map(function(f){ return { id: f.id, kind: f.kind, name: f.name, folder: f.folder, zipPath: f.zipPath, size: f.size, by: f.by, at: f.at, ref: f.where ? (f.where.ref || '') : '', inline: !!(f.where && f.where.kind === 'data'), crc: f.crc, sha256: f.sha256, part: f.part, kept: !!(f.keptPortal || f.keptShared), keptWhy: f.keptPortal ? 'portal' : (f.keptShared ? 'shared' : '') }; });
  await D.kvCas(FKEY(pid), function(){ return { pid: pid, at: at, folder: folder, uploads: up, files: list, missing: missing }; });
  const photoIds = list.filter(function(f){ return f.kind === 'photo' && f.id && !f.kept; }).map(function(f){ return f.id; });
  if (photoIds.length) { try { await D.photosMark(photoIds, { at: at, note: note, link: folder.url }); } catch (x) {} }
  await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false;
    Object.assign(x, { state: 'archived', archivedAt: at, note: note, folderUrl: folder.url, folderPath: folder.path, parts: parts, files: list.length, bytes: list.reduce(function(t, f){ return t + f.size; }, 0), missing: missing.length, removed: removed, keptPortal: keptPortal.length, keptShared: keptShared.length, marked: false, error: '' });
    logIn(L, at, 'filed to Google Drive (' + folder.path + ', ' + list.length + ' files, ' + parts.length + ' ZIP part(s)), checked (size + MD5), ' + removed + ' file object(s) removed from CRM storage' + (keptPortal.length ? ', ' + keptPortal.length + ' kept for the customer portal' : '') + (keptShared.length ? ', ' + keptShared.length + ' kept (used elsewhere)' : '') + ' — every record stays', pid, s(who && who.name) || 'server'); });
  return { ok: true, files: list.length, parts: parts.length, removed: removed, keptPortal: keptPortal.length, missing: missing.length };
}

/* ════ the CRM page's door ═══════════════════════════════════════════════════════════════════════════════════════ */
function roleOf(who){ const R = require('./staff-role.js'); return { admin: !!R.isAdmin(who), office: !!R.isOfficeOrAdmin(who), pm: /project manager|\bpm\b|\bapm\b|assistant/i.test(s(who && who.role)) }; }
async function act(D, who, b){
  const a = s(b.action), R = roleOf(who), now = D.now(), at = iso(now), today = centralDay(now);
  if (a === 'list') {
    if (!R.office) return { code: 403, ok: false, error: 'Admins and the office only.' };
    const drive = await D.drive.status().catch(function(e){ return { connected: false, setup: s(e && e.message) }; });
    const data = await D.data(), L = ledger(await D.kvGet(KEY)), B = CORE.buckets(L, data.projects, data, today);
    const pack = function(x){ return { pid: x.pid, name: x.name, po: x.po, pm: x.pm, finished: x.finished, runOn: x.sched && x.sched.runOn, threeMonths: x.sched && x.sched.threeMonths, quarter: x.sched && x.sched.quarter, blockers: x.blockers, nowOk: x.nowOk, entry: x.entry || null }; };
    const marks = {};
    for (const pid of Object.keys(L.jobs)) { const e = L.jobs[pid]; if (e.state !== 'archived' || e.marked) continue; const F = obj(await D.kvGet(FKEY(pid)));
      marks[pid] = { at: e.archivedAt, note: e.note, link: e.folderUrl, ids: arr(F.files).filter(function(f){ return f.kind === 'doc' && f.id; }).map(function(f){ return { id: f.id, kept: !!f.kept }; }) }; }
    return { ok: true, today: today, run: CORE.currentRun(today), admin: R.admin, drive: { connected: !!drive.connected, account: s(drive.account), setup: s(drive.setup), clientReady: drive.clientReady !== false },
      upcoming: B.upcoming.map(pack), waiting: B.waiting.map(pack), working: B.sent.map(pack), archived: B.archived.map(pack), skipped: B.skipped.map(pack), batches: L.batches, log: L.log.slice(-60).reverse(), marks: marks };
  }
  if (a === 'job') {
    const pid = s(b.pid), L = ledger(await D.kvGet(KEY)), e = L.jobs[pid], data = await D.data(), p = proj(data, pid);
    const ev = p ? CORE.evaluate(p, data, today) : null;
    return { ok: true, admin: R.admin, staff: R.office, entry: e ? Object.assign({}, e, R.office || R.pm ? {} : { folderUrl: '' }) : null, finished: ev && ev.finished, runOn: ev && ev.sched && ev.sched.runOn, threeMonths: ev && ev.sched && ev.sched.threeMonths, blockers: ev ? ev.blockers : [], nowOk: !!(ev && ev.nowOk) };
  }
  if (a === 'approve') {
    if (!R.admin) return { code: 403, ok: false, error: 'Only an Admin can approve the archive.' };
    if (!(await driveOn(D))) return { ok: false, error: 'Connect Google Drive first (💎 → 📦 Archive → 🔌 Connect Google Drive, an Owner).' };
    const ex = [].concat(b.exclude || []).map(s);
    const pids = await update(D, function(L){ const out = []; Object.keys(L.jobs).forEach(function(pid){ const x = L.jobs[pid]; if (x.state !== 'waiting' || (b.batch && x.batch !== b.batch)) return;
        if (ex.indexOf(pid) >= 0) { x.state = 'held'; x.heldBy = s(who.name); logIn(L, at, 'held back by an Admin (stays in the CRM)', pid, s(who.name)); return; }
        x.state = 'approved'; x.approvedAt = at; x.approvedBy = s(who.name || who.email); out.push(pid); logIn(L, at, 'approved for the archive', pid, x.approvedBy); });
      if (b.batch && L.batches[b.batch]) { L.batches[b.batch].approvedAt = at; L.batches[b.batch].approvedBy = s(who.name || who.email); }
      return out; });
    if (pids && pids.length) await D.kick('build', pids);
    return { ok: true, approved: pids || [] };
  }
  if (a === 'now' || a === 'retry') {
    if (!R.admin) return { code: 403, ok: false, error: 'Only an Admin can do this.' };
    if (!(await driveOn(D))) return { ok: false, error: 'Connect Google Drive first.' };
    const pid = s(b.pid), data = await D.data(), p = proj(data, pid); if (!p) return { code: 404, ok: false, error: 'No such job.' };
    const ev = CORE.evaluate(p, data, today);
    if (ev.blockers.length) return { ok: false, error: 'Not yet: ' + ev.blockers.join('; ') };
    if (!ev.nowOk) return { ok: false, error: 'Not yet: the job finished ' + (ev.finished || '?') + '; files may leave the CRM from ' + (ev.sched ? ev.sched.threeMonths : '?') + ' (3 months).' };
    const okd = await update(D, function(L){ const x = L.jobs[pid] || {}; if (/^(approved|building|archived)$/.test(x.state)) return null;
      L.jobs[pid] = Object.assign(x, { pid: pid, name: ev.name, po: ev.po, pm: ev.pm, finished: ev.finished, runOn: ev.sched.runOn, state: 'approved', batch: a === 'now' ? 'now-' + today : (x.batch || 'retry'), approvedAt: at, approvedBy: s(who.name || who.email), error: '' });
      logIn(L, at, a === 'now' ? 'Archive this job now (Admin)' : 'Try again (Admin)', pid, s(who.name)); return true; });
    if (!okd) return { ok: false, error: 'This job is already in the archive flow.' };
    await D.kick('build', [pid]);
    return { ok: true };
  }
  if (a === 'marked') {
    if (!R.office) return { code: 403, ok: false, error: 'Admins and the office only.' };
    await update(D, function(L){ const x = L.jobs[s(b.pid)]; if (!x || x.state !== 'archived' || x.marked) return false; x.marked = true; x.markedAt = at; });
    return { ok: true };
  }
  if (a === 'restore-list') {
    if (!(R.office || R.pm)) return { code: 403, ok: false, error: 'Admins, the office and PMs only.' };
    const pid = s(b.pid), F = obj(await D.kvGet(FKEY(pid)));
    return { ok: true, folderUrl: s(obj(F.folder).url), parts: arr(F.uploads).filter(function(u){ return /\.zip$/i.test(u.name); }).map(function(u){ return { name: u.name, size: u.size }; }),
      files: arr(F.files).filter(function(f){ return f.kind !== 'generated' && !f.restoredAt && !f.kept; }).map(function(f){ return { id: f.id, kind: f.kind, name: f.name, folder: f.folder, zipPath: f.zipPath, ref: f.ref, sha256: f.sha256, size: f.size, inline: f.inline }; }) };
  }
  /* pull a ZIP part straight from Google Drive: a private copy for 10 minutes (deleted the next day) */
  if (a === 'restore-pull') {
    if (!(R.office || R.pm)) return { code: 403, ok: false, error: 'Admins, the office and PMs only.' };
    const pid = s(b.pid), F = obj(await D.kvGet(FKEY(pid))), u = arr(F.uploads).filter(function(x){ return /\.zip$/i.test(x.name); })[(+b.part || 1) - 1];
    if (!u) return { ok: false, error: 'No ZIP on file for this job.' };
    const buf = await D.drive.download(u.id);
    if (md5(buf) !== u.md5) return { ok: false, error: 'The Drive copy changed since it was filed — download it from the Drive folder and upload it here.' };
    const path = 'tmp/' + String(pid).replace(/[^A-Za-z0-9_-]/g, '') + '-' + now.toString(36) + '.zip';
    await D.storage.put(BUCKET, path, buf, 'application/zip');
    await update(D, function(L){ L.tmp.push({ path: path, at: at }); });
    return { ok: true, url: await D.storage.sign(BUCKET, path, 600), name: u.name, size: buf.length };
  }
  if (a === 'restored') {
    if (!(R.office || R.pm)) return { code: 403, ok: false, error: 'Admins, the office and PMs only.' };
    const pid = s(b.pid), ids = [].concat(b.ids || []).map(s); let left = 0;
    await D.kvCas(FKEY(pid), function(F){ F = obj(F); F.files = arr(F.files).map(function(f){ if (ids.indexOf(s(f.id)) >= 0 && !f.restoredAt) return Object.assign({}, f, { restoredAt: at, restoredBy: s(who.name) }); return f; }); left = F.files.filter(function(f){ return f.kind !== 'generated' && !f.restoredAt && !f.kept; }).length; return F; });
    await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; x.restoredFiles = (x.restoredFiles || 0) + ids.length; if (!left) x.state = 'restored'; logIn(L, at, ids.length + ' file(s) put back' + (left ? ' (' + left + ' still in Google Drive only)' : ' — all files back'), pid, s(who.name)); });
    return { ok: true, left: left };
  }
  return { code: 400, ok: false, error: 'Unknown action.' };
}

module.exports = { KEY, FKEY, BUCKET, realDeps, tick, build, act, bgSign, bgOk, centralDay, jobFolder, _t: { zipBuild, zipList, zipRead, crc32, sha256, md5 } };
