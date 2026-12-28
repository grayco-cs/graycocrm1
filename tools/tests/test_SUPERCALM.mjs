// test_SUPERCALM.mjs <build-dir> — patch SUPERCALM (owner 12/27, pick 6): a superintendent no longer sees "papers to send" and "missing data"; the PM
// and the office still do. What a person does: opens the phone home, opens his job, opens the To-Do on the computer. Made-up data, no live site.
//   S. superintendent phone: home has no papers / missing data, 📜 My certifications stays, the job opens with its Paperwork list. Desk: no chip, no
//      card, no paper To-Do; a paper To-Do that stood on him moves to the PM and is not ticked.   P. PM phone: both are there.   O. office desk: board.
// Usage: node tools/tests/test_SUPERCALM.mjs <dir with index.html>   (SHOTS=dir for pictures, ONLY=SPO)
import { pathToFileURL } from 'url'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H;
const BUILD = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'SPO', SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), PM = byId('u-pm'), SUP = byId('u-sbiffle'), OFF = byId('u-office'), at = new Date().toISOString(), ymd = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const TODO = { id: 'EPAHUD_P1_x1', kind: 'epahud', pid: 'P1', label: '📑 Demo Lead Job: Old paper', note: '', assignee: 'Demo Super', pmCc: 'Demo PM', prio: 'med', addedBy: 'CRM', addedAt: at, updatedAt: at, done: false };
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'owner@example.test', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', title: 'Project Manager', active: true },
    { id: 'u3', name: 'Demo Super', email: SUP, role: 'Superintendent', title: 'Superintendent', active: true }, { id: 'u4', name: 'Demo Office', email: OFF, role: 'Office Manager', title: 'Office Manager', active: true }]);
  const pj = (id, name, x) => ({ id, name, client: 'Sample Customer', address: id.slice(1) + ' Demo St, Memphis, TN 38103', pm: 'Demo PM', superintendent: 'Demo Super', status: 'Active', type: 'Residential Reno', created: ymd(0), createdAt: at, startDate: ymd(0), updatedAt: at, ...x });
  H.cset('projects', [pj('P1', 'Demo Lead Job'), pj('P2', 'Demo Bath Job'), pj('P3', 'Demo Roof Job')]);
  for (const k of ['leads', 'invs', 'estimates', 'subs', 'vendors', 'schedule', 'customers', 'projectDocs', 'punch', 'timesheets', 'gc_photos']) H.cset(k, []);
}
const IPH = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()`;
async function open(email, phone){
  const c = await H.computer(phone ? 'Phone' : 'Desk', phone ? { build: BUILD, mobile: true, init: IPH } : { build: BUILD }); await H.signIn(c, email, 45000);
  for (let i = 0, last = -1; i < 12; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._setView, null, 60000); if (phone) await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000); await sleep(9000);
  await c.ev(() => document.querySelectorAll('#gc-ai-day,#_gcHelpWelcome,#gc-update-bar,#gc-bw-update').forEach(x => x.remove())); return c;
}
const words = (c, sel) => c.ev(sel => { const e = sel ? document.querySelector(sel) : document.body; return e ? e.innerText : ''; }, sel || '');
const pic = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: SHOTS + '/' + n + '.jpg', type: 'jpeg', quality: 70 }); };
const PAPERS = /papers? to send/i, MISS = /missing (job )?data|jobs missing data|🧾 Data \d+%/i;
try {
  if (ONLY.includes('S')) {
    seed(); let c = await open(SUP, true); let t = await words(c, '#_gcJobPick'); await pic(c, 'super_phone_home');
    ok(t.length > 60 && !PAPERS.test(t), 'S1 superintendent, phone home: no "papers to send"', t.slice(0, 500)); ok(!MISS.test(t), 'S2 superintendent, phone home: no "missing data"', t.slice(0, 500));
    for (let i = 0; i < 16 && !/My certifications/.test(t); i++) { await sleep(1000); t = await words(c, '#_gcJobPick'); }   /* the card comes with a 6-second tick */
    ok(/My certifications/.test(t), 'S3 📜 My certifications is still there', t.slice(0, 400)); ok(/Demo Lead Job/.test(t), 'S4 his jobs are there');
    await c.ev(() => window._gcJobDashboard('P1')); await sleep(6000); t = await words(c, '#_gcJobDash'); await pic(c, 'super_phone_job');
    ok(t.length > 60 && !PAPERS.test(t) && !MISS.test(t), 'S5 his job page: no "papers to send", no "missing data"', (t.match(/.{0,60}(papers? to send|missing).{0,60}/i) || [''])[0]);
    ok(!c.errs || !c.errs.length, 'S6 no page errors (phone)', (c.errs || []).slice(0, 3)); await c.close();
    c = await open(SUP, false); await pic(c, 'super_desk_home');
    const st = await c.ev(T => { const l = window._gcTasksState || []; return { data: window._gcDataFull.state().canSee, m: window._gcPapers.fieldModel().length, drop: window._gcPapers.todoDrop({ src: 'st', rec: T }, () => window._crm.projects[0]), keep: window._gcPapers.todoDrop({ src: 'st', rec: { id: 'q1', kind: 'quick', label: 'Buy nails', pid: 'P1' } }, () => window._crm.projects[0]),
      want: Object.values(window._gcPapers.wanted()).map(w => w.assignee), pm: window._gcPapers.paperPm && window._gcPapers.paperPm({ pm: 'Demo Super' }) }; }, TODO);
    ok(st.data === false && st.m === 0, 'S7 superintendent, computer: neither list is his', st); ok(st.drop === true && st.keep === false, 'S8 a paper To-Do is not on his To-Do; his own To-Do stays', st);
    ok(st.want.length > 0 && st.want.every(a => a === 'Demo PM' || a === 'Office'), 'S9 the paper To-Dos are for the PM / the office', st.want.slice(0, 6)); ok(st.pm === '', 'S10 a superintendent who is the PM of a job: its papers go to the office', st.pm);
    await c.ev(() => window._setView('todo')); await sleep(4000); t = await words(c); await pic(c, 'super_desk_todo'); ok(!PAPERS.test(t) && !MISS.test(t), 'S11 his To-Do page: neither', (t.match(/.{0,60}(papers? to send|missing (job )?data).{0,60}/i) || [''])[0]);
    ok(!c.errs || !c.errs.length, 'S12 no page errors (computer)', (c.errs || []).slice(0, 3)); await c.close();
  }
  if (ONLY.includes('P')) {
    seed(); const c = await open(PM, true); let t = ''; for (let i = 0; i < 20 && !PAPERS.test(t); i++) { t = await words(c, '#_gcJobPick'); await sleep(1000); } await pic(c, 'pm_phone_home');
    ok(PAPERS.test(t), 'P1 PM, phone home: "papers to send" is there', t.slice(0, 600)); /* the PM's simple phone home keeps it under ➕ More: 🧾 Jobs missing info */
    await c.page().click('#_gcJobPick [data-fs-a="more"]', { timeout: 8000 }); await sleep(1200); const mb = await c.ev(() => { const b = [...document.querySelectorAll('[data-df-home="board"]')].filter(x => x.offsetParent)[0]; if (!b) return ''; const x = b.innerText; b.click(); return x; }); await sleep(2500); const mt = await words(c); await pic(c, 'pm_phone_missing');
    ok(/missing/i.test(mb) && /Demo Lead Job/.test(mt) && /missing/i.test(mt), 'P2 PM, phone home → ➕ More → 🧾 Jobs missing info opens his list', [mb, mt.slice(0, 300)]); await c.close();
  }
  if (ONLY.includes('O')) {
    seed(); const c = await open(OFF, false); const st = await c.ev(() => ({ s: window._gcDataFull.state().canSee, f: window._gcDataFull.state().full, sup: window._gcPapers.superRole && window._gcPapers.superRole() }));
    ok(st.s && st.f && !st.sup, 'O1 office: every job\'s missing data', st); await c.ev(() => window._setView('todo')); await sleep(4000); const t = await words(c); await pic(c, 'office_todo'); ok(MISS.test(t), 'O2 office To-Do: 🧾 Missing job data is there', t.slice(0, 300)); await c.close();
  }
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`SUPERCALM: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
