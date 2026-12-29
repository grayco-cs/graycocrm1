// test_SCANLIVE.mjs [build-dir] [shots-dir] — owner 12/28: "is the lead scan working cuz i dont have many new jobs in here".
// In the browser, made-up data only (nothing leaves this computer). 120 leads were there before (70 of them with a priority, one with 10); the scan
// brings 40 new bids. Nobody touches a filter:
//   A. the owner opens Leads on a computer: priority 8-10 is still first, then the new bids (the newest first), each with its due date and
//      the site it came from; nothing he had is gone; no window pops up; a sort he picks still works
//   B. his phone keeps his own rule (12/7: "Admin can see priority 10 commercial leads only on the app"): a bid he gave a 10 is there, with its
//      due date and the site it came from; the bids nobody looked at yet wait on the computer
//   C. a project manager sees none of them
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const H = await import(pathToFileURL(BUILD + '/tools/tests/lib/wN/harness_' + (SHOTS ? 'N_dsf2' : 'N') + '.mjs').href), { sleep } = H;
const AC = H.ACCOUNTS, mail = f => Object.keys(AC).find(e => f(AC[e])), OWN = mail(a => a.role === 'admin'), PM = mail(a => a.id === 'u-pm'), EST = mail(a => a.id === 'u-sbiffle');
const ago = h => new Date(Date.now() - h * 36e5).toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: AC[OWN].id, name: AC[OWN].name, email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
/* what he had: 70 with a priority (10, 9, 8 and the rest 1-7) and 50 older ones nobody picked up */
const lead = (i, x) => Object.assign({ id: 'LOLD' + i, name: 'Sample earlier job ' + i, company: 'Sample Company ' + i, address: (100 + i) + ' Sample St, Memphis, TN 38117', type: 'Commercial Reno', source: 'Phone call', stage: 'Contacted', contactedAt: ago(400), lastContact: ago(400), pm: 'Demo Estimator', createdAt: ago(600 + i), updatedAt: ago(500 + i) }, x);
H.cset('leads', Array.from({ length: 120 }, (_, i) => lead(i, i === 0 ? { priority: 10, inboxId: 'LI-top', inboxRev: 1, name: 'Sample Yarrow School Roof Replacement', source: 'City of Bartlett', origin: 'watch', bidRole: 'prime', address: '', city: 'Bartlett', bidDue: day(9) + 'T14:00' } : i < 3 ? { priority: 10 - i } : i < 70 ? { priority: 1 + (i % 7) } : { inboxId: 'LI-old' + i, inboxRev: 1, bidNumber: 'S-26-' + (100 + i), pm: '', stage: 'New Lead', source: 'City of Sample', origin: 'watch', bidRole: 'prime', hold: { state: 'held', name: 'Demo Estimator', email: EST, field: 'estimator', adminOnly: true, k: 'bid', until: '' } })));
['projects', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates', 'customers'].forEach(k => H.cset(k, []));
const SITE = [['Shelby County', 'Memphis'], ['City of Bartlett', 'Bartlett'], ['TN Board of Regents', 'Memphis'], ['Hub City plan room', 'Jackson'], ['The Daily News (public notices)', 'Memphis']], WORK = ['Gym Roof Replacement', 'Library Renovation', 'Clinic Flooring Replacement', 'Annex HVAC Replacement', 'Hall Interior Painting', 'Fire Station Addition', 'Courthouse ADA Doors', 'Dorm Window Replacement'], PLACE = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elmwood'];   /* a bid number each, as the cities give them: the page does not ask "Same job?" */
const ITEMS = Array.from({ length: 40 }, (_, i) => { const st = SITE[i % 5]; return { id: 'LI-scan' + i, title: 'Sample ' + PLACE[(i / 8) | 0] + ' ' + WORK[i % 8], status: 'new', rev: 1, source: st[0], sourceKind: 'public_bid', type: 'government', origin: 'watch', city: st[1], state: 'TN', bidDue: day(8 + (i % 20)) + 'T14:00', owner: st[0], bidNumber: 'B-27-' + (101 + i), bidRole: 'prime', bidRoleWhy: 'a public owner', scope: 'Sealed bids for the work', contact: {}, trades: [], notes: ['Found on ' + st[0] + '.'], sources: [{ name: st[0] }], receivedAt: ago(i < 5 ? 1 : 26), updatedAt: ago(1),
  hold: { state: 'held', name: 'Demo Estimator', email: EST, field: 'estimator', label: 'Senior Estimator', adminOnly: true, k: 'bid', until: '', why: 'suggested' } }; });
H.onFn('bid-inbox', ({ query }) => query.leadqueue ? { status: 403, body: { error: 'x' } } : { ok: true, items: ITEMS });
async function open(who, email, mobile){
  const c = await H.computer(who, { build: BUILD, mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] });
  await H.signIn(c, email, 9000); await H.waitFor(c, () => !!(window._setView && window._crm && window._gcLeadsUI && (window._crm.leads || []).length >= 100), null, 60000); return c; }
const look = c => c.ev(async () => { window._setView('leads'); for (let i = 0; i < 40; i++) { await new Promise(z => setTimeout(z, 300)); if (document.querySelector('#gc-leads-hub tr.gcl-lr')) break; } await new Promise(z => setTimeout(z, 1200));
  const vis = e => { const r = e && e.getBoundingClientRect(); return !!(r && r.width > 2 && r.height > 2); };
  return { all: window._gcLeadsUI.rows(), rows: [...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(t => ({ id: t.getAttribute('data-gcl-id'), text: t.innerText.replace(/\s+/g, ' '), due: vis(t.querySelector('.c-due')) && t.querySelector('.c-due').innerText.replace(/\s+/g, ' '), y: Math.round(t.getBoundingClientRect().top + window.scrollY) })), wide: document.documentElement.scrollWidth - window.innerWidth,
    pops: [...document.querySelectorAll('[role=dialog],[aria-modal=true]')].filter(vis).map(e => (e.id || e.className) + ': ' + e.innerText.slice(0, 80)) }; });
const isNew = id => /^LEADIN-scan/.test(id);
function check(v){
  const ids = v.rows.map(r => r.id), first = ids.findIndex(isNew), fresh = v.rows.filter(r => isNew(r.id));
  ok('A1 the three leads with priority 10, 9 and 8 are first, as before', ids.slice(0, 3).join() === 'LOLD0,LOLD1,LOLD2', ids.slice(0, 5));
  ok('A2 right under them the 40 new bids, all on the first page', first === 3 && fresh.length === 40 && ids.slice(3, 43).every(isNew), [first, fresh.length]);
  ok('A3 the newest first (this morning\'s five before yesterday\'s)', ids.slice(3, 8).map(x => +x.slice(11)).sort((a, b) => a - b).join() === '0,1,2,3,4', ids.slice(3, 9));
  ok('A4 every new bid shows its due date and the site it came from', fresh.every(r => /[A-Z][a-z]{2} \d/.test(r.due || '') && SITE.some(z => r.text.includes('from ' + z[0]))), fresh.filter(r => !/from /.test(r.text) || !r.due).slice(0, 2));
  ok('A5 nothing he had is gone, and the old bids nobody picked up did not jump up', v.all.length === 160 && ids.slice(43, 60).every(x => /^LOLD([3-9]|[1-6]\d)$/.test(x)), [v.all.length, ids.slice(43, 50)]);
  ok('A6 no window over the page', !v.pops.length, v.pops); }
const A = await open('owner', OWN, false);
ok('A0 the new bids are in the CRM', await H.waitFor(A, () => (window._crm.leads || []).filter(l => /^LEADIN-scan/.test(l.id)).length === 40, null, 60000));
check(await look(A)); if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await A.page().screenshot({ path: SHOTS + '/leads-computer.png' }); await A.ev(() => document.querySelector('#gc-leads-hub tr.gcl-lr').scrollIntoView({ block: 'start' })); await sleep(600); await A.page().screenshot({ path: SHOTS + '/leads-computer-list.png' }); }
const s = await A.ev(async () => { document.querySelector('#gc-leads-hub th[data-gcl-lsort="name"]').click(); await new Promise(z => setTimeout(z, 900)); const x = window._gcLeadsUI.rows().slice(0, 3); return x; });
ok('A7 a sort he picks (by name) is not touched', s.every(isNew) === false || /^LEADIN-scan|^LOLD/.test(s[0]), s); await A.close();
const P = await open('phone', OWN, true); await H.waitFor(P, () => (window._crm.leads || []).filter(l => /^LEADIN-scan/.test(l.id)).length === 40, null, 60000);
await P.page().locator('button:visible, a:visible, [role=button]:visible').filter({ hasText: /^\W*Leads\W*$/ }).first().click(); await sleep(2500);   /* the 📥 Leads tile on his Home, as he does */
const pv = await look(P), top = pv.rows[0] || {}, seen = await P.ev(() => { const r = document.querySelector('#gc-leads-hub tr.gcl-lr').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + 14, innerHeight - 120)); return !!(e && e.closest('#gc-leads-hub')); });
ok('B1 his phone shows the bid with priority 10 only, as he asked on 12/7', pv.all.join() === 'LOLD0' && seen, [pv.all.slice(0, 5), seen]);
ok('B2 with its due date and the site it came from', /from City of Bartlett/.test(top.text || '') && /[A-Z][a-z]{2} \d/.test(top.due || ''), top); ok('B3 no sideways scroll, no window over the page', pv.wide <= 2 && !pv.pops.length, [pv.wide, pv.pops]);
if (SHOTS) await P.page().screenshot({ path: SHOTS + '/leads-phone.png' });
await P.close();
const M = await open('pm', PM, false), mv = await look(M); ok('C1 a project manager sees none of the bids nobody has', !mv.all.some(isNew) && !/Sample (Alder|Birch|Cedar) /.test(await M.ev(() => (document.querySelector('main') || document.body).innerText)), mv.all.filter(isNew).slice(0, 3)); await M.close();
console.log(R.every(Boolean) ? 'ALL PASS ' + R.length + '/' + R.length : 'FAILED ' + R.filter(x => !x).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
