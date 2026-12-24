// test_OLDCUSTAPPT_fn.mjs <build-dir> — a customer from before January 4 with an open lead gets an appointment after January 4: nothing goes to him by
// itself, no text and no e-mail (owner: customers already in the CRM keep the portal only). The server's clock runs four times. No browser. Made-up people.
import { H, P, SENT, fresh, clockRun, day, ok, part, note, laterBy, sentTo } from './wholepath_world.mjs';
const say = w => JSON.stringify(w || {}).slice(0, 420);
/* the same person with a lead only, and with an earlier job too; the appointment is saved on `when` */
await part('OLDCUSTAPPT', '', async () => { for (const [name, when, jobs] of [['after January 4, a lead only', '2027-01-05T16:00:00Z', 0], ['after January 4, with an earlier job', '2027-01-05T16:00:00Z', 1], ['December 29, with an earlier job', '2026-12-29T16:00:00Z', 1]]) {
  fresh(); laterBy(Date.parse(when) - Date.now()); SENT.length = 0;
  H.cset('gc_automation_pause', { on: true, at: '2026-11-01T15:00:00.000Z', by: P.owner[1] });   /* data-entry mode, as in the CRM: ends by itself on January 4, 9 AM */
  H.cset('customers', [{ id: 'COLD', name: 'Oren Oldham', phone: '9015550202', email: 'oren@example.test', type: 'Homeowner', createdAt: '2026-11-10T15:00:00.000Z' }]);
  H.cset('projects', jobs ? [{ id: 'JOLD', name: 'Oldham Porch', client: 'Oren Oldham', customerId: 'COLD', clientPhone: '9015550202', clientEmail: 'oren@example.test', address: '9 Older Rd, Memphis, TN 38111', status: 'completed', type: 'Residential Reno', pm: P.pm[1], pmEmail: P.pm[0], createdAt: '2026-06-10T15:00:00.000Z', updatedAt: '2026-09-01T15:00:00.000Z' }] : []);
  H.cset('leads', [{ id: 'LOLD', name: 'Oren Oldham', phone: '9015550202', email: 'oren@example.test', address: '9 Older Rd, Memphis, TN 38111', stage: 'Contacted', pm: P.pm[1], pmEmail: P.pm[0], type: 'Residential Reno', source: 'Phone call', createdBy: P.owner[1], createdAt: '2026-11-10T15:00:00.000Z', updatedAt: '2026-12-01T15:00:00.000Z' }]);
  await clockRun('cust-release'); laterBy(5 * 60000); const a = new Date().toISOString();
  H.cset('schedule', [{ id: 'SCH_SPM_2', leadId: 'LOLD', pid: '', title: '💲 Estimate — Oren Oldham', date: day(1), time: '13:00', assignee: P.pm[1], assigneeEmail: P.pm[0], type: 'estimate', apptKind: 'estimate', phone: '9015550202', address: '9 Older Rd, Memphis, TN 38111', by: P.pm[1], source: 'sendpm', addedAt: a, updatedAt: a }]);
  laterBy(30000); for (let i = 0; i < 4; i++) { const r = await clockRun('cust-release'); note('clock ' + (i + 1) + ': ' + say(r.welcome)); laterBy(10 * 60000); }
  const x = [...sentTo('9015550202'), ...sentTo('oren@example.test')]; ok(name + ': nothing goes to him by itself', !x.length, x.map(m => [m.ch, m.text.slice(0, 260)]));
} });
