// test_LSAPMBTN.mjs <build-dir> — patch LSAFLOW2 (owner 11/19): the PM marks his Google LSA lead in the Leads section of the app.
// Offline harness (made-up people, numbers and links; the server answers are fakes that record what the page sends):
//   phone (390 px) and desk: the office said Good, the PM calls and it is a salesman (12/29): 👎 in the bar he can see → why → ?lsamark bad + the reason →
//   ⚖️ Dispute in Google (the lead's own link) and ✓ Disputed in Google → ?lsamark disputed → closed; another PM's lead: nothing to press; no page errors.
import * as LBT from './lib/leadbtn.mjs';   /* LEADBTN: small buttons that open a list */
import { computer, signIn, sleep, cset, resetCloud, waitFor, onFn } from './lib/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const build = process.argv[2];
const at = new Date().toISOString();
function seed(){
  resetCloud();
  cset('users', [{ id: 'u-wesley', name: 'Ann Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u-pm2', name: 'Other PM', email: 'other@grayco-cs.com', role: 'Project Manager', active: true }]);
  cset('leads', [
    { id: 'LEADIN-p1', inboxId: 'LI-p1', name: 'Cus Tomer', phone: '(901) 555-7001', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'good', pm: 'Demo PM', pmEmail: 'pm@grayco-cs.com', assignee: 'Demo PM', assigneeEmail: 'pm@grayco-cs.com', assignedTo: 'Demo PM', estimator: 'Demo PM', leadExtra: { leadSource: 'Google LSA', lsaLink: 'https://c.gle/DEMOPM1' }, stage: 'New Lead', createdAt: at, updatedAt: at },
    { id: 'LEADIN-p2', inboxId: 'LI-p2', name: 'Not Mine', phone: '(901) 555-7002', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'good', pm: 'Other PM', pmEmail: 'other@grayco-cs.com', assignee: 'Other PM', assignedTo: 'Other PM', stage: 'New Lead', createdAt: at, updatedAt: at },
    { id: 'L-web', name: 'Web Person', source: 'Website', stage: 'New Lead', pm: 'Demo PM', assignee: 'Demo PM', assignedTo: 'Demo PM', estimator: 'Demo PM', createdAt: at, updatedAt: at }]);
}
let MINE = null; const POSTS = [];
function resetMine(){ MINE = [{ id: 'LI-p1', code: 'P7Q2', check: 'good', link: 'https://c.gle/DEMOPM1', pm: 'Demo PM', pmEmail: 'pm@grayco-cs.com', disputed: '', disputedBy: '' }]; POSTS.length = 0; }
onFn('texts', ({ query, body }) => {
  if (query.lsamine) return { ok: true, items: MINE };
  if (query.lsamark) { POSTS.push(body); const x = MINE.find(y => y.id === body.leadId);
    if (x && body.verdict === 'bad') x.check = 'bad';
    if (x && body.verdict === 'disputed') { x.check = 'bad'; x.disputed = new Date().toISOString(); x.disputedBy = 'Demo PM'; }
    return { ok: true, code: 'P7Q2', verdict: body.verdict, link: 'https://c.gle/DEMOPM1', saved: { item: x ? { lsaDisputedAt: x.disputed, lsaDisputedBy: x.disputedBy } : null } }; }
  if (query.lsaleads) return { __s: 403, ok: false, error: 'Only an admin or the office can do this.' };
  return { ok: true };
});
const OPEN = [];
async function run(label, mobile){
  seed(); resetMine();
  const P = await computer('PM-' + label, { build, mobile }); OPEN.push(P);
  ok(label + ': the PM signs in', await signIn(P, 'pm@grayco-cs.com', 20000));
  await sleep(5000); await P.ev(() => window._setView('leads')); await sleep(3500);
  const rows = await waitFor(P, () => { const r = [...document.querySelectorAll('#gc-leads-hub [data-gcl-id]')].map(x => x.getAttribute('data-gcl-id')); return r.includes('LEADIN-p1') ? r : null; }, null, 15000);
  ok(label + ': his Google lead is on his Leads list', !!rows && rows.includes('LEADIN-p1'), rows || await P.ev(() => [...document.querySelectorAll('#gc-leads-hub [data-gcl-id]')].map(x => x.getAttribute('data-gcl-id'))));
  await P.ev(() => window._gcLsaPm && window._gcLsaPm.load()); await sleep(500);
  await P.ev(() => window._gcLeadsHub.open('LEADIN-p1'));
  const see = () => P.ev(() => { const b = document.querySelector('#gcl-drawer #gc-lsa-dispute'), l = window._crm.leads.find(x => x.id === 'LEADIN-p1') || {}; if (!b) return null; const v = k => { let x = b.querySelector('[data-lsa-b="' + k + '"]'), g = x && x.closest('.lb-g'); x = g || x; return x && x.getClientRects().length ? Math.round(x.getBoundingClientRect().height) : 0; }, a = b.querySelector('a[target="_blank"]');
    return { t: b.innerText.replace(/\s+/g, ' '), good: v('good'), bad: v('bad'), disp: (x => x && x.getClientRects().length ? Math.round(x.getBoundingClientRect().height) : 0)(b.querySelector('[data-lsa2="btn"]')), href: a && a.getAttribute('href'), wide: document.documentElement.scrollWidth <= innerWidth + 1, l: { chk: l.lsaCheck, why: l.lsaReason, by: l.lsaReasonBy, at: l.lsaReasonAt, d: l.lsaDisputedAt, ok: l.lsaPmOkAt }, toast: [...document.querySelectorAll('[role=status]')].map(x => x.textContent).join(' | ') }; });
  let b0 = null; for (let i = 0; i < 40 && !(b0 && b0.bad); i++) { await sleep(500); b0 = await see(); }
  ok(label + ': the office said Good; the PM who calls can still press 👎 Bad lead (a big button he can see)', b0 && /Good lead/.test(b0.t) && b0.bad >= 28 && b0.wide, b0);
  await LBT.press(P.page(), '#gc-lsa-dispute [data-lsa-b="bad"]'); await sleep(600);
  const bw = await P.ev(() => { const b = document.querySelector('#gcl-drawer .gc-bw'); return b ? { n: b.querySelectorAll('[data-bw-pick]').length, seen: b.getClientRects().length } : null; });
  ok(label + ': 👎 opens the reason box (quick picks + type your own), not a pop-up', bw && bw.n >= 5 && bw.seen && !P.dialogs.length, { bw, d: P.dialogs });
  await P.page().fill('#gcl-drawer .gc-bw [data-bw-txt]', 'selling solar panels'); await P.page().click('#gcl-drawer .gc-bw [data-bw-save]'); await sleep(2600);
  const b1 = await see();
  ok(label + ': the typed reason → ?lsamark { LI-p1, bad, the reason }, once', POSTS.filter(p => p.leadId === 'LI-p1' && p.verdict === 'bad' && p.reason === 'selling solar panels').length === 1, POSTS);
  ok(label + ': the lead is BAD with who and when; the bar: ⚖️ Dispute in Google (its own link) + ✓ one Disputed button', b1 && b1.l.chk === 'bad' && b1.l.why === 'selling solar panels' && !!b1.l.by && !!b1.l.at && b1.href === 'https://c.gle/DEMOPM1' && b1.disp >= 28 && !b1.bad && /Marked bad/.test(b1.t), b1);
  ok(label + ': the lead page says "👎 BAD LEAD … selling solar panels"', await P.ev(() => { const b = document.querySelector('#gcl-drawer #gc-bad-why'); return !!b && /BAD LEAD/i.test(b.textContent) && /selling solar panels/.test(b.textContent); }));
  if (process.env.GC_SHOTS) await P.page().screenshot({ path: process.env.GC_SHOTS + '/pm_bad_' + label + '.png' });
  await P.page().click('#gc-lsa-dispute [data-lsa2="btn"]'); await sleep(2600); const d1 = await see();
  ok(label + ': ✓ Disputed → ?lsamark { LI-p1, disputed }; "Disputed in Ads … closed", no button left', POSTS.some(p => p.leadId === 'LI-p1' && p.verdict === 'disputed') && d1 && /Marked bad and closed/.test(d1.t) && /Disputed in Ads/.test(d1.t) && !!d1.l.d && !d1.bad && !d1.disp && !d1.good, d1);
  await P.ev(() => window._gcLeadsHub.open('LEADIN-p2')); await sleep(2000);
  ok(label + ': another PM\'s Google lead — nothing to press', await P.ev(() => ![...document.querySelectorAll('#gcl-drawer [data-lsa-b]')].some(x => x.getClientRects().length && window._crm.leads.find(l => l.id === 'LEADIN-p2'))));
  await P.ev(() => window._gcLeadsHub.open('L-web')); await sleep(2000);
  ok(label + ': a website lead — no bar', await P.ev(() => !document.querySelector('#gcl-drawer #gc-lsa-pm')));
  ok(label + ': no alert / confirm / prompt', !P.dialogs.length, P.dialogs);
  ok(label + ': no page errors', !P.errs.length, P.errs);
  await P.close(); OPEN.length = 0;
}
try {
  await run('phone', true);
  await run('desk', false);
} catch (e) { ok('crash: ' + (e && e.stack), false); }
for (const x of OPEN) { try { await x.close(); } catch (e) {} }
const nF = R.filter(x => !x).length;
console.log(nF ? 'FAILED ' + (R.length - nF) + '/' + R.length : 'LSAPMBTN ' + R.length + '/' + R.length);
process.exit(nF ? 1 : 0);
