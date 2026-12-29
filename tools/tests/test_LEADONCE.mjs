// test_LEADONCE.mjs — the check of the Leads page work (12/29): never two projects for one lead, an old lead is not made a project because its estimator
// was taken off, two taps / two computers / no signal, who sees the answer buttons, and typed words stay. Made-up data only.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LEADONCE.mjs <build-dir> [shots]
import { H, sleep, ADMIN, ADMIN2, PM, EST, OFFICE, CREW, ok, crash, iso, day, TEXTS, seed, L, ev, comp, toLeads, rows, lead, cloudLead, cloudJobs, until, shot, end, errsOf } from './lib/n28lead.mjs';
const old = 24 * 60, mine = { pm: 'Demo PM', pmEmail: PM, assignedBy: 'Demo PM' };
const H1 = L('H1', Object.assign({}, mine, { name: 'Porch typed twice', assignedAt: iso(120), createdAt: iso(121) })),
  OE = L('OE', Object.assign({}, mine, { name: 'Old kitchen', createdAt: iso(old), updatedAt: iso(old), assignedAt: iso(old - 1), assignedBy: 'Owner One', stage: 'Contacted', estimator: 'Demo Estimator', estimatorEmail: EST, estimatorOverride: true, estAssignedVia: 'given by Owner One' })),
  T1 = L('T1', { name: 'Window request' }), T2 = L('T2', { name: 'Door request' }), T3 = L('T3', { name: 'Gutter request' }), T4 = L('T4', { name: 'Fence request' });
seed([H1, OE, T1, T2, T3, T4], [{ id: 'PH1', name: 'Porch by hand', client: H1.contactName, clientPhone: H1.phone, address: H1.address, status: 'estimating', pm: 'Demo PM', createdAt: iso(25), updatedAt: iso(25) }]);
const all = () => cloudJobs(), jobs = id => cloudJobs(p => p.leadId === id);
try {
  /* the PM: a job typed in by hand for his lead */
  const P = await comp('lo-pm', PM);
  const ask = await ev(P, () => window._gcLeadFlow.due().map(l => l.id)); ok(!ask.includes('H1'), 'a lead whose project the PM typed in by hand: he is not asked "Good or bad?"', ask);
  await ev(P, () => window._gcLeadWatch.approve('H1', 'good')); await sleep(15000);
  ok(all().filter(p => p.address === H1.address).length === 1, 'a Good on it (also from an older page) links that job, no second one', all().map(p => [p.id, p.leadId]));
  ok((await until(() => (cloudLead('H1') || {}).pid === 'PH1', 15000)) && (await until(() => (all().find(p => p.id === 'PH1') || {}).leadId === 'H1', 15000)), 'the lead and the job know each other', [cloudLead('H1').pid, all().map(p => [p.id, p.leadId])]);
  /* two computers: the owner saves the appointment while the PM's page is open; and two owners at once */
  const A = await comp('lo-admin', ADMIN), B = await comp('lo-admin2', ADMIN2); await toLeads(A);
  ok(!all().some(p => p.leadId === 'OE'), 'before: the old lead is no project');
  await ev(A, () => window._gcLeadsHub.open('OE')); await sleep(1500); await A.page().click('#gcl-drawer [data-lf-estoff]', { timeout: 6000 }).catch(() => {}); await sleep(18000);
  const o = cloudLead('OE'); ok(o && !o.estimator && o.pm === 'Demo PM', 'the estimator is off an old lead, its PM stays', o && [o.estimator, o.pm]); ok(jobs('OE').length === 0, 'and that alone makes no project from the old lead', jobs('OE').map(p => p.id));
  await ev(A, () => window._gcLeadsHub.close && window._gcLeadsHub.close());
  await Promise.all([ev(A, d => window._gcSendPm.appt('T1', { date: d, time: '10:00' }), day(2)), ev(B, () => window._gcLeadFlow.answer('T1', 'good'))]); await until(() => jobs('T1').length, 45000, 1000); await sleep(12000);
  ok(jobs('T1').length === 1, 'two computers on one lead at once: one project', jobs('T1').map(p => p.id));
  /* a double tap */
  await toLeads(A); await ev(A, () => { const b = document.querySelector('tr[data-gcl-id="T2"] [data-lf-v="na"]'); b.click(); b.click(); }); await sleep(3500); ok((await lead(A, 'T2')).noAnswerCount === 1, 'a double tap on No answer counts once', (await lead(A, 'T2')).noAnswerCount);
  await ev(A, () => { const b = document.querySelector('tr[data-gcl-id="T2"] [data-lf-v="good"]'); b.click(); b.click(); }); await until(() => jobs('T2').length, 45000, 1000); await sleep(4000); ok(jobs('T2').length === 1, 'a double tap on Good: one project', jobs('T2').length);
  /* no signal */
  await A.ctx.setOffline(true); H.failFor(9000); await ev(A, () => { const b = document.querySelector('tr[data-gcl-id="T3"] [data-lf-v="good"]'); if (b) b.click(); }); await sleep(9500); await A.ctx.setOffline(false);
  ok(await until(() => { const l = cloudLead('T3'); return l && l.lwAns && l.lwAns.v === 'good'; }, 60000, 1000), 'Good with no signal: saved when the signal is back', (cloudLead('T3') || {}).lwAns); const j3 = await until(() => jobs('T3').length, 60000, 1000); await sleep(5000); ok(jobs('T3').length === 1, 'and one project', [j3, jobs('T3').length]);
  /* words somebody is typing on the lead page */
  await ev(A, () => window._gcLeadsHub.open('T4')); await sleep(2000);
  await A.page().click('#gcl-drawer [data-d="lognote"]', { timeout: 6000 }).catch(() => {}); await sleep(1200); await A.page().locator('textarea[data-gc-sheet-input]').fill('words I am typing').catch(() => {});
  const kept = await ev(A, async () => { await window._gcLeadFlow.answer('T4', 'na'); await new Promise(r => setTimeout(r, 2500)); const u = document.querySelector('textarea[data-gc-sheet-input]'); return u ? u.value : ''; });
  ok(kept === 'words I am typing', 'an answer saved while a note is being typed on the lead: the words stay', kept);
  ok(errsOf(A).length + errsOf(B).length + errsOf(P).length === 0, 'no page errors', [errsOf(A), errsOf(B), errsOf(P)]); await A.close(); await B.close(); await P.close();
  /* who sees what */
  for (const [who, e, can] of [['office', OFFICE, true], ['estimator', EST, false], ['superintendent', CREW, false]]) {
    const C = await comp('lo-' + who, e).catch(() => null); if (!C) { ok(who === 'superintendent', who + ': has no Leads list at all'); continue; }
    const r = await ev(C, () => { const F = window._gcLeadFlow, l = window._crm.leads.find(x => x.id === 'T4'); return { a: !!(l && F.rowAns(l)), line: !!document.querySelector('#gc-lf-line'), off: !!(l && /data-lf-est(off|chg)/.test(F.estLine(Object.assign({}, l, { estimator: 'Demo PM' })))) }; });
    ok(r.a === can && r.off === can && (can || !r.line), who + ': the answers and the estimator buttons ' + (can ? 'yes' : 'no'), r); await C.close();
  }
  ok(!TEXTS.some(x => x.b && (x.b.to || x.b.text) && !x.q.lwjob), 'nothing was sent to a customer', TEXTS.map(x => x.q));
} catch (e) { crash(e); }
end('LEADONCE');
