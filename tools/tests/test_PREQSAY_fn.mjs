/* A PM replies to a customer's portal request: his own click posts it at once, so the screen says it is in their portal, not "On Approvals". Offline, made-up people. */
import { createRequire } from 'module'; const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
for (const [iso, night] of [['2027-02-03T17:00:00Z', false], ['2027-02-04T03:00:00Z', true]]) {
  W.setAt(iso); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false }); W.resetCaches(); W.RESEND.length = 0; W.put('gc_approval_queue', []);
  W.put('gc_portal_requests', [{ id: 'PQ-1', pid: W.S.pid, kind: 'change', text: 'A second closet rod', by: 'Sample Customer', status: 'received', at: iso, createdAt: iso, portal: 'customer', replies: [], history: [] }]);
  const r = await W.handlerCall('portal-req', { action: 'staff-reply', id: 'PQ-1', text: 'Yes, we can add it.' }, { authorization: 'Bearer good-pm' }), x = (W.get('gc_portal_requests') || [])[0], rp = (x.replies || [])[0] || {};
  console.log('INFO', JSON.stringify(r.data), rp.state);
  if (!night) ok(rp.state === 'shown' && r.data.sent === true && /In their portal now/.test(r.data.say), 'noon: it is posted and the screen says so', [r.data, rp]);
  else ok(rp.state !== 'shown' ? r.data.scheduled === true && !/On ✅ Approvals/.test(r.data.say) : r.data.sent === true, 'night: the screen says what really happened', [r.data, rp]);
  ok(!W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to))).length, (night ? 'night' : 'noon') + ': no e-mail to the customer', W.RESEND.map(m => m.to));
}
process.exit(bad ? 1 : 0);
