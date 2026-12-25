// test_BIGPLANS.mjs <build-dir> — patch BIGPLANS in the browser (offline harness, made-up people / jobs / files, nothing leaves this computer):
//   1. admin, job P1: ⬆ Upload a big plan set (320 MB, made here at run time) → 6 MB pieces with a progress bar; one connection
//      drop on the way is picked up (one upload, HEAD for the offset); the stored bytes = the file; the job lists it;
//      [screenshot: a big upload in progress]
//   2. too big for the store (413) → the owner's Supabase steps on the job;
//   3. P1 model built: "📦 Move plan set to Google Drive — model built" is disabled while the bid portal serves an open bid (says why);
//      bidding closed → the move runs, Drive's copy verified, stub "Plans in Google Drive · open";
//   4. P2 Lost: "🗑 Plans will be deleted <date> — job lost · Keep plans"; Keep plans cancels it;
//   5. P3 Completed: the closed-job offer → 📦 Archive job panel (the closing-documents checklist) [screenshot] → Build → a streamed
//      ZIP to Google Drive, verified, then the big plan set leaves the CRM (stub), the one kept for records stays; the ZIP holds the
//      closing documents, summary PDFs, notes CSV and the plan set byte-for-byte;
//   6. a PM: sees the status, no Archive / Move buttons; on a phone the card fits (no sideways scroll);
//   7. PlanBuilder ?plan=<signed address>: a 400-page plan set opens by range requests (only a small part is downloaded), thumbnails
//      one by one; 8. no page errors.
import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '';
const L = require(path.join(build, 'netlify/functions/_lib/bigplans.js'));
const C = require(path.join(build, 'bigplans-core.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep, mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/dev/shm', 'bigplansb-')); process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });   /* 880 MB of made-up plans: gone when the test ends, a miss or not */
const md5 = b => crypto.createHash('md5').update(b).digest('hex');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* files made here, at run time */
function bigFile(name, mb){ const f = path.join(TMP, name), fd = fs.openSync(f, 'w'), b = Buffer.alloc(1048576); b.write('%PDF-1.4\n'); for (let i = 0; i < mb; i++) { crypto.randomFillSync(b, 16, 4096); fs.writeSync(fd, b); } fs.closeSync(fd); return f; }
function planPdf(pages, padKb){   /* a 400-page plan set laid out like a CAD export: the page objects first, each page's heavy drawing data (an XObject) after them */
  const objs = ['', '<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'], kids = [], pad = 'x'.repeat(padKb * 1024), first = 4 + pages * 2;
  for (let i = 0; i < pages; i++) { const po = objs.length, co = po + 1; kids.push(po + ' 0 R');
    const body = 'q 0 0 1 rg 40 40 712 532 re S Q BT /F1 48 Tf 200 300 Td (Sheet A-' + (i + 1) + ') Tj ET';
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R >> /XObject << /D ' + (first + i) + ' 0 R >> >> /Contents ' + co + ' 0 R >>');
    objs.push('<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'); }
  for (let i = 0; i < pages; i++) objs.push('<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Length ' + pad.length + ' >>\nstream\n' + pad + '\nendstream');
  objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages + ' >>';
  const f = path.join(TMP, 'plans400.pdf'), fd = fs.openSync(f, 'w'); let off = 0; const xref = [];
  const w = t => { fs.writeSync(fd, t); off += Buffer.byteLength(t); };
  w('%PDF-1.4\n'); for (let n = 1; n < objs.length; n++) { xref[n] = off; w(n + ' 0 obj\n' + objs[n] + '\nendobj\n'); }
  const xs = off; let x = 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n'; for (let n = 1; n < objs.length; n++) x += String(xref[n]).padStart(10, '0') + ' 00000 n \n';
  w(x + 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xs + '\n%%EOF\n'); fs.closeSync(fd); return f;
}
const BIG = bigFile('Demo Plan Set 400 pages.pdf', 320), BIGMD5 = md5(fs.readFileSync(BIG));
const PDF400 = planPdf(400, 240);
const dataPdf = t => 'data:application/pdf;base64,' + Buffer.from(C.textPdf(t, [t])).toString('base64');

/* ── the server side: the real _lib/bigplans.js with fake storage / Drive / bid portal ── */
const OBJ = {};   /* 'crm-plans/<path>' → file on disk */
const kv = { gc_bigplans: [], gc_bigplans_log: [], gc_bigplans_settings: [] };
const DRIVE = {}; let bidJobs = [], pbPlans = [], kicks = 0;
function put(pid, name, mb, extra){ const id = 'bp' + crypto.randomBytes(5).toString('hex'), p = C.objectName(pid, id, name), f = path.join(TMP, id), b = crypto.randomBytes(mb * 1048576); fs.writeFileSync(f, b); OBJ['crm-plans/' + p] = f;
  kv.gc_bigplans.push(Object.assign({ id, pid, job: pid, name, size: b.length, type: 'application/pdf', bucket: 'crm-plans', path: p, md5: md5(b), kind: 'plan', state: 'stored', keep: false, uploadedAt: ago(5), by: 'Demo PM' }, extra || {})); return { id, md5: md5(b), size: b.length }; }
const D = {
  now: () => Date.now(),
  kvList: async k => JSON.parse(JSON.stringify(kv[k] || [])),
  kvUpdate: async (k, mutate) => { const m = mutate(JSON.parse(JSON.stringify(kv[k] || []))); if (!m || !m.list) return { ok: true, result: m && m.result }; kv[k] = JSON.parse(JSON.stringify(m.list)); return { ok: true, result: m.result, list: kv[k] }; },
  crm: async () => ({ projects: H.cget('projects') || [], leads: [], plans: pbPlans }),
  storage: {
    del: async (b, paths) => { paths.forEach(p => { const f = OBJ[b + '/' + p]; if (f) { fs.rmSync(f, { force: true }); delete OBJ[b + '/' + p]; } }); return paths.length; },
    sign: async (b, p) => 'https://sb.test/signed/' + encodeURIComponent(b + '/' + p),
    size: async (b, p) => OBJ[b + '/' + p] ? fs.statSync(OBJ[b + '/' + p]).size : null,
    read: async (b, p, s0, e) => { const fd = fs.openSync(OBJ[b + '/' + p], 'r'), buf = Buffer.alloc(e - s0 + 1); fs.readSync(fd, buf, 0, buf.length, s0); fs.closeSync(fd); return buf; }
  },
  drive: {
    configured: () => true,
    folder: async (kind, p) => ({ id: kind + '-' + p.id, url: 'https://drive.google.com/drive/folders/' + kind + '-' + p.id }),
    start: async (folder, name) => { const id = 'up' + crypto.randomBytes(3).toString('hex'), f = path.join(TMP, 'drive-' + id); fs.writeFileSync(f, ''); DRIVE[id] = { folder, name, file: f, pieces: 0, maxPiece: 0 }; return 'https://drive.test/up/' + id; },
    put: async (url, chunk, start, total) => { const id = url.split('/').pop(), d = DRIVE[id]; fs.appendFileSync(d.file, chunk); d.pieces++; d.maxPiece = Math.max(d.maxPiece, chunk.length); return total != null && start + chunk.length === total ? { done: true, file: { id } } : { done: false }; },
    meta: async id => { const b = fs.readFileSync(DRIVE[id].file); return { id, size: String(b.length), md5Checksum: md5(b), webViewLink: 'https://drive.google.com/file/d/' + id + '/view' }; }
  },
  bidJobs: async () => bidJobs,
  kick: async ids => { kicks++; setTimeout(() => L.moveFiles(D, ids, { by: 'background' }).catch(e => console.log('mover', e)), 50); return true; }
};
const WHO = { admin: { ok: true, email: mail('u-wesley'), role: 'admin', admin: true }, office: { ok: true, email: mail('u-office'), role: 'Office Admin', office: true }, pm: { ok: true, email: mail('u-pm'), role: 'staff' } };
H.onFn('bigplans', async ({ body, A }) => { try { return await L.act(D, WHO[A.name] || WHO.pm, body, 'http://app.local'); } catch (e) { return { ok: false, error: String(e && e.message) }; } });

function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-3001', name: 'Demo School Addition', client: 'Demo District', address: '1 Demo St', type: 'Commercial', pm: 'Demo PM', status: 'Active', contract: 950000, createdAt: ago(40), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-3002', name: 'Demo Clinic Bid', client: 'Demo Health', address: '2 Demo St', type: 'Commercial', pm: 'Demo PM', status: 'Lost', createdAt: ago(30), updatedAt: ago(1) },
    { id: 'P3', po: 'PO-3003', name: 'Demo Office Fit-out', client: 'Demo Corp', address: '3 Demo St', type: 'Commercial', pm: 'Demo PM', status: 'Completed', contract: 180000, createdAt: ago(200), updatedAt: ago(2),
      files: [{ id: 'f1', name: 'Signed contract.pdf', data: dataPdf('Signed contract'), type: 'application/pdf' }, { id: 'f2', name: 'Change order 1.pdf', data: dataPdf('CO 1'), type: 'application/pdf' },
        { id: 'f3', name: 'Final lien waiver.pdf', data: dataPdf('Lien waiver'), type: 'application/pdf' }, { id: 'f4', name: 'Final inspection permit.pdf', data: dataPdf('Permit final'), type: 'application/pdf' },
        { id: 'f5', name: 'Warranty letter.pdf', data: dataPdf('Warranty'), type: 'application/pdf' }, { id: 'f6', name: 'Punch list sign-off.pdf', data: dataPdf('Punch list'), type: 'application/pdf' },
        { id: 'f7', name: 'Final invoice 1042.pdf', data: dataPdf('Invoice 1042'), type: 'application/pdf' }, { id: 'f8', name: 'Plan room', type: 'link', data: 'https://example.test/planroom', link: 'https://example.test/planroom' }],
      invoices: [{ id: 'i1', number: '1041', date: '2026-10-01', amount: 120000, status: 'paid' }, { id: 'i2', number: '1042', date: '2026-11-15', amount: 60000, status: 'paid' }],
      payments: [{ id: 'y1', date: '2026-10-20', amount: 120000, method: 'check' }, { id: 'y2', date: '2026-11-28', amount: 60000, method: 'ACH' }],
      notes: [{ date: '2026-11-30', by: 'Demo PM', text: 'Final walkthrough done, customer happy.' }] }]);
  H.cset('leads', []); H.cset('customers', []);
}
async function boot(who, acct, access, opt){
  const A = await H.computer(who, Object.assign({ build }, opt && opt.mobile ? {} : { viewport: { width: 1440, height: 900 } }, opt || {}));
  if (access) await A.ctx.route(u => /\/rest\/v1\/rpc\/gc_my_access/.test(String(u.href || u)), r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(Object.assign({ sec2: true, admin: false, payroll: false, office: false }, access)) }));
  await storageRoutes(A);
  A.acceptConfirm = false;
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 3 && window._gcBigPlans && window._navToJob), null, 90000);
  /* TIMING: the 26 MB page keeps parsing (and late scripts keep adding buttons) after sign-in; wait for it instead of only 6 s */
  await H.waitFor(A, () => document.readyState !== 'loading', null, 120000);
  await sleep(6000);
  await A.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} });
  ok(signed, who + ': signed in; the plan-set code is on the page');
  return A;
}
/* the fake Supabase resumable endpoint, the signed addresses (with Range) and Google Drive's upload address */
const TUS = { posts: 0, patches: 0, heads: 0, drops: 0, ups: {}, delay: 0, dropAt: [], limit: 0 }, SERVED = { bytes: 0, reqs: 0 };
const ACAO = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
async function storageRoutes(A){
  await A.ctx.route(u => /\/storage\/v1\/upload\/resumable/.test(String(u.href || u)), async r => {
    const q = r.request(), m = q.method(), u = new URL(q.url()), hd = q.headers();
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: ACAO });
    if (m === 'POST') { TUS.posts++;
      if (TUS.limit && +hd['upload-length'] > TUS.limit) return r.fulfill({ status: 413, headers: ACAO, contentType: 'application/json', body: '{"statusCode":"413","error":"Payload too large","message":"The object exceeded the maximum allowed size"}' });
      const meta = Object.fromEntries(String(hd['upload-metadata']).split(',').map(p => { const [k, v] = p.split(' '); return [k, Buffer.from(v, 'base64').toString()]; }));
      const id = crypto.randomBytes(5).toString('hex'), f = path.join(TMP, 'tus-' + id); fs.writeFileSync(f, ''); TUS.ups[id] = { off: 0, len: +hd['upload-length'], meta, f, auth: hd.authorization || '' };
      return r.fulfill({ status: 201, headers: Object.assign({ location: 'https://' + H.SBH + '/storage/v1/upload/resumable/' + id }, ACAO), body: '' }); }
    const x = TUS.ups[u.pathname.split('/').pop()]; if (!x) return r.fulfill({ status: 404, headers: ACAO, body: '' });
    if (m === 'HEAD') { TUS.heads++; return r.fulfill({ status: 200, headers: Object.assign({ 'upload-offset': String(x.off), 'upload-length': String(x.len) }, ACAO), body: '' }); }
    if (m === 'PATCH') { const n = ++TUS.patches; if (TUS.delay) await sleep(TUS.delay);
      if (TUS.dropAt.includes(n)) { TUS.drops++; return r.abort('connectionreset'); }
      if (+hd['upload-offset'] !== x.off) return r.fulfill({ status: 409, headers: ACAO, body: '' });
      const b = q.postDataBuffer() || Buffer.alloc(0); fs.appendFileSync(x.f, b); x.off += b.length;
      if (x.off === x.len) { const p = x.meta.bucketName + '/' + x.meta.objectName; OBJ[p] = x.f; }
      return r.fulfill({ status: 204, headers: Object.assign({ 'upload-offset': String(x.off) }, ACAO), body: '' }); }
    return r.fulfill({ status: 405, headers: ACAO, body: '' });
  });
  await A.ctx.route(u => /^https:\/\/sb\.test\/signed\//.test(String(u.href || u)), async r => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: ACAO });
    const key = decodeURIComponent(new URL(q.url()).pathname.slice('/signed/'.length)), f = key === 'plans400' ? PDF400 : OBJ[key];
    if (!f) return r.fulfill({ status: 404, headers: ACAO, body: '' });
    const size = fs.statSync(f).size, rg = /bytes=(\d+)-(\d*)/.exec(q.headers().range || '');
    if (!rg) { SERVED.reqs++; SERVED.full = (SERVED.full || 0) + 1; return r.fulfill({ status: 200, headers: Object.assign({ 'accept-ranges': 'bytes', 'content-length': String(size), 'content-type': 'application/pdf' }, ACAO), body: q.method() === 'HEAD' ? '' : fs.readFileSync(f) }); }
    const s0 = +rg[1], e = Math.min(size - 1, rg[2] ? +rg[2] : size - 1), buf = Buffer.alloc(e - s0 + 1), fd = fs.openSync(f, 'r'); fs.readSync(fd, buf, 0, buf.length, s0); fs.closeSync(fd);
    SERVED.reqs++; if (key === 'plans400') SERVED.bytes += buf.length;
    return r.fulfill({ status: 206, headers: Object.assign({ 'accept-ranges': 'bytes', 'content-range': 'bytes ' + s0 + '-' + e + '/' + size, 'content-length': String(buf.length), 'content-type': 'application/pdf' }, ACAO), body: buf });
  });
  await A.ctx.route(u => /^https:\/\/drive\.test\/up\//.test(String(u.href || u)), async r => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: ACAO });
    const url = q.url(), cr = /bytes (\d+)-(\d+)\/(\d+|\*)/.exec(q.headers()['content-range'] || ''), b = q.postDataBuffer() || Buffer.alloc(0);
    const res = await D.drive.put(url, b, cr ? +cr[1] : 0, cr && cr[3] !== '*' ? +cr[3] : null);
    return res.done ? r.fulfill({ status: 200, headers: ACAO, contentType: 'application/json', body: JSON.stringify(res.file) }) : r.fulfill({ status: 308, headers: Object.assign({ range: 'bytes=0-' + (cr ? cr[2] : 0) }, ACAO), body: '' });
  });
}
/* 12/25: the job page keeps its panels behind the 🧰 Job tools buttons: open 🗂 Plan files as a person does */
const bpTap = async (A, sel) => { const b = A.page().locator('#gc-bp-card ' + sel); if (!await b.isVisible()) await A.page().locator('[data-jtb-k="#gc-bp-card"]').first().click({ timeout: 15000 }); await b.click({ timeout: 30000 }); };
const go = async (A, id) => { for (let k = 0; k < 5; k++) { await A.ev(id => { window._gcOpenProject = { id }; window._setView('projects'); window._navToJob(id); }, id);
  if (await H.waitFor(A, id => window._gcOpenProject && window._gcOpenProject.id === id && /← All Projects/.test((document.querySelector('main') || {}).innerText || '') && document.querySelector('#gc-bp-card[data-pid="' + id + '"]'), id, 6000)) return true; } return false; };
const card = A => A.ev(() => { const c = document.getElementById('gc-bp-card'); return c ? c.innerText : ''; });
/* patch BPBTNS: the job's top button row — every button / label in it (and ✉️ E-mail by the PO), with its rendered box */
const top = A => A.ev(() => { const row = document.querySelector('main .gc-toprow'); if (!row) return null;
  const box = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { t: (e.textContent || '').trim().slice(0, 30), h: Math.round(r.height * 10) / 10, top: r.top, mid: r.top + r.height / 2, left: r.left, right: r.right, fs: cs.fontSize, fw: cs.fontWeight, pad: cs.paddingLeft + ' ' + cs.paddingRight, rad: cs.borderTopLeftRadius, disp: cs.display, ai: cs.alignItems, bg: cs.backgroundColor }; };
  const items = [...row.children].filter(e => /^(BUTTON|LABEL|A)$/.test(e.tagName) && e.getBoundingClientRect().height > 0).map(box);
  const mail = document.querySelector('main .gc-jobhead ._gcJobMailBtn');
  return { items, mail: mail ? box(mail) : null, up: !!row.querySelector('#gc-bp-up [data-bp-pick]'), arc: !!row.querySelector('#gc-bp-arcbtn'), edit: [...row.children].some(e => /Edit Project/.test(e.textContent)), gen: [...row.children].some(e => /Generate Proposal/.test(e.textContent)),
    cardShown: (() => { const c = document.getElementById('gc-bp-card'); return !!(c && c.offsetHeight); })(), explain: /400-page plan sets|No big plan sets|sent in 6 MB pieces/.test(document.body.innerText), vw: innerWidth, sx: document.documentElement.scrollWidth }; });
const same = t => { const all = t.items.concat(t.mail && t.mail.h ? [t.mail] : [])   /* JOBMORE: ✉️ E-mail is under ⋯ More now */, hs = all.map(x => x.h), k = x => [x.fs, x.fw, x.pad, x.rad, x.disp, x.ai].join('|');
  return all.length >= 5 && Math.max(...hs) - Math.min(...hs) <= 1 && all.every(x => k(x) === k(all[0])) && t.items.every(x => t.items.every(y => Math.abs(y.mid - x.mid) <= 1 || Math.abs(y.mid - x.mid) >= x.h)); };   /* on one line = the same centre */
async function shot(A, name, sel){
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  const p = A.page(), cdp = await A.ctx.newCDPSession(p), vp = p.viewportSize();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: false });
  await p.evaluate(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await sleep(400);
  const box = await p.locator(sel).boundingBox();
  const clip = box ? { x: 0, y: Math.max(0, box.y - 140), width: vp.width, height: Math.min(vp.height - Math.max(0, box.y - 140), box.height + 240) } : undefined;
  await p.screenshot({ path: path.join(SHOTS, name), clip });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  console.log('    screenshot ' + path.join(SHOTS, name));
}

world();
const p2 = put('P2', 'Clinic bid plans.pdf', 25);
const p3a = put('P3', 'Fit-out plan set rev C.pdf', 40), p3k = put('P3', 'Survey keep for records.pdf', 21, { keep: true });

console.log('== admin');
const A = await boot('admin', 'u-wesley');
try {
  ok(await go(A, 'P1'), 'P1: the job page shows 📐 Plan sets (big files)');
  /* patch BPBTNS: no explanation, no lone empty card; ⬆ Upload plan set + 📦 Archive job in the top row, every button there one size */
  const t0 = await H.waitFor(A, () => !!document.querySelector('main .gc-toprow #gc-bp-up'), null, 8000) && await top(A);
  ok(t0 && t0.up && t0.arc && t0.edit && t0.gen, 'the top row (Generate Proposal … Edit Project) has ⬆ Upload plan set and 📦 Archive job', t0 && t0.items.map(x => x.t));
  ok(t0 && !t0.explain && !t0.cardShown && !/Upload a big plan set|400-page/.test(await card(A)), 'no explanation line, no "No big plan sets", the empty card is hidden', t0);
  ok(t0 && same(t0), 'desktop: every button in the top row and ✉️ E-mail the same height (±1 px), font, padding, corners, centred in line', t0 && t0.items.concat([t0.mail]).map(x => x && [x.t, x.h, x.fs, x.pad, x.rad, Math.round(x.mid)]));
  ok(t0 && t0.items.every(x => x.bg !== 'rgb(59, 46, 140)' && x.bg !== 'rgb(36, 25, 104)'), 'the new buttons are not navy (they match ✏️ Edit Project)');
  ok(await A.ev(() => new Promise(r => { const row = document.querySelector('main .gc-toprow'); let n = 0; const mo = new MutationObserver(l => { n += l.length; }); mo.observe(row, { childList: true }); setTimeout(() => { mo.disconnect(); r(n === 0); }, 4000); })), 'the row stays still (no button trading places between patches)');
  /* 1. the 320 MB upload, slowed down so it can be watched, one dropped connection */
  TUS.delay = 120; TUS.dropAt = [4];
  await A.page().setInputFiles('#gc-bp-up [data-bp-pick]', BIG);
  const mid = await H.waitFor(A, () => { const t = (document.querySelector('#gc-bp-card [data-uptxt]') || {}).textContent || ''; const m = /^(\d+)%/.exec(t); return m && +m[1] >= 30 ? t : null; }, null, 120000);
  ok(mid && /of 320 MB/.test(mid) && /keep this page open/.test(mid), 'progress shows "% · MB of 320 MB"', mid);
  ok(await A.ev(() => { const b = document.querySelector('#gc-bp-card [data-upbar]'); return b && parseFloat(b.style.width) >= 30; }), 'the progress bar moves');
  await shot(A, 'bigplans-upload-in-progress.png', '#gc-bp-card');
  TUS.delay = 0;
  const done = await H.waitFor(A, () => /Demo Plan Set 400 pages\.pdf/.test(((document.querySelector('#gc-bp-card [data-bpf]') || {}).innerText || '')), null, 180000);
  const up = Object.values(TUS.ups).find(u => /Demo Plan Set/.test(u.meta.objectName));
  ok(done && up && up.off === fs.statSync(BIG).size && md5(fs.readFileSync(up.f)) === BIGMD5, 'the whole 320 MB plan set is stored, byte-for-byte; the job lists it');
  ok(TUS.drops === 1 && TUS.posts === 1 && TUS.heads >= 1, 'the dropped connection was picked up where it stopped (one upload, no restart)', { drops: TUS.drops, posts: TUS.posts, heads: TUS.heads });
  ok(up.meta.bucketName === 'crm-plans' && /^jobs\/P1\/bp[a-z0-9]+\/Demo Plan Set 400 pages\.pdf$/.test(up.meta.objectName) && /^Bearer /.test(up.auth), 'into the private bucket crm-plans at jobs/P1/…, with the person\'s sign-in', up.meta);
  const rec = kv.gc_bigplans.find(f => f.pid === 'P1');
  ok(rec && rec.md5 === BIGMD5 && rec.size === fs.statSync(BIG).size && rec.state === 'stored', 'the job\'s record has the size and the MD5 taken while uploading');
  ok(/📐 Open in PlanBuilder/.test(await card(A)) && /Keep for records/.test(await card(A)), 'each plan set: 📐 Open in PlanBuilder · ☐ Keep for records');
  ok(await A.ev(() => !Object.keys(JSON.parse(localStorage.getItem('gc_bp_up_v1') || '{}')).length), 'nothing left "unfinished" on this computer');

  /* 2. too big for the store */
  TUS.limit = 50 * 1048576; const small = bigFile('Huge set.pdf', 60);
  await A.page().setInputFiles('#gc-bp-up [data-bp-pick]', small);
  const lim = await H.waitFor(A, () => { const e = document.querySelector('#gc-bp-card [data-bp-limit]'); return e ? e.innerText : null; }, null, 20000);
  ok(lim && /size limit is too low/.test(lim) && /Storage → Settings/.test(lim) && /Upload file size limit/.test(lim) && /docs\/bigplans\.sql/.test(lim), 'the store refuses the size (413) → the Supabase steps on the job', lim);
  TUS.limit = 0;
  await A.ev(() => { localStorage.removeItem('gc_bp_up_v1'); const S = window._gcBigPlans.state; S.limit = null; Object.keys(S.ups).forEach(k => { delete S.ups[k]; }); window._gcBigPlans.paint(true); });

  /* 3. model built → move; held back by an open bid */
  await A.ev(() => window._gcBigPlans.state.at = {});
  pbPlans = [{ id: 'pl1', pid: 'P1', name: 'School takeoff', savedAt: new Date(Date.now() + 1000).toISOString(), data: { levels: [{ walls: [{ id: 'w' }] }] } }];
  bidJobs = [{ id: 'BJ1', title: 'Demo School Addition — subs', crmProjectId: 'P1', status: 'open', bidDueDate: '2027-01-15' }];
  await sleep(1100); await A.ev(() => window._gcBigPlans.load('P1', true));
  const g = await H.waitFor(A, () => { const b = document.querySelector('#gc-bp-card [data-bp-move]'); const t = document.querySelector('#gc-bp-card [data-bp-guard]'); return b && t ? { dis: b.disabled, label: b.textContent, why: t.textContent, model: (document.querySelector('#gc-bp-card [data-bp-model]') || {}).innerText } : null; }, null, 15000);
  ok(g && g.dis && /Move plan set to Google Drive — model built/.test(g.label) && /bid portal is serving these plans to subs for an open bid \(Demo School Addition — subs, due 2027-01-15\)/.test(g.why) && /Model built in PlanBuilder \(School takeoff\)/.test(g.model), '🧱 model built: "📦 Move plan set to Google Drive — model built" is held back while the bid is open, and says why', g);
  bidJobs = [{ id: 'BJ1', title: 'Demo School Addition — subs', crmProjectId: 'P1', status: 'open', biddingClosed: true }];
  await A.ev(() => window._gcBigPlans.load('P1', true));
  await H.waitFor(A, () => { const b = document.querySelector('#gc-bp-card [data-bp-move]'); return b && !b.disabled; }, null, 10000);
  await bpTap(A, '[data-bp-move]');
  const moved = await H.waitFor(A, () => { const s = document.querySelector('#gc-bp-card [data-bp-stub]'); return s && /Plans in Google Drive/.test(s.innerText) ? s.innerText : null; }, null, 120000);
  const r1 = kv.gc_bigplans.find(f => f.pid === 'P1'), dmove = Object.values(DRIVE).find(d => d.folder === 'plans-P1');
  ok(moved && /open/.test(moved) && /320 MB/.test(moved) && r1.state === 'moved' && !OBJ['crm-plans/' + r1.path] && dmove && md5(fs.readFileSync(dmove.file)) === BIGMD5, 'bidding closed → moved: Drive holds the same bytes (verified), the CRM copy is gone, the job shows "📁 Plans in Google Drive · open · date · size"', moved);

  /* 4. P2 lost */
  ok(await go(A, 'P2'), 'P2 (Lost) opens');
  const lost = await H.waitFor(A, () => { const e = document.querySelector('#gc-bp-card [data-bp-lost]'); return e ? e.innerText : null; }, null, 20000);
  const due = new Date(Date.now() + 30 * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });   /* the browser's (and the office's) day, not this computer's */
  ok(lost && lost.includes('Plans will be deleted ' + due) && /job lost/.test(lost) && /Keep plans/.test(lost), '"🗑 Plans will be deleted ' + due + ' — job lost · Keep plans"', lost);
  ok(kv.gc_bigplans_log.some(x => x.act === 'lost-scheduled' && x.pid === 'P2'), 'the schedule is logged');
  await bpTap(A, '[data-bp-keepall]');
  ok(await H.waitFor(A, () => !document.querySelector('#gc-bp-card [data-bp-lost]') && document.querySelector('#gc-bp-card [data-bp-keep]').checked, null, 15000) && !kv.gc_bigplans.find(f => f.id === p2.id).lostDeleteAt, 'Keep plans → the deletion is cancelled, the plan set is kept for records');

  /* 5. P3 completed → the archive */
  ok(await go(A, 'P3'), 'P3 (Completed) opens');
  const offer = await H.waitFor(A, () => { const e = document.querySelector('#gc-bp-card [data-bp-closed]'); return e ? e.innerText : null; }, null, 20000);
  ok(offer && /This job is Completed/.test(offer) && /Archive job/.test(offer), 'the closed-job offer: "✅ This job is Completed … 📦 Archive job"', offer);
  await bpTap(A, '[data-bp-closed] [data-bp-arcopen]');
  const panel = await H.waitFor(A, () => { const e = document.querySelector('#gc-bp-card [data-bp-arc]'); return e ? e.innerText : null; }, null, 10000);
  ok(panel && /Google Drive › GrayCo Closed Jobs › PO-3003 Demo Office Fit-out/.test(panel) && /✓ Contract \+ change orders/.test(panel) && /✓ Lien waivers/.test(panel) && /✓ Permits \/ inspections/.test(panel) && /✓ Warranty/.test(panel) && /✓ Punch list/.test(panel) && /✓ Invoices \/ payments/.test(panel) && /✓ Notes \/ messages/.test(panel) && /1 big plan file \(40 MB\)/.test(panel) && /1 kept for records stay/.test(panel), 'the 📦 Archive panel: where it goes, the closing-documents checklist, what will leave the CRM after it is verified', panel);
  await shot(A, 'bigplans-archive-panel.png', '#gc-bp-card [data-bp-arc]');
  await bpTap(A, '[data-bp-arcgo]');
  const arcDone = await H.waitFor(A, () => { const e = document.querySelector('#gc-bp-card [data-bp-arcmsg]'); return e && /Verified in Google Drive/.test(e.innerText) ? e.innerText : (e && /⚠/.test(e.innerText) ? e.innerText : null); }, null, 120000);
  ok(arcDone && /Verified in Google Drive/.test(arcDone) && /1 big plan file left the CRM/.test(arcDone), 'built, sent, verified: "✅ Verified in Google Drive … 1 big plan file left the CRM"', arcDone);
  const dz = Object.values(DRIVE).find(d => d.folder === 'closed-P3');
  const zl = dz && execFileSync('python3', ['-I', '-c', 'import zipfile,sys,hashlib; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip()); [print(i.filename, i.file_size, hashlib.md5(z.read(i.filename)).hexdigest() if i.file_size > 20000000 else "") for i in z.infolist()]', dz.file]).toString();
  console.log('    ZIP: ' + (zl || '').split('\n').slice(1).map(l => l.split(' ').slice(0, -2).join(' ')).filter(Boolean).join(' | '));
  ok(zl && /^None/.test(zl) && /00 Job summary\.pdf/.test(zl) && /01 Contract & change orders\/Signed contract\.pdf/.test(zl) && /03 Lien waivers\/Final lien waiver\.pdf/.test(zl) && /04 Permits & inspections\//.test(zl) && /05 Warranty\/Warranty letter\.pdf/.test(zl) && /06 Punch list & completion\//.test(zl)
     && /02 Invoices & payments\/Invoices and payments summary\.pdf/.test(zl) && /08 Notes & messages\/notes and messages\.csv/.test(zl) && zl.includes(p3a.md5) && zl.includes(p3k.md5) && /links\.csv/.test(zl), 'the ZIP (valid) holds the closing documents by kind, the summary PDFs, notes CSV, links and both plan sets byte-for-byte');
  ok(dz.maxPiece <= 8 * 1048576 && dz.pieces >= 8, 'sent to Drive in ' + dz.pieces + ' pieces of at most 8 MB (streamed)');
  const fa = kv.gc_bigplans.find(f => f.id === p3a.id), fk = kv.gc_bigplans.find(f => f.id === p3k.id);
  ok(fa.state === 'archived' && !OBJ['crm-plans/' + fa.path] && fk.state === 'stored' && OBJ['crm-plans/' + fk.path], 'after verification only the big plan set left CRM storage; the one kept for records stays');
  const stub = await H.waitFor(A, id => { const e = document.querySelector('#gc-bp-card [data-bpf="' + id + '"] [data-bp-stub]'); return e ? e.innerText : null; }, p3a.id, 15000);
  ok(stub && /Archived to Google Drive · open · .* · 40 MB/.test(stub), 'its stub on the job: "📁 Archived to Google Drive · open · <date> · 40 MB"', stub);
  ok(['archive-started', 'archive-verified', 'deleted-after-archive'].every(a => kv.gc_bigplans_log.some(x => x.act === a && x.pid === 'P3' && x.who === mail('u-wesley'))), 'archive, verification and delete logged with who / when / where');
  ok(JSON.stringify((H.cget('projects') || []).find(p => p.id === 'P3').files.map(f => f.name)) === JSON.stringify(['Signed contract.pdf', 'Change order 1.pdf', 'Final lien waiver.pdf', 'Final inspection permit.pdf', 'Warranty letter.pdf', 'Punch list sign-off.pdf', 'Final invoice 1042.pdf', 'Plan room']), 'the job\'s records and documents stay in the CRM');
  await A.ev(() => { const d = document.querySelector('#gc-bp-card [data-bp-hist]'); if (d) d.open = true; });
  ok(/archive-verified/.test(await card(A)) && /deleted-after-archive/.test(await card(A)), '🕘 History on the job lists them');

  /* 7. PlanBuilder: a 400-page set by range requests */
  const pb = await A.ctx.newPage(); const pbErr = []; pb.on('pageerror', e => pbErr.push(String(e.message)));
  await pb.goto('http://app.local/planbuilder/?plan=' + encodeURIComponent('https://sb.test/signed/plans400') + '&name=' + encodeURIComponent('Plans 400.pdf'), { waitUntil: 'domcontentloaded' });
  const v = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 60000) { const r = await pb.evaluate(() => { const m = document.getElementById('gc-planset'); if (!m) return null; const of = (m.querySelector('[data-of]') || {}).textContent; const th = [...m.querySelectorAll('[data-th] > div[data-done]')].length; return { of, th, st: (m.querySelector('[data-st]') || {}).textContent }; }).catch(() => null); if (r && r.of && r.th >= 2) return r; await sleep(300); } return null; })();
  const size400 = fs.statSync(PDF400).size;
  ok(v && v.of === 'of 400' && v.th >= 2 && v.th < 60, 'PlanBuilder ?plan=: the 400-page set opens; thumbnails drawn one by one (' + (v && v.th) + ' so far)', v);
  ok(SERVED.bytes > 0 && SERVED.bytes < size400 * 0.25 && !SERVED.full, 'by range requests: ' + C.mb(SERVED.bytes) + ' of ' + C.mb(size400) + ' read (' + SERVED.reqs + ' requests), never the whole file', { served: SERVED.bytes, size: size400, full: SERVED.full });
  await pb.close();
  ok(!A.errs.filter(e => /bigplans|GCBigPlans|gc-bp/i.test(e)).length, 'admin: no page errors from the plan sets', A.errs.slice(0, 5));
} finally { await A.close(); }

console.log('== PM');
const M = await boot('pm', 'u-pm');
try {
  ok(await go(M, 'P3'), 'PM: P3 opens');
  await H.waitFor(M, () => /Archived to Google Drive/.test((document.getElementById('gc-bp-card') || {}).innerText || ''), null, 15000);
  const t = await card(M);
  const tm = await top(M);
  ok(!/📦 Archive job/.test(t) && tm && !tm.arc && tm.up && /Archived · open in Google Drive/.test(t) && /Archived to Google Drive · open/.test(t), 'a PM sees the archive and the stubs, ⬆ Upload plan set but no 📦 Archive job button', t.slice(0, 400));
  ok(await M.ev(() => { const k = document.querySelector('#gc-bp-card [data-bp-keep]'); return !!k; }), 'a PM can still mark "keep for records"');
} finally { await M.close(); }

console.log('== phone (office)');
world(); const ph = put('P2', 'Phone plans.pdf', 22);
const P = await boot('office', 'u-office', { office: true, payroll: true }, { mobile: true });
try {
  ok(await go(P, 'P2'), 'phone: P2 opens');
  const w = await H.waitFor(P, () => { const c = document.getElementById('gc-bp-card'); if (!c || !c.querySelector('[data-bpf]') || !c.querySelector('[data-bp-lost]')) return null; const r = c.getBoundingClientRect(); return { left: r.left, right: r.right, vw: innerWidth, sx: document.documentElement.scrollWidth, lost: !!c.querySelector('[data-bp-lost]') }; }, null, 20000);
  ok(w && w.left >= 0 && w.right <= w.vw + 1 && w.lost, 'the card fits the phone (' + (w && Math.round(w.right - w.left)) + ' px of ' + (w && w.vw) + '), with the lost-job notice', w);
  const tp = await top(P);
  ok(tp && tp.arc && tp.up, 'the office may archive (role): 📦 Archive job in the top row');
  ok(tp && same(tp) && tp.sx <= tp.vw + 1 && tp.items.every(x => x.left >= 0 && x.right <= tp.vw + 1), 'phone: the top row wraps on the screen, every button the same height (±1 px)', tp && { sx: tp.sx, vw: tp.vw, b: tp.items.concat([tp.mail]).map(x => x && [x.t, x.h, Math.round(x.left), Math.round(x.right)]) });
  if (SHOTS) { await P.page().evaluate(() => scrollTo(0, 0)); await sleep(300); fs.mkdirSync(SHOTS, { recursive: true }); await P.page().screenshot({ path: path.join(SHOTS, 'bpbtns-phone-top.png'), clip: { x: 0, y: 0, width: 390, height: 700 } }); }
} finally { await P.close(); }
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
