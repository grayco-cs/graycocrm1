/* Owner 12/23: "Steven says he put notes in but there's no notes section at all". A PM opens the job on a computer: every note is there (from the
   phone, on the job, on the lead), he adds one, it stays after a reload, and the owner and the PM's phone see it.
   Also 12/23: "This says data 75% but there's no contact phone or email so that should be data missing".
   GC_HARNESS=<harness_demo.mjs> node tools/tests/test_JOBNOTESEE.mjs [build] */
const H = await import(process.env.GC_HARNESS); H.resetCloud();
const AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), at = new Date().toISOString(), build = process.argv[2] || '.';
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Reno', client: 'Demo Customer', clientPhone: '9015551000', address: '1 Demo St, Memphis, TN 38103', type: 'Residential Reno', pm: 'Demo PM', status: 'active', stage: 'Bidding', leadId: 'L1', autoPO: 'S900', updatedAt: at, notes: 'Job note one', updates: [{ text: 'Post from the phone: tile picked', by: 'Demo PM', at }, { id: 'auto1', text: 'Robot line', by: 'System', at }] },
  { id: 'P2', name: 'Bare Job', address: '2 Demo St, Memphis, TN 38103', type: 'Residential Reno', pm: 'Demo PM', status: 'active', stage: 'Bidding', autoPO: 'S901', updatedAt: at }]);
H.cset('leads', [{ id: 'L1', name: 'Demo Customer', phone: '9015551000', stage: 'Won', pm: 'Demo PM', projectId: 'P1', notes: 'Lead note: wants the kitchen first', activity: [{ id: 'a1', type: 'note', text: 'Lead activity note: call after 3', at, by: 'Demo PM' }] }]);
let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 400))); if (!c) bad++; };
const WANT = ['Post from the phone', 'Job note one', 'Lead note:', 'Lead activity note'];
async function open(name, who, pid) { const c = await H.computer(name, { build }); await H.signIn(c, who, 15000); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length ? 1 : 0, null, 40000); await H.sleep(2000); await show(c, pid || 'P1'); return c; }
async function show(c, pid) { await c.ev(p => { sessionStorage.setItem('grayco_subtab', 'overview'); window._setView('projects'); window._navToJob(p); }, pid); await H.waitFor(c, () => document.querySelector('.gc-jobhead') ? 1 : 0, null, 15000).catch(() => 0); await H.sleep(2500); }
const text = c => c.ev(() => document.body.innerText), tab = c => c.ev(() => { const b = [...document.querySelectorAll('button')].find(b => /^📝 Notes/.test(b.textContent.trim()) && b.getBoundingClientRect().width > 0); if (b) b.click(); return b ? b.textContent.trim() : ''; });
const c = await open('jn-pm', PM); let t = await text(c); ok('the PM sees every note on the job\'s first page', WANT.every(w => t.includes(w)), WANT.filter(w => !t.includes(w)));
const n = await tab(c); ok('a 📝 Notes tab with the count, no More to open', /^📝 Notes \(\d\)$/.test(n), n); await H.sleep(1500); t = await text(c);
ok('the tab has them all; the robot\'s lines are not in it', WANT.every(w => t.includes(w)) && !t.includes('Robot line'));
const P = c.page(); if (n) { await P.fill('.gcnt textarea', 'Typed on the laptop: gate code at the side'); await P.click('.gcnt [data-nt-add]'); await H.sleep(500); if (process.env.GC_SHOTS) await P.screenshot({ path: process.env.GC_SHOTS + '/jobnotes_tab.png' }); }
await H.sleep(6000); await P.reload().catch(() => 0); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length ? 1 : 0, null, 40000); await H.sleep(2500); await show(c, 'P1');
ok('his new note is still there after a reload', (await text(c)).includes('Typed on the laptop'));
await show(c, 'P2'); const chip = ((await text(c)).match(/Data [^\n]*/) || [''])[0]; ok('a job with no customer, phone or e-mail says so', /no phone or e-mail/.test(chip) && +(/(\d+)%/.exec(chip) || [])[1] < 75, chip); await c.close();
const a = await open('jn-ad', AD); ok('the owner sees it too', (await text(a)).includes('Typed on the laptop')); await a.close();
const f = await H.computer('jn-ph', { build, phone: true, mobile: true }); await H.signIn(f, PM, 15000); await H.waitFor(f, () => (window._crm && window._crm.projects || []).length && window._gcJobUpdates ? 1 : 0, null, 40000); await f.ev(() => window._gcJobUpdates.open('P1')); await H.sleep(2500);
t = await text(f); ok('the phone\'s Updates & notes has it, and the lead\'s notes', t.includes('Typed on the laptop') && t.includes('Lead note:'), t.slice(0, 300)); await f.close();
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
