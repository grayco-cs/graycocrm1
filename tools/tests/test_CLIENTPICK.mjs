// test_CLIENTPICK.mjs [index.html] — owner 12/11: the job form's CLIENT box lists clients (one row each, "n jobs"), not past jobs;
// a pick links the saved job to that customer; no client by that name → "＋ Make new client" through patch CUSTALL's add.
import fs from 'fs';
const src = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const a = src.indexOf('/*CLIENTPICK*/'), b = src.indexOf('/*CLIENTPICK-END*/');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + ' ' + JSON.stringify(i === undefined ? '' : i)); } };
ok(a > 0 && b > a && src.indexOf('/*CLIENTPICK*/', a + 1) < 0, 'the patch is in the page once');
const part = src.slice(a, b).replace(/try\{var _cpCss[\s\S]*?catch\(e\)\{\}\n/, '');
const set = [];
const W = { _crm: { currentUser: { name: 'Office', role: 'office' },
  customers: [ { id: 'C1', name: 'Murphy and Sons', phone: '901-555-0100' }, { id: 'C1', name: 'Murphy and Sons' }, { id: 'C2', name: 'murphy  AND sons', email: 'ap@murphy.test' },
               { id: 'C3', name: 'Murphy Plumbing', deleted: true }, { id: 'C4', name: 'Delta Builders' } ],
  projects: [ { id: 'P1', name: 'C249 Paint southaven Arena and Police station', client: 'Murphy and Sons', startDate: '2026-10-01' },
              { id: 'P2', name: 'Older job', client: 'Murphy And Sons', customerId: 'C2', startDate: '2025-02-01' },
              { id: 'P3', name: 'Sub-only job', client: 'Delta Builders', subs: [{ name: 'Acme Roofing' }] } ],
  subs: [ { id: 'S1', name: 'Murphy Roofing (sub)' } ] },
  _setProjects(fn){ set.push(fn); W._crm.projects = fn(W._crm.projects); },
  _gcCustAllCloudOk: () => true,
  _gcCustAllAdd(c){ const n = { id: 'CUS_new', name: c.name, phone: c.phone || '', email: c.email || '' }; W._crm.customers.push(n); return n; } };
const CP = new Function('window', part + '\nreturn CP;')(W);
let R = CP.rows('murphy and');
ok(R.rows.length === 1 && R.rows[0].name === 'Murphy and Sons', 'one row per client (same id + same name ignoring case/spaces merged), deleted ones left out', R.rows.map(g => g.name));
ok(R.rows[0].n === 2 && R.rows[0].last.id === 'P1', '"2 jobs" and the last job', { n: R.rows[0].n });
let H = CP.html('murphy and', R);
ok(/👤 Clients/.test(H) && /2 jobs/.test(H) && /C249 Paint southaven/.test(H) && !/PROJECTS|Projects|Roofing|Subs/.test(H), 'the dropdown lists the client, no jobs heading, no subs', H);
ok(/Make new client &quot;murphy and&quot;/.test(H), 'no client named exactly that → "＋ Make new client" last');
R = CP.rows('Murphy and Sons'); H = CP.html('Murphy and Sons', R);
ok(R.exact && !/Make new client/.test(H), 'an exact client → no make-new row');
// pick → the job saved next is linked (customerId), phone filled only when empty
CP.pend(R.rows[0], '');
W._crm.projects = W._crm.projects.concat([{ id: 'P9', name: 'New job', client: 'murphy and sons', clientPhone: '901-000-1111' }]);
ok(CP.saw(W._crm.projects) === 1, 'the new job with that client is linked on its save');
await Promise.resolve(); await Promise.resolve();
const p9 = W._crm.projects.find(p => p.id === 'P9'), p1 = W._crm.projects.find(p => p.id === 'P1');
ok(p9.customerId === 'C1' && p9.clientPhone === '901-000-1111' && p9.clientEmail === 'ap@murphy.test', 'customerId set, typed phone kept, empty e-mail filled', p9);
ok(!p1.customerId, 'an older unchanged job is not touched');
ok(CP.saw(W._crm.projects) === 0, 'once only');
// make a new client
const m = CP.make('Riverside Church', '901-555-0199', '');
ok(m.c && m.c.id === 'CUS_new' && W._crm.customers.some(c => c.id === 'CUS_new'), 'make new client goes through the CUSTALL add');
W._gcCustAllCloudOk = () => false;
ok(!CP.make('Another Co').c && /cloud/.test(CP.make('Another Co').why), 'waits for the cloud customer list');
W._gcCustAllCloudOk = () => true;
W._crm.currentUser = { name: 'Acme', role: 'sub' };
ok(!CP.rows('murphy').rows.length && !CP.make('X Co').c, 'a sub login sees no clients and adds none');
console.log((fail ? 'FAILED ' : '') + 'CLIENTPICK ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
