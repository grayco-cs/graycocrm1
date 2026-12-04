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
const G = require(path.join(SRC, '_lib/golive.js'));
const AA = require(path.join(SRC, '_lib/autoappr.js'));
const ET = require(path.join(SRC, '_lib/esttext.js'));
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
  ok(G.GOLIVE_AT === '2027-01-01T00:00' && new Date(G.cutoffMs()).toISOString() === '2027-01-01T06:00:00.000Z', 'GOLIVE_AT = 2027-01-01 00:00 America/Chicago', new Date(G.cutoffMs()).toISOString());
  ok(!G.isOld('2026-12-31', CT('2026-12-31 12:00')) && G.isOld('2026-12-31', CT('2027-01-02 09:00')) && !G.isOld('2027-01-01', CT('2027-01-02 09:00')) && G.isOld('2026-12-31T23:59:00-06:00', CT('2027-02-02 09:00')),
    'isOld: before the cutoff nothing is "old" (data-entry mode is the gate); from it, anything dated before it is');
  {
    let st = {}; G._D.kvGet = async () => st; G._D.kvPut = async (k, v) => { st = v; return true; };
    T = CT('2026-12-10 10:00');
    const v0 = await G.view();
    ok(v0.cutoff && v0.cutoff.date === '2027-01-01' && v0.cutoff.isDefault === true && /Nothing dated before/.test(v0.cutoff.say), 'Admin → ⚡ Automations → Go-live shows the cutoff', v0.cutoff);
    const r = await G.admin('cutoff', { date: '2027-01-04' }, { name: 'Admin Person', email: 'a@grayco-cs.com' });
    ok(r.ok && r.cutoff.date === '2027-01-04' && st.cutoff.by === 'Admin Person' && /cutoff changed from 2027-01-01 to 2027-01-04/.test(st.log[0].what), 'an admin changes the cutoff — logged (who / what)', { c: r.cutoff, log: st.log && st.log[0] });
    const bad = await G.admin('cutoff', { date: 'soon' }, { name: 'x' });
    ok(!bad.ok && bad.code === 400, 'a bad date is refused', bad);
    G.resetCutoff(); G._D.cutoffRead = async () => ({});
    await G.loadCutoff(true);
    ok(G.cutoffDay() === '2027-01-01', 'back to the default for the rest of the test');
  }
  const AUTOS = require(path.join(SRC, 'automations.js'));
  ok(/isAdmin\(who\)\) return J\(403, \{ error: 'Only an admin can change the go-live/.test(require('fs').readFileSync(path.join(SRC, 'automations.js'), 'utf8')) && !!AUTOS, 'changing it is admin-only (automations.js op golive checks the role)');

  console.log('1. an old invoice, an old estimate, an old job anniversary, an old open request — nothing on Jan 1, nothing Feb 2');
  world();
  const projects = [
    { id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', clientEmail: 'ellen@example.com', clientPhone: '9015557100', status: 'estimate sent', pm: 'Pat Miller', createdAt: '2026-11-01T15:00:00Z', proposalSentAt: '2026-12-20T16:00:00Z' },
    { id: 'P-done', name: 'Dunn Gutters', client: 'Dale Dunn', clientEmail: 'dale@example.com', clientPhone: '9015557101', status: 'completed', pm: 'Pat Miller', type: 'residential', completionDate: '2026-01-02', createdAt: '2025-11-01T15:00:00Z' },
    { id: 'P-done2', name: 'Frost Siding', client: 'Fay Frost', clientEmail: 'fay@example.com', status: 'completed', pm: 'Pat Miller', type: 'residential', completionDate: '2026-01-31', createdAt: '2025-11-01T15:00:00Z' },
    { id: 'P-ins', name: 'Ivy Claim', client: 'Ivy Inez', clientEmail: 'ivy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }];
  setKv('projects', projects);
  setKv('invs', [{ id: 'INV-old', pid: 'P-ins', projectId: 'P-ins', num: '1001', amount: 5000, amt: 5000, status: 'sent', date: '2026-11-20', dueDate: '2026-12-01', createdAt: '2026-11-20T15:00:00Z', client: 'Ivy Inez' }]);
  setKv('gc_cust_needs', [{ id: 'CN-old', pid: 'P-ins', kind: 'adjuster', label: 'Adjuster name, phone and e-mail', status: 'open', createdAt: '2026-12-15T15:00:00Z' }]);
  setKv('gc_field_auto_state', '[]');
  for (const when of ['2027-01-01 00:30', '2027-01-04 10:00', '2027-02-02 10:00']) {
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
    T = CT('2027-01-03 10:00');
    let an = null; try { an = await FAUTO.runAnniversary({ force: true }); } catch (e) { an = { error: e.message }; }
    ok(!MAIL.length && an && JSON.stringify(an).indexOf('completed before go-live') >= 0, 'the Jan 3 one-year anniversary of a job completed Jan 2, 2026: skipped "completed before go-live"', an);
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
    const it2 = Object.assign({}, it, { id: 'appr_inv_Y', createdAt: '2027-01-05T15:00:00Z', meta: { invoiceId: 'Y', sourceAt: '2026-12-10T15:00:00Z' } });
    const r4 = await C.aqSend(it2, iso(T));
    ok(r4 && r4.beforeGoLive === true && !MAIL.length, 'a January card about a December invoice (meta.sourceAt) is not sent either', r4);
  }

  console.log('3. Feb 1 auto-approve — only cards created on / after Feb 1');
  {
    const cfg = AA.cfgOf({});
    const jan = { status: 'waiting', kind: 'invoice', createdAt: iso(CT('2027-01-20 10:00')) };
    ok(AA.dueAt(jan, cfg) === 0 && !AA.isDue(jan, cfg, CT('2027-02-02 08:30')) && !AA.isDue(jan, cfg, CT('2027-03-01 10:00')), 'a January card still waiting on Feb 1 never goes by itself (no "everything Tue Feb 2 8 AM")', AA.dueAt(jan, cfg));
    const feb = { status: 'waiting', kind: 'invoice', createdAt: iso(CT('2027-02-01 10:00')) };
    const d = AA.dueAt(feb, cfg);
    ok(d === CT('2027-02-02 10:00') && !AA.isDue(feb, cfg, CT('2027-02-02 09:59')) && AA.isDue(feb, cfg, CT('2027-02-02 10:01')), 'a card created Feb 1 10:00 AM goes by itself 24 h later (Tue Feb 2 10:00 AM)', new Date(d).toISOString());
    const feb0 = { status: 'waiting', kind: 'payment_reminder', createdAt: iso(CT('2027-02-01 00:00')) };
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
    T = CT('2027-01-10 10:00');
    const dataOld = { projects: [{ id: 'J1' }], invs: [{ id: 'I1', pid: 'J1', amount: 100, status: 'paid', paidDate: '2026-12-20', payments: [{ amt: 100, date: '2026-12-20' }] }] };
    const dataNew = { projects: [{ id: 'J1' }], invs: [{ id: 'I1', pid: 'J1', amount: 100, status: 'paid', paidDate: '2027-01-08', payments: [{ amt: 60, date: '2026-12-20' }, { amt: 40, date: '2027-01-08' }] }] };
    const a = C.jobPaidOffAt(dataOld, dataOld.projects[0]), b = C.jobPaidOffAt(dataNew, dataNew.projects[0]);
    ok(G.isOld(a) && !G.isOld(b), 'paid off Dec 20 → no thank-you; paid off Jan 8 (last payment) → the thank-you text goes on ✅ Approvals', { a: iso(a), b: iso(b) });
  }

  console.log('5. estimate follow-up TEXTS — day 3 and day 7, weekends → Monday 8 AM, quiet hours → 7 AM');
  async function estWorld(sentAt, extra){
    world();
    setKv('projects', [Object.assign({ id: 'P-est', name: 'Newman Kitchen', client: 'Cara Newman', clientPhone: '9015557301', clientEmail: 'cara@example.com', status: 'estimate sent', pm: 'Pat Miller', createdAt: '2027-01-02T15:00:00Z' }, extra || {})]);
    setKv('gc_sign_requests', JSON.stringify([{ id: 'SR1', pid: 'P-est', kind: 'estimate', status: 'pending', mailed: true, sentAt: iso(sentAt), createdAt: iso(sentAt), title: 'Estimate' }]));
  }
  const tick = async when => { T = CT(when); P.reset(); return ET.run({ now: T }); };
  {
    await estWorld(CT('2027-01-05 10:00'));   /* Tue */
    await tick('2027-01-07 10:00'); ok(!SMS.length, 'Jan 7: nothing yet');
    const r8 = await tick('2027-01-08 10:00');
    const t1 = (smsTo('9015557301')[0] || {}).Body || '';
    ok(smsTo('9015557301').length === 1, 'Fri Jan 8 (day 3): one text', r8);
    ok(/^Hi Cara, just checking in on your GrayCo estimate for Newman Kitchen\. You can review and sign it here: https:\/\/portal\.grayco-cs\.com\/#t=\S+\. Questions\? Reply here or call Pat Miller at \(901\) 555-2003\.$/.test(t1), 'the wording: first name, the job, the portal link, the PM (by role on the job) and the PM\'s WORK phone', t1);
    ok(t1.indexOf('555-9993') < 0 && SMS[0].From === '+19015550000', 'never the PM\'s personal cell; from the GrayCo number', SMS[0].From);
    ok(!queue().length && !MAIL.length, 'no approval card, no e-mail (the old day 2 / 5 / 10 e-mails are gone)', queue());
    await tick('2027-01-08 15:00'); await tick('2027-01-11 10:00'); ok(smsTo('9015557301').length === 1, 'nothing more until day 7');
    await tick('2027-01-12 10:00'); ok(smsTo('9015557301').length === 2, 'Tue Jan 12 (day 7): the second text');
    await tick('2027-01-20 10:00'); await tick('2027-02-02 10:00'); ok(smsTo('9015557301').length === 2, 'never a third');
  }
  {
    await estWorld(CT('2027-01-06 10:00'));   /* Wed → day 3 = Sat Jan 9 */
    await tick('2027-01-09 10:00'); await tick('2027-01-10 12:00'); ok(!SMS.length, 'day 3 on a Saturday: held (Sat / Sun nothing)');
    await tick('2027-01-11 07:59'); ok(!SMS.length, 'Mon 7:59 AM: not yet');
    await tick('2027-01-11 08:00'); ok(smsTo('9015557301').length === 1, 'Mon Jan 11 8:00 AM: sent');
  }
  {
    await estWorld(CT('2027-01-04 21:00'));   /* Mon 9 PM → day 3 = Thu 9 PM (quiet) */
    await tick('2027-01-07 21:30'); await tick('2027-01-08 06:59'); ok(!SMS.length, 'day 3 at 9 PM: held through quiet hours');
    await tick('2027-01-08 07:00'); ok(smsTo('9015557301').length === 1, 'Fri 7:00 AM: sent');
  }
  {
    await estWorld(CT('2027-01-05 10:00'), { status: 'approved', contractSignedAt: '2027-01-06T15:00:00Z' });
    await tick('2027-01-08 10:00'); ok(!SMS.length, 'signed before day 3: no text');
  }
  {
    await estWorld(CT('2026-12-29 10:00'));
    await tick('2027-01-04 10:00'); await tick('2027-01-05 10:00'); await tick('2027-02-02 10:00'); ok(!SMS.length, 'an estimate sent Dec 29 (before the cutoff): never a text');
  }

  console.log('6. STOP and 🔕 block the text — the portal still updates');
  {
    await estWorld(CT('2027-01-05 10:00'));
    setKv('gc_sms_state', { optout: { '9015557301': { at: '2027-01-06' } } });
    const r = await tick('2027-01-08 10:00');
    ok(!SMS.length && r.blocked === 1 && /STOP/.test(JSON.stringify(r.details)), 'texted STOP → no estimate text', r);
    await estWorld(CT('2027-01-05 10:00'));
    setKv('gc_contact_prefs', { people: { 'customer:C-1': { kind: 'customer', id: 'C-1', name: 'Cara Newman', emails: ['cara@example.com'], phones: ['9015557301'], email: { off: true }, text: { off: true } } } });
    CP.reset();
    const r2 = await tick('2027-01-08 10:00');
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

  console.log('7. a receipt for a hand-typed payment — once, only for payments on / after the cutoff');
  {
    world(); T = CT('2027-01-06 10:00');
    setKv('projects', [{ id: 'P-pay', name: 'Payne Fence', client: 'Paul Payne', clientEmail: 'paul@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2027-01-02T15:00:00Z' }]);
    setKv('invs', [
      { id: 'INV-1', pid: 'P-pay', projectId: 'P-pay', num: '2001', amount: 1000, amt: 1000, status: 'partial', date: '2027-01-03', createdAt: '2027-01-03T15:00:00Z', client: 'Paul Payne', clientEmail: 'paul@example.com',
        payments: [{ id: 'PAY-typed', amt: 400, date: '2027-01-06', method: 'check', by: 'Office' }, { id: 'PAY-old', amt: 100, date: '2026-12-28', method: 'cash' }, { id: 'GIFT_x', amount: 25, date: '2027-01-06', method: 'gift code' }] }]);
    const r1 = await C.receiptSweep({ now: T });
    const m = mailTo('paul@example.com');
    ok(m.length === 1 && /Payment received/.test(m[0].subject) && /\$400\.00/.test(m[0].html), 'the typed $400 check → one receipt e-mail (the payment-receipt path)', { r1, subj: m.map(x => x.subject) });
    ok(queue().some(x => x.kind === 'receipt' && x.status === 'sent' && /PAY-typed/.test(x.id)), 'recorded on the approvals list as a sent receipt', queue().map(x => x.id));
    const r2 = await C.receiptSweep({ now: T + 3600e3 });
    ok(mailTo('paul@example.com').length === 1 && r2.already >= 1, 'the next hour: not again', r2);
    ok(!m.some(x => /\$100\.00 /.test(x.html)) && !m.some(x => /\$25\.00/.test(x.html)), 'no receipt for the Dec 28 payment (before go-live) or the gift code');
    T = CT('2027-01-09 10:00');   /* Saturday */
    const r3 = await C.receiptSweep({ now: T });
    ok(r3.later, 'Saturday: no receipts (they go Monday)', r3);
  }

  console.log('8. "We need from you" — insurance / adjuster paperwork only, opened after the cutoff');
  {
    world(); T = CT('2027-01-10 10:00');
    setKv('projects', [{ id: 'P-ins', name: 'Ivy Claim', client: 'Ivy Inez', clientEmail: 'ivy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }]);
    setKv('gc_cust_needs', [{ id: 'CN-1', pid: 'P-ins', kind: 'adjuster', label: 'Adjuster name, phone and e-mail', status: 'open', createdAt: iso(CT('2027-01-05 10:00')) },
      { id: 'CN-2', pid: 'P-ins', kind: 'colors', label: 'Paint / material colors', status: 'open', createdAt: iso(CT('2027-01-05 10:00')) }]);
    await C.crmData(true);
    const nr = await CARE.needsRun(T);
    const q = queue().filter(x => x.kind === 'cneeds_remind');
    ok(q.length === 1 && /Adjuster/.test(q[0].html) && !/colors/i.test(q[0].html), 'the day-3 card lists the adjuster info only — colors stay in the portal', { nr, q: queue().map(x => x.kind) });
    world(); T = CT('2027-01-10 10:00');
    setKv('projects', [{ id: 'P-c', name: 'Cole Paint', client: 'Cy Cole', clientEmail: 'cy@example.com', status: 'active', pm: 'Pat Miller', createdAt: '2026-10-01T15:00:00Z' }]);
    setKv('gc_cust_needs', [{ id: 'CN-3', pid: 'P-c', kind: 'photos', label: 'Photos', status: 'open', createdAt: iso(CT('2027-01-05 10:00')) }]);
    await C.crmData(true);
    await CARE.needsRun(T);
    ok(!queue().some(x => x.kind === 'cneeds_remind'), 'a photos-only request: no reminder (portal only)', queue().map(x => x.kind));
  }

  console.log('9. the go-live SWITCH list');
  {
    const want = ['lead_qualify_text', 'lead_good_text', 'text_auto_answers', 'appt_confirmations', 'estimate_followups', 'invoice_email_queue', 'final_invoice_reminders', 'ar_reminders', 'portal_invite_email', 'customer_app_push', 'we_need_reminders', 'weekly_update', 'thank_you_queue'];
    ok(JSON.stringify(G.SWITCH) === JSON.stringify(want), 'SWITCH (turned ON at go-live) = ' + G.SWITCH.join(', '), G.SWITCH);
    ok(JSON.stringify(G.SWITCH_OFF) === JSON.stringify(['portal_docs_notice', 'monthly_statements', 'one_year_note', 'warranty_checkup_offer']), 'SWITCH_OFF (turned OFF at go-live) = ' + G.SWITCH_OFF.join(', '));
    ok(G.SWITCH.every(k => AUTOS && require(path.join(SRC, '_lib/automations.js')).BY[k]) && G.SWITCH_OFF.every(k => require(path.join(SRC, '_lib/automations.js')).BY[k]), 'every key is a real ⚡ automation');
    /* go-live turns them on / off whatever they were */
    let row = { portal_docs_notice: true, monthly_statements: true, one_year_note: false };
    const A = require(path.join(SRC, '_lib/automations.js'));
    const oldGet = G._D.kvGet, oldPut = G._D.kvPut;
    G._D.kvGet = async k => k === A.KEY ? row : null; G._D.kvPut = async (k, v) => { if (k === A.KEY) row = v; return true; };
    const ch = await G._D.autoOn(G.SWITCH, iso(T), G.SWITCH_OFF);
    ok(row.portal_docs_notice === false && row.monthly_statements === false && row.one_year_note === false && row.warranty_checkup_offer === false && row.estimate_followups === true && row.thank_you_queue === true && ch.indexOf('-portal_docs_notice') >= 0,
      'at go-live: the 13 ON, the 4 portal-only ones OFF (even if someone had turned them on)', ch);
    G._D.kvGet = oldGet; G._D.kvPut = oldPut;
    const wsrc = require('fs').readFileSync(path.join(SRC, '_lib/welcome.js'), 'utf8');
    ok(/NEVER on a lead alone/.test(wsrc) && G.SWITCH.indexOf('lead_good_text') >= 0, 'lead_good_text stays ON: the welcome never sends on a lead marked GOOD / given to a PM');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
