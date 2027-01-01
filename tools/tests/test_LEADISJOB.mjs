// test_LEADISJOB.mjs — owner 12/28, a picture of the Leads list with three rows a PM had brought in by hand: "These are already projects. They shouldn't
// be on this lead page anymore if they are made projects" and "projects are made as soon as we have appointment, estimate is sent or it's made in
// system". Made-up data only.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LEADISJOB.mjs <build-dir> [shots]
import { H, sleep, cset, waitFor, ADMIN, PM, OFFICE, ok, crash, iso, day, TEXTS, seed, L, ev, comp, toLeads, rows, lead, cloudLead, cloudJobs, until, shot, end, errsOf } from './lib/n28lead.mjs';
const old = 24 * 40;   /* born before the CRM's own "assigned = a job" rule, so only the new rules work here */
const J = (id, l, o) => Object.assign({ id, name: 'Job ' + id, client: l.contactName, clientPhone: l.phone, address: l.address, status: 'estimating', pm: 'Demo PM', createdAt: iso(20), updatedAt: iso(20) }, o);
const A1 = L('LA1', { name: 'Porch by hand', stage: 'Estimating', source: 'CompanyCam', origin: '', websiteLead: false, pm: 'Demo PM', pmEmail: PM, assignedBy: 'Demo PM', assignedAt: iso(30), createdBy: 'Demo PM' }),
  A2 = L('LA2', { name: 'Deck by hand', stage: 'Estimating', pm: 'Demo PM', pmEmail: PM, assignedBy: 'Demo PM', assignedAt: iso(30), pid: 'PA2', inboxState: 'job' }),
  A3 = L('LA3', { name: 'Roof by hand', stage: 'Site Visit', pm: 'Demo PM', pmEmail: PM, assignedBy: 'Demo PM', assignedAt: iso(30) }),
  N1 = L('LN1', { name: 'Window request' }), N2 = L('LN2', { name: 'Second job same house', createdAt: iso(old), stage: 'Contacted' }), DEL = L('LDEL', { name: 'Fence came back', pid: 'PGONE', inboxState: 'job', createdAt: iso(old), stage: 'Contacted' }),
  OLDA = L('LOLDA', { name: 'Old appointment', createdAt: iso(old), updatedAt: iso(old), stage: 'Site Visit', apptDate: day(3), apptTime: '10:00', apptSetAt: iso(100), apptBy: 'Office Demo' }), OLDE = L('LOLDE', { name: 'Old estimate', createdAt: iso(old), updatedAt: iso(old), stage: 'Estimating' }), OLDN = L('LOLDN', { name: 'Old no number', phone: '', email: '', createdAt: iso(old), updatedAt: iso(old), stage: 'Site Visit', apptDate: day(4), apptSetAt: iso(100) }),
  BID = L('LBID', { name: 'Clinic bid', contactName: '', gc: 'Sample GC', source: 'Bid mail', origin: '', websiteLead: false, leadKind: 'Commercial', type: 'Commercial Reno', bidDue: '2027-02-01T14:00', bidRole: 'sub', stage: 'Estimating', pid: 'PBID', estimator: 'Demo Estimator', assignedBy: 'Owner One', assignedAt: iso(20), priority: 10 });
seed([A1, A2, A3, N1, N2, DEL, OLDA, OLDE, OLDN, BID], [
  J('PA1', A1), J('PA2', A2, { address: '' }), J('PA3', A3, { leadId: 'LA3', clientPhone: '' }), J('PN2', N2, { createdAt: iso(24 * 200) }), J('PGONE', DEL, { status: 'Archived' }), J('PBID', BID, { status: 'bidding', leadId: 'LBID', client: 'Sample GC' })],
  { estimates: [{ id: 'EOLD', leadId: 'LOLDE', name: 'Old estimate', client: 'Sample LOLDE', by: 'Demo PM', createdBy: 'Demo PM', status: 'Draft', total: 500, lines: [{ desc: 'Work', qty: 1, mat: 500 }], createdAt: iso(90), updatedAt: iso(90) }] });
const more = async (A, sel) => { await A.page().click('#gc-leads-hub [data-gclu-more]', { timeout: 6000 }).catch(() => {}); await sleep(500); const t = await ev(A, () => { const m = document.querySelector('.gclu-menu'); return m ? m.textContent : ''; }); if (sel) { await A.page().click('.gclu-menu ' + sel, { timeout: 5000 }).catch(() => {}); await sleep(900); } else { await A.page().keyboard.press('Escape').catch(() => {}); await ev(A, () => { const b = document.querySelector('#gc-leads-hub [data-gclu-more][aria-expanded="true"]'); if (b) b.click(); }); await sleep(400); } return t; };
const search = async (A, q) => { await A.page().fill('#gc-leads-hub .gclu-q', q).catch(() => {}); await sleep(1200); return rows(A); };
const jobs = id => cloudJobs(p => p.leadId === id);
try {
  const A = await comp('lj-admin', ADMIN); await toLeads(A); await sleep(1500);
  let r = await rows(A);
  ok(!r.includes('LA1'), 'typed by a PM as a job too, nobody linked them (same house, same customer): not on the Leads page', r); ok(!r.includes('LA2'), 'the lead knows its job: not on the page', r); ok(!r.includes('LA3'), 'the job knows its lead: not on the page', r);
  ok(r.includes('LN1') && r.includes('LN2'), 'a new lead stays, also a second job at the house of an old customer', r); ok(r.includes('LDEL'), 'the job was archived: the lead is back', r); ok(r.includes('LBID'), 'a commercial bid not sent yet stays (it is priced and posted from here)', r);
  let c = await ev(A, () => ({ un: +(document.querySelector('[data-gclu-cnt="un"] b') || {}).textContent, need: window._gcLeadsNeedAction().ids, risk: window._gcLeadWatch.list().map(z => z.l.id), inbox: window._gcLeadInbox.assignList().map(x => x.id) }));
  ok(![].concat(c.need, c.risk, c.inbox).some(x => /^LA\d/.test(x)), 'nor in the numbers: menu, needs assigning, not contacted, leads at risk', c);
  await shot(A, 'list-1440');
  r = await search(A, 'Porch by hand'); ok(r.includes('LA1'), 'Search finds it', r); const tag = await ev(A, () => { const b = document.querySelector('tr[data-gcl-id="LA1"] [data-lf-job]'); return b ? b.textContent : ''; }); ok(/Project/.test(tag), 'with a button to its project', tag); await search(A, '');
  let m = await more(A, '[data-gclu-prj]'); ok(/Show leads that are projects \(3\)/.test(m), '⋯ More says "Show leads that are projects (3)"', m.slice(0, 500));
  r = await rows(A); ok(r.length === 3 && ['LA1', 'LA2', 'LA3'].every(x => r.includes(x)), 'and shows exactly those', r); await ev(A, () => { const b = document.querySelector('.gclu-banner [data-gclu-prj]'); if (b) b.click(); }); await sleep(900);
  /* the ones from before this version: no pile by itself, one line, ticks */
  ok(!jobs('LOLDA').length && !jobs('LOLDE').length, 'an old appointment and an old estimate made no projects by themselves', cloudJobs().map(p => p.id));
  const line = () => ev(A, () => { const e = document.getElementById('gc-lf-line'); return e ? e.textContent.replace(/\s+/g, ' ') : ''; });
  let t = await until(() => ev(A, () => { const e = document.querySelector('#gc-lb-strip [data-k=line]'); return e ? e.title + ' ' + e.textContent : ''; }), 8000); ok(/No project yet3/.test(t || '') && /3 leads have an appointment or an estimate and no project yet/.test(t || ''), 'one line on top says how many, with "Make them projects"', t);
  await A.page().click('#gc-lb-strip [data-k=line]', { timeout: 5000 }).catch(() => {}); await sleep(700);
  t = await line(); const tk = await ev(A, () => [...document.querySelectorAll('#gc-lf-line [data-lf-tick]')].map(x => [x.getAttribute('data-lf-tick'), x.checked, x.disabled])); ok(tk.length === 3 && tk.filter(x => x[1]).length === 2, 'a tick on each', tk); ok(/Add a phone or e-mail to make this a project/.test(t || ''), 'one has no phone and no e-mail: it says so, no tick', t);
  await shot(A, 'make-them-projects');
  await A.page().click('#gc-lf-line [data-lf-mk="go"]', { timeout: 5000 }).catch(() => {});
  let done = await until(() => jobs('LOLDA').length && jobs('LOLDE').length, 60000, 1000); ok(!!done, 'the ticked ones are projects, one after the other', cloudJobs().map(p => [p.id, p.leadId]));
  await sleep(4000); r = await rows(A); ok(!r.includes('LOLDA') && !r.includes('LOLDE') && r.includes('LOLDN'), 'and off the Leads page; the one without a number stays', r);
  ok(jobs('LOLDA').length === 1 && jobs('LOLDE').length === 1, 'one project each');
  const e0 = await until(() => { const p = jobs('LOLDE')[0], e = (H.cget('estimates') || []).find(x => x.id === 'EOLD'); return p && e && e.pid === p.id && [p.estimateId].concat(p.estimateIds || []).includes('EOLD') ? 1 : 0; }, 20000, 1000); ok(!!e0, 'the estimate hangs on its project, and the project knows it', [(H.cget('estimates') || []).map(e => [e.id, e.pid]), (jobs('LOLDE')[0] || {}).estimateId]);
  /* now: an appointment is saved for a lead */
  await ev(A, d => window._gcSendPm.appt('LN1', { date: d, time: '10:00' }), day(2));
  done = await until(() => jobs('LN1').length, 45000, 1000); ok(!!done, 'an appointment saved for a lead: the project makes itself');
  await sleep(5000); r = await rows(A); ok(!r.includes('LN1'), 'and the lead leaves the page', r); ok(jobs('LN1').length === 1, 'one project only', jobs('LN1').map(p => p.id));
  const s = await until(() => { const p = jobs('LN1')[0], x = (H.cget('schedule') || []).filter(y => y.leadId === 'LN1'); return p && x.length === 1 && x[0].pid === p.id ? x : null; }, 20000, 1000); ok(!!s, 'its appointment is on the schedule once, on the project', (H.cget('schedule') || []).map(y => [y.leadId, y.pid]));
  /* an appointment on a lead whose job was typed by hand: linked, no second job */
  const nJ = cloudJobs().length; await ev(A, d => window._gcSendPm.appt('LA1', { date: d, time: '11:00' }), day(2)); const lk = await until(() => (cloudLead('LA1') || {}).pid === 'PA1', 30000, 1000); await sleep(3000); ok(lk && cloudJobs().length === nJ, 'an appointment on a lead with a job typed by hand: the two are linked, no second project', [(cloudLead('LA1') || {}).pid, cloudJobs().length, nJ]);
  /* the job is archived: the lead comes back, and no computer makes the job again by itself */
  await ev(A, () => { const p = window._crm.projects.find(x => x.leadId === 'LN1'); window._gcxPatchJob(p.id, { status: 'Archived' }, 'test'); }); await sleep(12000); r = await rows(A); ok(r.includes('LN1'), 'the project is archived: the lead is on the page again', [r, await ev(A, () => { const l = window._crm.leads.find(x => x.id === 'LN1'), F = window._gcLeadFlow; return { l, prj: F.project(l), p: window._crm.projects.filter(p => p.leadId === 'LN1').map(p => [p.id, p.status]) }; })]); ok(cloudJobs(p => p.leadId === 'LN1').length === 0, 'and the project is not made again by itself', cloudJobs(p => p.leadId === 'LN1').map(p => p.id));
  ok(errsOf(A).length === 0, 'no page errors', errsOf(A).slice(0, 3)); await A.close();
  /* the PM, on the phone */
  const P = await comp('lj-pm', PM, { mobile: true, viewport: { width: 390, height: 844 } }); await toLeads(P); r = await rows(P); ok(!r.some(x => /^LA\d/.test(x)), 'the PM on the phone: his projects are not on his Leads list', r);
  const n = await ev(P, () => window._gcLeadsNeedAction().ids); ok(!n.some(x => /^LA\d/.test(x)), 'nor in his number', n); await P.close();
  ok(!TEXTS.some(x => x.b && (x.b.to || x.b.text) && !x.q.lwjob), 'nothing was sent to a customer', TEXTS.map(x => x.q));
} catch (e) { crash(e); }
end('LEADISJOB');
