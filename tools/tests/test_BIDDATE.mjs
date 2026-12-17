// test_BIDDATE.mjs <build-dir> — patch BIDDATE (owner 12/14, a "Job assignments" message: "… bid due Sun 11/15/2026 …" in
// "📥 Unsorted — pick a job": "I know that bid date is incorrect.")
//   A. the reader (biddate-core.js + _lib/bid-due.js): labelled bid dates are preferred over a plan / pre-bid date; a bare "11/15" (no year),
//      an unlabelled date, a weekend, a holiday, a date already past when read, documents that disagree → flagged; a person's date / a
//      confirmed date → never flagged; the sentence is the labelled one
//   B. the server's messages (_lib/jobassign.js leadNotice, _lib/smsalert.js / bid-alerts wording): a flagged date → "bid date needs
//      checking", never the date as fact; a good date → stated; the notice is filed on the lead (leadId / onLead)
//   C. the CRM: the lead shows "⚠ Check bid date (read as …)" + the sentence + ✓ It's right / ✏️ Correct it; ✓ It's right keeps the
//      date as a person's date (no flag after); a good lead has no flag; nothing stored changes on view
//   D. 💬 Messages: the lead's assignment notice (pid = the lead, or only a "#leads&lead=…" link) is NOT in Unsorted — it is on the lead
//      ("💬 Messages on this lead") and in "📋 Lead threads", worded "bid date needs checking"; Unsorted keeps the job-less text, its
//      picker says "Pick a job or lead…" and offers leads; Move to a lead files it there; the Move button is not navy; no dialogs/errors
// Usage: NODE_PATH=/opt/node22/lib/node_modules node tools/tests/test_BIDDATE.mjs <build-dir>   (mock data only)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. the reader');
const C = require(path.join(BUILD, 'biddate-core.js'));
const BD = require(path.join(BUILD, 'netlify/functions/_lib/bid-due.js'));
const T1 = 'Plans dated 11/15/2026. Pre-bid meeting December 3, 2026 at 10 AM.\nBids due: Thursday, January 14, 2027 at 2:00 PM CST';
let tx = BD.findDue(T1, { ref: '2026-12-10' }), ck = BD.checkAi(T1, '2026-11-15', tx);
ok(ck.due === '2027-01-14T14:00' && /Bids due: Thursday, January 14/.test(ck.snippet) && !ck.flags.length, 'the labelled "Bids due" date wins over the plan date the AI picked; the sentence is the labelled one', ck);
ck = BD.checkAi('Plans dated 11/15/2026. Pre-bid meeting December 3, 2026.', '2026-11-15', { due: '' });
ok(ck.due === '2026-11-15' && ck.flags.indexOf('notbid') >= 0, 'only the AI\'s date, next to "Plans dated" → kept but flagged (not the bid date\'s words)', ck);
tx = BD.findDue('Demo Clinic Reroof\nDue 11/15', { ref: '2026-12-10' }); ck = BD.checkAi('Demo Clinic Reroof\nDue 11/15', '', tx);
ok(ck.due === '2026-11-15' && ck.flags.indexOf('noYear') >= 0 && ck.flags.indexOf('unlabeled') >= 0, 'a bare "Due 11/15" (no year) → flagged noYear + weak label', ck);
tx = BD.findDue('Bid Date: January 14, 2027 2:00 PM\nBids due January 21, 2027 at 2 PM', { ref: '2026-12-10' }); ck = BD.checkAi('Bid Date: January 14, 2027 2:00 PM\nBids due January 21, 2027 at 2 PM', '', tx);
ok(ck.flags.indexOf('conflict') >= 0, 'two labelled bid dates that disagree → conflict', ck);
const lead = { id: 'LEADIN-abc1', bidDue: '2026-11-15', inboxId: 'LI-abc1', inboxAt: '2026-12-10T15:00:00Z', dueSnippet: 'Plans dated 11/15' };
let v = C.check(lead);
ok(v.flag && v.flags.some(f => f.k === 'past') && v.flags.some(f => f.k === 'weekend' && /Sunday/.test(f.txt)), 'the reported case: already past when read + a Sunday', v.flags);
ok(C.check(Object.assign({}, lead, { bidDue: '2026-11-26' })).flags.some(f => f.k === 'holiday' && /Thanksgiving/.test(f.txt)), 'Thanksgiving → holiday');
ok(!C.check(Object.assign({}, lead, { bidDueManual: true })).flag, 'a date a person typed / corrected → never flagged');
ok(!C.check(Object.assign({}, lead, { bidDueConfirmed: { due: '2026-11-15', by: 'Demo Staff' } })).flag, 'a confirmed date → not flagged');
ok(C.check(Object.assign({}, lead, { bidDueConfirmed: { due: '2026-11-14' } })).flag, 'a confirmation of a different date does not carry over');
ok(!C.check({ id: 'L-typed', bidDue: '2027-01-16', createdAt: '2026-12-01T10:00:00Z' }).flag, 'a hand-made lead\'s own date (no machine reading) is not second-guessed');
ok(!C.check({ id: 'LEADIN-good', bidDue: '2027-01-14T14:00', inboxAt: '2026-12-10T15:00:00Z', dueSnippet: 'Bids due: Thursday, January 14, 2027 at 2:00 PM' }).flag, 'a labelled weekday date after the read day → no flag');
v = C.check({ id: 'LEADIN-c', bidDue: '2027-01-14', inboxAt: '2026-12-10', bidFull: { f: { bidDue: { v: { date: '2027-01-14' }, src: 'E-mail', text: 'Bids due Jan 14', conflicts: [{ day: '2027-01-21', doc: 'ITB.pdf p.2', text: 'Bids will be received until January 21, 2027' }] } } } });
ok(v.flag && v.flags.some(f => f.k === 'conflict' && /ITB\.pdf p\.2/.test(f.txt)), 'documents that disagree → "ITB.pdf p.2 says …"', v.flags);
ok(C.phrase(lead, x => x) === 'bid date needs checking' && C.phrase({ id: 'LEADIN-good', bidDue: '2027-01-14T14:00', inboxAt: '2026-12-10', dueSnippet: 'Bids due January 14' }, x => 'Thu 1/14') === 'bid due Thu 1/14', 'phrase(): flagged → "bid date needs checking"; good → the date');

console.log('B. the server\'s messages');
const JA = require(path.join(BUILD, 'netlify/functions/_lib/jobassign.js'));
const posted = [];
JA._D.kvCas = async (k, f) => f({}); JA._D.post = async m => { posted.push(m); return true; }; JA._D.target = async () => 'crm';
JA._D.people = async () => ({ users: [{ id: 'u9', name: 'Demo Estimator', email: 'est@grayco-cs.com', role: 'Estimator', active: true }], staff: [{ name: 'Demo Estimator', email: 'est@grayco-cs.com', role: 'Estimator', active: true }] });
JA._D.now = () => Date.parse('2026-12-11T16:00:00Z');
await JA.leadNotice(Object.assign({ name: 'Demo Clinic Reroof', estimator: 'Demo Estimator', estimatorEmail: 'est@grayco-cs.com' }, lead), 'est@grayco-cs.com', { byName: 'Demo Owner' });
let pm = posted[0] || {};
ok(/bid date needs checking/.test(pm.text) && !/11\/15/.test(pm.text) && pm.leadId === 'LEADIN-abc1' && pm.onLead === 'LEADIN-abc1', 'leadNotice: a flagged date → "⚠ bid date needs checking" (no date stated); filed on the lead', pm);
await JA.leadNotice({ id: 'LEADIN-good', name: 'Demo Good Bid', bidDue: '2027-01-14T14:00', inboxAt: '2026-12-10T15:00:00Z', dueSnippet: 'Bids due: Thursday, January 14, 2027 at 2:00 PM', estimator: 'Demo Estimator', estimatorEmail: 'est@grayco-cs.com' }, 'est@grayco-cs.com', {});
pm = posted[1] || {};
ok(/bid due Thu 1\/14\/2027 2:00 PM/.test(pm.text), 'leadNotice: a good date is stated', pm.text);
ok(/bid date needs checking/.test(JA.textBody({ role: 'est', title: 'Demo', due: 'Sun 11/15/2026', dueCheck: true, link: 'https://x/#leads' })), 'the text: "bid date needs checking"');

console.log('C/D. the CRM');
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const O1 = 'wjohnson@grayco-cs.com';
const at0 = '2026-12-10T15:00:00.000Z';
resetCloud();
cset('users', [{ id: 'u1', name: ACCOUNTS[O1].name, email: O1, role: 'Admin', payType: 'owner', active: true }, { id: 'u9', name: 'Demo Estimator', email: 'est@grayco-cs.com', role: 'Estimator', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Warehouse Repairs', client: 'Demo Client', address: '1 Demo St', status: 'Active', autoPO: 'A900' }]);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'Other', city: 'Demo City', state: 'TN' }, o);
cset('leads', [
  L('LEADIN-abc1', { name: 'Demo Clinic Reroof', bidDue: '2026-11-15', inboxId: 'LI-abc1', inboxAt: at0, dueSnippet: 'Plans dated 11/15', estimator: 'Demo Estimator' }),
  L('LEADIN-good', { name: 'Demo Library Bid', bidDue: '2027-01-14T14:00', inboxId: 'LI-good', inboxAt: at0, dueSnippet: 'Bids due: Thursday, January 14, 2027 at 2:00 PM' }),
  L('LEADIN-link', { name: 'Demo Depot Bid', bidDue: '2027-01-20T10:00', inboxId: 'LI-link', inboxAt: at0, dueSnippet: 'Proposals due January 20, 2027 at 10 AM' })]);
const msgs = [
  { id: 'M_ASG_1', pid: 'LEADIN-abc1', authorId: 'job-assign', authorName: 'Job assignments', source: 'job-assign', at: '2026-12-11T16:00:00.000Z', link: 'https://crm.grayco-cs.com/#leads&lead=LEADIN-abc1',
    text: '📌 @Demo Estimator — you are the Estimator on the lead “Demo Clinic Reroof” · bid due Sun 11/15/2026 · assigned by Demo Owner. They said: (Other · Demo City, TN) Open: https://crm.grayco-cs.com/#leads&lead=LEADIN-abc1' },
  { id: 'M_ASG_2', pid: 'bidjob:BJ7', authorId: 'job-assign', authorName: 'Job assignments', source: 'job-assign', at: '2026-12-11T17:00:00.000Z',
    text: '📌 @Demo Estimator — you are the Estimator on the lead “Demo Depot Bid” · bid due Wed 1/20/2027 10:00 AM. Open: https://crm.grayco-cs.com/#leads&lead=LI-link' },
  { id: 'M_TXT_3', pid: '', authorId: 'sms:9015550123', authorName: 'Texter', at: '2026-12-12T15:00:00.000Z', dir: 'in', text: 'Demo text with no job yet' }];
cset('gc_job_messages', msgs);

const OPEN = [];
try {
  const c = await computer('owner1', { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); OPEN.push(c);
  await signIn(c, O1, 15000);
  await waitFor(c, () => typeof window._setView === 'function' && !!window._gcBidDate && !!window._gcLA && (window._crm && window._crm.leads || []).length >= 3 && (window._crm.projects || []).length >= 1, null, 40000);
  await sleep(2500);
  await c.ev(m => { try { const cur = JSON.parse(localStorage.getItem('gc_job_messages') || '[]'); if (!cur.some(x => x && x.id === 'M_ASG_1')) localStorage.setItem('gc_job_messages', JSON.stringify(cur.concat(m))); } catch (e) {} }, msgs);
  const before = JSON.stringify((cget('leads') || []).map(l => [l.id, l.bidDue, !!l.bidDueManual]));

  console.log(' C. the lead');
  await c.ev(() => window._setView('leads')); await sleep(1500);
  await c.ev(() => window._gcOpenLead('LEADIN-abc1')); await sleep(2500);
  let box = await c.ev(() => { const b = document.querySelector('.gcbd[data-gcbd="LEADIN-abc1"]'); const dr = document.getElementById('gcl-drawer'); const due = dr ? dr.innerText : [...document.querySelectorAll('.due')].map(d => d.textContent).join(' | '); return b ? { text: b.innerText, due, btns: [...b.querySelectorAll('button')].map(x => x.textContent) } : { due }; });
  ok(box.text && /Check bid date/.test(box.text) && /Sunday/.test(box.text) && /already past when it was read/.test(box.text) && /Plans dated 11\/15/.test(box.text), 'the lead: "⚠ Check bid date" with why (past when read, a Sunday) and the sentence', box);
  ok(/⚠ Check bid date \(read as Sun 11\/15\/2026\)/.test(box.due), 'the due line says "⚠ Check bid date (read as …)" — not the date as fact', box.due);
  ok(box.btns && box.btns.includes('✓ It\'s right') && box.btns.includes('✏️ Correct it'), 'one tap: ✓ It\'s right / ✏️ Correct it', box.btns);
  const lm = await c.ev(() => { const s = document.querySelector('.gclm[data-gclm="LEADIN-abc1"]'); return s ? s.innerText : ''; });
  ok(/Messages on this lead \(1\)/.test(lm) && /bid date needs checking/.test(lm) && !/11\/15\/2026/.test(lm), 'the lead pane: "💬 Messages on this lead" holds the assignment notice, worded "bid date needs checking"', lm);
  ok(JSON.stringify((cget('leads') || []).map(l => [l.id, l.bidDue, !!l.bidDueManual])) === before, 'viewing changed nothing stored');
  await c.page().screenshot({ path: SHOTS + 'biddate_lead.png' });
  await c.ev(() => window._gcOpenLead('LEADIN-good')); await sleep(2000);
  ok(await c.ev(() => !document.querySelector('.gcbd[data-gcbd="LEADIN-good"]')), 'a good lead: no flag');
  await c.ev(() => window._gcOpenLead('LEADIN-abc1')); await sleep(2000);
  await c.ev(() => { const b = document.querySelector('[data-gcbd-ok="LEADIN-abc1"]'); if (b) b.click(); }); await sleep(3500);
  const cf = (cget('leads') || []).find(l => l.id === 'LEADIN-abc1') || {};
  ok(cf.bidDueConfirmed && cf.bidDueConfirmed.due === '2026-11-15' && cf.bidDueManual === true && cf.bidDue === '2026-11-15', '✓ It\'s right: kept as a person\'s date (bidDueManual + bidDueConfirmed), the date itself unchanged', { c: cf.bidDueConfirmed, m: cf.bidDueManual });
  ok(!C.check(cf).flag, 'after ✓: no flag (and the server\'s re-reads leave a person\'s date alone)');

  console.log(' D. 💬 Messages');
  await c.ev(() => window._setView('messages')); await sleep(2500);
  const ms = await c.ev(() => {
    const un = document.querySelector('.gc-qa-unsorted'), lt = document.querySelector('.gclt');
    const sel = un && un.querySelector('[data-qa-pick]'), mv = un && un.querySelector('[data-qa-move]');
    if (sel) sel.focus();   /* MSGCLEAR: the picker is filled when it is opened (a tap / focus) */
    return { un: un ? [...un.querySelectorAll('.gc-qa-urow')].map(r => r.innerText.split('\nPick a job')[0]).join(' || ') : '', head: un ? (un.querySelector('b') || {}).textContent : '', lt: lt ? lt.innerText : '', ltHtml: lt ? lt.innerHTML : '', first: sel ? sel.options[0].textContent : '', leadOpts: sel ? [...sel.querySelectorAll('optgroup[label="Leads"] option')].map(o => o.value) : [],
      mvBg: mv ? getComputedStyle(mv).backgroundColor : '' };
  });
  ok(/Unsorted — pick a job or lead \(1\)/.test(ms.head) && /Demo text with no job yet/.test(ms.un) && !/Job assignments|Demo Clinic Reroof/.test(ms.un), 'Unsorted keeps only the job-less text — the lead\'s notices are not there', ms.un);
  ok(/Lead threads \(2\)/.test(ms.lt) && /Demo Clinic Reroof/.test(ms.ltHtml) && /Demo Depot Bid/.test(ms.ltHtml), '"📋 Lead threads": both leads (one by its pid, one only by its "#leads&lead=LI-…" link)', ms.lt);
  ok(ms.first === 'Pick a job or lead…' && ms.leadOpts.includes('lead:LEADIN-good'), 'the picker: "Pick a job or lead…" and offers leads', ms);
  const navy = /rgb\((27, 22, 64|36, 25, 104|15, 36, 64|30, 58, 138)\)/;
  ok(ms.mvBg && !navy.test(ms.mvBg), 'the Move button is not navy', ms.mvBg);
  await c.ev(() => { const d = document.querySelector('.gclt'); if (d) d.open = true; }); await sleep(300);
  await c.page().screenshot({ path: SHOTS + 'biddate.png' });
  await c.ev(() => { const un = document.querySelector('.gc-qa-unsorted'); const sel = un.querySelector('[data-qa-pick]'); sel.value = 'lead:LEADIN-good'; un.querySelector('[data-qa-move]').click(); }); await sleep(2500);
  const mv = await c.ev(() => { const m = JSON.parse(localStorage.getItem('gc_job_messages') || '[]').find(x => x.id === 'M_TXT_3'); return { onLead: m && m.onLead, un: (window._gcMsgUnsorted() || []).length, on: window._gcBidDate.leadMsgs('LEADIN-good').map(x => x.id) }; });
  ok(mv.onLead === 'LEADIN-good' && mv.un === 0 && mv.on.includes('M_TXT_3'), 'Move to a lead: the text is filed on that lead\'s thread; Unsorted is empty', mv);
  ok(c.dialogs.length === 0, 'no alert / confirm / prompt', c.dialogs);
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);

  console.log(' E. phone');
  const m = await computer('phone', { build: BUILD, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); OPEN.push(m);
  await signIn(m, O1, 15000);
  await waitFor(m, () => typeof window._setView === 'function' && !!window._gcBidDate && (window._crm && window._crm.leads || []).length >= 3, null, 40000);
  await sleep(2500); await m.ev(() => window._setView('leads')); await sleep(1200); await m.ev(() => window._gcOpenLead('LEADIN-link')); await sleep(2000);
  const hs = await m.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok(hs, 'phone: no sideways page scroll on the lead');
  await m.page().screenshot({ path: SHOTS + 'biddate_phone.png' });
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
