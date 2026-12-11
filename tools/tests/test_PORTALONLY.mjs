/* patch PORTALONLY tests: node tools/tests/test_PORTALONLY.mjs   (owner 12/11: "ONLY PORTAL JOBS SHOW HERE")
   The pure rule netlify/functions/_lib/portalonly.js — was a bid job ever on the bid portal? Made-up jobs only; no I/O. */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const PO = require('../../netlify/functions/_lib/portalonly.js');

let pass = 0, fail = 0;
function ok(name, got, want){ if (got === want) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + ' — got ' + got + ', want ' + want); } }
const on = (j, rows) => PO.everOnPortal(j, PO.activity(rows || {})(j.id));

const lead = { id: 'j_lead', title: 'RFB Notice', createdBy: 'lead-inbox', createdAt: '2026-12-01T10:00:00Z', status: 'open', visibility: 'private', autoPrivate: true, openedBy: 'auto', openedPrivateAt: '2026-12-01T10:00:00Z', leadInbox: { id: 'L1' } };
ok('lead-inbox job with nothing → false', on(lead), false);
ok('same job with a bid → true', on(lead, { bids: [{ job_id: 'j_lead', data: { jobId: 'j_lead', amount: 1000 } }] }), true);
ok('same job with only a withdrawn bid → false', on(lead, { bids: [{ job_id: 'j_lead', data: { withdrawn: true } }] }), false);
ok('same job with only a removed invite → false', on(lead, { invites: [{ job_id: 'j_lead', data: { createdBy: 'pat@example.com', archivedAt: '2026-12-02' } }] }), false);
ok('same job with an invite a person sent → true', on(lead, { invites: [{ job_id: 'j_lead', data: { createdBy: 'pat@example.com' } }] }), true);

const old = { id: 'j_old', title: 'Kimco Demo', createdBy: 'u_staff1', createdAt: '2026-09-03T15:00:00Z', status: 'open', visibility: 'private' };
ok('pre-11/12 job with no stamps → false', on(old), false);

const post = { id: 'j_post', title: 'Demo Clinic', createdBy: 'crm-post', createdAt: '2026-11-20T15:00:00Z', postedAt: '2026-11-20T15:00:00Z', postedBy: 'pat@example.com', status: 'open', visibility: 'public' };
ok('crm-post job with postedAt → true', on(post), true);
ok('old job with a person posting it (postedAt) → true', on(Object.assign({}, old, { postedAt: '2026-11-25T10:00:00Z' })), true);

const made = { id: 'j_made', title: 'Demo Warehouse', createdBy: 'u_staff1', createdAt: '2026-11-15T09:00:00Z', status: 'open', visibility: 'private' };
ok('bid-site-made job after 11/12 → true', on(made), true);
ok('automatic maker after 11/12 → false', on(Object.assign({}, made, { createdBy: 'auto' })), false);

const leadPlans = { plans: [{ id: 'j_lead', job_id: 'j_lead', data: { items: [{ name: 'A1.pdf', fileRef: 'staff/lead-inbox/x/A1.pdf' }, { name: 'Spec.pdf', fileRef: 'staff/2026-12/s.pdf', fromLead: true }] } }] };
ok('only Lead-Inbox plan files → false', on(lead, leadPlans), false);
ok('a plan file a person uploaded → true', on(lead, { plans: [{ id: 'j_lead', job_id: 'j_lead', data: { items: [{ name: 'A2.pdf', fileRef: 'staff/plans/j_lead/a2.pdf', by: 'pat@example.com' }] } }] }), true);

const marked = PO.mark([lead, post], {});
ok('mark() sets the field without changing the input', marked[0].everOnPortal === false && marked[1].everOnPortal === true && lead.everOnPortal === undefined, true);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
