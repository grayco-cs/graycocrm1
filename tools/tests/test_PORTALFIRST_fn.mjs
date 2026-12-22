// test_PORTALFIRST_fn.mjs [build-dir] — patch PORTALFIRST (owner 12/22: "I want to send very little emails nothing like all those progress
// updates etc they can see it all in the portal … welcome texts portal links important things texted sure but most things is portal").
//   A  a staff page asks the server to announce a new paper (what the CRM does by itself after an upload / sent estimate): with the switch
//      OFF → no e-mail, no ✅ Approvals card, no Office to-do; the paper is still on the portal. A person's own 📣 still works.
//   B  the one-time pass: update / reminder / offer switches a CRM had saved ON go OFF; the few important ones are not touched; runs once.
// Made-up data only; nothing leaves the machine.
import { pathToFileURL } from 'url';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const Wd = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href), PS = Wd.S;
const A = require(path.join(build, 'netlify/functions/_lib/automations.js'));
const PMH = { authorization: 'Bearer good-pm' };
const list = k => { const v = Wd.get(k); return Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []); };
const cards = () => list('gc_approval_queue').filter(x => x.kind === 'portal_docs');
Wd.setAt('2026-12-22T17:00:00Z');   /* 11 AM Central: not quiet hours */
const world = on => { Wd.seedSample({ photos: 5, crmDocs: false }); Wd.RESEND.length = 0; Wd.put('gc_automations', { portal_docs_notice: on, _gcAutoMig_portalfirst1: { at: 'x' } }); A._t.reset(); Wd.resetCaches(); };
const ask = () => Wd.handlerCall('portal', { action: 'notify-docs', projectId: PS.pid }, PMH);
const age = () => { Wd.TABLES.gc_portal_notice = [{ doc_key: PS.pid + '|t1', project_id: PS.pid, title: 'Sample paper', first_seen_at: new Date(Date.now() - 3 * 3600e3).toISOString(), sent_at: null, batch_id: null, result: null }]; };

console.log('A. a new paper');
world(true); age();
let r = await ask();
ok(r.status === 200 && (cards().length === 1 || Wd.RESEND.length === 1), 'control: switch ON → the notice is made', { d: r.data, c: cards().length });
world(false); age(); const todo0 = JSON.stringify(Wd.get('gc_office_todos') || null);
r = await ask();
ok(r.status === 200 && r.data.ok && !r.data.queued && !r.data.todo && !r.data.waitMs, 'switch OFF → the page is told there is nothing to do', r.data);
ok(cards().length === 0 && Wd.RESEND.length === 0, 'no approval card and no e-mail', cards().length);
ok(JSON.stringify(Wd.get('gc_office_todos') || null) === todo0, 'no Office to-do');
r = await Wd.handlerCall('portal', { action: 'share-notice', projectId: PS.pid, files: [{ id: 'n1', name: 'Key dates.pdf' }], email: true, text: false, batch: 'pf_1' }, PMH);
ok(r.data.ok && r.data.queued && cards().length === 1, 'a person\'s own "tell the customer" still works', r.data);

console.log('B. the saved switches');
{
  const OFF = ['portal_docs_notice', 'weekly_update', 'monthly_statements', 'one_year_note', 'warranty_checkup_offer', 'estimate_followups', 'invoice_email_queue', 'final_invoice_reminders', 'ar_reminders', 'we_need_reminders', 'portal_invite_email', 'appt_confirmations', 'winback', 'inspection_offer', 'event_reminders'];
  const KEEP = ['customer_welcome', 'ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue', 'portal_gate_queue', 'sub_doc_expiry', 'lead_qualify_text'];
  const row0 = { customer_app_push: false }; OFF.concat(KEEP).forEach(k => { row0[k] = true; });
  const m = A.migrate(row0, '2026-12-22T18:00:00Z');
  ok(m.applied.includes('_gcAutoMig_portalfirst1') && OFF.every(k => A.valueOf(m.row, k) === false), 'updates, reminders and offers saved ON → OFF', OFF.filter(k => A.valueOf(m.row, k)));
  ok(A.valueOf(m.row, 'customer_app_push') === true, 'the portal app’s own notifications are ON (owner 12/22)');
  ok(KEEP.every(k => A.valueOf(m.row, k) === true), 'the few important ones stay ON', KEEP.filter(k => !A.valueOf(m.row, k)));
  m.row.weekly_update = true; const m2 = A.migrate(m.row);
  ok(!m2.applied.length && A.valueOf(m2.row, 'weekly_update'), 'runs once: an admin\'s later choice is kept');
}
console.log('\nPORTALFIRST_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
