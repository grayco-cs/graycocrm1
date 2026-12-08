// test_ACCTMATCH.mjs [build-dir] [shot-dir] — patch ACCTMATCH, in the browser, signed in as the OFFICE (owner 12/4: "needs a match doesn't
// work on accounting; when we enter a bunch of files into the CRM they should be uploaded into the CRM, matched if possible; we are
// sending in receipts etc for Home Depot right now").
// Offline harness (stubbed cloud), made-up data only. bid-inbox runs the REAL handler (node) against the harness cloud; the AI reader is
// faked (claude-proxy answers from the file name).
//   A. Accounting reads the money mailbox: an e-mailed Home Depot receipt that needs a job shows in Needs a match (inline).
//   B. 20 files through ⬆ Upload at once (PDFs + photos): every distinct file kept (crm-files), read and placed — receipts with a PO /
//      the customer's name / the job address → a PENDING Expense on the right job; a Home Depot invoice the reader called a sub
//      invoice and a Home Depot on the sub list → still a supplier (an expense, never a sub bill); the same file twice and a file
//      that already came by e-mail → skipped; the unmatched ones → Needs a match. Progress on the panel, no pop-up, no long freeze.
//   C. Needs a match: one tap on the suggested job places it; a pick from the one-tap job list places THAT row only.
//   D. Not ours → set aside (kept). The same files dropped again on the screen → nothing new; the browser never opens them.
//   Z. no page errors, no alert / confirm.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto';
import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const FN = path.join(BUILD, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); } };
const OFFICE = 'office@grayco-cs.com';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const pad = n => String(n).padStart(2, '0');
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

/* ── the made-up CRM ── */
H.resetCloud();
H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
const J = [['PJ1', 'Demo Kitchen Remodel', 'Pat Quinlan', '100 Demo St, Memphis, TN 38103', 'T601'], ['PJ2', 'Lee Bath', 'Lee Fairbanks', '200 Demo Ave, Memphis, TN 38104', 'B202'],
  ['PJ4', 'Ann Lake Deck', 'Ann Lakewood', '505 Shore Rd, Memphis, TN 38105', 'D404'], ['PJ5', 'Ridgeway Roof', 'Carla Ridgeway', '418 Ridgeway Cove, Cordova, TN 38016', 'R505']];
for (let i = 6; i < 16; i++) J.push(['PJ' + i, 'Filler Job ' + i, 'Client' + i + ' Person' + i, (1000 + i) + ' Filler Ln, Memphis, TN 38111', 'F' + (700 + i)]);
H.cset('projects', J.map(([id, name, client, address, autoPO]) => ({ id, name, client, address, autoPO, status: 'active', contract: 10000, created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' })));
H.cset('subs', [{ id: 'S1', name: 'Demo Plumbing LLC', trade: 'Plumbing' }, { id: 'S8', name: 'Home Depot', isSub: true, trade: 'Materials' }]);   /* someone put Home Depot on the sub list */
H.cset('vendors', [{ id: 'V9', name: 'The Home Depot', isSub: false, cat: 'Supplier' }]);
H.cset('invs', []); H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });

/* ── the files: tiny PDFs and PNGs (each unique) + what the fake reader says ── */
function crc32(buf){ let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data){ const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); }
function png(seed){ const w = 24, h = 24, raw = Buffer.alloc((w * 3 + 1) * h); const hs = crypto.createHash('md5').update(seed).digest(); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = hs[(x + y) % 16] ^ (x * y); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
function pdf(seed){ const c = 'BT /F1 11 Tf 50 750 Td (' + seed.replace(/[()\\]/g, '') + ') Tj ET'; return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj 4 0 obj<</Length ' + c.length + '>>stream\n' + c + '\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1'); }
const READS = {}, files = [], WANT = {};   /* WANT: file → the job it must land on ('' = Needs a match, 'dup' = skipped) */
function F(name, kind, read, want, bytes){ READS[name] = { kind, read }; WANT[name] = want; files.push({ name, mimeType: /\.png$/.test(name) ? 'image/png' : 'application/pdf', buffer: bytes || (/\.png$/.test(name) ? png(name) : pdf('Home Depot receipt ' + name)) }); return name; }
const HD = 'THE HOME DEPOT #6620';
F('hd-t601-a.pdf', 'receipt', { vendor: HD, date: day(-1), total: 41.17, po: 'T601' }, 'PJ1');
F('hd-t601-b.png', 'receipt', { vendor: HD, date: day(-1), total: 87.02, po: 'PO T601' }, 'PJ1');
F('hd-t601-c.pdf', 'receipt', { vendor: 'Home Depot', date: day(-2), total: 12.5, jobName: 'T601' }, 'PJ1');                 // "PO/JOB NAME: T601" read as the job name
F('hd-t601-d.png', 'receipt', { vendor: HD, date: day(0), total: 233.9, po: 'T601' }, 'PJ1');
F('hd-b202-a.pdf', 'receipt', { vendor: HD, date: day(-1), total: 64.33, po: 'B202' }, 'PJ2');
F('hd-b202-b.png', 'receipt', { vendor: HD, date: day(-3), total: 19.84, po: 'B202' }, 'PJ2');
F('hd-pro-b202.pdf', 'sub_invoice', { vendor: 'Home Depot Pro', invoiceNumber: 'HDP-7781', date: day(-2), total: 1288.4, po: 'B202' }, 'PJ2');   // read as a "sub invoice" — Home Depot is a supplier
F('hd-carla-a.pdf', 'receipt', { vendor: HD, date: day(-1), total: 52.61, jobName: 'Carla Ridgeway' }, 'PJ5');                // the customer's whole name
F('hd-carla-b.png', 'receipt', { vendor: HD, date: day(0), total: 18.07, po: 'CARLA RIDGEWAY' }, 'PJ5');                       // the name in the PO field
F('hd-addr.pdf', 'receipt', { vendor: HD, date: day(-1), total: 77.77, jobAddress: '418 Ridgeway Cove, Cordova TN' }, 'PJ5');
F('hd-d404-a.png', 'receipt', { vendor: HD, date: day(-2), total: 143.2, jobName: 'D404' }, 'PJ4');
F('hd-d404-b.pdf', 'supplier_invoice', { vendor: 'The Home Depot', invoiceNumber: 'H55120', date: day(-2), total: 610.45, po: 'D404' }, 'PJ4');
F('lowes-f706.pdf', 'receipt', { vendor: "Lowe's Home Centers", date: day(-1), total: 29.99, po: 'F706' }, 'PJ6');
F('lowes-f707.png', 'receipt', { vendor: "Lowe's", date: day(-1), total: 31.45, po: 'F707' }, 'PJ7');
F('hd-f708.pdf', 'receipt', { vendor: HD, date: day(-1), total: 15.15, po: 'F708' }, 'PJ8');
F('hd-nopo.png', 'receipt', { vendor: HD, date: day(-1), total: 58.4 }, '');                                                  // nothing on it → Needs a match
F('hd-ridgeway.pdf', 'receipt', { vendor: HD, date: day(-1), total: 66.06, jobName: 'RIDGEWAY' }, '');                          // a last name only → suggested, one tap
F('hd-t601-a-again.pdf', 'receipt', READS['hd-t601-a.pdf'].read, 'dup', files.find(f => f.name === 'hd-t601-a.pdf').buffer);    // the same file twice
const MAILED = pdf('mailed receipt bytes');
F('hd-mailed.pdf', 'receipt', { vendor: HD, date: day(-4), total: 99.01, po: 'B202' }, 'dup', MAILED);                         // already came to receipts@
F('hd-t601-e.pdf', 'receipt', { vendor: HD, date: day(-5), total: 5.55, po: 'T601' }, 'PJ1');
ok(files.length === 20, 'the batch has 20 files (PDFs and photos)', files.length);
/* the money mailbox: the e-mailed copy of hd-mailed.pdf (already booked) and an e-mailed receipt that needs a job */
const mref = 'sb:crm-files/' + sha(MAILED) + '.pdf';
H.cset('gc_mail_money', [
  { id: 'MM-0000000000000a01', kind: 'receipt', at: new Date(Date.now() - 86400e3).toISOString(), from: 'store@example.test', fromName: 'Home Depot', subject: 'Your receipt', text: '', via: 'receipts@', files: [{ name: 'receipt.pdf', type: 'application/pdf', ref: mref, sha: sha(MAILED) }],
    si: { v: 1, route: 'book', payee: 'supplier', kind: 'receipt', read: { vendor: 'Home Depot', total: 99.01, invoiceDate: day(-4), po: 'B202' }, job: { pid: 'PJ2', name: 'Lee Bath', conf: 97, why: 'PO B202 on the invoice' }, top: [], certain: true } },
  { id: 'MM-0000000000000a02', kind: 'receipt', at: new Date(Date.now() - 7200e3).toISOString(), from: 'store@example.test', fromName: 'Home Depot', subject: 'Your receipt 2', text: '', via: 'receipts@', files: [{ name: 'receipt2.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + sha('r2') + '.pdf', sha: sha('r2') }],
    si: { v: 1, route: 'match', why: 'no job matched', payee: 'supplier', kind: 'receipt', read: { vendor: 'Home Depot', total: 23.45, invoiceDate: day(-1) }, job: null, top: [{ pid: 'PJ6', name: 'Filler Job 6', conf: 40, why: 'street name only' }] } }]);
H.cset('gc_mail_money_done', { 'MM-0000000000000a01': { done: true, expId: 'EXPM-0000000000000a01', at: new Date().toISOString(), by: 'automatic' } });
H.cset('expenses', [{ id: 'EXPM-0000000000000a01', mailId: 'MM-0000000000000a01', pid: 'PJ2', type: 'expense', vendor: 'Home Depot', amt: 99.01, status: 'pending', date: day(-4), receipt: mref, source: 'email:receipts@', savedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]);

/* ── the server: bid-inbox's real handler against the harness cloud (a fake Supabase over H.cloud) ── */
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.SUPABASE_SERVICE_KEY = 'svc';
const ids = Object.fromEntries(Object.entries(H.ACCOUNTS).map(([e, a]) => [a.id, e]));
global.fetch = async (url, o) => {
  o = o || {}; const u = new URL(String(url)); const m = (o.method || 'GET').toUpperCase(); const hd = o.headers || {}; const auth = String(hd.Authorization || hd.authorization || '');
  const Jr = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => 'application/json' } });
  if (u.host !== 'sb.test') return Jr({}, 404);
  if (u.pathname === '/auth/v1/user') { const mm = /^Bearer utok-(u-[a-z]+)-\d+$/.exec(auth); const e = mm ? ids[mm[1]] : ''; return e ? Jr({ email: e, id: 'u' }) : Jr({}, 401); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent(u.searchParams.get('email') || '').replace('eq.', ''); const a = H.ACCOUNTS[e]; return Jr(a ? [{ email: e, role: a.role, active: true, name: a.name }] : []); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const q = u.searchParams.get('key') || ''; const ks = q.startsWith('eq.') ? [decodeURIComponent(q.slice(3))] : q.startsWith('in.') ? decodeURIComponent(q.slice(3)).replace(/[()"]/g, '').split(',') : [];
    if (m === 'GET') return Jr(ks.map(k => H.cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })));
    if (m === 'PATCH') { const k = ks[0], at = (u.searchParams.get('updated_at') || '').slice(3); const cur = H.cloud.get(k); if (!cur || cur.updated_at !== at) return Jr([]); H.cset(k, JSON.parse(o.body).value); return Jr([{ key: k }]); }
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => H.cset(r.key, r.value)); return Jr([], 201); }
    return Jr([]);
  }
  return Jr({}, 404);
};
const BI = require(FN + '/bid-inbox.js');
let aiCalls = 0;
const A = await H.computer('office', { build: BUILD, init: [() => { window.__LT = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__LT.push({ t: e.startTime, ms: e.duration }))).observe({ type: 'longtask', buffered: true }); } catch (e) {} }] });
await A.ctx.route(u => /\/\.netlify\/functions\/claude-proxy/.test(String(u)), async r => {
  aiCalls++;
  const b = JSON.parse(r.request().postData() || '{}'); const txt = ((b.messages || [])[0].content.find(x => x.type === 'text') || {}).text || '';
  const name = ((/File name: (.+)$/m.exec(txt) || [])[1] || '').trim(); const x = READS[name];
  await H.sleep(150);
  if (!x) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: 'Sorry, I cannot read this.' }] }) });
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(Object.assign({ kind: x.kind }, x.read)) }] }) });
});
await A.ctx.route(u => /\/\.netlify\/functions\/bid-inbox/.test(String(u)), async r => {
  const q = r.request(); const u = new URL(q.url()); const hd = q.headers();
  const res = await BI.handler({ httpMethod: q.method(), queryStringParameters: Object.fromEntries(u.searchParams), headers: { authorization: hd.authorization || '', origin: 'https://crm.grayco-cs.com' }, body: q.postData() || '' });
  return r.fulfill({ status: res.statusCode, contentType: 'application/json', body: res.body });
});
await A.page().goto('https://app.local/index.html'); await H.sleep(1500);   /* a secure page (as the live site): the browser's SHA-256 is there */
await H.signIn(A, OFFICE, 60000);
await H.waitFor(A, () => !!(window._crm && window._setView && window._gcAcctSimple && window._gcBulkDrop && window._gcMoney && window._gcStoreFile && (window._crm.projects || []).length >= 14), null, 120000);
await H.sleep(2500);
await A.ev(() => window._setView('taxcenter'));
await H.waitFor(A, () => !!document.querySelector('#gas-bar [data-gas="upload"]') && !!document.getElementById('gas-panel'), null, 30000);
await A.ev(() => window._gcAcctSimple.open('needs'));   /* patch MATCHOK: ✅ Match & approve replaced the Needs a match button; the list is still under More tools */

console.log('A. Accounting reads the money mailbox');
const rowsOf = () => A.ev(() => [...document.querySelectorAll('#gas-needs [data-gam]')].map(r => ({ k: r.getAttribute('data-gam'), t: r.innerText.replace(/\s+/g, ' ').slice(0, 300), put: [...r.querySelectorAll('[data-gam-do="put"]')].map(b => b.textContent) })));
let R0 = await H.waitFor(A, () => { const r = document.querySelectorAll('#gas-needs [data-gam]'); return r.length ? r.length : 0; }, null, 20000);
let rows = await rowsOf();
ok(rows.some(r => /Receipt: Home Depot · \$23\.45/.test(r.t)), 'A1 an e-mailed Home Depot receipt that needs a job is listed in Needs a match on Accounting (it was only read on the To-Do)', rows);
ok(await A.ev(() => /Needs a match \(\d+\)/.test(document.querySelector('#gas-needs [data-gas-tab="needs"]').textContent) && +document.querySelector('[data-gas-n]').textContent >= 1), 'A2 the Needs a match count includes it', await A.ev(() => document.querySelector('[data-gas-n]').textContent));
const inp = await A.ev(() => { const f = document.getElementById('gas-file'); return { multiple: f.multiple, accept: f.accept, zone: !!document.querySelector('#gas-panel .gam-zone') }; });
ok(inp.multiple && /image/.test(inp.accept) && inp.zone, 'A3 ⬆ Upload takes many files and photos; a drop zone is on the panel', inp);

console.log('B. 20 files at once');
const t0 = await A.ev(() => performance.now());
await A.page().setInputFiles('#gas-file', files.map(f => ({ name: f.name, mimeType: f.mimeType, buffer: f.buffer })));
await H.sleep(1500);
const mid = await A.ev(() => ({ top: (document.querySelector('[data-gam-top] h2') || {}).textContent || '', ov: !!document.querySelector('.gc-bd-ov,.gc-money-ov') }));
ok(/of 20 files done|Sorting|reading/.test(mid.top) && !mid.ov, 'B1 the progress shows on the panel (no window over the screen)', mid);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctmatch_progress.png' });
const fin = await H.waitFor(A, () => { const M = window._gcAcctMatch.state(); const L = window._gcBulkDrop.items().filter(x => M.cur.indexOf(x.batch) >= 0); return L.length === 20 && L.every(x => x.st === 'placed') && !M.sorting ? L.map(x => ({ name: x.name, k: x.out && x.out.k, why: x.out && x.out.why, ref: x.ref || '', mm: x.mmId || '' })) : null; }, null, 300000);
ok(!!fin, 'B2 all 20 files were worked through', fin);
const t1 = await A.ev(() => performance.now());
await H.sleep(2500);
const items = fin || [];
const byName = n => items.find(x => x.name === n) || {};
const kept = items.filter(x => x.k !== 'dup');
ok(kept.length === 18 && kept.every(x => /^sb:crm-files\/[0-9a-f]{64}\./.test(x.ref)), 'B3 every distinct file is kept in the CRM\'s file store (18 + 2 duplicates)', items.map(x => [x.name, x.k, x.ref.slice(0, 20), x.k === 'dup' ? x.why : '']));
const mmv = H.cget('gc_mail_money'); const mm = Array.isArray(mmv) ? mmv : (() => { try { return JSON.parse(mmv) || []; } catch (e) { return []; } })();
ok(kept.every(x => mm.some(r => r.id === x.mm && r.via === 'bulk drop' && r.files[0].ref === x.ref)), 'B4 each one is on the money mailbox (gc_mail_money, via bulk drop) with its file', { mm: mm.length });
const exps = await A.ev(() => JSON.parse(JSON.stringify((window._crm.expenses || []).filter(e => e && !e.deleted))));
const expOf = n => { const it = byName(n); return exps.filter(e => it.mm && e.mailId === it.mm); };
const wrong = Object.keys(WANT).filter(n => /^PJ/.test(WANT[n])).filter(n => { const e = expOf(n); return !(e.length === 1 && e[0].pid === WANT[n] && e[0].status === 'pending' && /^sb:crm-files\//.test(e[0].receipt || '') && e[0].amt === READS[n].read.total); });
ok(!wrong.length, 'B5 16 receipts / bills → ONE pending expense each on the right job (PO, PO in the job-name field, the customer\'s name, the job address), the file on it', wrong.map(n => [n, byName(n).k, byName(n).why, expOf(n).map(e => [e.pid, e.status, e.amt])]));
const invs = await A.ev(() => JSON.parse(JSON.stringify((window._crm.invoices || window._crm.invs || []).filter(Boolean))));
const hdSub = invs.filter(i => /home depot/i.test(String(i.sub || i.vendor || '')) && /^sub$/i.test(i.type || ''));
ok(byName('hd-pro-b202.pdf').k === 'expense' && !hdSub.length && expOf('hd-pro-b202.pdf')[0] && /Bill/.test(expOf('hd-pro-b202.pdf')[0].payMethod || ''), 'B6 Home Depot is a supplier: its invoice (read as a "sub invoice", Home Depot even on the sub list) is an expense on the job, never a sub bill', { k: byName('hd-pro-b202.pdf'), hdSub: hdSub.length });
ok(byName('hd-t601-a-again.pdf').k === 'dup' && byName('hd-mailed.pdf').k === 'dup' && /e-mail/.test(byName('hd-mailed.pdf').why), 'B7 the same file twice → skipped; a file that already came to receipts@ → skipped ("came in by e-mail")', [byName('hd-t601-a-again.pdf'), byName('hd-mailed.pdf')]);
ok(exps.filter(e => e.amt === 41.17).length === 1 && exps.filter(e => e.amt === 99.01).length === 1, 'B8 nothing doubled (one expense for the twice-dropped file, still one for the e-mailed one)', exps.map(e => e.amt));
ok(byName('hd-nopo.png').k === 'needs' && byName('hd-ridgeway.pdf').k === 'needs', 'B9 the two it cannot be sure of wait in Needs a match', [byName('hd-nopo.png'), byName('hd-ridgeway.pdf')]);
const sum = await A.ev(() => ({ h: (document.querySelector('[data-gam-top] h2') || {}).textContent || '', sum: (document.querySelector('[data-gam-sum]') || {}).textContent || '' }));
ok(/20 of 20 files done/.test(sum.h) && /16 put on their jobs/.test(sum.sum) && /2 need a match/.test(sum.sum) && /2 already in the CRM/.test(sum.sum), 'B10 the summary: 20 of 20 done · 16 on their jobs · 2 need a match · 2 already in the CRM', sum);
const lt = await A.ev(a => (window.__LT || []).filter(x => x.t >= a[0] && x.t <= a[1]).map(x => Math.round(x.ms)), [t0, t1]);
ok(!lt.some(ms => ms > 400), 'B11 no long freeze while the 20 files ran (longest task ' + Math.max(0, ...lt) + ' ms)', lt.sort((a, b) => b - a).slice(0, 8));
ok(aiCalls === 18, 'B12 each distinct file was read once (18 reads)', aiCalls);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctmatch_done.png', fullPage: true });

console.log('C. Needs a match: one tap');
rows = await rowsOf();
const rRidge = rows.find(r => /\$66\.06/.test(r.t)), rNo = rows.find(r => /\$58\.40/.test(r.t)), rMail = rows.find(r => /\$23\.45/.test(r.t));
ok(rRidge && /Ridgeway Roof/.test(rRidge.put[0] || '') && rNo && rMail, 'C1 Needs a match lists them inline; the last-name-only receipt has "✓ Put on Ridgeway Roof" as one tap', rows);
if (rRidge) { await A.page().click('[data-gam="' + rRidge.k + '"] [data-gam-do="put"]'); await H.sleep(1200); }
let ex2 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.expenses || []).filter(e => e && !e.deleted))));
rows = await rowsOf();
ok(ex2.filter(e => e.amt === 66.06).length === 1 && ex2.find(e => e.amt === 66.06).pid === 'PJ5' && !rows.some(r => /\$66\.06/.test(r.t)), 'C2 one tap → a pending expense on Ridgeway Roof, and it leaves the list', { e: ex2.filter(e => e.amt === 66.06).map(e => e.pid), rows: rows.map(r => r.t.slice(0, 60)) });
ok(await A.ev(() => /put on Ridgeway Roof/.test((document.querySelector('[data-gam-msg]') || {}).textContent || '')), 'C3 it says where it went');
/* a pick from the one-tap job list (a real click: patch PICKLIGHT's list opens) */
const selNo = '[data-gam="' + (rNo && rNo.k) + '"] select[data-gam-pick]';
await A.page().click(selNo).catch(() => {}); await H.sleep(500);
const opened = await A.ev(() => !!document.getElementById('_gcOnePicker'));
if (opened) { await A.page().keyboard.type('Ann Lake', { delay: 20 }); await H.sleep(300); await A.ev(() => { const row = [...document.querySelectorAll('#_gcOnePicker div')].find(d => d._pick && /Ann Lake Deck/.test(d.textContent)); if (row) row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }); }
else await A.page().selectOption(selNo, 'PJ4').catch(() => {});
await H.sleep(1500);
ex2 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.expenses || []).filter(e => e && !e.deleted))));
rows = await rowsOf();
ok(opened && ex2.filter(e => e.amt === 58.4).length === 1 && ex2.find(e => e.amt === 58.4).pid === 'PJ4', 'C4 picking Ann Lake Deck from the one-tap job list → a pending expense there', { opened, e: ex2.filter(e => e.amt === 58.4).map(e => e.pid) });
ok(rows.some(r => /\$23\.45/.test(r.t)) && !ex2.some(e => e.amt === 23.45), 'C5 the pick landed on THAT row only — the e-mailed receipt still waits (not put on Ann Lake Deck too)', rows.map(r => r.t.slice(0, 60)));
ok((H.cget('gc_mail_money_done') || {})[(byName('hd-nopo.png').mm)] && (H.cget('gc_mail_money_done') || {})[(byName('hd-nopo.png').mm)].done === true, 'C6 marked done on the server (the To-Do / other computers do not ask again)');

console.log('D. Not ours, the same files again');
rows = await rowsOf(); const rM = rows.find(r => /\$23\.45/.test(r.t));
if (rM) { await A.page().click('[data-gam="' + rM.k + '"] [data-gam-do="skip"]'); await H.sleep(1500); }
rows = await rowsOf();
const dn = (H.cget('gc_mail_money_done') || {})['MM-0000000000000a02'];
ok(!rows.some(r => /\$23\.45/.test(r.t)) && dn && dn.skip === true && (() => { const v = H.cget('gc_mail_money'); const l = Array.isArray(v) ? v : JSON.parse(v || '[]'); return l.some(r => r.id === 'MM-0000000000000a02'); })(), 'D1 Not ours → set aside (kept in the mailbox, marked skip), off the list', { dn, rows: rows.length });
const nExp = ex2.length;
const pick = files.filter(f => ['hd-t601-b.png', 'hd-b202-a.pdf', 'hd-carla-a.pdf'].includes(f.name)).map(f => ({ name: f.name, type: f.mimeType, b64: f.buffer.toString('base64') }));
const prevented = await A.ev(list => { const dt = new DataTransfer(); list.forEach(f => { const b = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)); dt.items.add(new File([b], f.name, { type: f.type })); });
  const pn = document.getElementById('gas-panel'); const e1 = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); pn.dispatchEvent(e1); const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }); pn.dispatchEvent(e); return e.defaultPrevented && e1.defaultPrevented; }, pick);
ok(prevented, 'D2 a drop on Accounting is taken by the CRM (the browser does not open the file and leave)');
const again = await H.waitFor(A, () => { const M = window._gcAcctMatch.state(); const L = window._gcBulkDrop.items().filter(x => M.cur.indexOf(x.batch) >= 0); return L.length === 3 && L.every(x => x.st === 'placed') ? L.map(x => x.out && x.out.k) : null; }, null, 60000);
await H.sleep(1500);
const ex3 = await A.ev(() => (window._crm.expenses || []).filter(e => e && !e.deleted).length);
ok(again && again.every(k => k === 'dup') && ex3 === nExp, 'D3 the same files dropped again → all "already in the CRM", no new expense', { again, ex3, nExp });

console.log('Z. clean');
ok(!A.errs.length, 'Z1 no page errors', A.errs.slice(0, 3));
ok(!A.dialogs.length, 'Z2 no alert / confirm pop-ups', A.dialogs.slice(0, 3));
console.log((fail ? 'FAILED ' : '') + 'ACCTMATCH ' + pass + '/' + (pass + fail));
await A.close(); process.exit(fail ? 1 : 0);
