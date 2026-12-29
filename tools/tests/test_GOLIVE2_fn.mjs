// test_GOLIVE2_fn.mjs [worktree] — patch GOLIVE2 (owner 12/4): the go-live cutoff ("nothing from the past ever goes out"), Feb 1
// auto-approve only for cards created from Feb 1, estimate follow-up TEXTS on day 3 / 7, receipts for every payment, the thank-you
// never auto-sent, 🔕 never blocks the portal, the final go-live SWITCH list. Node only; everything mocked (Supabase REST: an in-memory
// gc_kv; Twilio / Resend: recorded, never sent). A fake clock (golive._D.now + the modules' own clocks). Made-up people / numbers.
// Usage: node tools/tests/test_GOLIVE2_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-g',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'PORTAL_AUTO_EMAIL', 'EST_FOLLOWUPS_OFF', 'LEAD_FIRST_EMAIL'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const J = (status, body, hdr) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : ((hdr || {})[String(k).toLowerCase()] || null) }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, []);
    if (u.pathname === '/rest/v1/gc_portal') { if (m === 'GET') return J(200, [{ token: 'T'.repeat(43), project_id: (u.searchParams.get('project_id') || '').replace(/^eq\./, '') }]); return J(201, null); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: stampNow() }); return J(200, [{ key }]); }
      if (m === 'POST') {
        const list = Array.isArray(body) ? body : [body], prefer = String((init.headers || {}).Prefer || '');
        if (/ignore-duplicates/.test(prefer) && list.every(b => KV.has(b.key))) return J(201, []);
        list.forEach(b => KV.set(b.key, { value: b.value, updated_at: stampNow() })); return J(201, /representation/.test(prefer) ? list : null);
      }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const P = require(path.join(SRC, '_lib/pause.js')); P.install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
const G = require(path.join(SRC, '_lib/golive.js'));
const AA = require(path.join(SRC, '_lib/autoappr.js'));
const ET = require(path.join(SRC, '_lib/estfollow.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const W = require(path.join(SRC, '_lib/welcome.js'));
const PORTAL = require(path.join(SRC, 'portal.js')), C = PORTAL._core;
const AR = require(path.join(SRC, '_lib/auto-ar.js'));
const FAUTO = require(path.join(SRC, 'field-auto.js'))._test;
const CARE = require(path.join(SRC, '_lib/care11.js'));
const CP = require(path.join(SRC, '_lib/contactpref.js'));
let T = 0; const clock = () => T;
G._D.now = clock; SA._D.now = clock; W._D.now = clock; CQ._t.setNow(clock); ET._D.now = clock; FAUTO.D.now = clock;
G._D.cutoffRead = async () => ({});   /* the default cutoff */
const CT = s => { const [d, hm] = s.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };   /* Central wall clock (winter, UTC-6) */
const iso = ms => new Date(ms).toISOString();
const PM = { id: 'u-pm', name: 'Pat Miller', email: 'pat@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', phone: '9015552003', cell: '9015559993', active: true };
const USERS = [PM, { id: 'u-adm', name: 'Ann Owner', email: 'ann@grayco-cs.com', role: 'Admin', phone: '9015552001', active: true }];
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; P.reset(); CP.reset && CP.reset();
  setKv('users', USERS); setKv('gc_automation_pause', { on: false, at: '2027-01-01T06:00:00Z' }); setKv('gc_sms_state', { optout: {} });
  setKv('gc_approval_queue', '[]'); setKv('gc_sign_requests', '[]'); setKv('gc_est_texts', '[]'); setKv('gc_portal_auto_posts', '[]'); setKv('gc_job_messages', []);
  setKv('customers', []); setKv('schedule', []); setKv('leads', []);
}
const queue = () => getKv('gc_approval_queue') || [];
const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => [].concat(x.to || []).indexOf(e) >= 0);

(async () => {
  console.log('0. the cutoff — one helper');
  ok(G.GOLIVE_AT === '2027-01-08T09:00' && new Date(G.startMs()).toISOString() === '2027-01-08T15:00:00.000Z' && new Date(G.cutoffMs()).toISOString() === '2027-01-08T06:00:00.000Z', 'GOLIVE_AT = 2027-01-08 09:00 America/Chicago; old = dated before that day', new Date(G.cutoffMs()).toISOString());
  ok(!G.isOld('2027-01-03', CT('2027-01-08 08:59')) && G.isOld('2027-01-03', CT('2027-01-12 09:00')) && !G.isOld('2027-01-08', CT('2027-01-12 09:00')) && G.isOld('2027-01-03T23:59:00-06:00', CT('2027-02-02 09:00')),
    'isOld: before the cutoff nothing is "old" (data-entry mode is the gate); from it, anything dated before it is');
  {
    let st = {}; G._D.kvGet = async () => st; G._D.kvPut = async (k, v) => { st = v; return true; };
    T = CT('2026-12-10 10:00');
    const v0 = await G.view();
    ok(v0.cutoff && v0.cutoff.date === '2027-01-08' && v0.cutoff.isDefault === true && /Nothing dated before/.test(v0.cutoff.say), 'Admin → ⚡ Automations → Go-live shows the cutoff', v0.cutoff);
    const r = await G.admin('cutoff', { date: '2027-01-13' }, { name: 'Admin Person', email: 'a@grayco-cs.com' });
    ok(r.ok && r.cutoff.date === '2027-01-13' && st.cutoff.by === 'Admin Person' && /cutoff changed from 2027-01-08 to 2027-01-13/.test(st.log[0].what), 'an admin changes the cutoff — logged (who / what)', { c: r.cutoff, log: st.log && st.log[0] });
    const bad = await G.admin('cutoff', { date: 'soon' }, { name: 'x' });
    ok(!bad.ok && bad.code === 400, 'a bad date is refused', bad);
    G.resetCutoff(); G._D.cutoffRead = async () => ({});
    await G.loadCutoff(true);
    ok(G.cutoffDay() === '2027-01-08', 'back to the default for the rest of the test');
  }
  const AUTOS = require(path.join(SRC, 'automations.js'));
  ok(/isAdmin\(who\)\) return J\(403, \{ error: 'Only an admin can change the go-live/.test(require('fs').readFileSync(path.join(SRC, 'automations.js'), 'utf8')) && !!AUTOS, 'changing it is admin-only (automations.js op golive checks the role)');

  console.log('1. an old invoice, an old estimate, an old job anniversary, an old open request — nothing on January 8, nothing Feb 2');
  world();
  const projects = [
    { id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', clientEmail: 'ellen@example.com', clientPhone: '9015557100', status: 'estimate sent', pm: 'Pat Miller', createdAt: '2026-11-01T15:00:00Z', proposalSentAt: '2026-12-20T16:00:00Z' },
    { id: 'P-done', name: 'Dunn Gutters', client: 'Dale Dunn', clientEmail: 'dale@example.com', clientPhone: '9015557101', status: 'completed', pm: 'Pat Miller', type: 'residential', completionDate: '2026-01-05', createdAt: '2025-11-01T15:00:00Z' },
    { id: 'P-done2', name: 'Frost Siding', client: 'Fay Frost', clientEmail: 'fay@example.com', status: 'completed', pm: 'Pat Miller', type: 'residential', completionDate: '2026-01-31', createdAt: '2025-11-01T15:00:00Z' },
    { id: 'P-ins', name: 'Ivy Claim', client: 'Ivy Inez', clientEmail: 'ivy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }];
  setKv('projects', projects);
  setKv('invs', [{ id: 'INV-old', pid: 'P-ins', projectId: 'P-ins', num: '1001', amount: 5000, amt: 5000, status: 'sent', date: '2026-11-20', dueDate: '2026-12-01', createdAt: '2026-11-20T15:00:00Z', client: 'Ivy Inez' }]);
  setKv('gc_cust_needs', [{ id: 'CN-old', pid: 'P-ins', kind: 'adjuster', label: 'Adjuster name, phone and e-mail', status: 'open', createdAt: '2026-12-15T15:00:00Z' }]);
  setKv('gc_field_auto_state', '[]');
  for (const when of ['2027-01-08 09:30', '2027-01-12 10:00', '2027-02-02 10:00']) {
    T = CT(when); P.reset();
    let q1 = null; try { q1 = await C.queueNewInvoices({}); } catch (e) { q1 = { error: e.message }; }
    let ar = null; try { ar = await AR.run({ now: T }); } catch (e) { ar = { error: e.message }; }
    let fu = null; try { fu = await ET.run({ now: T }); } catch (e) { fu = { error: e.message }; }
    let nd = null; try { nd = await CARE.needsRun(T); } catch (e) { nd = { error: e.message }; }
    let an = null; try { an = await FAUTO.runAnniversary({ force: true }); } catch (e) { an = { error: e.message }; }
    const custKinds = queue().map(x => x.kind);
    ok(!custKinds.length && !SMS.length && !MAIL.length, when + ' Central: no invoice card, no past-due card, no estimate text, no "we need" card, no one-year note', { q1, ar, fu, nd, an, custKinds, sms: SMS.length, mail: MAIL.length });
  }
  {   /* the one-year note that would go by itself (one was approved before) — still not for a job completed before the cutoff */
    T = CT('2027-01-11 10:00');
    let an = null; try { an = await FAUTO.runAnniversary({ force: true }); } catch (e) { an = { error: e.message }; }
    ok(!MAIL.length && an && JSON.stringify(an).indexOf('completed before go-live') >= 0, 'the January 11 one-year anniversary of a job completed January 5, 2026: skipped "completed before go-live"', an);
  }

  console.log('2. the last guard — a send whose source predates the cutoff is refused and logged "skipped: before go-live"');
  {
    world(); T = CT('2027-02-02 10:00'); P.reset();
    const logs = []; const ol = console.log; console.log = (...a) => { logs.push(a.join(' ')); };
    let r1; try { r1 = await G.withSource('2026-12-20', () => SA.sendC('9015557300', 'test', 'customer', {})); } finally { console.log = ol; }
    ok(!SMS.length && logs.some(l => /skipped: before go-live/.test(l)), 'a text whose source is Dec 20 is not sent; the log says "skipped: before go-live"', { r1, logs: logs.filter(l => /golive/.test(l)) });
    const r2 = await G.withSource('2027-01-20', () => SA.sendC('9015557300', 'test', 'customer', {}));
    ok(SMS.length === 1, 'the same text about a Jan 20 record goes', { r2, n: SMS.length });
    const it = { id: 'appr_inv_X', kind: 'invoice', jobId: 'P-x', to: 'ivy@example.com', channel: 'email', status: 'sending', createdAt: '2026-12-28T15:00:00Z', subject: 'Invoice', html: '<p>x</p>', meta: { invoiceId: 'X' } };
    const r3 = await C.aqSend(it, iso(T));
    ok(r3 && r3.ok === false && r3.beforeGoLive === true && /before go-live/.test(r3.error) && !MAIL.length, 'an approval card queued in December (data-entry mode) and approved Feb 2 is NOT sent — "Skipped: before go-live"', r3);
    const it2 = Object.assign({}, it, { id: 'appr_inv_Y', createdAt: '2027-01-12T15:00:00Z', meta: { invoiceId: 'Y', sourceAt: '2026-12-10T15:00:00Z' } });
    const r4 = await C.aqSend(it2, iso(T));
    ok(r4 && r4.beforeGoLive === true && !MAIL.length, 'a January card about a December invoice (meta.sourceAt) is not sent either', r4);
  }

  console.log('3. Feb 1 auto-approve — only cards created on / after Feb 1');
  {
    const cfg = AA.cfgOf({});
    const jan = { status: 'waiting', kind: 'invoice', createdAt: iso(CT('2027-01-20 10:00')) };
    ok(AA.dueAt(jan, cfg) === 0 && !AA.isDue(jan, cfg, CT('2027-02-02 08:30')) && !AA.isDue(jan, cfg, CT('2027-03-01 10:00')), 'a January card still waiting on Feb 1 never goes by itself (no "everything Tue Feb 2 8 AM")', AA.dueAt(jan, cfg));
    /* patch APPRINBOX (owner decision 12/13): the 24 h rule is for INTERNAL items only — a customer invoice card never goes by itself */
    ok(AA.dueAt({ status: 'waiting', kind: 'invoice', createdAt: iso(CT('2027-02-01 10:00')) }, cfg) === 0, 'a customer invoice card never goes by itself (APPRINBOX: customer-facing waits for a person)');
    const feb = { status: 'waiting', kind: 'po', createdAt: iso(CT('2027-02-01 10:00')) };
    const d = AA.dueAt(feb, cfg);
    ok(d === CT('2027-02-02 10:00') && !AA.isDue(feb, cfg, CT('2027-02-02 09:59')) && AA.isDue(feb, cfg, CT('2027-02-02 10:01')), 'an internal card (a PO) created Feb 1 10:00 AM goes by itself 24 h later (Tue Feb 2 10:00 AM)', new Date(d).toISOString());
    const feb0 = { status: 'waiting', kind: 'office_task', createdAt: iso(CT('2027-02-01 00:00')) };
    ok(AA.dueAt(feb0, cfg) === CT('2027-02-02 08:00'), 'one created at 12:00 AM Feb 1 → 24 h → after hours → Tue 8:00 AM', new Date(AA.dueAt(feb0, cfg)).toISOString());
    /* the server sweep with the list */
    world(); T = CT('2027-02-03 10:00');
    setKv('gc_approval_queue', JSON.stringify([
      Object.assign({ id: 'a_jan', to: 'x@example.com', channel: 'email', subject: 's', html: 'h', steps: ['admin'], step: 'admin', approvals: [] }, jan),
      { id: 'a_ty', kind: 'thank_you', status: 'waiting', createdAt: iso(CT('2027-02-01 09:00')), to: '9015557111', channel: 'sms', subject: 'Thank-you text', html: 'h', text: 'Thanks', steps: ['pm', 'admin'], step: 'pm', approvals: [] }]));
    const sw = await C.autoApproveDue({ now: T, cfg: {} });
    const l = queue();
    ok(l.find(x => x.id === 'a_jan').status === 'waiting' && l.find(x => x.id === 'a_ty').status === 'waiting' && !MAIL.length && !SMS.length, 'the 15-minute sweep on Feb 3: the January card and the thank-you are still waiting for a person', { sw, st: l.map(x => [x.id, x.status]) });
  }

  console.log('4. the thank-you + Google review request never auto-sends');
  {
    const cfg = AA.cfgOf({});
    const ty = { status: 'waiting', kind: 'thank_you', channel: 'sms', createdAt: iso(CT('2027-03-01 10:00')) };
    ok(AA.excluded(ty, cfg) === 'review' && AA.dueAt(ty, cfg) === 0 && !AA.isDue(ty, cfg, CT('2027-04-01 10:00')), 'kind thank_you: excluded ("a person always approves it"), never due', AA.excluded(ty, cfg));
    ok(AA.excluded({ status: 'waiting', kind: 'thank_you' }, AA.cfgOf({ exclude: { price: false, ads: false, payments: false, security: false, legal: false } })) === 'review', 'even with every admin exclusion switched off');
    ok(AA.excluded({ status: 'waiting', kind: 'lead_first_contact' }, cfg) === 'late', 'a lead\'s first e-mail is never sent a day late');
    /* paid off before / after the cutoff */
    T = CT('2027-01-17 10:00');
    const dataOld = { projects: [{ id: 'J1' }], invs: [{ id: 'I1', pid: 'J1', amount: 100, status: 'paid', paidDate: '2026-12-20', payments: [{ amt: 100, date: '2026-12-20' }] }] };
    const dataNew = { projects: [{ id: 'J1' }], invs: [{ id: 'I1', pid: 'J1', amount: 100, status: 'paid', paidDate: '2027-01-15', payments: [{ amt: 60, date: '2026-12-20' }, { amt: 40, date: '2027-01-15' }] }] };
    const a = C.jobPaidOffAt(dataOld, dataOld.projects[0]), b = C.jobPaidOffAt(dataNew, dataNew.projects[0]);
    ok(G.isOld(a) && !G.isOld(b), 'paid off Dec 20 → no thank-you; paid off Jan 15 (last payment) → the thank-you text goes on ✅ Approvals', { a: iso(a), b: iso(b) });
  }

  console.log('5. estimate follow-up TEXTS (cards a person sends — ESTREVIEW) — day 3 and day 7, weekends → Monday 8 AM, quiet hours → 7 AM');
  /* patch ESTREVIEW (owner decision 12/13, decision 7): EVERY estimate follow-up text is a ✅ Approvals card (golive.alwaysCardOf
     'estimate_followup') — a person sends or dismisses it; the timing rules below now decide when the CARD is made */
  const fu = d => queue().filter(x => /estimate_followup/.test(String(x.kind || '') + String((x.meta || {}).autoCard || '')) && String(x.to || '').replace(/\D/g, '').endsWith(d));
  async function estWorld(sentAt, extra){
    world();
    setKv('projects', [Object.assign({ id: 'P-est', name: 'Newman Kitchen', client: 'Cara Newman', clientPhone: '9015557301', clientEmail: 'cara@example.com', status: 'estimate sent', pm: 'Pat Miller', createdAt: '2027-01-02T15:00:00Z' }, extra || {})]);
    setKv('gc_sign_requests', JSON.stringify([{ id: 'SR1', pid: 'P-est', kind: 'estimate', status: 'pending', mailed: true, sentAt: iso(sentAt), createdAt: iso(sentAt), title: 'Estimate' }]));
  }
  const tick = async when => { T = CT(when); P.reset(); return ET.run({ now: T }); };
  {
    await estWorld(CT('2027-02-02 10:00'));   /* Tue */
    await tick('2027-02-04 10:00'); ok(!SMS.length && !fu('9015557301').length, 'Feb 4: nothing yet');
    const r8 = await tick('2027-02-05 10:00');
    const t1 = (fu('9015557301')[0] || {}).text || '';
    ok(fu('9015557301').length === 1 && !SMS.length, 'Fri Feb 5 (day 3): one text — as a ✅ Approvals card (ESTREVIEW), not sent by itself', r8);
    ok(/^Hi Cara, just checking in on your GrayCo estimate for Newman Kitchen\. You can review and sign it here: https:\/\/portal\.grayco-cs\.com\/#t=\S+\. Questions\? Reply here or call Pat Miller at \(901\) 555-2003\.$/.test(t1), 'the wording: first name, the job, the portal link, the PM (by role on the job) and the PM\'s WORK phone', t1);
    ok(t1.indexOf('555-9993') < 0 && fu('9015557301')[0].channel === 'sms', 'never the PM\'s personal cell; a text card', fu('9015557301')[0]);
    ok(!MAIL.length && AA.excluded(fu('9015557301')[0], AA.cfgOf({})) === 'estfollow', 'no e-mail (the old day 2 / 5 / 10 e-mails are gone); the card never auto-approves', fu('9015557301')[0].kind);
    await tick('2027-02-05 15:00'); await tick('2027-02-08 10:00'); ok(fu('9015557301').length === 1, 'nothing more until day 7');
    await tick('2027-02-09 10:00'); ok(fu('9015557301').length === 2, 'Tue Feb 9 (day 7): the second text');
    await tick('2027-02-17 10:00'); await tick('2027-03-02 10:00'); ok(fu('9015557301').length === 2, 'never a third');
  }
  {
    await estWorld(CT('2027-02-03 10:00'));   /* Wed → day 3 = Sat Feb 6 */
    await tick('2027-02-06 10:00'); await tick('2027-02-07 12:00'); ok(!SMS.length && !fu('9015557301').length, 'day 3 on a Saturday: held (Sat / Sun nothing)');
    await tick('2027-02-08 08:59'); ok(!SMS.length && !fu('9015557301').length, 'Mon 8:59 AM: not yet');
    await tick('2027-02-08 09:00'); ok(fu('9015557301').length === 1, 'Mon Feb 8 9:00 AM: sent (9 AM–5 PM)');
  }
  {
    await estWorld(CT('2027-02-01 21:00'));   /* Mon 9 PM → day 3 = Thu 9 PM (quiet) */
    await tick('2027-02-04 21:30'); await tick('2027-02-05 08:59'); ok(!SMS.length && !fu('9015557301').length, 'day 3 at 9 PM: held through quiet hours');
    await tick('2027-02-05 09:00'); ok(fu('9015557301').length === 1, 'Fri 9:00 AM: sent (9 AM–5 PM)');
  }
  {
    await estWorld(CT('2027-02-02 10:00'), { status: 'approved', contractSignedAt: '2027-02-03T15:00:00Z' });
    await tick('2027-02-05 10:00'); ok(!SMS.length && !fu('9015557301').length, 'signed before day 3: no text');
  }
  {
    await estWorld(CT('2026-12-29 10:00'));
    await tick('2027-02-01 10:00'); await tick('2027-02-02 10:00'); await tick('2027-03-02 10:00'); ok(!SMS.length && !fu('9015557301').length, 'an estimate sent Dec 29 (before the cutoff): never a text');
  }

  console.log('6. STOP and 🔕 block the text — the portal still updates');
  {
    await estWorld(CT('2027-02-02 10:00'));
    setKv('gc_sms_state', { optout: { '9015557301': { at: '2027-02-03' } } });
    const r = await tick('2027-02-05 10:00');
    ok(!SMS.length && r.blocked === 1 && /STOP/.test(JSON.stringify(r.details)), 'texted STOP → no estimate text', r);
    await estWorld(CT('2027-02-02 10:00'));
    setKv('gc_contact_prefs', { people: { 'customer:C-1': { kind: 'customer', id: 'C-1', name: 'Cara Newman', emails: ['cara@example.com'], phones: ['9015557301'], email: { off: true }, text: { off: true } } } });
    CP.reset();
    const r2 = await tick('2027-02-05 10:00');
    ok(!SMS.length && /🔕/.test(JSON.stringify(r2.details)), '🔕 texts off → no estimate text', r2);
    const sr = (getKv('gc_sign_requests') || [])[0] || {};
    ok(sr.status === 'pending' && C.estViewed !== undefined, 'the estimate is still on their portal (its request stays pending / visible)', sr.status);
    /* the portal: a weekly update and a portal post to a 🔕 customer are posted, never e-mailed */
    const wk = { id: 'appr_weekly_P-est_1', kind: 'weekly_update', jobId: 'P-est', to: 'cara@example.com', channel: 'email', status: 'sending', createdAt: iso(T), subject: 'Weekly', html: '<p>w</p>', text: 'Week text', approvals: [{ by: 'Pat Miller' }], meta: { postText: 'This week: roof done' } };
    const rw = await C.aqSend(wk, iso(T));
    const pp = { id: 'appr_post_1', kind: 'portal_post', jobId: 'P-est', to: 'cara@example.com', channel: 'email', status: 'sending', createdAt: iso(T), subject: 'Update', html: '<p>p</p>', text: 'Post text', approvals: [{ by: 'Pat Miller' }], meta: { postText: 'Photos are up' } };
    const rp = await C.aqSend(pp, iso(T));
    const posts = getKv('gc_portal_auto_posts') || [];
    ok(rw.ok && rw.posted && rp.ok && rp.posted && posts.length === 2 && !MAIL.length, '🔕 e-mail off: the weekly update and the portal post are ON the portal; nothing e-mailed', { rw, rp, n: posts.length, mail: MAIL.length });
    const doc = { id: 'appr_doc_1', kind: 'document', jobId: 'P-est', to: 'cara@example.com', channel: 'email', status: 'sending', createdAt: iso(T), subject: 'Doc', html: '<p>d</p>' };
    const rd = await C.aqSend(doc, iso(T));
    ok(rd.ok === false && rd.contactOff === 'email' && !MAIL.length, '…while an e-mail-only card to them is refused (🔕 blocks e-mail / text only)', rd);
    /* a weekly update is never e-mailed, 🔕 or not */
    CP.reset(); setKv('gc_contact_prefs', { people: {} }); CP.reset();
    const wk2 = Object.assign({}, wk, { id: 'appr_weekly_P-est_2' });
    const rw2 = await C.aqSend(wk2, iso(T));
    ok(rw2.ok && rw2.posted && !MAIL.length && (getKv('gc_portal_auto_posts') || []).length === 3, 'the weekly update (no 🔕) is posted on the portal and never e-mailed', rw2);
  }

  console.log('7. a receipt for a hand-typed payment (February) — once, only for payments on / after the cutoff');
  {
    world(); T = CT('2027-02-03 10:00');
    setKv('projects', [{ id: 'P-pay', name: 'Payne Fence', client: 'Paul Payne', clientEmail: 'paul@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2027-01-02T15:00:00Z' }]);
    setKv('invs', [
      { id: 'INV-1', pid: 'P-pay', projectId: 'P-pay', num: '2001', amount: 1000, amt: 1000, status: 'partial', date: '2027-01-03', createdAt: '2027-01-03T15:00:00Z', client: 'Paul Payne', clientEmail: 'paul@example.com',
        payments: [{ id: 'PAY-typed', amt: 400, date: '2027-02-03', method: 'check', by: 'Office' }, { id: 'PAY-old', amt: 100, date: '2026-12-28', method: 'cash' }, { id: 'GIFT_x', amount: 25, date: '2027-02-03', method: 'gift code' }] }]);
    const r1 = await C.receiptSweep({ now: T });
    const m = mailTo('paul@example.com');
    ok(m.length === 1 && /Payment received/.test(m[0].subject) && /\$400\.00/.test(m[0].html), 'the typed $400 check → one receipt e-mail (the payment-receipt path)', { r1, subj: m.map(x => x.subject) });
    ok(queue().some(x => x.kind === 'receipt' && x.status === 'sent' && /PAY-typed/.test(x.id)), 'recorded on the approvals list as a sent receipt', queue().map(x => x.id));
    const r2 = await C.receiptSweep({ now: T + 3600e3 });
    ok(mailTo('paul@example.com').length === 1 && r2.already >= 1, 'the next hour: not again', r2);
    ok(!m.some(x => /\$100\.00 /.test(x.html)) && !m.some(x => /\$25\.00/.test(x.html)), 'no receipt for the Dec 28 payment (before go-live) or the gift code');
    T = CT('2027-02-06 10:00');   /* Saturday */
    const r3 = await C.receiptSweep({ now: T });
    ok(r3.later, 'Saturday: no receipts (they go Monday)', r3);
  }

  console.log('8. "We need from you" — insurance / adjuster paperwork only, opened after the cutoff');
  {
    world(); T = CT('2027-01-17 10:00');
    setKv('projects', [{ id: 'P-ins', name: 'Ivy Claim', client: 'Ivy Inez', clientEmail: 'ivy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }]);
    setKv('gc_cust_needs', [{ id: 'CN-1', pid: 'P-ins', kind: 'adjuster', label: 'Adjuster name, phone and e-mail', status: 'open', createdAt: iso(CT('2027-01-12 10:00')) },
      { id: 'CN-2', pid: 'P-ins', kind: 'colors', label: 'Paint / material colors', status: 'open', createdAt: iso(CT('2027-01-12 10:00')) }]);
    await C.crmData(true);
    const nr = await CARE.needsRun(T);
    const q = queue().filter(x => x.kind === 'cneeds_remind');
    ok(q.length === 1 && /Adjuster/.test(q[0].html) && !/colors/i.test(q[0].html), 'the day-3 card lists the adjuster info only — colors stay in the portal', { nr, q: queue().map(x => x.kind) });
    world(); T = CT('2027-01-17 10:00');
    setKv('projects', [{ id: 'P-c', name: 'Cole Paint', client: 'Cy Cole', clientEmail: 'cy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }]);
    setKv('gc_cust_needs', [{ id: 'CN-3', pid: 'P-c', kind: 'photos', label: 'Photos', status: 'open', createdAt: iso(CT('2027-01-12 10:00')) }]);
    await C.crmData(true);
    await CARE.needsRun(T);
    ok(!queue().some(x => x.kind === 'cneeds_remind'), 'a photos-only request: no reminder (portal only)', queue().map(x => x.kind));
  }

  console.log('10. JANUARY (owner 12/4: "first month january i want everything automatic to go to approvals and then february lets roll")');
  {
    const jan = () => queue().filter(x => x.meta && x.meta.january === true);
    /* patch ESTREVIEW / WELCOMEAPPR (owner 12/13–12/15): the always-a-card kinds keep their own card kind (golive alwaysCardOf):
       estimate follow-up → 'estimate_followup', welcome / appointment / reminder → 'customer_welcome', lead GOOD text → 'lead_good_text' */
    const KIND = k => k === 'estimate_followup' ? 'estimate_followup' : k === 'lead_good_text' ? 'lead_good_text' : /^welcome_/.test(k) ? 'customer_welcome' : 'jan_' + k;
    T = CT('2027-01-15 10:00');
    ok(G.inJanuary(CT('2027-01-08 09:00')) && G.inJanuary(CT('2027-01-31 23:59')) && !G.inJanuary(CT('2027-02-01 00:00')) && !G.inJanuary(CT('2027-01-08 08:59')), 'January = January 8, 9:00 AM to Feb 1 12:00 AM Central');
    {   /* admin-viewable, stored with the cutoff, admin-changeable, logged */
      let st = {}; const g0 = G._D.kvGet, p0 = G._D.kvPut; G._D.kvGet = async () => st; G._D.kvPut = async (k, v) => { st = v; return true; };
      const v = await G.view();
      ok(v.january && v.january.from === '2027-01-08' && v.january.until === '2027-02-01' && /waits on ✅ Approvals/.test(v.january.say) && /STOP \/ HELP/.test(v.january.say), 'Admin → ⚡ Automations → Go-live shows the January window and the exceptions', v.january);
      const r = await G.admin('january', { date: '2027-02-08' }, { name: 'Admin Person' });
      ok(r.ok && r.january.until === '2027-02-08' && st.cutoff.januaryEnd === '2027-02-08' && /ends 2027-02-08 \(was 2027-02-01\)/.test(st.log[0].what), 'an admin moves the end (stored with the cutoff, logged)', { j: r.january, log: st.log && st.log[0] });
      const bad = await G.admin('january', { date: '2026-12-20' }, { name: 'x' });
      ok(!bad.ok && bad.code === 400, 'an end before the cutoff is refused', bad);
      G._D.kvGet = g0; G._D.kvPut = p0; G.resetCutoff(); await G.loadCutoff(true);
      ok(G.januaryEndDay() === '2027-02-01', 'back to the default (Feb 1)');
    }
    /* a. the estimate follow-up texts → cards on Jan 15 and Jan 19, nothing texted */
    await estWorld(CT('2027-01-12 10:00'));
    let r = await tick('2027-01-15 10:00');
    let j = jan();
    ok(!SMS.length && j.length === 1 && j[0].channel === 'sms' && j[0].kind === KIND('estimate_followup') && /^Hi Cara, just checking in on your GrayCo estimate for Newman Kitchen\./.test(j[0].text) && j[0].status === 'waiting', 'Jan 15 (day 3): the estimate text is a ✅ Approvals card — nothing texted', { r, j, sms: SMS.length });
    ok(((getKv('gc_est_texts') || [])[0] || {}).sent[0].how === 'approval card (January)' && r.carded === 1, 'recorded as "approval card (January)"', getKv('gc_est_texts'));
    await tick('2027-01-15 15:00'); ok(jan().length === 1, 'no second card for the same step');
    await tick('2027-01-19 10:00'); j = jan();
    ok(!SMS.length && j.length === 2, 'Jan 19 (day 7): the second card', j.map(x => x.id));
    /* a person approves one → sent exactly as written */
    const ap = await C.aqSend(j[0], iso(T));
    ok(ap.ok && SMS.length === 1 && SMS[0].Body === j[0].text && SMS[0].To === '+19015557301', 'approved → the text goes, word for word', { ap, sms: SMS.map(x => x.Body) });
    /* b. a payment receipt → a card (same id: one receipt per payment), sent when approved */
    world(); T = CT('2027-01-13 10:00');
    setKv('projects', [{ id: 'P-pay', name: 'Payne Fence', client: 'Paul Payne', clientEmail: 'paul@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2027-01-02T15:00:00Z' }]);
    setKv('invs', [{ id: 'INV-1', pid: 'P-pay', projectId: 'P-pay', num: '2001', amount: 1000, amt: 1000, status: 'partial', date: '2027-01-03', createdAt: '2027-01-03T15:00:00Z', client: 'Paul Payne', clientEmail: 'paul@example.com',
      payments: [{ id: 'PAY-typed', amt: 400, date: '2027-01-13', method: 'check', by: 'Office' }] }]);
    let rs = await C.receiptSweep({ now: T });
    j = jan();
    ok(!MAIL.length && rs.carded === 1 && j.length === 1 && j[0].kind === 'receipt' && /PAY-typed/.test(j[0].id) && /\$400\.00/.test(j[0].html), 'a hand-typed payment on Jan 13: the receipt is a card, not e-mailed', { rs, j: j.map(x => x.id) });
    rs = await C.receiptSweep({ now: T + 3600e3 });
    ok(jan().length === 1 && rs.already === 1 && !MAIL.length, 'the next hour: no second card', rs);
    const ar = await C.aqSend(jan()[0], iso(T));
    ok(ar.ok && mailTo('paul@example.com').length === 1 && /Payment received/.test(mailTo('paul@example.com')[0].subject), 'approved → the receipt e-mail goes (as the automation made it)', { ar, m: MAIL.map(x => x.subject) });
    /* c. a lead's first text (website) → a card */
    world(); T = CT('2027-01-14 10:00');
    setKv('gc_lead_inbox', [{ id: 'LI-1', title: 'Lena Lead', source: 'Website (grayco-cs.com)', websiteLead: true, type: 'residential', contact: { name: 'Lena Lead', phone: '9015557400' }, receivedAt: '2027-01-14T16:00:00Z' }]);   /* LEADVET: a real website request of a home */
    let wa = null; try { wa = await SA.webAsk('9015557400', { leadId: 'LI-1', name: 'Lena Lead', svc: 'Roof repair' }); } catch (e) { wa = { error: e.message }; }
    j = jan();
    ok(!SMS.length && j.length === 1 && j[0].kind === 'jan_lead_qualify_text' && /We got your request\. What do you need done, and what is the address\?/.test(j[0].text), 'a new website lead\'s first text → a card', { wa, j });
    /* d. the other automatic kinds through the same door (golive.auto) — each a card, nothing sent */
    world(); T = CT('2027-01-18 10:00');
    const RS = (to, subject, extra) => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer re-test', 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ from: 'GrayCo <portal@grayco-cs.com>', to: [to], subject, html: '<p>' + subject + '</p>' }, extra || {})) });
    const kinds = [
      ['welcome_welcome', () => SA.sendC('9015557501', 'Hi Wes, welcome to GrayCo …', 'customer')],
      ['welcome_appt', () => SA.sendC('9015557502', 'Your site visit is Tue 9:00 AM …', 'customer')],
      ['signed_copy', () => RS('sig@example.com', 'Your signed contract — X', { attachments: [{ filename: 'Signed.pdf', content: Buffer.from('%PDF-1.4 test').toString('base64') }] })],
      ['final_reminder', () => RS('fin@example.com', 'Reminder: final invoice #7')],
      ['cneeds_remind', () => RS('need@example.com', 'We still need your adjuster info')],
      ['lead_good_text', () => SA.sendC('9015557503', 'Hi, a project manager will reach out to you shortly.', 'customer')]];
    for (const [k, f] of kinds) await G.auto(k, f, { key: k });
    j = jan();
    ok(!SMS.length && !MAIL.length && j.length === kinds.length && kinds.every(([k]) => j.some(x => x.kind === KIND(k) && x.status === 'waiting')), 'welcome, appointment notice, signed copy, final-invoice reminder, "we need" reminder, lead GOOD text: each a waiting card, nothing sent', j.map(x => x.kind));
    ok(j.every(x => x.steps[0] === 'admin' && x.officeOk === true && /^🗓 January — /.test(x.title)), 'each says "🗓 January — …"; an admin or the office approves it', j.map(x => x.title));
    const sc = j.find(x => x.kind === 'jan_signed_copy'); await C.aqSend(sc, iso(T));
    ok(mailTo('sig@example.com').length === 1 && (mailTo('sig@example.com')[0].attachments || []).length === 1, 'the signed copy, approved, goes WITH its PDF', mailTo('sig@example.com').map(x => (x.attachments || []).length));
    /* invoice e-mails, past-due reminders and the thank-you are approval cards anyway; in January even the "send without approval" setting can't skip that */
    process.env.PORTAL_AUTO_EMAIL = '1';
    /* patch PORTALREVIEW (owner 12/13, decision 2): from go-live the new-job portal link e-mail goes by itself (also in January) */
    ok(C.approvalNeeded('portal_link') === false && C.approvalNeeded('invoice') === true, 'January: "no approval needed" (PORTAL_AUTO_EMAIL) is ignored — invoices wait for a person; the portal link goes by itself (PORTALREVIEW)');
    delete process.env.PORTAL_AUTO_EMAIL;
    /* e. the exceptions still go at once */
    SMS.length = 0; MAIL.length = 0; const n0 = jan().length;
    await G.auto('x', () => CQ.run('reply', () => SA.sendC('9015557601', 'GrayCo: reply STOP to opt out, HELP for help.', 'reply')));
    await G.auto('x', () => CQ.run('reply', () => RS('code@example.com', 'Your GrayCo sign-in code')));
    await G.auto('x', () => SA.sendC('9015557602', '🚨 We got your emergency — the on-call team is calling you now.', 'emergency'));
    await SA.sendC('9015557603', 'Sorry we missed your call — reply here or we will call you back.', 'customer');   /* the missed-call text-back (not automatic-to-approve) */
    await SA.sendC('9015557604', 'Our hours are 8–5, Mon–Fri.', 'customer');   /* a text auto-answer to the customer's own text */
    await SA.sendC('9015552003', 'New lead for you', 'staff');
    ok(SMS.length === 5 && MAIL.length === 1 && jan().length === n0, 'STOP / HELP reply, sign-in code, emergency text, missed-call text-back, text auto-answer, staff alert: all go at once (no card)', { sms: SMS.map(x => x.To), mail: MAIL.length, cards: jan().length - n0 });
    /* f. the 1-hour reminder card carries its deadline and expires after the appointment */
    world(); T = CT('2027-01-19 08:55');
    const appt = CT('2027-01-19 10:00');
    await G.auto('welcome_reminder', () => SA.sendC('9015557701', 'Reminder: GrayCo is coming at 10:00 AM today.', 'customer'), { expiresAt: appt, expireWhy: 'the appointment time passed', key: 'R1' });
    await G.auto('welcome_appt', () => SA.sendC('9015557702', 'Your site visit is Tue Jan 19 at 9:30 AM.', 'customer'), { expiresAt: CT('2027-01-19 09:30'), expireWhy: 'the appointment time passed', key: 'A1' });
    j = jan();
    const isRem = x => x.kind === KIND('welcome_reminder') && /9015557701/.test(String(x.to)), isAppt = x => x.kind === KIND('welcome_appt') && /9015557702/.test(String(x.to));
    const rem = j.find(isRem);
    ok(rem && rem.meta.expiresAt === iso(appt) && /approve before Tue, Jan 19, 10:00 AM/.test(rem.title) && rem.priority === 'high', 'the 1-hour reminder card carries its deadline ("approve before Tue, Jan 19, 10:00 AM")', rem && rem.title);
    let sw = await C.autoApproveDue({ now: CT('2027-01-19 09:45'), cfg: {} });
    ok(jan().find(isAppt).status === 'rejected' && jan().find(isRem).status === 'waiting', '9:45: the 9:30 appointment notice expired; the 10:00 reminder still waits', jan().map(x => [x.kind, x.status]));
    sw = await C.autoApproveDue({ now: CT('2027-01-19 10:05'), cfg: {} });
    const remX = jan().find(isRem);
    ok(remX.status === 'rejected' && remX.meta.expired && /Expired — the appointment time passed/.test(remX.reason) && !SMS.length, '10:05: the reminder expired (never sent late)', { st: remX.status, reason: remX.reason });
    T = CT('2027-01-19 10:10');
    const late = await C.aqSend(rem, iso(T));
    ok(late.ok === false && late.expired && !SMS.length, 'a person approving it after the appointment: refused — "Expired … Not sent"', late);
    /* auto-queue appointment confirmations (the CRM page) in January: never "at once" after the first approved one */
    {
      world(); T = CT('2027-01-19 08:00');
      setKv('projects', [{ id: 'P-ap', name: 'Appt House', client: 'Ann Appt', clientEmail: 'annappt@example.com', clientPhone: '9015557801', status: 'active', pm: 'Pat Miller', type: 'residential', auto: { apptAuto: true }, createdAt: '2027-01-12T15:00:00Z' }]);
      await C.crmData(true);
      const AQm = require(path.join(SRC, '_lib/auto-queue.js'));
      const I = { crmData: C.crmData, findProject: C.findProject, pmOf: C.pmOf, queueApproval: C.queueApproval, kvListRead: C.kvListRead, kvListUpdate: C.kvListUpdate, aqSend: C.aqSend, AQ_KEY: C.AQ_KEY };
      const qr = await AQm.queue({ kind: 'appt_confirm', projectId: 'P-ap', ref: 'S1_20270112930', apptAt: '2027-01-19 9:30 AM', sourceAt: iso(T), subject: 'Your site visit Tue 9:30 AM', html: '<p>See you Tue 9:30 AM</p>', title: '📅 Confirm' }, { email: 'pat@grayco-cs.com', name: 'Pat Miller' }, I);
      const it = queue().find(x => x.kind === 'appt_confirm');
      ok(qr.out && qr.out.queued && !qr.out.sent && it && it.status === 'waiting' && !MAIL.length && !SMS.length, 'January: an appointment confirmation on a job set to "send appointment messages by themselves" waits on ✅ Approvals', { out: qr.out, st: it && it.status });
      ok(it && it.meta.expiresAt === iso(CT('2027-01-19 09:30')), 'it carries the appointment time as its deadline (Tue 9:30 AM)', it && it.meta);
      await C.autoApproveDue({ now: CT('2027-01-19 09:31'), cfg: {} });
      const it2 = queue().find(x => x.kind === 'appt_confirm');
      ok(it2.status === 'rejected' && /Expired/.test(it2.reason) && !MAIL.length, '9:31: expired — never sent late', { st: it2.status, r: it2.reason });
    }
    /* g. February: everything runs as designed */
    await estWorld(CT('2027-01-30 10:00'));   /* Sat */
    r = await tick('2027-02-01 10:00'); ok(!SMS.length && !jan().length, 'Mon Feb 1: not yet (day 3 is Tue Feb 2)', r);
    r = await tick('2027-02-02 10:00');
    /* ESTREVIEW (owner decision 12/13, 7): even in February the follow-up text is a card a person sends — never by itself */
    ok(!SMS.length && queue().filter(x => x.kind === 'estimate_followup' && x.status === 'waiting').length === 1 && r.carded === 1, 'Tue Feb 2: the new estimate follow-up text is made as a ✅ Approvals card (ESTREVIEW: never by itself)', r);
    /* h. a January card is still never auto-sent */
    world(); T = CT('2027-01-20 10:00');
    await G.auto('final_reminder', () => RS('fin@example.com', 'Reminder: final invoice #9'), { key: 'F9' });
    const jc = jan()[0];
    ok(AA.excluded(jc, AA.cfgOf({})) === 'january' && AA.dueAt(jc, AA.cfgOf({})) === 0, 'a January card: "a person approves or dismisses it", no due time');
    for (const w of ['2027-02-01 10:00', '2027-02-02 10:00', '2027-02-10 10:00']) await C.autoApproveDue({ now: CT(w), cfg: {} });
    ok(jan()[0].status === 'waiting' && !MAIL.length, 'Feb 1, Feb 2, Feb 10: the January card is still waiting for a person', jan()[0].status);
  }

  console.log('9. the go-live SWITCH list');
  {
    /* patch GOLIVESCOPE (owner 12/16): customers get only the welcome; subs, staff and portal publishing ON; other customer e-mails / texts OFF */
    /* patch CUSTTEXT3 (owner 12/16 + 12/17): the lead intake texts are no longer turned off at go-live; the main-5 texts are ON */
    const custOff = ['lead_good_text_pm', 'appt_confirmations', 'estimate_followups', 'invoice_email_queue', 'final_invoice_reminders', 'ar_reminders', 'we_need_reminders', 'portal_invite_email'];
    ok(G.SWITCH_CUST.join() === 'customer_welcome,portal_gate_queue,ctext_sign7,ctext_invoice,ctext_due,thank_you_queue' && custOff.every(k => G.SWITCH.indexOf(k) < 0) && G.SWITCH.indexOf('weekly_update') < 0 && G.SWITCH.indexOf('customer_app_push') < 0, 'SWITCH (turned ON at go-live): customers = the welcome + portal publishing + the main-5 texts', G.SWITCH);
    ok(JSON.stringify(G.SWITCH_OFF) === JSON.stringify(['portal_docs_notice', 'monthly_statements', 'one_year_note', 'warranty_checkup_offer'].concat(custOff)), 'SWITCH_OFF (turned OFF at go-live) = ' + G.SWITCH_OFF.join(', '));
    ok(G.SWITCH.every(k => AUTOS && require(path.join(SRC, '_lib/automations.js')).BY[k]) && G.SWITCH_OFF.every(k => require(path.join(SRC, '_lib/automations.js')).BY[k]), 'every key is a real ⚡ automation');
    /* go-live turns them on / off whatever they were */
    let row = { portal_docs_notice: true, monthly_statements: true, one_year_note: false };
    const A = require(path.join(SRC, '_lib/automations.js'));
    const oldGet = G._D.kvGet, oldPut = G._D.kvPut;
    G._D.kvGet = async k => k === A.KEY ? row : null; G._D.kvPut = async (k, v) => { if (k === A.KEY) row = v; return true; };
    const ch = await G._D.autoOn(G.SWITCH, iso(T), G.SWITCH_OFF);
    ok(row.portal_docs_notice === false && row.monthly_statements === false && row.one_year_note === false && row.warranty_checkup_offer === false && row.estimate_followups === false && row.thank_you_queue === true && row.customer_welcome === true && !G.SWITCH.includes('sub_doc_expiry') && ch.indexOf('-portal_docs_notice') >= 0,
      'at go-live: the SWITCH ones ON, the portal-only / other customer ones OFF (even if someone had turned them on)', ch);
    G._D.kvGet = oldGet; G._D.kvPut = oldPut;
    const wsrc = require('fs').readFileSync(path.join(SRC, '_lib/welcome.js'), 'utf8');
    ok(/NEVER on a lead that came in by itself \(Google, website, e-mail/.test(wsrc) && /on importing/.test(wsrc) && G.SWITCH_OFF.indexOf('lead_good_text') < 0, 'the welcome never goes on an import or a lead that came in by itself (owner 12/23: one staff put in does bring it — test_WELCOMEIN_fn); lead_good_text is left as it is at go-live (owner 12/16)');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
