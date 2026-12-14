/* netlify/functions/_lib/jobarchive.js — patch JOBARCHIVE: the quarterly archive of finished jobs' FILES (owner decisions 12/14).
   All job DATA stays in the CRM forever; only the file objects leave online storage, and only after the job's ZIP was downloaded
   and checked. The rules (eligibility, quarter rounding, folders, manifest, who gets the link) are in /jobarchive-core.js.

   FLOW (ledger gc_kv "gc_jobarchive" = { v, jobs: { pid: entry }, batches: { id: batch }, log: [] };
         each job's file list in gc_kv "gc_jobarchive__<pid>"):
     tick (daily, jobarchive-scheduled.js → jobarchive-background.js)
       · on / after the 5th day after a quarter end, once per quarter: the jobs whose run date has come → "waiting" (an Admin
         approval card on ⚙ 📦 Archive + one admin To-Do / staff e-mail), or "skipped" with the reasons (anything still open);
       · 14 days after the link went out and nothing downloaded → one reminder to the PM (cc the Admins);
       · a job whose ZIP was downloaded at least once → verify (re-read each ZIP part: SHA-256 = the one taken at build, and each
         file's CRC-32 in the ZIP's directory = the one taken from the stored file) → only then delete the job's file objects
         (a file another job / record still points at is kept) → "archived"; every file record stays (the page marks it
         "Archived <date> — in <PM>'s job ZIP");
       · 30 days after sending: the temporary ZIP is deleted (not downloaded → "expired", nothing was removed; Admin: Send again).
     approve (Admin) / now (Admin, "Archive this job now") → build (background): re-check every blocker, one ZIP per job (parts
       of ≤ JOBARCHIVE_PART_MB, default 45 MB, if the job is huge) with manifest.csv, stored in the private bucket crm-archive,
       then a private signed link (30 days) e-mailed to the PM — an Admin when the PM is gone / none.
     download (the link) → recorded (who / when / part), then a 10-minute signed address to the ZIP part.
   Never contacts a customer or a sub. Staff e-mails go through auto-common.staffMail (quiet hours, Away, staff-only). */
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

/* ── the signed link ── */
function secret(){ return 'gc-jobarchive|' + s(process.env.JOBARCHIVE_SECRET || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function b64u(b){ return Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function tokenMake(payload){ const body = b64u(JSON.stringify(payload)); return body + '.' + b64u(crypto.createHmac('sha256', secret()).update(body).digest()); }
function tokenRead(tok, nowMs){
  const m = /^([A-Za-z0-9_-]{10,2000})\.([A-Za-z0-9_-]{20,100})$/.exec(s(tok)); if (!m) return null;
  const want = b64u(crypto.createHmac('sha256', secret()).update(m[1]).digest());
  if (want.length !== m[2].length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) return null;
  let p; try { p = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
  if (!p || !p.p || !p.b || !(+p.x > nowMs)) return null;
  return p;
}
/* the background function's own signature (nothing else can start it) */
function bgSign(op, pids, ts){ return crypto.createHmac('sha256', secret() + '|bg').update(op + '|' + [].concat(pids || []).join(',') + '|' + ts).digest('hex'); }
function bgOk(op, pids, ts, sig){ if (!(Math.abs(Date.now() - (+ts || 0)) < 15 * 60e3)) return false; const a = Buffer.from(bgSign(op, pids, ts)), b = Buffer.from(s(sig)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ── the real connections (tests pass their own D) ─────────────────────────────────────────────────────────────── */
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
function enc(path){ return String(path).split('/').map(encodeURIComponent).join('/'); }
function realDeps(){
  const core = function(){ return require('../portal.js')._core; };
  async function kvRow(key){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: SH() }); if (!r.ok) throw new Error('gc_kv read ' + r.status); const a = await r.json(); return a && a[0] ? { value: obj(a[0].value), at: s(a[0].updated_at), exists: true } : { value: {}, at: '', exists: false }; }
  async function kvPut(key, value){ const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: SH({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: key, value: JSON.stringify(value), updated_at: new Date().toISOString() }) }); if (!r.ok) throw new Error('gc_kv write ' + r.status); return true; }
  return {
    now: function(){ return Date.now(); },
    data: async function(){ const C = core(), d = Object.assign({}, await C.crmData(true)); try { Object.assign(d, await C.kvRead(EXTRA)); } catch (e) {} d.projects = arr(d.projects).filter(function(p){ return p && p.id != null && C.findProject(d, p.id); }); return d; },
    kvGet: async function(key){ return (await kvRow(key)).value; },
    /* change an object in gc_kv without losing anybody's save (re-read just before writing; changed meanwhile → start over) */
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
    storage: {
      get: async function(bucket, path){ const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { headers: SH() }); if (r.status === 404 || r.status === 400) return null; if (!r.ok) throw new Error('the file store answered ' + r.status); return Buffer.from(await r.arrayBuffer()); },
      put: async function(bucket, path, buf, type){ const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': type || 'application/zip', 'x-upsert': 'true' }), body: buf }); if (!r.ok) { const t = await r.text().catch(function(){ return ''; }); throw new Error('could not store the ZIP (' + r.status + (/bucket/i.test(t) ? ' — run docs/jobarchive.sql first' : '') + ')'); } return true; },
      del: async function(bucket, paths){ if (!paths.length) return 0; const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket, { method: 'DELETE', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) }); if (!r.ok) throw new Error('the file store answered ' + r.status); const j = await r.json().catch(function(){ return []; }); return Array.isArray(j) ? j.length : 0; },
      sign: async function(bucket, path, secs, download){ const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: secs || 600 }) }); const j = await r.json().catch(function(){ return {}; }); const u = s(j.signedURL || j.signedUrl); if (!r.ok || !u) throw new Error('could not sign the ZIP (' + r.status + ')'); return sbUrl() + '/storage/v1' + (u.charAt(0) === '/' ? u : '/' + u) + (download ? '&download=' + encodeURIComponent(download) : ''); }
    },
    mail: async function(to, subject, html){ const A = require('./auto-common.js'); return A.staffMail(to, subject, A.shell(subject, html)); },
    todo: async function(id, label, note){ try { return await core().officeTodo(id, label, note, { kind: 'jobarchive' }); } catch (e) { return false; } },
    invoicePdf: function(doc){ return require('./invoice-pdf.js').build(doc); },
    base: function(){ return (s(process.env.CRM_URL) || s(process.env.URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); },
    kick: async function(op, pids){ const ts = Date.now(), base = (s(process.env.URL) || s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); try { await fetch(base + '/.netlify/functions/jobarchive-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op, pids: pids || [], ts: ts, sig: bgSign(op, pids || [], ts) }) }); return true; } catch (e) { return false; } }
  };
}

/* ── ledger helpers ── */
function ledger(v){ const L = obj(v); L.v = 1; L.jobs = obj(L.jobs); L.batches = obj(L.batches); L.log = Array.isArray(L.log) ? L.log : []; return L; }
function logIn(L, at, what, pid, who){ L.log.push({ at: at, what: s(what).slice(0, 300), pid: s(pid), who: s(who) }); if (L.log.length > 2000) L.log = L.log.slice(-2000); }
async function update(D, fn){ let res; await D.kvCas(KEY, function(v){ const L = ledger(v); res = fn(L); return res === false ? undefined : L; }); return res; }
function summary(files){ const a = arr(files); return { count: a.length, bytes: a.reduce(function(t, f){ return t + (+f.size || 0); }, 0) }; }
function proj(data, pid){ return arr(data.projects).find(function(p){ return s(p.id) === s(pid); }) || null; }
function jobLabel(p, e){ return [s((p && (p.autoPO || p.po)) || (e && e.po)), s((p && p.name) || (e && e.name))].filter(Boolean).join(' ') || 'job'; }

/* ════ tick: the daily run ═══════════════════════════════════════════════════════════════════════════════════════ */
async function tick(D){
  const now = D.now(), at = iso(now), today = centralDay(now), run = CORE.currentRun(today), out = { at: at, today: today, quarter: run.quarter, batch: null, reminders: 0, verified: [], expired: 0, zipsDeleted: 0, errors: [] };
  const data = await D.data();
  const L0 = ledger(await D.kvGet(KEY));
  /* 1 · the quarter's batch (once) */
  if (run.due && !L0.batches[run.quarter]) {
    const add = { waiting: [], skipped: [] };
    for (const p of arr(data.projects)) {
      const cur = L0.jobs[s(p.id)]; if (cur && /^(waiting|approved|building|sent|downloaded|archived|restored)$/.test(cur.state)) continue;   /* a restored job stays restored */
      const ev = CORE.evaluate(p, data, today); if (!ev.sched || ev.sched.runOn > today) continue;
      if (ev.blockers.length) { if (CORE.closeoutOf(p)) add.skipped.push({ pid: ev.pid, why: ev.blockers, name: ev.name, po: ev.po }); continue; }
      const f = summary(CORE.jobFiles(ev.pid, data));
      add.waiting.push({ pid: ev.pid, name: ev.name, po: ev.po, pm: ev.pm, finished: ev.finished, runOn: ev.sched.runOn, files: f.count, bytes: f.bytes });
    }
    await update(D, function(L){
      if (L.batches[run.quarter]) return false;
      L.batches[run.quarter] = { id: run.quarter, quarterEnd: run.quarterEnd, createdAt: at, pids: add.waiting.map(function(x){ return x.pid; }), skipped: add.skipped.map(function(x){ return x.pid; }) };
      add.waiting.forEach(function(x){ L.jobs[x.pid] = Object.assign({}, L.jobs[x.pid] || {}, x, { state: 'waiting', batch: run.quarter, at: at }); });
      add.skipped.forEach(function(x){ L.jobs[x.pid] = Object.assign({}, L.jobs[x.pid] || {}, x, { state: 'skipped', batch: run.quarter, at: at }); });
      logIn(L, at, 'quarterly batch ' + run.quarter + ': ' + add.waiting.length + ' waiting for approval, ' + add.skipped.length + ' skipped', '', 'server');
    });
    out.batch = { waiting: add.waiting.length, skipped: add.skipped.length };
    if (add.waiting.length) {
      const tot = add.waiting.reduce(function(t, x){ return { n: t.n + x.files, b: t.b + x.bytes }; }, { n: 0, b: 0 });
      await D.todo('jobarchive_' + run.quarter, '📦 Approve the quarterly file archive — ' + add.waiting.length + ' finished job(s)', 'Admin → 📦 Archive: ' + tot.n + ' files (' + CORE.fmtSize(tot.b) + '). Nothing is removed until you approve and the ZIP is downloaded.');
      const A = CORE.admins(data.users).map(function(a){ return a.email; });
      if (A.length) await D.mail(A, '📦 Quarterly file archive waiting for approval — ' + add.waiting.length + ' job(s)',
        '<p>The ' + esc(run.quarter) + ' file archive is ready for your approval: <b>' + add.waiting.length + '</b> finished job(s), ' + tot.n + ' files (' + esc(CORE.fmtSize(tot.b)) + ').' + (add.skipped.length ? ' ' + add.skipped.length + ' job(s) were skipped (something is still open).' : '') + '</p>' +
        '<p>Open the CRM → 💎 → <b>📦 Archive</b> to review and approve. Nothing is removed without your approval, and files leave online storage only after the job’s ZIP was downloaded and checked. All job records stay in the CRM.</p>');
    }
  }
  /* 2 · reminders, verify + remove, ZIP clean-up */
  const L = ledger(await D.kvGet(KEY));
  for (const pid of Object.keys(L.jobs)) {
    const e = L.jobs[pid]; if (!e || !e.sentAt) continue;
    try {
      const sentDay = centralDay(Date.parse(e.sentAt)), age = CORE.daysBetween(sentDay, today), dl = arr(e.downloads).length;
      if (/^(sent)$/.test(e.state) && !dl && age >= CORE.REMIND_DAYS && !e.remindedAt) { if (await remind(D, data, pid, e)) out.reminders++; }
      if (/^(sent|downloaded)$/.test(e.state) && dl) { const v = await verifyAndRemove(D, data, pid); out.verified.push({ pid: pid, ok: !!v.ok, why: v.why || '' }); }
      if (!e.zipDeletedAt && age >= CORE.ZIP_KEEP_DAYS && /^(sent|downloaded|archived|expired)$/.test(L.jobs[pid].state || e.state)) { await dropZip(D, pid, e, today); out.zipsDeleted++; if (e.state === 'sent') out.expired++; }
    } catch (x) { out.errors.push(pid + ': ' + s(x && x.message).slice(0, 120)); }
  }
  return out;
}
async function remind(D, data, pid, e){
  const p = proj(data, pid), url = linkFor(D, pid, e, (e.to && e.to[0]) || '');
  const to = arr(e.toList).map(function(x){ return x.email; }), cc = CORE.admins(data.users).map(function(a){ return a.email; });
  const r = await D.mail(to.concat(cc.filter(function(x){ return to.indexOf(x) < 0; })), 'Reminder: download the file archive for ' + jobLabel(p, e),
    '<p>The ZIP with the files of <b>' + esc(jobLabel(p, e)) + '</b> was sent 14 days ago and has not been downloaded yet.</p>' + linkHtml(url, e) +
    '<p>The link works until ' + esc(CORE.ymd(e.expiresAt)) + '. The files stay in the CRM until the ZIP is downloaded.</p>');
  await update(D, function(L){ const x = L.jobs[pid]; if (!x || x.remindedAt) return false; x.remindedAt = iso(D.now()); logIn(L, x.remindedAt, 'reminder sent (no download after 14 days)', pid, 'server'); });
  return !!(r && (r.ok || r.held));
}
async function dropZip(D, pid, e, today){
  const n = await D.storage.del(BUCKET, arr(e.parts).map(function(p){ return p.path; }));
  await update(D, function(L){ const x = L.jobs[pid]; if (!x || x.zipDeletedAt) return false; x.zipDeletedAt = iso(D.now());
    if (x.state === 'sent') { x.state = 'expired'; logIn(L, x.zipDeletedAt, 'link expired, never downloaded — the temporary ZIP was deleted; NO files were removed (Admin: Send again)', pid, 'server'); }
    else logIn(L, x.zipDeletedAt, 'temporary ZIP deleted (30 days)', pid, 'server'); });
  return n;
}

/* ════ build: one ZIP per approved job, then the link ════════════════════════════════════════════════════════════ */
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
      if (buf && buf.length) out.push({ id: '', kind: 'generated', folder: 'Invoices', name: 'Invoice ' + (s(i.number || i.invNo) || (k + 1)) + '.pdf', zipPath: 'Invoices/Invoice ' + (s(i.number || i.invNo) || (k + 1)).replace(/[\\\/:*?"<>|]+/g, '-') + ' (CRM copy).pdf', size: buf.length, by: 'CRM', at: CORE.ymd(i.date || i.createdAt), bytes: buf });
    } catch (e) {}
  });
  return out;
}
async function build(D, pids, who){
  const now = D.now(), at = iso(now), today = centralDay(now), data = await D.data(), res = [];
  for (const pid of [].concat(pids || [])) {
    const L0 = ledger(await D.kvGet(KEY)), e0 = L0.jobs[pid];
    if (!e0 || !/^(approved)$/.test(e0.state)) { res.push({ pid: pid, skipped: 'not approved' }); continue; }
    const p = proj(data, pid);
    const why = p ? CORE.blockers(p, data, today) : ['the job is gone'];
    if (why.length) { await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; Object.assign(x, { state: 'skipped', why: why, at: at }); logIn(L, at, 'skipped at build: ' + why.join('; '), pid, 'server'); }); res.push({ pid: pid, skipped: why }); continue; }
    await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; x.state = 'building'; x.buildStartedAt = at; });
    try {
      const files = CORE.jobFiles(pid, data), got = [], missing = [];
      for (const f of files) { const b = await fileBytes(D, f).catch(function(){ return null; }); if (!b) { missing.push({ id: f.id, name: f.name, folder: f.folder }); continue; } got.push(Object.assign({}, f, { bytes: b, size: b.length, crc: crc32(b), sha256: sha256(b) })); }
      invoicePdfs(D, p, data).forEach(function(g){ g.crc = crc32(g.bytes); g.sha256 = sha256(g.bytes); got.push(g); });
      /* parts of ≤ PART_MAX (normally one) */
      const max = partMax(), groups = [[]]; let size = 0;
      got.forEach(function(f){ if (size + f.size > max && groups[groups.length - 1].length) { groups.push([]); size = 0; } groups[groups.length - 1].push(f); size += f.size; });
      const buildId = 'b' + now.toString(36), base = CORE.nameOf({ name: jobLabel(p) }).replace(/[\\\/:*?"<>|]+/g, '-').slice(0, 80);
      const parts = [];
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i], entries = g.map(function(f){ return { path: f.zipPath, data: f.bytes, crc: f.crc }; });
        entries.push({ path: 'manifest.csv', data: Buffer.from('﻿' + CORE.manifestCsv(g), 'utf8') });
        const zip = zipBuild(entries, new Date(now)), path = String(pid).replace(/[^A-Za-z0-9_-]/g, '') + '/' + buildId + '-part' + (i + 1) + '.zip';
        await D.storage.put(BUCKET, path, zip, 'application/zip');
        parts.push({ n: i + 1, path: path, size: zip.length, sha256: sha256(zip), count: g.length, name: base + (groups.length > 1 ? ' (part ' + (i + 1) + ' of ' + groups.length + ')' : '') + ' — files.zip' });
      }
      const rec = CORE.recipients(p, data.users);
      const list = got.map(function(f){ return { id: f.id, kind: f.kind, name: f.name, folder: f.folder, zipPath: f.zipPath, size: f.size, by: f.by, at: f.at, ref: f.where ? (f.where.ref || '') : '', inline: !!(f.where && f.where.kind === 'data'), crc: f.crc, sha256: f.sha256, part: parts.findIndex(function(pt, k){ return groups[k].indexOf(f) >= 0; }) + 1 }; });
      await D.kvCas(FKEY(pid), function(){ return { pid: pid, buildId: buildId, at: at, files: list, missing: missing }; });
      const expiresAt = iso(now + CORE.LINK_DAYS * 864e5);
      const e1 = await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false;
        Object.assign(x, { state: 'sent', buildId: buildId, parts: parts, files: list.length, bytes: list.reduce(function(t, f){ return t + f.size; }, 0), missing: missing.length, toList: rec.to, pmName: rec.pmName, pmGone: rec.pmGone, sentAt: at, expiresAt: expiresAt, downloads: [], remindedAt: '', zipDeletedAt: '', error: '' });
        logIn(L, at, 'ZIP built (' + list.length + ' files, ' + parts.length + ' part(s)) and the link sent to ' + (rec.pmGone ? 'the Admins (PM no longer active / none)' : 'the PM'), pid, s(who && who.name) || 'server');
        return Object.assign({}, x); });
      const url = linkFor(D, pid, e1, rec.to[0] ? rec.to[0].email : '');
      const subj = '📦 File archive ready: ' + jobLabel(p);
      await D.mail(rec.to.map(function(x){ return x.email; }), subj,
        '<p>' + (rec.pmGone ? 'The PM of <b>' + esc(jobLabel(p)) + '</b>' + (rec.pmName ? ' (' + esc(rec.pmName) + ')' : '') + ' is no longer an active employee, so this comes to the Admins.' : 'Hi ' + esc((rec.to[0] && rec.to[0].name) || '') + ',') + '</p>' +
        '<p>The files of the finished job <b>' + esc(jobLabel(p)) + '</b> are in one ZIP organized by the job’s folders, with a manifest.csv (' + list.length + ' files, ' + esc(CORE.fmtSize(parts.reduce(function(t, x){ return t + x.size; }, 0))) + ').</p>' +
        linkHtml(url, e1) + '<p>This private link works for 30 days (until ' + esc(CORE.ymd(expiresAt)) + '). Please download it and keep it with the job records. Once it has been downloaded and checked, the files leave online storage; every file stays listed on the job in the CRM, and the job data stays forever.</p>');
      res.push({ pid: pid, ok: true, files: list.length, parts: parts.length, missing: missing.length });
    } catch (x) {
      await update(D, function(L){ const y = L.jobs[pid]; if (!y) return false; y.state = 'failed'; y.error = s(x && x.message).slice(0, 200); logIn(L, at, 'build failed: ' + y.error, pid, 'server'); });
      res.push({ pid: pid, ok: false, error: s(x && x.message) });
    }
  }
  return res;
}
function linkFor(D, pid, e, email){ return D.base() + '/.netlify/functions/jobarchive?dl=' + tokenMake({ p: s(pid), b: s(e && e.buildId), e: low(email), x: Date.parse(s(e && e.expiresAt)) || 0 }); }
function linkHtml(url, e){ const parts = arr(e && e.parts); return '<p style="margin:16px 0"><a href="' + esc(url) + '" style="display:inline-block;background:#b45309;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">⬇ Download the job ZIP' + (parts.length > 1 ? ' (' + parts.length + ' parts)' : '') + '</a></p>'; }

/* ════ the link: record, then hand over a short-lived address ════════════════════════════════════════════════════ */
async function download(D, tok, part, ua){
  const now = D.now(), t = tokenRead(tok, now);
  if (!t) return { code: 403, html: page('This link is not valid or has expired', '<p>Ask an Admin to send the job’s archive again (CRM → 💎 → 📦 Archive).</p>') };
  const L = ledger(await D.kvGet(KEY)), e = L.jobs[t.p];
  if (!e || e.buildId !== t.b || e.zipDeletedAt || !arr(e.parts).length) return { code: 410, html: page('This ZIP is no longer available', '<p>The temporary ZIP was removed. Ask an Admin to send it again.</p>') };
  const parts = arr(e.parts);
  if (parts.length > 1 && !part) return { code: 200, html: page('Job archive — ' + esc(e.name || ''), '<p>This job’s files come in ' + parts.length + ' ZIP parts. Download each one:</p><ul>' + parts.map(function(x){ return '<li style="margin:8px 0"><a href="?dl=' + encodeURIComponent(tok) + '&part=' + x.n + '">⬇ ' + esc(x.name) + '</a> (' + esc(CORE.fmtSize(x.size)) + ')</li>'; }).join('') + '</ul>') };
  const pt = parts.find(function(x){ return x.n === (+part || 1); }); if (!pt) return { code: 404, html: page('No such part', '') };
  const url = await D.storage.sign(BUCKET, pt.path, 600, pt.name);
  await update(D, function(L2){ const x = L2.jobs[t.p]; if (!x || x.buildId !== t.b) return false; x.downloads = arr(x.downloads).concat([{ at: iso(now), who: t.e, part: pt.n, ua: s(ua).slice(0, 80) }]).slice(-50);
    if (x.state === 'sent') x.state = 'downloaded'; logIn(L2, iso(now), 'ZIP part ' + pt.n + ' downloaded', t.p, t.e); });
  return { code: 302, location: url };
}
function page(title, inner){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title></head><body style="font:16px/1.5 Arial,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;color:#14202e;background:#fff"><h2>' + esc(title) + '</h2>' + inner + '<p style="color:#64748b;font-size:13px">GrayCo CRM</p></body></html>'; }

/* ════ verify, then remove from storage (only after a download) ══════════════════════════════════════════════════ */
async function verifyAndRemove(D, data, pid){
  const L0 = ledger(await D.kvGet(KEY)), e = L0.jobs[pid], at = iso(D.now());
  if (!e || !arr(e.downloads).length) return { ok: false, why: 'not downloaded yet' };
  if (e.state === 'archived') return { ok: true, why: 'already' };
  const F = obj(await D.kvGet(FKEY(pid))), files = arr(F.files);
  if (F.buildId !== e.buildId || !files.length) return { ok: false, why: 'file list missing' };
  /* every part: the bytes = the build's SHA-256; every file: in the ZIP with its CRC-32 */
  for (const pt of arr(e.parts)) {
    const buf = await D.storage.get(BUCKET, pt.path);
    if (!buf || sha256(buf) !== pt.sha256 || buf.length !== pt.size) return fail('ZIP part ' + pt.n + ' checksum does not match');
    let ents; try { ents = zipList(buf); } catch (x) { return fail('ZIP part ' + pt.n + ': ' + x.message); }
    const by = {}; ents.forEach(function(x){ by[x.path] = x; });
    for (const f of files.filter(function(x){ return x.part === pt.n; })) { const z = by[f.zipPath]; if (!z || z.crc !== f.crc || z.size !== f.size) return fail('ZIP part ' + pt.n + ': ' + f.name + ' does not match'); }
  }
  /* a stored file another record still points at stays (the file store names files by their content) */
  const mine = {}; files.forEach(function(f){ if (f.id) mine[f.kind + ':' + f.id] = 1; });
  const others = JSON.stringify([data.projects, data.estimates, data.invs, data.invoices, data.changeOrders, data.cos, arr(data.projectDocs).filter(function(d){ return !mine['doc:' + s(d.id)]; }), arr(data.gc_photos).filter(function(d){ return !mine['photo:' + s(d.id)]; })]);
  const del = {}, kept = [];
  files.forEach(function(f){ const m = /^sb:([a-z0-9_-]+)\/([0-9a-f]{64}\.[a-z0-9]+)$/.exec(s(f.ref)); if (!m || f.kind === 'generated') return; if (others.indexOf(m[2].slice(0, 64)) >= 0) { kept.push(f.name); return; } (del[m[1]] = del[m[1]] || []).push(m[2]); });
  let removed = 0;
  for (const b of Object.keys(del)) { const uniq = del[b].filter(function(x, i, a){ return a.indexOf(x) === i; }); for (let i = 0; i < uniq.length; i += 100) removed += await D.storage.del(b, uniq.slice(i, i + 100)); }
  const note = CORE.archivedNote(at, e.pmName || 'the Admin');
  const mark = { at: at, note: note, pm: s(e.pmName), quarter: s(e.batch) };
  const photoIds = files.filter(function(f){ return f.kind === 'photo' && f.id; }).map(function(f){ return f.id; });
  if (photoIds.length) { try { await D.photosMark(photoIds, mark); } catch (x) {} }
  await update(D, function(L){ const x = L.jobs[pid]; if (!x || x.state === 'archived') return false;
    Object.assign(x, { state: 'archived', verifiedAt: at, archivedAt: at, note: note, removed: removed, keptShared: kept.length, marked: false, error: '' });
    logIn(L, at, 'checksums verified; ' + removed + ' file object(s) removed from storage' + (kept.length ? ', ' + kept.length + ' kept (still used elsewhere)' : '') + ' — every file record stays on the job', pid, 'server'); });
  return { ok: true, removed: removed, kept: kept.length };
  async function fail(why){ await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; x.error = why; logIn(L, at, 'not removed: ' + why, pid, 'server'); }); return { ok: false, why: why }; }
}

/* ════ the CRM page's door ═══════════════════════════════════════════════════════════════════════════════════════ */
function roleOf(who){ const R = require('./staff-role.js'); return { admin: !!R.isAdmin(who), office: !!R.isOfficeOrAdmin(who), pm: /project manager|\bpm\b|\bapm\b|assistant/i.test(s(who && who.role)) }; }
function strip(e){ const x = Object.assign({}, e); delete x.toList; x.to = arr(e.toList).map(function(t){ return t.name; }); x.downloads = arr(e.downloads).map(function(d){ return { at: d.at, part: d.part, by: d.who ? (d.who.split('@')[0]) : '' }; }); return x; }
async function act(D, who, b){
  const a = s(b.action), R = roleOf(who), now = D.now(), at = iso(now), today = centralDay(now);
  if (a === 'list') {
    if (!R.office) return { code: 403, ok: false, error: 'Admins and the office only.' };
    const data = await D.data(), L = ledger(await D.kvGet(KEY)), B = CORE.buckets(L, data.projects, data, today);
    const pack = function(x){ return { pid: x.pid, name: x.name, po: x.po, pm: x.pm, finished: x.finished, runOn: x.sched && x.sched.runOn, threeMonths: x.sched && x.sched.threeMonths, quarter: x.sched && x.sched.quarter, blockers: x.blockers, nowOk: x.nowOk, entry: x.entry ? strip(x.entry) : null }; };
    const marks = {}; Object.keys(L.jobs).forEach(function(pid){ const e = L.jobs[pid]; if (e.state === 'archived' && !e.marked) marks[pid] = 1; });
    for (const pid of Object.keys(marks)) { const F = obj(await D.kvGet(FKEY(pid))); marks[pid] = { at: L.jobs[pid].archivedAt, note: L.jobs[pid].note, pm: L.jobs[pid].pmName, ids: arr(F.files).filter(function(f){ return f.kind === 'doc' && f.id; }).map(function(f){ return f.id; }) }; }
    return { ok: true, today: today, run: CORE.currentRun(today), admin: R.admin, upcoming: B.upcoming.map(pack), waiting: B.waiting.map(pack), sent: B.sent.map(pack), archived: B.archived.map(pack), skipped: B.skipped.map(pack),
      batches: L.batches, log: L.log.slice(-60).reverse(), marks: marks };
  }
  if (a === 'job') {
    const pid = s(b.pid), L = ledger(await D.kvGet(KEY)), e = L.jobs[pid], data = await D.data(), p = proj(data, pid);
    const ev = p ? CORE.evaluate(p, data, today) : null;
    return { ok: true, admin: R.admin, entry: e ? strip(e) : null, finished: ev && ev.finished, runOn: ev && ev.sched && ev.sched.runOn, threeMonths: ev && ev.sched && ev.sched.threeMonths, blockers: ev ? ev.blockers : [], nowOk: !!(ev && ev.nowOk) };
  }
  if (a === 'approve') {
    if (!R.admin) return { code: 403, ok: false, error: 'Only an Admin can approve the archive.' };
    const ex = [].concat(b.exclude || []).map(s), only = [].concat(b.pids || []).map(s);
    const pids = await update(D, function(L){ const out = []; Object.keys(L.jobs).forEach(function(pid){ const x = L.jobs[pid]; if (x.state !== 'waiting' || (b.batch && x.batch !== b.batch) || ex.indexOf(pid) >= 0 || (only.length && only.indexOf(pid) < 0)) return; x.state = 'approved'; x.approvedAt = at; x.approvedBy = s(who.name || who.email); out.push(pid); logIn(L, at, 'approved for the archive', pid, x.approvedBy); });
      ex.forEach(function(pid){ const x = L.jobs[pid]; if (x && x.state === 'waiting') { x.state = 'held'; x.heldBy = s(who.name); logIn(L, at, 'held back by an Admin (stays in the CRM)', pid, s(who.name)); } });
      if (b.batch && L.batches[b.batch]) { L.batches[b.batch].approvedAt = at; L.batches[b.batch].approvedBy = s(who.name || who.email); }
      return out; });
    if (pids && pids.length) await D.kick('build', pids);
    return { ok: true, approved: pids || [] };
  }
  if (a === 'now' || a === 'resend') {
    if (!R.admin) return { code: 403, ok: false, error: 'Only an Admin can do this.' };
    const pid = s(b.pid), data = await D.data(), p = proj(data, pid); if (!p) return { code: 404, ok: false, error: 'No such job.' };
    const ev = CORE.evaluate(p, data, today);
    if (ev.blockers.length) return { ok: false, error: 'Not yet: ' + ev.blockers.join('; ') };
    if (a === 'now' && !ev.nowOk) return { ok: false, error: 'Not yet: the job finished ' + (ev.finished || '?') + '; files may leave the CRM from ' + (ev.sched ? ev.sched.threeMonths : '?') + ' (3 months).' };
    const okd = await update(D, function(L){ const x = L.jobs[pid] || {}; if (/^(approved|building|sent|downloaded|archived)$/.test(x.state)) return null;
      L.jobs[pid] = Object.assign(x, { pid: pid, name: ev.name, po: ev.po, pm: ev.pm, finished: ev.finished, runOn: ev.sched.runOn, state: 'approved', batch: a === 'now' ? 'now-' + today : (x.batch || 'resend'), approvedAt: at, approvedBy: s(who.name || who.email) });
      logIn(L, at, a === 'now' ? 'Archive this job now (Admin)' : 'Send again (Admin)', pid, s(who.name)); return true; });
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
    return { ok: true, files: arr(F.files).filter(function(f){ return f.kind !== 'generated' && !f.restoredAt; }).map(function(f){ return { id: f.id, kind: f.kind, name: f.name, folder: f.folder, zipPath: f.zipPath, ref: f.ref, sha256: f.sha256, size: f.size, inline: f.inline }; }) };
  }
  if (a === 'restored') {
    if (!(R.office || R.pm)) return { code: 403, ok: false, error: 'Admins, the office and PMs only.' };
    const pid = s(b.pid), ids = [].concat(b.ids || []).map(s); let left = 0;
    await D.kvCas(FKEY(pid), function(F){ F = obj(F); F.files = arr(F.files).map(function(f){ if (ids.indexOf(s(f.id)) >= 0 && !f.restoredAt) return Object.assign({}, f, { restoredAt: at, restoredBy: s(who.name) }); return f; }); left = F.files.filter(function(f){ return f.kind !== 'generated' && !f.restoredAt; }).length; return F; });
    await update(D, function(L){ const x = L.jobs[pid]; if (!x) return false; x.restoredFiles = (x.restoredFiles || 0) + ids.length; if (!left) x.state = 'restored'; logIn(L, at, ids.length + ' file(s) restored from the ZIP' + (left ? ' (' + left + ' still archived)' : ' — all files back'), pid, s(who.name)); });
    return { ok: true, left: left };
  }
  return { code: 400, ok: false, error: 'Unknown action.' };
}

module.exports = { KEY, FKEY, BUCKET, realDeps, tick, build, download, verifyAndRemove, act, bgSign, bgOk, centralDay, _t: { zipBuild, zipList, zipRead, crc32, sha256, tokenMake, tokenRead } };
