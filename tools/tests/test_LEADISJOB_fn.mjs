/* test_LEADISJOB_fn.mjs — owner 12/28: "These are already projects. They shouldn't be on this lead page anymore if they are made projects" and
   "projects are made as soon as we have appointment, estimate is sent or it's made in system". The rules alone (leadflow.js), and the proof that a
   project made from an OLD lead sends the customer nothing (the new-customer rule, _lib/newcust.js, exactly as it is). Made-up data only.
   TZ=America/Chicago node tools/tests/test_LEADISJOB_fn.mjs [repo folder] */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import fs from 'fs';
const require = createRequire(import.meta.url), REPO = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
if (!fs.existsSync(path.join(REPO, 'leadflow.js'))) { console.log('  ✗ FAIL no rule on this version: a lead that is a project stays on the Leads page'); console.log('LEADISJOB_fn 0/1'); process.exit(1); }
const C = require(path.join(REPO, 'leadflow.js')), D = d => '2026-12-' + String(d).padStart(2, '0') + 'T15:00:00.000Z';
const L = o => Object.assign({ id: 'L1', name: 'Porch repair', contactName: 'Pat Sample', phone: '(901) 555-0101', email: 'pat@example.com', address: '449 East Lawnwood Drive, Memphis, TN 38117', stage: 'Estimating', createdAt: D(10) }, o);
const P = o => Object.assign({ id: 'P1', name: 'Pat Sample porch', client: 'Pat Sample', clientPhone: '9015550101', address: '449 E Lawnwood Dr, Memphis TN 38117', status: 'estimating', createdAt: D(14) }, o);
const is = (l, ps, ls, env) => { const r = C.projectOf(l, C.jobIndex([].concat(ps), ls || [l]), Object.assign({ seesAll: true }, env)); return r ? r.pid + ':' + r.how : ''; };
/* linked, either way */
ok(is(L({ pid: 'P1' }), P({ address: '', clientPhone: '' })) === 'P1:linked', 'the lead knows its job');
ok(['projectId', 'convertedTo', 'jobId'].every(k => is(L({ [k]: 'P1' }), P({ address: '', clientPhone: '', client: 'X' })) === 'P1:linked'), 'the older ways a lead was linked count too');
ok(is(L(), P({ leadId: 'L1', address: '' })) === 'P1:linked' && is(L(), P({ fromLeadId: 'L1', address: '' })) === 'P1:linked', 'the job knows its lead');
ok(is(L({ pid: 'P1' }), P({ status: 'Archived' })) === '' && is(L({ pid: 'P1' }), P({ deleted: true })) === '', 'the job archived or deleted: the lead comes back');
ok(is(L({ pid: 'P9' }), P({ address: '1 Other St' }), null, { gone: () => true }) === '', 'the job deleted for good: the lead comes back');
ok(is(L({ pid: 'P9' }), P({ address: '1 Other St' }), null, { seesAll: false }) === 'P9:linked', 'a person who does not see that job: the lead stays a project');
/* typed by hand, nobody linked it */
ok(is(L(), P()) === 'P1:match', 'same street address (Drive / Dr, East / E) and same phone: it is that job');
ok(is(L({ phone: '', email: '' }), P()) === 'P1:match', 'same street address and same customer name');
ok(is(L({ phone: '', email: '', contactName: 'Lee Other' }), P()) === '', 'same address, other person: unsure, it stays');
ok(is(L({ address: '12 Oak St, Memphis' }), P()) === '', 'same phone, other address: another job, it stays');
ok(is(L({ address: '' }), P()) === '', 'no address on the lead: unsure, it stays');
ok(is(L(), P({ createdAt: '2026-06-01T12:00:00Z' })) === '', 'an old customer\'s job from June, a new lead in December at the same house: a new lead');
ok(is(L(), P({ createdAt: D(8) })) === 'P1:match' && is(L(), P({ createdAt: D(5) })) === '', 'made a few days before the lead: yes; a week before: no');
ok(is(L(), P({ createdAt: '' })) === '', 'a job with no day: unsure, it stays');
ok(is(L(), [P(), P({ id: 'P2' })]) === '', 'two such jobs: unsure, it stays');
ok(is(L(), P({ leadId: 'L2' }), [L(), L({ id: 'L2' })]) === '', 'that job is another lead\'s: it stays');
ok(is(L({ address: '449 Lawnwood Cv, Memphis' }), P()) === '' && is(L({ address: '449 E Lawnwood Dr, Olive Branch, MS 38654' }), P()) === '', 'another street kind or another ZIP: no');
ok(is(L({ contactName: 'Homeowner', phone: '', email: '' }), P({ client: 'Homeowner' })) === '', 'a word like Homeowner is no customer name');
/* bids are priced and posted from the Leads page */
const bid = { bid: () => true };
ok(is(L({ pid: 'P1' }), P({ status: 'bidding' }), null, bid) === '' && is(L({ pid: 'P1' }), P(), null, bid) === '', 'a commercial bid with a job at Bidding / Estimating stays where it is worked');
ok(is(L({ pid: 'P1', stage: 'Proposal Sent' }), P(), null, bid) === 'P1:linked' && is(L({ pid: 'P1' }), P({ status: 'active' }), null, bid) === 'P1:linked', 'sent, or the job is past that: off the page');
/* what makes a project */
const why = (l, s, e) => { const r = C.reasonOf(l, s, e); return r ? r.how : ''; };
ok(why(L({ apptDate: '2026-12-30', apptSetAt: D(20) })) === 'appointment' && why(L(), [{ leadId: 'L1', date: '2026-12-30', type: 'site visit', addedAt: D(20) }]) === 'appointment', 'an appointment with a date');
ok(why(L(), [{ leadId: 'L1', date: '', type: 'site visit' }]) === '' && why(L(), [{ leadId: 'L1', date: '2026-12-30', type: 'site visit', status: 'Cancelled' }]) === '', 'no date, or cancelled: no');
ok(why(L(), [], [{ id: 'E', leadId: 'L1', by: 'Demo PM', status: 'Draft', createdAt: D(20) }]) === 'estimate', 'an estimate somebody made in the CRM');
ok(why(L(), [], [{ id: 'E', leadId: 'L1', by: 'CRM', auto: true, createdAt: D(20) }]) === '' && why(L(), [], [{ id: 'E', leadId: 'L1', by: 'Demo PM', deleted: true }]) === '', 'a draft the CRM made alone, or a deleted one: no');
ok(why(L({ stage: 'Proposal Sent', stageChangedAt: D(20) })) === 'estimate' && why(L({ stage: 'Contacted' })) === '', 'a proposal sent; only a call does not make a project');
/* no message to the customer because a project was made: the real server functions, offline, texts and e-mails counted instead of sent */
const W = await import('./custportal_world.mjs'), SMS = [], f0 = globalThis.fetch; Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : f0(u, o);
W.setAt('2027-01-04T15:30:00Z'); W.fullClock(); W.newOnly(true); const F = f => require(path.join(W.FNDIR, f)), core = F('portal.js')._core, REL = F('cust-release.js'), WEL = F('_lib/welcome.js');
const fresh = () => { core._reset(); if (W.resetCaches) W.resetCaches(); for (const [f, k] of [['_lib/pause.js', 'reset'], ['_lib/personwall.js', '_reset'], ['_lib/golive.js', 'resetCutoff'], ['_lib/newcust.js', '_reset']]) try { F(f)[k](); } catch (e) {} };
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const out = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || ''))).length + SMS.length, run = async t => { W.setAt(t); fresh(); await REL._t.runRelease({}); };
WEL._D.portalUp = async () => ({ up: true });
const story = async born => {   /* a lead, then on January 5 its appointment is saved and the project makes itself */
  W.setAt('2027-01-04T15:30:00Z'); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = 0; SMS.length = 0; W.put('schedule', []); W.put('gc_automation_pause', { on: false }); W.put('gc_cust_quiet', {}); fresh(); await run('2027-01-04T15:30:00Z');
  const l = { id: 'LEADIN-j1', name: 'Bath remodel', contactName: 'Casey Sample', phone: '901-555-0350', email: 'casey.s@example.com', address: '350 Oak St, Memphis, TN 38117', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'Site Visit', createdAt: born, apptDate: '2027-01-07', apptSetAt: '2027-01-05T15:55:00Z', pid: 'PJ1' };
  W.setAt('2027-01-05T16:00:00Z'); W.put('leads', (W.get('leads') || []).concat([l]));
  W.put('projects', (W.get('projects') || []).concat([{ id: 'PJ1', name: l.name, client: l.contactName, clientEmail: l.email, clientPhone: l.phone, address: l.address, leadId: l.id, pm: W.S.pm.name, status: 'bidding', createdAt: '2027-01-05T15:56:00Z' }]));
  W.TABLES.gc_portal.push({ token: W.tok(), project_id: 'PJ1', revoked: false, created_at: '2027-01-05T15:56:00Z' });
  W.put('schedule', [{ id: 'APJ', type: 'site visit', title: 'Site visit', appointment: true, apptKind: 'site visit', leadId: l.id, pid: 'PJ1', date: '2027-01-07', time: '10:00', addedAt: '2027-01-05T15:55:00Z', createdAt: '2027-01-05T15:55:00Z' }]);
  for (const m of ['16:00', '16:10', '16:20', '17:05', '18:05', '19:05']) await run('2027-01-05T' + m + ':00Z');
  return out();
};
const oldN = await story('2026-12-20T15:00:00Z'), saidOld = SMS.map(x => x.Body).concat(W.RESEND.map(x => x.subject)), newN = await story('2027-01-05T15:00:00Z');
ok(oldN === 0, 'a project made on January 5 from a lead of December 20: no text and no e-mail to the customer', saidOld);
ok(newN >= 1 && SMS.length === 1 && /portal/i.test(SMS[0].Body), 'the same with a new customer of January 5: the one welcome text, as the rule says today', [newN, SMS.map(x => x.Body), W.RESEND.map(x => [x.to, x.subject])]);
const src = fs.readFileSync(path.join(REPO, 'leadflow.js'), 'utf8');
ok(!/portal\?|welcome|resend|twilio|sendSms|functions\/(texts|portal|auto-notify)/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'leadflow.js itself calls no text or e-mail function');
console.log('LEADISJOB_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
