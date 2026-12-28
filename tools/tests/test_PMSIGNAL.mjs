// test_PMSIGNAL.mjs [repo] — the PM app watch, 12/22: a PM's iPhone on Field home / a job lost its signal and a dozen calls "got no answer"
// in the same minute. What matters to the PM: nothing typed is lost. A PM (by role) on a phone writes a 📒 Daily log with no signal
// (every call fails while the phone still says it is online, as an iPhone does), then
//   A  the signal comes back with the app open          → the log reaches the company by itself
//   B  the phone closes the app first, opened again later → the log reaches the company by itself
//   C  an entry an older version left stuck on a phone goes up at the next open;  D  a newer log from the office is never replaced
// Made-up people and jobs; nothing leaves this computer.   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMSIGNAL.mjs .
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href), { sleep } = H;
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
let pass = 0, fail = 0; const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
H.resetCloud(); H.cset('users', [{ id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary' }]);
H.cset('projects', [{ id: 'P1', autoPO: 'R1', po: 'R1', name: 'Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN', pm: 'Demo PM', status: 'In Progress', contract: 1000 }]);
for (const k of ['customers', 'leads', 'estimates', 'schedule', 'dailyLogs', 'cos', 'invs', 'expenses', 'punch', 'projectDocs', 'timesheets']) H.cset(k, []);
const inCloud = txt => [...H.cloud.values()].filter(r => JSON.stringify(r.value || '').includes(txt)).map(r => r.key);
const landed = async (txt, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (inCloud(txt).length) return Math.round((Date.now() - t0) / 1000) + 1; await sleep(500); } return 0; };
const A = await H.computer('PM', { build, mobile: true });
const fw = []; let down = false;
await A.page().route(u => u.hostname !== 'app.local' || u.pathname.startsWith('/.netlify/'), r => { if (/fieldwatch|crm-errlog/.test(r.request().url())) { try { fw.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} } return down ? r.abort('internetdisconnected') : r.fallback(); });
const open = async () => { await H.waitFor(A, () => (window._crm && window._crm.projects || []).length === 1, null, 40000); await sleep(3000); };
const write = async txt => {
  await A.ev(() => { document.querySelectorAll('#_gcJobPick,#_gcHelpWelcome,.gc-fs-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); });
  await H.waitFor(A, () => !!document.querySelector('#_gcJobDash .gcfp-t[data-fp="log"]'), null, 9000);
  for (let i = 0; i < 20 && !await A.ev(() => !!document.querySelector('#_gcJobDash .gcfp-t[data-fp="log"]')); i++) await new Promise(z => setTimeout(z, 250));   /* the tiles are put in order a moment after the job page opens */
  await A.ev(() => document.querySelector('#_gcJobDash .gcfp-t[data-fp="log"]').click()); await H.waitFor(A, () => !!document.getElementById('gcfs-lwork'), null, 9000);
  down = true; await sleep(500);
  await A.page().fill('#gcfs-lwork', txt); await A.ev(() => [...document.querySelectorAll('.gc-fs-sheet button')].find(b => /Save log/.test(b.textContent)).click()); await sleep(1500);
};
try {
  await H.signIn(A, PM, 9000); await open();
  await write('Hung the sample cabinets A'); ok(!inCloud('cabinets A').length, 'no signal: the log is not at the company yet'); await sleep(8000);
  const said = await A.ev(() => (window._gcUnsent ? window._gcUnsent() : []).map(x => x.key)); console.log('  (waiting on the phone: ' + JSON.stringify(said) + ')');
  down = false; const a = await landed('cabinets A', 75000); ok(a, 'A. signal back, app open: the log lands by itself', a); console.log('  (after ' + a + ' s)');
  await sleep(1000); await write('Set the sample counters B'); await sleep(2500); ok(!inCloud('counters B').length, 'no signal again');
  await A.page().goto('about:blank'); await sleep(500); down = false; await A.goto(); await open();
  const b = await landed('counters B', 75000); ok(b, 'B. the phone closed the app: the log lands after it is opened again', inCloud('cabinets A')); console.log('  (after ' + b + ' s)');
  const day = ((H.cget('gc_sitebook') || [])[0] || {}).logs || []; ok(day.length === 1, 'one log for the day, with the newest words (never doubled)', day.length);
  /* C  an entry an older version already left stuck on the phone: on the phone, ahead of the company, and not marked as the person's */
  await A.ev(() => { const k = 'gcRP_sitebook_v1', m = JSON.parse(localStorage.getItem(k)); const l = m.P1.logs[0]; l.work = 'Tiled the sample floor C'; l.updatedAt = m.P1.updatedAt = new Date().toISOString(); window.__c = JSON.stringify(m); });
  const stuck = await A.ev(() => window.__c); await A.page().goto('about:blank'); await A.ctx.addInitScript(v => { try { if (!sessionStorage.__c && location.host === 'app.local') { sessionStorage.__c = 1; localStorage.setItem('gcRP_sitebook_v1', v); localStorage.removeItem('gc_fieldguard_dirty'); } } catch (e) {} }, stuck);
  await A.goto(); await open(); const c = await landed('floor C', 60000); ok(c, 'C. an entry already stuck on a phone goes up at the next open', c);
  /* D  an old phone never replaces a newer log: the office changed it since */
  const cur = H.cget('gc_sitebook'); cur[0].logs[0].work = 'Office finished the log D'; cur[0].logs[0].updatedAt = cur[0].updatedAt = new Date(Date.now() + 1000).toISOString(); H.cset('gc_sitebook', cur);
  await A.page().goto('about:blank'); await A.goto(); await open(); await sleep(12000); ok(JSON.stringify(H.cget('gc_sitebook')).includes('log D'), 'D. a newer log from the office is never replaced by the phone', H.cget('gc_sitebook'));
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 4));
  const rows = fw.flatMap(x => (x.items || []).map(i => (i.msg || i.m || '') + ' ×' + (i.n || 1))); console.log('  (the watch heard ' + rows.length + ': ' + [...new Set(rows)].slice(0, 14).join(' · ').slice(0, 900) + ')');
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e)); }
console.log('\nPMSIGNAL ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
