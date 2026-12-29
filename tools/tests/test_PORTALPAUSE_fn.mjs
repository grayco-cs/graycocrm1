// test_PORTALPAUSE_fn.mjs — patch PORTALPAUSE (owner 12/16, ✅ Approvals screenshot: "keep clicking put in portal and it says it can't …
// that do not go through"). Data-entry mode (⏸ Automations paused until Jan 1) is on; an admin taps "✅ Approve — put in portal" on a
// "Put in the customer portal — Document: …" card (a change order here since patch PAYROLLWALL, owner 12/28: a certified payroll makes no card any more). The REAL portal.js on custportal_world's fake database (made-up data).
//   1. it goes through: the card is done (sent), the document is approved in the portal gate
//   2. nothing is e-mailed or texted to anyone (a portal post only)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
const { put, get, RESEND, handlerCall } = W;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
try {
  W.seedSample({ crmDocs: false });
  put('gc_automation_pause', { on: true, until: '2027-01-01', by: 'Demo Owner' });
  const now = new Date().toISOString();
  const q = (get('gc_approval_queue') || []).filter(x => x && x.kind !== 'portal_publish');
  q.push({ id: 'aq_gate_cp1', kind: 'portal_publish', status: 'waiting', step: 'pm', steps: ['pm'], pm: 'Sample PM', jobId: 'P1', jobName: 'Sample Job', to: '', channel: 'portal',
    subject: 'Show in the customer’s portal', title: '📄 Put in the customer portal — Document: Change order 1 - Fence.pdf', html: '<p>Approve puts it in the portal.</p>', attachments: [],
    createdAt: now, updatedAt: now, meta: { gateKey: 'd:DOCCP1', type: 'd', refId: 'DOCCP1', urgency: 'soon' }, madeBy: { kind: 'automation', name: 'Customer portal check', auto: 'portal_publish' } });
  put('gc_approval_queue', q);
  const mail0 = RESEND.length;
  const r = await handlerCall('portal', { action: 'approval', op: 'approve', id: 'aq_gate_cp1' }, { authorization: 'Bearer good-admin' });
  ok(r.status === 200 && r.data && r.data.ok !== false, '1 Approve — put in portal goes through while data-entry mode is on', r.data);
  const it = (get('gc_approval_queue') || []).find(x => x && x.id === 'aq_gate_cp1');
  ok(it && it.status === 'sent', '1 …the card is done', it && { st: it.status, err: it.error || it.lastError });
  const g = (get('gc_portal_gate') || []).find(x => x && x.id === 'd:DOCCP1');
  ok(g && g.st === 'approved', '1 …the document is approved for the portal', g);
  ok(RESEND.length === mail0, '2 nothing e-mailed (a portal post only)', RESEND.slice(mail0).map(m => m.subject));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('PORTALPAUSE ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
