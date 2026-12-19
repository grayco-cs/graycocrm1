// test_AUTOASG_fn.mjs [worktree] — patch AUTOASG (owner 12/10: "auto assign to estimator after 24 hours and then the end of that day — it
// used to be end of day, now I want to have more time to give it to another PM or estimator").
// BEFORE→AFTER: the 24 h / 5 PM auto-assign was retired by NOAUTO2 (owner 12/17: "No one gets auto assigned now") and replaced by PMTEXTONLY
// rule C (owner 12/18 + 12/19 "Just commercial [for] 48 hours", _lib/roleassign.js): a COMMERCIAL lead nobody has 48 h after it came in → the Lead
// Estimator ROLE + one text; a residential one never (it stays in 🙋 Unclaimed) (empty role → nobody,
// 🙋 Unclaimed). A keeps the autoUntil math (the page's pick-up clock reads it); A3 / C / D now check that the clock never assigns and rule C does.
// Node only; everything is mocked (Supabase REST: an in-memory gc_kv; Twilio / Resend: recorded, never sent). Made-up people and leads.
//   A. the rule (_lib/lead-hold.js autoUntil / autoDue / dueAt): 24 h after it came in, then 5:00 PM Central that work day; past 5 PM → the
//      next work day; a Saturday / Sunday → Monday 5 PM; daylight saving (fall back 11/1/2026, spring forward 3/14/2027); holds stored
//      before the release are re-timed; never earlier than the old same-day 5 PM of the hold's start; only the lead-estimator hold;
//      a manual assignment cancels it; the office's 👤 Give to… waiting for an admin pauses it
//   B. PORTALSTAGE's 🙋 Pick up never opens before the auto-assign (pickAt) — examples + a two-week sweep of arrival times
//   C. the server sweep (bid-inbox releaseHolds, called by the 10-minute bid-alerts run): not at the old 5 PM, at the new one, the
//      normal "assigned to you" text to the estimator; a CRM assignment cancels it; nothing to a customer
//   D. the CRM page: its copy of lead-hold.js answers the same; leadsadm.js word for word; the chip "⏳ Auto-assigns to <name> Tue 5:00 PM";
//      the pick-up hook; patch_AUTOASG.py is idempotent
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import os from 'os';
import vm from 'vm';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-autoasg', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'SPAM2_FILE_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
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
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const LA = require(path.join(SRC, '_lib/leadsadm.js'));
const LH = require(path.join(SRC, '_lib/lead-hold.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const ESTR = require(path.join(SRC, '_lib/estimator.js'));
let T = Date.parse('2026-12-07T16:00:00Z');   /* Mon 10:00 AM Central (CST = UTC-6) */
const clock = () => T;
SA._D.now = clock; BI._now = clock;
const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const STAFF_PH = [O1, O2, PAT, OFF, EST];
const U = {
  ann: { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  ben: { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  off: { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  pat: { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Senior Roofing PM', cell: PAT, active: true },
  est: { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: EST, active: true } };
const USERS = [U.ann, U.ben, U.off, U.pat, U.est];
const iso = ms => isFinite(ms) ? new Date(ms).toISOString() : String(ms);   /* a NaN (never due) prints as NaN instead of throwing */
const Z = s => Date.parse(s);
const obj = v => v && typeof v === 'object' ? v : {};
const H = 3600e3;
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const bid = (id, o) => Object.assign({ id, title: 'Clinic interior renovation ' + id, source: 'BuildingConnected', origin: 'watch', type: 'Commercial', leadKind: 'Commercial', bidRole: 'prime', status: 'new', receivedAt: iso(T),
  owner: 'Sample Health', city: 'Bartlett', state: 'TN', bidDue: '2026-12-30T14:00', scope: 'Interior renovation of a clinic', contact: {} }, o || {});
async function add(it){ const l = getKv('gc_lead_inbox') || []; l.push(it); setKv('gc_lead_inbox', l); return BI._lib.routeLead(it.id); }
const estH = (at, until) => LA.estHold({ name: 'Eddie Est', email: EM.est, label: 'Senior Estimator' }, at, 'bid', until || LH.holdUntil(at));
/* PORTALSTAGE's own pick-up clock (seOpenAt before AUTOASG): 48 h after it came in; a Saturday / Sunday mark → Monday 5 PM Central */
function ps48(born){ const t = born + 48 * H, w = LH.ct(t); if (w.dow !== 0 && w.dow !== 6) return t; const d = new Date(Date.UTC(w.y, w.mo - 1, w.d + (w.dow === 6 ? 2 : 1))); return LH.ctMs(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 17, 0); }

(async () => {
  console.log('A. the rule: 24 hours after it came in, then 5:00 PM Central that work day');
  {
    const ex = [
      ['2026-12-07T16:00:00Z', '2026-12-08T23:00:00.000Z', 'Mon 10 AM → passes 24 h Tue 10 AM → Tue 5:00 PM'],
      ['2026-12-08T00:00:00Z', '2026-12-09T23:00:00.000Z', 'Mon 6 PM → passes 24 h Tue 6 PM (after 5) → Wed 5:00 PM'],
      ['2026-12-07T22:59:00Z', '2026-12-08T23:00:00.000Z', 'Mon 4:59 PM → Tue 4:59 PM → Tue 5:00 PM'],
      ['2026-12-07T23:00:00Z', '2026-12-08T23:00:00.000Z', 'Mon 5:00 PM sharp → Tue 5:00 PM sharp'],
      ['2026-12-07T23:01:00Z', '2026-12-09T23:00:00.000Z', 'Mon 5:01 PM → Tue 5:01 PM → Wed 5:00 PM'],
      ['2026-12-10T16:00:00Z', '2026-12-11T23:00:00.000Z', 'Thu 10 AM → Fri 5:00 PM'],
      ['2026-12-11T00:00:00Z', '2026-12-14T23:00:00.000Z', 'Thu 6 PM → Fri 6 PM (after 5) → Mon 5:00 PM'],
      ['2026-12-11T16:00:00Z', '2026-12-14T23:00:00.000Z', 'Fri 10 AM → Saturday → Mon 5:00 PM'],
      ['2026-12-11T22:00:00Z', '2026-12-14T23:00:00.000Z', 'Fri 4 PM → Saturday → Mon 5:00 PM'],
      ['2026-12-12T16:00:00Z', '2026-12-14T23:00:00.000Z', 'Sat 10 AM → Sunday → Mon 5:00 PM'],
      ['2026-12-13T16:00:00Z', '2026-12-14T23:00:00.000Z', 'Sun 10 AM → Mon 10 AM → Mon 5:00 PM'],
      ['2026-12-14T00:00:00Z', '2026-12-15T23:00:00.000Z', 'Sun 6 PM → Mon 6 PM (after 5) → Tue 5:00 PM'],
    ];
    ex.forEach(([b, want, m]) => { const got = LH.autoUntil(Z(b)); ok(got === want, m, got); });
    ok(LH.autoLabel(Z('2026-12-08T23:00:00Z'), Z('2026-12-07T16:00:00Z')) === 'Tue 5:00 PM', 'the label: "Tue 5:00 PM"', LH.autoLabel(Z('2026-12-08T23:00:00Z'), Z('2026-12-07T16:00:00Z')));
    ok(LH.autoLabel(Z('2026-12-30T23:00:00Z'), Z('2026-12-07T16:00:00Z')) === 'Wed 12/30 5:00 PM', 'far away: + the date', LH.autoLabel(Z('2026-12-30T23:00:00Z'), Z('2026-12-07T16:00:00Z')));

    console.log('A2. daylight saving');
    const dst = [
      ['2026-10-29T15:00:00Z', '2026-10-30T22:00:00.000Z', 'Thu 10/29 10 AM CDT → Fri 5:00 PM CDT (22:00 UTC)'],
      ['2026-10-30T23:00:00Z', '2026-11-02T23:00:00.000Z', 'Fri 10/30 6 PM CDT → Sat → Mon 11/2 5:00 PM CST (23:00 UTC, after fall back)'],
      ['2026-10-31T15:00:00Z', '2026-11-02T23:00:00.000Z', 'Sat 10/31 10 AM CDT → Mon 11/2 5:00 PM CST'],
      ['2026-11-01T05:30:00Z', '2026-11-02T23:00:00.000Z', 'Sun 11/1 12:30 AM CDT + 24 real hours = Sun 11:30 PM CST (the extra hour) → Mon 5:00 PM CST'],
      ['2026-11-01T22:30:00Z', '2026-11-02T23:00:00.000Z', 'Sun 11/1 4:30 PM CST → Mon 4:30 PM → Mon 5:00 PM CST'],
      ['2027-03-11T16:00:00Z', '2027-03-12T23:00:00.000Z', 'Thu 3/11/2027 10 AM CST → Fri 5:00 PM CST (23:00 UTC)'],
      ['2027-03-13T00:00:00Z', '2027-03-15T22:00:00.000Z', 'Fri 3/12/2027 6 PM CST → Mon 3/15 5:00 PM CDT (22:00 UTC, after spring forward)'],
      ['2027-03-14T07:30:00Z', '2027-03-15T22:00:00.000Z', 'Sun 3/14/2027 1:30 AM CST + 24 real hours = Mon 2:30 AM CDT → Mon 5:00 PM CDT'],
      ['2027-03-14T21:30:00Z', '2027-03-15T22:00:00.000Z', 'Sun 3/14/2027 4:30 PM CDT → Mon 4:30 PM → Mon 5:00 PM CDT'],
      ['2027-03-15T22:30:00Z', '2027-03-17T22:00:00.000Z', 'Mon 3/15/2027 5:30 PM CDT → Tue 5:30 PM → Wed 5:00 PM CDT'],
    ];
    dst.forEach(([b, want, m]) => { const got = LH.autoUntil(Z(b)); ok(got === want, m, got); });

    console.log('A3. which holds, re-timing, cancel, pause');
    const MON10 = Z('2026-12-07T16:00:00Z'), TUE5 = Z('2026-12-08T23:00:00Z');
    /* a hold stored before this release: until = Mon 5 PM (the old rule) */
    const old = { id: 'L-old', name: 'Old hold', createdAt: iso(MON10), hold: estH(MON10) };
    /* BEFORE→AFTER: AUTOASG (the lead estimator's hold released 24 h after, at 5 PM) → NOAUTO2 (leadsadm.js estHold = a ⭐ suggestion only,
       autoOk false: the clock never releases a hold) + PMTEXTONLY rule C (_lib/roleassign.js: nobody has it at 48 h → the Lead Estimator
       ROLE, section C below). The pure autoUntil / autoLabel math above stays (the page's pick-up clock still reads it). */
    ok(old.hold.until === '' && !old.hold.autoEst && !LA.autoOk(old.hold) && !isFinite(LH.dueAt(old)), 'NOAUTO2: the lead estimator hold is a ⭐ suggestion — no until, not autoEst, autoOk false, never due', { hold: old.hold, due: iso(LH.dueAt(old)) });
    ok(!LH.isDue(old, Z('2026-12-07T23:05:00Z')) && !LH.isDue(old, TUE5) && !LH.isDue(old, TUE5 + 400 * 864e5), 'isDue: never (not at the old Mon 5:05 PM, not at Tue 5:00 PM, not a year later)');
    const stored = { id: 'L-st', createdAt: iso(MON10), hold: { state: 'held', autoEst: true, field: 'estimator', name: 'Eddie Est', email: EM.est, k: 'bid', until: '2026-12-07T23:00:00.000Z', at: iso(MON10) } };
    ok(!LA.autoOk(stored.hold), 'an autoEst hold stored before NOAUTO2: autoOk false too — the server never releases it (releaseHolds filters on autoOk)', stored.hold);
    const fresh = { id: 'L-new', createdAt: iso(MON10) }; fresh.hold = estH(MON10, LH.autoDue(fresh, MON10));
    ok(fresh.hold.until === '' && !LA.autoOk(fresh.hold), 'a new lead-estimator suggestion stores no auto-assign time', fresh.hold);
    const inbox = { id: 'LI-x', receivedAt: iso(MON10) }; inbox.hold = estH(MON10 + 5 * 60e3, LH.autoDue(inbox, MON10 + 5 * 60e3));
    ok(!isFinite(LH.dueAt(inbox)), 'a Lead Inbox item\'s suggestion: never due by the clock', iso(LH.dueAt(inbox)));
    /* a lead that came in days ago and is only held now: never earlier than the old same-day 5 PM */
    const WED10 = Z('2026-12-09T16:00:00Z'), lateL = { id: 'L-late', createdAt: '2026-12-01T16:00:00Z', hold: estH(WED10) };
    ok(!isFinite(LH.dueAt(lateL)) && !LH.isDue(lateL, WED10 + 30 * 864e5), 'an old lead held only now (Wed 10 AM): never due by the clock (NOAUTO2)', iso(LH.dueAt(lateL)));
    /* only the lead-estimator hold runs on the clock */
    const sug = { id: 'L-sug', createdAt: iso(MON10), hold: LA.suggestion({ field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM', k: 'roofing' }, MON10, 'roofing') };
    ok(!LH.isDue(sug, MON10 + 400 * 864e5) && !isFinite(LH.dueAt(sug)), 'a PM / office suggestion is never assigned by the clock (LEADSADM unchanged)');
    const est2 = { id: 'L-sug2', createdAt: iso(MON10), hold: LA.suggestion({ field: 'estimator', name: 'Eddie Est', email: EM.est, label: 'Estimator', k: 'bid' }, MON10, 'spread') };
    ok(!LH.isDue(est2, MON10 + 400 * 864e5), 'an estimator SUGGESTION (not the lead-estimator hold) is never assigned by the clock either');
    /* any manual assignment cancels it */
    const man = Object.assign({}, old, { estimator: 'Pat Miller', estimatorEmail: EM.pat, assignedBy: 'Ann Owner' });
    ok(!LH.isHeld(man) && !LH.isDue(man, TUE5 + H), 'a person assigned it (any field) → no longer held, never due');
    ['pm', 'apm'].forEach(f => ok(!LH.isDue(Object.assign({}, old, { [f]: 'Pat Miller' }), TUE5 + H), 'assigned as ' + f + ' → cancelled'));
    const itm = { id: 'LI-m', receivedAt: iso(MON10), hold: estH(MON10) }, crmCopy = { id: 'LEADIN-m', inboxId: 'LI-m', estimator: 'Pat Miller', hold: itm.hold };
    const dm = LH.dueItems([itm], [crmCopy], TUE5 + H);
    ok(!dm.assign.length && dm.drop.length === 1 && dm.drop[0].why === 'changed in the CRM', 'the server: an item whose CRM copy a person assigned is let go, not assigned', dm);
    const dm2 = LH.dueItems([Object.assign({}, itm, { pm: 'Pat Miller' })], [], TUE5 + H);
    ok(!dm2.assign.length && dm2.drop.length === 1, 'the server: an item assigned on the Lead Inbox is let go', dm2);
    /* the office's 👤 Give to… waiting for an admin pauses it */
    const gw = Object.assign({}, old, { estGive: { name: 'Pat Miller', email: EM.pat, by: 'Olive Office', at: iso(MON10 + H) } });
    ok(LH.giveWait(gw) && !LH.isDue(gw, TUE5 + H), 'an office "Give to…" waiting for an admin: the auto-assign waits');
    const dg = LH.dueItems([itm], [{ id: 'LEADIN-m', inboxId: 'LI-m', hold: itm.hold, estGive: gw.estGive }], TUE5 + H);
    ok(!dg.assign.length && !dg.drop.length, 'the server: paused (not assigned, not let go) while the office pick waits', dg);
    ok(LH.dueItems([itm], [{ id: 'LEADIN-m', inboxId: 'LI-m', hold: itm.hold }], TUE5 + H).assign.length === 0, 'denied (estGive gone) → still nothing by the clock (NOAUTO2; rule C takes it at 48 h)');
    ok(LH.dueItems([itm], [], TUE5 - 60e3).assign.length === 0 && LH.dueItems([itm], [], TUE5).assign.length === 0 && LH.dueItems([itm], [], TUE5 + 30 * 864e5).assign.length === 0, 'the server: dueItems never returns a suggestion (Tue 4:59 PM, 5:00 PM, a month later)');
  }

  console.log('B. 🙋 Pick up never opens before the auto-assign');
  {
    const P = (born, hold) => { const l = { id: 'L', createdAt: iso(born) }; if (hold) l.hold = estH(born, LH.autoDue(l, born)); return l; };
    const MON10 = Z('2026-12-07T16:00:00Z');
    let l = P(MON10, true);
    ok(LH.pickAt(l, ps48(MON10)) === Z('2026-12-09T16:00:00Z'), 'Mon 10 AM with the lead estimator suggested: auto Tue 5 PM, pick-up stays Wed 10 AM (48 h)', iso(LH.pickAt(l, ps48(MON10))));
    const THU6 = Z('2026-12-11T00:00:00Z'); l = P(THU6, true);
    ok(ps48(THU6) === Z('2026-12-14T23:00:00Z') && LH.pickAt(l, ps48(THU6)) === Z('2026-12-15T00:00:00Z'), 'Thu 6 PM, suggested: the 48-hour clock says Mon 5 PM → pick-up Mon 6 PM (an hour after it)', iso(LH.pickAt(l, ps48(THU6))));
    l = P(THU6, false);
    ok(LH.pickAt(l, ps48(THU6)) === Z('2026-12-14T23:00:00Z'), 'Thu 6 PM, nobody suggested: pick-up Mon 5 PM (the same time at most)', iso(LH.pickAt(l, ps48(THU6))));
    const SAT10 = Z('2026-12-12T16:00:00Z');
    ok(ps48(SAT10) === Z('2026-12-14T16:00:00Z'), 'Sat 10 AM: the 48-hour clock alone would open pick-up Mon 10 AM …', iso(ps48(SAT10)));
    ok(LH.pickAt(P(SAT10, false), ps48(SAT10)) === Z('2026-12-14T23:00:00Z') && LH.pickAt(P(SAT10, true), ps48(SAT10)) === Z('2026-12-15T00:00:00Z'), '… now Mon 5 PM (nobody suggested) / Mon 6 PM (suggested): never before the auto-assign');
    let bad = [];
    for (let b = Z('2026-12-04T06:00:00Z'); b < Z('2026-12-21T06:00:00Z'); b += 17 * 60e3) {
      const s = P(b, true), n = P(b, false), a = LH.dueAt(s), base = ps48(b);
      if (!(LH.pickAt(s, base) > Date.parse(LH.autoUntil(b)))) bad.push(['sug', iso(b)]);   /* BEFORE→AFTER: was "> dueAt" — a suggestion has no due time any more (NOAUTO2) */
      if (!(LH.pickAt(n, base) >= Date.parse(LH.autoUntil(b)))) bad.push(['none', iso(b)]);
      if (LH.pickAt(n, base) < base || LH.pickAt(s, base) < base) bad.push(['earlier than 48h', iso(b)]);
    }
    ok(!bad.length, 'two weeks of arrival times every 17 minutes: suggested → pick-up after the 24 h mark; nobody → never before it; never earlier than PORTALSTAGE\'s own 48 h', bad.slice(0, 5));
  }

  console.log('C. the server sweep (bid-alerts → bid-inbox releaseHolds)');
  {
    KV.clear(); SMS.length = 0; MAIL.length = 0; ESTR._reset && ESTR._reset();
    setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []);
    setKv('gc_team_settings', { leadRoles: { roofingMgr: { email: EM.pat, name: 'Pat Miller' } } });
    T = Z('2026-12-07T16:00:00Z');   /* Mon 10 AM */
    await add(bid('LI-a1')); await add(bid('LI-a3')); await add(bid('LI-a4'));
    /* BEFORE→AFTER: the hold released to the lead estimator Tue 5:00 PM (24 h, then 5 PM) → NOAUTO2: nothing by the clock; PMTEXTONLY
       rule C (_lib/roleassign.js, run by the same 10-minute releaseHolds): nobody has it 48 h after it came in → the Lead Estimator ROLE
       (here Eddie, the Estimator) + ONE text; a person's assignment or an office pick waiting for an admin → no rule */
    const a1 = item('LI-a1');
    ok(a1 && !a1.estimator && !a1.pm && a1.hold && a1.hold.state === 'held' && a1.hold.name === 'Eddie Est' && !LA.autoOk(a1.hold) && !a1.hold.until, 'Mon 10 AM bid → unassigned, the lead estimator ⭐ suggested (no auto-assign time)', a1 && a1.hold);
    ok(/48 h/.test(a1.hold.why) && !/24 h after it came in|5 PM that work day/.test(a1.hold.why), 'its reason says the 48-hour rule (not the retired 24 h / 5 PM)', a1.hold.why);
    T = Z('2026-12-08T00:00:00Z');   /* Mon 6 PM */
    await add(bid('LI-a2'));
    ok(item('LI-a2').hold && !item('LI-a2').hold.until && !item('LI-a2').estimator, 'Mon 6 PM bid → suggested, unassigned', item('LI-a2').hold);
    /* a hold stored by the old rule (autoEst, until Mon 5 PM) */
    { const l = getKv('gc_lead_inbox'); l.push(bid('LI-a5', { receivedAt: '2026-12-07T16:00:00.000Z', hold: { state: 'held', autoEst: true, field: 'estimator', name: 'Eddie Est', email: EM.est, label: 'Senior Estimator', k: 'bid', until: '2026-12-07T23:00:00.000Z', at: '2026-12-07T16:00:00.000Z' } })); setKv('gc_lead_inbox', l); }
    /* owner 12/19: a RESIDENTIAL website lead that came in at the same time — rule C never takes it */
    { const l = getKv('gc_lead_inbox'); l.push({ id: 'LI-ar', title: 'Roof leak at 4 Elm', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', leadKind: 'Residential', status: 'imported', receivedAt: '2026-12-07T16:00:00.000Z', contact: { name: 'Res Sample', phone: '(901) 555-0177' } }); setKv('gc_lead_inbox', l); }
    SMS.length = 0;
    const crm = [{ id: 'LEADIN-a3', inboxId: 'LI-a3', name: 'a3', estimator: 'Pat Miller', estimatorEmail: EM.pat, assignedBy: 'Ann Owner', hold: item('LI-a3').hold },
      { id: 'LEADIN-a4', inboxId: 'LI-a4', name: 'a4', hold: item('LI-a4').hold, estGive: { name: 'Pat Miller', email: EM.pat, by: 'Olive Office', at: iso(T) } }];
    let r = null;
    for (const at of ['2026-12-07T23:05:00Z', '2026-12-08T22:55:00Z', '2026-12-08T23:01:00Z', '2026-12-09T15:55:00Z']) {   /* Mon 5:05 PM (the old time), Tue 4:55 / 5:01 PM (AUTOASG's time), Wed 9:55 AM (47 h 55) */
      T = Z(at); r = await BI._lib.releaseHolds(crm);
      ok(!(r.assigned || []).length && !obj(r.roleRules).assigned && ['LI-a1', 'LI-a2', 'LI-a4', 'LI-a5'].every(id => !item(id).estimator) && !toPh(EST).length, iso(T) + ': nothing assigned by the clock, no text (the old-rule hold too)', { r, sms: SMS.map(x => x.Body) });
    }
    T = Z('2026-12-09T16:01:00Z');   /* Wed 10:01 AM — 48 h after Mon 10 AM */
    r = await BI._lib.releaseHolds(crm);
    const ids = (obj(r.roleRules).ids || []).map(x => x.id).sort();
    ok(JSON.stringify(ids) === JSON.stringify(['LI-a1', 'LI-a5']) && (r.roleRules.ids || []).every(x => x.rule === 'est'), 'Wed 10:01 AM (48 h): rule C gives the Mon 10 AM bid and the old-rule one to the Lead Estimator', r.roleRules);
    ok(!item('LI-ar').estimator && !item('LI-ar').pm && !obj(item('LI-ar').roleRule).rule && !toPh(EST).some(x => /Res Sample/.test(x.Body)), 'Wed 10:01 AM (48 h): the residential website lead from Mon 10 AM is NOT given to the Lead Estimator, no text (owner 12/19: commercial only)', item('LI-ar'));
    ok(item('LI-a1').estimator === 'Eddie Est' && !item('LI-a1').pm && obj(item('LI-a1').roleRule).rule === 'est', 'the item: estimator Eddie Est (rule C, logged on the lead)', item('LI-a1'));
    ok(item('LI-a3').estimator === 'Pat Miller', 'the bid an admin gave to Pat in the CRM: stays Pat\'s', item('LI-a3'));
    ok(!item('LI-a4').estimator, 'the bid the office asked to give: no rule while it waits for an admin', item('LI-a4'));
    ok(!item('LI-a2').estimator, 'the Mon 6 PM bid: not yet (48 h = Wed 6 PM)', item('LI-a2'));
    ok(toPh(EST).length === 2 && toPh(EST).every(x => /^GrayCo: Nobody assigned this lead in 48 h — it's yours: Clinic interior renovation LI-a[15] /.test(x.Body)), 'the Lead Estimator gets ONE text per lead (not for the cancelled / waiting ones)', toPh(EST).map(x => x.Body));
    T = Z('2026-12-09T16:11:00Z'); r = await BI._lib.releaseHolds(crm);
    ok(toPh(EST).length === 2, 'the next run: no second text', toPh(EST).map(x => x.Body));
    T = Z('2026-12-09T16:21:00Z');
    r = await BI._lib.releaseHolds([crm[0], { id: 'LEADIN-a4', inboxId: 'LI-a4', name: 'a4', hold: item('LI-a4').hold, estGiveLog: [{ state: 'denied' }] }]);
    ok(item('LI-a4').estimator === 'Eddie Est', 'the admin denied the office pick (past 48 h) → the next 10-minute run gives it to the Lead Estimator', r.roleRules);
    T = Z('2026-12-09T23:55:00Z'); r = await BI._lib.releaseHolds([]);
    ok(!item('LI-a2').estimator, 'Wed 5:55 PM: the Mon 6 PM bid still waits');
    T = Z('2026-12-10T00:01:00Z'); r = await BI._lib.releaseHolds([]);
    ok(item('LI-a2').estimator === 'Eddie Est', 'Wed 6:01 PM (48 h): the Mon 6 PM bid goes to the Lead Estimator', r.roleRules);
    /* a CRM-only lead (no inbox item): the clock never sends a notice for its suggestion */
    const only = { id: 'L-crm1', name: 'Warehouse reroof', leadKind: 'Commercial', createdAt: '2026-12-09T16:00:00.000Z' }; only.hold = estH(Z('2026-12-09T16:00:00Z'), LH.autoDue(only, Z('2026-12-09T16:00:00Z')));
    T = Z('2026-12-09T23:05:00Z'); r = await BI._lib.releaseHolds([only]);
    ok(!r.crmOnly, 'a CRM-only lead in Wed 10 AM: nothing at Wed 5:05 PM', r);
    T = Z('2026-12-10T23:05:00Z'); r = await BI._lib.releaseHolds([only]);
    ok(!r.crmOnly, '… nor Thu 5:05 PM (BEFORE→AFTER: AUTOASG sent its notice then; NOAUTO2 never)', r);
    ok(SMS.every(x => STAFF_PH.some(p => String(x.To).replace(/\D/g, '').endsWith(p))) && !MAIL.some(m => [].concat(m.to || []).some(a => !/@grayco-cs\.com$/i.test(String(a)))), 'nothing to a customer: every text / e-mail went to staff', SMS.map(x => x.To.slice(-4)));
  }

  console.log('D. the CRM page');
  {
    const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
    const mm = /\/\* LEADHOLD-CORE-BEGIN \*\/\n([\s\S]*?)\/\* LEADHOLD-CORE-END \*\//.exec(html);
    const box = { window: {}, Intl, Date, console }; box.window.window = box.window; vm.createContext(box);
    vm.runInContext('(function(){' + (mm ? mm[1] : '') + '}).call(window)', box);
    const PG = box.window._gcLeadHoldCore;
    const samples = ['2026-12-07T16:00:00Z', '2026-12-08T00:00:00Z', '2026-12-12T16:00:00Z', '2027-03-13T00:00:00Z', '2026-10-31T15:00:00Z'];
    ok(!!PG && samples.every(b => PG.autoUntil(Z(b)) === LH.autoUntil(Z(b))), 'the page\'s copy of lead-hold.js answers the same (autoUntil)');
    const o2 = { id: 'L', createdAt: '2026-12-07T16:00:00Z', hold: estH(Z('2026-12-07T16:00:00Z')) };
    ok(!!PG && Object.is(PG.dueAt(o2), LH.dueAt(o2)) && PG.isDue(o2, Z('2026-12-07T23:30:00Z')) === false && PG.pickAt(o2, 0) === LH.pickAt(o2, 0), 'the page: dueAt / isDue / pickAt the same (its routing pass never releases at the old 5 PM)');
    const lib = fs.readFileSync(path.join(SRC, '_lib/leadsadm.js'), 'utf8').replace(/\n+$/, '');
    ok(html.indexOf('/* ── leadsadm.js (begin) ── */\n' + lib + '\n/* ── leadsadm.js (end) ── */') >= 0, 'the page carries _lib/leadsadm.js word for word');
    ok(html.split('/* __GC_PATCH_AUTOASG__ */').length === 2, 'one AUTOASG marker');
    ok(/function seOpenAt\(l\)\{ var b0 = seOpenAt0\(l\), C = W\._gcLeadHoldCore;[^\n]*C\.pickAt\(l, b0\)/.test(html) && /function seOpenAt0\(l\)\{\n  var b = born\(l\)/.test(html), 'PORTALSTAGE\'s pick-up clock goes through pickAt');
    /* BEFORE→AFTER (NOAUTO2 item 6): the lead form put a lead-estimator clock (autoDue) on a commercial lead → no clock at all */
    ok(!/W\._gcLeadHoldCore\.autoDue \? W\._gcLeadHoldCore\.autoDue\(z, Date\.now\(\)\)/.test(html), 'the lead form puts no lead-estimator clock on a commercial lead (NOAUTO2)');
    ok(!/theirs at 5 PM unless/.test(html), 'no "theirs at 5 PM" left on the page');
    /* the chip: run the LEADSADM block with a stub hub */
    const blk = /<script id="gc-patch-leadsadm">([\s\S]*?)<\/script>/.exec(html);
    const FIX = Z('2026-12-07T18:00:00Z');
    class FD extends Date { constructor(...a){ if (a.length) super(...a); else super(FIX); } static now(){ return FIX; } }
    const W = { _gcLeadHoldCore: PG, _gcLeadHold: { chip: () => '', drawer: () => '', approvals: () => [] }, setTimeout: () => 0 };
    W.window = W; const b2 = { window: W, Intl, Date: FD, console: { log(){}, warn(){} } }; vm.createContext(b2);
    vm.runInContext('(function(){ var window = this; ' + (blk ? blk[1] : '') + '}).call(window)', b2);
    const L1 = { id: 'L1', name: 'Clinic', createdAt: '2026-12-07T16:00:00.000Z' }; L1.hold = W._gcLeadsAdm.estHold({ name: 'Eddie Est', email: EM.est, label: 'Senior Estimator' }, Z(L1.createdAt), 'commercial bid', PG.autoDue(L1, Z(L1.createdAt)));
    const chip = W._gcLeadHold.chip(L1);
    /* BEFORE→AFTER (NOAUTO2): "⏳ Auto-assigns to Eddie Est Tue 5:00 PM" → "⭐ Suggested: Eddie Est" — a person assigns it */
    ok(/⭐ Suggested: Eddie Est/.test(chip) && !/Auto-assigns/.test(chip), 'the chip on the lead: "⭐ Suggested: Eddie Est" (no auto-assign time)', chip);
    const dr = W._gcLeadHold.drawer(L1);
    ok(/Suggested: <b>Eddie Est<\/b>/.test(dr) && /not assigned<\/b>: an Owner \(or the office\) assigns it/.test(dr) && !/Auto-assigns/.test(dr), 'the panel says the same: suggested, not assigned — a person assigns it', dr.slice(0, 600));
    const chipW = W._gcLeadHold.chip(Object.assign({}, L1, { estGive: { name: 'Pat Miller', by: 'Olive Office' } }));
    ok(/⭐ Suggested: Eddie Est/.test(chipW) && !/Auto-assign/.test(chipW), 'an office pick waiting for an admin: still "⭐ Suggested" (BEFORE→AFTER: "⏸ Auto-assign waits" — nothing auto-assigns now)', chipW);
    const chipS = W._gcLeadHold.chip({ id: 'L2', hold: W._gcLeadsAdm.suggestion({ field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM' }, FIX, 'x') });
    ok(/⭐ Suggested: Pat Miller/.test(chipS) && !/Auto-assigns/.test(chipS), 'a PM suggestion keeps "⭐ Suggested" (never auto-assigned)', chipS);
    ok(W._gcLeadHold.chip(Object.assign({}, L1, { estimator: 'Pat Miller' })) === '', 'assigned → no auto-assign chip');
    /* the patch: idempotent */
    const tmp = path.join(os.tmpdir(), 'autoasg_' + process.pid + '.html'); fs.writeFileSync(tmp, html);
    const out = execFileSync('python3', [path.join(WT, 'tools/patch_AUTOASG.py'), tmp], { encoding: 'utf8' }); fs.unlinkSync(tmp);
    ok(/already patched/.test(out), 'patch_AUTOASG.py on a patched page: "already patched"', out);
    ok(!/navy|\balert\(|\bconfirm\(/i.test(fs.readFileSync(path.join(WT, 'tools/patch_AUTOASG.py'), 'utf8').replace(/notifyAssigned|alerts?Api|bid-alerts/g, '')), 'no navy, alert() or confirm() in the patch');
  }
  console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
