// test_SENDPM.mjs <build-dir> [screenshot dir] — patch SENDPM (owner 12/1: "a button for office employees to send leads to PMs from the CRM so that
// lead gets sent to GrayCo text to that PM or estimator, we need to track where our leads go … links to the PM for the CRM for the lead/project,
// the Google ad good or bad link, and they need to put these appointments and calls in CRM from there"). Offline harness, made-up people /
// numbers / leads; the server answers are fakes that keep their own little trail.
//   1. the office (by role), desk: a 📤 on each Leads row; it opens the lead with the picker (PMs / estimators with their load, 📵 no cell);
//      pick + note → ?sendpm (leadId, to, note); the lead is the PM's (pm, sentToPm, lwMade — stamped in _fe) with "📤 Sent to …" in its
//      activity; the 🧭 Lead trail shows "Sent by Office Demo to Demo PM · ✓ text sent"; a PM with no cell → said inline; screenshot (×2)
//   2. the PM, phone: the text's link (#sp=<id>) opens his lead page with the big buttons (📞 Call, 📅 Set appointment, 📝 Note, 👍 / 👎 —
//      Google LSA); screenshot (×2); 📞 Call → voicemail + notes → the lead's activity + the trail; 📅 → the CRM schedule + the lead
//      (apptDate, Site Visit); 👍 Good → ?lsamark verdict good; 📝 Note; the trail on the page lists them
//   3. the office: Leads → 🧭 Lead trail report (per PM, the red "not touched" count, the leads with links)
//   4. a PM sees no 📤 (not the office / an admin); no pop-ups, no page errors
// Usage: node test_SENDPM.mjs <dir with index.html> [screenshot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const build = process.argv[2], SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_SENDPM.mjs <dir with index.html> [screenshot dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM', role: 'staff' };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-nick', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true },
    { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', cell: '9015550111', active: true },
    { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', cell: '9015550112', active: true }]);
  cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 18000, createdAt: ago(400), updatedAt: ago(30) }]);
  cset('schedule', []);
  cset('leads', [
    { id: 'L-w1', name: 'Website lead — Cora Tomer', contactName: 'Cora Tomer', phone: '(901) 555-0177', address: '12 Oak St', city: 'Bartlett', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', leadKind: 'Residential', createdAt: ago(3), updatedAt: ago(3) },
    { id: 'LEADIN-g1', inboxId: 'LI-g1', name: 'Google LSA caller (901) 555-0142', contactName: 'Lisa Caller', phone: '(901) 555-0142', address: '9 Elm Cove, Bartlett', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' }, stage: 'New Lead', leadKind: 'Residential', createdAt: ago(2), updatedAt: ago(2) },
    { id: 'L-plain', name: 'Demo Kitchen Remodel', contactName: 'Kim Plain', phone: '(901) 555-0190', source: 'Referral', stage: 'New Lead', pm: 'Demo PM', pmEmail: mail('u-pm'), assignedBy: 'Wesley Johnson', assignedAt: ago(20), createdAt: ago(20), updatedAt: ago(20) }]);
}
/* the fake server: ?sendpm (send / people / open / log / trail / report) + ?lsamark */
const TRAIL = [], POSTS = []; let SIDN = 0;
const PEOPLE = [{ email: mail('u-pm'), name: 'Demo PM', role: 'pm', hasCell: true }, { email: 'pm2@grayco-cs.com', name: 'Other PM', role: 'pm', hasCell: false }, { email: mail('u-sbiffle'), name: 'Demo Estimator', role: 'estimator', hasCell: true }, { email: mail('u-wesley'), name: 'Wesley Johnson', role: 'owner', hasCell: true }];
onFn('texts', ({ query, body, A }) => {
  if (query.lsamark) { POSTS.push({ q: 'lsamark', body }); return { ok: true, code: '9ZQH', verdict: body.verdict }; }
  if (!query.sendpm) return { ok: true, items: [], pms: [] };
  const me = A && A.name === 'PM' ? { name: 'Demo PM', email: mail('u-pm') } : { name: 'Office Demo', email: mail('u-office') };
  if (query.people) return { ok: true, people: PEOPLE };
  if (query.trail) return { ok: true, events: TRAIL.filter(e => e.leadId === query.trail) };
  if (query.report) return { ok: true, days: +query.days || 30, pms: [
    { email: mail('u-pm'), name: 'Demo PM', sent: 3, opened: 2, called1h: 1, called24h: 2, appts: 1, estimates: 0, won: 0, lost: 0, untouched: 1, rows: [
      { leadId: 'L-w1', name: 'Cora Tomer', to: 'Demo PM', by: 'Office Demo', at: ago(30), atLabel: 'Mon 11/30, 9:02 AM', current: true, openedAt: '', firstCallAt: '', untouched: true, appt: null },
      { leadId: 'LEADIN-g1', name: 'Lisa Caller', to: 'Demo PM', by: 'Office Demo', at: ago(2), atLabel: 'Tue 12/1, 8:15 AM', current: true, openedAt: ago(1.9), firstCallAt: ago(1.6), called1h: true, called24h: true, appt: { date: '2026-12-03', time: '14:30' }, untouched: false }] },
    { email: mail('u-sbiffle'), name: 'Demo Estimator', sent: 1, opened: 1, called1h: 0, called24h: 1, appts: 0, untouched: 0, rows: [] }], rows: 4, untouched: 1 };
  if (query.open) { POSTS.push({ q: 'open', body, who: me.email }); const s0 = TRAIL.find(e => e.kind === 'sent' && e.sid === body.sid); if (!s0) return { status: 404, body: { ok: false, error: 'not on file' } };
    const mine = me.email === s0.toEmail; if (mine && !TRAIL.some(e => e.kind === 'open' && e.sid === body.sid)) TRAIL.push({ kind: 'open', sid: s0.sid, leadId: s0.leadId, by: me.name, byEmail: me.email, at: new Date().toISOString() });
    return { ok: true, sid: s0.sid, leadId: s0.leadId, inboxId: s0.inboxId || '', name: s0.name, mine, first: mine, sentBy: s0.by, sentAt: s0.at, sentAtLabel: 'Tue 12/1, 10:05 AM', to: s0.to, toEmail: s0.toEmail, note: s0.note, isLsa: !!s0.isLsa, code: s0.code || '', recUrl: s0.isLsa ? 'crm.grayco-cs.com/#leads&lead=LEADIN-g1&rec=1' : '', lsaLink: '' }; }
  if (query.log) { POSTS.push({ q: 'log', body, who: me.email }); const ev = Object.assign({ by: me.name, byEmail: me.email, at: new Date().toISOString() }, body); TRAIL.push(ev); return { ok: true, event: ev }; }
  /* send */
  POSTS.push({ q: 'send', body });
  const p = PEOPLE.find(x => x.email === body.to); if (!p) return { status: 404, body: { ok: false, error: 'not staff' } };
  const prev = TRAIL.filter(e => e.kind === 'sent' && e.leadId === body.leadId).slice(-1)[0];
  const sid = 'SPMTST' + (++SIDN), at = new Date().toISOString(), isLsa = /^LEADIN-g/.test(body.leadId), sms = p.hasCell ? 'sent' : 'nocell';
  const ev = { kind: 'sent', sid, leadId: body.leadId, inboxId: isLsa ? 'LI-g1' : '', name: body.lead && body.lead.contactName, by: 'Office Demo', byEmail: mail('u-office'), to: p.name, toEmail: p.email, note: body.note, sms, isLsa, code: isLsa ? '9ZQH' : '', at, prevTo: prev ? prev.to : '' };
  TRAIL.push(ev);
  return { ok: true, sid, leadId: body.leadId, to: p.name, toEmail: p.email, role: p.role === 'estimator' ? 'estimator' : 'pm', noCell: !p.hasCell, noCellName: p.hasCell ? undefined : p.name, sms, say: p.hasCell ? 'text sent' : 'no cell number on file', at, atLabel: 'Tue 12/1, 10:05 AM', resend: !!prev, prevTo: ev.prevTo, mail: { sent: !p.hasCell } };
});
async function boot(who, acct, opt){
  const A = await computer(who, Object.assign({ build, viewport: { width: 1280, height: 900 } }, opt || {}));
  A.acceptConfirm = false;
  const signed = await signIn(A, mail(acct), 20000);
  await waitFor(A, () => !!(window._crm && (window._crm.leads || []).length >= 3 && window._gcLeadsHub && window._gcSendPm && (window._crm.users || []).some(u => u && u.name === 'Office Demo')), null, 90000);
  ok(signed, who + ': signed in');
  return A;
}
const lead = (A, id) => A.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const OPEN = [];
try {
  world();
  /* ── 1. the office ── */
  console.log('1. the office (by role), desk');
  const O = await computer('Office', { build, viewport: { width: 1280, height: 900 } }); OPEN.push(O);
  await O.ctx.close(); OPEN.pop();
  const B0 = O.b; if (!B0.__spmDsf) { const nc = B0.newContext.bind(B0); B0.newContext = o => nc(Object.assign({ deviceScaleFactor: 2 }, o)); B0.__spmDsf = true; }   /* ×2 screenshots */
  const F = await boot('Office', 'u-office'); OPEN.push(F);
  await sleep(5000);
  await F.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} window._setView('leads'); }); await sleep(3500);
  const rowBtns = await F.ev(() => [...document.querySelectorAll('#gc-leads-hub [data-spm-row]')].map(b => b.getAttribute('data-spm-row')));
  ok(rowBtns.includes('L-w1') && rowBtns.includes('LEADIN-g1') && rowBtns.includes('L-plain'), 'a 📤 on every Leads row (the office)', rowBtns);
  /* the row's buttons live under ⋯ (PAGEMORE): open it, press Send like the office does */
  await F.page().locator('#gc-leads-hub tr[data-gcl-id="L-w1"] .gclu-rm').first().click(); await sleep(500);
  await F.page().locator('#gc-jobmore button', { hasText: /Send/ }).first().click(); await sleep(600);
  ok(await F.ev(() => [...document.querySelectorAll('.lb-m [data-lb-to]')].length) === 4, 'Send opens the small list of people'); await F.page().click('.lb-m [data-lb-i=note]'); await sleep(2000);   /* LEADBTN: Add a note first = the lead with the picker */
  const pk = await F.ev(() => { const b = document.getElementById('gc-spm-box'), d = document.getElementById('gcl-drawer'); return b && d && d.contains(b) ? { text: b.innerText, ppl: [...b.querySelectorAll('[data-spm-to]')].map(x => x.innerText.replace(/\s+/g, ' ')) } : null; });
  ok(pk && /Send this lead to/.test(pk.text) && pk.ppl.length === 4 && pk.ppl.some(x => /Demo PM PM/.test(x) && /1 open lead · 1 job/.test(x)) && pk.ppl.some(x => /Other PM/.test(x) && /📵 no cell/.test(x)), 'the 📤 opens the lead with the picker: PMs / estimators with their open leads / jobs, 📵 no cell', pk);
  await F.page().locator('#gc-spm-box [data-spm-to="' + mail('u-pm') + '"]').click(); await sleep(300);
  await F.page().locator('#gc-spm-box [data-spm-note]').fill('Wants a roof inspection Thursday — call after 3'); await sleep(300);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const d = F.page().locator('#gcl-drawer'); await d.evaluate(el => { const b = document.getElementById('gc-spm-box'); el.scrollTop = Math.max(0, b.offsetTop - 70); }); await sleep(300); await d.screenshot({ path: SHOTS + '/sendpm_picker.png' }).catch(e => console.log('shot:', e.message)); }
  await F.page().locator('#gc-spm-box [data-spm-send]').click(); await sleep(3500);
  const sp = POSTS.find(p => p.q === 'send');
  ok(sp && sp.body.leadId === 'L-w1' && sp.body.to === mail('u-pm') && /roof inspection Thursday/.test(sp.body.note) && sp.body.lead && sp.body.lead.contactName === 'Cora Tomer', '📤 Send → ?sendpm { leadId, to, note, the lead }', sp);
  const w1 = await lead(F, 'L-w1');
  ok(w1 && w1.pm === 'Demo PM' && w1.pmEmail === mail('u-pm') && w1.assignedBy === 'Office Demo' && w1.sentToPm && w1.sentToPm.sid === 'SPMTST1' && w1.lwMade && w1._fe && w1._fe.pm && w1._fe.sentToPm && w1._fe.lwMade, 'the lead is Demo PM\'s (assigned by Office Demo, sentToPm, a lead — person values stamped in _fe)', w1 && { pm: w1.pm, by: w1.assignedBy, s: w1.sentToPm, fe: Object.keys(w1._fe || {}) });
  ok(w1 && (w1.activity || []).some(a => /📤 Sent to Demo PM \(PM\) by Office Demo · text sent · Note: Wants a roof/.test(a.text)), 'the lead\'s activity: "📤 Sent to Demo PM (PM) by Office Demo · text sent · Note: …"', w1 && w1.activity);
  const tb = await F.ev(() => (document.querySelector('#gc-spm-box [data-spm-trail]') || {}).innerText || '');
  const rs = await F.ev(() => (document.querySelector('#gc-spm-box [data-spm-res]') || {}).innerText || '');
  ok(/Lead trail/.test(tb) && /Sent by Office Demo to Demo PM · ✓ text sent/.test(tb) && /Note: Wants a roof inspection/.test(tb) && /(AM|PM)/.test(tb), 'the 🧭 Lead trail: "Sent by Office Demo to Demo PM · ✓ text sent" + the note + the time', tb);
  ok(/Sent to Demo PM/.test(rs) && /text sent/.test(rs), 'the result line under the button', rs);
  /* again, to a PM with no cell */
  await F.page().click('#gc-spm-box [data-lb=send]'); await sleep(400); await F.page().click('.lb-m [data-lb-i=note]'); await sleep(1200);   /* LEADBTN: the pull-down, Add a note first */
  await F.page().locator('#gc-spm-box [data-spm-to="pm2@grayco-cs.com"]').click(); await sleep(400);
  const warn = await F.ev(() => (document.querySelector('#gc-spm-box [data-spm-pick]') || {}).innerText || '');
  ok(/Other PM has no cell number — they get the e-mail only/.test(warn), 'picking a PM with no cell says so before sending', warn);
  await F.page().locator('#gc-spm-box [data-spm-send]').click(); await sleep(3000);
  const rs2 = await F.ev(() => (document.querySelector('#gc-spm-box [data-spm-res]') || {}).innerText || ''), tb2 = await F.ev(() => (document.querySelector('#gc-spm-box [data-spm-trail]') || {}).innerText || '');
  const w1b = await lead(F, 'L-w1');
  ok(/Other PM has no cell number — add it in their profile/.test(rs2) && /it was with Demo PM/.test(rs2), 'sent again to someone else: "Other PM has no cell number — add it in their profile" inline, "it was with Demo PM"', rs2);
  ok(w1b.pm === 'Other PM' && /Sent by Office Demo to Other PM \(it was with Demo PM\) · 📵 no cell number on file/.test(tb2), 'the lead is Other PM\'s now; the trail logs the resend', { pm: w1b.pm, tb2 });
  /* the LSA lead → Demo PM, for the PM's part */
  await F.ev(() => window._gcLeadsHub.open('LEADIN-g1')); await sleep(1500);
  await F.ev(() => window._gcSendPm.openPick('LEADIN-g1')); await sleep(1200);
  await F.page().locator('#gc-spm-box [data-spm-to="' + mail('u-pm') + '"]').click(); await sleep(300);
  await F.page().locator('#gc-spm-box [data-spm-note]').fill('Leak over the kitchen — Google call this morning'); await sleep(200);
  await F.page().locator('#gc-spm-box [data-spm-send]').click(); await sleep(3000);
  const g1 = await lead(F, 'LEADIN-g1');
  ok(g1 && g1.pm === 'Demo PM' && g1.sentToPm && g1.sentToPm.sid === 'SPMTST3' && !(await F.ev(l => window._gcLeadMake ? window._gcLeadMake.waiting(l) : '', g1)), 'the Google LSA lead → Demo PM: a lead, not waiting', g1 && { pm: g1.pm, s: g1.sentToPm });
  /* 3. the report */
  console.log('3. Leads → 🧭 Lead trail report');
  await F.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} }); await sleep(1200);
  const rb = await F.ev(() => !!document.getElementById('gc-spm-rbtn'));
  ok(rb, 'Leads → "🧭 Lead trail" for the office');
  await F.ev(() => { const x = document.querySelector('#gcl-drawer .hd button[aria-label*="lose"], #gcl-drawer .hd .x'); if (x) x.click(); }); await sleep(500);
  await F.page().locator('#gc-leads-hub [data-gclu-more]').first().click(); await sleep(500);   /* the page's ⋯ More (PAGEMORE) */
  console.log('  More: ' + await F.ev(() => [...document.querySelectorAll('.gclu-mi-it')].filter(b => b.getClientRects().length).map(b => b.textContent.trim()).join(' · ')));
  await F.page().locator('.gclu-mi-it:visible', { hasText: /Lead trail/ }).first().click({ timeout: 5000 }); await sleep(1500);
  await F.page().locator('#gc-spm-rep [data-spm-pmx="' + mail('u-pm') + '"]').click(); await sleep(500);
  const rep = await F.ev(() => { const b = document.querySelector('#gc-spm-rep [data-spm-repbox]'); return b ? { text: b.innerText, red: [...b.querySelectorAll('tr[data-spm-pm]')].filter(r => /fef2f2/.test(r.getAttribute('style') || '')).length, go: [...b.querySelectorAll('[data-spm-go]')].map(x => x.getAttribute('data-spm-go')) } : null; });
  ok(rep && /Demo PM/.test(rep.text) && /Called ≤ 1 h/.test(rep.text) && /Not touched 24 h/.test(rep.text) && rep.red === 1 && rep.go.join() === 'L-w1,LEADIN-g1' && /not touched after 24 h/.test(rep.text) && /first call/.test(rep.text) && /Thu, 12\/3, 2:30 PM/.test(rep.text), 'per PM: sent / opened / called ≤ 1 h / ≤ 24 h / appointments / not touched (red), each lead with its link', rep);
  await F.page().locator('#gc-spm-rep [data-spm-go="L-w1"]').click(); await sleep(1500);
  ok(await F.ev(() => !document.getElementById('gc-spm-rep') && window._gcLeadsHub.ui().open === 'L-w1'), 'a lead\'s link opens it');
  ok(!F.dialogs.length, 'office: no pop-ups', F.dialogs);
  ok(!F.errs.length, 'office: no page errors', F.errs);
  await F.close(); OPEN.length = 0;

  /* ── 2. the PM, phone ── */
  console.log('2. the PM, phone: the link from the text');
  cset('leads', cget('leads'));
  const P = await boot('PM', 'u-pm', { mobile: true, viewport: { width: 390, height: 844 } }); OPEN.push(P);
  await P.page().evaluate(() => { window.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (a) e.preventDefault(); }); });
  ok(await P.ev(() => !document.querySelector('[data-spm-row]') && !window._gcSendPm.canSend()), 'a PM gets no 📤 (the office / admins send)');
  await P.page().goto('http://app.local/?from=text#sp=SPMTST3', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await P.page().evaluate(() => { window.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (a) e.preventDefault(); }); });
  const landed = await waitFor(P, () => { const o = document.getElementById('gc-spm-land'); return o && /Lisa Caller/.test(o.innerText) ? o.innerText : ''; }, null, 90000);
  ok(landed && /Sent to you by Office Demo/.test(landed) && /Leak over the kitchen/.test(landed) && /9 Elm Cove, Bartlett/.test(landed), 'the link opens his lead page: who sent it, the note, the address', landed || await P.ev(() => { const st = window._gcSendPm.state(); return { st, toasts: [...document.querySelectorAll('[role=status]')].map(x => x.textContent).slice(-5), n: (window._crm.leads || []).length, hash: location.hash }; }));
  const btns = await P.ev(() => [...document.querySelectorAll('#gc-spm-land button, #gc-spm-land a[data-spm-call]')].filter(b => b.getClientRects().length).map(b => b.textContent.trim()));
  ok(btns.includes('📞 Call (901) 555-0142') && btns.includes('📅 Set appointment') && btns.includes('📝 Note') && btns.includes('👍 Good') && btns.includes('👎 Bad'), 'the big buttons: 📞 Call (tap to call), 📅 Set appointment, 📝 Note, 👍 Good / 👎 Bad (Google LSA)', btns);
  ok(await P.ev(() => (document.querySelector('#gc-spm-land a[data-spm-call]') || {}).getAttribute && document.querySelector('#gc-spm-land a[data-spm-call]').getAttribute('href') === 'tel:9015550142'), 'Call is a tel: link');
  ok(POSTS.some(p => p.q === 'open' && p.body.sid === 'SPMTST3' && p.who === mail('u-pm')), 'the page told the server the link was opened (by him)', POSTS.filter(p => p.q === 'open'));
  const vw = await P.ev(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  ok(vw.sw <= vw.w + 1, 'phone width: no sideways scroll', vw);
  await sleep(1500);
  if (SHOTS) { await P.page().evaluate(() => { document.getElementById('gc-spm-land').scrollTop = 0; }); await P.page().screenshot({ path: SHOTS + '/sendpm_pm_phone.png' }).catch(e => console.log('shot:', e.message)); }
  /* 📞 Call */
  /* the phone-number menu is never hidden behind a full-screen page */
  ok(await P.ev(async () => { window._gcPhoneText.open('9015550142'); await new Promise(r => setTimeout(r, 400)); const m = document.querySelector('.gcpt-menu'); if (!m) return false; const r = m.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const on = !!(e && m.contains(e)); window._gcPhoneText.close(); return on; }), 'the phone-number menu sits on top of a full-screen page');
  await P.page().locator('#gc-spm-land [data-spm-call]').click(); await sleep(500);
  ok(await P.ev(() => !document.querySelector('.gcpt-menu') && /How did the call go/.test(document.getElementById('gc-spm-land').innerText)), 'tapping Call dials and asks how it went; no menu hidden behind the page');
  await P.page().locator('#gc-spm-land [data-spm-out="voicemail"]').click(); await sleep(200);
  await P.page().locator('#gc-spm-land [data-spm-cnotes]').fill('Left a message, will try again at 5'); await sleep(200);
  await P.page().locator('#gc-spm-land [data-spm-savecall]').click(); await sleep(2500);
  let g = await lead(P, 'LEADIN-g1');
  ok(g && (g.activity || []).some(a => a.type === 'call' && /📞 Call — left a voicemail: Left a message/.test(a.text)) && POSTS.some(p => p.q === 'log' && p.body.kind === 'call' && p.body.outcome === 'voicemail' && p.body.sid === 'SPMTST3'), '📞 Call → voicemail + notes → the lead\'s activity and the trail', g && g.activity);
  /* 📅 Set appointment */
  await P.page().locator('#gc-spm-land [data-spm-appt]').click(); await sleep(500);
  const aa = await P.ev(() => (document.querySelector('#gc-spm-land [data-spm-aa]') || {}).value);
  ok(aa === '9 Elm Cove, Bartlett', 'the appointment address is filled in', aa);
  await P.page().locator('#gc-spm-land [data-spm-ad]').fill('2026-12-03'); await P.page().locator('#gc-spm-land [data-spm-at]').fill('14:30');
  await P.page().locator('#gc-spm-land [data-spm-ak="estimate"]').click(); await sleep(200);
  /* patch APPTINFO: ✅ Before you book — the ZIP and the type of work are missing; Save waits for them */
  if (await P.ev(() => !!document.querySelector('#gc-spm-land .gcai'))) {
    ok(await P.ev(() => document.querySelector('#gc-spm-land [data-spm-saveappt]').disabled), 'APPTINFO: Save waits for the ZIP and the type of work');
    await P.page().locator('#gc-spm-land .gcai [data-gcai-f="zip"]').fill('38133'); await P.page().locator('#gc-spm-land .gcai [data-gcai-f="trade"]').selectOption('Roofing'); await sleep(300);
  }
  await P.page().locator('#gc-spm-land [data-spm-saveappt]').click(); await sleep(3000);
  g = await lead(P, 'LEADIN-g1');
  let sch = []; for (let i = 0; i < 40 && !sch.length; i++) { sch = (cget('schedule') || []).filter(x => x && x.leadId === 'LEADIN-g1').map(x => ({ date: x.date, time: x.time, type: x.type, address: x.address, assignee: x.assignee, source: x.source })); if (!sch.length) await sleep(250); }   /* saved to the cloud schedule (gc_kv "schedule") */
  ok(sch.length === 1 && sch[0].date === '2026-12-03' && sch[0].time === '14:30' && sch[0].type === 'estimate' && /^9 Elm Cove, Bartlett(, 38133)?$/.test(sch[0].address) && sch[0].assignee === 'Demo PM', '📅 → the CRM schedule, saved (estimate Thu 12/3 2:30 PM, the address, his)', sch.length ? sch : await P.ev(() => ({ log: window._gcSendPm.state().log.slice(-3), fn: typeof window._setSchedule, n: (window._crm.schedule || []).length })));
  ok(g && g.apptDate === '2026-12-03' && g.apptTime === '14:30' && g.stage === 'Site Visit' && g._fe && g._fe.apptDate && (g.activity || []).some(a => /📅 Appointment set: estimate Thu, 12\/3, 2:30 PM/.test(a.text)), '…and the lead (apptDate / time, Site Visit, in _fe and its activity)', g && { d: g.apptDate, t: g.apptTime, st: g.stage, act: (g.activity || []).map(a => a.text) });
  ok(POSTS.some(p => p.q === 'log' && p.body.kind === 'appt' && p.body.date === '2026-12-03' && p.body.time === '14:30'), '…and the trail', POSTS.filter(p => p.q === 'log'));
  /* 👍 Good */
  await P.page().locator('#gc-spm-land [data-spm-good]').click(); await sleep(2500);
  g = await lead(P, 'LEADIN-g1');
  ok(POSTS.some(p => p.q === 'lsamark' && p.body.verdict === 'good' && p.body.leadId === 'LI-g1') && g.lsaCheck === 'good' && POSTS.some(p => p.q === 'log' && p.body.kind === 'good'), '👍 Good → ?lsamark verdict good (the existing marking) + the trail', { chk: g.lsaCheck });
  /* 📝 Note */
  await P.page().locator('#gc-spm-land [data-spm-note]').click(); await sleep(400);
  await P.page().locator('#gc-spm-land [data-spm-ntext]').fill('Insurance claim — adjuster Friday'); await P.page().locator('#gc-spm-land [data-spm-savenote]').click(); await sleep(2500);
  g = await lead(P, 'LEADIN-g1');
  ok(/Insurance claim — adjuster Friday/.test(g.notes || '') && (g.activity || []).some(a => a.type === 'note' && /adjuster Friday/.test(a.text)), '📝 Note → the lead (notes + activity)', g.notes);
  const lt = await P.ev(() => (document.querySelector('#gc-spm-land [data-spm-trail]') || {}).innerText || '');
  ok(/Sent by Office Demo to Demo PM/.test(lt) && /Demo PM opened the link/.test(lt) && /First call logged — left a voicemail/.test(lt) && /Appointment set: Thu, 12\/3, 2:30 PM/.test(lt) && /Marked good/.test(lt) && /Note \(Demo PM\)/.test(lt), 'the trail on his page: sent, opened, first call, appointment, good, note', lt);
  ok(!P.dialogs.length, 'PM: no pop-ups', P.dialogs);
  ok(!P.errs.length, 'PM: no page errors', P.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
