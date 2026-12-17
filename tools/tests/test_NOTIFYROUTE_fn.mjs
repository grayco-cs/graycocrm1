// test_NOTIFYROUTE_fn.mjs [worktree] — patch NOTIFYROUTE (owner 12/9): the office, Owner 1 and Owner 2 mailboxes are read on one phone, so
// every staff alert showed 2–3 times. Each alert kind → ONE target by role (netlify/functions/_lib/route.js); the Owners get push / e-mail
// only for emergencies (unchanged routing), approvals waiting on an Owner (ONE 7 AM digest) and big money (≥ an editable amount, $5,000).
// Node only; everything mocked (Supabase REST: an in-memory gc_kv; Resend: recorded, never sent). Made-up people and addresses.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', SMS_ALERTS_OFF: '1' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'PORTAL_MAIL_OFF', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'APPR_PING_OFF', 'OWNWEEK_OFF'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', off: 'office@grayco-cs.com', offP: 'olive@grayco-cs.com', pm: 'pat.pm@grayco-cs.com', est: 'eddie.est@grayco-cs.com', ex: 'exa.exec@grayco-cs.com' };
const OWN = [{ slot: 1, email: EM.o1, name: 'Ann Owner' }, { slot: 2, email: EM.o2, name: 'Ben Owner' }];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body || '{}')); return J(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') { const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []); }
      const body = JSON.parse(init.body || '{}'); KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null);
    }
    return J(200, []);
  }
  return J(404, {});
};
const to = mails => mails.map(x => [].concat(x.to).join(',')).join(' | ');

/* the route table, with its I/O in memory */
const R = require(path.join(SRC, '_lib/route.js'));
let SET = null; const TOLD = {};
R._D.kvGet = async k => (k === R.KEY ? SET : k === R.TOLD ? TOLD.v || null : null);
R._D.kvCas = async (k, f) => { if (k === R.KEY) { SET = f(SET); return SET; } if (k === R.TOLD) { const v = f(TOLD.v ? JSON.parse(JSON.stringify(TOLD.v)) : null); if (v !== undefined) TOLD.v = v; return v; } return null; };
R._D.owners = async () => OWN;
R._D.center = async () => ({ aliases: [{ address: 'billing@grayco-cs.com', kind: 'alias', mailbox: EM.off }, { address: 'bids@grayco-cs.com', kind: 'group', mailbox: '' }] });
let PREFS_OFF = [];   /* people whose own 🔔 e-mail switch is off */
R._D.filterMail = async (list, kind) => ({ keep: list.filter(e => PREFS_OFF.indexOf(e) < 0), dropped: list.filter(e => PREFS_OFF.indexOf(e) >= 0) });
const reset = () => { SET = null; delete TOLD.v; R._reset(); PREFS_OFF = []; MAIL.length = 0; };

(async () => {
  console.log('1. the table — each kind → its default target, by role (never a name)');
  reset();
  const ctx = { owners: OWN, office: [EM.off], job: [EM.pm, EM.est] };
  const exp = {
    sub_signup: [EM.off], supplier_signup: [EM.off], sub_bid: [EM.pm, EM.est], sub_question: [EM.pm, EM.est], sub_message: [EM.pm, EM.est], plan_pickup: [EM.pm, EM.est],
    warranty: [EM.pm, EM.est], portal_message: [EM.pm, EM.est], selection: [EM.pm, EM.est], signature: [EM.pm, EM.est], planroom: [EM.off], hiring_resume: [EM.o2],
    report_owner_weekly: [EM.o1], report_scheduled: [EM.o1], report_health: [EM.o1], report_price_index: [EM.o1], report_marketing: [EM.o1],
    emergency: [], approval_owner: [], planning_scan: [], job_assigned: [], admin_post: [], prebid: [], big_money: [EM.o2],
    portal_problem: [EM.o1],   /* patch PWROUTE (owner 12/16: portal / bid site errors → Owner 1 only) */
    sync_problem: [EM.o2]   /* patch LOCALSAFE: the Owners (Owner 2's mailbox is read by Owner 1 — one copy) */
  };
  const table = {};
  R.KINDS.forEach(k => { const r = R.route(k.id, Object.assign({}, ctx, { amount: 9000 })); table[k.id] = r.label + ' → ' + r.to.join(','); ok(JSON.stringify(r.to) === JSON.stringify(exp[k.id]), k.id + ' → ' + r.label + (r.to.length ? '' : ' (nobody by e-mail now)'), r); });
  ok(Object.keys(exp).length === R.KINDS.length, 'every kind in the table is checked', R.KINDS.map(k => k.id));
  /* patch ASSIGNNOTE: job_assigned (group Team, default "the person assigned") — the person in the CRM + their work-hours text, never e-mail */
  { const ja = R.route('job_assigned', Object.assign({}, ctx, { assignee: [EM.est] })), k = R.kindOf('job_assigned');
    ok(k && k.group === 'Team' && k.def === 'assignee' && k.opts.join() === 'assignee,crm' && ja.target === 'assignee' && !ja.to.length && !ja.push.length && ja.crm.join() === EM.est,
      'job_assigned (Team): the person assigned — 🔔 in the CRM, never e-mail / push', ja);
    ok(R.targetOf('job_assigned', { targets: { job_assigned: 'crm' } }) === 'crm' && R.targetOf('job_assigned', { targets: { job_assigned: 'owners' } }) === 'assignee', 'job_assigned: an Owner may pick "In the CRM only" (no text); nothing else'); }
  /* patch ADMINPOST: admin_post (group Team, default "the job's estimator") — the estimator in the CRM + a work-hours text, never e-mail;
     nobody is the estimator → nobody (owner 12/10: the job is open to all) */
  { const k = R.kindOf('admin_post'), a1 = R.route('admin_post', Object.assign({}, ctx, { estimator: [EM.est], estimators: [EM.est, EM.pm] })), a2 = R.route('admin_post', Object.assign({}, ctx, { estimator: [], estimators: [EM.est, EM.pm] }));
    ok(k && k.group === 'Team' && k.def === 'estimator' && k.opts.join() === 'estimator,crm' && a1.target === 'estimator' && !a1.to.length && !a1.push.length && a1.crm.join() === EM.est,
      'admin_post (Team): the job\'s estimator — 🔔 in the CRM, never e-mail / push', a1);
    ok(a2.via === 'estimator' && !a2.crm.length && !a2.to.length && !a2.push.length && /no estimator/.test(a2.why) && /open to all/.test(a2.why), 'admin_post: no estimator on the job → nobody (open to all), never every estimator', a2);
    ok(R.targetOf('admin_post', { targets: { admin_post: 'crm' } }) === 'crm' && R.targetOf('admin_post', { targets: { admin_post: 'office' } }) === 'estimator', 'admin_post: an Owner may pick "In the CRM only" (no text); nothing else'); }
  /* patch PREBID: prebid (group Team, default "team") — admins + the job's estimator / PM in the CRM (never e-mail / push); "In the CRM only" = no text */
  { const k = R.kindOf('prebid'), p1 = R.route('prebid', Object.assign({}, ctx, { admins: [EM.o2, EM.off], estimator: [EM.est], pm: [EM.pm, EM.o2] }));
    ok(k && k.group === 'Team' && k.crmOnly && p1.via === 'team' && JSON.stringify(p1.crm) === JSON.stringify([EM.o2, EM.off, EM.est, EM.pm]) && !p1.to.length && !p1.push.length,
      'prebid (Team): admins + the estimator + the PM — 🔔 in the CRM, once each, never e-mail / push', p1);
    ok(R.targetOf('prebid', { targets: { prebid: 'crm' } }) === 'crm' && R.targetOf('prebid', { targets: { prebid: 'office' } }) === 'team', 'prebid: an Owner may pick "In the CRM only" (no texts); nothing else'); }
  const src = fs.readFileSync(path.join(SRC, '_lib/route.js'), 'utf8');
  /* the owner's own words quoted in a comment (PWROUTE: "…go to Nick…") are not routing — the code (comments stripped) names nobody */
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
  ok(!/wjohnson|ngray|wesley|nick/i.test(code), 'route.js names nobody (roles / slots only)');

  console.log('2. the Owners: nothing by e-mail / push except emergency (unchanged), the owner-approval digest and big money');
  const ownerKinds = R.KINDS.filter(k => { const r = R.route(k.id, Object.assign({}, ctx, { amount: 100 })); return r.to.some(e => e === EM.o1 || e === EM.o2) || r.push.some(e => e === EM.o1 || e === EM.o2); }).map(k => k.id);
  ok(ownerKinds.every(k => /^report_/.test(k) || k === 'hiring_resume' || k === 'portal_problem' /* PWROUTE: portal errors → Owner 1 */ || k === 'sync_problem' /* LOCALSAFE (owner 12/17): "I get an alert if it isn't saving to cloud" */) && ownerKinds.filter(k => /^report_/.test(k)).length === 5, 'below the big-money amount: an Owner is only on the report e-mails (Owner 1) and the in-CRM résumé notice (owner 12/9: résumés → Owner 2)', ownerKinds);
  ok(R.KINDS.filter(k => /^report_/.test(k.id)).every(k => { const r = R.route(k.id, ctx); return r.to.join() === EM.o1 && r.push.join() === EM.o1; }), 'reports → Owner 1 only (Owner 2 reads them in the CRM)');
  ok(R.route('emergency', Object.assign({ keep: [EM.o1, EM.off] }, ctx)).target === 'keep' && R.route('emergency', Object.assign({ keep: [EM.o1, EM.off] }, ctx)).to.length === 2, 'emergency: the current emergency routing (keep), not changeable', R.route('emergency', Object.assign({ keep: [EM.o1, EM.off] }, ctx)));
  ok(R.clean({ targets: { emergency: 'crm' } }).targets.emergency === undefined, 'an emergency target cannot be changed from the settings');
  ok(R.route('approval_owner', ctx).target === 'digest' && R.route('approval_owner', ctx).to.length === 0, 'approvals waiting on an Owner: no e-mail per item (the 7 AM digest carries them)');
  let bm = R.route('big_money', Object.assign({ amount: 4999.99 }, ctx));
  ok(bm.target === 'crm' && !bm.to.length && !bm.push.length, 'big money: $4,999.99 < $5,000 → in the CRM only', bm);
  bm = R.route('big_money', Object.assign({ amount: 5000 }, ctx));
  ok(bm.to.join() === EM.o2 && bm.push.slice().sort().join() === [EM.o1, EM.o2].sort().join(), 'big money: $5,000 → the Owners: each Owner\'s own phone push; ONE e-mail (Owner 2\'s mailbox is read on Owner 1\'s phone — Owner 1\'s copy left out)', bm);
  bm = R.route('big_money', { amount: 7000, owners: OWN, settings: { bigMoney: 10000 } });
  ok(bm.target === 'crm', 'the amount is an Owner setting: $10,000 → a $7,000 invoice stays in the CRM', bm);

  console.log('3. a job\'s alert: PM / estimator; nobody on the job → the office; never the Owners');
  ['sub_bid', 'sub_question', 'sub_message', 'plan_pickup', 'warranty', 'portal_message', 'selection', 'signature'].forEach(k => {
    const r = R.route(k, { owners: OWN, office: [EM.off], job: [] });
    ok(r.to.join() === EM.off && r.via === 'office', k + ': nobody on the job → the office', r);
  });
  const sp = require(path.join(SRC, 'subportal.js'))._notifyroute;
  const sfC = [{ email: EM.o1, roles: ['Posted it'] }, { email: EM.pm, roles: ['PM'] }, { email: EM.est, roles: ['Estimator'] }];
  ok(sp.nrJob(sfC).join() === [EM.pm, EM.est].join(), 'subportal: the job\'s PM + estimator — not the Owner who posted it', sp.nrJob(sfC));
  ok(sp.nrJob([{ email: EM.o1, roles: ['Posted it'] }]).length === 0, 'subportal: only the poster (an Owner) on the job → the office (via route)');

  console.log('4. shared mailbox + its reader: one copy; aliases collapse');
  const CENTER = await R._D.center();
  let r = R.route('sub_signup', { owners: OWN, office: ['billing@grayco-cs.com', EM.off], center: CENTER });
  ok(r.to.join() === EM.off, 'billing@ (an alias on office@) + office@ → ONE e-mail to office@', r);
  r = R.route('sub_signup', { owners: OWN, office: [EM.off], settings: { targets: { sub_signup: 'owners' } } });
  ok(r.to.join() === EM.o2 && r.dropped.some(d => d.email === EM.o1), 'Owner 1 reads Owner 2\'s mailbox: both Owners on one alert → one copy', r);
  r = R.collapse([EM.off, EM.o1], { owners: OWN, office: [EM.off] });
  ok(r.join() === EM.off, 'the office mailbox + Owner 1 (who reads it) → office only', r);
  r = R.collapse([EM.off, EM.o1], { owners: OWN, office: [EM.off], settings: { readers: {} } });
  ok(r.join() === [EM.off, EM.o1].join(), 'readers turned off in ⚙ Settings → both (an Owner\'s choice)', r);
  r = R.route('sub_bid', { owners: OWN, job: ['Pat.PM+bids@grayco-cs.com', EM.pm, 'pat.pm@in.grayco-cs.com'] });
  ok(r.to.join() === EM.pm, 'a "+tag" / in.grayco-cs.com copy / capitals of the same person → one e-mail', r);

  console.log('5. a new sub / supplier sign-up → the office only, once');
  reset();
  await sp.notify({ kind: 'registered', user: { id: 'u_sub1', role: 'sub', approved: false, company: 'Demo Roofing', name: 'Sam Sub', email: 'sam@demoroof.test', trades: ['Roofing'] } });
  ok(MAIL.length === 1 && to(MAIL) === EM.off && /Approve new sub/.test(MAIL[0].subject), 'sub sign-up: ONE e-mail, to the office (no Owner)', MAIL.map(x => [x.to, x.subject]));
  await sp.notify({ kind: 'registered', user: { id: 'u_sub1', role: 'sub', approved: false, company: 'Demo Roofing', name: 'Sam Sub', email: 'sam@demoroof.test', trades: ['Roofing'] } });
  ok(MAIL.length === 1, 'the same sign-up told again (the second route, :1574) → no second e-mail (ledger gc_notify_told)', MAIL.length);
  await sp.notify({ kind: 'registered', user: { id: 'u_sup1', role: 'supplier', approved: true, company: 'Demo Lumber', name: 'Sue Supply', email: 'sue@demolumber.test' } });
  ok(MAIL.length === 2 && [].concat(MAIL[1].to).join() === EM.off && /New supplier/.test(MAIL[1].subject), 'supplier sign-up: the office only (was office + Owners in one e-mail)', MAIL.map(x => [x.to, x.subject]));
  ok(!MAIL.some(x => [].concat(x.to).some(e => e === EM.o1 || e === EM.o2)), 'no Owner e-mail for either sign-up');
  ok(R.route('sub_signup', { owners: OWN }).push.join() === EM.off && R.route('supplier_signup', { owners: OWN }).push.join() === EM.off, 'the phone push for a sign-up: the office (no Owner push)');
  ok(await R.once('signup:x1') === true && await R.once('signup:x1') === false, 'portal-access bid-site request uses the same once() ledger (one request = one notice)');
  const pa = fs.readFileSync(path.join(SRC, 'portal-access.js'), 'utf8');
  ok(/routeNow\('sub_signup'/.test(pa) && !/sendMail\(await ownerEmails\(\), 'Bid site request/.test(pa), 'portal-access.js: the bid-site request goes through route.js (office), not ownerEmails()');

  console.log('6. sub bid with nobody on the job (bidnotify) → the office, never the Owners');
  const BN = require(path.join(SRC, '_lib/bidnotify.js'));
  const sent = [], led = {};
  const kvCas = async (k, f) => { const v = f(led[k]); if (v !== undefined) led[k] = v; return v; };
  let out = await BN.notify({ jobId: 'j1', sub: { email: 'sam@demoroof.test' }, subject: 'Our bid', text: 'Our price is $1' }, [], { kvCas, now: () => Date.now(), fallback: async () => (R.route('sub_bid', { job: [], office: [EM.off], owners: OWN })).to, send: async e => { sent.push(e); return { ok: true }; } });
  ok(out.to.join() === EM.off && sent.join() === EM.off, 'a matched bid job with no PM / estimator → office@ once (was both Owners)', out);
  out = await BN.notify({ jobId: 'j1', sub: { email: 'sam@demoroof.test' }, subject: 'Our bid', text: 'Our price is $1' }, [], { kvCas, now: () => Date.now(), fallback: async () => [EM.off], send: async e => { sent.push(e); return { ok: true }; } });
  ok(sent.length === 1 && out.already.join() === EM.off, 'the same bid again → not twice');
  out = await BN.notify({ jobId: 'j2', sub: { email: 'x@y.test' }, subject: 's', text: 't' }, [{ email: EM.pm, roles: ['PM'] }, { email: EM.off, roles: ['Estimator'] }], { kvCas, now: () => Date.now(), shared: [EM.off], send: async e => { sent.push(e); return { ok: true }; } });
  ok(out.to.join() === EM.pm, 'a job with its PM: the PM only (a shared mailbox in the contacts is still dropped)', out);

  console.log('7. plan pickup (ppalert) → the estimator / PM; unassigned or a plan-room login → the office; never the Owners');
  const PA = require(path.join(SRC, '_lib/ppalert.js'));
  const USERS = [{ name: 'Olive', email: EM.offP, role: 'Office Manager', active: true }, { name: 'Eddie', email: EM.est, role: 'Estimator', active: true }, { name: 'Pat', email: EM.pm, role: 'Project Manager', active: true },
    { name: 'Ann', email: EM.o1, role: 'Admin', active: true }, { name: 'Ben', email: EM.o2, role: 'Admin', active: true }];
  const P = { users: USERS, owners: OWN };
  const rp = ev => PA.recipients(ev, P).join(',');
  ok(rp({ kind: 'plans', item: { estimatorEmail: EM.est } }) === EM.est, 'plans in → the bid\'s estimator');
  ok(rp({ kind: 'plans', item: {} }) === EM.offP, 'plans in, nobody assigned → the office (was the Owners + the office)');
  ok(rp({ kind: 'addendum', item: { estimatorEmail: EM.est, pmEmail: EM.pm } }) === [EM.est, EM.pm].join(), 'addendum → the estimator + the PM');
  ok(rp({ kind: 'ready', item: { estimatorEmail: EM.est } }) === EM.est, '📢 ready to post → the estimator (was the Owners + the estimator)');
  ok(rp({ kind: 'site', siteKey: 'x' }) === EM.offP && rp({ kind: 'request', item: { id: 'L1' }, siteName: 'X' }) === EM.offP, 'a plan room login / a new plan room → the office (was the Owners)');
  ok(!['plans', 'addendum', 'ready', 'site', 'request', 'question'].some(k => PA.recipients({ kind: k, item: {} }, P).some(e => e === EM.o1 || e === EM.o2)), 'no plan-pickup event reaches an Owner');

  console.log('8. per-person 🔔 e-mail switch honoured; the settings (Owner-editable)');
  reset(); PREFS_OFF = [EM.est];
  r = await R.routeNow('sub_question', { job: [EM.pm, EM.est] });
  ok(r.to.join() === EM.pm && r.dropped.some(d => d.email === EM.est), 'the estimator turned "Messages sent to me" e-mail off → only the PM is e-mailed', r);
  PREFS_OFF = [EM.off];
  r = await R.routeNow('sub_question', { job: [] });
  ok(r.to.join() === EM.off, 'the office mailbox is never dropped by a person\'s switch');
  await R.save({ targets: { sub_signup: 'owner1', report_health: 'owner2', sub_bid: 'nonsense', emergency: 'crm' }, bigMoney: '7500', readers: { office: ['owner1', 'zzz'] } }, EM.o1);
  r = await R.routeNow('sub_signup', {});
  ok(r.to.join() === EM.o1 && (await R.routeNow('report_health', {})).to.join() === EM.o2, 'an Owner\'s saved choice applies (sub sign-up → Owner 1; health → Owner 2)', r);
  ok(R.targetOf('sub_bid', SET) === 'job' && !SET.targets.emergency && SET.bigMoney === 7500 && JSON.stringify(SET.readers) === JSON.stringify({ office: ['owner1'] }) && SET.by === EM.o1, 'unknown targets / a fixed kind / bad readers are dropped; the amount is kept', SET);
  const V = R.view(SET, OWN);
  ok(V.kinds.length === R.KINDS.length && V.bigDefault === 5000 && V.slots.owner1 && !JSON.stringify(V).match(/@/), 'the settings view: every kind, the default $5,000, slots set yes / no — no address in it', V.kinds.slice(0, 2));
  reset();
  ok(R.route('report_health', { owners: [{ slot: 2, email: EM.o2 }], office: [EM.off] }).to.join() === EM.off, 'Owner 1 not set → a report goes to the office (never guessed from names / order)');

  console.log('9. ⚙ Settings → 🔔 Who gets alerts: Owners / admins only (texts.js ?notifyroute=1)');
  const BI = require(path.join(SRC, 'bid-inbox.js'));
  const TX = require(path.join(SRC, 'texts.js'));
  const SA = require(path.join(SRC, '_lib/smsalert.js')); SA.loadOwners = async () => OWN;
  const EX = require(path.join(SRC, '_lib/exec.js'));
  let WHO = null; BI._test.staffAuth = async () => WHO;
  const call = async (m, body) => { const res = await TX.handler({ httpMethod: m, queryStringParameters: { notifyroute: '1' }, headers: {}, body: body ? JSON.stringify(body) : '' }); return { status: res.statusCode, j: JSON.parse(res.body) }; };
  WHO = { ok: true, email: EM.offP, office: true, admin: false };
  let a = await call('GET'); ok(a.status === 403, 'the office cannot open it (403)', a);
  WHO = { ok: true, email: EM.pm, admin: false };
  a = await call('POST', { targets: { sub_signup: 'crm' } }); ok(a.status === 403 && !SET, 'a PM cannot save it (403, nothing saved)', a);
  WHO = { ok: true, email: EM.o1, admin: true };
  const tg = EX.textsGate; EX.textsGate = async () => null;
  a = await call('GET'); ok(a.status === 200 && a.j.kinds.length === R.KINDS.length && a.j.bigMoney === 5000, 'an Owner opens it: the table + $5,000', a.status);
  a = await call('POST', { targets: { sub_signup: 'owners' }, bigMoney: 6000 }); ok(a.status === 200 && a.j.saved && SET.targets.sub_signup === 'owners' && SET.bigMoney === 6000, 'an Owner saves a change', SET);
  EX.textsGate = tg;
  ok(/qs\.notifyroute/.test(fs.readFileSync(path.join(SRC, '_lib/exec.js'), 'utf8')), 'the Executive tier gate covers ?notifyroute (only an Owner changes owner alert routing)');

  console.log('10. approvals: the Owner gets ONE 7 AM digest; big money reaches the Owners once; nothing else');
  reset();
  const AD = require(path.join(SRC, '_lib/auto-digest.js'));
  const adSrc = fs.readFileSync(path.join(SRC, '_lib/auto-digest.js'), 'utf8'), apSrc = fs.readFileSync(path.join(SRC, '_lib/apprping.js'), 'utf8');
  ok(/targetOf\('approval_owner'/.test(adSrc) && /isOwn\) \{ rep\.ownerDigests/.test(adSrc), 'auto-digest: an Owner\'s 7 AM digest (e-mail + push, no text) when "Approvals waiting on an Owner" = digest');
  ok(/route\('big_money'/.test(apSrc) && /big: true/.test(apSrc), 'apprping: a big-money item still reaches the Owners (TEXTRULES: as a 🔔, phone only when urgent)');
  const PG = require(path.join(SRC, '_lib/apprping.js')), PUSH = [], TEXT = [], PMAIL = [];
  let T = Date.parse('2026-11-24T16:00:00Z');
  PG.D.now = () => T; PG.D.push = async (to, p) => { PUSH.push({ to: to.join(), title: p.title, body: p.body }); return { to: [] }; };
  PG.D.mail = async (to, subject) => { PMAIL.push({ to, subject }); return { ok: true }; };
  PG.D.text = async (email, text) => { TEXT.push({ email, text }); return { sent: 0 }; };
  const PBELL = []; PG.D.bell = async (to, o) => { to.forEach(e => PBELL.push({ to: e, title: o.title })); return { ok: true }; };   /* TEXTRULES 3 */
  SA._D.people = async () => ({ users: USERS.map(u => Object.assign({}, u, u.email === EM.o1 || u.email === EM.o2 ? { role: 'Admin', payType: 'owner' } : {})), staff: [{ email: EM.o1, role: 'admin' }, { email: EM.o2, role: 'admin' }] });
  const big = { key: 'sub:S1', title: '👷 Sub invoice $8,200.00 from Demo Roofing', raw: { kind: 'sub_invoice' }, amt: 8200 }, small = { key: 'sub:S2', title: '👷 Sub invoice $400.00 from Demo Paint', raw: { kind: 'sub_invoice' }, amt: 400 };
  const adminItem = { key: 'ap2:A1', title: '💵 Pay change for a PM', raw: { kind: 'pay_change' } };
  PG.D.collect = async () => ({ box: { [EM.pm]: [Object.assign({}, big), Object.assign({}, small)], [EM.o1]: [Object.assign({}, adminItem)], [EM.o2]: [Object.assign({}, adminItem)] }, base: 'https://crm.grayco-cs.com', data: { users: USERS }, money: [Object.assign({}, big), Object.assign({}, small)] });
  setKv('gc_appr_ping', { at: new Date(T - 3600e3).toISOString(), seen: {} }); setKv('gc_payroll_approvals', []);
  let pr = await PG.run({ force: true });
  const ownPushed = PUSH.filter(x => x.to === EM.o1 || x.to === EM.o2);
  const ownBig = PBELL.filter(x => (x.to === EM.o1 || x.to === EM.o2) && /8,200/.test(x.title));
  ok(!ownPushed.length && ownBig.length === 2, 'TEXTRULES: the $8,200 sub invoice (not urgent) → one 🔔 to each Owner, no push', { PUSH, PBELL });
  ok(PMAIL.filter(x => x.to === EM.o1 || x.to === EM.o2).length <= 1 && !PMAIL.some(x => x.to === EM.o1), 'e-mail fallback: ONE Owner mailbox at most (Owner 2\'s, read on Owner 1\'s phone) — never both', PMAIL);
  ok(!TEXT.some(x => x.email === EM.o1 || x.email === EM.o2), 'never a text to an Owner for approvals / big money', TEXT);
  ok(PBELL.some(x => x.to === EM.o1 && /Pay change/.test(x.title)) && !PUSH.some(x => /Pay change/.test(x.title + ' ' + x.body)), 'the Owner\'s admin-step approval: a 🔔 in the CRM, not pinged', PBELL);
  PUSH.length = 0; PBELL.length = 0; T += 20 * 60e3; pr = await PG.run({ force: true });
  ok(!PUSH.some(x => x.to === EM.o1 || x.to === EM.o2) && !PBELL.length, 'the next run: the big item is not sent again', { PUSH, PBELL });
  ok(typeof AD.run === 'function', 'auto-digest loads');

  console.log('11. reports read the table');
  ['_lib/ownweek.js:report_owner_weekly', '_lib/health13.js:report_health', 'scheduled-reports.js:report_scheduled', 'price-index-monthly.js:report_price_index', '_lib/mktfeat.js:report_marketing', '_lib/agency.js:report_marketing'].forEach(x => {
    const [f, k] = x.split(':'); ok(fs.readFileSync(path.join(SRC, f), 'utf8').indexOf("'" + k + "'") >= 0, f + ' → ' + k);
  });
  const OW = require(path.join(SRC, '_lib/ownweek.js')), SENT = { mail: [], push: [], text: [] };
  OW._D.owners = async () => OWN; OW._D.routing = async () => null;
  OW._D.mail = async (t, sj) => { SENT.mail.push({ to: t, sj }); return { ok: true }; }; OW._D.push = async t => { SENT.push.push(t); return { ok: true }; }; OW._D.text = async o => { SENT.text.push(o); return { sent: 1 }; };
  const KVO = {}; OW._D.kvCas = async (k, f) => { const v = f(KVO[k]); if (v !== undefined) KVO[k] = v; return v; }; OW._D.kvGet = async k => KVO[k] || null;
  OW._D.people = async () => ({ users: USERS, staff: [] }); OW._D.crm = async () => ({ users: USERS, projects: [], leads: [] }); OW._D.kvRead = async () => ({}); OW._D.holds = async () => []; OW._D.tax = async () => null;
  const fr = await OW.run({ force: true, now: Date.parse('2026-12-11T13:12:00Z') });
  ok(SENT.mail.length === 1 && SENT.mail[0].to.join() === EM.o1 && SENT.push[0].join() === EM.o1 && (SENT.text[0] || {}).only.join() === EM.o1, 'the Friday update: Owner 1 only (e-mail, push, text) — Owner 2 reads it on the Home card', { fr, SENT });

  console.log('\nFINAL ROUTING TABLE (defaults):'); Object.keys(table).forEach(k => console.log('  ' + k.padEnd(20) + ' ' + table[k].replace(/[a-z.]+@grayco-cs\.com/g, m => ({ [EM.o1]: '<Owner 1>', [EM.o2]: '<Owner 2>', [EM.off]: '<office@>', [EM.pm]: '<PM>', [EM.est]: '<Estimator>' }[m] || m))));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
