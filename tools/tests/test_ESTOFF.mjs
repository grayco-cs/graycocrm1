// test_ESTOFF.mjs — owner 12/28, a residential lead whose row said "Estimating: <the estimator>": "it said he is estimator here but I can't see where or
// how to take him off. He shouldn't be, because it's not commercial, but if he was I can't take him off anywhere". Made-up data only.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_ESTOFF.mjs <build-dir> [shots]
import { H, sleep, cset, waitFor, ADMIN, PM, EST, OFFICE, CREW, ok, crash, iso, TEXTS, seed, L, ev, comp, toLeads, lead, cloudLead, until, shot, end, errsOf } from './lib/n28lead.mjs';
const est = (id, leadId, o) => Object.assign({ id, leadId, name: 'Estimate ' + id, client: 'Sample', status: 'Draft', by: 'Demo Estimator', createdBy: 'Demo Estimator', total: 900, lines: [{ desc: 'Line', qty: 1, mat: 900 }], createdAt: iso(20), updatedAt: iso(20) }, o);
seed([
  L('LRES', { name: 'Elm kitchen', contactName: 'Pat Sample', pm: 'Demo PM', pmEmail: PM, assignedBy: 'Owner One', assignedAt: iso(28), stage: 'Contacted' }),
  L('LRES2', { name: 'Oak bath', contactName: 'Lee Sample', stage: 'Contacted' }),
  L('LINS', { name: 'Hail roof', contactName: 'Kim Sample', leadKind: 'Insurance', type: 'Insurance Claim', stage: 'Contacted', estimator: 'Demo Estimator', estimatorEmail: EST, estAssignedVia: 'started the estimate from the lead', assignedBy: 'Demo Estimator', assignedAt: iso(10) }),
  L('LBID', { name: 'Clinic buildout', contactName: '', gc: 'Sample GC', source: 'Bid mail', origin: '', websiteLead: false, leadKind: 'Commercial', type: 'Commercial Reno', bidDue: '2027-02-01T14:00', stage: 'Estimating', estimator: 'Demo Estimator', estimatorEmail: EST, estAssignedVia: 'started the estimate from the lead', assignedBy: 'Demo Estimator', assignedAt: iso(10), bidRole: 'sub', gcs: [], pid: 'PBID' }),
  L('LBID2', { name: 'Store remodel', contactName: '', gc: 'Sample GC', source: 'Bid mail', origin: '', websiteLead: false, leadKind: 'Commercial', type: 'Commercial Reno', bidDue: '2027-02-02T14:00', stage: 'New Lead', bidRole: 'sub' }),
], [{ id: 'PBID', name: 'Clinic buildout', status: 'estimating', leadId: 'LBID', estimator: 'Demo Estimator', client: 'Sample GC', createdAt: iso(10), updatedAt: iso(10) }],
  { estimates: [est('E1', 'LRES'), est('E2', 'LBID'), est('E3', 'LINS')] });
const row = (A, id) => ev(A, id => { const r = document.querySelector('#gc-leads-hub tr[data-gcl-id="' + id + '"]'); return r ? r.textContent.replace(/\s+/g, ' ') : null; }, id);
const open = async (A, id) => { await ev(A, id => window._gcLeadsHub.open(id), id); await sleep(1800); };
const page = A => ev(A, () => { const f = document.querySelector('#gcl-drawer .gclp-f'), b = document.querySelector('#gcl-drawer [data-lf-estoff]'), c = document.querySelector('#gcl-drawer [data-lf-estchg]'); const r = b && b.getBoundingClientRect(); return { t: f ? f.textContent.replace(/\s+/g, ' ') : '', off: !!(r && r.width > 20 && r.height > 20), chg: !!c }; });
const who = (A, c) => ev(A, c => String(window._gcEstimatorFor(c) || ''), c);
try {
  const A = await comp('estoff-admin', ADMIN); await toLeads(A);
  await waitFor(A, () => (window._crm.estimates || []).length >= 3 || (window._gcEstimatesState || []).length >= 3, null, 20000);
  let r = await row(A, 'LRES');
  ok(r && !/Estimating: Demo Estimator|Estimator: Demo Estimator/.test(r), 'a residential lead: who typed the estimate is not shown as its estimator (row)', r);
  await open(A, 'LRES'); let p = await page(A);
  ok(/Demo PM/.test(p.t) && !/Demo Estimator/.test(p.t), 'a residential lead: not on the lead page either; the PM still is', p.t);
  r = await row(A, 'LINS'); ok(r && !/Demo Estimator/.test(r), 'an insurance lead that got him by itself: not shown', r);
  /* a commercial lead: he is the estimator, and he can be taken off */
  r = await row(A, 'LBID'); ok(/Demo Estimator/.test(r || ''), 'a commercial lead: he shows as before', r);
  await open(A, 'LBID'); p = await page(A);
  ok(/Estimator:\s*Demo Estimator/.test(p.t), 'the lead page says "Estimator: <name>"', p.t); ok(p.off, 'with a ✕ to take him off right there', p); ok(p.chg, 'and "Change"', p);
  await shot(A, 'estimator-line', '#gcl-drawer');
  await A.page().click('#gcl-drawer [data-lf-estoff]', { timeout: 5000 }).catch(() => {}); await sleep(2500);
  p = await page(A); ok(!/Estimator:\s*Demo Estimator/.test(p.t), 'one tap: he is off the lead page', p.t);
  r = await row(A, 'LBID'); ok(r && !/Demo Estimator/.test(r), 'and off the list row', r);
  ok(!(await who(A, { leadId: 'LBID' })) && !(await who(A, { pid: 'PBID' })), 'and off the job page made from it');
  let c = await until(() => { const x = cloudLead('LBID'); return x && !x.estimator && x.estOff ? x : null; }, 15000);
  ok(!!c, 'saved for everyone', c && { e: c.estimator, off: c.estOff }); ok(c && (c.activity || []).some(a => /taken off by Owner One/.test(a.text || '')), 'a line in the lead\'s history');
  const E = (H.cget('estimates') || []).find(e => e.id === 'E2'); ok(E && E.by === 'Demo Estimator', 'the estimate is kept, with who made it');
  const J = await until(() => { const x = (H.cget('projects') || []).find(q => q.id === 'PBID'); return x && !x.estimator ? x : null; }, 10000); ok(!!J, 'the job made from it has no estimator any more either');
  /* it does not come back: estimate saved again, an older computer's copy, the Lead Inbox, a new visit */
  await ev(A, () => { const f = l => l.map(e => e && e.id === 'E2' ? Object.assign({}, e, { total: 950, updatedAt: new Date().toISOString() }) : e); if (window._gcSetEstimates) window._gcSetEstimates(f); }); await sleep(1500);
  ok(!(await who(A, { leadId: 'LBID' })), 'the estimate saved again: still off');
  await ev(A, () => window._setLeads(l => l.map(x => { if (!x || x.id !== 'LBID') return x; const y = Object.assign({}, x, { estimator: 'Demo Estimator', assignedBy: 'Demo Estimator', assignedAt: '2026-12-01T00:00:00.000Z', updatedAt: new Date().toISOString() }); delete y.estOff; return y; })));
  const back = await until(async () => { await ev(A, () => window._gcLeadKeep && window._gcLeadKeep.heal && window._gcLeadKeep.heal()); return !(await who(A, { leadId: 'LBID' })) && !(await lead(A, 'LBID')).estimator; }, 20000, 1500); ok(back, 'an older open computer saves its old copy: he is off again');
  const imp = await ev(A, () => { const T = window._gcLeadInbox._test, l = window._crm.leads.find(x => x.id === 'LBID'), mk = o => Object.assign({ id: 'LI-Z' + Math.random().toString(36).slice(2, 7), title: 'Z', type: 'residential', estimator: 'Demo Estimator', contact: { name: 'Zed Sample' }, status: 'new', files: [], notes: [] }, o);
    const res = T.fromItem(mk({})), com = T.fromItem(mk({ type: 'commercial', bidDue: '2027-03-01', gc: 'Sample GC', source: 'Bid mail' })); return { res: (res.pm || '') + (res.estimator || ''), com: (com.pm || '') + (com.estimator || '') }; });
  ok(imp.res === '' && imp.com === 'Demo Estimator', 'the Lead Inbox: a residential item never brings him, a commercial one does as before', imp);
  /* Pick one by hand */
  await open(A, 'LBID'); await A.page().click('#gcl-drawer [data-lf-estchg]', { timeout: 5000 }).catch(() => {}); await sleep(500);
  await A.page().selectOption('#gcl-drawer [data-lf-who]', EST).catch(() => {}); await sleep(2500);
  ok((await who(A, { leadId: 'LBID' })) === 'Demo Estimator', 'a person picks him again: he is on again');
  /* an admin may still pick him by hand on a residential lead, and take him off */
  await ev(A, () => window._gcLeadFlow && window._gcLeadFlow.putOnEst('LRES', 'Demo Estimator')); await sleep(2500);
  ok((await who(A, { leadId: 'LRES' })) === 'Demo Estimator', 'an admin picks him by hand on a residential lead: he shows');
  await open(A, 'LRES'); await A.page().click('#gcl-drawer [data-lf-estoff]', { timeout: 5000 }).catch(() => {}); await sleep(2500);
  ok(!(await who(A, { leadId: 'LRES' })) && (await lead(A, 'LRES')).pm === 'Demo PM', 'and takes him off; the PM stays');
  ok(errsOf(A).length === 0, 'no page errors', errsOf(A).slice(0, 3)); await A.close();
  /* the estimator himself starts an estimate on a residential lead nobody has */
  const S = await comp('estoff-est', EST);
  await ev(S, () => window._gcPortalStage.start('LRES2')); await sleep(3500);
  let x = await lead(S, 'LRES2'); ok(x && !x.estimator, 'he starts an estimate on a residential lead nobody has: he is not made its estimator', x && x.estimator);
  await ev(S, () => window._gcPortalStage.start('LBID2')); await sleep(3500);
  x = await lead(S, 'LBID2'); ok(x && x.estimator === 'Demo Estimator', 'on a commercial one he is, as today', x && x.estimator);
  await S.close();
  /* the lead's PM may, a superintendent may not */

  const P = await comp('estoff-pm', PM); const may = await ev(P, () => { const F = window._gcLeadFlow, l = window._crm.leads.find(z => z.id === 'LRES'), o = window._crm.leads.find(z => z.id === 'LBID'); return F ? [/estchg|estoff/.test(F.estLine(Object.assign({}, l, { estimator: 'Demo Estimator', estOff: { 'demo estimator': { name: 'Demo Estimator', off: false } } }))), /estchg|estoff/.test(F.estLine(o))] : null; });
  ok(may && may[0] === true && may[1] === false, 'the lead\'s PM may change it; not on somebody else\'s lead', may); await P.close();
  ok(!TEXTS.some(t => /^\{"(send|reply|cust)/.test(JSON.stringify(t.q || '')) && t.b && (t.b.to || t.b.body || t.b.text)), 'no message to a customer', TEXTS.map(t => t.q));
} catch (e) { crash(e); }
end('ESTOFF');
