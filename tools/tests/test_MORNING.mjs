// test_MORNING.mjs <build-dir> — owner 12/23: "I don't want them opening up app and CRM desktop at 8 to work and it's loading, lagging … after updates they should
// be updating and loading … at 6am … shouldn't be reloading stuff that's already been loaded, just new stuff."
// 15 made-up devices, one after another. Each: evening (first open, used, closed; opened again with nothing new) → a new version goes out at night and 300 records
// change → opened at 8:00. The published page (tools/build_split.mjs) is served, so the bytes are the ones a real device asks for. Kinds of night:
//   phone   closed all night (nothing may run on an iPhone): opens from its copy, gets the new version behind the person's back
//   push    a phone that got a notification in the night (sent anyway): the new version is already on it
//   desk    a computer closed all night            left    a computer left open behind a locked screen: takes the update by itself
// Phones: CPU 4x slower, 1.6 Mbit/s, 150 ms. Computers: 40 Mbit/s, 30 ms.
//   REPO=<dir>  measure another copy of the code (before / after);  DEVICES=phone,desk,…  JUDGE=0  only measure
import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { execFileSync } from 'child_process';
import { load } from './lib/load/swharness.mjs';
const build = path.resolve(process.argv[2] || '.'), REPO = fs.realpathSync(path.resolve(process.env.REPO || '.')), JUDGE = process.env.JUDGE !== '0';
const DEV = (process.env.DEVICES || 'phone,push,phone,push,desk,desk,desk,desk,desk,desk,left,left,left,left,left').split(',');
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
/* ── the two versions, published the way Netlify does it: the new one has a few lines more in six places ── */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'morning-')); process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });
const src0 = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'), V1 = /var BUILD_ID = "([^"]{1,60})"/.exec(src0)[1];
const V2 = V1.replace(/(\d{4}-\d\d-\d\d)-r\d+$/, (m, d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10) + '-r999');
function publish(v, src){ const r = path.join(TMP, 'src-' + v), o = path.join(TMP, v); fs.mkdirSync(path.join(r, 'tools'), { recursive: true });
  for (const f of fs.readdirSync(path.join(REPO, 'tools')).filter(f => /^(build_|lateboot)/.test(f))) fs.copyFileSync(path.join(REPO, 'tools', f), path.join(r, 'tools', f));
  fs.writeFileSync(path.join(r, 'version.txt'), v + '\n'); fs.writeFileSync(path.join(r, 'index.html'), src); execFileSync(process.execPath, [path.join(r, 'tools/build_split.mjs'), '--out', o], { stdio: 'ignore' }); fs.rmSync(r, { recursive: true, force: true }); return o; }
let src2 = src0.split(V1).join(V2); for (let i = 1; i <= 6; i++) { const at = src2.indexOf('<script id="gc-patch-', Math.floor(src2.length * (0.12 * i + 0.1))), nl = src2.indexOf('\n', src2.indexOf('>', at)) + 1; if (at > 0) src2 = src2.slice(0, nl) + '/* changed ' + i + ' */\n\n' + src2.slice(nl); }
const OUT = { [V1]: publish(V1, src0), [V2]: publish(V2, src2) };
const GZ = new Map(), gz = f => { if (!GZ.has(f)) GZ.set(f, zlib.gzipSync(fs.readFileSync(f), { level: 6 }).length); return GZ.get(f); };

const H = await load(); const { sleep } = H; const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'), ME = H.ACCOUNTS[ADMIN].name;
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), pad = n => 'Made-up words. '.repeat(Math.ceil(n / 15)).slice(0, n);
function seed(){ H.resetCloud(); const L = (k, n, size, f) => H.cset(k, Array.from({ length: n }, (_, i) => Object.assign({ id: k.slice(0, 2).toUpperCase() + i, notes: pad(size), createdAt: ago(20), updatedAt: ago(20) }, f(i))));
  L('projects', 200, 2800, i => ({ po: 'PO-' + (7000 + i), name: 'Demo Job ' + i, client: 'Sample Customer ' + i, address: (100 + i) + ' Demo St', pm: ME, status: i % 3 ? 'active' : 'complete', type: 'Residential Reno' }));
  L('leads', 200, 2800, i => ({ name: 'Lead ' + i, client: 'Lead Person ' + i, stage: 'New Lead' })); L('schedule', 900, 700, i => ({ pid: 'PR' + (i % 200), title: 'Crew day ' + i, date: ago(i % 60 - 30).slice(0, 10), start: ago(i % 60 - 30).slice(0, 10) }));
  L('customers', 400, 200, i => ({ name: 'Sample Customer ' + i })); L('invs', 300, 900, i => ({ pid: 'PR' + (i % 200), num: 'INV-' + i, amt: 500 + i, status: 'sent', type: 'client', date: ago(30).slice(0, 10) })); L('expenses', 900, 420, i => ({ pid: 'PR' + (i % 200), vendor: 'Demo Supply ' + i, amt: 50 + i, date: ago(40).slice(0, 10), status: 'approved' }));
  L('estimates', 220, 11000, i => ({ pid: 'PR' + (i % 200), name: 'Estimate ' + i, total: 9000 + i })); L('projectDocs', 1500, 260, i => ({ pid: 'PR' + (i % 200), name: 'Paper ' + i + '.pdf', ref: 'sb:crm-files/x' + i })); L('subs', 120, 600, i => ({ name: 'Sample Sub ' + i, trade: 'Drywall' })); L('vendors', 120, 300, i => ({ name: 'Demo Vendor ' + i }));
  H.cset('users', [{ id: 'u-wesley', name: ME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }]); }
const night = () => { [['leads', 100], ['schedule', 150], ['projects', 50]].forEach(([k, n]) => { const v = H.cget(k); for (let i = 0; i < n; i++) { v[i].note2 = 'changed in the night'; v[i].updatedAt = new Date().toISOString(); } H.cset(k, v); }); };

/* ── the site and its line: one shared pipe. The browser's own cache is played here (a routed test page has none): a /gcb file is never asked again, any
   other file that did not change costs one question (304, 0.3 KB) ── */
let LIVE = V1; const NET = { on: false, down: 0, rtt: 0, free: 0, log: [], http: new Set(), dead: false };
H.onStatic(async u => { let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html'; if (NET.dead) return { abort: true };
  let f = p === '/version.txt' ? null : [OUT[LIVE], REPO, build].map(d => path.join(d, p)).find(x => fs.existsSync(x) && fs.statSync(x).isFile()); if (/^\/gcb\/[0-9a-f]{20}\.js$/.test(p) && !f) f = Object.values(OUT).map(d => path.join(d, p)).find(x => fs.existsSync(x));
  const body = p === '/version.txt' ? LIVE + '\n' : null; if (body === null && !f) return { status: 404, body: '' };
  const imm = /^\/gcb\/[0-9a-f]{20}\.js$/.test(p), id = imm ? p : p + '|' + f, same = !body && NET.http.has(id), had = imm && same, n = had ? 0 : body ? body.length : same ? 300 : gz(f); if (!body) NET.http.add(id); NET.log.push({ p, n, had, at: Date.now() });
  if (NET.on && !had) { const now = Date.now(), end = Math.max(now, NET.free) + n / NET.down * 1000; NET.free = end; await sleep(end - now + NET.rtt); }
  return body ? { body, contentType: 'text/plain' } : { path: f, contentType: /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'application/javascript' : undefined }; });
const INIT = phone => `(() => { if (window.top !== window) return; const M = window.__m = { lt: [], u: 0 }; try { new PerformanceObserver(l => { for (const e of l.getEntries()) M.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  ${phone ? "d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true);" : ''}
  try { if (sessionStorage.getItem('__hid')) { d(document, 'visibilityState', 'hidden'); d(document, 'hidden', true); } sessionStorage.setItem('__n', +(sessionStorage.getItem('__n') || 0) + 1); } catch (e) {}
  addEventListener('pagehide', () => { try { const b = window._gcBootWatch && window._gcBootWatch.state().boot || {}, L = JSON.parse(sessionStorage.getItem('__log') || '[]'); L.push([window.__GC_BUILD_ID__, Math.round(performance.now()), (window.__GC_SHELL__ || {}).from, location.search, b.updWait, b.autoUpd, b.fg, (b.m || {}).paint, M.u]); sessionStorage.setItem('__log', JSON.stringify(L.slice(-6))); } catch (e) {} });
  /* the night: the clock on the wall (Central time) only */
  const F = Intl.DateTimeFormat; Intl.DateTimeFormat = function(l, o){ const f = new F(l, o); let off = 0; try { off = +sessionStorage.getItem('__off') || 0; } catch (e) {} if (!off || !o || o.timeZone !== 'America/Chicago' || !o.hour) return f; const s = x => new Date(+(x || Date.now()) + off); return { format: x => f.format(s(x)), formatToParts: x => f.formatToParts(s(x)), resolvedOptions: () => f.resolvedOptions() }; }; Intl.DateTimeFormat.prototype = F.prototype; Intl.DateTimeFormat.supportedLocalesOf = F.supportedLocalesOf;
  const usable = () => ${phone ? "!!document.querySelector('#_gcJobPick, [data-ra-bar], #gc-fh-tabs')" : "!document.getElementById('gc-boot-cover') && !!document.querySelector('nav button, nav a') && [].some.call(document.querySelectorAll('h1'), h => h.getClientRects().length)"};
  const tick = () => { if (!M.u && usable()) M.u = Math.round(performance.now()); if (!M.u) setTimeout(tick, 50); }; setTimeout(tick, 50); })()`;
const rows = [], med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function device(kind, no){
  const phone = kind === 'phone' || kind === 'push'; seed(); LIVE = V1; NET.http = new Set(); NET.on = false; NET.dead = false; NET.log = [];
  const A = await H.computer(kind + no, { build, mobile: phone, sw: true, https: true, init: [INIT(phone)] }), p = A.page();
  const cdp = await A.ctx.newCDPSession(p), slow = n => cdp.send('Emulation.setCPUThrottlingRate', { rate: n }).catch(() => {});
  const ev = (f, a) => A.ev(f, a).catch(() => null), until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await ev(f); if (v) return v; await sleep(400); } return null; };
  const kept = v => until(v === V1 ? () => { const F = window._gcFastOpen, i = F && F.sw.info(), m = F && F.marks && F.marks.info(); return i && i.meta && i.meta.build && !i.meta.stale && m && m.saves && m.kept >= 8 ? i.meta.build : null; } : () => { const i = window._gcFastOpen && window._gcFastOpen.sw.info(); return i && i.meta && i.meta.build || null; }, 150000);
  const O = { kind, no };
  const close = async () => { await p.goto('about:blank').catch(() => {}); await sleep(500); };
  async function open(tag){ NET.on = true; NET.down = (phone ? 1.6e6 : 40e6) / 8; NET.rtt = phone ? 150 : 30; NET.free = 0; NET.log = []; const r0 = H.reads.length, n1 = O.n || 0, w0 = H.writes.length; await slow(phone ? 4 : 1); const t0 = Date.now();
    await p.goto('https://app.local/', { waitUntil: 'commit', timeout: 280000 }).catch(() => {}); const u = await until(() => window.__m && window.__m.u, 200000), net = NET.log.filter(x => x.at <= t0 + (u || 1e9) + 200).reduce((a, x) => a + x.n, 0); await sleep(12000);
    const m = (await ev(() => window.__m)) || { lt: [] }, ver = await ev(() => window.__GC_BUILD_ID__), sh = await ev(() => window.__GC_SHELL__), n = await ev(() => +sessionStorage.getItem('__n')); await slow(1);
    const vals = H.reads.slice(r0).filter(x => x.table === 'gc_kv' && /value|\*/.test(new URLSearchParams(x.q).get('select') || '*')), R = { tag, u: u || 0, before: net, file: NET.log.reduce((a, x) => a + x.n, 0), data: vals.reduce((a, x) => a + (x.len || 0), 0), worst: Math.max(0, ...m.lt.filter(x => x[0] < (u || 0) + 12000).map(x => x[1])), over: m.lt.filter(x => x[1] > 1000).length, ver, from: sh && sh.from, n };
    if (process.env.DEBUG) { const by = {}; vals.forEach(x => { const q = new URLSearchParams(x.q).getAll('key').join('&').slice(0, 160); const b = by[q] || (by[q] = [0, 0]); b[0]++; b[1] += x.len || 0; }); console.log('      keys: ' + JSON.stringify(Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8))); console.log('      writes: ' + JSON.stringify(H.writes.slice(w0).filter(x => (x.len || 0) > 3e4).map(x => [x.key, Math.round(x.len / 1e3), x.same ? 'same' : 'changed', x.at - t0])).slice(0, 1500)); console.log('      files: ' + JSON.stringify(NET.log.filter(x => x.n > 2e4).map(x => [x.p, Math.round(x.n / 1e3)]).slice(0, 12))); console.log('      page: ' + JSON.stringify(await ev(() => ({ fo: window._gcFastOpen && { sw: window._gcFastOpen.sw.info(), m: window._gcFastOpen.marks && window._gcFastOpen.marks.info() }, bw: window._gcBootWatch && window._gcBootWatch.state().boot }))).slice(0, 2600)); }
    console.log('    ' + kind + no + ' ' + tag + ': usable ' + (R.u / 1000).toFixed(1) + ' s · files ' + (R.before / 1e6).toFixed(2) + ' MB before usable, ' + (R.file / 1e6).toFixed(2) + ' MB with the next 12 s · lists ' + (R.data / 1e6).toFixed(2) + ' MB (JSON) · longest block ' + R.worst + ' ms · version ' + (ver === V2 ? 'new' : 'old') + ' · page from ' + R.from + (n - n1 > 1 ? ' · loaded ' + (n - n1) + ' times: ' + await ev(() => sessionStorage.getItem('__log')) : '')); O.n = n; return R; }
  /* evening */
  ok(await H.signIn(A, ADMIN, 90000), kind + no + ': signs in'); O.n = await ev(() => +sessionStorage.getItem('__n')); O.kept = await kept(V1); await sleep(25000); if (process.env.DEBUG) console.log('      kept in the evening: ' + O.kept + ' ' + JSON.stringify(await ev(() => window._gcFastOpen.marks.info())).slice(0, 700)); await close();
  O.same = await open('opened again, nothing new'); await sleep(4000);
  /* night */
  if (kind !== 'left') await close(); else { await ev(() => { sessionStorage.setItem('__hid', '1'); const d = (k, v) => Object.defineProperty(document, k, { get: () => v, configurable: true }); d('visibilityState', 'hidden'); d('hidden', true); document.dispatchEvent(new Event('visibilitychange')); });
    const nowC = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })), mins = nowC.getHours() * 60 + nowC.getMinutes(); await ev(o => sessionStorage.setItem('__off', o), (5 * 60 + 40 - mins) * 60e3); }
  LIVE = V2; night(); NET.on = false; NET.log = []; const n0 = await ev(() => +sessionStorage.getItem('__n'));
  if (kind === 'left') { O.upd = await (async () => { const t = Date.now(); while (Date.now() - t < 330000) { if (await ev(() => window.__GC_BUILD_ID__) === V2) return Math.round((Date.now() - t) / 1000); await sleep(1500); } return 0; })(); await sleep(20000); O.nightFiles = NET.log.reduce((a, x) => a + x.n, 0); O.loads = await ev(() => +sessionStorage.getItem('__n')) - n0;
    O.why = O.upd ? '' : await ev(() => { const b = window._gcBootWatch; return b && [b.upd(), b.state().boot.updWait, localStorage.getItem('gc_night_look')]; }); }
  if (kind === 'push') { const w = A.ctx.serviceWorkers()[0]; O.push = w ? await w.evaluate(() => typeof freshen === 'function' ? freshen() : null).catch(e => String(e)) : 'no worker'; O.nightFiles = NET.log.reduce((a, x) => a + x.n, 0); }
  /* 8:00 */
  if (kind === 'left') { await ev(() => { sessionStorage.removeItem('__hid'); sessionStorage.removeItem('__off'); const d = (k, v) => Object.defineProperty(document, k, { get: () => v, configurable: true }); d('visibilityState', 'visible'); d('hidden', false); document.dispatchEvent(new Event('visibilitychange')); window.__m.lt.length = 0; }); NET.log = []; const t0 = Date.now(), r0 = H.reads.length; await until(() => window.__m && window.__m.u, 60000); const u = Date.now() - t0; await sleep(12000);
    const m = await ev(() => window.__m); O.eight = { u, before: 0, file: NET.log.reduce((a, x) => a + x.n, 0), data: H.reads.slice(r0).filter(x => x.table === 'gc_kv' && /value|\*/.test(new URLSearchParams(x.q).get('select') || '*')).reduce((a, x) => a + (x.len || 0), 0), worst: Math.max(0, ...(m ? m.lt : []).map(x => x[1])), ver: await ev(() => window.__GC_BUILD_ID__) }; console.log('    ' + kind + no + ' 8:00 (left open): updated ' + O.upd + ' s after the night check, ' + (O.nightFiles / 1e6).toFixed(2) + ' MB in the night, ' + O.loads + ' reload; back at the screen usable in ' + (u / 1000).toFixed(1) + ' s, lists ' + (O.eight.data / 1e6).toFixed(2) + ' MB, longest block ' + O.eight.worst + ' ms'); }
  else O.eight = await open('8:00');
  O.changes = !!(await until(async () => ((await window.idbGet('leads')) || []).some(l => l && l.note2), 60000)); O.errs = A.errs.length; O.dialogs = A.dialogs.length;
  if (kind === 'phone' || kind === 'desk') { O.new = O.eight.ver === V2 ? V2 : await (async () => { const t = Date.now(); while (Date.now() - t < 200000) { if (await kept(V2) === V2) return V2; await sleep(2000); } return null; })(); }
  await A.ctx.close(); rows.push(O); return O;
}
let i = 0; for (const k of DEV) { const O = await device(k, ++i); if (!JUDGE) continue;
  const E = O.eight, ph = k === 'phone' || k === 'push', LIM = ph ? 6000 : 3000;   /* a phone is measured 4 times slower than this computer */
  ok(E.u > 0 && E.u < LIM, k + i + ': usable at 8:00 within ' + LIM / 1000 + ' s', E); ok(ph || E.worst < 1000, k + i + ': no block over 1 s on a computer', E.worst); ok(E.file < 3e6 && O.same.file < 0.3e6, k + i + ': only what is new is downloaded (nothing new: nearly nothing)', { morning: E.file, same: O.same.file });
  ok(O.changes, k + i + ': the changes of the night are there'); ok(k === 'left' ? O.upd > 0 && O.loads === 1 && E.ver === V2 : k === 'push' ? E.ver === V2 : O.new === V2, k + i + ': the new version is ' + (k === 'left' || k === 'push' ? 'running' : 'on the device'), { upd: O.upd, loads: O.loads, why: O.why, push: O.push, ver: E.ver, nw: O.new }); ok(!O.dialogs, k + i + ': no dialog'); }
for (const k of new Set(DEV)) { const g = rows.filter(r => r.kind === k); console.log('  ' + k + ' ×' + g.length + ': nothing new ' + (med(g.map(r => r.same.u)) / 1000).toFixed(1) + ' s / ' + (med(g.map(r => r.same.file)) / 1e6).toFixed(2) + ' MB files / ' + (med(g.map(r => r.same.data)) / 1e6).toFixed(2) + ' MB lists;  8:00 after an update ' + (med(g.map(r => r.eight.u)) / 1000).toFixed(1) + ' s / ' + (med(g.map(r => r.eight.file)) / 1e6).toFixed(2) + ' MB files / ' + (med(g.map(r => r.eight.data)) / 1e6).toFixed(2) + ' MB lists; longest block ' + med(g.map(r => r.eight.worst)) + ' ms'); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
