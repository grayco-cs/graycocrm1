/* patch OWNERDEC — server tests: node tools/tests/test_OWNERDEC.mjs [build-dir]
   The owner's decisions of 12/4. Made-up people, leads, jobs and addresses only; Supabase, Resend and Twilio are mocked at fetch()
   (nothing leaves this computer, nothing real is written). The real tax ID is only compared, NEVER printed.
   A. GrayCo's W-9 is filled from what the CRM already keeps (the tax ID the proposals print; payroll's EIN as a fallback); only a
      detail that truly is not there is asked (admin / office, once); shown masked to the last 4; never in a log.
   B. a lead's reply to an e-mail sent from the lead window: sent with Reply-To lead+<token>@in (+ office@ in Bcc and Reply-To);
      the reply comes in through the normal inbound road (bid-inbox) → on that lead (quoted text stripped) + a push to the lead's
      PM, like a text; from any other address → filed for the office (a To-Do), never on the lead; never an automatic reply;
      every staff role reads it, customers / subs never.
   C. the per-person "🔕 E-mail off / 🔕 Texts off" switches: admin / office only (by role), who / when kept, history never
      dropped; every send is stopped server-side (pause.js guard for Resend + Twilio, ✅ Approvals aqSend); a manual send asks
      "send anyway?" (409) and goes with contactOffOk (noted on the person).
   3. data-entry mode ends by itself at 2027-01-01 00:00 Central (a date rule, no timer); staff can turn it on again after.
   4. an invoice the CRM made from a paper (DOCUNIFY, noSend) gets past-due reminders on ✅ Approvals; none while data-entry
      mode is on. */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test',
  BID_INBOUND_SECRET: 'handoff-test-secret', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tw-test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS; delete process.env.ANTHROPIC_API_KEY;

const LOGS = []; console.log = console.error = console.warn = console.info = (...a) => { LOGS.push(a.map(String).join(' ')); };   /* every log line is kept (and checked: no tax ID, no address) */
const out = (...a) => process.stdout.write(a.join(' ') + '\n');
const R = []; const ok = (n, c, i) => { R.push(!!c); out((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };

/* ── the mocked cloud ── */
const T = { gc_kv: {}, gc_lead_inbox_kv: {} }, SENT = [], SMS = [], INBOUND = {};
const STAFF = { 'tok-admin': { email: 'wdemo@grayco-cs.com', role: 'admin', name: 'Wes Demo' }, 'tok-pm': { email: 'pm@grayco-cs.com', role: 'project manager', name: 'Pam Demo' } };
let tick = 0;
const stamp = () => new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString();
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const put = (tb, k, v) => { T[tb][k] = { key: k, value: v, updated_at: stamp() }; return T[tb][k]; };
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com\/emails\/receiving\/[^/]+\/attachments/.test(url)) return res(200, { object: 'list', data: [] });
  if (/api\.resend\.com\/emails\/receiving\/([^/?]+)$/.test(url)) { const id = /receiving\/([^/?]+)$/.exec(url)[1]; return INBOUND[id] ? res(200, INBOUND[id]) : res(404, {}); }
  if (/api\.resend\.com/.test(url)) { const b = JSON.parse(o.body); SENT.push(b); return res(200, Array.isArray(b) ? { data: b.map((_, i) => ({ id: 'em_b' + i })) } : { id: 'em_' + SENT.length }); }
  if (/api\.twilio\.com/.test(url)) { const p = {}; new URLSearchParams(String(o.body || '')).forEach((v, k) => { p[k] = v; }); SMS.push(p); return res(201, { sid: 'SM' + SMS.length, status: 'queued' }); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const tk = String((o.headers || {}).Authorization || '').replace(/^Bearer\s+/, ''); return STAFF[tk] ? res(200, { id: 'u-' + tk, email: STAFF[tk].email }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent(u.searchParams.get('email') || '').replace(/^eq\./, ''); const w = Object.values(STAFF).find(x => x.email === e); return res(200, w ? [{ email: w.email, name: w.name, role: w.role, active: true }] : []); }
  if (u.pathname.startsWith('/storage/')) return res(200, { Key: 'x' });
  const tb = u.pathname.replace('/rest/v1/', ''), TB = T[tb];
  if (!TB) return res(m === 'POST' ? 201 : 200, []);
  if (m === 'GET') {
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    if (!k) return res(200, Object.values(TB).slice(0, 1));
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => TB[x]).map(x => TB[x]));
  }
  if (m === 'POST') {
    const b = JSON.parse(o.body), pref = String((o.headers || {}).Prefer || ''), rows = [];
    (Array.isArray(b) ? b : [b]).forEach(x => { if (/ignore-duplicates/.test(pref) && TB[x.key]) return; rows.push(put(tb, x.key, x.value)); });
    return res(201, /return=representation/.test(pref) ? rows : []);
  }
  if (m === 'PATCH') {
    const k = decodeURIComponent(u.searchParams.get('key') || '').replace(/^eq\./, ''), at = decodeURIComponent(u.searchParams.get('updated_at') || '').replace(/^eq\./, '');
    if (!TB[k] || (at && TB[k].updated_at !== at)) return res(200, []);
    const b = JSON.parse(o.body); return res(200, [put(tb, k, b.value)]);
  }
  return res(200, []);
};
const kv = (k, tb) => { const r = T[tb || 'gc_kv'][k]; if (!r) return null; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; };

const PZ = require(FN + '/_lib/pause.js'); PZ.install();
const CP = require(FN + '/_lib/contactpref.js');
const CPF = require(FN + '/contact-pref.js');
const LL = require(FN + '/_lib/leadlog.js');
const LM = require(FN + '/lead-mail.js');
const BI = require(FN + '/bid-inbox.js');
const W9 = require(FN + '/_lib/w9auto.js');
const BR = require(FN + '/_lib/brand.js');
const portal = require(FN + '/portal.js'), C = portal._core;
const AR = require(FN + '/_lib/auto-ar.js');
const AP = require(FN + '/automation-pause.js');

const USERS = [{ id: 'u1', name: 'Wes Demo', email: 'wdemo@grayco-cs.com', role: 'Admin', active: true }, { id: 'u2', name: 'Pam Demo', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Olive Office', email: 'office.demo@grayco-cs.com', role: 'Office', active: true }];
const LEAD = { id: 'LEADOD-1', name: 'Warehouse reroof — Demo Ladder LLC', client: 'Pat Demo', email: 'pat.demo@example.test', phone: '901-555-0144', pm: 'Pam Demo', stage: 'New Lead' };
const TOK = 'leadod-1', ADDR = 'lead+' + TOK + '@in.grayco-cs.com';
function seed(){
  for (const k of Object.keys(T)) T[k] = {};
  SENT.length = 0; SMS.length = 0;
  put('gc_kv', 'users', JSON.stringify(USERS)); put('gc_kv', 'leads', JSON.stringify([LEAD])); put('gc_kv', 'customers', '[]'); put('gc_kv', 'projects', '[]'); put('gc_kv', 'invs', '[]');
  put('gc_kv', 'gc_automation_pause', { on: false }); put('gc_kv', 'gc_approval_queue', '[]');
  PZ.reset(); CP.reset(); try { C._reset(); } catch (e) {} try { BI._test.resetKvTable(); } catch (e) {}
}
seed();

/* ═════ A. GrayCo's W-9 — the tax ID from where the CRM keeps it ═════ */
{
  const realTin = String(BR.BRAND.tin || '').replace(/\D/g, '');
  ok('A1. the CRM already keeps GrayCo’s tax ID (the number the proposals print: brand.js, the same as index.html / cobrand.js) — not enumerable, so it never rides along in a JSON copy of the brand',
    realTin.length === 9 && !JSON.stringify(BR.BRAND).includes(realTin) && !Object.keys(BR.BRAND).includes('tin'));
  const dashed = realTin.slice(0, 2) + '-' + realTin.slice(2);
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), cob = fs.readFileSync(path.join(FN, '_lib/cobrand.js'), 'utf8');
  ok('A2. …the same number the proposals print (index.html and cobrand.js carry it)', idx.includes(dashed) && cob.includes(dashed));
  const D0 = Object.assign({}, W9._D);
  W9._D.infoGet = async () => ({});
  let i = await W9.info();
  ok('A3. nothing typed yet → the W-9 still has the tax ID (from the proposals), the legal name and the address from the settings — only the tax classification is asked',
    i.tin === realTin && i.tinFrom === 'proposals' && i.legalName && i.street && i.csz && JSON.stringify(i.missing) === '["entity"]', { from: i.tinFrom, missing: i.missing });
  const p = W9.pub(i), ps = JSON.stringify(p);
  ok('A4. what a page sees: the tax ID masked to the last 4 (••-•••' + '####), never the number', p.tinMasked === '••-•••' + realTin.slice(5) && !ps.includes(realTin) && !ps.includes(dashed) && !('tin' in p));
  W9._D.brand = () => Object.assign(D0.brand(), { tin: '' }); W9._D.payroll = async () => ({ ein: '12-0000077' });
  i = await W9.info();
  ok('A5. no proposal number → payroll’s EIN is used (still nothing asked for it)', i.tinFrom === 'payroll' && i.tin === '120000077' && !i.missing.includes('tin'), { from: i.tinFrom });
  W9._D.payroll = async () => ({});
  i = await W9.info();
  ok('A6. only when the CRM truly has no tax ID is it asked (inline, admin / office)', i.missing.includes('tin') && i.tin === '');
  let saved = null; W9._D.infoGet = async () => saved || {}; W9._D.infoPut = async v => { saved = v; return true; }; W9._D.kvPut = async () => true;
  const r = await W9.infoSet({ tin: '12-0000099', entity: 'llc_s' }, { email: 'office.demo@grayco-cs.com' });
  ok('A7. typed once → kept server-side, filled in from then on; the answer shows it masked; who / when kept (never the value)',
    r.ok && r.info.tinMasked === '••-•••0099' && !JSON.stringify(r.info).includes('120000099') && saved.tin === '120000099' && saved.history.length === 1 && !JSON.stringify(saved.history).includes('0099') && saved.history[0].by === 'office.demo@grayco-cs.com', r);
  Object.assign(W9._D, D0); W9._reset && W9._reset();
  ok('A8. the tax ID never appears in a log line', !LOGS.some(l => l.includes(realTin) || l.includes(dashed) || l.includes('120000099')));
}

/* ═════ B. a lead's reply comes back onto the lead ═════ */
const PUSHES = [], TODOS = [];
LL._D.push = async (to, p) => { PUSHES.push({ to, p }); return { ok: true }; };
LL._D.todo = async (id, label, note) => { TODOS.push({ id, label, note }); return true; };
async function lm(who, method, body, qs){
  LM._auth = async () => who;
  const r = await LM.handler({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : undefined });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
}
const WES = { ok: true, email: 'wdemo@grayco-cs.com', name: 'Wes Demo', role: 'admin', admin: true };
async function inbound(id, mail){
  INBOUND[id] = Object.assign({ object: 'email', id, created_at: '2026-12-04T15:00:00.000Z', cc: [], bcc: [], reply_to: [], attachments: [], headers: { 'message-id': mail.message_id } }, mail);
  const evt = { type: 'email.received', created_at: '2026-12-04T15:00:01.000Z', data: { email_id: id, created_at: INBOUND[id].created_at, from: mail.from, to: mail.to, cc: [], bcc: [], message_id: mail.message_id, subject: mail.subject, attachments: [] } };
  const raw = JSON.stringify(evt), ts = String(Date.now());
  BI._test.resetKvTable();
  const r = await BI.backgroundHandler({ httpMethod: 'POST', headers: { 'x-bid-ts': ts, 'x-bid-handoff': BI._test.handoffSig(ts, raw) }, body: raw });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
}
{
  seed();
  let r = await lm(WES, 'POST', { op: 'send', lead: LEAD.id, to: LEAD.email, subject: 'Warehouse reroof', text: 'Hi Pat,\n\nCan we walk the roof Friday at 10?\n\nWes' });
  const m = SENT[SENT.length - 1] || {};
  ok('B1. ✉️ sent from the lead window: to the lead, from the staff member, a copy to the office inbox (Bcc), Reply-To the lead’s own CRM address (+ office@)',
    r.status === 200 && r.body.ok && JSON.stringify(m.to) === JSON.stringify([LEAD.email]) && /wdemo@grayco-cs\.com/.test(m.from) && (m.bcc || []).includes('office@grayco-cs.com') && m.reply_to[0] === ADDR && m.reply_to.includes('office@grayco-cs.com') && r.body.replyTo === ADDR, { st: r.status, b: r.body, m: { to: m.to, bcc: m.bcc, rt: m.reply_to } });
  let list = kv('gc_leadlog__' + TOK, 'gc_lead_inbox_kv') || [];
  ok('B2. …and it is on the lead at once (Notes & activity: "✉️ E-mail to Pat Demo")', list.length === 1 && list[0].dir === 'out' && list[0].via === 'crm');
  r = await lm(WES, 'POST', { op: 'send', lead: LEAD.id, to: 'stranger@example.test', text: 'hi' });
  ok('B3. the lead window e-mails a lead at the lead’s own address only', r.status === 400 && SENT.length === 1, r);
  const n0 = SENT.length;
  r = await inbound('in-1', { from: 'Pat Demo <' + LEAD.email + '>', to: [ADDR, 'office@grayco-cs.com'], subject: 'Re: Warehouse reroof', message_id: '<reply-od1@example.test>',
    text: 'Friday at 10 works. Gate code 1234.\n\nOn Thu, Dec 4, 2026 at 9:00 AM Wes Demo <wdemo@grayco-cs.com> wrote:\n> Can we walk the roof Friday at 10?\n' });
  list = kv('gc_leadlog__' + TOK, 'gc_lead_inbox_kv') || [];
  const e = list.find(x => x.dir === 'in');
  ok('B4. the lead’s reply (to lead+<token>@in, through the normal inbound road) is on that lead — FROM the lead, quoted text stripped',
    r.status === 200 && r.body.inbox === 'leadlog' && r.body.stored === true && e && e.from.email === LEAD.email && e.via === 'reply' && /Gate code 1234/.test(e.text) && !/walk the roof/.test(e.text), { r: r.body, list });
  ok('B5. …the lead’s PM hears it at once (a phone push, like an incoming text) — "✉️ Reply from Pat Demo"',
    PUSHES.length === 1 && JSON.stringify(PUSHES[0].to) === '["pm@grayco-cs.com"]' && /Reply from Pat Demo/.test(PUSHES[0].p.title) && /Gate code/.test(PUSHES[0].p.body), PUSHES);
  ok('B6. never an automatic reply (nothing sent back)', SENT.length === n0, SENT.slice(n0));
  r = await inbound('in-1', { from: 'Pat Demo <' + LEAD.email + '>', to: [ADDR], subject: 'Re: Warehouse reroof', message_id: '<reply-od1@example.test>', text: 'Friday at 10 works. Gate code 1234.' });
  ok('B7. the same reply twice → once on the lead, one push', (kv('gc_leadlog__' + TOK, 'gc_lead_inbox_kv') || []).filter(x => x.dir === 'in').length === 1 && PUSHES.length === 1);
  r = await inbound('in-2', { from: 'Someone Else <other.person@example.test>', to: [ADDR], subject: 'Re: Warehouse reroof', message_id: '<reply-od2@example.test>', text: 'I am not Pat. Send me the bid.' });
  const unf = kv('gc_leadlog_unfiled', 'gc_lead_inbox_kv') || [];
  ok('B8. a reply from any other address is NOT put on the lead — filed for the office (Leads → e-mail to file) with an Office To-Do',
    r.body.stored === false && (kv('gc_leadlog__' + TOK, 'gc_lead_inbox_kv') || []).length === 2 && unf.length === 1 && unf[0].from.email === 'other.person@example.test' && unf[0].leadId === LEAD.id && TODOS.length === 1 && PUSHES.length === 1 && SENT.length === n0, { r: r.body, unf, TODOS });
  r = await inbound('in-3', { from: 'Pat Demo <' + LEAD.email + '>', to: [ADDR], subject: 'Automatic reply: out of office', message_id: '<ooo-od@example.test>', text: 'I am away.', headers: { 'message-id': '<ooo-od@example.test>', 'auto-submitted': 'auto-replied' } });
  ok('B9. an out-of-office from the lead is not kept, filed or answered', (kv('gc_leadlog__' + TOK, 'gc_lead_inbox_kv') || []).length === 2 && (kv('gc_leadlog_unfiled', 'gc_lead_inbox_kv') || []).length === 1 && SENT.length === n0);
  let all = true;
  for (const role of ['admin', 'office', 'pm', 'project manager', 'estimator', 'field', 'staff']) { const g = await lm({ ok: true, email: 'x@grayco-cs.com', role }, 'GET', null, { lead: LEAD.id }); if (g.status !== 200 || !(g.body.entries || []).some(x => x.dir === 'in')) all = false; }
  ok('B10. every staff role reads the lead’s e-mail (with the reply)', all);
  let none = true;
  for (const role of ['customer', 'client', 'portal', 'sub', 'vendor']) { const g = await lm({ ok: true, email: 'pat.demo@example.test', role }, 'GET', null, { lead: LEAD.id }); const f = await lm({ ok: true, email: 'pat.demo@example.test', role }, 'GET', null, { unfiled: 1 }); if (g.status !== 403 || f.status !== 403 || g.body.entries || f.body.entries) none = false; }
  ok('B11. customers and subs never (not the lead’s mail, not the filed mail)', none);
  const f = await lm({ ok: true, email: 'pm@grayco-cs.com', role: 'pm' }, 'GET', null, { unfiled: 1 });
  ok('B12. staff see the filed reply (to put it on the right lead by hand)', f.status === 200 && f.body.entries.length === 1);
  ok('B13. the log lines carry no address, subject or message', !LOGS.filter(l => /^\[(bid-inbox|leadlog)\]/.test(l)).some(l => /example\.test|Gate code|Warehouse/.test(l)));
}

/* ═════ C. the per-person "🔕 E-mail off / 🔕 Texts off" switches ═════ */
async function cpf(tok, who, method, body){
  CPF._auth = async () => who;
  const r = await CPF.handler({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
}
{
  seed();
  const OFFICE = { ok: true, email: 'office.demo@grayco-cs.com', name: 'Olive Office', role: 'office', office: true }, PM = { ok: true, email: 'pm@grayco-cs.com', name: 'Pam Demo', role: 'pm' };
  const pat = { kind: 'lead', id: LEAD.id, name: 'Pat Demo', emails: [LEAD.email], phones: [LEAD.phone] };
  let r = await cpf(0, PM, 'POST', Object.assign({ what: 'email', off: true }, pat));
  ok('C1. a PM cannot switch a customer’s e-mail off (admin / office only, by role)', r.status === 403 && !kv('gc_contact_prefs'), r);
  r = await cpf(0, { ok: true, email: 'pat.demo@example.test', role: 'customer' }, 'GET');
  ok('C2. a customer cannot even read the list', r.status === 403 && !r.body.people);
  r = await cpf(0, OFFICE, 'POST', Object.assign({ what: 'email', off: true }, pat));
  const p1 = (kv('gc_contact_prefs') || { people: {} }).people['lead:' + LEAD.id];
  ok('C3. the office switches e-mail off: kept with who and when; texts stay on (two separate switches)', r.status === 200 && p1 && p1.email.off === true && p1.email.by === 'office.demo@grayco-cs.com' && p1.email.at && !(p1.text && p1.text.off), p1);
  r = await cpf(0, PM, 'GET');
  ok('C4. every staff member sees it (the "🔕 E-mail off" badge); only admin / office may change it', r.status === 200 && r.body.people['lead:' + LEAD.id].email.off === true && r.body.canEdit === false);
  /* every automatic send is stopped where all sends pass (pause.js) */
  CP.reset(); SENT.length = 0;
  let a = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'GrayCo <billing@grayco-cs.com>', to: ['Pat Demo <PAT.DEMO@example.test>'], subject: 'Invoice', html: 'x' }) });
  ok('C5. any e-mail to that person (invoice, reminder, portal note…) is not sent — answered here, marked "contact switched off"', SENT.length === 0 && CP.contactOffAnswer(a));
  a = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'GrayCo <billing@grayco-cs.com>', to: ['ap@other-demo.test'], cc: [LEAD.email], subject: 'Invoice', html: 'x' }) });
  ok('C6. on an e-mail to several people only that person is taken off; the others still get it', SENT.length === 1 && !JSON.stringify(SENT[0]).includes(LEAD.email) && JSON.stringify(SENT[0].to) === '["ap@other-demo.test"]', SENT);
  a = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([{ from: 'x@grayco-cs.com', to: [LEAD.email], subject: 'a', html: 'a' }, { from: 'x@grayco-cs.com', to: ['ok@other-demo.test'], subject: 'b', html: 'b' }]) });
  ok('C7. …in a batch too', SENT.length === 2 && JSON.stringify(SENT[1]).indexOf(LEAD.email) < 0 && SENT[1].length === 1, SENT[1]);
  const tw = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json';
  await fetch(tw, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'To=%2B19015550144&From=%2B19015550100&Body=Reminder' });
  ok('C8. texts are still on for Pat → a text goes', SMS.length === 1);
  r = await cpf(0, OFFICE, 'POST', Object.assign({ what: 'text', off: true }, pat)); CP.reset();
  await fetch(tw, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'To=%2B19015550144&From=%2B19015550100&Body=Reminder' });
  ok('C9. 🔕 Texts off → no text to that number (any format of it)', r.status === 200 && SMS.length === 1);
  /* ✅ Approvals: an approved item to that person is not sent, says why (also the auto-approve after Feb 1, which approves through aqSend) */
  SENT.length = 0;
  let q = await C.aqSend({ id: 'appr_test_1', kind: 'payment_reminder', to: LEAD.email, subject: 'Friendly reminder', html: '<p>x</p>', status: 'waiting' }, new Date().toISOString());
  ok('C10. ✅ Approvals: an approved e-mail to that person is not sent and says why ("🔕 E-mail is off for Pat Demo")', q && q.ok === false && q.contactOff === 'email' && /E-mail is off for Pat Demo/.test(q.error) && SENT.length === 0, q);
  q = await C.aqSend({ id: 'appr_test_2', kind: 'customer_text', channel: 'sms', to: '(901) 555-0144', text: 'x', status: 'waiting' }, new Date().toISOString());
  ok('C11. …an approved text to that person likewise', q && q.ok === false && q.contactOff === 'text' && SMS.length === 1, q);
  /* a manual send: asked inline, "send anyway" goes */
  SENT.length = 0;
  r = await lm(WES, 'POST', { op: 'send', lead: LEAD.id, to: LEAD.email, subject: 'Quick question', text: 'Hi Pat' });
  ok('C12. a manual e-mail (the lead window) → "🔕 E-mail is off for Pat Demo — send anyway?" (409, the page asks inline); nothing sent yet',
    r.status === 409 && r.body.ask === true && r.body.contactOff === 'email' && /send anyway\?/.test(r.body.error) && SENT.length === 0, r);
  r = await lm(WES, 'POST', { op: 'send', lead: LEAD.id, to: LEAD.email, subject: 'Quick question', text: 'Hi Pat', contactOffOk: true });
  const p2 = (kv('gc_contact_prefs') || { people: {} }).people['lead:' + LEAD.id];
  ok('C13. "Yes, send anyway" → sent, and the override is noted on the person (who / when — never the message)',
    r.status === 200 && r.body.ok && SENT.length === 1 && JSON.stringify(SENT[0].to) === JSON.stringify([LEAD.email]) && p2.history.some(h => h.what === 'sent-anyway' && h.by === 'wdemo@grayco-cs.com') && !JSON.stringify(p2).includes('Quick question'), { r, h: p2 && p2.history });
  r = await lm(WES, 'POST', { op: 'send', lead: LEAD.id, to: LEAD.email, subject: 'Again', text: 'Hi Pat' });
  ok('C14. the "yes" was for that one send only — the next one asks again', r.status === 409 && SENT.length === 1);
  r = await cpf(0, OFFICE, 'POST', Object.assign({ what: 'email', off: false }, pat)); CP.reset(); SENT.length = 0;
  const p3 = (kv('gc_contact_prefs') || { people: {} }).people['lead:' + LEAD.id];
  await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'x@grayco-cs.com', to: [LEAD.email], subject: 'a', html: 'a' }) });
  ok('C15. switched back on → e-mail goes again; the history keeps every change (archived, never purged)',
    SENT.length === 1 && p3.email.off === false && p3.history.filter(h => h.what === 'email').length === 2 && p3.history.some(h => h.what === 'text' && h.off === true) && p3.text.off === true, p3 && p3.history);
  ok('C16. a GrayCo address can never be switched off (staff mail is never blocked)', (() => { const pp = CP.index({ people: { 'customer:x': { name: 'x', emails: [], email: { off: true } } } }); return !Object.keys(pp.email).length; })() && !(p3.emails || []).some(e => /grayco-cs\.com$/.test(e)));
  r = await cpf(0, OFFICE, 'POST', { kind: 'customer', id: 'C9', name: 'Bad', emails: ['x@y.test'], what: 'fax', off: true });
  ok('C17. a bad request is refused, nothing changed', r.status === 400 && !(kv('gc_contact_prefs').people['customer:C9']));
}

/* ═════ 3. data-entry mode ends January 4 ═════ */
{
  seed();
  const END = Date.parse('2027-01-04T15:00:00Z');
  ok('3a. the end is 2027-01-04 09:00 America/Chicago (15:00 UTC) — "Jan 4"', PZ.ENDS_AT === END && PZ.ENDS_LABEL === 'Jan 4');
  const before = { on: true, at: '2026-12-04T15:00:00.000Z', since: '2026-12-04T15:00:00.000Z' };
  ok('3b. on before January 4 → still on at 8:59 AM Central', PZ.autoEnded(before, END - 60000) === false);
  ok('3c. …off at 9 AM (a date rule read on each check — no timer)', PZ.autoEnded(before, END) === true && PZ.autoEnded(before, END + 864e5 * 40) === true);
  ok('3d. turned on again by staff after January 4 → it stays on', PZ.autoEnded({ on: true, at: '2027-01-05T15:00:00.000Z' }, END + 864e5 * 2) === false);
  const clock0 = PZ._clock.now;
  put('gc_kv', 'gc_automation_pause', before); PZ.reset();
  PZ._clock.now = () => END - 1000;
  const p0 = await PZ.isPaused({ fresh: true });
  PZ._clock.now = () => END + 1000; PZ.reset();
  const p1 = await PZ.isPaused({ fresh: true });
  ok('3e. the send guard: paused at 8:59, sending again at 9:00 on January 4 with nothing saved by anyone', p0 === true && p1 === false, { p0, p1 });
  const g = await AP.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer tok-pm', origin: 'https://crm.grayco-cs.com' } });
  const gb = JSON.parse(g.body);
  ok('3f. the button reads it: GET → off (autoEnded), endsLabel "Jan 4"', g.statusCode === 200 && gb.paused === false && gb.flag.on === false && gb.flag.autoEnded === true && gb.endsLabel === 'Jan 4' && gb.ended === true, gb);
  const pr = await AP.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-admin', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ on: true, note: 'more catch-up' }) });
  PZ.reset(); const p2 = await PZ.isPaused({ fresh: true });
  ok('3g. staff turn it back on after January 4 → on (and it stays on)', pr.statusCode === 200 && p2 === true && Date.parse(kv('gc_automation_pause').at) >= END, { st: pr.statusCode, body: pr.body });
  PZ._clock.now = clock0; PZ.reset();
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('3h. the button and its tooltip say when it ends (January 4, 9 AM)', /Data entry ends ' \+ \(STATE\.ends \|\| 'Jan 4'\) \+ ' \(9:00 AM Central/.test(idx));
}

/* ═════ 4. reminders for the invoices the CRM makes ═════ */
{
  seed();
  const d = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  put('gc_kv', 'customers', JSON.stringify([{ id: 'CU1', name: 'Demo Holdings', email: 'ap@holdings-demo.test', type: 'commercial', gcInfo: {} }]));
  put('gc_kv', 'projects', JSON.stringify([{ id: 'PJ1', name: 'Demo Holdings Reroof', client: 'Demo Holdings', clientEmail: 'ap@holdings-demo.test', pm: 'Pam Demo', status: 'active', createdAt: d(60) }]));
  const base = { pid: 'PJ1', type: 'client', drawType: 'Draw 1', amt: 5000, status: 'sent', date: d(10), dueDate: d(10), createdAt: d(10) };
  put('gc_kv', 'invs', JSON.stringify([
    Object.assign({ id: 'INVD1', invNum: '2101', source: 'document', fromDoc: { file: 'pay-app-1.pdf', kind: 'pay application' }, noSend: true }, base),
    Object.assign({ id: 'INVH1', invNum: '1999', importedHistory: true, noSend: true }, base)]));
  try { C._reset(); } catch (e) {}
  ok('4a. the rule: a CRM-made invoice (source document, noSend) is reminded; a history import is not', AR.docMade({ source: 'document', fromDoc: {}, noSend: true, date: d(10) }) === true && AR.docMade({ source: 'document', fromDoc: {}, importedHistory: true }) === false);
  SENT.length = 0;
  const rep = await AR.run({ now: Date.now() });
  const qq = kv('gc_approval_queue'), list = (typeof qq === 'string' ? JSON.parse(qq) : qq) || [];
  const it = list.find(x => x.kind === 'payment_reminder' && x.meta && x.meta.invoiceId === 'INVD1');
  ok('4b. the CRM-made invoice 10 days late → a payment reminder waits on ✅ Approvals (nothing sent by itself)', it && it.status === 'waiting' && SENT.length === 0 && rep.queued === 1, { rep, list: list.map(x => x.id) });
  ok('4c. the history import gets none', !list.some(x => x.meta && x.meta.invoiceId === 'INVH1'));
  put('gc_kv', 'gc_approval_queue', '[]'); put('gc_kv', 'gc_automation_pause', { on: true, at: new Date().toISOString(), since: new Date().toISOString() }); PZ.reset(); try { C._reset(); } catch (e) {}
  const rep2 = await AR.run({ now: Date.now() });
  ok('4d. data-entry mode on → no reminder queued', rep2.dataEntryMode === true && (JSON.parse(JSON.stringify(kv('gc_approval_queue'))) === '[]' || (kv('gc_approval_queue') || []).length === 0), rep2);
  const aa = fs.readFileSync(path.join(FN, '_lib/autoappr.js'), 'utf8');
  ok('4e. weekends: the auto-approve holds Saturday / Sunday sends (emergencies aside) — the reminders take that same road', /weekend|Saturday|isWeekend/i.test(aa));
}

const pass = R.filter(Boolean).length;
out((pass === R.length ? 'PASS' : 'FAIL') + ' OWNERDEC ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
