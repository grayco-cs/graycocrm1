// test_CUSTREACH_fn.mjs [worktree] — patch CUSTREACH (owner 12/9): "how they want to hear from us" per customer + ONE routing rule for every
// customer automation (_lib/custreach.js channelsFor / routeFor), the first lead text asks PORTAL / TEXT / EMAIL (smsalert.js), Portal means
// almost no texts / e-mails (only the past-due FINAL notice), commercial past-due cadence 30 / 60 / 90. Node only; everything mocked (Supabase
// REST: an in-memory gc_kv + gc_portal; Twilio / Resend: recorded, never sent). A fake clock. Made-up people / numbers / addresses.
// Usage: node tools/tests/test_CUSTREACH_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-g',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'PORTAL_AUTO_EMAIL', 'EST_FOLLOWUPS_OFF', 'LEAD_FIRST_EMAIL', 'WEB_TEXT_OFF', 'LSA_QUALIFY_OFF', 'PORTAL_VAPID_PUBLIC', 'VAPID_PUBLIC_KEY'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], LV = {};   /* LV: job id → gc_portal.last_viewed_at */
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
const TOK = pid => ('T' + pid.replace(/[^A-Za-z0-9]/g, '') + 'x'.repeat(43)).slice(0, 43);
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, []);
    if (u.pathname === '/rest/v1/gc_portal') {
      if (m !== 'GET') return /representation/.test(String((init.headers || {}).Prefer || '')) ? J(200, [{ token: 'x' }]) : J(201, null);
      const pq = u.searchParams.get('project_id') || '', tq = (u.searchParams.get('token') || '').replace(/^eq\./, '');
      if (pq.startsWith('in.(')) { const ids = decodeURIComponent(pq.slice(4, -1)).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, ids.map(id => ({ project_id: id, last_viewed_at: LV[id] || null }))); }
      if (tq) return J(200, [{ token: tq, sent_at: null, sent_via: null, link_todo_at: null }]);
      const pid = pq.replace(/^eq\./, ''); return J(200, pid ? [{ token: TOK(pid), project_id: pid, created_at: '2027-01-02T00:00:00Z', last_viewed_at: LV[pid] || null, revoked: false }] : []);
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = decodeURIComponent(kq.slice(4, -1)).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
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
const P = require(path.join(SRC, '_lib/pause.js')); P.install(); if (P._hold) P._hold.until = 0;   /* HOLDREMIND has its own test; this one checks the texts themselves */
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */

const G = require(path.join(SRC, '_lib/golive.js'));
const ET = require(path.join(SRC, '_lib/estfollow.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const W = require(path.join(SRC, '_lib/welcome.js'));
const PORTAL = require(path.join(SRC, 'portal.js')), C = PORTAL._core;
const AR = require(path.join(SRC, '_lib/auto-ar.js'));
const CARE = require(path.join(SRC, '_lib/care11.js'));
const CP = require(path.join(SRC, '_lib/contactpref.js'));
const CR = require(path.join(SRC, '_lib/custreach.js'));
const CPF = require(path.join(SRC, 'contact-pref.js'));
let T = 0; const clock = () => T;
G._D.now = clock; SA._D.now = clock; W._D.now = clock; CQ._t.setNow(clock); ET._D.now = clock; CR._D.now = clock; CP._D.now = clock;
G._D.cutoffRead = async () => ({});
const CT = s => { const [d, hm] = s.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
const iso = ms => new Date(ms).toISOString();
const PM = { id: 'u-pm', name: 'Pat Miller', email: 'pat@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', phone: '9015552003', active: true };
const USERS = [PM, { id: 'u-adm', name: 'Ann Owner', email: 'ann@grayco-cs.com', role: 'Admin', phone: '9015552001', active: true }];
const RES = { id: 'P-res', name: 'Rhodes Roof', client: 'Rita Rhodes', clientEmail: 'rita@example.com', clientPhone: '9015557401', status: 'active', pm: 'Pat Miller', type: 'Residential Reno', createdAt: '2027-01-20T15:00:00Z' };
const COM = { id: 'P-com', name: 'Cobb Plaza TI', client: 'Cobb Holdings LLC', clientEmail: 'ap@cobb.example.com', clientPhone: '9015557402', status: 'active', pm: 'Pat Miller', type: 'Commercial Reno', createdAt: '2027-01-20T15:00:00Z' };
function world(projects, invs){
  KV.clear(); SMS.length = 0; MAIL.length = 0; Object.keys(LV).forEach(k => delete LV[k]); P.reset(); CP.reset();
  setKv('users', USERS); setKv('gc_automation_pause', { on: false, at: '2027-01-01T06:00:00Z' }); setKv('gc_sms_state', { optout: {} });
  setKv('gc_approval_queue', '[]'); setKv('gc_sign_requests', '[]'); setKv('gc_est_texts', '[]'); setKv('gc_portal_auto_posts', '[]'); setKv('gc_job_messages', []);
  setKv('customers', [{ id: 'C-res', name: 'Rita Rhodes', email: 'rita@example.com', phone: '9015557401' }]); setKv('schedule', []); setKv('leads', []);
  setKv('gc_automations', { portal_invite_email: true, invoice_email_queue: true, ar_reminders: true });
  setKv('projects', projects || [RES, COM]); setKv('invs', invs || []);
}
const queue = () => getKv('gc_approval_queue') || [];
const posts = () => getKv('gc_portal_auto_posts') || [];
const pref = (key, ch, extra) => { const v = getKv('gc_contact_prefs') || { people: {} }; v.people[key] = Object.assign({ kind: key.split(':')[0], id: key.split(':').slice(1).join(':'), name: 'x', emails: [], phones: [], reach: { ch, by: 'office@grayco-cs.com', byName: 'Office', at: '2027-01-15T15:00:00Z' } }, extra || {}); setKv('gc_contact_prefs', v); CP.reset(); };
function sub(){ const e = crypto.createECDH('prime256v1'); e.generateKeys(); const b = x => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: b(e.getPublicKey()), auth: b(crypto.randomBytes(16)) } }; }

(async () => {
  console.log('1. the rule — channelsFor(customer, kind), pure');
  {
    const f = CR.channelsFor, base = { email: 'a@example.com', phone: '9015557000' };
    ok(f(base, 'lead_qualify_text').route === 'lead' && f(Object.assign({ active: true }, base), 'appt_confirmations').route === 'lead', 'lead-stage messages (first text, appointment confirmations) go as today');
    for (const k of ['invoice', 'final_invoice', 'final_reminder', 'past_due', 'estimate_followup', 'we_need', 'thank_you']) {
      const r = f(Object.assign({ active: true, pref: ['text', 'email'] }, base), k);
      ok(r.route === 'portal' && r.label === 'Portal (active)' && r.channels.indexOf('portal') === 0, 'active on the portal → ' + k + ' = portal post only (whatever their setting)', r);
    }
    ok(f(Object.assign({ active: true, pushOn: true }, base), 'invoice').channels.join() === 'portal,push', 'push on → portal post + app push');
    ok(f(base, 'invoice').route === 'email' && f(base, 'final_invoice').route === 'email' && f(base, 'past_due').route === 'email', 'not active, nothing set → e-mail for money / paper items');
    ok(f(base, 'estimate_followup').route === 'text' && f(base, 'we_need').route === 'text' && f(base, 'thank_you').route === 'text', 'not active, nothing set → a text for short nudges');
    ok(f(Object.assign({ pref: ['text'] }, base), 'invoice').route === 'text' && f(Object.assign({ pref: ['email'] }, base), 'estimate_followup').route === 'email' && f(Object.assign({ pref: ['email', 'text'] }, base), 'past_due').route === 'both', 'not active → their setting (Text / E-mail / Text + E-mail)');
    ok(f(Object.assign({ pref: ['text'] }, base), 'invoice').label === 'Text' && f(base, 'invoice').label === 'E-mail' && f(Object.assign({ pref: ['email', 'text'] }, base), 'invoice').label === 'Text + E-mail', 'labels for the Approvals card');
    ok(f({ email: 'a@example.com', textOff: false }, 'estimate_followup').route === 'email' && f(Object.assign({}, base, { textOff: true }), 'we_need').route === 'email', 'no cell / 🔕 texts off → the e-mail instead');
    ok(f(Object.assign({ pref: ['portal'] }, base), 'invoice').route === 'portal' && f(Object.assign({ pref: ['portal'] }, base), 'invoice').label === 'Portal' && f(Object.assign({ pref: ['portal'] }, base), 'estimate_followup').route === 'portal', 'Portal CHOSEN → portal post + push even when not active (no text, no e-mail)');
    ok(f(Object.assign({ pref: ['portal'] }, base), 'past_due_final').route === 'email' && f(Object.assign({ active: true }, base), 'past_due_final').route === 'email' && f(Object.assign({ active: true, pref: ['text'] }, base), 'past_due_final').route === 'text', 'the past-due FINAL notice is important: it goes even to a portal customer (e-mail, or their text setting)');
    ok(f(Object.assign({ everSignedIn: true, active: true }, base), 'portal_invite').route === 'none' && f(Object.assign({ everSignedIn: true }, base), 'portal_invite_email').route === 'none', 'portal invite: never once they have signed in');
    ok(f(Object.assign({ pref: ['text'] }, base), 'portal_invite').route === 'text' && f(base, 'portal_invite').route === 'email' && f(Object.assign({ pref: ['portal'] }, base), 'portal_invite').route === 'email', 'portal invite: a text invite when they prefer text; e-mail when none / Portal (they need the link)');
    ok(CR.prefLabel([]) === 'Portal (default)' && CR.prefLabel(['portal']) === 'Portal' && CR.normPref(['portal', 'text']).join() === 'text', 'settings: [] not set = Portal (default) · Portal · Text …');
    ok(CR.isActive(iso(CT('2027-02-01 10:00')), false, CT('2027-03-02 09:00')) && !CR.isActive(iso(CT('2027-01-30 10:00')), false, CT('2027-03-02 10:01')) && CR.isActive('', true, 0), 'active = signed in within 30 days, or push on');
  }

  console.log('2. the setting: one store (gc_contact_prefs), who / when on the history, who may change it');
  {
    world(); T = CT('2027-02-02 10:00');
    const r = await CP.set({ kind: 'customer', id: 'C-res', name: 'Rita Rhodes', emails: ['rita@example.com'], what: 'reach', ch: ['text'] }, { email: 'Office@grayco-cs.com', name: 'Olive Office' });
    const p = getKv('gc_contact_prefs').people['customer:C-res'];
    ok(r.ok && p.reach.ch.join() === 'text' && p.reach.byName === 'Olive Office' && p.history.slice(-1)[0].what === 'reach' && p.history.slice(-1)[0].by === 'office@grayco-cs.com', 'saved on the same 🔕 entry, with who and when in its history', p);
    await CP.set({ kind: 'customer', id: 'C-res', what: 'reach', ch: ['portal'] }, { email: 'pat@grayco-cs.com', name: 'Pat Miller' });
    ok(getKv('gc_contact_prefs').people['customer:C-res'].reach.ch.join() === 'portal' && getKv('gc_contact_prefs').people['customer:C-res'].history.length === 2, 'Portal chosen is kept (history grows, never purged)');
    const bad = await CP.set({ kind: 'customer', id: 'C-res', what: 'reach', ch: ['fax'] }, { email: 'x@grayco-cs.com' });
    ok(!bad.ok, 'a wrong choice is refused');
    ok(!!(await CP.load(true)).reach['customer:C-res'], 'the cached index carries the setting (no second list)');
    const call = (who, body, isPm) => { CPF._auth = async () => Object.assign({ ok: true }, who); CPF._isPm = async () => !!isPm; return CPF.handler({ httpMethod: body ? 'POST' : 'GET', headers: {}, body: body ? JSON.stringify(body) : '' }); };
    const B = { kind: 'customer', id: 'C-res', name: 'Rita Rhodes', what: 'reach', ch: ['email'], pid: 'P-res' };
    const a = await call({ email: 'ann@grayco-cs.com', name: 'Ann Owner', role: 'Admin', admin: true }, B);
    const o = await call({ email: 'office@grayco-cs.com', name: 'Olive', role: 'Office', office: true }, B);
    const pmOk = await call({ email: 'pat@grayco-cs.com', name: 'Pat Miller', role: 'Project Manager' }, B, true);
    const pmNo = await call({ email: 'pete@grayco-cs.com', name: 'Pete Other', role: 'Project Manager' }, B, false);
    const est = await call({ email: 'eve@grayco-cs.com', name: 'Eve', role: 'Estimator' }, B, false);
    ok(a.statusCode === 200 && o.statusCode === 200 && pmOk.statusCode === 200, 'owners / admins, the office and the customer\'s PM may change it', [a.statusCode, o.statusCode, pmOk.statusCode]);
    ok(pmNo.statusCode === 403 && est.statusCode === 403, 'another PM / an estimator may not', [pmNo.statusCode, est.statusCode]);
    const g = JSON.parse((await call({ email: 'pat@grayco-cs.com', role: 'Project Manager' })).body);
    ok(g.ok && g.canReach === true && g.canEdit === false, 'GET: a PM sees canReach (the 🔕 switches stay admin / office)', g);
    const off = await call({ email: 'pat@grayco-cs.com', role: 'Project Manager' }, { kind: 'customer', id: 'C-res', what: 'email', off: true }, true);
    ok(off.statusCode === 403, 'the 🔕 switches are still admin / office only');
  }

  console.log('3. the first lead text asks PORTAL / TEXT / EMAIL; the reply is saved (who: customer reply) and answered once');
  {
    world(); T = CT('2027-02-02 10:00');
    /* LEADVET (owner 12/28): the first text has ONE question (what do you need, where); "how should we keep you updated" is asked in the later
       "a project manager will reach out" text, and its answers work as before */
    const LI = (id, name, phone, source) => ({ id, title: name, source, websiteLead: source !== 'Google LSA', type: 'residential', contact: { name, phone }, leadExtra: source === 'Google LSA' ? { leadSource: source, lsaCheck: 'pending' } : {}, receivedAt: '2027-02-02T16:00:00Z' });
    setKv('gc_lead_inbox', [LI('LI-w1', 'Wendy West', '9015557501', 'Website (grayco-cs.com)'), LI('LI-g1', 'Gus Green', '9015557502', 'Google LSA'), LI('LI-s', 'Stan Sample', '9015557503', 'Website (grayco-cs.com)')]);
    const w = await SA.webAsk('9015557501', { leadId: 'LI-w1', name: 'Wendy West', svc: 'roof leak' });
    const wb = (SMS[0] || {}).Body || '';
    ok(w.sent && wb.indexOf(SA.REACH_ASK) < 0 && /What do you need done, and what is the address\?/.test(wb) && /Reply STOP to opt out\.$/.test(wb) && wb.length <= 480, 'website lead text: one question (LEADVET), the updates question comes later (≤ 480)', { w, wb });
    SMS.length = 0;
    const l = await SA.lsaAsk('9015557502', { leadId: 'LI-g1', code: 'G1', name: 'Gus Green', svc: 'Google LSA: Roofing' });
    const lb = (SMS[0] || {}).Body || '';
    ok(l.sent && /What do you need done, and what is the address\?/.test(lb) && lb.indexOf(SA.REACH_ASK) < 0 && lb.length <= 480, 'Google LSA text: the same one question (≤ 480)', { l, lb });
    for (const x of getKv('gc_lead_inbox').slice(0, 2)) await SA.lsaPmText(x, { assignee: 'Pat Miller', assigneeEmail: 'pat@grayco-cs.com' });
    { const cd = (v => typeof v === 'string' ? JSON.parse(v) : v)(getKv('gc_approval_queue')).filter(c => c.kind === 'lead_good_text'); ok(cd.length === 2 && cd.every(c => c.text.indexOf(SA.REACH_ASK) > 0), 'the "a project manager will reach out" text asks PORTAL / TEXT / EMAIL', cd.map(c => c.text)); }
    const long = SA.fitFirst([{ t: 'Hi Xavier, this is GrayCo Construction Services. We got your request from our website' }, { t: ' about ' + 'very long service name '.repeat(20), opt: 1 }, { t: ' — someone will call.' }, { t: ' Reply here with any details or photos that help.', opt: 2 }, { t: ' ' + SA.REACH_ASK }, { t: ' Reply STOP to opt out.' }]);
    ok(long.length <= 480 && long.indexOf(SA.REACH_ASK) > 0 && /Reply STOP to opt out\.$/.test(long) && long.indexOf('very long') < 0 && long.indexOf('photos') > 0, '480 max: the optional parts are trimmed first (the question and STOP stay)', long);
    ok(SA.parseReach('yes text').ch === 'text' && SA.parseReach('PORTAL').ch === 'portal' && SA.parseReach('Email rita2@example.com').email === 'rita2@example.com' && SA.parseReach('correo').ch === 'email' && SA.parseReach('Sí texto').es && SA.parseReach('e-mail').ch === 'email', 'PORTAL / TEXT / EMAIL (+ an address), any case, Spanish TEXTO / CORREO, with YES');
    ok(SA.parseReach('can you text me the gate code for the back yard please') === null && SA.parseReach('yes') === null, 'a normal message is not a choice');
    SMS.length = 0;
    const y = await SA.lsaCustomer('9015557502', 'yes text');
    const rr = await SA.reachReply('9015557502', 'yes text');
    const pp = getKv('gc_contact_prefs').people['lead:LI-g1'];
    ok(y && y.lsaVerified === 'LI-g1' && rr.reach === 'text' && pp.reach.ch.join() === 'text' && pp.reach.byName === 'customer reply' && pp.phones.indexOf('9015557502') >= 0, '"yes text": YES confirms the lead AND the setting is saved (who: customer reply)', { y, rr, pp });
    ok(SMS.some(x => /^Got it — we'll use text\.$/.test(x.Body)), 'answered briefly: "Got it — we\'ll use text."', SMS.map(x => x.Body));
    const n = SMS.length; const again = await SA.reachReply('9015557502', 'TEXT');
    ok(again.already && SMS.length === n, 'answered once (the same choice again: no second answer)');
    const e1 = await SA.reachReply('9015557501', 'EMAIL');
    ok(e1.askedEmail && /What e-mail address should we use\? Reply EMAIL and your address\./.test(SMS.slice(-1)[0].Body), 'EMAIL and no address on file → we ask for it', SMS.slice(-1)[0]);
    const e2 = await SA.reachReply('9015557501', 'email wendy@example.com');
    ok(e2.email === 'wendy@example.com' && getKv('gc_contact_prefs').people['lead:LI-w1'].emails.indexOf('wendy@example.com') >= 0 && /^Got it — we'll use e-mail\.$/.test(SMS.slice(-1)[0].Body), 'EMAIL + address → saved with the address', e2);
    await SA.reachReply('9015557501', 'portal');
    ok(getKv('gc_contact_prefs').people['lead:LI-w1'].reach.ch.join() === 'portal', 'PORTAL → Portal chosen');
    ok((await SA.reachReply('9015557999', 'TEXT')) === null, 'a number we never asked: nothing saved');
    setKv('gc_sms_state', Object.assign(getKv('gc_sms_state') || {}, { optout: { '9015557503': '2027-02-02' } }));
    const st = await SA.webAsk('9015557503', { leadId: 'LI-s', name: 'Stan' });
    ok(st.skipped === 'texted STOP', 'STOP is respected as today');
    /* the lead's reply reaches the job later (matched by the cell) */
    world([Object.assign({}, RES, { id: 'P-g', name: 'Green Gutters', client: 'Gus Green', clientPhone: '9015557502', clientEmail: 'gus@example.com' })]);
    pref('lead:LI-g1', ['text'], { phones: ['9015557502'] });
    const rt = await CR.routeFor({ projects: [Object.assign({}, RES, { id: 'P-g', client: 'Gus Green', clientPhone: '9015557502', clientEmail: 'gus@example.com' })], customers: [] }, { id: 'P-g', client: 'Gus Green', clientPhone: '9015557502', clientEmail: 'gus@example.com' }, 'invoice');
    ok(rt.route === 'text' && rt.prefKey === 'lead:LI-g1', 'the setting from the lead reply is used for the job (matched by the cell)', rt);
  }

  console.log('4. "active on the portal" — gc_portal.last_viewed_at (30 days) or the portal app\'s push');
  {
    world(); T = CT('2027-03-02 10:00');
    const data = { projects: [RES, COM, Object.assign({}, RES, { id: 'P-res2', name: 'Rhodes Fence' })], customers: getKv('customers') };
    let r = await CR.routeFor(data, RES, 'invoice');
    ok(r.route === 'email' && !r.lastSeen && !r.active, 'never signed in → not active (e-mail)', r);
    LV['P-res'] = iso(CT('2027-02-20 09:00'));
    r = await CR.routeFor(data, RES, 'invoice');
    ok(r.route === 'portal' && r.label === 'Portal (active)', 'signed in 10 days ago → active → portal', r);
    LV['P-res'] = iso(CT('2027-01-25 09:00'));
    r = await CR.routeFor(data, RES, 'invoice');
    ok(r.route === 'email' && !!r.lastSeen, 'signed in 36 days ago → stale → their setting / default', r);
    LV['P-res2'] = iso(CT('2027-02-27 09:00'));
    r = await CR.routeFor(data, RES, 'invoice');
    ok(r.route === 'portal', 'signed in on ANOTHER job of the same customer → active', r);
    delete LV['P-res2']; delete LV['P-res'];
    setKv('gc_portal_app__P-res', { subs: [sub()], seen: {}, pushed: [], held: [] });
    r = await CR.routeFor(data, RES, 'invoice');
    ok(r.route === 'portal' && r.pushOn && r.channels.join() === 'portal,push', 'the portal app\'s notifications on → active → portal + push', r);
  }

  console.log('5. ✅ Approvals: the invoice card goes the customer\'s way and says so');
  const INV = (id, pid, extra) => Object.assign({ id, pid, projectId: pid, num: id.replace(/\D/g, ''), amount: 4000, amt: 4000, status: 'sent', type: 'client', date: '2027-02-01', dueDate: '2027-02-10', createdAt: '2027-02-01T15:00:00Z' }, extra || {});
  {
    world([RES], [INV('INV-101', 'P-res')]); T = CT('2027-02-02 10:00');
    LV['P-res'] = iso(CT('2027-02-01 09:00'));
    const q = await C.queueInvoiceMail('INV-101', { email: 'ann@grayco-cs.com' }, {});
    const it = queue()[0] || {};
    ok(q.out.queued && it.channel === 'portal' && it.meta.reach.label === 'Portal (active)' && /Customer portal/.test(it.to), 'active customer → the card is a portal card: "📣 Goes by: Portal (active)"', it);
    ok(it.steps && it.officeOk !== false, 'still on ✅ Approvals (gated)');
    const s1 = await C.aqSend(Object.assign({}, it, { status: 'sending', createdAt: iso(T) }), iso(T));
    ok(s1.ok && s1.via === 'portal' && posts().some(x => x.pid === 'P-res' && /Invoice #101/.test(x.text)) && !MAIL.length && !SMS.length, 'approved → a portal post (+ push), no e-mail, no text', { s1, posts: posts(), mail: MAIL.length, sms: SMS.length });

    world([RES], [INV('INV-102', 'P-res')]); T = CT('2027-02-02 10:00');
    pref('customer:C-res', ['text']);
    await C.queueInvoiceMail('INV-102', { email: 'ann@grayco-cs.com' }, {});
    const it2 = queue()[0] || {};
    ok(it2.channel === 'sms' && it2.to === '9015557401' && it2.meta.reach.label === 'Text' && it2.text.indexOf('{{PORTAL_LINK}}') > 0, 'not active, prefers Text → a text card with the portal link ("Goes by: Text")', it2);
    const s2 = await C.aqSend(Object.assign({}, it2, { status: 'sending', createdAt: iso(T) }), iso(T));
    ok(s2.ok && SMS.length === 1 && /portal\.grayco-cs\.com\/#t=/.test(SMS[0].Body) && !MAIL.length, 'approved → a short text with the portal link, no e-mail', { s2, sms: SMS });

    world([RES], [INV('INV-103', 'P-res')]); T = CT('2027-02-02 10:00');
    await C.queueInvoiceMail('INV-103', { email: 'ann@grayco-cs.com' }, {});
    const it3 = queue()[0] || {};
    ok(it3.channel === 'email' && it3.meta.reach.label === 'E-mail' && it3.to === 'rita@example.com', 'nothing set, not active → the e-mail card as today ("Goes by: E-mail")', it3);
    const s3 = await C.aqSend(Object.assign({}, it3, { status: 'sending', createdAt: iso(T) }), iso(T));
    ok(s3.ok && MAIL.length === 1 && !SMS.length && !posts().length, 'approved → the e-mail (as today)', s3);

    world([RES], [INV('INV-104', 'P-res')]); T = CT('2027-02-02 10:00');
    pref('customer:C-res', ['email', 'text']);
    await C.queueInvoiceMail('INV-104', { email: 'ann@grayco-cs.com' }, {});
    const it4 = queue()[0] || {};
    await C.aqSend(Object.assign({}, it4, { status: 'sending', createdAt: iso(T) }), iso(T));
    ok(it4.meta.reach.label === 'Text + E-mail' && MAIL.length === 1 && SMS.length === 1, 'Text + E-mail → both', { label: it4.meta.reach.label, m: MAIL.length, s: SMS.length });

    /* never anything dated before the go-live cutoff — a portal-shaped card too */
    world([RES]); T = CT('2027-02-02 10:00');
    const old = { id: 'appr_inv_OLD', kind: 'invoice', jobId: 'P-res', channel: 'portal', to: 'Customer portal', status: 'sending', createdAt: '2026-12-28T15:00:00Z', text: 'x', html: 'x', meta: { invoiceId: 'OLD', reach: { route: 'portal', label: 'Portal (active)', post: 'Invoice' } } };
    const so = await C.aqSend(old, iso(T));
    ok(so.beforeGoLive === true && !posts().length && !MAIL.length && !SMS.length, 'a card about something before the go-live cutoff: "Skipped: before go-live" (the rule is kept)', so);
  }

  console.log('6. past-due reminders: the job\'s PM approves (no PM → an admin or the office); residential 7 / 15 / 30, commercial 30 / 60 / 90; the FINAL notice goes even to a portal customer');
  {
    ok(AR.stagesFor(RES).join() === '7,15,30' && AR.stagesFor(COM).join() === '30,60,90' && AR.stagesFor({ type: 'Insurance Claim' }).join() === '7,15,30' && AR.stagesFor({ type: 'x', isCommercial: true }).join() === '30,60,90', 'cadence by the job\'s type: residential / insurance 7·15·30, commercial 30·60·90');
    const run = async (proj, due, when, activeAt) => { world([proj], [INV('INV-201', proj.id, { dueDate: due })]); T = CT(when); if (activeAt) LV[proj.id] = iso(CT(activeAt)); await AR.run({ now: T }); return queue().find(x => x.kind === 'payment_reminder') || null; };
    let c = await run(RES, '2027-02-10', '2027-02-17 08:00', '2027-02-15 09:00');
    ok(c && c.meta.stage === 7 && c.meta.final === false && c.channel === 'portal' && c.meta.reach.label === 'Portal (active)', 'residential day 7, active on the portal → a portal card', c && { st: c.meta.stage, ch: c.channel, r: c.meta.reach });
    /* APPRTRUST (owner 12/16: "I want PMs to do their own approvals"; an automatic invoice / reminder waits on the job's PM, never the office
       until that PM lets it): one approval, the PM's — never sent by itself. A job with no PM → an admin or the office (officeOk). */
    ok(c && c.status === 'waiting' && c.step === 'pm' && c.steps.length === 1 && c.holder && c.holder.role === 'pm' && !!c.holder.email && !c.officeMay && !SMS.length && !MAIL.length, 'on ✅ Approvals, waiting on the job\'s PM; nothing sent', c && { step: c.step, holder: c.holder, st: c.status });
    c = await run(Object.assign({}, RES, { pm: '' }), '2027-02-10', '2027-02-17 08:00', '2027-02-15 09:00');
    ok(c && c.status === 'waiting' && c.step === 'admin' && c.officeOk === true && !SMS.length && !MAIL.length, 'no PM on the job → an admin or the office (officeOk); nothing sent', c && { step: c.step, st: c.status, ok: c.officeOk });
    c = await run(RES, '2027-02-10', '2027-03-12 08:00', '2027-03-10 09:00');
    ok(c && c.meta.stage === 30 && c.meta.final === true && c.channel === 'email' && c.to === 'rita@example.com' && /^Past due:/.test(c.subject), 'residential day 30 = the FINAL notice → e-mailed even though they are active on the portal', c && { st: c.meta.stage, ch: c.channel, to: c.to, r: c.meta.reach, subj: c.subject });
    c = await run(COM, '2027-02-10', '2027-02-17 08:00');
    ok(!c, 'commercial day 7: nothing (first step is day 30)');
    c = await run(COM, '2027-02-10', '2027-03-12 08:00', '2027-03-10 09:00');
    ok(c && c.meta.stage === 30 && c.meta.step === 1 && !c.meta.final && c.channel === 'portal' && /^Friendly reminder:/.test(c.subject) && c.meta.cadence === '30/60/90', 'commercial day 30 = the FIRST reminder (friendly) → portal when active', c && { st: c.meta.stage, step: c.meta.step, ch: c.channel, subj: c.subject });
    c = await run(COM, '2027-02-10', '2027-05-11 08:00', '2027-05-10 09:00');
    ok(c && c.meta.stage === 90 && c.meta.final === true && c.channel === 'email' && /^Past due:/.test(c.subject), 'commercial day 90 = the FINAL notice → e-mail', c && { st: c.meta.stage, ch: c.channel });
    world([Object.assign({}, RES, { clientEmail: '', clientPhone: '' })], [INV('INV-201', 'P-res', { dueDate: '2027-02-10' })]); setKv('customers', [{ id: 'C-res', name: 'Rita Rhodes' }]); T = CT('2027-02-17 08:00');
    await AR.run({ now: T }); c = queue().find(x => x.kind === 'payment_reminder') || null;
    ok(!c, 'no e-mail, no cell, not active → no card (the "no customer e-mail" To-Do as before)');
    world([Object.assign({}, RES, { clientEmail: '' })], [INV('INV-201', 'P-res', { dueDate: '2027-02-10' })]); setKv('customers', [{ id: 'C-res', name: 'Rita Rhodes', phone: '9015557401' }]); T = CT('2027-02-17 08:00');
    await AR.run({ now: T }); c = queue().find(x => x.kind === 'payment_reminder') || null;
    ok(c && c.channel === 'sms', 'no e-mail on file but a cell → the reminder falls to a text card', c && { ch: c.channel, r: c.meta.reach });
    world([Object.assign({}, RES, { clientEmail: '' })], [INV('INV-202', 'P-res', { dueDate: '2027-02-10' })]); setKv('customers', [{ id: 'C-res', name: 'Rita Rhodes', phone: '9015557401' }]); T = CT('2027-02-17 08:00'); pref('customer:C-res', ['text']);
    await AR.run({ now: T }); c = queue().find(x => x.kind === 'payment_reminder');
    ok(c && c.channel === 'sms' && c.meta.reach.label === 'Text', 'no e-mail but prefers Text → a text card', c && { ch: c.channel, to: c.to });
  }

  console.log('7. estimate follow-ups (automatic): portal when active, e-mail when they want e-mail, the text otherwise');
  {
    const est = async (fn) => { world([Object.assign({}, RES, { status: 'estimate sent' })]); setKv('gc_sign_requests', JSON.stringify([{ id: 'SR1', pid: 'P-res', kind: 'estimate', status: 'pending', mailed: true, sentAt: iso(CT('2027-02-02 10:00')), createdAt: iso(CT('2027-02-02 10:00')) }])); if (fn) fn(); T = CT('2027-02-05 10:00'); P.reset(); return ET.run({ now: T }); };
    let r = await est(() => { LV['P-res'] = iso(CT('2027-02-04 09:00')); });
    ok(r.sent === 1 && !SMS.length && !MAIL.length && posts().some(x => /estimate for Rhodes Roof is waiting/.test(x.text)), 'active → a portal post, no text', { r, posts: posts() });
    r = await est(() => pref('customer:C-res', ['email']));
    /* STALE: patch ESTREVIEW (owner decision 7) — an estimate follow-up the portal does not carry is ALWAYS an ✅ Approvals card (golive.alwaysCardOf), never sent by itself; the card goes the customer's way */
    ok(r.sent === 0 && r.carded === 1 && !SMS.length && !MAIL.length && queue().some(x => x.channel === 'email' && /checking in on your GrayCo estimate/.test(String(x.html || x.text || x.body || ''))), 'prefers E-mail → an e-mail card (nothing sent by itself)', { r, mail: MAIL.length, q: queue().map(x => ({ k: x.kind, ch: x.channel })) });
    r = await est();
    ok(r.sent === 0 && r.carded === 1 && !SMS.length && !MAIL.length && queue().some(x => x.channel === 'sms'), 'nothing set, not active → a text card (ESTREVIEW: never sent by itself)', { r, q: queue().map(x => ({ k: x.kind, ch: x.channel })) });
    r = await est(() => pref('customer:C-res', ['portal']));
    ok(r.sent === 1 && !SMS.length && !MAIL.length && posts().length === 1, 'Portal chosen → portal post only (no text)', r);
  }

  console.log('8. the portal invite: only while never signed in; a text invite when they prefer text');
  {
    process.env.PORTAL_AUTO_EMAIL = '1';
    world([Object.assign({}, RES, { createdAt: iso(CT('2027-02-01 10:00')) })]); T = CT('2027-02-02 10:00');
    LV['P-res'] = iso(CT('2027-01-30 09:00'));
    process.env.PORTAL_INVITE_ON_ENTRY = '1';   /* CUSTTEXT3 (owner 12/17): no portal-link message on entry by default — the old invite path behind its switch */
    const send = async () => { try { return await C.sendLink('P-res', null, 'test'); } catch (e) { return { error: e.message }; } };
    let r = await send();
    ok(r && /already signs in/.test(r.skipped || '') && !MAIL.length && !SMS.length, 'signed in before → no invite at all', r);
    delete LV['P-res']; pref('customer:C-res', ['text']);
    r = await send();
    ok(r && r.sent === 'text' && SMS.length === 1 && /GrayCo Portal for Rhodes Roof/.test(SMS[0].Body) && /portal\.grayco-cs\.com/.test(SMS[0].Body) && !MAIL.length, 'never signed in, prefers Text → a text invite (no e-mail)', { r, sms: SMS });
    delete process.env.PORTAL_AUTO_EMAIL;
    world([Object.assign({}, RES, { createdAt: iso(CT('2027-02-01 10:00')) })]); T = CT('2027-02-02 10:00'); pref('customer:C-res', ['text']);
    r = await send();
    /* STALE: patch PORTALREVIEW (owner 12/13, Review 4 decision 2: "automatic") — from the go-live the new-job portal invite goes by itself,
       no approval card; it still goes the customer's way (a text when they prefer text) */
    const it = queue().find(x => x.kind === 'portal_link');
    ok(!it && r && r.sent === 'text' && SMS.length === 1 && /portal\.grayco-cs\.com/.test(SMS[0].Body) && !MAIL.length, 'after the go-live (no PORTAL_AUTO_EMAIL): the invite goes by itself, by text as they prefer — no card', { r, q: queue().map(x => ({ k: x.kind, ch: x.channel })), sms: SMS.length, mail: MAIL.length });
  }

  console.log('9. thank-you and "we need from you" follow the rule');
  {
    world([Object.assign({}, RES, { status: 'completed' })], [INV('INV-301', 'P-res', { status: 'paid', paidDate: '2027-02-01', payments: [{ amt: 4000, date: '2027-02-01' }] })]); T = CT('2027-02-02 10:00');
    LV['P-res'] = iso(CT('2027-02-01 09:00'));
    const q = await C.approvalAction({ op: 'queue', kind: 'thank_you', projectId: 'P-res' }, { email: 'ann@grayco-cs.com', name: 'Ann Owner', admin: true }).catch(e => ({ error: e.message }));
    const ty = queue().find(x => x.kind === 'thank_you');
    ok(!ty && q && q.out && q.out.auto === 'thank_you_text', 'CUSTTEXT3 (owner 12/17): no thank-you card any more — the thank-you + review is ONE automatic text on paid completion (_lib/custtext3.js)', { q, ty: !!ty });
    world([RES]); T = CT('2027-02-20 10:00');
    setKv('gc_cust_needs', [{ id: 'CN-1', pid: 'P-res', kind: 'adjuster', label: 'Adjuster name, phone and e-mail', status: 'open', createdAt: iso(CT('2027-02-10 10:00')) }]);
    LV['P-res'] = iso(CT('2027-02-19 09:00'));
    await CARE.needsRun(T);
    const nd = queue().find(x => x.kind === 'cneeds_remind');
    ok(nd && nd.channel === 'portal' && nd.meta.reach.label === 'Portal (active)' && /Adjuster/.test(nd.meta.reach.post), '"we need from you" day 3 → a portal card when active', nd && { ch: nd.channel, r: nd.meta.reach });
  }

  console.log('10. the page (index.html via tools/patch_CUSTREACH.py)');
  {
    const fs = require('fs'), html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
    ok(html.split('/* patch CUSTREACH').length > 3 && html.indexOf('id="gc-patch-custreach"') > 0 && /How they want to hear from us/.test(html) && /📣 Goes by: /.test(html), 'the setting and the "Goes by" chip are on the page');
    ok(/CP\.canReach = !!j\.canReach/.test(html) && /_gcCustReach\.jobSlot\(p\)/.test(html), 'the 🔕 slot carries it; the job\'s Customer card shows it');
    const out = require('child_process').execFileSync('python3', [path.join(WT, 'tools/patch_CUSTREACH.py'), path.join(WT, 'index.html')]).toString();
    ok(/already patched/.test(out), 'the patch is idempotent');
    /* STALE: the check read from the patch to the END of the page, so a later patch's own confirm(ids) helper tripped it; read only the CUSTREACH block, and match a real call (not a method / function named confirm) */
    const crBlk = (() => { const i = html.indexOf('id="gc-patch-custreach"'); return html.slice(i, html.indexOf('</script>', i)); })();
    ok(!/navy|#0F1D2F/i.test(crBlk) && !/(^|[^.\w])(alert|confirm|prompt)\(/.test(crBlk), 'no popups, no navy');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
