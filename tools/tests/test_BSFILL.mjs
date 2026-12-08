// test_BSFILL.mjs <build-dir> [shots-dir] — patch BSFILL in the browser: the BUILT bid site (subportal/) on qaa_world's in-memory Supabase,
// the real subportal.js behind it. Made-up people, companies and jobs; nothing leaves this computer, nobody is contacted.
//   1. staff types a title on ＋ Add Job → "Matches in the CRM" (one column) → Use this → every field the CRM has is filled, the link shown;
//      Save → one bid job linked to the CRM lead with the lead's PO, the CRM files copied (bid form 🔒 staff only)
//   2. a job already on the portal → "Already on the portal — open it" opens it; typing it again and saving → refused inline, no second job
//   3. nothing alike → no box, the form saves as before
//   4. phone width: one column, no sideways scroll; no popups; no page errors
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true });
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
[[OWN, 'Demo Owner'], [EST, 'Demo Estimator'], [PM, 'Demo PM']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services', authUserId: 'auth-st' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'Pass-' + i, id: 'auth-st' + i }; });
['plans-a.pdf', 'bidform.pdf'].forEach(f => STORE.set('crm-files/leads/' + f, W.PDF(f, 700)));
W.H.cset('leads', [{ id: 'L1', name: 'Demo Oak Court Clinic', address: '2817 Demo Oaks Ct', city: 'Memphis', state: 'TN', phone: '901-555-0100', email: 'customer@example.test', status: 'New',
  bidDue: DAY(10) + 'T14:00', estimator: 'Demo Estimator', pm: 'Demo PM', gc: 'Demo Builders Inc', type: 'Commercial', scope: 'Interior paint, 3 floors.', trades: ['Painting'],
  preBid: DAY(4) + 'T09:30', preBidLocation: 'Main lobby', preBidMandatory: true, questionsDue: DAY(7), bondRequired: true, autoPO: 'K482',
  plansLinks: [{ url: 'https://drive.google.com/drive/folders/demo1', label: 'Plans (Drive)' }],
  files: [{ ref: 'sb:crm-files/leads/plans-a.pdf', name: 'A-101 Plans.pdf', type: 'application/pdf', size: 700 }, { ref: 'sb:crm-files/leads/bidform.pdf', name: 'Bid Form.pdf', type: 'application/pdf', size: 700, category: 'bidform' }] }]);
W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('projectDocs', []);
putRow('jobs', 'j_posted', { id: 'j_posted', title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), postedAt: ago(30), postedBy: OWN, poNumber: 'Q900', tradesSought: 'Painting', pmId: SID(OWN), estimatorId: SID(OWN) }, { job_id: 'j_posted' });

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const errs = []; let dialogs = 0;
async function newPage(ctx, tag){
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/');
  return p;
}
const inputAfter = (p, label) => p.locator(`xpath=//label[contains(normalize-space(.), "${label}")]/following-sibling::*[self::input or self::select or self::textarea][1]`).first();
async function addJob(p){ await p.click('[data-nav="addJob"]'); await p.waitForSelector('text=Project Title', { timeout: 20000 }); }
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };

const browser = await PW.chromium.launch();
try {
  /* ── 1. desktop: Use this → filled → Save → linked ── */
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const A = await newPage(ctx, 'desktop');
  await W.bidsLogin(A, OWN, 'Pass-0');
  await A.waitForSelector('[data-nav="addJob"]', { timeout: 30000 });
  await addJob(A);
  await inputAfter(A, 'Project Title').fill('oak court clinic');
  const card = await until(() => A.$('[data-bsfill-cand="lead:L1"]'), 15000);
  ok('1a typing a title shows "Matches in the CRM" with the open lead', !!card && /Matches in the CRM/.test(await A.innerText('[data-bsfill="matches"]')));
  await shot(A, '1a_matches');
  await A.click('[data-bsfill-use="lead:L1"]');
  await A.waitForSelector('[data-bsfill="linked"]', { timeout: 10000 });
  const v = {
    title: await inputAfter(A, 'Project Title').inputValue(), address: await inputAfter(A, 'Project Address').inputValue(), due: await inputAfter(A, 'Bid Due Date').inputValue(),
    ourDue: await A.inputValue('[data-bsfill-f="ourDue"]'), ourT: await A.inputValue('[data-bsfill-f="ourDueTime"]'), walk: await A.inputValue('[data-bsfill-f="walkDate"]'), walkL: await A.inputValue('[data-bsfill-f="walkLocation"]'),
    mand: await A.isChecked('[data-bsfill-f="walkMandatory"]'), q: await A.inputValue('[data-bsfill-f="questionsDue"]'), gc: await A.inputValue('[data-bsfill-f="ownerGc"]'), pt: await A.inputValue('[data-bsfill-f="projectType"]'),
    bond: await A.isChecked('[data-bsfill-rq="bond"]'), scope: await A.locator('xpath=//label[contains(., "Or type scope")]/following-sibling::textarea[1]').first().inputValue().catch(() => ''),
    est: await inputAfter(A, 'Estimator').inputValue(), pm: await inputAfter(A, 'Project Manager').inputValue(),
  };
  ok('1b Use this fills title, address, sub due, our due + time, site walk (date, place, mandatory), questions due, owner / GC, project type, bond, estimator, PM',
    v.title === 'Demo Oak Court Clinic' && v.address === '2817 Demo Oaks Ct, Memphis, TN' && v.due && v.due < DAY(10) && v.ourDue === DAY(10) && v.ourT === '14:00' && v.walk === DAY(4) && v.walkL === 'Main lobby' && v.mand
      && v.q === DAY(7) && v.gc === 'Demo Builders Inc' && v.pt === 'commercial' && v.bond && v.est === SID(EST) && v.pm === SID(PM), v);
  const linked = await A.innerText('[data-bsfill="linked"]');
  ok('1c the link is shown with the CRM files (bid form 🔒 staff only) and the plan link; trades only suggested', /Linked to the CRM lead/.test(linked) && /A-101 Plans/.test(linked) && /Bid Form/.test(linked) && /Staff only/.test(linked) && /drive\.google/.test(linked)
    && !!(await A.$('[data-bsfill-trade="Painting"]')), linked);
  ok('1d no customer phone / e-mail anywhere on the form', !/901-555-0100|customer@example/.test(await A.evaluate(() => document.body.innerText)));
  await shot(A, '1b_filled');
  const n0 = rowsOf('jobs').length;
  await A.click('xpath=//button[normalize-space(.)="Save"]');
  const saved = await until(() => rowsOf('jobs').map(r => r.data).find(j => j && j.crmLeadId === 'L1' && ((rowData('plans/' + j.id) || {}).items || []).length === 2), 25000);
  ok('1e Save → ONE bid job linked to the CRM lead, the lead\'s PO, the CRM files copied (bid form staff only)', !!saved && rowsOf('jobs').length === n0 + 1 && saved.poNumber === 'K482'
    && ((rowData('plans/' + saved.id) || {}).items || []).some(x => x.name === 'Bid Form.pdf' && x.vis === 'staff') && saved.siteWalk && saved.siteWalk.mandatory === true && saved.ourDue === DAY(10),
    saved ? { po: saved.poNumber, plans: rowData('plans/' + saved.id) } : rowsOf('jobs').map(r => r.data && r.data.title));

  /* ── 2. already on the portal ── */
  await addJob(A);
  await inputAfter(A, 'Project Title').fill('Demo Cedar Bank Remodel');
  await until(() => A.$('[data-bsfill-portal="j_posted"]'), 15000);
  ok('2a a job already on the portal → "Already on the portal — open it"', /Already on the portal — open it/.test(await A.innerText('[data-bsfill-portal="j_posted"]')));
  await inputAfter(A, 'Project Address').fill('42 Demo Cedar Drive');
  await inputAfter(A, 'Bid Due Date').fill(DAY(9));
  const n1 = rowsOf('jobs').length;
  await A.click('xpath=//button[normalize-space(.)="Save"]');
  await until(() => A.$('[data-bsfill-dup="j_posted"]'), 10000);
  await sleep(800);
  ok('2b Save anyway → refused inline (no popup), no second job', !!(await A.$('[data-bsfill-dup="j_posted"]')) && rowsOf('jobs').length === n1 && dialogs === 0);
  await shot(A, '2b_dup');
  await A.click('[data-bsfill-dupopen="j_posted"]');
  await sleep(1500); await shot(A, '2c_open');
  const opened = await until(async () => /Demo Cedar Bank Remodel/i.test(await A.evaluate(() => document.body.innerText)) && !(await A.$('[data-bsfill="matches"]')), 10000);
  ok('2c "open it" opens the job already on the portal', !!opened);

  /* ── 3. nothing alike → as before ── */
  await A.click('[data-nav="addJob"]').catch(() => {}); await sleep(300);
  if (!(await A.$('text=Project Title'))) { await A.goto('https://bids.test/'); await A.waitForSelector('[data-nav="addJob"]', { timeout: 30000 }); await addJob(A); }
  await inputAfter(A, 'Project Title').fill('Brand New Unrelated Shed');
  await sleep(1500);
  ok('3a nothing alike → no matches box', !(await A.$('[data-bsfill="matches"]')) && !(await A.$('[data-bsfill="linked"]')));
  await inputAfter(A, 'Bid Due Date').fill(DAY(9));
  const n2 = rowsOf('jobs').length;
  await A.click('xpath=//button[normalize-space(.)="Save"]');
  const plain = await until(() => rowsOf('jobs').map(r => r.data).find(j => j && j.title === 'Brand New Unrelated Shed'), 15000);
  ok('3b it saves as before (no CRM link)', !!plain && rowsOf('jobs').length === n2 + 1 && !plain.crmLeadId && !plain.crmLinkedVia, plain);
  await ctx.close();

  /* ── 4. phone ── */
  const pc = await W.bidsCtx(browser, BUILD, F, 'phone');
  const P = await newPage(pc, 'phone');
  await W.bidsLogin(P, EST, 'Pass-1');
  await P.waitForSelector('[data-nav="addJob"]', { timeout: 30000 }).catch(() => {});
  const nav = await P.$('[data-nav="addJob"]');
  if (nav) { await nav.click(); await P.waitForSelector('text=Project Title', { timeout: 20000 }); }
  await inputAfter(P, 'Project Address').fill('2817 Demo Oaks Court');
  await until(() => P.$('[data-bsfill-cand="lead:L1"]'), 15000);
  const layout = await P.evaluate(() => {
    const box = document.querySelector('[data-bsfill="matches"]'), cards = [...box.querySelectorAll('[data-bsfill-cand],[data-bsfill-portal]')];
    const xs = new Set(cards.map(c => Math.round(c.getBoundingClientRect().left)));
    const bg = [box, ...cards, ...box.querySelectorAll('button')].map(e => getComputedStyle(e).backgroundColor);
    return { oneCol: xs.size === 1, wide: document.documentElement.scrollWidth, vw: window.innerWidth, navy: bg.some(c => /rgb\(20, 6, 101\)|rgb\(31, 15, 125\)|rgb\(10, 3, 56\)/.test(c)) };
  });
  ok('4a phone: one column, no sideways scroll, no navy in the box', layout.oneCol && layout.wide <= layout.vw + 1 && !layout.navy, layout);
  const c1 = await P.innerText('[data-bsfill-cand="lead:L1"]');
  ok('4b the lead is on the portal now (saved in 1) → "Already on the portal — open it", no "Use this"', /Already on the portal — open it/.test(c1) && !(await P.$('[data-bsfill-use="lead:L1"]')), c1);
  const l2 = await P.evaluate(() => ({ wide: document.documentElement.scrollWidth, vw: window.innerWidth }));
  ok('4c phone: the form stays one screen wide', l2.wide <= l2.vw + 1, l2);
  await shot(P, '4_phone');
  await pc.close();
  ok('5 no popups, no page errors', dialogs === 0 && !errs.length, { dialogs, errs });
} finally { await browser.close(); }
const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
