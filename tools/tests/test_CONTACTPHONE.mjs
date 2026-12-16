// test_CONTACTPHONE.mjs <build-dir> [shot-dir] — patch CONTACTPHONE (owner 12/10, a job page's PROJECT CONTACTS block: "phone numbers
// should be here"). The REAL subportal.js on qaa_world's in-memory Supabase + the built subportal/ in Chromium; made-up data only.
//   · a GrayCo person's bid-site profile made before their CRM people-list record had a phone → the server fills the work phone (and an
//     empty title) from the CRM people list at read time, for subs (public staff fields only) and admins; nothing rewritten
//   · no phone anywhere for the person → the phone saved on the job for that same person (job.contacts) shows — on the job page's
//     PROJECT CONTACTS block AND the job card, the same as Bid details
//   · BIDCONTACT kept: while the job is bid the sub gets no PM (no name / phone / e-mail), only the estimator
//   CONTACTPHONE2 (owner 12/10: "at least dont call admin, they can call other PMs and estimators"): the phone of a GrayCo person whose
//   ROLE is admin / owner / executive never reaches a sub in any field (staff list, job.contacts, the "PM & Estimator" single-person case);
//   the sub gets "💬 Message us on the portal" (opens the job's message thread) instead; non-admin PMs / estimators keep theirs; GrayCo
//   staff on the bid site still see every phone.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('schedule', []);
/* the CRM people list: the PM has a work phone there (added after their bid-site profile was made); the estimator has none */
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin', phone: '901-555-0100' },
  { id: 'c2', name: 'Pat Demo', email: 'pdemo@grayco-cs.com', role: 'PM', title: 'Roofing manager', phone: '901-555-0200', hireDate: '2020-01-01', shirtSize: 'L', payType: 'salary' },
  { id: 'c3', name: 'Evan Demo', email: 'edemo@grayco-cs.com', role: 'Estimator', title: 'Commercial Estimator' },
  { id: 'c4', name: 'Ava Demo', email: 'ademo@grayco-cs.com', role: 'Admin', title: 'Estimating Director', phone: '901-555-0400' },
  { id: 'c5', name: 'Rex Demo', email: 'rdemo@grayco-cs.com', role: 'Staff', title: 'Vice President', phone: '901-555-0500' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true }, { email: 'pdemo@grayco-cs.com', name: 'Pat Demo', role: 'pm', active: true }, { email: 'edemo@grayco-cs.com', name: 'Evan Demo', role: 'estimator', active: true },
  { email: 'ademo@grayco-cs.com', name: 'Ava Demo', role: 'estimator', active: true }, { email: 'rdemo@grayco-cs.com', name: 'Rex Demo', role: 'staff', active: true });
const staffRow = (id, email, name, phone, title) => putRow('users', id, { id, email, name, phone, title, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email });
staffRow('st_owner', 'owner@grayco-cs.com', 'Demo Owner', '901-555-0100', 'Owner');
staffRow('st_pdemo', 'pdemo@grayco-cs.com', 'Pat Demo', '', 'Roofing manager');   /* no phone on the bid-site profile */
staffRow('st_edemo', 'edemo@grayco-cs.com', 'Evan Demo', '', '');                  /* no phone, no title */
staffRow('st_ademo', 'ademo@grayco-cs.com', 'Ava Demo', '901-555-0400', 'Estimating Director');   /* CRM role Admin (gc_staff says estimator) */
staffRow('st_rdemo', 'rdemo@grayco-cs.com', 'Rex Demo', '', '');                    /* an executive by title; phone only in the CRM */
ACC['owner@grayco-cs.com'] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC['sub@demo.test'] = { pw: 'Sub-Pass-1', id: 'auth-sub' };
TOK['tk-owner'] = 'owner@grayco-cs.com'; TOK['tk-sub'] = 'sub@demo.test';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: 'sub@demo.test', name: 'Demo Sub', company: 'Demo Roofing', trades: ['Roofing'], authUserId: 'auth-sub' }, { user_id: 'u_sub', email: 'sub@demo.test' });
putRow('subdocs', 'u_sub', { items: [] }, { user_id: 'u_sub' });
W.H.cset('vendors', [{ id: 'v_sub', name: 'Demo Roofing', company: 'Demo Roofing', email: 'sub@demo.test', isSub: true, subFlag: 'preferred', subFlagAt: '2026-12-01T00:00:00.000Z' }]);   /* patch FAVPHONE: this sub is ⭐ Preferred — it sees the PM / estimator phones (test_FAVPHONE_fn: a normal sub does not) */
const job = (id, x) => putRow('jobs', id, Object.assign({ id, visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_pdemo', estimatorId: 'st_edemo', grayCoRole: 'gc', tradesSought: 'Roofing', createdAt: now }, x), { job_id: id });
const contacts = { pmName: 'Pat Demo', pmPhone: '901-555-0299', pmEmail: 'pdemo@grayco-cs.com', estName: 'Evan Demo', estPhone: '901-555-0300', estEmail: 'edemo@grayco-cs.com' };
job('J1', { title: 'Warehouse Reroof Demo', address: 'Demo City, TN', status: 'won', wonAt: now, contacts });
job('J2', { title: 'Clinic Roof Demo', address: 'Demo Town, TN', status: 'open', contacts });
/* CONTACTPHONE2: a bid job whose estimator is an admin (+ her phone saved on the job); a won job whose PM is the owner and whose estimator
   is an executive (both phones saved on the job); a won job where the owner is PM AND estimator */
job('J3', { title: 'School Roof Demo', status: 'open', estimatorId: 'st_ademo', contacts: { estName: 'Ava Demo', estPhone: '901-555-0499', estEmail: 'ademo@grayco-cs.com' } });
job('J4', { title: 'Office Reroof Demo', status: 'won', wonAt: now, pmId: 'st_owner', pmEmail: 'owner@grayco-cs.com', estimatorId: 'st_rdemo',
  contacts: { pmName: 'Demo Owner', pmPhone: '901-555-0199', pmEmail: 'owner@grayco-cs.com', estName: 'Rex Demo', estPhone: '901-555-0599', estEmail: 'rdemo@grayco-cs.com' } });
job('J5', { title: 'Garage Roof Demo', status: 'won', wonAt: now, pmId: 'st_owner', estimatorId: 'st_owner', contacts: { pmName: 'Demo Owner', pmPhone: '901-555-0199' } });
/* the sub was awarded J1 (so a won job is theirs to see) */
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_sub', userCompany: 'Demo Roofing', amount: 1000, status: 'awarded', submittedAt: now }, { job_id: 'J1', user_id: 'u_sub' });
putRow('bids', 'b4', { id: 'b4', jobId: 'J4', userId: 'u_sub', userCompany: 'Demo Roofing', amount: 1000, status: 'awarded', submittedAt: now }, { job_id: 'J4', user_id: 'u_sub' });
putRow('bids', 'b5', { id: 'b5', jobId: 'J5', userId: 'u_sub', userCompany: 'Demo Roofing', amount: 1000, status: 'awarded', submittedAt: now }, { job_id: 'J5', user_id: 'u_sub' });
const ADMIN_PHONES = ['901-555-0100', '901-555-0199', '901-555-0400', '901-555-0499', '901-555-0500', '901-555-0599'], digits = x => String(x).replace(/\D/g, '');
const leaks = txt => { const d = digits(txt); return ADMIN_PHONES.filter(p => String(txt).includes(p) || d.includes(digits(p))); };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };

/* ═══ the server ═══ */
let r = await call('tk-sub', { action: 'load', keys: ['users', 'jobs'] });
ok('S0 sub load 200', r.code === 200, r);
const su = id => r.b.data.users.find(u => u.id === id);
ok('S1 the PM\'s work phone comes from the CRM people list (the bid-site profile had none)', su('st_pdemo') && su('st_pdemo').phone === '901-555-0200', su('st_pdemo'));
ok('S2 the estimator: no phone anywhere in the CRM → none made up; an empty title filled from the CRM', su('st_edemo') && !su('st_edemo').phone && su('st_edemo').title === 'Commercial Estimator', su('st_edemo'));
ok('S3 only the public staff fields reach a sub (nothing else from the people list)', r.b.data.users.filter(u => u.id !== 'u_sub').every(u => Object.keys(u).every(k => ['id', 'name', 'email', 'phone', 'title', 'role', 'company', 'msgOnly'].includes(k))) && !JSON.stringify(r.b).includes('shirtSize') && !JSON.stringify(r.b).includes('hireDate'), r.b.data.users);
const SJ2 = r.b.data.jobs.find(j => j.id === 'J2'), SJ1 = r.b.data.jobs.find(j => j.id === 'J1');
ok('S4 BIDCONTACT kept: the bid job (J2) has no PM for the sub (no pmId, no saved PM phone)', SJ2 && !SJ2.pmId && !(SJ2.contacts && (SJ2.contacts.pmPhone || SJ2.contacts.pmName)) && SJ2.contacts.estPhone === '901-555-0300', SJ2);
ok('S5 the won job (J1) shows the PM', SJ1 && SJ1.pmId === 'st_pdemo', SJ1 && { pmId: SJ1.pmId, status: SJ1.status });
ok('S6 nothing written: the stored profiles still have no phone', !rowData('users/st_pdemo').phone && !rowData('users/st_edemo').phone);
ok('P1 CONTACTPHONE2: the owner (gc_staff admin), Ava (CRM role Admin) and Rex (title Vice President) reach the sub with NO phone, marked msgOnly',
  ['st_owner', 'st_ademo', 'st_rdemo'].every(id => su(id) && !su(id).phone && su(id).msgOnly === true), ['st_owner', 'st_ademo', 'st_rdemo'].map(su));
ok('P2 … the PM (role PM) and the estimator (role Estimator) are not msgOnly; the PM keeps the work phone', su('st_pdemo').phone === '901-555-0200' && !su('st_pdemo').msgOnly && !su('st_edemo').msgOnly);
const J = id => r.b.data.jobs.find(j => j.id === id);
ok('P3 the admins\' phones saved on the jobs are dropped (J3 estimator, J4 PM + executive estimator, J5 owner) — a non-admin\'s saved phone stays (J1, J2)',
  !J('J3').contacts.estPhone && !J('J4').contacts.pmPhone && !J('J4').contacts.estPhone && !(J('J5').contacts || {}).pmPhone && J('J1').contacts.estPhone === '901-555-0300' && J('J1').contacts.pmPhone, { J3: J('J3').contacts, J4: J('J4').contacts, J5: J('J5').contacts, J1: J('J1').contacts });
ok('P4 no admin phone anywhere in the sub\'s whole answer (any field, any format)', leaks(JSON.stringify(r.b)).length === 0, leaks(JSON.stringify(r.b)));
const a = await call('tk-owner', { action: 'load', keys: ['users', 'jobs'] });
ok('A1 admins get the same filled phone', a.code === 200 && a.b.data.users.find(u => u.id === 'st_pdemo').phone === '901-555-0200', a.b.data && a.b.data.users);
ok('A2 GrayCo staff still see every phone (the owner\'s, Ava\'s, the saved ones) and no msgOnly', a.b.data.users.find(u => u.id === 'st_owner').phone === '901-555-0100' && a.b.data.users.find(u => u.id === 'st_ademo').phone === '901-555-0400'
  && !a.b.data.users.some(u => u.msgOnly) && a.b.data.jobs.find(j => j.id === 'J4').contacts.pmPhone === '901-555-0199', a.b.data.users.map(u => [u.id, u.phone]));

/* portal.grayco-cs.com (portal-access p-bid-jobs) builds its sub job views with subJobView + the same gate */
{ const hub = F.sp._hub, pv = await hub.phoneGateJobs(['J1', 'J3', 'J4', 'J5'].map(id => hub.subJobView(rowData('jobs/' + id), [])), {});
  const PA = fs.readFileSync(path.join(BUILD, 'netlify/functions/portal-access.js'), 'utf8');
  ok('G1 portal-access: its sub job views go through phoneGateJobs (no admin phone in the job contacts; a non-admin\'s stays)', /HUB\(\)\.phoneGateJobs\(ids\.map/.test(PA)
    && leaks(JSON.stringify(pv)).length === 0 && pv[0].contacts.estPhone === '901-555-0300' && pv[0].contacts.pmPhone === '901-555-0299', { leaks: leaks(JSON.stringify(pv)), c: pv.map(v => v.contacts) }); }

/* ═══ the bid site ═══ */
const { chromium } = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright')  /* MISSING FILE: the old scratch node_modules is gone */);
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [];
try {
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop', { deviceScaleFactor: 2 });
  const S = await ctx.newPage(); S.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); await S.goto('https://bids.test/');
  await W.bidsLogin(S, 'sub@demo.test', 'Sub-Pass-1');
  await S.waitForSelector('h3:has-text("Clinic Roof Demo")', { timeout: 30000 });
  const tels = () => S.evaluate(() => [...document.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()));
  const cardTels = await S.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(x => /Clinic Roof Demo/.test(x.textContent)); let c = h; for (let i = 0; i < 12 && c && !c.querySelector('a[href^="tel:"]'); i++) c = c.parentElement; return c ? [...c.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()) : []; });
  ok('C1 the bid job\'s card: the estimator\'s saved phone (no phone on the person) and no PM phone', cardTels.some(x => /901-555-0300/.test(x)) && !cardTels.some(x => /901-555-02/.test(x)), cardTels);
  await S.click('h3:has-text("Clinic Roof Demo")');
  await S.waitForSelector('[data-contact-email]', { timeout: 10000 });
  let t = await tels(), mails = await S.evaluate(() => [...document.querySelectorAll('[data-contact-email]')].map(x => x.textContent));
  ok('D1 bid job page PROJECT CONTACTS: the estimator with the phone saved on the job; no PM (BIDCONTACT)', t.some(x => /901-555-0300/.test(x)) && !t.some(x => /901-555-02/.test(x)) && !mails.includes('pdemo@grayco-cs.com') && mails.includes('edemo@grayco-cs.com'), { t, mails });
  await S.click('button:has-text("Back")');
  await S.waitForSelector('h3:has-text("Warehouse Reroof Demo")', { timeout: 15000 }).catch(() => {});
  if (!(await S.$('h3:has-text("Warehouse Reroof Demo")'))) { const tab = await S.$('button:has-text("Won")') || await S.$('button:has-text("Awarded")') || await S.$('button:has-text("All")'); if (tab) await tab.click(); }
  await S.click('h3:has-text("Warehouse Reroof Demo")');
  await S.waitForSelector('[data-contact-email]', { timeout: 10000 });
  t = await tels();
  ok('D2 won job page PROJECT CONTACTS: the PM with the CRM work phone, the estimator with the job\'s saved phone', t.some(x => /901-555-0200/.test(x)) && t.some(x => /901-555-0300/.test(x)), t);
  const blk = await S.evaluateHandle(() => { const m = document.querySelector('[data-contact-email]'); let c = m; while (c && !(c.style && c.style.marginBottom === '16px' && c.querySelectorAll('[data-contact-email]').length >= 2)) c = c.parentElement; return c || m.closest('div'); });
  if (SHOTS) await blk.asElement().screenshot({ path: path.join(SHOTS, 'contactphone_1.png') }).catch(e => errs.push('shot ' + e.message));
  /* CONTACTPHONE2 in the browser */
  const openJob = async title => { await S.click('button:has-text("Back")').catch(() => {}); await S.waitForSelector('h3', { timeout: 15000 });
    if (!(await S.$(`h3:has-text("${title}")`))) { const tab = await S.$('button:has-text("Won")') || await S.$('button:has-text("Awarded")') || await S.$('button:has-text("All")'); if (tab) await tab.click(); }
    await S.click(`h3:has-text("${title}")`); await S.waitForSelector('[data-contact-email]', { timeout: 10000 }); };
  ok('D3 PM (non-admin) phone still shows on the won job (J1)', t.some(x => /901-555-0200/.test(x)), t);
  await openJob('School Roof Demo');
  let b3 = await S.evaluate(() => ({ btn: document.querySelectorAll('[data-msg-us]').length, tels: [...document.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()), txt: document.body.innerText }));
  /* patch SUBPLANS (owner 12/10: "I just had a sub call me about plans … He should call the estimator"): an Owner / Admin / Executive is no
     longer shown at all (was: the name with "💬 Message us on the portal") — no estimator left → the office's main line */
  const BOSSN = /Ava Demo|Demo Owner|Rex Demo/, offOnly = l => l.length > 0 && l.every(x => /901-585-0944/.test(x));
  ok('M1 bid job with an admin estimator: the admin is not shown at all — the office\'s main line instead (SUBPLANS)', b3.btn === 0 && offOnly(b3.tels) && !BOSSN.test(b3.txt), { btn: b3.btn, tels: b3.tels, boss: (b3.txt.match(BOSSN) || [])[0] });
  await S.evaluate(() => document.getElementById('job-messages').scrollIntoView({ block: 'start' })); await new Promise(r => setTimeout(r, 400));
  ok('M2 the job\'s 💬 message thread is still on the page', !!(await S.$('#job-messages [data-msg="draft"]')) || !!(await S.$('[data-msg="draft"]')));
  await S.fill('[data-msg="draft"]', 'Question about the roof deck (demo)'); await S.click('[data-msg="send"]');
  ok('M3 … and a message sent from there is saved on the job\'s thread', await (async () => { for (let i = 0; i < 40; i++) { if (W.rowsOf('messages').some(r => r.data && r.data.jobId === 'J3' && /roof deck \(demo\)/.test(r.data.body || ''))) return true; await new Promise(r => setTimeout(r, 250)); } return false; })());
  await openJob('Office Reroof Demo');
  b3 = await S.evaluate(() => ({ btn: document.querySelectorAll('[data-msg-us]').length, tels: [...document.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()), txt: document.body.innerText }));
  ok('M4 won job, PM = the owner, estimator = an executive: neither is shown (SUBPLANS) — the office line, no admin phone', !BOSSN.test(b3.txt) && offOnly(b3.tels), { tels: b3.tels, boss: (b3.txt.match(BOSSN) || [])[0] });
  if (SHOTS) await S.screenshot({ path: path.join(SHOTS, 'contactphone2_1.png') }).catch(e => errs.push('shot ' + e.message));
  await openJob('Garage Roof Demo');
  b3 = await S.evaluate(() => ({ btn: document.querySelectorAll('[data-msg-us]').length, tels: [...document.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()), txt: document.body.innerText }));
  ok('M5 "PM & Estimator" single person (the owner): not shown (SUBPLANS) — the office line, no phone of theirs', !BOSSN.test(b3.txt) && offOnly(b3.tels), { tels: b3.tels, boss: (b3.txt.match(BOSSN) || [])[0] });
  await S.click('button:has-text("Back")'); await new Promise(r => setTimeout(r, 600));
  const all = await S.content();
  ok('M6 the job list / cards: no admin phone in the page', leaks(all).length === 0 && leaks(b3.txt).length === 0, leaks(all));
  /* GrayCo staff on the bid site: everything */
  const A = await (await W.bidsCtx(browser, BUILD, F, 'desktop')).newPage(); A.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); await A.goto('https://bids.test/');
  await W.bidsLogin(A, 'owner@grayco-cs.com', 'Admin-Pass-1');
  await A.waitForSelector('h3:has-text("School Roof Demo")', { timeout: 30000 }); await A.click('h3:has-text("School Roof Demo")');
  await A.waitForSelector('[data-contact-email]', { timeout: 10000 });
  const at = await A.evaluate(() => ({ tels: [...document.querySelectorAll('a[href^="tel:"]')].map(x => x.textContent.trim()), btn: document.querySelectorAll('[data-msg-us]').length }));
  ok('A3 an admin viewing the bid site sees the admin estimator\'s phone and no message button', at.tels.some(x => /901-555-0400/.test(x)) && at.btn === 0, at);
  ok('Z no page errors', errs.length === 0, errs);
} finally { await browser.close(); }
const n = R.filter(Boolean).length; console.log('CONTACTPHONE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
