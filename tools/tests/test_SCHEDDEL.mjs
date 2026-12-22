// test_SCHEDDEL.mjs <dir with index.html> — Schedule → "🗑 Delete This Job from Schedule" (patch SCHEDDEL) on the real CRM in the
// offline harness (made-up people, jobs and schedule rows; nothing leaves the machine).
// The bug (main up to r269): the button's handler read `_p.id`, but `_p` there is not the job — it is a regular expression from the
// spreadsheet library in the same bundle — so `_p.id` was undefined and the button tomb-stoned and removed every schedule row WITHOUT
// a job (lead visits, personal items …) instead of the job's rows. Now:
//   • it acts on the job picked in the Schedule's job filter ("Showing: <job> only"), else the job of the open schedule item;
//     with neither, it says so and changes nothing;
//   • the job's rows are ARCHIVED (deleted + archived, who / when / why — archive, never purge), never tomb-stoned or dropped;
//   • every other row (other jobs, rows without a job) is untouched; the job's rows leave the Schedule view.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_SCHEDDEL.mjs <repo>
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const { computer, sleep, waitFor, resetCloud, cset, cget, signIn, ACCOUNTS } = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_SCHEDDEL.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const pad = n => String(n).padStart(2, '0'), ymd = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
const d = n => { const x = new Date(); x.setHours(12); x.setDate(x.getDate() + n); return ymd(x); };

{ /* the patch: once in the page; a second run on a copy says "already patched" and changes nothing */
  const src = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), c = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sd-')), 'index.html'); fs.writeFileSync(c, src);
  let out = ''; try { out = execFileSync('python3', [path.join(build, 'tools/patch_SCHEDDEL.py'), c], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok((src.match(/\/\* patch SCHEDDEL \*\//g) || []).length === 1 && !/X\.pid===_p\.id/.test(src) && /already patched/.test(out) && fs.readFileSync(c, 'utf8') === src, 'patch SCHEDDEL in the page once (no `_p.id` left); a second run changes nothing', out.trim());
  fs.rmSync(path.dirname(c), { recursive: true, force: true }); }
resetCloud();
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [
  { id: 'P1', name: 'Sample Roof Replacement', autoPO: 'A101', pm: 'Demo Owner', status: 'Active' },
  { id: 'P2', name: 'Sample Office Remodel', autoPO: 'B202', pm: 'Demo Owner', status: 'Active' }]);
const ROWS = [
  { id: 'S1', pid: 'P1', title: 'Tear-off', date: d(0), endDateSch: d(1), vendor: 'Demo Roofing', by: 'Demo Owner', scope: 'company', type: 'sub' },
  { id: 'S2', pid: 'P1', title: 'Dry-in', date: d(2), assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company', type: 'work' },
  { id: 'S3', pid: 'P2', title: 'Framing', date: d(1), endDateSch: d(3), vendor: 'Demo Framing', by: 'Demo Owner', scope: 'company', type: 'sub' },
  /* rows without a job — the ones the old handler removed */
  { id: 'N1', title: 'Lead visit — Demo Lead', date: d(1), assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company', type: 'appt' },
  { id: 'N2', title: 'Office meeting', date: d(2), assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company', type: 'work' },
  { id: 'N3', title: 'Dentist', date: d(3), scope: 'personal', by: 'Demo Owner' }];
cset('schedule', ROWS);

const A = await computer('SCHEDDEL', { build });
try {
  ok(await signIn(A, ADMIN, 30000), 'admin signed in');
  await waitFor(A, () => !!window._crm && Array.isArray(window._crm.schedule) && window._crm.schedule.length >= 6, null, 30000);
  await A.ev(() => window._setView('schedule'));
  ok(!!(await waitFor(A, () => [...document.querySelectorAll('button')].some(b => /Delete This Job from Schedule/.test(b.textContent || '')), null, 30000)), 'the Schedule shows "🗑 Delete This Job from Schedule"');
  await sleep(1500);
  await A.ev(() => { const o = window._gcTombstone; window.__sdTombs = []; window._gcTombstone = function(k, id){ window.__sdTombs.push(k + ':' + id); return o ? o.apply(this, arguments) : undefined; }; });
  const del = () => A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /Delete This Job from Schedule/.test(x.textContent || '')); if (b) b.click(); return !!b; });
  const rows = () => A.ev(() => (window._crm.schedule || []).map(r => ({ id: r.id, pid: r.pid || '', deleted: !!r.deleted, archived: !!r.archived, by: r.archivedBy || '', at: r.archivedAt || '', why: r.archiveWhy || '' })));

  /* 1 · no job picked, no item open: nothing changes */
  const nd = A.dialogs.length;
  await del(); await sleep(1500);
  const r0 = await rows(), t0 = await A.ev(() => window.__sdTombs.slice());
  ok(r0.length === 6 && r0.every(r => !r.deleted && !r.archived) && !t0.length, 'no job picked: nothing is removed, archived or tomb-stoned (was: the 3 rows without a job were deleted)', { rows: r0.map(r => r.id + (r.deleted || r.archived ? '×' : '')), tombs: t0, asked: A.dialogs.slice(nd).map(x => x.message || x) });

  /* 2 · every item (My Schedule opens first), pick the job in the filter, then delete */
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /Everything \(\d+\)/.test(x.textContent || '')); if (b) b.click(); }); await sleep(800);
  const picked = await A.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(x => /Sample Roof Replacement\s*\[A101\]/.test(x.textContent || '') && !/Delete/.test(x.textContent || '')); if (b) b.click(); return !!b; });
  ok(picked && !!(await waitFor(A, () => /Showing: Sample Roof Replacement only/.test(document.body.textContent || ''), null, 10000)), 'the job filter shows "Showing: Sample Roof Replacement only"');
  const nd2 = A.dialogs.length;
  await del(); await sleep(600);
  /* patch NOPOPUPS: the question is the CRM's own sheet, not a browser pop-up */
  const askTxt = await A.ev(() => { const o = document.getElementById('gc-fa-ask'), t = o ? o.innerText : ''; const b = o && [...o.querySelectorAll('button')].find(x => /Delete from schedule/.test(x.textContent)); if (b) b.click(); return t; });
  await waitFor(A, () => (window._crm.schedule || []).some(r => r.id === 'S1' && (r.archived || r.deleted)) || !(window._crm.schedule || []).some(r => r.id === 'S1'), null, 10000);
  await sleep(1500);
  const asked = [askTxt]; ok(A.dialogs.length === nd2, 'no browser pop-up', A.dialogs.slice(nd2));
  ok(asked.some(m => /2 schedule entries for Sample Roof Replacement/.test(m)), 'it asks first, naming the job and its 2 entries', asked);
  const r1 = await rows(), t1 = await A.ev(() => window.__sdTombs.slice()), by = id => r1.find(r => r.id === id);
  ok(['N1', 'N2', 'N3'].every(id => by(id) && !by(id).deleted && !by(id).archived), 'rows without a job are untouched', r1);
  ok(by('S3') && !by('S3').deleted && !by('S3').archived, 'the other job\'s row is untouched', by('S3'));
  ok(['S1', 'S2'].every(id => by(id) && by(id).deleted && by(id).archived && by(id).by && by(id).at && by(id).why), 'the job\'s 2 rows are kept, archived (deleted + archived, who / when / why) — archive, never purge', ['S1', 'S2'].map(by));
  ok(!t1.length, 'nothing is tomb-stoned (a tombstone purges the row everywhere)', t1);
  const vis = await A.ev(() => [...document.querySelectorAll('#root main *')].filter(e => e.children.length === 0 && /^(Tear-off|Dry-in)$/.test((e.textContent || '').trim()) && e.getClientRects().length).map(e => { const p = []; let x = e; for (let i = 0; i < 6 && x; i++) { p.push(x.tagName + (x.id ? '#' + x.id : '') + (x.className && typeof x.className === 'string' ? '.' + x.className.slice(0, 30) : '')); x = x.parentElement; } return p.join(' < '); }));
  ok(!vis.length, 'the job\'s rows leave the Schedule view', vis);
  ok(!!(await waitFor(A, () => (window._crm.schedule || []).some(r => r.id === 'N1'), null, 5000)), 'the page still has the other rows');
  /* the cloud copy follows (the CRM's own sync) */
  const cl = await (async () => { for (let i = 0; i < 60; i++) { const c = cget('schedule') || []; const g = id => c.find(r => r && r.id === id); if (g('S1') && g('S1').archived && g('S2') && g('S2').archived) return c; await sleep(500); } return cget('schedule') || []; })();
  const cg = id => cl.find(r => r && r.id === id);
  ok(cg('S1') && cg('S1').archived && cg('S2') && cg('S2').archived && ['N1', 'N2', 'S3'].every(id => cg(id) && !cg(id).deleted && !cg(id).archived), 'the cloud keeps every row: the job\'s 2 archived, the rest untouched', cl.map(r => r && (r.id + (r.archived ? '(arch)' : r.deleted ? '(del)' : ''))));
  /* after a reload: still off the schedule, still archived */
  await A.page().reload({ waitUntil: 'domcontentloaded' });
  await waitFor(A, () => !!window._crm && Array.isArray(window._crm.schedule) && window._crm.schedule.some(r => r.id === 'N1') && typeof window._setView === 'function', null, 60000);
  await sleep(2000); await A.ev(() => window._setView('schedule')); await sleep(2500);
  const vis2 = await A.ev(() => [...document.querySelectorAll('#root main *')].filter(e => e.children.length === 0 && /^(Tear-off|Dry-in)$/.test((e.textContent || '').trim()) && e.getClientRects().length).length);
  const r2 = await rows();
  ok(!vis2 && r2.filter(r => r.pid === 'P1').every(r => r.archived) && ['N1', 'N2', 'N3', 'S3'].every(id => r2.some(r => r.id === id && !r.archived)), 'after a reload: the job\'s rows stay archived and off the schedule; the rest are there', { vis2, r2 });
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3));
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
finally { try { await A.b.close(); } catch (e) {} }
console.log('\nSCHEDDEL ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
