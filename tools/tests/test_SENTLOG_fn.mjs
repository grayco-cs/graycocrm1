// test_SENTLOG_fn.mjs [worktree] — patch SENTLOG: "📬 Waiting on a reply" follow-ups and Resend bounces (coverage audit: no test).
// The REAL code in node: the pause guard (every send), _lib/sentlog.js, mail-followup-scheduled.js (the hourly run),
// mail-events.js (Resend / Svix webhook), mail-sent.js (the office's Resend / Resolve), the shared Office To-Do (portal.js).
// Supabase REST: an in-memory gc_kv; Resend / Twilio: recorded, never sent. A fake clock moves Date.now() AND new Date().
// Made-up people, subs and addresses only.
//   A  one request, one follow-up: a W-9 request sent Friday → due Wednesday (Saturday / Sunday skipped); the hourly run
//      before then does nothing; at the due hour ONE "No reply — follow up" To-Do; later runs never add a second; the run
//      itself never e-mails or texts anyone
//   B  answered → never chased: a reply (inbound e-mail) closes it; an out-of-office auto-reply does not; the CRM itself
//      answering it (every "We need from you" item answered) closes it; a To-Do already up is ticked off by the reply
//   C  data-entry mode (pause.js): a paused request is never tracked; a reminder while paused is not sent and not counted
//   D  go-live: an automatic request whose source is dated before the January 4 cutoff is refused by the guard → never tracked
//   E  the ⚡ Automations switch 'mail_followup' OFF → the run holds (no To-Do); MAIL_FOLLOWUP_OFF=1; not Netlify's
//      scheduled call → 403
//   F  the office's reminder: a sub gets ONE "Following up:" e-mail (no new follow-up for it, the due date moves 3 work days,
//      the To-Do is done); a CUSTOMER request at 9 PM → an ✅ Approvals card only (nothing sent at night); a PM is refused;
//      after 2 reminders with no answer → escalated to the admins
//   G  the Resend webhook: unsigned / badly signed / stale / no secret → refused and NOTHING changes; a signed bounce marks the
//      request bounced → "E-mail bounced" To-Do before its due date; a later "delivered" never hides the bounce
// Usage: node tools/tests/test_SENTLOG_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
const EVT_KEY = crypto.randomBytes(24);
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', RESEND_EVENTS_SECRET: 'whsec_' + EVT_KEY.toString('base64') });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'MAIL_FOLLOWUP_OFF', 'CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'URL', 'DEPLOY_PRIME_URL', 'MAIL_LOG_CRM', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1000) : '')); } }

/* ── the fake clock: Date.now() and new Date() ── */
const RD = Date; let NOW = RD.parse('2027-02-05T16:00:00Z');
function FD(...a){ if (!new.target) return new RD(NOW).toString(); return a.length ? new RD(...a) : new RD(NOW); }
FD.prototype = RD.prototype; FD.now = () => NOW; FD.parse = RD.parse; FD.UTC = RD.UTC;
globalThis.Date = FD;
const CT = s => { const [d, hm] = s.split(' '); return RD.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };   /* Central (winter, UTC-6) */
const at = s => { NOW = CT(s); };

/* ── the fake cloud ── */
const KV = new Map(), SMS = [], MAIL = [];
let tick = 0; const stamp = () => new RD(RD.now() + (++tick)).toISOString();
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stamp() });
const getKv = k => { let v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '', hd = init.headers || {};
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), uat = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (uat && r.updated_at !== uat)) return J(200, []); KV.set(key, { value: body.value, updated_at: stamp() }); return J(200, [{ key }]); }
      if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; if (/ignore-duplicates/.test(String(hd.Prefer || '')) && rows.every(b => KV.has(b.key))) return J(201, []); rows.forEach(b => KV.set(b.key, { value: b.value, updated_at: stamp() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { const b = JSON.parse(init.body); MAIL.push(b); return J(200, { id: 'rs' + MAIL.length }); }
  return J(404, {});
};
const P = require(path.join(SRC, '_lib/pause.js')); P.install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
const G = require(path.join(SRC, '_lib/golive.js')); G._D.cutoffRead = async () => ({});
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let SW = {}; AUTO._t.setStore({ get: async k => k === AUTO.KEY ? SW : null, put: async () => true });
const SL = require(path.join(SRC, '_lib/sentlog.js'));
const X = require(path.join(SRC, '_lib/mailidx.js'));
const FUS = require(path.join(SRC, 'mail-followup-scheduled.js'));
const EV = require(path.join(SRC, 'mail-events.js'));
const MS = require(path.join(SRC, 'mail-sent.js'));
const WHO = { office: { ok: true, email: 'olive.office@grayco-cs.com', name: 'Olive Office', role: 'staff', office: true },
  pm: { ok: true, email: 'pat.pm@grayco-cs.com', name: 'Pat PM', role: 'pm' }, admin: { ok: true, email: 'ann.admin@grayco-cs.com', name: 'Ann Admin', role: 'admin', admin: true } };
MS._auth = async ev => WHO[(ev.headers || {}).who] || { ok: false, code: 401, error: 'Sign in' };

const SUB = 'ridge.framing@example.test', SUB2 = 'lone.pine@example.test', CUST = 'pat.sample@example.test', CUST2 = 'casey.sample@example.test';
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; P.reset(); X._t.reset();
  setKv('gc_automation_pause', { on: false });
  setKv('users', [{ id: 'u1', name: 'Ann Admin', email: 'ann.admin@grayco-cs.com', role: 'Admin', active: true }, { id: 'u2', name: 'Pat PM', email: 'pat.pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  setKv('vendors', [{ id: 'V1', name: 'Ridge Framing (sample)', email: SUB, phone: '9015550201' }, { id: 'V2', name: 'Lone Pine Roofing (sample)', email: SUB2, phone: '9015550202' }]);
  setKv('customers', [{ id: 'C1', name: 'Pat Sample', email: CUST, phone: '9015550301' }, { id: 'C2', name: 'Casey Sample', email: CUST2 }]);
  setKv('projects', [{ id: 'P1', name: 'Sample Roof', client: 'Pat Sample', clientEmail: CUST, pm: 'Pat PM' }, { id: 'P2', name: 'Sample Deck', client: 'Casey Sample', clientEmail: CUST2, pm: 'Pat PM' }]);
  setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_approval_queue', []); setKv('gc_cust_needs', []);
}
const send = (to, subject, via, extra) => globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer re-test', 'Content-Type': 'application/json' },
  body: JSON.stringify(Object.assign({ from: 'GrayCo Construction Services <office@grayco-cs.com>', to: [to], subject, html: '<p>' + subject + '</p>', text: subject, headers: via ? { 'X-GrayCo-CRM': via } : {} }, extra || {})) });
const fus = () => SL.followups();
const fuTo = async to => (await fus()).find(f => (f.to || []).indexOf(to) >= 0);
const todos = () => (getKv('gc_office_tasks') || []).filter(t => /^MAILFU_/.test(t.id));
const hourly = () => FUS.handler({ httpMethod: 'POST', body: JSON.stringify({ next_run: new RD(NOW).toISOString() }) });
const sentNow = () => MAIL.length + SMS.length;
const settle = () => new Promise(r => setTimeout(r, 30));

(async () => {
  console.log('A. one request, one follow-up, weekends skipped');
  world();
  {
    const wd = iso => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new RD(RD.parse(iso) - 6 * 3600e3).getUTCDay()];
    ok(wd(SL.addWorkDays('2027-02-05T16:00:00Z', 3)) === 'Wed' && wd(SL.addWorkDays('2027-02-04T16:00:00Z', 3)) === 'Tue' && wd(SL.addWorkDays('2027-02-06T16:00:00Z', 3)) === 'Wed'
      && wd(SL.addWorkDays('2027-02-07T16:00:00Z', 1)) === 'Mon' && wd(SL.addWorkDays('2027-02-05T16:00:00Z', 1)) === 'Mon',
      'work days: Fri+3 → Wed, Thu+3 → Tue, Sat+3 → Wed, Sun+1 → Mon, Fri+1 → Mon (a due day is never a Saturday or Sunday)');
    let bad = 0; for (let d = 0; d < 21; d++) for (const n of [1, 2, 3, 5, 8]) { const w = wd(SL.addWorkDays(new RD(RD.parse('2027-02-01T16:00:00Z') + d * 864e5).toISOString(), n)); if (w === 'Sat' || w === 'Sun') bad++; }
    ok(bad === 0, '3 weeks × 1/2/3/5/8 work days: no due date on a weekend', bad);

    at('2027-02-05 10:00');   /* Friday */
    await send(SUB, 'Please send your W-9 for our files', 'w9-ask'); await settle();
    const f = await fuTo(SUB);
    ok(MAIL.length === 1 && f && f.type === 'w9_request' && f.status === 'waiting' && f.due === new RD(CT('2027-02-10 10:00')).toISOString(), 'the W-9 request went once, is "waiting", due Wednesday 10:00 (3 work days, weekend skipped)', f);
    const sent0 = sentNow();
    for (const t of ['2027-02-06 10:00', '2027-02-07 10:00', '2027-02-08 10:00', '2027-02-09 10:00', '2027-02-10 09:59']) {
      at(t); const r = JSON.parse((await hourly()).body);
      ok(r.ok && todos().length === 0, t + ' Central: the hourly run adds no To-Do yet', r);
    }
    at('2027-02-10 10:00'); let r = JSON.parse((await hourly()).body);
    let td = todos();
    ok(r.todos === 1 && td.length === 1 && /No reply — follow up: W-9 request to Ridge Framing/.test(td[0].label) && JSON.stringify(td[0].assignees) === '["office@grayco-cs.com"]' && !td[0].done,
      'Wednesday 10:00: ONE "📬 No reply — follow up" To-Do, for the office', td);
    ok(/Phone: 9015550201/.test(td[0].note), 'the To-Do carries the sub\'s phone (call instead)', td[0].note);
    for (const t of ['2027-02-10 11:00', '2027-02-10 12:00', '2027-02-11 10:00', '2027-02-13 10:00']) { at(t); await hourly(); }
    td = todos();
    ok(td.length === 1 && !td[0].done, 'later hourly runs (Wed, Thu, Sat): still that ONE To-Do — never a second follow-up', td.map(x => x.id));
    ok(sentNow() === sent0, 'the hourly run itself never e-mailed or texted anyone (quiet hours and weekends cannot be broken by it)', { mail: MAIL.length, sms: SMS.length });
    ok((await fuTo(SUB)).n === 0, 'and it never counted as a reminder sent');
  }

  console.log('B. an answered request is never chased');
  world();
  {
    at('2027-02-08 09:00');
    await send(CUST, 'Documents needed from you — please upload your insurance declarations page', 'customer-needs', { tags: [{ name: 'pid', value: 'P1' }] }); await settle();
    await send(CUST2, 'Please send the adjuster name and claim number', 'ins-followup', { tags: [{ name: 'pid', value: 'P2' }] }); await settle();
    await send(SUB2, 'Please send your updated certificate of insurance (COI)', 'coi-request'); await settle();
    let l = await fus();
    ok(l.length === 3 && l.every(f => f.status === 'waiting'), 'three requests are waiting', l.map(f => [f.type, f.status]));
    at('2027-02-09 08:00');
    await SL.onInboundEvent({ type: 'email.received', data: { from: { email: CUST2 }, subject: 'Automatic reply: Out of office', created_at: new RD(NOW).toISOString() } });
    ok((await fuTo(CUST2)).status === 'waiting', 'an out-of-office auto-reply does not count as an answer');
    await SL.onInboundEvent({ type: 'email.received', data: { from: { email: CUST2 }, subject: 'RE: Please send the adjuster name and claim number', created_at: new RD(NOW).toISOString(), text: 'here it is' } });
    ok((await fuTo(CUST2)).status === 'answered', 'the customer\'s reply → answered');
    await SL.onInboundEvent({ type: 'email.received', data: { from: { email: 'someone.else@example.test' }, subject: 'RE: Please send your updated certificate of insurance (COI)', created_at: new RD(NOW).toISOString() } });
    ok((await fuTo(SUB2)).status === 'waiting', 'a reply from SOMEONE ELSE with the same subject does not close the sub\'s request');
    setKv('gc_cust_needs', [{ id: 'N1', pid: 'P1', status: 'done', createdAt: '2027-02-08T14:00:00Z' }, { id: 'N2', pid: 'P1', status: 'answered', createdAt: '2027-02-08T14:30:00Z' }]);
    at('2027-03-01 10:00'); const r = JSON.parse((await hourly()).body);
    l = await fus();
    ok(l.find(f => f.to[0] === CUST).status === 'resolved' && /answered everything/.test(l.find(f => f.to[0] === CUST).why), 'the customer answered every "We need from you" item in the portal → resolved by the CRM itself', l.find(f => f.to[0] === CUST));
    const td = todos();
    ok(td.length === 1 && td[0].fu === (await fuTo(SUB2)).id, 'weeks later only the unanswered COI request has a To-Do — the answered ones are never chased', { r, td: td.map(x => x.label) });
    at('2027-03-01 11:00');
    await SL.onInboundEvent({ type: 'email.received', data: { from: SUB2, subject: 'Re: Please send your updated certificate of insurance (COI)', created_at: new RD(NOW).toISOString() } });
    ok((await fuTo(SUB2)).status === 'answered' && todos()[0].done === true && todos()[0].autoDone === true, 'the sub answers after the To-Do went up → the To-Do is ticked off by itself');
    at('2027-03-02 11:00'); await hourly();
    ok(todos().length === 1 && todos()[0].done === true, 'the next run does not bring it back');
    ok(MAIL.length === 3 && SMS.length === 0, 'nothing but the three original e-mails was sent');
  }

  console.log('C. data-entry mode (pause.js)');
  world();
  {
    at('2027-02-08 09:00');
    setKv('gc_automation_pause', { on: true, at: '2027-02-08T12:00:00Z', why: 'test' }); P.reset();
    const r = await send(SUB, 'Please send your W-9', 'w9-ask'); await settle();
    const j = await r.json();
    ok(j.paused === true && MAIL.length === 0, 'paused: the request was not sent (answered like a success, nothing reached Resend)', j);
    ok((await fus()).length === 0, 'a paused e-mail is never put on the follow-up list (nothing to chase)');
    setKv('gc_automation_pause', { on: false }); P.reset();
    await send(SUB, 'Please send your W-9', 'w9-ask'); await settle();
    const f = await fuTo(SUB);
    ok(MAIL.length === 1 && f && f.status === 'waiting', 'not paused: sent and waiting');
    setKv('gc_automation_pause', { on: true, at: '2027-02-08T12:00:00Z' }); P.reset();
    at('2027-02-12 10:00');
    const rr = await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: f.id }) });
    const rj = JSON.parse(rr.body); const f2 = await fuTo(SUB);
    ok(rr.statusCode === 200 && rj.paused === true && MAIL.length === 1 && f2.n === 0 && !(f2.hist || []).some(h => /reminder (sent|queued)/.test(h.what)), 'the office presses "Resend reminder" while paused → not sent, not counted (logged only as "reminder paused")', { rj, n: f2.n, hist: f2.hist });
    setKv('gc_automation_pause', { on: false }); P.reset();
  }

  console.log('D. go-live: a request from before the January 4 cutoff never goes, never waits');
  world();
  {
    at('2027-01-05 10:00');
    const r = await G.withSource('2026-12-15T15:00:00Z', () => send(CUST, 'Documents needed from you — please upload the signed mortgage form', 'customer-needs', { tags: [{ name: 'pid', value: 'P1' }] }), 'customer needs');
    await settle();
    ok(r.headers.get('x-gc-golive') === 'skipped' && MAIL.length === 0, 'an automatic request whose source is dated Dec 15 → refused by the go-live guard (nothing reached Resend)', { h: r.headers.get('x-gc-golive'), mail: MAIL.length });
    ok((await fus()).length === 0, '… and it is never put on the follow-up list, so it is never chased');
    await G.withSource('2027-01-04T15:00:00Z', () => send(CUST, 'Documents needed from you — please upload the signed mortgage form', 'customer-needs', { tags: [{ name: 'pid', value: 'P1' }] })); await settle();
    ok(MAIL.length === 1 && (await fus()).length === 1, 'the same request from a source dated after the cutoff goes and waits');
  }

  console.log('E. the switches');
  world();
  {
    at('2027-02-05 10:00');
    await send(SUB, 'Please send your W-9 for our files', 'w9-ask'); await settle();
    at('2027-02-15 10:00');
    let r = await FUS.handler({ httpMethod: 'GET', queryStringParameters: {} });
    ok(r.statusCode === 403 && todos().length === 0, 'called by URL (not Netlify\'s scheduled call) → 403, nothing done');
    SW = { mail_followup: false }; AUTO._t.reset();
    r = await hourly(); let j = JSON.parse(r.body);
    ok(j.held === 'mail_followup' && todos().length === 0, '⚡ Automations "No reply — follow up" OFF → the run holds, no To-Do', j);
    SW = {}; AUTO._t.reset();
    process.env.MAIL_FOLLOWUP_OFF = '1';
    j = JSON.parse((await hourly()).body);
    ok(j.off === true && todos().length === 0, 'MAIL_FOLLOWUP_OFF=1 → off, no To-Do', j);
    delete process.env.MAIL_FOLLOWUP_OFF;
    j = JSON.parse((await hourly()).body);
    ok(j.todos === 1 && todos().length === 1, 'switched back on → the To-Do goes up', j);
    ok((await fus()).filter(f => f.status === 'waiting').length === 1 && MAIL.length === 1, 'the request stayed waiting through it all, and nothing was sent');
  }

  console.log('F. the office\'s reminder');
  world();
  {
    at('2027-02-01 10:00');
    await send(SUB, 'Please send your W-9 for our files', 'w9-ask'); await settle();
    await send(CUST, 'Documents needed from you — please upload your insurance declarations page', 'customer-needs', { tags: [{ name: 'pid', value: 'P1' }] }); await settle();
    at('2027-02-11 10:00'); await hourly();
    ok(todos().length === 2, 'both overdue → two To-Dos');
    const fs = await fuTo(SUB), fc = await fuTo(CUST);
    let r = await MS.handler({ httpMethod: 'POST', headers: { who: 'pm' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fs.id }) });
    ok(r.statusCode === 403 && MAIL.length === 2, 'a PM cannot send a reminder (403)');
    r = await MS.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fs.id }) });
    ok(r.statusCode === 401 && MAIL.length === 2, 'signed out → 401');
    r = await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fs.id }) }); await settle();
    const m = MAIL[2] || {};
    ok(r.statusCode === 200 && MAIL.length === 3 && /^Following up: Please send your W-9/.test(m.subject) && m.headers['X-GC-Followup-Of'] === fs.id && JSON.stringify(m.to) === JSON.stringify([SUB]),
      'the office → ONE "Following up:" e-mail to the sub, tied to the original', { code: r.statusCode, s: m.subject, h: m.headers });
    const fs2 = await fuTo(SUB);
    ok((await fus()).length === 2 && fs2.n === 1 && fs2.due === new RD(CT('2027-02-16 10:00')).toISOString() && fs2.hist.some(h => /reminder sent/.test(h.what)),
      'the reminder starts no new follow-up of its own; n = 1; due moves 3 work days (Thu → Tue)', { n: fs2.n, due: fs2.due, hist: fs2.hist });
    ok(todos().find(t => t.fu === fs.id).done === true, 'its To-Do is done');
    at('2027-02-11 21:00');   /* 9 PM Central — customer quiet hours */
    r = await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fc.id }) }); await settle();
    const card = (getKv('gc_approval_queue') || []).find(x => x.kind === 'mail_followup');
    ok(r.statusCode === 200 && JSON.parse(r.body).queued === true && MAIL.length === 3 && card && card.to === CUST && /Following up:/.test(card.subject), 'a CUSTOMER reminder at 9 PM → an ✅ Approvals card, nothing e-mailed', { b: r.body, card: card && card.subject });
    r = await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resolve' }, body: JSON.stringify({ id: fc.id, note: 'called them' }) });
    ok(JSON.parse(r.body).ok && (await fuTo(CUST)).status === 'resolved', '"Mark resolved" closes it');
    r = await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fc.id }) });
    ok(r.statusCode === 400 && MAIL.length === 3, 'a resolved request cannot be re-sent');
    at('2027-02-17 10:00'); await hourly();
    await MS.handler({ httpMethod: 'POST', headers: { who: 'office' }, queryStringParameters: { op: 'resend' }, body: JSON.stringify({ id: fs.id }) }); await settle();
    at('2027-02-23 10:00'); const j = JSON.parse((await hourly()).body);
    const t = todos().find(x => x.fu === fs.id);
    ok(j.escalated === 1 && /🟠 📬 No reply after 2 follow-ups/.test(t.label) && t.assignees.indexOf('ann.admin@grayco-cs.com') >= 0 && !t.done, 'after 2 reminders and no answer → escalated to the admins (🟠)', t);
    ok(SMS.length === 0 && MAIL.filter(x => (x.to || []).indexOf(SUB) >= 0).length === 3, 'the sub got the request + exactly the two reminders the office sent — nothing automatic');
  }

  console.log('F2. an owner\'s own tax reminder is the admins\' only');
  world();
  {
    at('2027-04-08 09:00');
    await send('ann.admin@grayco-cs.com', '🧾 2 tax deadlines — GrayCo CRM', 'auto-wins', { html: '<p>Owner 1 — quarterly estimated tax · Amount: $12,500.00</p>', text: '' }); await send(SUB2, 'Please send your W-9', 'coi-request'); await settle();
    const go = async (who, q) => JSON.parse((await MS.handler({ httpMethod: 'GET', headers: { who }, queryStringParameters: q })).body);
    const all = await go('admin', { op: 'list' }), off = await go('office', { op: 'list' }), tax = (all.rows || []).find(r => /tax deadlines/.test(r.subject)) || {};
    ok(!!tax.id && JSON.stringify(await go('admin', { op: 'get', id: tax.id })).includes('12,500'), 'an admin finds it under Sent by the CRM and can open it', all.rows);
    const o = await go('office', { op: 'get', id: tax.id });
    ok(off.rows.length >= 1 && !JSON.stringify(off).includes('12,500') && o.ok === false && !JSON.stringify(o).includes('12,500'), 'the office cannot see the amount; every other e-mail is still listed', { off: off.rows, o });
  }

  console.log('G. Resend\'s webhook (bounces)');
  world();
  {
    at('2027-02-08 09:00');
    await send(SUB2, 'Please send your updated certificate of insurance (COI)', 'coi-request'); await settle();
    const f = await fuTo(SUB2), rid = String(f.id).replace(/^crm_/, '');
    const sign = (raw, id, ts, key) => 'v1,' + crypto.createHmac('sha256', key || EVT_KEY).update(id + '.' + ts + '.' + raw, 'utf8').digest('base64');
    const evt = (type, ts) => JSON.stringify({ type, created_at: new RD(NOW).toISOString(), data: { email_id: rid } });
    const hook = (raw, hd) => EV.handler({ httpMethod: 'POST', headers: hd, body: raw });
    const row = () => (getKv(X.crmKey()) || []).find(x => x.id === f.id) || {};
    const ts = String(Math.floor(NOW / 1000)), raw = evt('email.bounced');
    const snap = () => JSON.stringify([getKv(SL.FU_KEY), getKv(X.crmKey()), getKv('gc_office_tasks')]);
    const before = snap();
    let r = await hook(raw, {});
    ok(r.statusCode === 401, 'no signature → 401');
    r = await hook(raw, { 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': sign(raw, 'msg_1', ts, crypto.randomBytes(24)) });
    ok(r.statusCode === 401, 'signed with another key → 401');
    r = await hook(raw, { 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': sign(raw.replace('bounced', 'delivered'), 'msg_1', ts) });
    ok(r.statusCode === 401, 'a signature for a different body → 401');
    const old = String(Math.floor(NOW / 1000) - 600);
    r = await hook(raw, { 'svix-id': 'msg_1', 'svix-timestamp': old, 'svix-signature': sign(raw, 'msg_1', old) });
    ok(r.statusCode === 401, 'a correct signature 10 minutes old (replay) → 401');
    const sec = process.env.RESEND_EVENTS_SECRET; delete process.env.RESEND_EVENTS_SECRET;
    r = await hook(raw, { 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': sign(raw, 'msg_1', ts) });
    process.env.RESEND_EVENTS_SECRET = sec;
    ok(r.statusCode === 503, 'no secret set on Netlify → 503 (never accepts unsigned)');
    ok(snap() === before && !row().dlv && !(await fuTo(SUB2)).bounced, 'after all the refused calls NOTHING changed (sent list, follow-up, To-Dos)');
    r = await hook(raw, { 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': 'v1,garbage ' + sign(raw, 'msg_1', ts) });
    ok(r.statusCode === 200 && JSON.parse(r.body).status === 'bounced' && row().dlv === 'bounced' && (await fuTo(SUB2)).bounced === 'bounced', 'a correctly signed bounce (one good signature in the list) → the e-mail shows bounced', { b: r.body, dlv: row().dlv });
    at('2027-02-08 10:00'); await hourly();
    const t = todos();
    ok(t.length === 1 && /E-mail bounced: COI request to Lone Pine Roofing/.test(t[0].label) && t[0].urgency === 'soon', 'the next run → "📬 E-mail bounced" To-Do at once (before the due date)', t.map(x => x.label));
    const raw2 = evt('email.delivered'), ts2 = String(Math.floor(NOW / 1000));
    r = await hook(raw2, { 'svix-id': 'msg_2', 'svix-timestamp': ts2, 'svix-signature': sign(raw2, 'msg_2', ts2) });
    ok(r.statusCode === 200 && row().dlv === 'bounced', 'a "delivered" arriving after the bounce never hides it');
    r = await hook('not json', { 'svix-id': 'msg_3', 'svix-timestamp': ts2, 'svix-signature': sign('not json', 'msg_3', ts2) });
    ok(r.statusCode === 400, 'signed but not JSON → 400');
    r = await EV.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: {} });
    ok(r.statusCode === 405, 'GET (not ping) → 405');
    ok(MAIL.length === 1 && SMS.length === 0, 'the webhook never sends anything');
  }

  console.log('\nSENTLOG: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
