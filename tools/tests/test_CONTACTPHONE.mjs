// test_CONTACTPHONE.mjs <build-dir> [shot-dir] — patch CONTACTPHONE (owner 12/10, a job page's PROJECT CONTACTS block: "phone numbers
// should be here"). The REAL subportal.js on qaa_world's in-memory Supabase + the built subportal/ in Chromium; made-up data only.
//   · a GrayCo person's bid-site profile made before their CRM people-list record had a phone → the server fills the work phone (and an
//     empty title) from the CRM people list at read time, for subs (public staff fields only) and admins; nothing rewritten
//   · no phone anywhere for the person → the phone saved on the job for that same person (job.contacts) shows — on the job page's
//     PROJECT CONTACTS block AND the job card, the same as Bid details
//   · BIDCONTACT kept: while the job is bid the sub gets no PM (no name / phone / e-mail), only the estimator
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
  { id: 'c3', name: 'Evan Demo', email: 'edemo@grayco-cs.com', role: 'Estimator', title: 'Commercial Estimator' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true }, { email: 'pdemo@grayco-cs.com', name: 'Pat Demo', role: 'admin', active: true }, { email: 'edemo@grayco-cs.com', name: 'Evan Demo', role: 'admin', active: true });
const staffRow = (id, email, name, phone, title) => putRow('users', id, { id, email, name, phone, title, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email });
staffRow('st_owner', 'owner@grayco-cs.com', 'Demo Owner', '901-555-0100', 'Owner');
staffRow('st_pdemo', 'pdemo@grayco-cs.com', 'Pat Demo', '', 'Roofing manager');   /* no phone on the bid-site profile */
staffRow('st_edemo', 'edemo@grayco-cs.com', 'Evan Demo', '', '');                  /* no phone, no title */
ACC['owner@grayco-cs.com'] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC['sub@demo.test'] = { pw: 'Sub-Pass-1', id: 'auth-sub' };
TOK['tk-owner'] = 'owner@grayco-cs.com'; TOK['tk-sub'] = 'sub@demo.test';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: 'sub@demo.test', name: 'Demo Sub', company: 'Demo Roofing', trades: ['Roofing'], authUserId: 'auth-sub' }, { user_id: 'u_sub', email: 'sub@demo.test' });
putRow('subdocs', 'u_sub', { items: [] }, { user_id: 'u_sub' });
const job = (id, x) => putRow('jobs', id, Object.assign({ id, visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_pdemo', estimatorId: 'st_edemo', grayCoRole: 'gc', tradesSought: 'Roofing', createdAt: now }, x), { job_id: id });
const contacts = { pmName: 'Pat Demo', pmPhone: '901-555-0299', pmEmail: 'pdemo@grayco-cs.com', estName: 'Evan Demo', estPhone: '901-555-0300', estEmail: 'edemo@grayco-cs.com' };
job('J1', { title: 'Warehouse Reroof Demo', address: 'Demo City, TN', status: 'won', wonAt: now, contacts });
job('J2', { title: 'Clinic Roof Demo', address: 'Demo Town, TN', status: 'open', contacts });
/* the sub was awarded J1 (so a won job is theirs to see) */
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_sub', userCompany: 'Demo Roofing', amount: 1000, status: 'awarded', submittedAt: now }, { job_id: 'J1', user_id: 'u_sub' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };

/* ═══ the server ═══ */
let r = await call('tk-sub', { action: 'load', keys: ['users', 'jobs'] });
ok('S0 sub load 200', r.code === 200, r);
const su = id => r.b.data.users.find(u => u.id === id);
ok('S1 the PM\'s work phone comes from the CRM people list (the bid-site profile had none)', su('st_pdemo') && su('st_pdemo').phone === '901-555-0200', su('st_pdemo'));
ok('S2 the estimator: no phone anywhere in the CRM → none made up; an empty title filled from the CRM', su('st_edemo') && !su('st_edemo').phone && su('st_edemo').title === 'Commercial Estimator', su('st_edemo'));
ok('S3 only the public staff fields reach a sub (nothing else from the people list)', r.b.data.users.filter(u => u.id !== 'u_sub').every(u => Object.keys(u).every(k => ['id', 'name', 'email', 'phone', 'title', 'role', 'company'].includes(k))) && !JSON.stringify(r.b).includes('shirtSize') && !JSON.stringify(r.b).includes('hireDate'), r.b.data.users);
const SJ2 = r.b.data.jobs.find(j => j.id === 'J2'), SJ1 = r.b.data.jobs.find(j => j.id === 'J1');
ok('S4 BIDCONTACT kept: the bid job (J2) has no PM for the sub (no pmId, no saved PM phone)', SJ2 && !SJ2.pmId && !(SJ2.contacts && (SJ2.contacts.pmPhone || SJ2.contacts.pmName)) && SJ2.contacts.estPhone === '901-555-0300', SJ2);
ok('S5 the won job (J1) shows the PM', SJ1 && SJ1.pmId === 'st_pdemo', SJ1 && { pmId: SJ1.pmId, status: SJ1.status });
ok('S6 nothing written: the stored profiles still have no phone', !rowData('users/st_pdemo').phone && !rowData('users/st_edemo').phone);
const a = await call('tk-owner', { action: 'load', keys: ['users'] });
ok('A1 admins get the same filled phone', a.code === 200 && a.b.data.users.find(u => u.id === 'st_pdemo').phone === '901-555-0200', a.b.data && a.b.data.users);

/* ═══ the bid site ═══ */
const { chromium } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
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
  ok('Z no page errors', errs.length === 0, errs);
} finally { await browser.close(); }
const n = R.filter(Boolean).length; console.log('CONTACTPHONE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
