// test_PMONLYMINE.mjs <repo> [shots-dir] — patch PMOWNWORK (owner 12/22: a PM "is seeing leads and projects that aren't his"; "PMs get leads only
// from admin or office"). Does what the PM did: signs in, looks at Projects, Schedule, Messages, search, ◈ Leads and the phone. Made-up data.
//   J. jobs: his own only — not another PM's, not one with no PM; search the same. He can still post on another job when he picks it.
//   L. leads (he also holds the Senior Roofing and Insurance PM seats): the one an admin gave him, his own, and one he is already working; not
//      another PM's roofing lead, not one an automation put on him, not one that added him as the second person, not an unclaimed one.
//   A. an APM: every job (owner 12/21), his own leads only.   O. an admin: everything.
import path from 'path'; import fs from 'fs'; import os from 'os'; import { pathToFileURL, fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const E = { admin: 'oowner@example.com', pm: 'ppm@example.com', apm: 'aapm@example.com' };
H.ACCOUNTS[E.admin] = { id: 'u-o', name: 'Olive Owner', role: 'admin' }; H.ACCOUNTS[E.pm] = { id: 'u-pm', name: 'Pat Pm', role: 'staff' }; H.ACCOUNTS[E.apm] = { id: 'u-apm', name: 'Amy Apm', role: 'staff' };
const at = new Date(Date.now() - 864e5).toISOString(), day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const J = (id, name, pm) => ({ id, name, client: name + ' LLC', type: 'Residential', status: 'active', contractStatus: 'signed', pm, autoPO: 'Z' + id.slice(-1) + '01', address: id.slice(-1) + ' Demo St, Memphis, TN', createdAt: at, updatedAt: at });
const L = (id, name, o) => Object.assign({ id, client: name, name: name + ' roof repair', leadKind: 'Residential', service: 'roof repair', type: 'Roofing', stage: 'New Lead', status: 'new', phone: '9015550100', createdAt: at, updatedAt: at }, o);
const ME = { pm: 'Pat Pm', pmEmail: E.pm }, Q = { pm: 'Quinn Pm', pmEmail: 'qpm@example.com' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: E.admin, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Pm', email: E.pm, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Quinn Pm', email: 'qpm@example.com', role: 'Project Manager', active: true }, { id: 'u4', name: 'Amy Apm', email: E.apm, role: 'Assistant Project Manager', active: true }]);
H.cset('gc_team_settings', { leadRoles: { roofing: { name: 'Pat Pm', email: E.pm }, insurance: { name: 'Pat Pm', email: E.pm } } });
H.cset('projects', [J('PRJOM1', 'Mine Alder', 'Pat Pm'), J('PRJOM2', 'Notmine Birch', 'Quinn Pm'), J('PRJOM3', 'Nobody Cedar', '')]);
H.cset('schedule', [{ id: 'S1', pid: 'PRJOM1', title: 'Alder crew', date: day }, { id: 'S2', pid: 'PRJOM2', title: 'Birch crew', date: day }, { id: 'S3', pid: 'PRJOM3', title: 'Cedar crew', date: day }]);
H.cset('leads', [
  L('LM_ADMIN', 'Given Gray', Object.assign({ assignedBy: 'Olive Owner', assignedAt: at, pmAssign: { email: E.pm, name: 'Pat Pm', by: 'Olive Owner', byEmail: E.admin, role: 'admin', at } }, ME)),
  L('LM_OWN', 'Ownlead Olmo', Object.assign({ createdByPm: 'Pat Pm', assignedBy: 'Pat Pm' }, ME)),
  L('LM_WORKED', 'Working Wynn', Object.assign({ assignedBy: 'Auto · Senior Roofing PM', autoAssignedAt: at, activity: [{ id: 'a1', type: 'call', at, by: 'Pat Pm', text: 'called' }] }, ME)),
  L('LX_AUTO', 'Autogiven Abel', Object.assign({ assignedBy: 'Auto · Senior Roofing PM', autoAssignedAt: at, hold: { state: 'auto', doneBy: 'auto', name: 'Pat Pm' } }, ME)),
  L('LX_OTHER', 'Quinnlead Quill', Object.assign({ assignedBy: 'Olive Owner' }, Q)),
  L('LX_INS', 'Claimlead Cole', Object.assign({ leadKind: 'Insurance claim', service: 'insurance claim', type: 'Insurance', assignedBy: 'Olive Owner' }, Q)),
  L('LX_CO', 'Second Sato', Object.assign({ leadKind: 'Commercial', name: 'Commercial roofing bid Sato', bidRole: 'prime', gc: 'Demo GC', bidDue: day, assignedBy: 'Olive Owner', coAssignees: [{ name: 'Pat Pm', email: E.pm, role: 'roofing', label: 'Senior Roofing PM', at }] }, Q)),
  L('LX_NONE', 'Nobody Nunn', {})]);
['vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders', 'estimates'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true })); H.onFn('bid-inbox', () => ({ ok: true, items: [{ id: 'LI-u', leadId: 'LX_NONE', name: 'Nobody Nunn' }], canTake: true, takers: [] }));
const OPEN = [];
async function boot(k, mobile){
  const c = await H.computer(k + (mobile ? 'm' : ''), { build: BUILD, mobile: !!mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, E[k], 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 3 && (window._crm.leads || []).length >= 8 && window._gcRP && window._gcRP.role() && window._gcLeadScope && window._gcMyScope && window._gcProjViewer && (window._gcProjViewer() || {}).name), null, 90000);
  await H.sleep(3500); return c;
}
const look = c => c.ev(() => { const P = window._crm.projects; return { jobs: window._gcProjScope(P).map(p => p.id).sort(), my: window._gcMyProjects().map(p => p.id).sort(),
  sched: window._gcSchedVisible((window._crm.schedule || []).filter(r => /^S\d$/.test(r.id))).map(r => r.id).sort(), leads: window._gcLeadScope.visible().filter(x => /^L[MX]_/.test(x)).sort(),
  search: ['alder', 'birch', 'cedar'].filter(q => (window._gcMasterSearch.search(q) || []).some(h => h.type === 'project')) }; });
const text = async (c, v) => { await c.ev(x => window._setView(x), v); await H.sleep(3500); return c.ev(() => document.body.innerText); };
const has = (t, l) => l.filter(x => t.toLowerCase().includes(x.toLowerCase()));
const shot = async (c, f) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); try { await c.page().screenshot({ path: path.join(SHOTS, f) }); } catch (e) {} } };
const MYL = ['LM_ADMIN', 'LM_OWN', 'LM_WORKED'], NOTJ = ['Notmine Birch', 'Nobody Cedar'], NOTL = ['Autogiven Abel', 'Quinnlead Quill', 'Claimlead Cole', 'Second Sato', 'Nobody Nunn'];
try {
  let c = await boot('pm'), v = await look(c);
  ok('J1 Projects: his job only', eq(v.jobs, ['PRJOM1']) && eq(v.my, ['PRJOM1']), v); ok('J2 Schedule: his job only', eq(v.sched, ['S1']), v.sched); ok('J3 search: his job only', eq(v.search, ['alder']), v.search);
  ok('L1 Leads: given by an admin, his own, and the one he is working — nothing else', eq(v.leads, MYL), v.leads);
  let t = await text(c, 'projects'); ok('J4 on the Projects screen', has(t, ['Mine Alder']).length === 1 && !has(t, NOTJ).length, has(t, NOTJ)); await shot(c, 'pm-projects.png');
  t = await text(c, 'schedule'); ok('J5 on the Schedule screen', !has(t, NOTJ.concat(['Birch crew', 'Cedar crew'])).length, has(t, NOTJ));
  t = await text(c, 'messages'); ok('J6 on the Messages screen', !has(t, NOTJ).length, has(t, NOTJ));
  t = await text(c, 'dashboard'); ok('J7 on his home screen: no other job, no other lead', !has(t, NOTJ.concat(NOTL)).length, has(t, NOTJ.concat(NOTL)));
  t = await text(c, 'leads'); await H.sleep(1500); const un = await c.ev(() => !!document.getElementById('gclq-bar'));
  ok('L2 on the Leads screen: his leads, no one else\'s', has(t, ['Given Gray']).length === 1 && !has(t, NOTL).length, has(t, NOTL)); ok('L3 no 🙋 Unclaimed leads button', !un); await shot(c, 'pm-leads.png');
  /* still able to post on any job (owner 12/21) */
  t = await text(c, 'projects'); ok('J8 no "Post on another job" button on the Projects screen (owner 12/22: it is in the 💎)', !/Post on another job/.test(t));
  const hub = '#gc-dm-shortcuts [data-label="Post on another job"], #gc-dm-shortcuts #gc-dm-postother';
  await c.ev(() => { const el = [...document.querySelectorAll('button,div,a')].find(x => x.getClientRects().length && x.textContent.trim() === '💎'); if (el) el.click(); else document.getElementById('gc-hub-btn').click(); }); await H.sleep(1500);
  const b = await c.ev(h => !!document.querySelector(h), hub); ok('J8b it is in the 💎 menu, under Shortcuts', b); await shot(c, 'pm-diamond.png');
  if (b) {
    await c.page().click(hub); await c.page().fill('#gc-postother [data-po-q]', 'birch'); await H.sleep(300); await shot(c, 'pm-postother.png');
    await c.page().click('#gc-postother [data-po-id="PRJOM2"]'); await H.sleep(5000);
    ok('J9 the picked job opens', (await c.ev(() => document.body.innerText)).includes('Notmine Birch'));
    await c.ev(() => { window._setProjectDocs(d => [...(d || []), { id: 'PH1', pid: 'PRJOM2', name: 'site.jpg', type: 'photo', kind: 'photo', by: 'Pat Pm', at: new Date().toISOString() }]); }); await H.sleep(2000);
    await c.ev(() => { window._gcxPatchJob('PRJOM2', { notes: 'note from Pat' }, 'test'); });
    let done = false; for (let i = 0; i < 80 && !done; i++) { await H.sleep(500); done = (H.cget('projectDocs') || []).some(x => x.id === 'PH1') && (H.cget('projects') || []).some(p => p.id === 'PRJOM2' && /note from Pat/.test(p.notes || '')); }
    ok('J10 his photo and note on it are saved', done, done ? 0 : { docs: (H.cget('projectDocs') || []).map(x => x.id), notes: (H.cget('projects') || []).map(p => [p.id, p.notes || '']), local: await c.ev(() => [typeof window._gcxPatchJob, (window._gcProjectDocs || []).map(x => x.id), window._crm.projects.map(p => [p.id, p.notes || ''])]) });
    v = await look(c); ok('J11 it does not join his lists', eq(v.jobs, ['PRJOM1']) && eq(v.sched, ['S1']), v);
  }
  await c.close(); c = await boot('pm', true); v = await look(c);
  t = await c.ev(() => document.body.innerText); ok('P1 on the phone: no other job or lead on the first screen', !has(t, NOTJ.concat(NOTL)).length, has(t, NOTJ.concat(NOTL)));
  await c.ev(() => window._gcJobPicker && window._gcJobPicker()); await H.sleep(1500); t = await c.ev(() => (document.getElementById('_gcJobPick') || document.body).innerText);
  ok('P2 the phone job list: his job only', eq(v.jobs, ['PRJOM1']) && !has(t, NOTJ).length, { v: v.jobs, h: has(t, NOTJ) }); await shot(c, 'pm-phone.png');
  await c.ev(() => { const m = document.getElementById('_gcFieldHubBtn') || [...document.querySelectorAll('#gc-fh-tabs button')].find(x => /Menu/.test(x.textContent)); if (m) m.click(); }); await H.sleep(1500);
  if (!(await c.ev(() => !!document.querySelector('.gc-pf')))) await c.ev(() => window._gcPhoneField.open());
  await H.sleep(800); ok('P3 the phone 💎 Menu has it; the top bar does not', await c.ev(() => !!document.querySelector('.gc-pf [data-pf="postother"]') && !document.getElementById('gc-postother-phone'))); await shot(c, 'pm-phone-diamond.png');
  await c.page().click('.gc-pf [data-pf="postother"]'); await H.sleep(800); ok('P4 it opens the job finder', await c.ev(() => !!document.querySelector('#gc-postother [data-po-q]')));
  await c.close(); c = await boot('apm'); v = await look(c);
  ok('A1 an APM: every job', eq(v.jobs, ['PRJOM1', 'PRJOM2', 'PRJOM3']), v.jobs); ok('A2 an APM: no lead that is not his', eq(v.leads, []), v.leads);
  await c.close(); c = await boot('admin'); v = await look(c);
  ok('O1 an admin: every job and every lead (the automatic one is in 📨 Waiting for him)', v.jobs.length === 3 && v.leads.length === 7 && (await c.ev(() => window._gcLeadMake.list().some(l => l.id === 'LX_AUTO' && window._gcLeadMake.canSee(l)))), v);
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
if (fs.existsSync(path.join(BUILD, 'tools/patch_PMOWNWORK.py'))) { const f = path.join(os.tmpdir(), 'pmown' + process.pid + '.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), f); ok('the patch run again says already patched', /already patched/.test(String(execFileSync('python3', [path.join(BUILD, 'tools/patch_PMOWNWORK.py'), f])))); fs.unlinkSync(f); }
console.log('PMONLYMINE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
