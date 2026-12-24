// test_DATALOAD.mjs <build-dir> [minutes] — owner 12/23: "we shouldn't be loading 122 mb ever, especially redownloading things 77 times;
// we should have a safeguard for that." One real CRM page in the offline harness, office-sized made-up lists, and a working day around it:
// other people save one record in a list every 30 s, the servers write their own bookkeeping rows, the person changes tabs and saves.
// Counted at the "database": bytes and full downloads per key for this page, and how many of them were the SAME version again.
//   MODE=live (default: the live feed works) | nofeed (it does not) | full (nofeed + this browser's localStorage is full)
//   LIMITS (per hour, scaled from the measured minutes): total MB, downloads of one key, downloads of a version already here.
// Usage: node tools/tests/test_DATALOAD.mjs <dir with index.html> [minutes=8]
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve('tools/tests/lib/wN/harness_demo.mjs')).href);
const build = process.argv[2], MIN = +(process.argv[3] || 8), MODE = process.env.MODE || 'live', JUDGE = process.env.JUDGE !== '0';
if (!build) { console.error('usage: node test_DATALOAD.mjs <dir> [minutes]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const { sleep, cloud } = H;
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'), ME = H.ACCOUNTS[ADMIN].name;
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), pad = n => 'Made-up words. '.repeat(Math.ceil(n / 15)).slice(0, n);

/* SEED=busy: hundreds of look-alike purchases and 200 jobs whose estimate was never read yet (the worst day); else a settled office with one trio of look-alikes */
const BUSY = process.env.SEED === 'busy';
/* ── the cloud: sizes of a busy office (docs/FASTOPEN.md: ~13 MB of lists), plus what the servers and backups keep beside them ── */
H.resetCloud();
const L = {};
const list = (k, n, size, f) => { L[k] = Array.from({ length: n }, (_, i) => Object.assign({ id: k.slice(0, 2).toUpperCase() + i, notes: pad(size), createdAt: ago(20), updatedAt: ago(20) }, f(i))); H.cset(k, L[k]); };
list('projects', 200, 2800, i => ({ po: 'PO-' + (7000 + i), name: 'Demo Job ' + i, client: 'Sample Customer ' + i, customerId: 'CU' + i, address: (100 + i) + ' Demo St', pm: ME, status: i % 3 ? 'active' : 'complete', type: 'Residential Reno', contract: 1000 + i }));
list('leads', 200, 2800, i => ({ name: 'Lead ' + i, client: 'Lead Person ' + i, stage: 'New Lead', status: 'New' }));
list('schedule', 900, 700, i => ({ pid: 'PR' + (i % 200), title: 'Crew day ' + i, date: ago(i % 60 - 30).slice(0, 10), start: ago(i % 60 - 30).slice(0, 10), crew: 'Crew ' + (i % 9) }));
list('customers', 400, 200, i => ({ name: 'Sample Customer ' + i }));
list('invs', 300, 900, i => ({ pid: 'PR' + (i % 200), num: 'INV-' + i, amt: 500 + i, status: 'sent', type: 'client', date: ago(30).slice(0, 10) }));
list('expenses', 900, 420, i => ({ pid: 'PR' + (i % 200), vendor: BUSY ? 'Demo Supply ' + i : i < 3 ? 'Trio Dumpsters' : 'V' + i + ' Supply', amt: BUSY || i > 2 ? 50 + i : 90, date: ago(40).slice(0, 10), cat: 'Materials', status: 'approved' }));
list('gcAcctRegister', 900, 420, i => ({ _id: 'R' + i, pid: 'PR' + (i % 200), type: 'expense', amount: 50 + i, date: ago(40).slice(0, 10), desc: 'Made-up line ' + i }));
list('estimates', 220, 11000, i => ({ pid: 'PR' + (i % (BUSY ? 200 : 20)), name: 'Estimate ' + i, total: 9000 + i, date: ago(30) }));
list('projectDocs', 1500, 260, i => ({ pid: 'PR' + (i % 200), name: 'Paper ' + i + '.pdf', ref: 'sb:crm-files/x' + i }));
list('subs', 120, 600, i => ({ name: 'Sample Sub ' + i, trade: 'Drywall' })); list('vendors', 120, 300, i => ({ name: 'Demo Vendor ' + i }));
H.cset('gc_office_tasks', JSON.stringify(Array.from({ length: 700 }, (_, i) => ({ id: 'T' + i, label: 'Made-up to-do ' + i + ' ' + pad(600), done: i % 3 === 0, addedAt: ago(9), updatedAt: ago(9) }))));
H.cset('users', [{ id: 'u-wesley', name: ME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', role: 'Project Manager', active: true }]);
H.cset('gc_tombstones', Object.fromEntries(Array.from({ length: 900 }, (_, i) => ['expenses:GONE' + i, ago(30)])));
/* rows the page never shows as lists: server bookkeeping (some big), daily backups, one row per old document */
const SRV = Array.from({ length: 150 }, (_, i) => 'gc_srv_state_' + i);
SRV.forEach((k, i) => H.cset(k, { at: ago(1), rows: pad(i < 12 ? 300000 : 9000) }));
for (let i = 0; i < 12; i++) H.cset('gc_dailybackup_2026-12-' + String(10 + i), { lists: pad(4e6) });
for (let i = 0; i < 60; i++) H.cset('doc:D' + i, { id: 'D' + i, data: pad(200000) });
const totalMB = [...cloud.values()].reduce((a, r) => a + JSON.stringify(r).length, 0) / 1e6;

/* ── the live feed (Phoenix messages, the way the database's realtime service sends them; a row over 1 MB comes without its value) ── */
const socks = new Set(); let wsBytes = 0; const wsBy = {};
const feed = ws => {
  const S = { ws, topic: '', ids: [], arr: false }; socks.add(S); ws.onClose(() => socks.delete(S));
  const say = (topic, event, payload, ref, jr) => ws.send(JSON.stringify(S.arr ? [jr || null, ref || null, topic, event, payload] : { topic, event, payload, ref: ref || null, join_ref: jr || null }));
  S.say = say;
  ws.onMessage(m => { let j; try { j = JSON.parse(String(m)); } catch (e) { return; } let jr, ref, topic, event, payload;
    if (Array.isArray(j)) { S.arr = true;[jr, ref, topic, event, payload] = j; } else ({ join_ref: jr, ref, topic, event, payload } = j);
    if (event === 'phx_join') { const pc = ((payload || {}).config || {}).postgres_changes || []; S.topic = topic; S.jr = jr; S.f = pc.map((x, i) => Object.assign({ id: i + 1 }, x)); say(topic, 'phx_reply', { status: 'ok', response: { postgres_changes: S.f } }, ref, jr); say(topic, 'system', { status: 'ok', message: 'Subscribed to PostgreSQL', extension: 'postgres_changes', channel: 'gc-kv-live' }, null, jr); }
    else say(topic, 'phx_reply', { status: 'ok', response: {} }, ref, jr); });
};
const set0 = cloud.set.bind(cloud);
cloud.set = (k, r) => { set0(k, r); if (MODE === 'live') for (const S of socks) { if (!S.f) continue; const ids = S.f.filter(f => { const m = /key=in\.\((.*)\)/.exec(f.filter || ''); return m && m[1].split(',').includes(k); }).map(f => f.id); if (!ids.length) continue;
  const v = JSON.stringify(r.value).length, rec = v > 1e6 ? { key: k, updated_at: r.updated_at } : { key: k, value: r.value, updated_at: r.updated_at };
  const data = { type: 'UPDATE', schema: 'public', table: 'gc_kv', commit_timestamp: r.updated_at, columns: [], record: rec, old_record: { key: k }, errors: v > 1e6 ? ['Error 413: Payload Too Large'] : null };
  try { S.say(S.topic, 'postgres_changes', { ids, data }, null, S.jr); const n = JSON.stringify(data).length; wsBytes += n; wsBy[k] = (wsBy[k] || 0) + n; } catch (e) {} } return cloud; };

/* ── who writes what (WLOG=projects,…): every new version of a list, with the records and fields that changed ── */
const WL = (process.env.WLOG || '').split(',').filter(Boolean), wrote = {}; let ext = 0; const T00 = Date.now();
const set1 = cloud.set.bind(cloud), un = v => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return v; } };
cloud.set = (k, r) => { const w = wrote[k] || (wrote[k] = { page: 0, others: 0 }); ext ? w.others++ : w.page++;
  if (WL.includes(k)) { const a = un((cloud.get(k) || {}).value), b = un(r.value); if (Array.isArray(a) && Array.isArray(b)) { const A0 = new Map(a.map(x => [x.id, x])), f = {}, ids = []; let add = 0, lostNote = [];
    b.forEach(x => { const o = A0.get(x.id); if (!o) { add++; return; } A0.delete(x.id); let ch = 0; new Set([...Object.keys(o), ...Object.keys(x)]).forEach(c => { if (JSON.stringify(o[c]) !== JSON.stringify(x[c])) { f[c] = (f[c] || 0) + 1; ch = 1; } }); if (ch && ids.length < 6) ids.push(x.id); if (o.otherNote && o.otherNote !== x.otherNote) lostNote.push(x.id + ':' + o.otherNote + '>' + x.otherNote); });
    const moved = a.length === b.length && a.some((x, i) => x.id !== b[i].id); console.log('    [' + ((Date.now() - T00) / 1000).toFixed(1) + '] ' + (ext ? 'OTHER' : 'page') + ' ' + k + ' ' + b.length + ' rows +' + add + ' -' + A0.size + (moved ? ' order changed' : '') + ' ' + JSON.stringify(f).slice(0, 220) + ' ' + ids.join(',') + (!ext && lostNote.length ? '  LOST ' + lostNote.slice(0, 3).join(' ') : '')); } }
  return set1(k, r); };
const others = (k, v) => { ext++; try { H.cset(k, v); } finally { ext--; } };

/* ── the count: every read of gc_kv with its values ── */
const AGQ = {}, T = { bytes: 0, reqs: 0, by: {}, had: new Map() }; let at = 0;
const inQ = v => decodeURIComponent(v).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, ''));
function count(){ for (; at < H.reads.length; at++) { const r = H.reads[at]; T.reqs++; const q = new URLSearchParams(r.q), sel = q.get('select') || '*';
  if (!/value|\*/.test(sel)) { T.bytes += 90 * r.n; continue; }
  T.bytes += r.len; } }
const push0 = H.reads.push.bind(H.reads);
H.reads.push = x => { const q = new URLSearchParams(x.q), sel = q.get('select') || '*';
  if (x.table === 'gc_kv' && /value|\*/.test(sel)) { let ks = [...cloud.keys()];
    q.getAll('key').forEach(v => { if (v.startsWith('eq.')) ks = ks.filter(k => k === v.slice(3)); else if (v.startsWith('in.')) { const l = inQ(v.slice(3)); ks = ks.filter(k => l.includes(k)); } else if (/^not\.like\./.test(v)) { const p = v.slice(9).replace(/[*%].*$/, ''); ks = ks.filter(k => !k.startsWith(p)); } else if (v.startsWith('like.')) { const rx = new RegExp('^' + v.slice(5).replace(/[*%]/g, '.*') + '$'); ks = ks.filter(k => rx.test(k)); } });
    const g = q.get('updated_at'); if (g) ks = ks.filter(k => String(cloud.get(k).updated_at) > g.replace(/^gte?\./, ''));
    ks.forEach(k => { const c = cloud.get(k), n = JSON.stringify(c.value).length, b = T.by[k] || (T.by[k] = { n: 0, again: 0, bytes: 0, size: n }); b.n++; b.bytes += n; b.size = n; if (T.had.get(k) === c.updated_at) { b.again++; if (n > 2e5) { const h = k + ' ← ' + decodeURIComponent(x.q).slice(0, 170); AGQ[h] = (AGQ[h] || 0) + 1; } } T.had.set(k, c.updated_at); }); }
  return push0(x); };

const A = await H.computer('desk', { build, init: MODE === 'full' ? [H.fillLocalStorage(3000)] : [] });
if (MODE === 'live') await A.ctx.routeWebSocket(/realtime/, feed);
ok(await H.signIn(A, ADMIN, 90000), 'signed in'); await sleep(30000); count();
const top = (n) => Object.entries(T.by).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, n).map(([k, b]) => k + ' ' + b.n + '× (' + b.again + ' the same version) ' + (b.bytes / 1e6).toFixed(1) + ' MB').join(' · ');
const open = { mb: T.bytes / 1e6, reqs: T.reqs, ws: wsBytes / 1e6 };
console.log('  the cloud holds ' + totalMB.toFixed(0) + ' MB in all rows; OPEN (first sign-in + 30 s): ' + open.mb.toFixed(1) + ' MB, ' + open.reqs + ' reads — ' + top(6));
console.log('  live feed: ' + (await A.ev(() => window.__gcLive && window.__gcLive())) + '  build ' + (await A.ev(() => window.__GC_BUILD_ID__ || '')));
T.bytes = 0; T.reqs = 0; T.by = {}; wsBytes = 0; for (const k in wsBy) delete wsBy[k];

/* ── the working day: one record saved by someone else every 30 s, server rows every 20 s, a tab every 25 s, one own save every 2 min ── */
const ROT = ['leads', 'projects', 'schedule', 'expenses', 'gc_office_tasks', 'projects', 'leads', 'customers', 'invs', 'estimates'];
const TABS = ['leads', 'projects', 'schedule', 'dashboard', 'invoices'];
let n = 0; const t0 = Date.now(), lost = []; let tick = 0;
while (Date.now() - t0 < MIN * 60e3) {
  tick++;
  if (tick % 6 === 0) { const k = ROT[n++ % ROT.length]; let v = H.cget(k); const str = typeof v === 'string'; if (str) v = JSON.parse(v); const r = v[(n * 7) % v.length]; r.otherNote = 'typed by someone else ' + n; r.updatedAt = new Date().toISOString(); others(k, str ? JSON.stringify(v) : v); lost.push([k, r.id, r.otherNote]); }
  if (tick % 4 === 0) { const k = SRV[(tick / 4) % 14]; others(k, { at: new Date().toISOString(), rows: pad(300000) }); }
  if (tick % 5 === 0) await A.ev(v => { try { if (window._crm && window._crm.setView) window._crm.setView(v); else if (window._setView) window._setView(v); } catch (e) {} }, TABS[(tick / 5) % TABS.length]).catch(() => {});
  if (tick % 24 === 0) await A.ev(m => { try { window._setLeads(p => p.map((l, i) => i === m ? Object.assign({}, l, { myNote: 'mine ' + m, updatedAt: new Date().toISOString() }) : l)); } catch (e) {} }, tick / 24).catch(() => {});
  await sleep(Math.max(0, t0 + tick * 5000 - Date.now()));
}
await sleep(20000); count();
const mins = (Date.now() - t0) / 60e3, per = x => x * 60 / mins;
const worst = Object.entries(T.by).sort((a, b) => b[1].n - a[1].n)[0] || ['-', { n: 0, again: 0 }];
const again = Object.values(T.by).reduce((a, b) => a + b.again * b.size, 0) / 1e6;
const srv = Object.entries(T.by).filter(([k]) => /^gc_srv_state/.test(k)).reduce((a, [, b]) => a + b.bytes, 0) / 1e6;
console.log(`  ${MODE}: ${mins.toFixed(1)} min → per hour: ${per(T.bytes / 1e6).toFixed(0)} MB read (+ ${per(wsBytes / 1e6).toFixed(0)} MB on the live feed), ${per(T.reqs).toFixed(0)} reads; most-read key ${worst[0]} ${per(worst[1].n).toFixed(0)}×; the same version again ${per(again).toFixed(0)} MB; rows this page does not use ${per(srv).toFixed(0)} MB`);
console.log('  by key: ' + top(14));
console.log('  the same version again, asked as: ' + Object.entries(AGQ).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, n]) => '\n     ' + n + '× ' + h).join(''));
console.log('  written by this page: ' + Object.entries(wrote).filter(x => x[1].page > 1).sort((a, b) => b[1].page - a[1].page).slice(0, 10).map(([k, w]) => k + ' ' + w.page + '×').join(' · '));
console.log('  page: ' + JSON.stringify(await A.ev(() => { const s = window._gcStoreCut && window._gcStoreCut.state(); return s && { net: s.networkReads, unchanged: s.bigReadsUnchanged, mbSaved: s.mbNotDownloaded, kept: s.keptCopies, meter: s.meter }; })));
/* nobody's change is missing on this screen or in the cloud */
const miss = []; for (const [k, id, t] of lost.slice(-12)) { let v = H.cget(k); if (typeof v === 'string') v = JSON.parse(v); const newest = lost.filter(x => x[0] === k && x[1] === id).pop()[2]; if (!v.some(r => r.id === id && r.otherNote === newest)) miss.push([k, id, t]); }
ok(!miss.length, 'every change other people saved is still in the cloud', miss);
const mine = H.cget('leads').filter(l => l.myNote).length; ok(mine >= Math.floor(tick / 24), "this person's own saves reached the cloud", { mine, want: Math.floor(tick / 24) });
await A.ev(() => { try { window._crm.setView && window._crm.setView('leads'); } catch (e) {} }).catch(() => {});
const lastLead = lost.filter(x => x[0] === 'leads').pop();
const shown = await H.waitFor(A, ([id, t]) => { try { return (window._crm.leads || []).some(l => l.id === id && l.otherNote === t); } catch (e) { return false; } }, [lastLead[1], lastLead[2]], 30000);
ok(shown, "someone else's last change of a lead is on this screen", lastLead);
if (JUDGE) {   /* sizes are plain text before the wire's own compression; 300 = every list somebody changed in this busy hour once (a save every 30 s), nothing twice (before the patch: 2,048) */
  ok(per(T.bytes / 1e6) < +(process.env.MB_MAX || 300), 'under ' + (process.env.MB_MAX || 300) + ' MB an hour', per(T.bytes / 1e6));
  ok(per(again) < 5, 'a version already on this computer is not downloaded again (under 5 MB an hour)', per(again));
  ok(srv < 0.5, 'rows only the servers use are not downloaded', srv);
}
ok(!A.errs.length, 'no page errors', A.errs.slice(0, 5));
console.log(`\n${pass} passed, ${fail} failed`); await A.b.close(); process.exit(fail ? 1 : 0);
