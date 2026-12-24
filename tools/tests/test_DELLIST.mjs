// test_DELLIST.mjs <build-dir> — owner 12/23: "if anything is auto deleted or manually deleted like a job … it stays in CRM for a month as got deleted and we can see what
// it is, why it did it … if their info got deleted they would still see it and why and can restore". The real CRM page, made-up data, two devices (one goes offline).
//   1 · a job, a lead, a customer, an invoice, an expense and a schedule day deleted by a person + one the CRM's own clean-up took off: all in ONE list with what / when / who / why;
//   2 · admins and the office open it, a PM does not; search and the kind filter work; Restore brings a record back;
//   3 · the sync: a phone is offline while the job is deleted and brought back; it types on another job; back online nothing is lost, the job is there, what stayed deleted stays
//       deleted, and the cloud's delete lists no longer name the restored job (the customer portal and the bid site read those) while every other mark is still there.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.resolve('tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 700))); };
const by = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), AD = by('u-wesley'), PM = by('u-pm'), OF = by('u-office');
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), at = ago(5), today = new Date().toISOString().slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: 'u-wesley', name: 'Ada Admin', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }, { id: 'u-office', name: 'Olive Office', email: OF, role: 'Office', active: true }]);
H.cset('projects', [1, 2, 3].map(i => ({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo Cust ' + i, address: i + ' Demo St, Memphis TN', status: 'active', pm: 'Pat Pm', autoPO: 'D10' + i, notes: 'gate code on the box ' + i, createdAt: at, updatedAt: at })));
H.cset('leads', [1, 2].map(i => ({ id: 'L' + i, name: 'Demo Lead ' + i, client: 'Demo Lead ' + i, stage: 'New Lead', pm: 'Pat Pm', createdAt: at, updatedAt: at })));
H.cset('customers', [1, 2].map(i => ({ id: 'C' + i, name: 'Demo Cust ' + i, notes: 'side door', updatedAt: at })));
H.cset('invs', [1, 2].map(i => ({ id: 'I' + i, pid: 'P2', num: 'DEMO-' + i, client: 'Demo Cust 2', amt: 100 * i, status: 'sent', type: 'client', date: at.slice(0, 10), updatedAt: at })));
H.cset('expenses', [1, 2].map(i => ({ id: 'E' + i, pid: 'P2', vendor: 'Demo Supply ' + i, amt: 10 * i, date: at.slice(0, 10), updatedAt: at })));
H.cset('schedule', [1, 2, 3].map(i => ({ id: 'S' + i, pid: 'P2', title: 'Demo day ' + i, date: today, start: today, crew: 'Crew ' + i, updatedAt: at })));
H.cset('gc_deleted_projects', ['OLD1']); H.cset('gc_tombstones', { 'customers:OLDC': ago(40), 'projects:OLD1': ago(40) });
['vendors', 'subs', 'timesheets', 'estimates', 'projectDocs'].forEach(k => H.cset(k, []));
const kept = () => [...H.cloud.keys()].filter(k => /^gc_kept_/.test(k)).flatMap(k => H.cget(k) || []), has = (k, id) => (H.cget(k) || []).some(r => r.id === id);
const until = async (fn, ms) => { for (let i = 0; i < ms / 500; i++) { if (await fn()) return true; await H.sleep(500); } return false; };
const boot = async (n, em) => { const c = await H.computer(n, { build: B }); c.dl = 0; c.page().on('dialog', x => { c.dl++; x.dismiss(); }); await H.signIn(c, em, 60000); await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length && window._gcxDel && window._gcKeepDel && window._gcLDEL), null, 60000); await H.sleep(6000); return c; };
/* a person's delete: a real press on a button, then what that button runs */
const press = (c, list, id, label) => c.ev(([k, i, l]) => { const b = document.createElement('button'); b.textContent = l; document.body.appendChild(b); b.onclick = () => { b.remove(); window._gcxDel(k, i); }; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); }, [list, id, label || '🗑 Delete']);
const A = await boot('desk', AD), W = await boot('phone', PM);
/* ── 3a · the phone loses its signal, then types ── */
await W.ctx.setOffline(true);
await W.ev(() => { window._gcManualNow && window._gcManualNow('typed'); window._setProjects(l => l.map(x => x.id === 'P3' ? Object.assign({}, x, { supNote: 'typed with no signal', updatedAt: new Date().toISOString() }) : x)); });
/* ── 1 · deletes ── */
await A.ev(() => { window._gcDeleteProject('P1'); }); await H.waitFor(A, () => document.querySelector('#gcx-deljob [data-a=delete]'), null, 15000);
await A.page().click('#gcx-deljob [data-a=delete]');
await press(A, 'customers', 'C1'); await press(A, 'invs', 'I1', '✕'); await press(A, 'expenses', 'E1'); await press(A, 'schedule', 'S1');
await A.ev(() => window._gcLDEL.remove(['L1']));
ok('every one of them is kept whole in the cloud', await until(() => ['projects:P1', 'customers:C1', 'invs:I1', 'expenses:E1', 'schedule:S1', 'leads:L1'].every(k => kept().some(e => e.list + ':' + e.id === k && e.rec && e.by === AD && e.why)), 30000), kept().map(e => [e.list, e.id, e.why]));
await A.ev(() => { const b = document.createElement('button'); b.textContent = 'Projects'; document.body.appendChild(b); b.click(); b.remove(); }); await H.sleep(500);
await A.ev(() => { function dropDuplicates(){ window._gcTombstone('schedule', 'S3'); } dropDuplicates(); });
ok('what a clean-up took off is kept too, marked as the CRM\'s own with the reason', await until(() => kept().some(e => e.id === 'S3' && e.auto === 1 && /double/.test(e.why)), 15000), kept().filter(e => e.id === 'S3'));
ok('the job and the customer are gone from the lists', await until(() => !has('projects', 'P1') && !has('customers', 'C1'), 30000), [has('projects', 'P1'), has('customers', 'C1')]);
{ const t0 = Date.now(), gone = await until(async () => !(await A.ev(() => (window._crm.schedule || []).some(r => r && r.id === 'S3'))), 60000); ok('what the clean-up marked goes off the screen by itself', gone); console.log('  (after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)'); }
/* ── 2 · the list ── (another open computer took the customer off its own screen a moment after the person did, and wrote it down as the CRM's own) */
{ const k = 'gc_kept_auto_' + new Date().toISOString().slice(0, 7).replace('-', '_'), l = H.cget(k) || []; if (!l.some(e => e.list === 'customers' && e.id === 'C1')) H.cset(k, l.concat([{ list: 'customers', id: 'C1', at: new Date().toISOString(), by: PM, why: 'Taken off by the CRM itself', auto: 1, rec: { id: 'C1', name: 'Demo Cust 1' } }])); }
await A.ev(() => window._gcOpenKeptDeletes()); await H.waitFor(A, () => document.querySelectorAll('#gc-kd .kd-r').length >= 7, null, 20000).catch(() => {});
const t = await A.ev(() => (document.getElementById('gc-kd') || {}).innerText || '');
ok('one list: job, lead, customer, invoice, expense, schedule and the clean-up', ['Demo Job 1', 'Demo Lead 1', 'Demo Cust 1', 'Job · deleted', 'Lead · deleted', 'Invoice · deleted', 'Expense · deleted', 'Schedule entry · deleted'].every(x => t.includes(x)), t);
ok('what a person deleted is listed once, as theirs', (t.match(/Demo Cust 1\nCustomer · deleted/g) || []).length === 1 && !/on Pat Pm/.test(t), t);
ok('who and why, in plain words', /by Ada Admin/.test(t) && /Why: Pressed “🗑 Delete/.test(t) && /by the CRM \(on Ada Admin’s computer\)/.test(t) && /Why: Clean-up by the CRM: it was a double/.test(t), t);
if (process.env.SHOT) await A.page().screenshot({ path: process.env.SHOT });
await A.page().fill('#gc-kd input', 'demo job'); ok('search finds the job', await A.ev(() => { const r = document.querySelectorAll('#gc-kd .kd-r'); return r.length >= 1 && /Demo Job 1/.test(r[0].innerText) && !/Demo Lead/.test(document.querySelector('#gc-kd .kd-b').innerText); }));
await A.page().fill('#gc-kd input', ''); await A.page().selectOption('#gc-kd select', 'auto'); ok('"Taken off by the CRM" shows only those', await A.ev(() => { const r = [...document.querySelectorAll('#gc-kd .kd-r')]; return r.length === 1 && /Demo day 3/.test(r[0].innerText); }));
await A.page().selectOption('#gc-kd select', '');
/* ── Restore the job, the lead and the invoice ── */
for (const k of ['projects:P1', 'leads:L1', 'invs:I1']) { await A.page().click('#gc-kd [data-kd="' + k + '"]'); await H.sleep(2500); }
ok('Restore: the job, the lead and the invoice are back in the cloud', await until(() => has('projects', 'P1') && has('leads', 'L1') && has('invs', 'I1'), 40000), [has('projects', 'P1'), has('leads', 'L1'), has('invs', 'I1'), await A.ev(async () => ({ idb: ((await window.idbGet('invs')) || []).map(x => x.id), scr: (window._crm.invs || window._crm.invoices || []).map(x => x.id), leg: localStorage.getItem('gc_deleted_invs'), dead: window._gcxDead('invs', 'I1'), kd: window._gcKeepDel.state(), uns: window._gcUnsent && window._gcUnsent(), toast: (document.querySelector('#gc-kd .kd-b') || {}).innerText })), H.writes.filter(w => /^inv/.test(w.key)).slice(-6).map(w => [w.key, w.len, w.same])]);
ok('the job is whole', ((H.cget('projects') || []).find(x => x.id === 'P1') || {}).notes === 'gate code on the box 1');
ok('who restored it is written down', await until(() => kept().some(e => e.id === 'P1' && e.back && e.backBy === AD), 8000));
const marks = () => H.cget('gc_tombstones') || {};
ok('the cloud\'s delete lists let go of the restored job', await until(() => !marks()['projects:P1'] && !marks()['invs:I1'] && !marks()['leads:L1'] && !(H.cget('gc_deleted_projects') || []).includes('P1'), 40000), marks());
ok('every other mark is still there', !!marks()['customers:C1'] && !!marks()['expenses:E1'] && !!marks()['customers:OLDC'] && !!marks()['projects:OLD1'] && (H.cget('gc_deleted_projects') || []).includes('OLD1'), marks());
/* ── 3b · the phone is back ── */
await W.ctx.setOffline(false); await W.ev(() => { window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
ok('back online: what was typed with no signal is in the cloud', await until(() => ((H.cget('projects') || []).find(x => x.id === 'P3') || {}).supNote === 'typed with no signal', 120000), H.cget('projects'));
await H.sleep(20000);
ok('the restored job is still there, in the cloud and on both devices', has('projects', 'P1') && await A.ev(() => window._crm.projects.some(x => x.id === 'P1')) && await W.ev(() => window._crm.projects.some(x => x.id === 'P1')), [has('projects', 'P1'), await A.ev(() => window._crm.projects.map(x => x.id)), await W.ev(() => window._crm.projects.map(x => x.id))]);
ok('what stayed deleted did not come back', !has('customers', 'C1') && !has('expenses', 'E1') && !has('schedule', 'S1') && !!marks()['customers:C1'], [has('customers', 'C1'), has('expenses', 'E1'), has('schedule', 'S1')]);
ok('the marks of the restored job did not come back with the old phone', !marks()['projects:P1'], marks());
await W.ev(() => window._gcOpenKeptDeletes()); await H.sleep(500); ok('a PM does not have this list', !(await W.ev(() => !!document.getElementById('gc-kd')))); const eW = W.errs.slice(0, 3); await W.close().catch(() => {});
/* ── the office ── */
const O = await boot('office', OF); await O.ev(() => window._gcOpenKeptDeletes());
ok('the office opens the same list', await H.waitFor(O, () => /Demo Cust 1/.test((document.getElementById('gc-kd') || {}).innerText || ''), null, 20000).then(() => true, () => false), await O.ev(() => (document.getElementById('gc-kd') || {}).innerText || ''));
ok('no browser pop-ups, no page errors', !A.dl && !W.dl && !O.dl && !A.errs.length && !eW.length, [A.dl, W.dl, O.dl, A.errs.slice(0, 3), eW]);
console.log('DELLIST: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
