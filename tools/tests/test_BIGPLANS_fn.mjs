// test_BIGPLANS_fn.mjs [repo root] — patch BIGPLANS, the parts that do not need a browser (made-up data; nothing leaves this computer):
//   1. the RESUMABLE upload (TUS) against a fake storage server: a 310 MB plan set in 6 MB pieces, MD5 right; a dropped connection is
//      picked up (HEAD → offset) without starting over; a "closed tab" (stopped) upload resumes from its kept address; the storage's
//      size limit → kind 'toobig' (the CRM shows the owner's steps);
//   2. the ZIP is STREAMED (pieces ≤ 8 MB to Google Drive, never the whole archive) and is a valid ZIP (also ZIP64);
//   3. the closed-job archive: Drive's md5Checksum + size must match before ANY delete; a mismatch deletes nothing; then only the big
//      plan files leave CRM storage (a stub each), a file kept for records and a small document stay; the download way: the saved
//      file's fingerprint must match the one taken while building;
//   4. lost jobs: Lost → scheduled 30 days out; reopening cancels; Keep plans cancels; after 30 days only the big plan files go;
//      the job record is not touched;
//   5. model built → move: refused with no model, refused while the bid portal serves an open bid (says why), moved + verified
//      when bidding is closed; a Drive copy that does not match deletes nothing; the automatic move after N days (off by default);
//   6. roles (a PM cannot archive / move / un-keep; may keep), every step logged; gc-backup runs the nightly sweep.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import http from 'http'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
const C = require(path.join(ROOT, 'bigplans-core.js'));
const L = require(path.join(ROOT, 'netlify/functions/_lib/bigplans.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/dev/shm', 'bigplans-'));
const md5f = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');

/* ── a big file made here (not committed) ── */
function bigFile(name, mb){
  const f = path.join(TMP, name), fd = fs.openSync(f, 'w'), b = Buffer.alloc(1048576);
  for (let i = 0; i < mb; i++) { crypto.randomFillSync(b, 0, 4096); b.writeUInt32LE(i, 8192); fs.writeSync(fd, b); }
  fs.closeSync(fd); return f;
}

/* ── a fake Supabase resumable-upload server ── */
function tusServer(opt){
  opt = opt || {};
  const ups = {}, st = { posts: 0, patches: 0, heads: 0, drops: 0 };
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (q.method === 'POST' && u.pathname === '/storage/v1/upload/resumable') {
      st.posts++; const len = +q.headers['upload-length'];
      if (opt.limit && len > opt.limit) { r.writeHead(413, { 'content-type': 'application/json' }); return r.end('{"statusCode":"413","error":"Payload too large","message":"The object exceeded the maximum allowed size"}'); }
      if (!/^Bearer /.test(q.headers.authorization || '')) { r.writeHead(401); return r.end('{}'); }
      const meta = Object.fromEntries(String(q.headers['upload-metadata']).split(',').map(p => { const [k, v] = p.split(' '); return [k, Buffer.from(v, 'base64').toString()]; }));
      const id = crypto.randomBytes(6).toString('hex'); ups[id] = { len, off: 0, meta, file: path.join(TMP, 'srv-' + id), at: 0 }; fs.writeFileSync(ups[id].file, '');
      r.writeHead(201, { location: '/storage/v1/upload/resumable/' + id, 'tus-resumable': '1.0.0' }); return r.end();
    }
    const m = /^\/storage\/v1\/upload\/resumable\/(\w+)$/.exec(u.pathname), x = m && ups[m[1]];
    if (!x) { r.writeHead(404); return r.end(); }
    if (q.method === 'HEAD') { st.heads++; r.writeHead(200, { 'upload-offset': String(x.off), 'upload-length': String(x.len) }); return r.end(); }
    if (q.method === 'PATCH') {
      st.patches++; const n = st.patches;
      if (+q.headers['upload-offset'] !== x.off) { r.writeHead(409); return r.end(); }
      const parts = []; let got = 0, dropped = false;
      q.on('data', d => {
        if (dropped) return;
        if (opt.dropAt && opt.dropAt.includes(n) && got + d.length > 2 * 1048576) {   /* the connection dies part-way: the store kept what arrived */
          const keep = d.subarray(0, Math.max(0, 2 * 1048576 - got)); parts.push(keep); got += keep.length; dropped = true; st.drops++;
          fs.appendFileSync(x.file, Buffer.concat(parts)); x.off += got; q.socket.destroy(); return;
        }
        parts.push(d); got += d.length;
      });
      q.on('end', () => { if (dropped) return; fs.appendFileSync(x.file, Buffer.concat(parts)); x.off += got; r.writeHead(204, { 'upload-offset': String(x.off) }); r.end(); });
      return;
    }
    r.writeHead(405); r.end();
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res({ srv, st, ups, base: 'http://127.0.0.1:' + srv.address().port })));
}
function memStore(){ const m = {}; return { m, get: k => m[k] ? JSON.parse(m[k]) : null, set: (k, v) => { m[k] = JSON.stringify(Object.assign({}, m[k] ? JSON.parse(m[k]) : {}, v)); }, del: k => { delete m[k]; } }; }
const fileBlob = f => fs.openAsBlob(f).then(b => Object.assign(b, { name: path.basename(f), lastModified: fs.statSync(f).mtimeMs | 0 }));

console.log('1. resumable upload');
const big = bigFile('PlanSet-400pages.pdf', 310), bigMd5 = md5f(big);
{
  const T = await tusServer({ dropAt: [3, 9] }), file = await fileBlob(big), store = memStore(); const seen = [];
  const t0 = Date.now();
  const res = await C.tusUpload({ fetch, endpoint: T.base + '/storage/v1/upload/resumable', file, bucket: 'crm-plans', objectName: 'jobs/P3/bp1/PlanSet-400pages.pdf', contentType: 'application/pdf',
    headers: () => ({ Authorization: 'Bearer test' }), store, onProgress: p => seen.push(p.sent), wait: () => Promise.resolve() });
  const id = Object.keys(T.ups)[0], srvMd5 = md5f(T.ups[id].file);
  ok(res.size === file.size && res.md5 === bigMd5 && srvMd5 === bigMd5, '310 MB plan set uploaded whole; MD5 (client) = MD5 (file) = MD5 (what the store holds)', { res: res.md5, f: bigMd5, s: srvMd5 });
  ok(T.st.drops === 2 && T.st.posts === 1 && T.st.heads >= 2, 'two dropped connections were picked up where they stopped (one upload, HEAD for the offset) — not started over', T.st);
  ok(T.st.patches <= Math.ceil(file.size / C.TUS_CHUNK) + 4, '6 MB pieces: ' + T.st.patches + ' PATCH requests for ' + Math.ceil(file.size / C.TUS_CHUNK) + ' pieces');
  ok(seen.every((v, i) => i === 0 || v >= seen[i - 1]) && seen[seen.length - 1] === file.size, 'progress only goes forward and ends at 100%');
  ok(T.ups[id].meta.bucketName === 'crm-plans' && T.ups[id].meta.objectName === 'jobs/P3/bp1/PlanSet-400pages.pdf', 'bucket + object name sent in Upload-Metadata', T.ups[id].meta);
  console.log('    (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  T.srv.close();
}
{ /* the closed tab: stop after 5 pieces, then a NEW upload call with the same kept address */
  const T = await tusServer(), file = await fileBlob(big), store = memStore(); let n = 0;
  let e1 = null; try { await C.tusUpload({ fetch, endpoint: T.base + '/storage/v1/upload/resumable', file, bucket: 'crm-plans', objectName: 'jobs/P3/bp2/x.pdf', headers: () => ({ Authorization: 'Bearer t' }), store, shouldStop: () => ++n > 5 }); } catch (e) { e1 = e; }
  const kept = Object.values(store.m).length, id = Object.keys(T.ups)[0], mid = T.ups[id].off;
  ok(e1 && e1.kind === 'stopped' && kept === 1 && mid === 5 * C.TUS_CHUNK, 'stopped (tab closed) at 5 pieces; the upload address is kept for this file', { kind: e1 && e1.kind, kept, mid });
  const res = await C.tusUpload({ fetch, endpoint: T.base + '/storage/v1/upload/resumable', file: await fileBlob(big), bucket: 'crm-plans', objectName: 'jobs/P3/bp2/x.pdf', headers: () => ({ Authorization: 'Bearer t' }), store });
  ok(res.resumedFrom === mid && T.st.posts === 1 && res.md5 === bigMd5 && md5f(T.ups[id].file) === bigMd5 && !Object.keys(store.m).length, 'picking the same file again resumes at ' + C.mb(mid) + ' (no new upload), MD5 still right, the kept address cleared', { r: res.resumedFrom, posts: T.st.posts });
  T.srv.close();
}
{ const T = await tusServer({ limit: 50 * 1048576 }); let e = null;
  try { await C.tusUpload({ fetch, endpoint: T.base + '/storage/v1/upload/resumable', file: await fileBlob(big), bucket: 'crm-plans', objectName: 'jobs/P3/bp3/x.pdf', headers: () => ({ Authorization: 'Bearer t' }) }); } catch (x) { e = x; }
  ok(e && e.kind === 'toobig' && e.status === 413, 'the store\'s 50 MB limit → kind "toobig" (the job shows the Supabase steps)', e && { kind: e.kind, status: e.status });
  T.srv.close(); }

console.log('2. streamed ZIP');
{ const parts = [], drive = []; let peak = 0;
  const ch = C.chunker(8 * 1048576, async (piece, at, last) => { drive.push({ n: piece.length, at, last }); peak = Math.max(peak, piece.length); fs.appendFileSync(path.join(TMP, 'stream.zip'), piece); });
  const Z = C.zipWriter(u => ch.feed(u)); const file = await fileBlob(big);
  await Z.add('09 Plans & drawings/PlanSet-400pages.pdf', file, { size: file.size }); await Z.add('00 Job summary.pdf', C.textPdf('Demo — summary', ['a', 'b'])); await Z.add('08 Notes & messages/notes.csv', C.csv([['a', 'b'], ['1', 'x,y']]));
  const zz = await Z.finish(); await ch.end();
  const z = path.join(TMP, 'stream.zip');
  const py = execFileSync('python3', ['-I', '-c', 'import zipfile,sys,hashlib; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip()); print(hashlib.md5(z.read("09 Plans & drawings/PlanSet-400pages.pdf")).hexdigest()); print(len(z.infolist()))', z]).toString().trim().split('\n');
  ok(py[0] === 'None' && py[1] === bigMd5 && py[2] === '3', 'a valid ZIP: the plan set inside is byte-for-byte the original', py);
  ok(peak <= 8 * 1048576 && drive.length > 30 && drive[drive.length - 1].last && drive.slice(0, -1).every(d => d.n === 8 * 1048576 && !d.last), 'sent in ' + drive.length + ' pieces of 8 MB (multiples of 256 KB; Drive), the last one marked last — never the whole archive at once');
  const z64 = []; const Z2 = C.zipWriter(u => { z64.push(Buffer.from(u)); }, { forceZip64: true }); await Z2.add('a.txt', 'hello'); await Z2.add('b.bin', crypto.randomBytes(100000)); await Z2.finish();
  fs.writeFileSync(path.join(TMP, 'z64.zip'), Buffer.concat(z64));
  ok(execFileSync('python3', ['-I', '-c', 'import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).testzip())', path.join(TMP, 'z64.zip')]).toString().trim() === 'None', 'ZIP64 form (archives over 4 GB) reads back');
  ok(zz.entries === 3, 'entries counted'); fs.unlinkSync(z);
}

/* ── the server's rules with fake connections ── */
function world(opt){
  opt = opt || {};
  const kv = { gc_bigplans: [], gc_bigplans_log: [], gc_bigplans_settings: [] }, objs = {}, driveFiles = {}, kicks = [], dels = [];
  let now = Date.parse('2026-12-01T15:00:00Z');
  const crm = { projects: [
    { id: 'P1', po: 'PO-2001', name: 'Demo Won School', status: 'Active', contract: 250000 },
    { id: 'P2', po: 'PO-2002', name: 'Demo Lost Bid', status: 'Bidding' },
    { id: 'P3', po: 'PO-2003', name: 'Demo Done Job', status: 'Completed' }], leads: [], plans: [] };
  let bidJobs = [];
  const D = {
    now: () => now,
    kvList: async k => JSON.parse(JSON.stringify(kv[k] || [])),
    kvUpdate: async (k, mutate) => { const m = mutate(JSON.parse(JSON.stringify(kv[k] || []))); if (!m || !m.list) return { ok: true, unchanged: true, result: m && m.result }; kv[k] = JSON.parse(JSON.stringify(m.list)); return { ok: true, result: m.result, list: kv[k] }; },
    crm: async () => JSON.parse(JSON.stringify(crm)),
    storage: {
      del: async (b, paths) => { paths.forEach(p => { dels.push(b + '/' + p); delete objs[b + '/' + p]; }); return paths.length; },
      sign: async (b, p) => 'https://sb.test/signed/' + encodeURIComponent(p),
      size: async (b, p) => objs[b + '/' + p] ? objs[b + '/' + p].length : null,
      read: async (b, p, s0, e) => objs[b + '/' + p].subarray(s0, e + 1)
    },
    drive: {
      configured: () => opt.drive !== false,
      folder: async (kind, p) => ({ id: kind + '-' + p.id, url: 'https://drive.google.com/drive/folders/' + kind + '-' + p.id }),
      start: async (folder, name) => { const id = 'up' + crypto.randomBytes(3).toString('hex'); driveFiles[id] = { folder, name, parts: [] }; return 'https://drive.test/' + id; },
      put: async (url, chunk, start, total) => { const id = url.split('/').pop(), f = driveFiles[id]; f.parts.push(Buffer.from(chunk)); if (total != null && start + chunk.length === total) { f.done = true; return { done: true, file: { id } }; } return { done: false }; },
      meta: async id => { const f = driveFiles[id]; const b = Buffer.concat(f.parts); if (opt.corrupt) b[0] ^= 1; return { id, size: String(b.length), md5Checksum: crypto.createHash('md5').update(b).digest('hex'), webViewLink: 'https://drive.google.com/file/d/' + id + '/view' }; }
    },
    bidJobs: async () => opt.bidDown ? null : bidJobs,
    kick: async ids => { kicks.push(ids); return true; }
  };
  return { kv, objs, driveFiles, kicks, dels, crm, D, setNow: t => { now = t; }, now: () => now, setBid: l => { bidJobs = l; } };
}
const ADMIN = { ok: true, email: 'admin@example.test', role: 'admin', admin: true };
const OFFICE = { ok: true, email: 'office@example.test', role: 'Office Admin', office: true };
const PM = { ok: true, email: 'pm@example.test', role: 'Project Manager' };
async function put(w, pid, name, mb, who){
  const id = 'bp' + crypto.randomBytes(5).toString('hex'), data = crypto.randomBytes(Math.round(mb * 1048576)), p = C.objectName(pid, id, name);
  w.objs['crm-plans/' + p] = data;
  const r = await L.act(w.D, who || PM, { action: 'register', pid, id, name, size: data.length, type: 'application/pdf', path: p, md5: crypto.createHash('md5').update(data).digest('hex') });
  return Object.assign({ data }, r.file || {}, { r });
}
const logActs = w => w.kv.gc_bigplans_log.map(x => x.act);

console.log('3. closed-job archive');
{ const w = world();
  const a = await put(w, 'P3', 'Arch set A.pdf', 30), b = await put(w, 'P3', 'Struct set B.pdf', 25), k = await put(w, 'P3', 'Survey keep.pdf', 22);
  ok(a.r.ok && a.state === 'stored' && a.md5 && w.kv.gc_bigplans.length === 3, 'a PM uploads plan sets (registered with their MD5)');
  const bad = await L.act(w.D, PM, { action: 'register', pid: 'P3', id: 'bpxxxxxxx1', name: 'x.pdf', size: 5, md5: 'a'.repeat(32), path: 'jobs/OTHER/x.pdf' });
  ok(!bad.ok, 'a path outside the job\'s folder is refused');
  w.kv.gc_bigplans.push({ id: 'bpsmall0001', pid: 'P3', name: 'Lien waiver.pdf', size: 300000, kind: 'doc', state: 'stored', bucket: 'crm-plans', path: 'jobs/P3/bpsmall0001/Lien waiver.pdf' });
  w.objs['crm-plans/jobs/P3/bpsmall0001/Lien waiver.pdf'] = Buffer.from('small');
  ok((await L.act(w.D, PM, { action: 'keep', id: k.id, keep: true })).ok, 'a PM marks a plan set "keep for records"');
  ok((await L.act(w.D, PM, { action: 'archive-start', pid: 'P3', files: [a.id] })).code === 403, 'a PM cannot archive (role)');
  const ids = [a.id, b.id, k.id, 'bpsmall0001'];
  const st = await L.act(w.D, OFFICE, { action: 'archive-start', pid: 'P3', files: ids, name: 'PO-2003 Demo Done Job — closed-job archive.zip' });
  ok(st.ok && st.where === 'drive' && /drive\.test/.test(st.uploadUrl) && /closed-P3/.test(st.folderUrl), 'the office starts the archive → Google Drive GrayCo Closed Jobs/<PO> <job>', st);
  /* the browser's part: a streamed ZIP into Drive, MD5 as it goes */
  const H = C.md5(); let size = 0, file = null;
  const ch = C.chunker(8 * 1048576, async (piece, at, last) => { const r = await w.D.drive.put(st.uploadUrl, piece, at, last ? at + piece.length : null); if (r.done) file = r.file; });
  const Z = C.zipWriter(async u => { H.update(u); size += u.length; await ch.feed(u); });
  for (const f of [a, b, k]) await Z.add('09 Plans & drawings/' + f.name, { size: f.size, chunks: (async function*(){ for (let o = 0; o < f.size; o += 8 * 1048576) yield await w.D.storage.read('crm-plans', f.path, o, Math.min(f.size, o + 8 * 1048576) - 1); })() });
  await Z.add('00 Job summary.pdf', C.textPdf('PO-2003 Demo Done Job', ['Status: Completed'])); await Z.finish(); await ch.end();
  const wrong = await L.act(w.D, OFFICE, { action: 'archive-verify', archiveId: st.archiveId, driveFileId: file.id, md5: '0'.repeat(32), size });
  ok(!wrong.ok && !w.dels.length && w.kv.gc_bigplans.filter(f => f.state === 'stored').length === 4 && logActs(w).includes('archive-verify-failed'), 'a fingerprint that does not match Drive\'s → NOT verified, nothing deleted, logged', wrong);
  const v = await L.act(w.D, OFFICE, { action: 'archive-verify', archiveId: st.archiveId, driveFileId: file.id, md5: H.hex(), size });
  const S = id => w.kv.gc_bigplans.find(f => f.id === id);
  ok(v.ok && v.verified && v.removed.length === 2 && v.removed.includes(a.id) && v.removed.includes(b.id), 'Drive\'s md5Checksum + size match → verified; the 2 big plan sets leave CRM storage', v);
  ok(S(k.id).state === 'stored' && w.objs['crm-plans/' + k.path] && S('bpsmall0001').state === 'stored' && w.objs['crm-plans/jobs/P3/bpsmall0001/Lien waiver.pdf'], 'the plan set kept for records and the small document stay in the CRM');
  ok(S(a.id).state === 'archived' && S(a.id).stub.where === 'drive' && /drive\.google\.com\/file/.test(S(a.id).stub.link) && S(a.id).stub.size === a.size && S(a.id).stub.at, 'each removed file leaves a stub: Archived to Google Drive · link · date · size', S(a.id).stub);
  ok(w.dels.length === 2 && w.dels.every(d => /^crm-plans\/jobs\/P3\//.test(d)), 'only those two objects were deleted from storage', w.dels);
  const lg = w.kv.gc_bigplans_log.filter(x => x.act === 'deleted-after-archive');
  ok(lg.length === 2 && lg.every(x => x.who === OFFICE.email && x.at && /Google Drive/.test(x.where) && x.name && x.size), 'every delete is logged (who, when, what, where)', lg[0]);
  ok(JSON.stringify(w.crm.projects.find(p => p.id === 'P3')) === JSON.stringify({ id: 'P3', po: 'PO-2003', name: 'Demo Done Job', status: 'Completed' }), 'the job record itself is untouched');
}
{ const w = world({ drive: false });
  const a = await put(w, 'P3', 'Plans.pdf', 24);
  const st = await L.act(w.D, ADMIN, { action: 'archive-start', pid: 'P3', files: [a.id] });
  ok(st.ok && st.where === 'download' && !st.uploadUrl, 'Drive not set up → the archive is a download');
  const v0 = await L.act(w.D, ADMIN, { action: 'archive-verify', archiveId: st.archiveId, md5: 'f'.repeat(32), size: 10 });
  ok(!v0.ok && !w.dels.length, 'before it was built, nothing can be "verified" and nothing is deleted');
  const zipMd5 = crypto.createHash('md5').update('zip-bytes').digest('hex');
  ok((await L.act(w.D, ADMIN, { action: 'archive-built', archiveId: st.archiveId, md5: zipMd5, size: 9 })).ok, 'the built archive\'s fingerprint is recorded');
  const v1 = await L.act(w.D, ADMIN, { action: 'archive-verify', archiveId: st.archiveId, md5: crypto.createHash('md5').update('other').digest('hex'), size: 5 });
  ok(!v1.ok && !w.dels.length, 'the person picks a different file → not verified, nothing deleted', v1);
  const v2 = await L.act(w.D, ADMIN, { action: 'archive-verify', archiveId: st.archiveId, md5: zipMd5, size: 9 });
  const f = w.kv.gc_bigplans.find(x => x.id === a.id);
  ok(v2.ok && f.state === 'archived' && f.stub.where === 'download' && w.dels.length === 1, 'the saved file matches → the plan set leaves the CRM, stub "saved off the CRM (download)"', f.stub);
}

console.log('4. lost jobs');
{ const w = world(), DAY = 864e5;
  const a = await put(w, 'P2', 'Bid plans.pdf', 40), k = await put(w, 'P2', 'Keep me.pdf', 30);
  w.kv.gc_bigplans.push({ id: 'bpsmalldoc1', pid: 'P2', name: 'Bid form.pdf', size: 200000, kind: 'doc', state: 'stored', bucket: 'crm-plans', path: 'jobs/P2/bpsmalldoc1/Bid form.pdf' });
  await L.act(w.D, PM, { action: 'keep', id: k.id, keep: true });
  w.crm.projects.find(p => p.id === 'P2').status = 'Lost';
  const r1 = await L.act(w.D, PM, { action: 'lost-sync', pid: 'P2' });
  const A = () => w.kv.gc_bigplans.find(f => f.id === a.id);
  ok(r1.scheduled === 1 && Date.parse(A().lostDeleteAt) === w.now() + 30 * DAY, 'marked Lost → its big plan set is scheduled for deletion in 30 days (' + A().lostDeleteAt.slice(0, 10) + ')', r1);
  ok(!w.kv.gc_bigplans.find(f => f.id === k.id).lostDeleteAt && !w.kv.gc_bigplans.find(f => f.id === 'bpsmalldoc1').lostDeleteAt, 'the plan set kept for records and the small document are not scheduled');
  w.setNow(w.now() + 10 * DAY); w.crm.projects.find(p => p.id === 'P2').status = 'Bidding';
  const r2 = await L.sweep(w.D);
  ok(r2.lost.cancelled === 1 && !A().lostDeleteAt && A().state === 'stored', 'reopened within 30 days → the deletion is cancelled', r2);
  w.crm.projects.find(p => p.id === 'P2').status = 'Lost'; await L.sweep(w.D);
  ok(A().lostDeleteAt && Date.parse(A().lostDeleteAt) === w.now() + 30 * DAY, 'Lost again → a new 30 days');
  await L.act(w.D, PM, { action: 'keep', id: a.id, keep: true });
  ok(!A().lostDeleteAt && A().keep, '"Keep plans" cancels it');
  ok((await L.act(w.D, PM, { action: 'keep', id: a.id, keep: false })).code === 403, 'a PM cannot take "keep" off (admin / office)');
  await L.act(w.D, ADMIN, { action: 'keep', id: a.id, keep: false }); await L.sweep(w.D);
  const due = A().lostDeleteAt;
  w.setNow(w.now() + 29 * DAY); await L.sweep(w.D);
  ok(A().state === 'stored' && !w.dels.length, 'day 29: still there');
  w.setNow(w.now() + 2 * DAY); const r3 = await L.sweep(w.D);
  ok(r3.lost.deleted === 1 && A().state === 'deleted' && A().stub.where === 'deleted' && w.dels.length === 1 && w.dels[0].endsWith(a.path), 'day 31: the nightly run deletes the lost job\'s big plan set (due ' + due.slice(0, 10) + ')', r3);
  ok(w.kv.gc_bigplans.find(f => f.id === k.id).state === 'stored' && w.kv.gc_bigplans.find(f => f.id === 'bpsmalldoc1').state === 'stored', 'kept-for-records and small documents stay');
  ok(['lost-scheduled', 'lost-cancelled', 'keep', 'unkeep', 'lost-deleted'].every(x => logActs(w).includes(x)) && w.kv.gc_bigplans_log.find(x => x.act === 'lost-deleted').who === 'system (nightly)', 'every step logged', logActs(w));
  ok(w.crm.projects.find(p => p.id === 'P2').status === 'Lost' && w.crm.projects.length === 3, 'the job record stays');
}

console.log('5. model built → move to Google Drive');
{ const w = world();
  const a = await put(w, 'P1', 'Permit set.pdf', 33);
  let r = await L.act(w.D, ADMIN, { action: 'move', id: a.id });
  ok(!r.ok && /No PlanBuilder model/.test(r.error), 'no model yet → refused', r);
  await L.act(w.D, PM, { action: 'pb-used', id: a.id });
  w.setNow(w.now() + 3600e3);
  w.crm.plans.push({ id: 'pl1', pid: 'P1', name: 'School takeoff', savedAt: new Date(w.now()).toISOString(), data: { levels: [{ walls: [{ id: 'w1' }] }] } });
  const lst = await L.act(w.D, PM, { action: 'list', pid: 'P1' });
  ok(lst.files[0].model && lst.files[0].model.name === 'School takeoff', 'the job shows "🧱 Model built"', lst.files[0].model);
  w.setBid([{ id: 'BJ1', title: 'Demo Won School — bids', crmProjectId: 'P1', status: 'open', bidDueDate: '2026-12-20' }]);
  r = await L.act(w.D, ADMIN, { action: 'move', id: a.id });
  ok(!r.ok && /bid portal is serving these plans to subs for an open bid \(Demo Won School — bids, due 2026-12-20\)/.test(r.error) && !w.kicks.length, 'the bid portal serves the plans for an open bid → refused and says why', r);
  ok((await L.act(w.D, PM, { action: 'move', id: a.id })).code === 403, 'a PM cannot move (role)');
  w.setBid([{ id: 'BJ1', title: 'Demo Won School — bids', crmProjectId: 'P1', status: 'open', biddingClosed: true }]);
  r = await L.act(w.D, ADMIN, { action: 'move', id: a.id });
  ok(r.ok && r.queued && w.kicks.length === 1 && w.kv.gc_bigplans[0].state === 'moving', 'bidding closed → handed to the background mover', r);
  const out = await L.moveFiles(w.D, w.kicks[0], { by: ADMIN.email });
  const f = w.kv.gc_bigplans[0], df = Object.values(w.driveFiles)[0];
  ok(out[0].ok && f.state === 'moved' && f.stub.where === 'drive' && /drive\.google\.com/.test(f.stub.link) && w.dels.length === 1, 'copied to Drive (GrayCo Plans) in pieces, md5Checksum verified, then removed from CRM storage; stub "Plans in Google Drive · open"', f.stub);
  ok(df.folder === 'plans-P1' && df.parts.length === 5 && Buffer.concat(df.parts).equals(a.data), 'Drive holds the exact bytes (5 × 8 MB pieces)');
  ok(logActs(w).includes('moved-to-drive') && logActs(w).includes('opened-in-planbuilder'), 'logged');
}
{ const w = world({ corrupt: true });
  const a = await put(w, 'P1', 'Permit set.pdf', 9); w.setNow(w.now() + 1000); w.crm.plans.push({ id: 'pl', pid: 'P1', savedAt: new Date(w.now()).toISOString(), built: true });
  await L.act(w.D, ADMIN, { action: 'move', id: a.id }); const out = await L.moveFiles(w.D, [a.id], {});
  ok(!out[0].ok && w.kv.gc_bigplans[0].state === 'stored' && !w.dels.length && logActs(w).includes('move-failed'), 'Drive\'s copy does not match → nothing deleted, back to "in the CRM", logged', out[0]);
}
{ const w = world({ bidDown: true }); const a = await put(w, 'P1', 'x.pdf', 2); w.setNow(w.now() + 1000); w.crm.plans.push({ id: 'pl', pid: 'P1', savedAt: new Date(w.now()).toISOString(), built: true });
  const r = await L.act(w.D, ADMIN, { action: 'move', id: a.id }); ok(!r.ok && /could not be checked/.test(r.error), 'the bid portal cannot be read → nothing moves', r); }
{ const w = world({ drive: false }); const a = await put(w, 'P1', 'x.pdf', 3); w.setNow(w.now() + 1000); w.crm.plans.push({ id: 'pl', pid: 'P1', savedAt: new Date(w.now()).toISOString(), built: true });
  const r = await L.act(w.D, OFFICE, { action: 'move', id: a.id });
  ok(r.ok && r.where === 'download' && /signed/.test(r.url), 'Drive not connected → download it first');
  const bad = await L.act(w.D, OFFICE, { action: 'move-verify', id: a.id, md5: '1'.repeat(32), size: a.size });
  ok(!bad.ok && !w.dels.length, 'the wrong saved file → nothing deleted');
  const good = await L.act(w.D, OFFICE, { action: 'move-verify', id: a.id, md5: a.md5, size: a.size });
  ok(good.ok && w.kv.gc_bigplans[0].state === 'moved' && w.kv.gc_bigplans[0].stub.where === 'download', 'the saved copy matches the upload fingerprint → removed, stub on the job');
}
{ const w = world(); const DAY = 864e5; const a = await put(w, 'P1', 'auto.pdf', 2); w.setNow(w.now() + 1000);
  w.crm.plans.push({ id: 'pl', pid: 'P1', savedAt: new Date(w.now()).toISOString(), built: true });
  w.setNow(w.now() + 20 * DAY); await L.sweep(w.D);
  ok(!w.kicks.length, 'automatic move is OFF by default');
  ok((await L.act(w.D, OFFICE, { action: 'settings', autoMoveDays: 14 })).code === 403, 'only an admin turns it on');
  await L.act(w.D, ADMIN, { action: 'settings', autoMoveDays: 30 }); await L.sweep(w.D);
  ok(!w.kicks.length, '30 days set, model 20 days old → not yet');
  w.setNow(w.now() + 11 * DAY); const r = await L.sweep(w.D);
  ok(r.autoMove === 1 && w.kicks[0][0] === a.id && w.kv.gc_bigplans[0].state === 'moving', '31 days after the model → queued for the move', r);
}
console.log('6. the doors');
{ process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
  const ids = ['bp1', 'bp2'], ts = Date.now(), sig = L.sign(ids, ts);
  ok(L.signOk(ids, ts, sig) && !L.signOk(ids, ts, sig.replace(/^./, c => c === 'a' ? 'b' : 'a')) && !L.signOk(['bp3'], ts, sig) && !L.signOk(ids, ts - 20 * 60e3, L.sign(ids, ts - 20 * 60e3)), 'the background mover only runs work signed by the server (and fresh)');
  const bg = require(path.join(ROOT, 'netlify/functions/bigplans-move-background.js'));
  ok((await bg.handler({ body: JSON.stringify({ ids, ts, sig: 'x' }) })).statusCode === 403, 'an unsigned call to the mover is refused');
  const h = require(path.join(ROOT, 'netlify/functions/bigplans.js'));
  const w = world(); h._deps = w.D; h._auth = async e => /pm/.test(e.headers.authorization) ? PM : e.headers.authorization ? ADMIN : { ok: false, code: 401, error: 'Sign in' };
  ok((await h.handler({ httpMethod: 'POST', headers: {}, body: '{"action":"list","pid":"P1"}' })).statusCode === 401, 'not signed in → 401');
  const lr = await h.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer pm' }, body: '{"action":"list","pid":"P3"}' }); const lj = JSON.parse(lr.body);
  ok(lr.statusCode === 200 && lj.ok && lj.closed === true && lj.can.archive === false, 'a PM sees the status (closed job) but may not archive', lj.can);
  delete process.env.SUPABASE_SERVICE_KEY;
  const gb = fs.readFileSync(path.join(ROOT, 'netlify/functions/gc-backup.js'), 'utf8'), toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  ok(/require\('\.\/_lib\/bigplans\.js'\)\.sweep\(\)/.test(gb) && /\[functions\."gc-backup"\]\s*\n\s*schedule = "15 7 \* \* \*"/.test(toml) && !/bigplans/.test(toml), 'the nightly sweep runs inside the existing daily gc-backup (no new schedule)');
  const src = ['bigplans-core.js', 'netlify/functions/_lib/bigplans.js', 'netlify/functions/bigplans.js', 'netlify/functions/bigplans-move-background.js', 'tools/bigplans_block.js', 'planbuilder/js/planurl.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  ok(!/eyJ[\w-]{10,}\.[\w-]{10,}/.test(src) && !/sk_live|sb_secret_|BEGIN PRIVATE/.test(src), 'no key-like strings in the new code');
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
