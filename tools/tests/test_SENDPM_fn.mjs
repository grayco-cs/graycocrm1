// test_SENDPM_fn.mjs [worktree] — patch SENDPM (owner 12/1: "a button for office employees to send leads to PMs from the CRM so that lead gets
// sent to GrayCo text to that PM or estimator, we need to track where our leads go, if the employee calls, makes appointments etc, we need
// links to the PM for the CRM for the lead/project, the Google ad good or bad link, and they need to put these appointments and calls in CRM
// from there"). Node only; everything mocked (Supabase REST: an in-memory gc_kv; Twilio / Resend: recorded, never sent). Made-up people,
// numbers and leads; roles only (no real names).
//   1. the office sends a website lead to a PM: the inbox / trail, the text (name, address, tap-to-call number, note, the #sp link), no second
//      "assigned" text from the other paths, no e-mail (texted)
//   2. a Google LSA lead: the code, 👍 Good / 👎 Bad links, the GOOD / BAD reply hint, the recording link; the inbox item is the PM's and a lead
//      (not waiting); the PM's "GOOD <code>" reply from that text marks it good
//   3. no cell → no text, "Sam Roofer has no cell number"; the "Assigned to you" e-mail per his settings
//   4. sent again to someone else (an estimator) → allowed, logged with who had it before
//   5. who may send: the office / admins only (a PM: 403)
//   6. the PM opened the link → recorded once, only for the person it was sent to
//   7. a call / an appointment / a note → the trail (and bad input refused)
//   8. the report math (sent, opened, called within 1 h / 24 h, appointments, not touched after 24 h)
//   9. data-entry mode (staff text goes), STOP (no text), staff quiet hours (held to 7 AM); nothing ever to a customer
// Usage: node tools/tests/test_SENDPM_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-sendpm', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], ALL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', sam: 'sam.pm@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.sam]: ['Project Manager', 'Sam Roofer'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, Object.keys(STAFF).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date(Date.now() + Math.random()).toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALL.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false });   /* the customer "a PM will reach out" text off: this test checks staff texts only */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const SP = require(path.join(SRC, '_lib/sendpm.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const STAFFPH = [O1, O2, PAT, OFF, EST];
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
  { id: 'u-sam', name: 'Sam Roofer', email: EM.sam, role: 'Project Manager', phone: '', active: true },   /* no cell on file */
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', cell: O2, active: true },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', cell: O1, active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', cell: EST, active: true }];
const H = 3600e3, iso = ms => new Date(ms).toISOString();
const TUE10 = Date.parse('2026-12-01T16:00:00Z');   /* Tue 10:00 AM Central */
const OFFICE = { name: 'Olive Office', email: EM.off, admin: false, office: true }, PATW = { name: 'Pat Miller', email: EM.pat }, ADMIN = { name: 'Ann Owner', email: EM.o1, admin: true };
const WEBL = { id: 'L-w1', name: 'Website lead — Cora Tomer', contactName: 'Cora Tomer', phone: '(901) 555-7001', address: '12 Oak St', city: 'Bartlett', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', leadKind: 'Residential', createdAt: iso(TUE10 - H) };
const LSAL = { id: 'LEADIN-g1', inboxId: 'LI-g1', name: 'Google LSA caller (901) 555-7002', contactName: 'Lisa Caller', phone: '(901) 555-7002', address: '9 Elm Cv', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' }, stage: 'New Lead', createdAt: iso(TUE10 - H) };
const LSAI = { id: 'LI-g1', title: 'Google LSA call', source: 'Google LSA', origin: '', type: 'Residential', status: 'new', receivedAt: iso(TUE10 - H), contact: { name: 'Lisa Caller', phone: '(901) 555-7002' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', callRecs: [{ rsid: 'RE' + 'b'.repeat(32), kind: 'call' }], receivedAt: iso(TUE10 - H) } };
function world(){ KV.clear(); SMS.length = 0; MAIL.length = 0; setKv('users', USERS); setKv('leads', [WEBL, LSAL]); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', [JSON.parse(JSON.stringify(LSAI))]); setKv('projects', []); }
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).map(y => String(y).toLowerCase()).indexOf(e) >= 0);
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const trailOf = id => (getKv('gc_lead_trail') || []).filter(e => e.leadId === id);
let sid0 = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMT' + (++sid0));

(async () => {
  console.log('1. the office sends a website lead to a PM');
  world(); T = TUE10;
  let r = await SP.send({ leadId: 'L-w1', to: EM.pat, note: 'Wants a roof inspection Thursday', lead: WEBL }, OFFICE);
  const pt = (toPh(PAT)[0] || {}).Body || '';
  ok(r.ok && r.sms === 'sent' && r.to === 'Pat Miller' && r.role === 'pm' && /^[A-Z0-9]{7}$/.test(r.sid), 'sent: Pat Miller (PM), the text went', r);
  /* BEFORE: "Lead for you from <first>: <name> · <address> 📞 <number> Note: … Open: #sp=<id>" (LSA: + 👍 / 👎 links, GOOD / BAD hint,
     recording). AFTER (PMTEXTONLY, owner 12/18 "admin with my name - assigned you lead with phone number and link to lsa or whatever the lead
     is"): the one PM lead text "GrayCo: <first> assigned you a lead: <name> · <phone> · CRM: <link>[ · LSA: <Google link>]"; the note,
     the address, the Good / Bad marking and the recording are on the CRM lead (the rating text / To-Do follow, test_LSAFLOW2_fn). */
  ok(/^GrayCo: Olive assigned you a lead: Cora Tomer · \(901\) 555-7001 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=L-w1$/.test(pt) && r.text === pt, 'the text: "Olive assigned you a lead", the name, the number, the CRM link (r.text is the text that went)', [pt, r.text]);
  ok(!/👍|GOOD|LSA:/.test(pt) && pt.length <= 460, 'no Google links on a website lead; ≤ 460', [pt.length, pt]);
  ok(['+19015550000', '+19015550099'].indexOf(toPh(PAT)[0] && toPh(PAT)[0].From) >= 0 && toPh(PAT).length === 1 && SMS.length === 1, 'one text, from a GrayCo number, only to Pat', SMS.map(x => [x.To, x.From]));
  const t1 = trailOf('L-w1');
  ok(t1.length === 1 && t1[0].kind === 'sent' && t1[0].by === 'Olive Office' && t1[0].toEmail === EM.pat && t1[0].sms === 'sent' && t1[0].sid === r.sid, 'the trail: "sent by Olive Office to Pat Miller · text sent"', t1);
  ok(!mailTo(EM.pat).length, 'texted → no e-mail too (TEXTFIRST, his settings)', MAIL.map(x => [x.to, x.subject]));
  ok((getKv('gc_text_log') || []).some(x => /Cora Tomer/.test(x.text) && String(x.phone).endsWith(PAT)), 'logged in the text log (the lead\'s activity)', getKv('gc_text_log'));
  /* the CRM's own "assigned" notice for the same lead / person (the page's assign, the 10-minute sweep): no second text */
  const A = BI._lib.alertsApi(); await A.loadPeople(USERS);
  const na = await A.notifyAssigned(Object.assign({}, WEBL, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Olive Office', assignedAt: iso(T) }), { by: EM.off });
  ok(toPh(PAT).length === 1 && na.already, 'the other "assigned" paths know it was sent: no second text / e-mail', { na, sms: toPh(PAT).map(x => x.Body.slice(0, 50)) });

  console.log('2. a Google LSA lead: the Good / Bad links, the code, the recording');
  SMS.length = 0; T += 5 * 60e3;
  r = await SP.send({ leadId: 'LEADIN-g1', to: EM.pat, note: 'Leak over the kitchen', lead: LSAL }, OFFICE);
  const code = SA._lsaCode('LI-g1'), gb = (toPh(PAT)[0] || {}).Body || '';
  /* PMTEXTONLY (as part 1): the LSA lead's one text; this lead has no Google lead link saved, so no "LSA:" part */
  ok(r.ok && r.sms === 'sent' && /^GrayCo: Olive assigned you a lead: Lisa Caller · \(901\) 555-7002 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-g1$/.test(gb), 'the text: "Olive assigned you a lead", name, number, the CRM link', gb);
  ok(!/twilio/i.test(gb) && toPh(PAT).length === 1 && gb.length <= 460, 'one text, never a Twilio link, ≤ 460', [gb.length, gb]);
  const it = item('LI-g1');
  ok(it.pm === 'Pat Miller' && it.pmEmail === EM.pat && /Olive Office \(📤 Send to PM\)/.test(it.assignedBy) && it.lwMade && it.lwMade.at && it.sentPm.sid === r.sid, 'the inbox item: Pat\'s, assigned by Olive (📤 Send to PM), a lead (lwMade) — not waiting', it);
  ok(require(path.join(SRC, '_lib/lead-watch.js')).waitState(Object.assign({}, LSAL, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Olive Office', lwMade: it.lwMade })) === '', 'LEADMAKE: not "waiting" (a person sent it)');
  ok(r.event.isLsa && r.event.code === code && /rec=1/.test(r.event.recUrl), 'the trail event keeps the code + recording link (the landing page)', r.event);
  SMS.length = 0; T += 2 * 60e3;
  await txt(PAT, 'GOOD ' + code);
  ok(item('LI-g1').lsaCheck === 'good', 'Pat replies "GOOD ' + code + '" to that text → marked good (the existing code)', item('LI-g1'));

  console.log('3. no cell on file');
  SMS.length = 0; MAIL.length = 0; T += H;
  r = await SP.send({ leadId: 'L-w1', to: EM.sam, note: '', lead: WEBL }, OFFICE);
  ok(r.ok && r.noCell === true && r.noCellName === 'Sam Roofer' && r.sms === 'nocell' && !SMS.length, '"Sam Roofer has no cell number" — no text', { r, SMS });
  ok(mailTo(EM.sam).length === 1 && /Assigned to you: Cora Tomer/.test(mailTo(EM.sam)[0].subject) && /#sp=/.test(mailTo(EM.sam)[0].html), 'the "Assigned to you" e-mail (his settings: on for a PM), with the link', MAIL.map(x => [x.to, x.subject]));
  ok(trailOf('L-w1').slice(-1)[0].sms === 'nocell', 'the trail says "no cell number on file"', trailOf('L-w1').slice(-1)[0]);

  console.log('4. sent again to someone else');
  SMS.length = 0; T += H;
  r = await SP.send({ leadId: 'L-w1', to: EM.est, note: 'Commercial side — please look', lead: WEBL }, ADMIN);
  ok(r.ok && r.resend && r.prevTo === 'Sam Roofer' && r.role === 'estimator' && toPh(EST).length === 1 && /^GrayCo: Ann assigned you a lead: /.test(toPh(EST)[0].Body), 'allowed (an admin), the estimator texted (PMTEXTONLY format); logged with who had it before', r);
  ok(trailOf('L-w1').filter(e => e.kind === 'sent').map(e => e.to).join(' → ') === 'Pat Miller → Sam Roofer → Eddie Est', 'the trail: Pat → Sam → Eddie', trailOf('L-w1').map(e => e.kind + ':' + e.to));

  console.log('5. who may send');
  r = await SP.send({ leadId: 'L-w1', to: EM.pat }, PATW);
  ok(!r.ok && r.code === 403, 'a PM cannot send leads (office / admins only — by role)', r);
  r = await SP.send({ leadId: 'L-w1', to: 'nobody@grayco-cs.com' }, OFFICE);
  ok(!r.ok && r.code === 404, 'not an active staff member → refused', r);

  console.log('6. the PM opened the link');
  const sidW = trailOf('L-w1').find(e => e.kind === 'sent' && e.toEmail === EM.pat).sid;
  T += 10 * 60e3;
  let o = await SP.opened({ sid: sidW }, PATW);
  ok(o.ok && o.mine && o.first && o.leadId === 'L-w1' && o.sentBy === 'Olive Office' && o.note === 'Wants a roof inspection Thursday' && o.resentTo === 'Eddie Est', 'Pat opens his link → recorded; the page gets the lead, who sent it, the note (and that it went to Eddie since)', o);
  o = await SP.opened({ sid: sidW }, PATW);
  ok(o.ok && !o.first && trailOf('L-w1').filter(e => e.kind === 'open').length === 1, 'opened again → recorded once', trailOf('L-w1').filter(e => e.kind === 'open'));
  o = await SP.opened({ sid: sidW }, OFFICE);
  ok(o.ok && !o.mine && trailOf('L-w1').filter(e => e.kind === 'open').length === 1, 'someone else opening it is not "the PM opened it"', o);
  o = await SP.opened({ sid: 'NOPE123' }, PATW);
  ok(!o.ok && o.code === 404, 'an unknown link → 404 (the page opens Leads)', o);

  console.log('7. calls / appointments / notes → the trail');
  T += 20 * 60e3;
  let lg = await SP.log({ leadId: 'L-w1', sid: sidW, kind: 'call', outcome: 'voicemail', notes: 'Left a message' }, PATW);
  ok(lg.ok && lg.event.outcome === 'voicemail' && lg.event.by === 'Pat Miller', '📞 call logged (voicemail, notes, by Pat)', lg);
  lg = await SP.log({ leadId: 'L-w1', sid: sidW, kind: 'appt', date: '2026-12-03', time: '14:30', address: '12 Oak St, Bartlett' }, PATW);
  ok(lg.ok && lg.event.date === '2026-12-03' && lg.event.time === '14:30', '📅 appointment logged (Thu 12/3 2:30 PM)', lg);
  lg = await SP.log({ leadId: 'L-w1', kind: 'appt', date: 'Thursday' }, PATW);
  ok(!lg.ok && lg.code === 400, 'an appointment with no day → refused', lg);
  lg = await SP.log({ leadId: 'L-w1', kind: 'sent' }, PATW);
  ok(!lg.ok, 'a "sent" cannot be logged by hand', lg);
  const tr = await SP.trail('L-w1');
  ok(tr.map(e => e.kind).join(',') === 'sent,sent,sent,open,call,appt', 'the lead\'s trail, oldest first: sent ×3, open, call, appt', tr.map(e => e.kind));

  console.log('8. the report math');
  const T0 = Date.parse('2026-12-01T15:00:00Z'), E = [
    { kind: 'sent', leadId: 'A', name: 'Lead A', to: 'Pat Miller', toEmail: EM.pat, by: 'Olive Office', at: iso(T0) },
    { kind: 'open', leadId: 'A', byEmail: EM.pat, at: iso(T0 + 5 * 60e3) },
    { kind: 'call', leadId: 'A', byEmail: EM.pat, outcome: 'reached', at: iso(T0 + 40 * 60e3) },
    { kind: 'appt', leadId: 'A', byEmail: EM.pat, date: '2026-12-02', time: '09:00', at: iso(T0 + 45 * 60e3) },
    { kind: 'sent', leadId: 'B', name: 'Lead B', to: 'Pat Miller', toEmail: EM.pat, by: 'Olive Office', at: iso(T0 - 30 * H) },   /* nothing since → red */
    { kind: 'sent', leadId: 'C', name: 'Lead C', to: 'Pat Miller', toEmail: EM.pat, by: 'Olive Office', at: iso(T0 - 2 * H) },
    { kind: 'open', leadId: 'C', byEmail: EM.pat, at: iso(T0 - H) },
    { kind: 'call', leadId: 'C', byEmail: EM.pat, outcome: 'noanswer', at: iso(T0 + 3 * H) },   /* 5 h after: within 24 h, not 1 h */
    { kind: 'sent', leadId: 'D', name: 'Lead D', to: 'Eddie Est', toEmail: EM.est, by: 'Ann Owner', at: iso(T0 - 50 * H) },
    { kind: 'sent', leadId: 'D', name: 'Lead D', to: 'Pat Miller', toEmail: EM.pat, by: 'Ann Owner', at: iso(T0 - 26 * H) },   /* resent: Eddie's row is not red any more */
    { kind: 'note', leadId: 'D', byEmail: EM.pat, notes: 'Waiting on insurance', at: iso(T0 - 20 * H) },
    { kind: 'sent', leadId: 'E', name: 'Lead E', to: 'Eddie Est', toEmail: EM.est, by: 'Olive Office', at: iso(T0 - 40 * H) },   /* old, but marked contacted on the lead */
    { kind: 'sent', leadId: 'F', name: 'Lead F', to: 'Eddie Est', toEmail: EM.est, by: 'Olive Office', at: iso(T0 - 60 * 864e5) } ];   /* outside 30 days */
  const LEADS = [{ id: 'A', stage: 'Site Visit', apptDate: '2026-12-02' }, { id: 'B', stage: 'New Lead' }, { id: 'C', stage: 'Estimate Sent' }, { id: 'D', stage: 'Won' }, { id: 'E', stage: 'Contacted', contactedAt: iso(T0 - 39 * H) }];
  const rep = SP.reportOf(E, LEADS, T0 + 6 * H, { days: 30 });
  const P = rep.pms.find(x => x.email === EM.pat), Ed = rep.pms.find(x => x.email === EM.est);
  ok(P && P.sent === 4 && P.opened === 2 && P.called1h === 1 && P.called24h === 2 && P.appts === 1 && P.untouched === 1 && P.estimates === 2 && P.won === 1, 'Pat: 4 sent, 2 opened, 1 called within 1 h, 2 within 24 h, 1 appointment, 1 not touched after 24 h, 2 estimates (1 won)', P && { sent: P.sent, opened: P.opened, c1: P.called1h, c24: P.called24h, ap: P.appts, un: P.untouched, est: P.estimates, won: P.won });
  ok(P && P.rows[0].leadId === 'B' && P.rows[0].untouched && P.rows[0].link === '#leads&lead=B' && /Mon|Sun/.test(P.rows[0].atLabel), 'the red one first, with its link and the Memphis time it was sent', P && P.rows[0]);
  ok(Ed && Ed.sent === 2 && Ed.untouched === 0 && rep.pms[0].email === EM.pat, 'Eddie: 2 in 30 days (the 60-day-old one is out); the resent lead and the contacted lead are not red; the PM with red ones is listed first', Ed && { sent: Ed.sent, un: Ed.untouched, rows: Ed.rows.map(x => [x.leadId, x.current, x.untouched]) });
  ok(rep.untouched === 1 && rep.rows === 6, 'totals: 6 rows, 1 not touched', { u: rep.untouched, n: rep.rows });

  console.log('9. data-entry mode, STOP, quiet hours; never a customer');
  world(); T = TUE10;
  setKv('gc_automation_pause', { on: true, by: EM.o1, at: iso(T) });
  const PZ = require(path.join(SRC, '_lib/pause.js')); PZ.install(); await PZ.isPaused({ fresh: true });
  require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
  r = await SP.send({ leadId: 'L-w1', to: EM.pat, lead: WEBL }, OFFICE);
  ok(r.ok && r.sms === 'sent' && toPh(PAT).length === 1, 'data-entry mode on → the staff text still goes (tag staff)', r);
  const MC = require(path.join(SRC, 'missed-call.js'))._test;
  const cr = await require(path.join(SRC, '_lib/custquiet.js')).run('customer', () => MC.sendSms('9015557009', 'hello customer'));
  ok(!toPh('9015557009').length, '…while a customer text is held back by data-entry mode', cr);
  setKv('gc_automation_pause', { on: false, by: EM.o1, at: iso(T) }); await PZ.isPaused({ fresh: true });
  await MC.stateCas(x => { x.optout = Object.assign({}, x.optout || {}, { [EST]: iso(T) }); return true; });
  SMS.length = 0; T += 5 * 60e3;
  r = await SP.send({ leadId: 'L-w1', to: EM.est, lead: WEBL }, OFFICE);
  ok(r.ok && r.sms === 'optout' && !toPh(EST).length && /STOP/.test(r.say), 'the estimator\'s phone texted STOP → no text, says so', r);
  SMS.length = 0; T = Date.parse('2026-12-02T05:00:00Z');   /* 11 PM Central */
  r = await SP.send({ leadId: 'LEADIN-g1', to: EM.pat, lead: LSAL }, OFFICE);
  ok(r.ok && r.sms === 'held' && !SMS.length && /7:00 AM/.test(r.say), '11 PM → held for 7 AM (staff quiet hours)', r);
  r = await SP.send({ leadId: 'L-w1', to: EM.pat, lead: WEBL }, OFFICE);
  T = Date.parse('2026-12-02T05:00:30Z');
  ok(ALL.length > 4 && ALL.every(x => STAFFPH.some(p => String(x.To).endsWith(p))), 'nothing ever went to a customer in this whole test', ALL.filter(x => !STAFFPH.some(p => String(x.To).endsWith(p))));

  console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
