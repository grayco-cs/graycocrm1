// test_LEADMAKE.mjs <build-dir> — patch LEADMAKE (owner 11/30: "Well yes I want to send to pm but don't make it a lead unless he makes it one,
// yes good Google lsa until marked good or bad"). Offline harness, made-up people / numbers / leads; the server answers are fakes.
//   1. a PM (by role): the lead the 5 PM rule sent to him is NOT on his Leads list (rows / stage counts) — it is in the "📨 Waiting" strip;
//      a lead sent to another PM is not his to see; his lead's page: "📨 Sent to <PM> — waiting for them" with ✅ Make it a lead / ✕ Not a lead;
//      ✕ Not a lead → the reason inline (no pop-up) → archived with the reason (never deleted);
//   2. an admin, desk: the old auto-made Google LSA lead (LEADIN-a62a91ac75182360 shape: pending, hold auto / auto, a PM) and an auto-sent
//      website lead are off the list / stage counts and in the strip; GOODJOB makes no job of either; the Google lead's page shows
//      "⏳ Google LSA — waiting, not marked yet" with 👍 Good / 👎 Bad and the LSA bar says "Waiting — not marked yet" (a screenshot,
//      device scale 2); ✅ Make it a lead on the website lead → it is a lead (on the list, lwMade stamped in _fe); 👍 Good on the Google lead
//      posts ?lsamark verdict good and it is a lead;
//   3. no blocking dialogs, no page errors.
// Usage: node test_LEADMAKE.mjs <dir with index.html> [screenshot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const build = process.argv[2], SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_LEADMAKE.mjs <dir with index.html> [screenshot dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM', role: 'staff' };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const AUTOH = at => ({ state: 'auto', name: 'Demo PM', email: mail('u-pm'), field: 'pm', label: 'Default PM', k: 'default', until: at, at, doneAt: at, doneBy: 'auto' });
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-nick', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true },
    { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true },
    { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true }]);
  cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 18000, createdAt: ago(400), updatedAt: ago(30) }]);
  const t5 = ago(2);
  cset('leads', [
    { id: 'LEADIN-a62a91ac75182360', inboxId: 'LI-a62a91ac75182360', name: 'Google LSA caller (901) 555-0142', contactName: 'Lisa Caller', phone: '(901) 555-0142', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true,
      leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' }, stage: 'New Lead', leadKind: 'Residential', pm: 'Demo PM', pmEmail: mail('u-pm'), assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: t5, autoAssignedAt: t5, hold: AUTOH(t5), createdAt: ago(5), updatedAt: t5 },
    { id: 'LEADIN-w1', inboxId: 'LI-w1', name: 'Website lead — Cora Tomer', contactName: 'Cora Tomer', phone: '(901) 555-0177', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', leadKind: 'Residential',
      pm: 'Demo PM', pmEmail: mail('u-pm'), assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: t5, autoAssignedAt: t5, hold: AUTOH(t5), createdAt: ago(5), updatedAt: t5 },
    { id: 'LEADIN-w2', inboxId: 'LI-w2', name: 'Website lead — Otto Other', contactName: 'Otto Other', phone: '(901) 555-0178', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', leadKind: 'Residential',
      pm: 'Other PM', pmEmail: 'pm2@grayco-cs.com', assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: t5, autoAssignedAt: t5, hold: Object.assign(AUTOH(t5), { name: 'Other PM', email: 'pm2@grayco-cs.com' }), createdAt: ago(5), updatedAt: t5 },
    { id: 'L-plain', name: 'Demo Kitchen Remodel', contactName: 'Kim Plain', phone: '(901) 555-0190', source: 'Referral', stage: 'New Lead', pm: 'Demo PM', pmEmail: mail('u-pm'), assignedBy: 'Wesley Johnson', assignedAt: ago(20), createdAt: ago(20), updatedAt: ago(20) }]);
}
const ITEMS = [{ id: 'LI-a62a91ac75182360', code: '9ZQH', title: 'Google LSA call', name: 'Lisa Caller', phone: '9015550142', at: ago(5), status: 'imported', check: 'pending', pm: 'Demo PM', pmEmail: mail('u-pm'), call: true, emergency: false, link: '', intake: null, repeats: 0,
  info: { id: 'LI-a62a91ac75182360', phone: '9015550142', callAtLabel: '11/30, 2:04 PM', dur: '1m 52s', job: 'Roofer — roof repair', outcome: 'answered', lsa: true, recs: [] } }];
const POSTS = [];
onFn('texts', ({ query, body }) => {
  if (query.lsaleads) return { ok: true, items: ITEMS, pms: [{ id: 'u-pm', name: 'Demo PM', email: mail('u-pm') }, { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com' }, { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley') }],
    defaultPm: 'u-nick', defaultPmAuto: true, owners: [{ slot: 1, name: 'Wesley Johnson' }, { slot: 2, name: 'Nick Gray' }], admin: true, office: false, assign: true };
  if (query.lsamark) { POSTS.push({ q: 'lsamark', body }); return { ok: true, code: '9ZQH', verdict: body.verdict }; }
  return { ok: true };
});
async function boot(who, acct){
  const A = await computer(who, { build, viewport: { width: 1280, height: 900 } });
  A.acceptConfirm = false;
  const signed = await signIn(A, mail(acct), 20000);
  await waitFor(A, () => !!(window._crm && (window._crm.leads || []).length >= 4 && window._gcLeadsHub && window._gcLeadMake && window._gcLeadWatchCore), null, 90000);
  await sleep(6000);
  await A.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} window._setView('leads'); });
  await sleep(3500);
  ok(signed, who + ': signed in');
  return A;
}
const rows = A => A.ev(() => [...document.querySelectorAll('#gc-leads-hub [data-gcl-id]')].map(r => r.getAttribute('data-gcl-id')));
const strip = A => A.ev(() => { const s = document.getElementById('gc-lm-strip'); return s ? { text: s.innerText, ids: [...s.querySelectorAll('[data-lm-open]')].map(b => b.getAttribute('data-lm-open')) } : null; });
const box = A => A.ev(() => { const b = document.getElementById('gc-lm-box'); return b ? { kind: b.getAttribute('data-lm-kind'), id: b.getAttribute('data-lm-id'), text: b.innerText, btns: [...b.querySelectorAll('button')].filter(x => x.getClientRects().length).map(x => x.textContent.trim()) } : null; });
const lead = (A, id) => A.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const OPEN = [];
try {
  world();
  /* ── 1. the PM ── */
  console.log('1. a PM (by role)');
  const P = await boot('PM', 'u-pm'); OPEN.push(P);
  const pr = await rows(P), ps = await strip(P);
  ok(pr.includes('L-plain') && !pr.includes('LEADIN-w1') && !pr.includes('LEADIN-a62a91ac75182360'), 'the auto-sent leads are not on his Leads list (his own assigned lead is)', pr);
  ok(ps && ps.ids.includes('LEADIN-w1') && ps.ids.includes('LEADIN-a62a91ac75182360') && !ps.ids.includes('LEADIN-w2') && /Sent to Demo PM — waiting for them/.test(ps.text) && /Google LSA — not marked yet/.test(ps.text), 'the 📨 Waiting strip lists the two sent to him (not the other PM\'s)', ps);
  await P.page().locator('#gc-lm-strip [data-lm-open="LEADIN-w1"]').click(); await sleep(1500);
  const pb = await box(P);
  ok(pb && pb.kind === 'pm' && /Sent to Demo PM — waiting for them/.test(pb.text) && /not a lead yet/.test(pb.text) && pb.btns.includes('✅ Make it a lead') && pb.btns.includes('✕ Not a lead'), 'his lead\'s page: "📨 Sent to Demo PM — waiting for them" + ✅ Make it a lead / ✕ Not a lead', pb);
  await P.ev(() => window._gcLeadsHub.open('LEADIN-w2')); await sleep(1200);
  const pb2 = await box(P);
  ok(!pb2 || !pb2.btns.some(b => /Make it a lead|Not a lead/.test(b)), 'another PM\'s waiting lead: no buttons for him (by role: the PM it was sent to, an admin, the office)', pb2);
  await P.ev(() => window._gcLeadsHub.open('LEADIN-w1')); await sleep(1200);
  await P.page().locator('#gc-lm-box [data-lm-not]').click(); await sleep(400);
  await P.page().locator('#gc-lm-box [data-lm-pick="Only had a question"]').click(); await sleep(200);
  await P.page().locator('#gc-lm-box [data-lm-save]').click(); await sleep(2500);
  const w1n = await lead(P, 'LEADIN-w1');
  ok(w1n && w1n.archived === true && !w1n.deleted && /not a lead — Only had a question/.test(w1n.archivedWhy || '') && w1n.lwNot && w1n._fe && w1n._fe.lwNot, '✕ Not a lead → the reason inline → archived with it, never deleted (a person\'s value, in _fe)', w1n && { a: w1n.archived, why: w1n.archivedWhy, fe: w1n._fe });
  ok(!P.dialogs.length, 'no pop-ups', P.dialogs);
  ok(!P.errs.length, 'PM: no page errors', P.errs);
  await P.close(); OPEN.length = 0;

  /* ── 2. an admin, desk (device scale 2 for the screenshot) ── */
  console.log('2. an admin, desk');
  world();
  const B = H.cloud && P.b; if (B && !B.__lmDsf) { const nc = B.newContext.bind(B); B.newContext = o => nc(Object.assign({}, o, { deviceScaleFactor: 2 })); B.__lmDsf = true; }
  const A = await boot('Admin', 'u-wesley'); OPEN.push(A);
  await A.ev(() => window._gcLsaCalls && window._gcLsaCalls.load(true)); await sleep(1500);
  const ar = await rows(A), as = await strip(A);
  ok(ar.includes('L-plain') && !ar.includes('LEADIN-w1') && !ar.includes('LEADIN-w2') && !ar.includes('LEADIN-a62a91ac75182360'), 'the waiting leads are off the Leads list', ar);
  ok(as && as.ids.length === 3, 'the strip lists all three for an admin', as);
  const gj = await A.ev(() => ['LEADIN-w1', 'LEADIN-a62a91ac75182360'].map(id => window._gcLeadWatch.goodLead((window._crm.leads || []).find(l => l.id === id))));
  ok(gj.every(x => x === false), 'GOODJOB makes no job of a waiting lead', gj);
  await A.ev(() => window._gcLeadsHub.open('LEADIN-a62a91ac75182360')); await sleep(2500);
  const ab = await box(A), bar = await A.ev(() => { const b = document.getElementById('gc-lc-bar'); return b ? b.innerText : ''; });
  ok(ab && ab.kind === 'lsa' && /Google LSA — waiting, not marked yet/.test(ab.text) && ab.btns.includes('👍 Good — make it a lead') && ab.btns.includes('👎 Bad — not a lead'), 'the Google lead\'s page: "⏳ Google LSA — waiting, not marked yet" with 👍 Good / 👎 Bad', ab);
  ok(/GOOGLE LSA — code, state, send to a PM/.test(bar) && /Waiting — not marked yet/.test(bar) && /Send to PM \(GOOD\)/.test(bar), 'the LSA bar says "Waiting — not marked yet" (Send to PM (GOOD) / 👎 Bad still there)', bar);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const d = A.page().locator('#gcl-drawer'); await d.evaluate(el => { el.scrollTop = 0; }); await d.screenshot({ path: SHOTS + '/leadmake_waiting_lsa.png' }).catch(e => console.log('shot:', e.message)); }
  await A.ev(() => window._gcLeadsHub.open('LEADIN-w1')); await sleep(1500);
  await A.page().locator('#gc-lm-box [data-lm-make]').click(); await sleep(3000);
  const w1m = await lead(A, 'LEADIN-w1'), ar2 = await rows(A);
  ok(w1m && w1m.lwMade && w1m.lwMade.by === 'Wesley Johnson' && w1m._fe && w1m._fe.lwMade && !(await A.ev(l => window._gcLeadMake.waiting(l), w1m)), '✅ Make it a lead → a lead (lwMade by the admin, in _fe)', w1m && { m: w1m.lwMade, fe: w1m._fe });
  await A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} }); await sleep(2500);
  ok((await rows(A)).includes('LEADIN-w1'), 'and it is on the Leads list now', await rows(A));
  await A.ev(() => window._gcLeadsHub.open('LEADIN-a62a91ac75182360')); await sleep(1500);
  await A.page().locator('#gc-lm-box [data-lm-good]').click(); await sleep(2500);
  const a62 = await lead(A, 'LEADIN-a62a91ac75182360');
  ok(POSTS.some(p => p.q === 'lsamark' && p.body.verdict === 'good' && p.body.leadId === 'LEADIN-a62a91ac75182360') && a62 && a62.lsaCheck === 'good' && !(await A.ev(l => window._gcLeadMake.waiting(l), a62)), '👍 Good → ?lsamark verdict good (the GOOD flow) and it is a lead', { POSTS, chk: a62 && a62.lsaCheck });
  ok(!A.dialogs.length, 'no pop-ups', A.dialogs);
  ok(!A.errs.length, 'admin: no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
