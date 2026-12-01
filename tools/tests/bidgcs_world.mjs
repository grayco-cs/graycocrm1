/* patch BIDGCS: made-up bid leads / invitation e-mails shared by test_BIDGCS_fn.mjs and test_BIDGCS.mjs (no real people, no real data).
   PH: a stored PlanHub bid lead as it is today (before BIDGCS: no stamps) — its "Bid to" read 4 GCs (a GC, PlanHub, an architect, a
   "Builders" company nobody is sure about) and 16 unlabeled links (unsubscribe, a SendGrid tracker, a bare homepage, the same RFP
   actions twice, addenda out of order). */
const RFP = '6551a0c2e4b0d1002f3a9b71';
export const PH_ID = 'LEADIN-bidgcs-ph1';
export function phLead(extra){
  return Object.assign({
    id: PH_ID, inboxId: 'LI-bidgcs-ph1', name: 'Crossroads Fire Station No. 4 Reroof', address: '4410 Demo Station Rd, Crossroads, TN', city: 'Crossroads', state: 'TN',
    source: 'PlanHub', sources: ['PlanHub', 'BuildingConnected', 'Other'], leadKind: 'Commercial', type: 'Commercial Reno', stage: 'New Lead', origin: 'email',
    bidDue: '2026-12-09T14:00', bidRole: 'sub', estimator: 'Demo Estimator', assignedBy: 'Lead Inbox (Senior Estimator)',
    dueToCompany: 'Linkous Construction Company, Inc.', owner: 'Town of Crossroads', trades: ['Roofing'],
    gcs: [
      { key: 'linkous', name: 'Linkous Construction Company, Inc.', source: 'PlanHub', link: 'https://app.planhub.com/project/details/7d3c9a1e-41b2-4c55-9f0e-2a6b8c1d0e93', due: '2026-12-09', trades: ['Roofing'], packages: [] },
      { key: 'planhub', name: 'PlanHub', source: 'PlanHub', link: '', due: '2026-12-09', trades: [], packages: [] },
      { key: '4fdesign', name: '4FDesign', source: 'Other', link: 'https://www.mrplanroom.com/jobs/26-1184/solicitation', due: '2026-12-09', trades: [], packages: [] },
      { key: 'standard', name: 'Standard Builders, Inc.', source: 'Other', link: '', due: '2026-12-09', trades: [], packages: [] }],
    emails: [
      { from: 'notices@planhub.example', fromName: 'PlanHub', subject: 'New project near you: Crossroads Fire Station No. 4 Reroof', date: '2026-11-12T15:02:00Z' },
      { from: 'team@buildingconnected.com', fromName: 'Linkous Construction Company, Inc. via BuildingConnected', subject: 'Invitation to Bid: Crossroads Fire Station No. 4 Reroof', date: '2026-11-14T16:10:00Z' },
      { from: 'plans@mrplanroom.com', fromName: 'MR Plan Room', subject: 'Addendum 3 - Crossroads Fire Station No. 4', date: '2026-11-25T18:40:00Z' },
      { from: 'office@standardbuilders.example', fromName: 'Standard Builders', subject: 'Crossroads FS4', date: '2026-11-20T13:00:00Z' }],
    plansLinks: [
      { url: 'https://app.planhub.com/project/details/7d3c9a1e-41b2-4c55-9f0e-2a6b8c1d0e93', label: 'Project on PlanHub', board: 'PlanHub' },
      { url: 'https://app.planhub.com/settings/unsubscribe?u=8f2c1', label: 'Unsubscribe', board: 'PlanHub' },
      { url: 'https://url3665.planhubprojects.com/ls/click?upn=u001.Xk2Qp9VbT0', label: 'url3665.planhubprojects.com', board: '' },
      { url: 'https://www.mrplanroom.com/jobs/26-1184/solicitation', label: 'Solicitation & documents (MR plan room)', board: '' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP + '/info?utm_source=email', label: 'View this RFP', board: 'BuildingConnected' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP + '/bid-intent?intent=bidding&t=a1', label: 'Bidding', board: 'BuildingConnected' },
      { url: 'https://www.buildingconnected.com', label: 'www.buildingconnected.com', board: 'BuildingConnected' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP, label: 'BuildingConnected', board: 'BuildingConnected' },
      { url: 'https://www.mrplanroom.com/files/26-1184/Addendum%202%20-%202026.11.18.pdf', label: 'Addendum 2 - 2026.11.18.pdf', board: '' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP + '/submit', label: 'Send Bid', board: 'BuildingConnected' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP + '/bid-intent?intent=bidding&t=b7', label: 'Bidding', board: 'BuildingConnected' },
      { url: 'https://app.buildingconnected.com/opportunities/' + RFP + '/info?utm_source=reminder', label: 'View this RFP', board: 'BuildingConnected' },
      { url: 'https://www.mrplanroom.com/files/26-1184/Addendum%203%20-%202026.11.25.pdf', label: 'Addendum 3 - 2026.11.25.pdf', board: '' },
      { url: 'https://www.mrplanroom.com/files/26-1184/Addendum%201%20-%202026.11.10.pdf', label: 'Addendum 1 - 2026.11.10.pdf', board: '' },
      { url: 'https://u1234567.ct.sendgrid.net/ls/click?upn=abcDEF123', label: 'View plans', board: '' },
      { url: 'https://email.mg.mrplanroom.com/c/eJx9?u=https%3A%2F%2Fwww.mrplanroom.com%2Fjobs%2F26-1184%2Fplanholders', label: 'Plan holders list', board: '' }],
    createdAt: '2026-11-12T15:05:00Z', updatedAt: '2026-11-25T18:45:00Z'
  }, extra || {});
}
export const BC = { A: 'a1b2c3d4e5f60718293a4b5c', B: 'f0e1d2c3b4a5968778695a4b' };
/* two BuildingConnected invitations for one project from two GCs (raw e-mails as the leads@ webhook reads them) */
export function bcMail(which){
  const A = which === 'A';
  const gc = A ? 'Harbor Ridge Constructors' : 'Delta Mill Builders, LLC', id = A ? BC.A : BC.B;
  const base = 'https://app.buildingconnected.com/opportunities/' + id;
  const html = '<p>' + gc + ' invites you to bid on <b>Riverside Clinic Expansion</b>.</p>'
    + '<a href="' + base + '/info">View this RFP</a> <a href="' + base + '/submit">Send Bid</a> <a href="' + base + '/bid-intent?intent=bidding">Bidding</a>'
    + ' <a href="https://url3665.buildingconnected.com/ls/click?upn=zz' + id + '">View Project</a> <a href="https://app.buildingconnected.com/settings/notifications/unsubscribe">Unsubscribe</a>'
    + ' <a href="https://www.buildingconnected.com">www.buildingconnected.com</a>';
  const text = gc + ' invites you to bid on Riverside Clinic Expansion (Roofing).\nBids due December 15, 2026 at 2:00 PM CST.\n'
    + (A ? 'Architect: Fieldstone Studio Architects\n' : '') + 'Thanks,\n' + (A ? 'Pat Demo, Chief Estimator' : 'Lee Sample, Preconstruction') + '\n' + gc + '\n';
  return { id: 'm-bc-' + which, messageId: '<bc-' + which + '@test>', from: { email: 'team@buildingconnected.com', name: gc + ' via BuildingConnected', domain: 'buildingconnected.com' },
    to: [{ email: 'bids@test.example' }], cc: [], subject: 'Invitation to Bid: Riverside Clinic Expansion - Roofing', text, html, files: [], skipped: [], date: '2026-12-01T15:00:00Z' };
}
export function bcAi(which){
  const A = which === 'A', gc = A ? 'Harbor Ridge Constructors' : 'Delta Mill Builders, LLC', id = A ? BC.A : BC.B;
  const base = 'https://app.buildingconnected.com/opportunities/' + id;
  return { ok: true, kind: 'invitation', leads: [{ source_board: 'BuildingConnected', project_name: 'Riverside Clinic Expansion - Roofing', gc_name: gc, submit_to_company: gc, address: '200 Demo River Pkwy', city: 'Riverside', state: 'TN',
    bid_due_date: '2026-12-15', bid_due_time: '14:00', trades: ['Roofing'], lead_type: 'commercial',
    plans_links: [{ url: base + '/info', label: 'View this RFP' }, { url: 'https://app.buildingconnected.com/settings/notifications/unsubscribe', label: 'Unsubscribe' }] }] };
}
/* an MR plan room solicitation with addenda (the owner's own public bid) */
export function mrMail(){
  const f = n => 'https://www.mrplanroom.com/files/26-2207/Addendum%20' + n[0] + '%20-%20' + n[1] + '.pdf';
  const html = '<p>Town of Crossroads — Solicitation 26-2207 Public Works Garage Roof.</p><a href="https://www.mrplanroom.com/jobs/26-2207/solicitation">Solicitation & documents</a>'
    + ['3|2026.11.25', '1|2026.11.10', '2|2026.11.18'].map(x => '<a href="' + f(x.split('|')) + '">Addendum ' + x.replace('|', ' - ') + '.pdf</a>').join(' ')
    + '<a href="https://www.mrplanroom.com/account/email-preferences">Manage e-mail preferences</a>';
  return { id: 'm-mr-1', messageId: '<mr-1@test>', from: { email: 'plans@mrplanroom.com', name: 'MR Plan Room', domain: 'mrplanroom.com' }, to: [{ email: 'bids@test.example' }], cc: [],
    subject: 'Addendum 3 - Public Works Garage Roof (26-2207)', text: 'Owner: Town of Crossroads\nSealed bids due December 18, 2026 at 2:00 PM.\nArchitect: 4FDesign\n', html, files: [], skipped: [], date: '2026-12-01T16:00:00Z' };
}
export function mrAi(){
  return { ok: true, kind: 'addendum', leads: [{ source_board: 'Government', project_name: 'Public Works Garage Roof', owner: 'Town of Crossroads', submit_to_company: 'Town of Crossroads', bid_number: '26-2207', city: 'Crossroads', state: 'TN',
    bid_due_date: '2026-12-18', bid_due_time: '14:00', addendum_number: 3, lead_type: 'government', plans_links: [] }] };
}
