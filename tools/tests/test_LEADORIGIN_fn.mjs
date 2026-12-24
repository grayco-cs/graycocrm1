// test_LEADORIGIN_fn.mjs <build-dir> — patch LEADORIGIN (owner 12/16), the server side: the rule file (_lib/lead-origin.js), the nightly
// check inside the nightly data check (data-check.js), its first-run migration, and the server's refusal of "PM's own" on a lead that is
// GrayCo's for sure (lead-source.js 'origin-own'). Made-up data only; fetch is mocked — nothing leaves this computer.
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
let GO = null; try { GO = require(path.join(FN, '_lib/lead-origin.js')); } catch (e) { GO = null; }
ok('0 the rule file exists (_lib/lead-origin.js)', !!GO);
if (!GO) { console.log('SOME FAIL 0/1'); process.exit(1); }
const PM = { name: 'Demo PM', kind: 'pm' }, OFF = { name: 'Office Demo', kind: 'office' }, ADM = { name: 'Demo Owner', kind: 'admin' };

/* ── 1. auto-filled channels ── */
const web = GO.atCreate({ id: 'L1', name: 'Web', origin: 'website', websiteLead: true, source: 'Website (grayco-cs.com)' }, null, {}, {}).lead;
const clm = GO.atCreate({ id: 'L2', name: 'Claim', source: 'Lead Inbox', mailbox: 'claims@grayco-cs.com', inboxId: 'LI-2' }, null, {}, {}).lead;
const txt = GO.atCreate({ id: 'L3', name: 'Text', textMessage: true, smsFrom: '+19015550111', source: 'Text message' }, null, {}, {}).lead;
const cc = GO.atCreate({ id: 'LCC_9', name: 'Photo', ccProjectId: '9', source: 'companycam' }, null, {}, {}).lead;
const bid = GO.atCreate({ id: 'L5', name: 'Bid', source: 'BuildingConnected', origin: 'email' }, null, {}, {}).lead;
ok('1 website, claims@, GrayCo-number text, CompanyCam and bid-platform leads get their channel by themselves', web.intakeChannel === 'website' && clm.intakeChannel === 'claims' && txt.intakeChannel === 'office_text' && cc.intakeChannel === 'companycam' && bid.intakeChannel === 'bid' && web.intakeChannelBy === 'auto',
  [web.intakeChannel, clm.intakeChannel, txt.intakeChannel, cc.intakeChannel, bid.intakeChannel]);
const offDef = GO.atCreate({ id: 'L6', name: 'Phoned' }, OFF, {}, {}).lead;
ok('2 typed in by the office with no pick → "Phone call to office"; GrayCo; locked', offDef.intakeChannel === 'office_call' && offDef.leadOrigin === 'grayco' && !!GO.lockReason(offDef, {}));

/* ── 2. the 12/16 bug, in the rule: a PM-typed lead with an old "own lead — confirm" from the hand-made rule ── */
const legacy = { id: 'L7', name: 'Gift', pm: 'Demo PM', source: 'Self-generated (Demo PM)', leadSourceTag: 'Own lead — confirm', ownLeadClaim: { pm: 'Demo PM', state: 'pending', rule: 'new from a PM' }, commissionSource: 'company' };
const fixed = GO.atCreate(legacy, PM, { channel: 'office_call' }, {}).lead;
ok('3 a PM-typed lead is GrayCo\'s by default (the old own-lead fields archived on originWas, never lost)', fixed.leadOrigin === 'grayco' && !fixed.ownLeadClaim && fixed.source === '' && (fixed.originWas || [])[0].fields.source === 'Self-generated (Demo PM)' && fixed.pm === 'Demo PM', fixed);
const own = GO.atCreate({ id: 'L8', name: 'Neighbor', pm: 'Demo PM', assignedBy: 'Demo PM' }, PM, { channel: 'ref_other', own: true, reason: 'my neighbor' }, {}).lead;
ok('4 a ticked own lead is pending (GrayCo until an admin approves); an office person or a PM cannot approve it', own.pmOwn.state === 'pending' && GO.originOf(own) === 'grayco' && !GO.decideOwn(own, OFF, 'approve').ok && !GO.decideOwn(own, PM, 'approve').ok);
const ap = GO.decideOwn(own, ADM, 'approve').lead;
ok('5 …an admin approves → "pm"; or sets it to GrayCo', GO.originOf(ap) === 'pm' && ap.commissionSource === 'self' && GO.originOf(GO.decideOwn(own, ADM, 'grayco').lead) === 'grayco');

/* ── 3. the server refuses "own" on a locked lead (lead-source.js) ── */
const KV = { leads: [{ id: 'LW', name: 'Website', phone: '(901) 555-0101', websiteLead: true, origin: 'website', createdAt: ago(9) },
  { id: 'LSAME', name: 'Same phone', phone: '901-555-0101', pm: 'Demo PM', assignedBy: 'Demo PM', createdAt: ago(1) },
  { id: 'LFREE', name: 'Free', phone: '901-555-0999', pm: 'Demo PM', assignedBy: 'Demo PM', createdAt: ago(1) }],
  customers: [], users: [{ name: 'Demo PM', email: 'pm.person@demo.test', role: 'Project Manager' }, { name: 'Demo Owner', email: 'owner.person@demo.test', role: 'Admin' }], gc_lead_origin: [] };
const writes = [];
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
let ME = 'pm.person@demo.test';
global.fetch = async function(url, init){
  const u = String(url), J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
  if (u.includes('/auth/v1/user')) return J({ email: ME });
  if (u.includes('/rest/v1/gc_staff')) return J([{ email: ME, name: ME === 'pm.person@demo.test' ? 'Demo PM' : 'Demo Owner', role: ME === 'pm.person@demo.test' ? 'staff' : 'admin', active: true }]);
  if (u.includes('/rest/v1/gc_kv') && (!init || !init.method || init.method === 'GET')) { const m = /key=in\.\(([^)]*)\)/.exec(decodeURIComponent(u)); const keys = m ? m[1].split(',').map(k => k.replace(/"/g, '')) : []; return J(keys.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] }))); }
  if (u.includes('/rest/v1/gc_kv') && init && init.method === 'POST') { const rows = JSON.parse(init.body); (Array.isArray(rows) ? rows : [rows]).forEach(r => { writes.push(r.key); KV[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; }); return J(null, 201); }
  return J([], 200);
};
const LS = require(path.join(FN, 'lead-source.js'));
const call = async (b) => { const r = await LS.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer t', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(b) }); return Object.assign({ status: r.statusCode }, JSON.parse(r.body)); };
const s1 = await call({ action: 'origin-own', leadId: 'LSAME', reason: 'mine' });
ok('6 the server refuses "PM\'s own" on a lead whose phone matches a website lead (409, GrayCo for sure)', s1.status === 409 && s1.locked === true && /GrayCo/.test(s1.error), s1);
const s2 = await call({ action: 'origin-own', leadId: 'LFREE', reason: 'my neighbor' });
ok('7 …and takes it on a lead nothing ties to GrayCo (pending, archived on gc_lead_origin)', s2.ok === true && s2.pmOwn && s2.pmOwn.state === 'pending' && writes.includes('gc_lead_origin'), s2);
const s3 = await call({ action: 'origin-decide', leadId: 'LFREE', choice: 'approve' });
ok('8 a PM cannot approve on the server (Admin role only)', s3.status === 403, s3);

/* patch PMMERGE (owner 12/24: "pms can merge duplicate leads if they make it to them"): the history line of a PM's merge saves — only when both records are his */
{ KV.projects = [{ id: 'PMINE', name: 'Mine', pm: 'Demo PM' }, { id: 'POTHER', name: 'Other', pm: 'Another PM' }];
  const mg = (from, to, action) => call({ action: 'log', entry: { job: to, name: 'x', action: action || 'merge', from, to, note: 'merged lead', reason: 'Demo PM' } });
  const m1 = await mg('LSAME', 'LFREE'), m2 = await mg('LFREE', 'PMINE'), m3 = await mg('LFREE', 'POTHER'), m4 = await mg('LW', 'LFREE'), m5 = await mg('LSAME', 'LFREE', 'unmerge'), m6 = await mg('LSAME', 'LFREE', 'override');
  ok('8b a PM merges two records of his own → the history line is saved', m1.ok === true && m2.ok === true, { m1, m2 });
  ok('8c …not into another PM\'s record, not a lead that is not his, no undo, no lead-source change', [m3, m4, m5, m6].every(x => x.status === 403), [m3, m4, m5, m6]); }

/* ── 4. the nightly check inside data-check.js: fills, lists, migrates — zero texts / e-mails ── */
const night = { leads: [
  { id: 'NWEB', name: 'Night Web', websiteLead: true, origin: 'website', stage: 'New Lead', createdAt: ago(3) },
  { id: 'NAPPT', name: 'Night Appt', intakeChannel: 'office_call', pm: 'Demo PM', assignedBy: 'Office Demo', assignedAt: ago(2), contactedAt: ago(2), stage: 'Site Visit', createdAt: ago(3) },
  { id: 'NOWN', name: 'Night Own', intakeChannel: 'walkin', pm: 'Demo PM', assignedBy: 'Demo PM', assignedAt: ago(2), stage: 'Estimating', createdAt: ago(3), source: 'Self-generated (Demo PM)', leadSourceTag: 'Own lead — confirm', ownLeadClaim: { pm: 'Demo PM', state: 'pending' }, commissionSource: 'company' },
  { id: 'NNOREC', name: 'Night No Record', intakeChannel: 'office_call', pm: 'Demo PM', stage: 'New Lead', createdAt: ago(3) },
  { id: 'NNOCH', name: 'Night No Channel', stage: 'New Lead', createdAt: ago(3) }],
  customers: [], schedule: [{ id: 'S1', leadId: 'NAPPT', type: 'Estimate appointment', title: 'Site visit', date: '2026-12-18T15:00', createdAt: ago(1), createdBy: 'Demo PM' }], estimates: [] };
const side = { list: [] }, sent = { sms: 0, mail: 0, push: 0 };
const core = { kvRead: async () => JSON.parse(JSON.stringify(night)),
  kvListUpdate: async (key, mutate) => { if (key !== 'gc_lead_origin') throw new Error('unexpected key ' + key); const m = mutate(JSON.parse(JSON.stringify(side.list))); if (m && m.list) side.list = m.list; return { ok: true }; },
  pushTo: async () => { sent.push++; }, sendEmail: async () => { sent.mail++; }, sendSms: async () => { sent.sms++; } };
const n1 = await GO.nightly(core, Date.now());
const by = Object.fromEntries(side.list.map(x => [x.id, x])), items = (by._check || {}).items || [];
ok('9 it fills a missing channel from known source data (website)', by.NWEB && by.NWEB.channel === 'website', by.NWEB);
ok('10 it adds the missing trail line from an existing appointment', by.NAPPT && (by.NAPPT.trail || []).some(t => t.k === 'appointment' && t.ref === 'appt:S1'), by.NAPPT);
ok('11 it lists the unconfirmed PM-own lead ("confirm PM-own or make GrayCo"), the assignment with no record, the missing channel and the stage ahead of its activity',
  items.some(x => x.id === 'NOWN' && /own_/.test(x.kind)) && items.some(x => x.id === 'NNOREC' && x.kind === 'assign_record') && items.some(x => x.id === 'NNOCH' && x.kind === 'channel') && items.some(x => x.id === 'NOWN' && x.kind === 'stage_ahead'), items.map(x => x.id + ':' + x.kind));
ok('12 zero texts, e-mails or pushes; the summary says so', sent.sms + sent.mail + sent.push === 0 && n1.sent === 0, { sent, n1 });
ok('13 the first run is the migration: every lead with no approved PM-own marked GrayCo, the old own-lead value kept ("was")', by._meta && by._meta.migrated && by._meta.migrated.n === 5 && by.NOWN.mig.origin === 'grayco' && by.NOWN.mig.was.source === 'Self-generated (Demo PM)' && by.NWEB.mig && !by.NWEB.mig.was, { meta: by._meta, mig: by.NOWN && by.NOWN.mig });
const snap = JSON.stringify(side.list.filter(x => x.id !== '_meta' && x.id !== '_check'));
night.leads[2].source = 'Changed later';   /* a later run never overwrites the archive */
await GO.nightly(core, Date.now() + 864e5);
const by2 = Object.fromEntries(side.list.map(x => [x.id, x]));
ok('14 the migration is idempotent (a second run changes no lead row, keeps the old value) and each run is logged', JSON.stringify(side.list.filter(x => x.id !== '_meta' && x.id !== '_check')) === snap && by2._meta.migrated.n === 5 && by2.NOWN.mig.was.source === 'Self-generated (Demo PM)' && by2._meta.runs.length === 2, by2._meta);
/* the nightly data check calls it (night run only) */
const dcSrc = require('fs').readFileSync(path.join(FN, 'data-check.js'), 'utf8');
ok('15 the nightly data check runs it on the night run (no new schedule, no browser timer)', /lead-origin\.js'\)\.nightly\(core/.test(dcSrc) && /if \(!out\.morning\)/.test(dcSrc));
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'ALL PASS ' : 'SOME FAIL ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
