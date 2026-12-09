// test_OWNRULES.mjs <build-dir> — patch OWNRULES (the owner's decisions of 12/9) in the CRM. Made-up people (by title) and jobs only;
// nothing leaves this computer (offline harness, Chromium). Also runs test_OWNRULES_fn.mjs's node checks first.
//   A. change orders: an Owner's "waiting on me" never holds one (unless he is that job's PM, or an old one at the admin step — the
//      office has those); a change order with no PM reads "Waiting on: the office (no PM on this job)"; Owners still see them all;
//      the office has the no-PM one; ✨ New change order says the PM approves
//   B. the office assigns a lead → ONE in-app notice for the Owners "Office assigned <lead> to <name> (<title>)" (no text, no e-mail,
//      no popup), done once seen; an Owner's own assignment → none; window._gcAssignNudge; the Friday lines
//   C. margins (the office's computer, which sees the books): standard 20 % · insurance 30 % · a job's expected 18 % (17 % alerts, 19 %
//      does not) · no contract / no costs skipped · ONE To-Do per job for the PM and the office, never an Owner · again only after a
//      further 5 points · recovers · DEPTH2's own 20 % margin To-Do is gone · Needs an Owner
//   D. the desktop job page (an Owner): the card under the money tiles — the margin badge, "Expected margin %" saved on the job → the
//      alert follows; the PM of another job may not set it
//   E. the PM: Costs to confirm on his job (the office's matches / the CRM's filing): ✓ Right job (gone, saved in the cloud) · Not mine
//      needs a note → a To-Do for the office
//   F. no dialogs, no page errors, no sideways scroll on the job card
import { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } from '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
import { execFileSync } from 'child_process';
import path from 'path';
const build = process.argv[2] || '.';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
try { const o = execFileSync('node', [path.join(path.dirname(new URL(import.meta.url).pathname), 'test_OWNRULES_fn.mjs'), path.resolve(build)], { encoding: 'utf8' }); const m = /(\d+)\/(\d+) passed/.exec(o); ok('node: the rules and the server (' + (m ? m[0] : '?') + ')', m && m[1] === m[2], o.split('\n').filter(l => /FAIL/.test(l))); }
catch (e) { ok('node: the rules and the server', false, String(e.stdout || e.message).split('\n').filter(l => /FAIL/.test(l))); }

const OWA = 'owner-a@grayco-cs.com', OWB = 'owner-b@grayco-cs.com', PMA = 'pm-a@grayco-cs.com', PMB = 'pm-b@grayco-cs.com', OFF = 'office@grayco-cs.com';
ACCOUNTS[OWA] = { pw: 'Correct-Horse-7', id: 'u-owa', name: 'Owner Alpha', role: 'admin' };
ACCOUNTS[OWB] = { pw: 'Correct-Horse-8', id: 'u-owb', name: 'Owner Beta', role: 'admin' };
ACCOUNTS[PMA] = { pw: 'Correct-Horse-9', id: 'u-pma', name: 'Demo PM', role: 'staff' };
ACCOUNTS[PMB] = { pw: 'Correct-Horse-6', id: 'u-pmb', name: 'Second PM', role: 'staff' };
resetCloud();
const now = Date.now(), at = new Date(now - 3 * 864e5).toISOString(), d0 = new Date(now - 2 * 864e5).toISOString().slice(0, 10);
cset('users', [{ id: 'u1', name: 'Owner Alpha', email: OWA, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Owner Beta', email: OWB, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFF, role: 'Office', active: true },
  { id: 'u4', name: 'Demo PM', email: PMA, role: 'Project Manager', title: 'Project Manager', active: true },
  { id: 'u5', name: 'Second PM', email: PMB, role: 'Project Manager', title: 'Project Manager', active: true }]);
const J = (id, name, pm, contract, x) => Object.assign({ id, name, client: name + ' Client', pm, status: 'active', contract, address: '12 Test Cove, Memphis, TN', companyId: 'construction', startDate: '2026-12-01', createdAt: at, updatedAt: at }, x || {});
cset('projects', [J('PK', 'Testcove Kitchen', 'Demo PM', 40000), J('PI', 'Testcove Water Loss', 'Demo PM', 20000, { isInsurance: true, claimNumber: 'CLM-TEST-1', jobType: 'Insurance' }),
  J('PC', 'Testcove Warehouse', 'Second PM', 100000, { expectedMargin: 18, jobType: 'Commercial' }), J('PD', 'Testcove Office Fitout', 'Second PM', 100000, { expectedMargin: 18, jobType: 'Commercial' }),
  J('PN', 'Testcove No Contract', 'Demo PM', 0), J('PZ', 'Testcove No Costs', 'Demo PM', 30000), J('PO', 'Testcove Owner Job', 'Owner Alpha', 10000), J('PG', 'Testcove Good Job', 'Demo PM', 50000)]);
const E = (id, pid, amt, x) => Object.assign({ id, pid, type: 'expense', vendor: 'Test Supply ' + id, desc: 'Materials ' + id, amt, category: 'Materials', status: 'approved', date: d0, createdAt: at }, x || {});
cset('expenses', [E('E1', 'PK', 32500), E('E2', 'PI', 15000), E('E3', 'PC', 83000), E('E4', 'PD', 81000), E('E5', 'PN', 5000), E('E6', 'PO', 9500), E('E7', 'PG', 10000),
  E('EM1', 'PK', 1200, { vendor: 'Testcove Lumber', _matchConfirmed: true, matchedBy: 'Office Demo', matchedAt: new Date(now - 864e5).toISOString(), pidManual: true }),
  E('EM2', 'PK', 300, { vendor: 'Testcove Hardware', autoFiledByPo: 'T501', autoLinked: true, postedAt: new Date(now - 864e5).toISOString() })]);
cset('gc_office_tasks', []);
cset('leads', [{ id: 'L1', name: 'Testcove Siding Lead', stage: 'New Lead', createdAt: at, address: '4 Test Cove' }, { id: 'L2', name: 'Testcove Fence Lead', stage: 'New Lead', createdAt: at }]);
const QI = (id, kind, pid, pm, pmEmail, steps, x) => Object.assign({ id, kind, title: '📝 Change order to sign — ' + pid, jobId: pid, jobName: pid, pm: pm || '', pmEmail: pmEmail || '', channel: 'email', to: 'cust@example.test', subject: 'Please sign',
  html: '<p>x</p>', text: 'x', attachments: [], steps, step: steps[0], approvals: [], status: 'waiting', createdAt: at, updatedAt: at, meta: {} }, x || {});
cset('gc_approval_queue', [QI('C1', 'sign_change_order', 'PK', 'Demo PM', PMA, ['pm']), QI('C2', 'sign_change_order', 'PN', '', '', ['office']), QI('C3', 'sign_change_order', 'PO', 'Owner Alpha', OWA, ['pm']),
  QI('C4', 'sign_change_order', 'PZ', '', '', ['admin'], { title: 'old change order at the admin step' }), QI('X1', 'sign_contract', 'PN', '', '', ['admin'], { title: '✍️ Contract to sign — no PM' })]);
const tasks = () => { let v = cget('gc_office_tasks'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v : []; };
const own = () => tasks().filter(t => t.ownMargin), byId = id => tasks().filter(t => t.id === id);
const ready = c => waitFor(c, () => (window._crm && window._crm.projects || []).length >= 8 && (window._crm.users || []).length >= 5 && (window._crm.expenses || []).length >= 9 && !!window._gcOwnRules && !!window._gcCustApprovals && typeof window._gcxPatchJob === 'function', null, 180000);
const mineIds = c => c.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} return new Promise(r => setTimeout(() => r(window._gcCustApprovals().mine.map(x => x.id).sort()), 2500)); });
const card = c => c.ev(() => { const x = document.getElementById('gcn-card'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });

/* ═══ the office ═══ */
const F = await computer('office', { build });
await signIn(F, OFF, 15000); await ready(F); await sleep(5000);
ok('the office computer is ready (_gcOwnRules, the rules core)', await F.ev(() => !!window._gcOwnRules && !!window._gcOwnRulesCore && typeof window._gcAssignNudge === 'function'));
let m = await mineIds(F);
ok('A. the office: the no-PM change order and the old admin-step one wait on her', m.includes('C2') && m.includes('C4'), m);

/* C. margins */
const cloudWait = async (f, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = f(); if (v) return v; await sleep(500); } return f(); };
let sw = await F.ev(() => window._gcOwnRules.sweep());
await cloudWait(() => ['PK', 'PI', 'PC', 'PO'].every(p => byId('OWNM_' + p).length), 30000); await sleep(1000);
const mk = id => byId('OWNM_' + id)[0];
ok('C. the office\'s computer checks the open jobs', sw && sw.checked >= 6, sw);
let k = mk('PK'), ins = mk('PI'), pc = mk('PC');
ok('standard job at 15 % → ONE To-Do "Margin alert: Testcove Kitchen — 15% actual, under the 20% line" for the PM and the office', k && /^Margin alert: Testcove Kitchen — 1[45](\.\d)?% (actual|projected), under the 20% line$/.test(k.label) && k.assignees[0] === PMA && k.assignees.includes(OFF) && k.kind === 'given' && !k.done, k);
ok('insurance job at 25 % → alert under the 30 % insurance line', ins && /under the 30% insurance line/.test(ins.label) && ins.linePct === 30, ins);
ok('commercial, expected 18 %, at 17 % → alert under its expected 18 %', pc && /under its expected 18%/.test(pc.label) && pc.assignees[0] === PMB, pc);
ok('commercial, expected 18 %, at 19 % → no alert (under 20 % but over its own number)', !mk('PD'));
ok('no contract / no costs / a healthy job → skipped', !mk('PN') && !mk('PZ') && !mk('PG'), own().map(t => t.id));
const po = mk('PO');
ok('an Owner who is the PM: the alert goes to the office, never to an Owner', po && !po.assignees.some(a => a === OWA || a === OWB) && po.assignees.includes(OFF), po);
ok('no margin To-Do names an Owner', own().every(t => !t.assignees.some(a => a === OWA || a === OWB)), own().map(t => [t.id, t.assignees]));
const dp2 = await F.ev(() => (window._gcTodoExt || []).flatMap(f => { try { return f() || []; } catch (e) { return []; } }).filter(x => /^dp2:jc:/.test(x.key || '') && /margin/.test(x.key || '')).map(x => x.key));
ok('patch DEPTH2\'s own "projected margin under the 20 % target" To-Do is gone (the job\'s own line now)', dp2.length === 0, dp2);
sw = await F.ev(() => window._gcOwnRules.sweep()); await sleep(1500);
ok('checking again: nothing new (no second alert)', own().length === 4 && sw && !sw.alert && !sw.realert, { sw, n: own().length });
/* a further 2 points: nothing; a further 5: again */
const addExp = async (id, pid, amt) => { await F.ev(a => { const set = window.__GC_RAW_SETTERS__ && window.__GC_RAW_SETTERS__._setExpenses; const e = { id: a.id, pid: a.pid, type: 'expense', vendor: 'Test Supply ' + a.id, desc: 'x', amt: a.amt, category: 'Materials', status: 'approved', date: new Date().toISOString().slice(0, 10) };
  if (set) set(p => (p || []).concat([e])); else window._crm.expenses = window._crm.expenses.concat([e]); }, { id, pid, amt }); await sleep(1500); };
const k0 = mk('PK'), seen0 = await F.ev(() => { const l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); const t = l.find(x => x.id === 'OWNM_PK'); t.seenAt = new Date().toISOString(); localStorage.setItem('gc_office_tasks', JSON.stringify(l)); window._gcOfficeTasksPush(); return t.alertPct; });
await addExp('EX1', 'PK', 800); await F.ev(() => window._gcOwnRules.sweep()); await sleep(2500);
let k1 = mk('PK');
ok('a further 2 points → no new alert', k1 && k1.alertPct === seen0 && !!k1.seenAt, { k0, k1 });
await addExp('EX2', 'PK', 1600); await F.ev(() => window._gcOwnRules.sweep()); await sleep(2500);
k1 = mk('PK');
ok('5 points below the last alert → alerted again (the card shows again)', k1 && k1.alertPct <= seen0 - 5 && !k1.seenAt && !k1.done, { seen0, k1 });
/* recovery: the contract grows (an approved change order is in the CRM's own number) */
await F.ev(() => window._gcxPatchJob('PG', { contract: 50000 }, 'test'));
await F.ev(() => window._gcxPatchJob('PK', { contract: 60000 }, 'test')); await sleep(1500);
await F.ev(() => window._gcOwnRules.sweep()); await sleep(2500);
k1 = mk('PK');
ok('the margin recovers → the To-Do completes itself', k1 && k1.done && k1.recovered && /margin back to/.test(k1.autoDone || ''), k1);
await F.ev(() => window._gcxPatchJob('PK', { contract: 40000 }, 'test')); await sleep(1500);
await F.ev(() => window._gcOwnRules.sweep()); await sleep(2500);
k1 = mk('PK');
ok('…and drops again → a new alert', k1 && !k1.done && !k1.recovered, k1);
const fr = await F.ev(() => window._gcOwnRules.needsOwner().map(x => x.pid));
ok('Needs an Owner (the Friday update): the jobs with an open margin alert', ['PK', 'PI', 'PC', 'PO'].every(p => fr.includes(p)) && !fr.includes('PD'), fr);

/* B. the office assigns a lead */
await F.ev(() => window.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: 'L1', to: 'Demo PM' } }))); await sleep(3000);
let nu = tasks().filter(t => t.asgNudge);
ok('B. the office assigns a lead → ONE notice for the Owners: "Office assigned Testcove Siding Lead to Demo PM (Project Manager)"', nu.length === 1 && nu[0].label === 'Office assigned Testcove Siding Lead to Demo PM (Project Manager)' && nu[0].assignees.slice().sort().join() === [OWA, OWB].sort().join() && nu[0].linkLead === 'L1', nu);
await F.ev(() => window.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: 'L1', to: 'Demo PM' } }))); await sleep(2000);
ok('the same assignment again → still one', tasks().filter(t => t.asgNudge).length === 1);
const hk = await F.ev(() => !!window._gcAssignNudge({ id: 'L2', name: 'Testcove Fence Lead' }, '', 'Second PM')); await sleep(2500);
ok('window._gcAssignNudge(lead, by, to) — the hook another assign path calls', hk && tasks().some(t => t.asgNudge && t.label === 'Office assigned Testcove Fence Lead to Second PM (Project Manager)'), tasks().filter(t => t.asgNudge).map(t => t.label));
const frd = await F.ev(() => window._gcOwnRules.friday().assigned.map(x => x.text));
ok('the Friday update\'s line: the week\'s "Office assigned …"', frd.length === 2 && /Office assigned Testcove Siding Lead/.test(frd.join('|')), frd);

/* A. ✨ New change order: the PM approves */
const th = await F.ev(() => { try { window.gcAddCO.open('PK', 'Testcove Kitchen', 'T501', 'Client', 'Demo PM'); } catch (e) { return 'no form: ' + e.message; } const a = document.getElementById('gc-co-amt'); if (!a) return 'no amount'; a.value = '4000'; window.gcAddCO.updateThreshold(); const t = (document.getElementById('gc-co-thresh') || {}).textContent || ''; try { window.gcAddCO.close(); } catch (e) {} return t; });
ok('✨ New change order: "Over $2,500: approved by the job\'s PM (the office when the job has no PM)" — no "owner approval"', /approved by the job's PM \(the office when the job has no PM\)/.test(th) && !/owner approval/i.test(th), th);
ok('the office: no dialogs, no page errors', !F.dialogs.length && !F.errs.filter(e => !/ResizeObserver/.test(e)).length, { d: F.dialogs, e: F.errs });

/* ═══ an Owner ═══ */
const O = await computer('owner', { build });
await signIn(O, OWA, 15000); await ready(O); await sleep(5000);
m = await mineIds(O);
ok('A. the Owner\'s "waiting on me": his own job\'s change order and the contract — no other change order', m.includes('C3') && m.includes('X1') && !m.includes('C1') && !m.includes('C2') && !m.includes('C4'), m);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
await waitFor(O, () => { const b = [...document.querySelectorAll('button,[role=tab],a,span,div')].find(x => /^\d+\s*All$/.test((x.innerText || '').trim()) && x.children.length <= 2); if (b) { b.click(); return true; } return null; }, null, 30000);
const rows = await waitFor(O, () => { const g = k => { const r = document.querySelector('.apx-row[data-k="ap2:' + k + '"]'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }; const o = { c1: g('C1'), c2: g('C2') }; return o.c1 && o.c2 ? o : null; }, null, 40000);
ok('the Owner still sees them all on ✅ Approvals; the no-PM one "Waits on: the office (no PM on this job)" (not "escalated")', rows && /the office \(no PM on this job\)/.test(rows.c2) && !/escalated/i.test(rows.c2) && /Demo PM/.test(rows.c1), rows);
/* B. the notice */
await waitFor(O, () => /ASGNUDGE_L1/.test(localStorage.getItem('gc_office_tasks') || ''), null, 80000); await sleep(2500);
let cd = await waitFor(O, () => { const x = document.getElementById('gcn-card'); return x && /Office assigned/.test(x.innerText) ? x.innerText.replace(/\s+/g, ' ') : null; }, null, 20000);
ok('the Owner: the in-app notice "Office assigned … to … (Project Manager)" (no text, no e-mail)', cd && /Office assigned Testcove (Siding|Fence) Lead to (Demo|Second) PM \(Project Manager\)/.test(cd), cd);
ok('…and no margin To-Do on the Owner\'s screen', !/Margin alert/.test(cd || '') && !(await O.ev(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').some(t => t.ownMargin && t.assignees.includes('owner-a@grayco-cs.com')))));
for (let i = 0; i < 3; i++) { await O.ev(() => { const b = document.querySelector('#gcn-card [data-gcn-seen]'); if (b) b.click(); }); await sleep(600); }
for (let i = 0; i < 12 && !(tasks().filter(t => t.asgNudge).length && tasks().filter(t => t.asgNudge).every(t => t.done)); i++) { await O.ev(() => window._gcOwnRules.fyiSweep()); await sleep(3000); }
ok('✓ Got it → the notice is done (for their information only)', tasks().filter(t => t.asgNudge).every(t => t.done && t.autoDone === 'seen'), tasks().filter(t => t.asgNudge).map(t => [t.id, t.done, t.seenAt]));
await O.ev(() => window.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: 'L2', to: 'Demo PM' } }))); await sleep(2500);
ok('an Owner\'s own assignment → no notice to the Owners', !tasks().some(t => t.asgNudge && /to Demo PM/.test(t.label) && t.leadId === 'L2'), tasks().filter(t => t.asgNudge).map(t => t.label));

/* D. the job page */
await O.ev(() => { window._setView('projects'); }); await sleep(800);
await O.ev(() => window._navToJob('PC'));
let jc = await waitFor(O, () => { const x = document.getElementById('gc-ownrules-job'); return x && x.getAttribute('data-pid') === 'PC' ? { t: x.innerText.replace(/\s+/g, ' '), badge: (x.querySelector('[data-or-badge]') || {}).getAttribute ? x.querySelector('[data-or-badge]').getAttribute('data-or-badge') : '', inp: !!x.querySelector('#or-exp'), val: (x.querySelector('#or-exp') || {}).value, tile: [...document.querySelectorAll('[data-gc-tile-hint]')].some(h => h.textContent === 'expected margin ↓') } : null; }, null, 40000);
ok('D. the Owner\'s job page: under the money tiles, the badge "⚠ Margin 17% … under its expected 18%" and "Expected margin %" (18)', jc && jc.badge === 'under' && /Margin 17% (actual|projected) — under its expected 18%/.test(jc.t) && jc.inp && jc.val === '18' && jc.tile, jc);
await sleep(9000);
const tc = await O.ev(() => { const c = l => [...document.querySelectorAll('[data-gc-tile-hint]')].filter(h => h.parentElement && h.parentElement.firstElementChild && h.parentElement.firstElementChild.textContent === l).length; const all = [...document.querySelectorAll('div')].filter(d => d.children.length >= 2 && /^Expected margin$/i.test((d.firstElementChild || {}).textContent || '')).length; return { em: c('Expected margin'), all }; });
ok('TILEDUP: after 9 s on the job page there is ONE "Expected margin" tile (no repeating tiles)', tc && tc.em === 1 && tc.all <= 1, tc);
await O.ev(() => { const i = document.getElementById('or-exp'); i.value = '15'; document.querySelector('#gc-ownrules-job [data-or-a="exp"]').click(); });
const pc2 = await waitFor(O, () => { const p = window._crm.projects.find(x => x.id === 'PC'); return p && p.expectedMargin === 15 ? p.expectedMargin : null; }, null, 15000);
ok('Save → the job\'s expected margin is 15 % (on the job)', pc2 === 15, pc2);
await cloudWait(() => ((cget('projects') || []).find(p => p.id === 'PC') || {}).expectedMargin === 15, 30000); await O.ev(() => window._gcOwnRules.sweep());
await cloudWait(() => mk('PC') && mk('PC').done, 30000);
const cpc = (cget('projects') || []).find(p => p.id === 'PC');
ok('…saved to the cloud, and the alert follows (17 % is over 15 % → done)', cpc && cpc.expectedMargin === 15 && mk('PC') && mk('PC').done && mk('PC').recovered, { cpc: cpc && cpc.expectedMargin, t: mk('PC') });
jc = await waitFor(O, () => { const x = document.getElementById('gc-ownrules-job'); const b = x && x.querySelector('[data-or-badge]'); return b && b.getAttribute('data-or-badge') === 'ok' ? x.innerText.replace(/\s+/g, ' ') : null; }, null, 15000);
ok('…the badge turns OK', !!jc, jc);
ok('the Owner: no dialogs, no page errors', !O.dialogs.length && !O.errs.filter(e => !/ResizeObserver/.test(e)).length, { d: O.dialogs, e: O.errs });
await O.close();

/* ═══ the PM ═══ */
const P = await computer('pm', { build });
await signIn(P, PMA, 15000); await ready(P); await sleep(5000);
for (let i = 0; i < 3; i++) { try { await P.ev(() => 1); if (await ready(P)) break; } catch (e) { /* a reload (the app updating itself) — wait it out */ } await sleep(5000); }
ok('a PM may set the expected margin on his own job, not on another PM\'s', await P.ev(() => window._gcOwnRules.canSetExpected('PK') && !window._gcOwnRules.canSetExpected('PC')));
let cs = await P.ev(() => window._gcOwnRules.costs('PK').map(c => ({ key: c.key, how: c.how, kind: c.kind })));
ok('E. Costs to confirm on his job: the office\'s match and the CRM\'s PO filing (not the plain costs)', cs.length === 2 && cs.some(c => c.key === 'expenses:EM1' && /office matched it/.test(c.how)) && cs.some(c => c.key === 'expenses:EM2' && /CRM filed it/.test(c.how)), cs);
await P.ev(() => window._navToJob('PK'));
let pj = await waitFor(P, () => { const x = document.getElementById('gc-ownrules-job'); return x && x.getAttribute('data-pid') === 'PK' && x.querySelector('[data-or-key="expenses:EM1"]') ? { t: x.innerText.replace(/\s+/g, ' '), w: document.documentElement.scrollWidth <= window.innerWidth + 1 } : null; }, null, 40000);
ok('…on his job page: "Costs to confirm (2)" with ✓ Right job / Not mine', pj && /Costs to confirm \(2\)/.test(pj.t) && /✓ Right job/.test(pj.t) && /Not mine/.test(pj.t) && pj.w, pj);
await P.ev(() => document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM1"] [data-or-a="ok"]').click());
await waitFor(P, () => !document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM1"]'), null, 15000);
const cc = await cloudWait(() => { const v = cget('gc_cost_confirm'); return v && v.items && v.items['expenses:EM1'] ? v : null; }, 20000);
ok('✓ Right job → off his list, saved in the cloud (gc_cost_confirm)', cc && cc.items && cc.items['expenses:EM1'] && cc.items['expenses:EM1'].ok === 'right' && cc.items['expenses:EM1'].by === 'Demo PM', cc);
await P.ev(() => document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"] [data-or-a="no"]').click()); await sleep(800);
await P.ev(() => document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"] [data-or-a="send"]').click()); await sleep(800);
const needs = await P.ev(() => { const n = document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"] [data-or-note]'); return n ? n.placeholder : ''; });
ok('Not mine without a note → asks for one (inline, no popup)', /short note for the office/.test(needs), needs);
await P.ev(() => { const n = document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"] [data-or-note]'); n.value = 'That hardware is for the porch job'; document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"] [data-or-a="send"]').click(); });
await waitFor(P, () => !document.querySelector('#gc-ownrules-job [data-or-key="expenses:EM2"]'), null, 15000);
const ct = (await cloudWait(() => { const l = tasks().filter(t => t.costConfirm); return l.length ? l : null; }, 20000)) || [];
ok('Not mine + note → a To-Do for the office "PM says not their job: … — That hardware is for the porch job"', ct.length === 1 && /^PM says not their job: Testcove Hardware \$300 on Testcove Kitchen — That hardware is for the porch job$/.test(ct[0].label) && ct[0].assignees.includes(OFF) && !ct[0].assignees.some(a => a === OWA || a === OWB), ct);
ok('the PM: no dialogs, no page errors', !P.dialogs.length && !P.errs.filter(e => !/ResizeObserver/.test(e)).length, { d: P.dialogs, e: P.errs });
await P.close(); await F.close();

console.log(`\n${R.filter(Boolean).length}/${R.length} passed`);
process.exit(R.every(Boolean) ? 0 : 1);
