// test_WELCOMELINK_fn.mjs <build-dir> — a PM saves the first appointment of a new customer; the server's clock comes 30 seconds later, then every
// 10 minutes. The customer must get ONE text, and that one has the portal link (not "your link comes later" and a second text). No browser. Made-up people.
import { H, P, SENT, clockRun, fresh, day, rows, ok, part, note, laterBy, sentTo } from './wholepath_world.mjs';
const say = w => JSON.stringify(w || {}).slice(0, 420);
await part('WELCOMELINK', '', async () => {
  H.cset('gc_automation_pause', { on: true, at: '2026-11-01T15:00:00.000Z', by: P.owner[1] });   /* data-entry mode, as in the CRM: ends by itself on January 4, 9 AM */
  H.cset('customers', [{ id: 'COLD', name: 'Oren Oldham', phone: '9015550202', createdAt: '2026-11-10T15:00:00.000Z' }]);
  await clockRun('cust-release'); laterBy(5 * 60000);
  const t = () => new Date().toISOString(), n = t();
  H.cset('leads', [{ id: 'LEADwelink1', name: 'Nora Newcomb', phone: '9015550201', email: 'nora@example.test', address: '22 Sample Ave, Memphis, TN 38104', type: 'Residential Reno', source: 'Phone call', stage: 'New Lead', pm: P.pm[1], pmEmail: P.pm[0], notes: 'Hall bath', createdBy: P.owner[1], createdByEmail: P.owner[0], createdAt: n, updatedAt: n }]);
  laterBy(90000); const a = t();
  H.cset('leads', rows('leads').map(l => Object.assign({}, l, { stage: 'Site Visit', updatedAt: a })));
  H.cset('schedule', [{ id: 'SCH_SPM_1', leadId: 'LEADwelink1', pid: '', title: '💲 Estimate — Nora Newcomb', date: day(1), time: '10:00', assignee: P.pm[1], assigneeEmail: P.pm[0], type: 'estimate', apptKind: 'estimate', phone: '9015550201', address: '22 Sample Ave, Memphis, TN 38104', by: P.pm[1], source: 'sendpm', addedAt: a, updatedAt: a }]);
  laterBy(30000); for (let i = 0; i < 4; i++) { const r = await clockRun('cust-release'); note('clock ' + (i + 1) + ': ' + say(r.welcome) + ' jobs ' + rows('projects').length); laterBy(10 * 60000); }
  /* a person makes the job afterwards (when the server did not): still one text in all, and she must have her link */
  if (!rows('projects').length) { const b = t(); H.cset('projects', [{ id: 'JWL1', name: 'Nora Newcomb', client: 'Nora Newcomb', clientPhone: '9015550201', clientEmail: 'nora@example.test', address: '22 Sample Ave, Memphis, TN 38104', status: 'estimating', type: 'Residential Reno', pm: P.pm[1], pmEmail: P.pm[0], leadId: 'LEADwelink1', createdBy: P.pm[1], createdAt: b, updatedAt: b }]); H.cset('leads', rows('leads').map(l => Object.assign({}, l, { projectId: 'JWL1', updatedAt: b }))); note('a person makes the job');
    laterBy(60000); for (let i = 0; i < 6; i++) { if (i === 3) { laterBy(26 * 36e5); note('the day after the appointment'); } const r = await clockRun('cust-release'); note('clock ' + (i + 5) + ': ' + say(r.welcome)); laterBy(10 * 60000); } }
  note('sent to her: ' + JSON.stringify([...sentTo('9015550201'), ...sentTo('nora@example.test')].map(x => [x.ch, x.at, x.subject || '', x.text.slice(0, 300)])));
  const tx = sentTo('9015550201').filter(x => x.ch === 'text'), ml = sentTo('nora@example.test').filter(x => x.ch === 'mail');
  ok('one text to the customer', tx.length === 1, tx.map(x => x.text)); ok('the first text has the portal link', !!tx[0] && /portal\.grayco-cs\.com\/\S*#?t?=?/.test(tx[0].text), tx.map(x => x.text)); ok('at most one e-mail', ml.length <= 1, ml.map(x => x.subject)); ok('one job for her, with this PM', rows('projects').length === 1 && rows('projects')[0].pm === P.pm[1], rows('projects').map(p => [p.id, p.pm, p.leadId]));
});
