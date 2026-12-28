// speedprof.mjs <build-dir> [desk|phone] — not pass / fail: WHAT the page does while it opens (second open) and while a list opens.
// The browser's own profiler; each long freeze is split by the outermost piece of our code that ran in it, and by the busiest lines.
//   KIND=desk|phone   VIEWS=invoices,customers   WHO=…
import path from 'path'; import { pathToFileURL } from 'url'; import { seedBig, IPHONE, WATCH } from './speed_world.mjs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), sleep = H.sleep, build = path.resolve(process.argv[2] || '.'), KIND = process.argv[3] || process.env.KIND || 'desk';
const WHO = process.env.WHO || (KIND === 'phone' ? 'u-sbiffle' : 'u-office'), { mail } = seedBig(H);
const c = await H.computer(KIND, Object.assign({ build, init: [WATCH].concat(KIND === 'phone' ? [IPHONE] : []) }, KIND === 'phone' ? { mobile: true } : { viewport: { width: 1366, height: 768 } }));
const where = f => (f.functionName || '(unnamed)') + ' ' + f.url.replace(/^.*\//, '').slice(0, 14) + ':' + (f.lineNumber + 1) + ':' + f.columnNumber;
function report(title, p, min) {
  const N = new Map(p.nodes.map(n => [n.id, n])), up = new Map(); p.nodes.forEach(n => (n.children || []).forEach(k => up.set(k, n.id)));
  const top = id => { let last = null, i = id; const s = []; while (i) { s.push(i); i = up.get(i); } for (const x of s.reverse()) { const f = N.get(x).callFrame; if (f.url && /gcb|app\.local/.test(f.url)) { last = f; break; } } return last ? where(last) : (N.get(id).callFrame.functionName || '?'); };
  const chain = id => { const s = []; let i = id; while (i) { const f = N.get(i).callFrame; if (f.url) s.push((f.functionName || '~') + '@' + f.url.replace(/^.*\//, '').slice(0, 8) + ':' + f.columnNumber); i = up.get(i); } return s.slice(0, 9).join(' < '); };
  let t = p.startTime; const S = p.samples.map((id, i) => { t += p.timeDeltas[i]; return { id, t, d: p.timeDeltas[i + 1] || 0 }; });
  const runs = []; let cur = null; for (const s of S) { const idle = /^\((idle|root)\)$/.test(N.get(s.id).callFrame.functionName); if (idle && s.d > 2000) { cur = null; continue; } if (idle) continue; if (!cur) runs.push(cur = { a: s.t, L: [] }); cur.L.push(s); }
  const add = (m, k, d) => { m[k] = (m[k] || 0) + d; }, show = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => '      ' + String(Math.round(v / 1000)).padStart(6) + ' ms  ' + k).join('\n');
  const all = {}, self = {}; S.forEach(s => { const n = N.get(s.id).callFrame.functionName; if (n === '(idle)') return; add(all, top(s.id), s.d); add(self, N.get(s.id).callFrame.url ? where(N.get(s.id).callFrame) : n, s.d); });
  console.log('== ' + title + '\n   all, by outermost piece\n' + show(all, 22) + '\n   all, by the busiest line\n' + show(self, 22));
  runs.map(r => ({ r, ms: r.L.reduce((a, s) => a + s.d, 0) / 1000 })).filter(x => x.ms > min).sort((a, b) => b.ms - a.ms).slice(0, 4).forEach(({ r, ms }) => { const o = {}, l = {}, ch = {}; r.L.forEach(s => { add(o, top(s.id), s.d); add(l, N.get(s.id).callFrame.url ? where(N.get(s.id).callFrame) : N.get(s.id).callFrame.functionName, s.d); add(ch, chain(s.id), s.d); }); console.log('  -- busy stretch of ' + Math.round(ms) + ' ms at ' + Math.round((r.a - p.startTime) / 1000) + '\n' + show(o, 8) + '\n    lines\n' + show(l, 8) + '\n    paths\n' + show(ch, 5)); });
}
try {
  console.log('signed in: ' + await H.signIn(c, mail(WHO), 60000)); await H.waitFor(c, () => window._crm && (window._crm.projects || []).length >= 600 && (window._crm.customers || []).length >= 1500, null, 90000); await sleep(8000);
  const cdp = await c.ctx.newCDPSession(c.page()); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); if (KIND === 'phone') await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.CPU || 2) });
  await cdp.send('Profiler.start'); await c.page().reload({ waitUntil: 'commit' });
  await H.waitFor(c, KIND === 'phone' ? () => !!document.querySelector('#_gcJobPick .fh-job, #_gcJobPick [data-hq]') : () => !document.getElementById('gc-boot-cover') && !!document.querySelector('nav button, nav a') && (window._crm && (window._crm.projects || []).length >= 600), null, 90000); console.log('usable, page clock ' + Math.round(await c.ev(() => performance.now()))); await sleep(14000);
  console.log('freezes: ' + JSON.stringify(await c.ev(() => window.__sw.lt.filter(x => x[1] > 400)))); report('second open, ' + KIND, (await cdp.send('Profiler.stop')).profile, 500);
  if (KIND === 'desk') for (const v of (process.env.VIEWS || 'invoices,customers,schedule').split(',')) { await cdp.send('Profiler.start'); await c.ev(v => window._setView(v), v); await sleep(4000); report('tab ' + v, (await cdp.send('Profiler.stop')).profile, 400); }
  else for (const s of (process.env.TAPS || '#gc-fh-tabs [data-t="jobs"]|#_gcJobPick [data-tile="postfiles"]|#_gcJobPick [data-tile="addjob"]').split('|')) { await c.ev(() => { const h = document.querySelector('#gc-fh-tabs [data-t="home"]'); if (h) h.click(); }); await sleep(2500); await cdp.send('Profiler.start'); const n0 = await c.ev(() => window.__sw.lt.length); await c.ev(s => { const b = document.querySelector(s); if (b) b.click(); }, s); await sleep(4000); console.log('freezes ' + JSON.stringify(await c.ev(n => window.__sw.lt.slice(n).map(x => x[1]), n0))); report('tap ' + s, (await cdp.send('Profiler.stop')).profile, 400); }
} catch (e) { console.log('stopped: ' + (e && e.stack || e)); }
finally { try { if (H.closeAll) await H.closeAll(); } catch (e) {} } process.exit(0);
