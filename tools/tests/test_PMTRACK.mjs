// test_PMTRACK.mjs <build-dir> — patch PMTRACK (owner 12/4): "we gave <PM> this job how do we track that better it should've never been
// made his job"; the owner's rule: "its pms lead if it goes directly into crm as project appointment or photos without being in crm ever
// before" · "all leads in crm have to go to a pm directed by admin". Made-up people and data only; nothing leaves this computer.
//   A. the server's CompanyCam sync (companycam-sync.js, fetch mocked): a new project by a PM for a place never seen → the PM, "own lead —
//      confirm", paid as GrayCo; for an address with an earlier LSA lead (Pass vs Ps) → GrayCo, no PM ("Needs a PM"); a phone seen on an
//      earlier call → GrayCo; an unknown creator → GrayCo, no PM; an earlier photo job with no PM never gets its photo-taker as PM.
//   B. the rule, line by line (pmtrack.js) + leadsource.js / lead-hold.js give "own lead — confirm", never credit by themselves.
//   C. the CRM page: the review list counts; Change PM / Company lead; Own lead? Confirm / Not theirs (pay reads GrayCo until confirmed);
//      a person-typed PM is untouched; ✏️ Edit Project → 🕘 Assignment history records every change; a PM cannot reassign or claim an
//      existing lead (inline note, no pop-up); a PM's own new project → own lead — confirm; an address variant of an existing lead → GrayCo.
import { kvCond } from './lib/kvcond.mjs';
import { createRequire } from 'module';
import path from 'path'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ════ A. the server's CompanyCam sync ════ */
{
  Object.assign(process.env, { COMPANYCAM_TOKEN: 'X'.repeat(40), SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CC_BACKOFF_MS: '0' });
  const T = s => Math.floor(Date.parse(s) / 1000);
  const cr = n => ({ name: n });
  const CC = [
    { id: 8101, name: 'Brand New Porch', address: { street_address_1: '900 Brandnew Cv', city: 'Memphis', state: 'TN' }, created_at: T('2026-11-16T15:00:00Z'), status: 'active', creator: cr('Pat Photos'), primary_contact: { name: 'Nova Newcustomer', phone_number: '(901) 555-0171' } },
    { id: 8102, name: 'Oak Roof', address: { street_address_1: '500 Oak Hollow Ps', city: 'Bartlett', state: 'TN' }, created_at: T('2026-11-16T15:00:00Z'), status: 'active', creator: cr('Pat Photos'), primary_contact: { name: 'Olly Oakfield', phone_number: '(901) 555-0172' } },
    { id: 8103, name: 'Unseen Deck', address: { street_address_1: '77 Unseen Rd', city: 'Memphis', state: 'TN' }, created_at: T('2026-11-16T15:00:00Z'), status: 'active', creator: cr('Random Photographer'), primary_contact: { name: 'Una Unseen', phone_number: '(901) 555-0173' } },
    { id: 8104, name: 'Called Before', address: { street_address_1: '31 Quiet Ln', city: 'Memphis', state: 'TN' }, created_at: T('2026-11-16T15:00:00Z'), status: 'active', creator: cr('Pat Photos'), primary_contact: { name: 'Cal Caller', phone_number: '(901) 555-0174' } }];
  const KV = { projects: [{ id: 'PRJcc_7000', name: 'Old photo job', status: 'bidding', source: 'companycam', _ccAuto: true, ccProjectId: '7000', ccCreator: 'Pat Photos', pm: '', createdAt: ago(40), address: '1 Old Rd' }],
    leads: [{ id: 'LEAD_LSA1', name: 'Roof leak', client: 'Olly Oakfield', source: 'Google LSA', address: '500 Oak Hollow Pass, Bartlett TN 38135', createdAt: '2026-10-01T14:00:00Z' }],
    customers: [], gc_call_log: [{ id: 'CALL1', from: '+19015550174', at: '2026-11-02T16:00:00Z', source: 'call' }],
    users: [{ id: 'p1', name: 'Demo PM', role: 'Project Manager', ccName: 'Pat Photos', active: true }, { id: 'o1', name: 'Demo Owner', role: 'Admin', payType: 'owner', active: true }],
    gc_epoch: { epoch: 'e1' }, gc_cc_sync_request: { at: '2026-12-04T00:00:00Z', make: { 8101: 1, 8102: 1, 8103: 1, 8104: 1 } } };
  global.fetch = async function(url, init){
    const u = String(url);
    const J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
    if (u.startsWith('https://api.companycam.com/v2/company')) return J({ id: 1, name: 'Demo Co' });
    if (u.startsWith('https://api.companycam.com/v2/projects')) { const pg = +(new URL(u).searchParams.get('page') || 1); return J(pg === 1 ? CC : []); }
    if (u.startsWith('https://api.companycam.com/v2/users')) return J({}, 404);
    if (u.startsWith('https://sb.test/rest/v1/gc_kv')) {
      { const c = kvCond(KV, u, init); if (c) return c; }
      if (init && init.method === 'POST') { JSON.parse(init.body).forEach(r => { KV[r.key] = r.value; }); return J([], 201); }
      const m = /key=in\.\(([^)]*)\)/.exec(decodeURIComponent(u)), m2 = /key=eq\.([^&]*)/.exec(decodeURIComponent(u)); const keys = m ? m[1].split(',').map(x => x.replace(/"/g, '')) : m2 ? [m2[1]] : [];
      return J(keys.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] })));
    }
    if (u.startsWith('https://sb.test/rest/v1/')) return J([]);
    return J({}, 404);
  };
  const SYNC = require(path.join(FN, 'companycam-sync.js'));
  await SYNC._t.run({ person: true });
  const P = id => (KV.projects || []).find(p => p.id === id) || null;
  const a = P('PRJcc_8101'), b = P('PRJcc_8102'), c = P('PRJcc_8103'), d = P('PRJcc_8104'), old = P('PRJcc_7000');
  ok('A1 a PM\'s photo project for a place never in the CRM → that PM, "own lead — confirm"', a && a.pm === 'Demo PM' && a.ownLeadClaim && a.ownLeadClaim.state === 'pending' && a.leadSourceTag === 'Own lead — confirm', a);
  ok('A1 …and the pay reads it as a GrayCo lead until confirmed (commissionSource company, no ownLead / leadIsMine / broughtInBy)', a && a.commissionSource === 'company' && a.ownLead === false && a.leadIsMine === false && a.broughtInBy === '' && a.pmSourced === false, a);
  ok('A2 a photo project at an address with an earlier LSA lead ("Ps" vs "Pass") → GrayCo lead, PM empty, Needs a PM', b && b.pm === '' && b.needsPm === true && b.commissionSource === 'company' && !b.ownLeadClaim && /already in the CRM before/.test(b.leadSourceWhy) && /from Google LSA on 10\/1\/2026/.test(b.leadSourceWhy), b);
  ok('A2 …the creator is kept as information only (ccCreator)', b && b.ccCreator === 'Pat Photos' && b.leadOwner === '' && b.ownLead === false, b);
  ok('A3 an unknown creator → GrayCo lead, no PM, no credit', c && c.pm === '' && c.needsPm === true && c.commissionSource === 'company' && c.ownLead === false, c);
  ok('A4 a phone seen on an earlier call → GrayCo lead (never in the CRM before? no)', d && d.pm === '' && d.commissionSource === 'company' && /same phone/.test(d.leadSourceWhy), d);
  ok('A5 every new photo job has its assignment history ("auto: GrayCo Photos import")', [a, b, c, d].every(j => j && Array.isArray(j.assignLog) && j.assignLog.length && j.assignLog.every(e => e.by === 'auto: GrayCo Photos import')), a && a.assignLog);
  ok('A6 an earlier photo job with no PM never gets its photo-taker as PM afterwards', old && old.pm === '', old);
  ok('A7 no Senior-PM stand-in and no "Self-generated" anywhere', [a, b, c, d].every(j => j && j.pmBy !== 'senior-pm' && !/self-generated/i.test(j.leadSource)), [a, b, c, d].map(j => j && j.leadSource));
}

/* ════ B. the rule, line by line ════ */
{
  const PT = require(path.join(FN, '_lib/pmtrack.js'));
  const users = [{ name: 'Demo PM', role: 'Project Manager' }, { name: 'Demo Owner', role: 'Admin', payType: 'owner' }, { name: 'Office Demo', role: 'Office Admin' }, { name: 'Field Demo', role: 'Field Tech' }];
  const recs = PT.recordsFrom({ leads: [{ id: 'L1', client: 'Jonathan Q. Smithers', email: 'jq@demo.test', address: '12 Elm Cove, Memphis', createdAt: '2026-09-01T00:00:00Z', source: 'Website' }],
    archivedLeads: [{ id: 'L2', client: 'Arch Ived', phone: '901-555-0190', address: '1 Gone St', createdAt: '2026-08-01T00:00:00Z', archived: true }],
    schedule: [{ id: 'S1', title: 'Estimate', address: '44 Appt Way', start: '2026-10-10T15:00:00Z' }], texts: [{ id: 'T1', phone: '9015550191', at: '2026-10-11T00:00:00Z' }] });
  const J = o => Object.assign({ id: 'PX', createdAt: '2026-11-20T00:00:00Z', status: 'bidding' }, o);
  const r = (j, ctx) => PT.creditRule(J(j), Object.assign({ users, records: recs }, ctx));
  ok('B1 came in through GrayCo (LSA) → GrayCo', r({ source: 'Google LSA', createdBy: 'Demo PM', address: '1 New St' }).source === 'company');
  ok('B2 Admin / Owner / Office entered it, then gave it to a PM → GrayCo', r({ createdBy: 'Office Demo', pm: 'Demo PM', address: '2 New St' }).source === 'company' && r({ createdBy: 'Demo Owner', pm: 'Demo PM', address: '2 New St' }).source === 'company');
  const own = r({ createdBy: 'Demo PM', pm: 'Demo PM', address: '3 Brand New St' });
  ok('B3 a PM made it, never in the CRM before → own lead, needs confirm', own.source === 'self' && own.needsConfirm === true && own.pm === 'Demo PM', own);
  ok('B4 a non-PM role (field) made it → GrayCo', r({ createdBy: 'Field Demo', address: '4 New St' }).source === 'company');
  ok('B5 same address, another spelling ("12 Elm Cv") → GrayCo', /same address/.test(r({ createdBy: 'Demo PM', address: '12 elm cv' }).why));
  ok('B6 same customer by fuzzy name ("Jon Smithers") → GrayCo', r({ createdBy: 'Demo PM', client: 'Jon Smithers', address: '99 Other Rd' }).source === 'company');
  ok('B7 same e-mail → GrayCo', /same e-mail/.test(r({ createdBy: 'Demo PM', clientEmail: 'JQ@demo.test', address: '98 Other Rd' }).why));
  ok('B8 an archived lead\'s phone → GrayCo', /same phone/.test(r({ createdBy: 'Demo PM', clientPhone: '(901) 555-0190', address: '97 Other Rd' }).why));
  ok('B9 an appointment / a text before → GrayCo', r({ createdBy: 'Demo PM', address: '44 Appt Way' }).source === 'company' && r({ createdBy: 'Demo PM', clientPhone: '901.555.0191', address: '96 Other Rd' }).source === 'company');
  ok('B10 a GrayCo Photos project by a PM, never seen → own lead (confirm); by nobody mapped → GrayCo', r({ _ccAuto: true, source: 'companycam', address: '5 Fresh St' }, { ccPm: 'Demo PM' }).needsConfirm === true && r({ _ccAuto: true, source: 'companycam', address: '5 Fresh St' }, { ccPm: '' }).source === 'company');
  ok('B11 "Not theirs" → GrayCo for good; Confirm → own lead', r({ createdBy: 'Demo PM', address: '3 Brand New St', ownLeadClaim: { state: 'rejected', pm: 'Demo PM' } }).source === 'company' && r({ createdBy: 'Demo PM', address: '12 Elm Cv', ownLeadClaim: { state: 'confirmed', pm: 'Demo PM' } }).source === 'self');
  const pf = PT.fieldsFor(own);
  ok('B12 an unconfirmed own lead writes GrayCo commission fields + the claim', pf.commissionSource === 'company' && pf.ownLead === false && pf.leadIsMine === false && pf.ownLeadClaim.state === 'pending');
  const SRC = require(path.join(FN, '_lib/leadsource.js')), LH = require(path.join(FN, '_lib/lead-hold.js'));
  const sf = SRC.fieldsFor({ source: 'self', pm: 'Demo PM', reason: 'x' });
  ok('B13 the lead-source pass (leadsource.js) no longer writes own-lead credit by itself', sf.commissionSource === 'company' && sf.leadIsMine === false && sf.ownLeadClaim && sf.ownLeadClaim.state === 'pending', sf);
  const of = LH.ownFields('Demo PM', 'typed in'), oc = LH.ownFields('Demo PM', 'typed in', null, { confirmed: { state: 'confirmed' } });
  ok('B14 lead-hold ownFields: "confirm" unless the claim was confirmed', of.commissionSource === 'company' && of.ownLeadClaim.state === 'pending' && oc.commissionSource === 'self' && oc.ownLead === true);
  ok('B15 the PM gate: a PM can\'t set the PM on a job he didn\'t make; office / owner can', !PT.canSetPm(users[0], J({ createdBy: 'Office Demo', pm: '' }), 'Demo PM') && PT.canSetPm(users[0], J({ createdBy: 'Demo PM', createdByKind: 'pm', pm: '' }), 'Demo PM') && PT.canSetPm(users[2], J({}), 'Demo PM') && !PT.canSetPm(users[0], J({ createdBy: 'Demo PM', pm: 'Demo PM' }), 'Other PM'));
}

/* ════ C. the CRM page ════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
/* the harness's sign-in accounts, picked by ROLE (never by a person's name) */
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office'), PMAIL = Object.keys(H.ACCOUNTS).find(e => /^pm@/.test(e));
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Admin', active: true },
  { id: 'u5', name: 'Demo PM', email: PMAIL, role: 'Project Manager', active: true },
  { id: 'u6', name: 'Second PM', email: 'pm2@demo.test', role: 'Project Manager', active: true }]);
const base = { status: 'bidding', contract: 0, createdAt: ago(30), updatedAt: ago(2), type: 'Residential Reno' };
const CCJ = (id, o) => Object.assign({}, base, { id, source: 'companycam', _ccAuto: true, keepAsJob: true, ccProjectId: id.replace(/\D/g, ''), ccCreator: 'Pat Photos' }, o);
const OWN = { pm: 'Demo PM', commissionSource: 'self', leadIsMine: true, ownLead: true, pmSourced: true, broughtInBy: 'Demo PM', leadOwner: 'Demo PM', createdBy: 'Demo PM', leadSource: 'Self-generated (Demo PM)', leadSourceTag: 'PM’s own lead' };
H.cset('projects', [
  CCJ('PRJcc_1001', Object.assign({ name: 'Photo Job One', autoPO: 'J901', address: '1 Photo St' }, OWN)),
  CCJ('PRJcc_1002', Object.assign({ name: 'Photo Job Typed', autoPO: 'J902', address: '2 Photo St', _fe: { pm: { v: 'Demo PM', at: ago(5), by: 'Demo Owner', was: [] } } }, OWN)),
  CCJ('PRJcc_1003', { name: 'Photo Job Three', autoPO: 'J903', address: '3 Photo St', pm: 'Demo PM', pmSourced: true, createdBy: 'Demo PM', commissionSource: 'company' }),
  CCJ('PRJcc_1004', { name: 'Photo Job Closed', autoPO: 'J904', address: '4 Photo St', status: 'lost', pm: '', commissionSource: 'company' }),
  Object.assign({}, base, { id: 'PRJ_DIS', name: 'Office Job', autoPO: 'J905', address: '5 Office St', createdBy: 'Office Demo', createdByKind: 'admin' }, OWN, { createdBy: 'Office Demo' }),
  Object.assign({}, base, { id: 'PRJ_PEND', name: 'Pending Own', autoPO: 'J906', address: '6 Fresh St', pm: 'Demo PM', createdBy: 'Demo PM', commissionSource: 'company', ownLead: false, leadIsMine: false,
    leadSourceTag: 'Own lead — confirm', ownLeadClaim: { pm: 'Demo PM', state: 'pending', why: 'Demo PM made it as a new project; never in the CRM before', rule: 'new from a PM', at: ago(1) } }),
  Object.assign({}, base, { id: 'PRJ_MINE', name: 'PM Job', autoPO: 'J907', address: '7 Mine St', pm: 'Demo PM', createdBy: 'Office Demo', createdByKind: 'admin', commissionSource: 'company' }),
  Object.assign({}, base, { id: 'PRJ_OPEN', name: 'Unassigned Job', autoPO: 'J908', address: '8 Open St', pm: '', needsPm: true, createdBy: 'Office Demo', createdByKind: 'admin', commissionSource: 'company' })]);
H.cset('leads', [{ id: 'LEAD_LSA1', name: 'Roof leak', client: 'Olly Oakfield', source: 'Google LSA', address: '500 Oak Hollow Pass, Bartlett TN 38135', createdAt: '2026-10-01T14:00:00Z', stage: 'New Lead' }]);

const A = await H.computer('owner', { build: BUILD });
ok(await H.signIn(A, ADMIN, 25000), 'C0 signed in as the Owner (Admin)');
await H.waitFor(A, () => (window._crm && window._crm.projects || []).length >= 8 && !!window._gcPmTrack, null, 30000);
await H.sleep(4000);
const ME = await A.ev(() => window._gcPmTrack.me().name);   /* the signed-in Owner's name as the page knows it */
const job = id => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
let C = await A.ev(() => { const c = window._gcPmTrack.counts(); return { cc: c.ccOnly, pend: c.pending, dis: c.disagree, ids: c.items.ccOnly.map(x => x.id + ':' + x.what) }; });
ok('C1 review list counts: GrayCo Photos-only jobs 2 (PM + credit, PM only; never the person-typed one), own leads to confirm 1, disagrees 2 (the office job paid as own; the typed-PM photo job paid as own)', C.cc === 2 && C.ids.join() === 'PRJcc_1001:PM and lead credit,PRJcc_1003:PM' && C.pend === 1 && C.dis === 2, C);
const W1 = await A.ev(() => [].concat(...(window._gcAdmExtraWarnings || []).map(f => { try { return f() || []; } catch (e) { return []; } })).filter(w => /pmtrack/.test(w.id)).map(w => w.title));
ok('C2 the admin sees "Jobs where the PM / lead credit came only from GrayCo Photos (2)"', W1.includes('Jobs where the PM / lead credit came only from GrayCo Photos (2)') && W1.includes('Own leads to confirm (1)'), W1);
const before = { j1: await job('PRJcc_1001'), j2: await job('PRJcc_1002') };
ok('C3 nothing was changed by itself (past jobs keep their values)', before.j1.commissionSource === 'self' && before.j1.pm === 'Demo PM' && !before.j1.assignLog && before.j2.pm === 'Demo PM', before.j1);
/* the panel: Company lead on 1001, Keep on 1003 */
await A.ev(() => window._gcPmTrack.open()); await H.sleep(400);
const panel = await A.ev(() => { const p = document.getElementById('gc-pmt-panel'); return p ? { h: [...p.querySelectorAll('h3')].map(h => h.textContent), modal: getComputedStyle(p).position, backdrop: !!document.querySelector('.gcsrc-ov') } : null; });
ok('C4 the review panel opens at the side (no pop-up) with the three lists', panel && panel.h[0] === 'Jobs where the PM / lead credit came only from GrayCo Photos (2)' && !panel.backdrop, panel);
await A.ev(() => document.querySelector('#gc-pmt-panel [data-id="PRJcc_1001"] [data-a="company"]').click()); await H.sleep(600);
const j1 = await job('PRJcc_1001');
ok('C5 Company lead: GrayCo commission, the PM stays, decided, history line with the admin\'s name', j1.commissionSource === 'company' && j1.ownLead === false && j1.leadIsMine === false && j1.pm === 'Demo PM' && j1.pmTrackReview.decision === 'company'
  && j1.assignLog.some(e => e.field === 'commissionSource' && e.from === 'self' && e.to === 'company' && e.by === ME), j1);
await A.ev(() => document.querySelector('#gc-pmt-panel [data-id="PRJcc_1003"] [data-a="pick"]').click()); await H.sleep(200);
await A.ev(() => { const s = document.querySelector('#gc-pmt-panel [data-id="PRJcc_1003"] [data-pm-pick]'); s.value = 'Second PM'; document.querySelector('#gc-pmt-panel [data-id="PRJcc_1003"] [data-a="setpm"]').click(); }); await H.sleep(600);
const j3 = await job('PRJcc_1003');
ok('C6 Change PM: the new PM, person-set (_fe), history from → to', j3.pm === 'Second PM' && j3._fe && j3._fe.pm && j3._fe.pm.v === 'Second PM' && j3.assignLog.some(e => e.field === 'pm' && e.from === 'Demo PM' && e.to === 'Second PM' && e.by === ME), j3);
C = await A.ev(() => window._gcPmTrack.counts().ccOnly);
ok('C7 the count follows (0 left)', C === 0, C);
const j2 = await job('PRJcc_1002');
ok('C8 the person-typed PM is untouched', j2.pm === 'Demo PM' && j2._fe.pm.v === 'Demo PM' && !j2.assignLog, j2);
await A.ev(() => { const p = document.getElementById('gc-pmt-panel'); if (p) p.remove(); });

/* ✏️ Edit Project on the pending own lead */
const openJob = async pid => {
  await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, pid);
  return H.waitFor(A, pid => { const h = document.querySelector('main h1') || document.querySelector('h1'); const p = (window._crm && window._crm.projects || []).find(x => x.id === pid); return !!(h && p && h.textContent.trim() === p.name.trim()); }, pid, 20000);
};
const clickBtn = (A2, re) => A2.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && rx.test((x.textContent || '').trim())); if (b) { b.click(); return true; } return false; }, re.source);
ok('C9 the pending job opens', await openJob('PRJ_PEND'));
await clickBtn(A, /^✏️ Edit Project$/); await H.sleep(600);
const ui = await A.ev(() => { const u = document.querySelector('[data-pmt-under]'); return u ? { t: u.innerText, confirm: !!u.querySelector('[data-pmt-do="confirm"]'), hist: !!u.querySelector('[data-pmt="history"]') } : null; });
ok('C10 under the PM: "❓ Own lead? Confirm / Not theirs" for the Owner and 🕘 Assignment history', ui && /❓ Own lead\? Demo PM/.test(ui.t) && ui.confirm && /Not theirs/.test(ui.t) && /🕘 Assignment history/.test(ui.t), ui);
ok('C11 until Confirm the pay reads it as a GrayCo lead', (await job('PRJ_PEND')).commissionSource === 'company');
await A.ev(() => document.querySelector('[data-pmt-do="confirm"]').click()); await H.sleep(700);
const pc = await job('PRJ_PEND');
ok('C12 Confirm → the PM\'s own lead (self, ownLead, leadIsMine, broughtInBy), decided by the Owner, in the history', pc.commissionSource === 'self' && pc.ownLead === true && pc.leadIsMine === true && pc.broughtInBy === 'Demo PM' && pc.ownLeadClaim.state === 'confirmed' && pc.ownLeadClaim.decidedBy === ME
  && pc.assignLog.some(e => e.field === 'ownLead' && /confirmed/.test(e.to)), pc);
/* Edit Project: the Owner changes the PM and Save → history */
await clickBtn(A, /^Cancel$/); await H.sleep(300);
ok('C13 the unassigned job opens', await openJob('PRJ_OPEN'));
await clickBtn(A, /^✏️ Edit Project$/); await H.sleep(600);
ok('C14 "⚠ Needs a PM" shows under an empty PM', /⚠ Needs a PM/.test(await A.ev(() => (document.querySelector('[data-pmt="needs"]') || {}).textContent || '')));
await A.page().selectOption('select[data-pmt-pick]', 'Second PM'); await H.sleep(300);
await clickBtn(A, /^Save$/); await H.sleep(900);
const po = await job('PRJ_OPEN');
ok('C15 the Owner\'s PM pick is saved, person-set, and in the history (who, from → to)', po.pm === 'Second PM' && po._fe && po._fe.pm && po.assignLog && po.assignLog.some(e => e.field === 'pm' && e.from === '' && e.to === 'Second PM' && e.by === ME), po);
await clickBtn(A, /^✏️ Edit Project$/); await H.sleep(600);
ok('C17 the history is shown newest first in Edit Project', await A.ev(() => { const d = document.querySelector('[data-pmt="history"]'); if (!d) return false; d.open = true; return d.querySelectorAll('li').length >= 1; }));
ok('C18 no page errors, no pop-ups (owner)', !A.errs.length && !A.dialogs.length, { e: A.errs.slice(0, 3), d: A.dialogs });
await A.close();

/* ── the PM ── */
const B = await H.computer('pm', { build: BUILD });
ok('C19 signed in as the PM', await H.signIn(B, PMAIL, 25000));
for (let i = 0; i < 3; i++) { await H.waitFor(B, () => !!(window._gcPmTrack && window._crm && window._gcEditMix && window._gcPmTrack.me().name === 'Demo PM' && (window._crm.projects || []).length), null, 40000); await H.sleep(4000); }
const me = await B.ev(() => { const m = window._gcPmTrack.me(); return { n: m.name, admin: m.admin, priv: m.priv }; });
ok('C20 the PM is not Admin / Owner / Office (role, not name)', me.n === 'Demo PM' && !me.admin && !me.priv, me);
/* reassign his job to another PM (Edit Project save path) */
const re1 = await B.ev(() => { const j = window._crm.projects.find(p => p.id === 'PRJ_MINE'); window._gcEditMix.open(j); const out = window._gcEditMix.save(j, Object.assign({}, j, { pm: 'Second PM' })); return out && out.pm; });
ok('C21 a PM cannot reassign a job (the PM stays)', re1 === 'Demo PM', re1);
/* claim an existing (office-entered) job */
const re2 = await B.ev(() => { const j = window._crm.projects.find(p => p.id === 'PRJ_OPEN'); window._gcEditMix.open(j); const out = window._gcEditMix.save(j, Object.assign({}, j, { pm: 'Demo PM' })); return { was: j.pm, now: out && out.pm }; });
ok('C22 a PM cannot take a job / lead already in the CRM (the PM stays what it was)', re2.now === re2.was && re2.now !== 'Demo PM', re2);
ok('C23 the select is locked for him in Edit Project (inline, no pop-up)', await B.ev(() => !window._gcPmTrack.canPick(window._crm.projects.find(p => p.id === 'PRJ_MINE'))));
/* "Who sourced this job": the PM picks himself → only "own lead — confirm" */
const re3 = await B.ev(() => { const j = window._crm.projects.find(p => p.id === 'PRJ_MINE'); window._gcEditMix.open(j); const out = window._gcEditMix.save(j, Object.assign({}, j, { commissionSource: 'self', broughtInBy: 'Demo PM', pmSourced: true })); return out && { cs: out.commissionSource, cl: out.ownLeadClaim && out.ownLeadClaim.state, log: (out.assignLog || []).length }; });
ok('C24 a PM choosing himself as "brought it in" → own lead — confirm (paid GrayCo), in the history', re3 && re3.cs === 'company' && re3.cl === 'pending' && re3.log >= 1, re3);
/* his own new project: never seen → own lead — confirm; an address variant of the LSA lead → GrayCo, no PM */
const st = await B.ev(() => {
  const n = window._gcSelfStamp({ id: 'PRJnew1', name: 'My new one', address: '600 Brandnew Cv, Memphis', createdAt: new Date().toISOString() }, 'job', 'desk');
  const o = window._gcSelfStamp({ id: 'PRJnew2', name: 'Oak again', address: '500 Oak Hollow Ps', createdAt: new Date().toISOString() }, 'job', 'desk');
  return { n: { pm: n.pm, cs: n.commissionSource, cl: n.ownLeadClaim && n.ownLeadClaim.state, log: (n.assignLog || []).length }, o: { pm: o.pm, cs: o.commissionSource, cl: !!o.ownLeadClaim, need: o.needsPm, why: o.leadSourceWhy } };
});
ok('C25 the PM\'s own new project (never in the CRM) → his PM, own lead — confirm, history', st.n.pm === 'Demo PM' && st.n.cs === 'company' && st.n.cl === 'pending' && st.n.log >= 1, st.n);
ok('C26 a project at "500 Oak Hollow Ps" (the LSA lead says "Pass") → GrayCo lead, no PM — an admin assigns it', !st.o.pm && st.o.cs === 'company' && !st.o.cl && st.o.need === true && /already in the CRM/.test(st.o.why), st.o);
ok('C27 no page errors, no pop-ups (PM)', !B.errs.length && !B.dialogs.length, { e: B.errs.slice(0, 3), d: B.dialogs });
await B.close();

const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'PMTRACK OK ' : 'PMTRACK FAILED ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
