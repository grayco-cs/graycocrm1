/* ============================================================================
   GrayCo — 📱 STAFF TEXTS: one table of every automated staff text, a Text / Bell only / Off switch per kind, and the
   global guard (patch QUIETTEXT).   netlify/functions/_lib/stafftext.js

   Owner 12/11: "We don't need to be texted job is won, we know. Don't over text us." (a PM got "<job> won — no sub picked
   yet for: Scope of work" again and again: the once-memory lived on the job record, which every staff device sweeps and
   saves whole — a device with an older copy of the job did not see the memory and sent again.)

     • KINDS — every automated staff text the CRM sends (docs/STAFF-TEXTS.md is the same list in words). Each kind has a
       mode: 'text' (as before: phone push, else a staff text), 'bell' (only the in-CRM 🔔 list / To-Do, never a text or a
       push) or 'off'. Emergencies / call-outs are fixed on 'text' (safety). Defaults: job won / active / no sub = bell.
     • TEXTDIET (owner 12/16: "I don't want notifications in texts unless it really is [urgent] … it's just part of business"):
       texts only for urgent things; the rest is in the 🔔 bell. Still 'text' by default: emergency, a_approvals (urgent only),
       a_bidreq (P10 due morning only), a_system, a_cust / a_subs / a_missed (someone outside is waiting), a_direct (a customer
       answered an appointment) and a nudge (a person texting a coworker on purpose — its own kind, from its branch). Every other
       kind defaults to 'bell'; URGENT lets the urgent case of a bell kind still text (a FAILED inspection, an emergency lead).
       Saved (admins only) in service-only gc_lead_inbox_kv "gc_staff_texts".
     • bell(): the in-CRM bell — service-only gc_lead_inbox_kv "gc_staff_bell", ONE item per person + key (30 days), so
       many devices / many renders asking for the same notice still leave one item. The CRM reads its own items with the
       🏖 Away state call it already makes (no new timer).
     • guardClaim(): inside smsalert's state claim — the same person + the same message (or the same kind + job key) at most
       once in 24 h; at most CAP automated texts per person per Central day (the rest go to the bell); every suppressed text
       is logged (st.guard.log, the last 200). Emergencies, lead texts and conversation relays (customer / sub texts,
       missed calls, team job messages) are not capped; conversations are not de-duplicated either.
   ========================================================================== */
'use strict';
const KEY = 'gc_staff_texts';   /* TEXTRULES (owner 12/11): owner new-lead texts only when assigned, approvals urgent-only, bid texts P10 due-day only, job notices bell — _lib/textrules.js */
const BELL = 'gc_staff_bell';
const DAY_MS = 864e5;
const CAP = 6;
const BELL_DAYS = 30;
const MODES = ['text', 'email', 'bell', 'off'];   /* step B: + email (one e-mail instead of the text) */
const ALLMODES = ['auto', 'text', 'email', 'bell', 'off'];

/* id, label, group, def (default mode), who, when, often, chatty (worth asking the owner), fixed (always a text) */
const KINDS = [
  { id: 'jobstatus', group: 'Jobs', def: 'bell', label: 'Job won / is active / no sub picked yet', who: "The job's PM", when: 'A job is won or made active and a trade has no sub', often: 'Was: on every device that saw the job (repeats)', chatty: true },
  { id: 'n_job', group: 'Jobs', def: 'bell', label: 'Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials)', who: "The job's PM", when: 'Award / revert / materials on a job', often: 'A few a week per PM', chatty: true, today: 'Bell only (12/11; owner 12/16: texts only for urgent things)' },   /* TEXTRULES 5 */
  { id: 'n_inspection', group: 'Jobs', def: 'bell', since: '12/16', label: 'Inspections (failed / partial, the day before)', who: 'The PM / superintendent', when: 'An inspection result or the day before', often: 'Per inspection', today: 'Bell only; a FAILED inspection still texts (12/16)' },   /* TEXTDIET: URGENT.n_inspection */
  { id: 'n_doc', group: 'Jobs', def: 'bell', since: '12/16', label: 'Job paperwork to-dos (push only, weekdays)', who: "The job's PM", when: 'A document is due', often: 'Push only — never a text' },
  { id: 'a_jobmsg', group: 'Jobs', def: 'bell', since: '12/16', label: 'Team job messages (💬 Job Messages, marketing manager messages)', who: 'The people tagged', when: 'Someone messages them', often: 'Per message', convo: true },
  { id: 'a_assigned', group: 'Leads', def: 'bell', since: '12/16', label: 'A lead / job assigned to you (PM, estimator, pre-bid, signed contract)', who: 'The person assigned', when: 'Assigned', often: 'Per assignment', today: 'Bell only; a customer lead to call still texts (12/16)' },
  { id: 'n_lead', group: 'Leads', def: 'bell', since: '12/16', label: 'Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied)', who: 'The PM / estimator', when: 'A person assigns / decides', often: 'Per lead' },
  { id: 'a_lead', group: 'Leads', def: 'bell', since: '12/16', label: 'Leads (a new customer lead / an emergency texts; office notes, bid invitations and follow-ups 🔔)', who: 'The lead\'s assigned person (an Owner only when it is theirs) + whoever turned it on', when: 'A new lead', often: 'Per lead (7 AM bundle overnight)', chatty: true, uncapped: true, today: 'Bell only; an emergency or a new customer lead still texts (12/16)' },   /* TEXTRULES 1 */
  { id: 'a_bidreq', group: 'Leads', def: 'text', label: 'Bid reminders (a text only the morning a Priority 10 bid is due; every other step 🔔)', who: 'The person assigned on the bid', when: 'The morning a Priority 10 bid is due (7 AM on)', often: 'Once per Priority 10 bid', chatty: true, today: 'Text: P10 bid-due morning only; the rest 🔔 (12/11)' },   /* TEXTRULES 4 */
  { id: 'a_gcinvite', group: 'Leads', def: 'text', label: 'A GC invited us to bid (job, GC, city, due date + the lead\'s link; answered with a priority and a name)', who: 'Admins', when: 'A GC\'s invitation becomes a lead', often: 'Once per job; more than 3 at once = one text', today: 'Text (12/23)' },
  { id: 'a_approvals', group: 'Approvals', def: 'text', label: 'Approvals waiting on you — only urgent ones (marked urgent, emergency, or due within 4 h); tax deadlines', who: 'The approver', when: 'An urgent approval with a time crunch (the rest: 🔔 / ✅ Approvals)', often: 'Rare — once per urgent approval', chatty: true, today: 'Text: urgent only; the rest 🔔 (12/11)' },   /* TEXTRULES 3 */
  { id: 'n_approval', group: 'Approvals', def: 'bell', since: '12/16', label: 'Approval notices (sent back to you, price changes)', who: 'The person', when: 'An approval is sent back / a price changes', often: 'Per approval' },
  { id: 'a_cust', group: 'Conversations', def: 'text', label: 'Customer texts to the GrayCo number', who: 'Per the 📱 Text alerts card', when: 'A customer texts', often: 'Per text', convo: true },
  { id: 'a_subs', group: 'Conversations', def: 'text', label: 'Sub texts', who: 'Per the 📱 Text alerts card', when: 'A sub texts', often: 'Per text', convo: true },
  { id: 'a_missed', group: 'Conversations', def: 'text', label: 'Missed calls (screened callers)', who: 'Per the 📱 Text alerts card', when: 'A missed call', often: 'Per call', convo: true },
  { id: 'a_direct', group: 'Conversations', def: 'text', label: 'A customer answered an appointment text (to the person coming / the PM)', who: 'The person coming, else the PM', when: 'A customer answers an appointment text', often: 'Per answer', today: 'Text — a customer is waiting (12/16)' },
  { id: 'n_problem', group: 'Office & admin', def: 'bell', since: '12/16', label: 'Problem reports (fixed / answered)', who: 'The person who reported it', when: 'An admin answers', often: 'Rare' },
  { id: 'n_info', group: 'Office & admin', def: 'bell', since: '12/16', label: 'Info notices (other CRM screens)', who: 'The person named', when: 'Varies', often: 'Rare' },
  { id: 'a_owner', group: 'Office & admin', def: 'bell', since: '12/16', label: 'Owner updates (stuck items, the Friday update)', who: 'Owners', when: 'Daily stuck check / Friday', often: 'Once a day at most', uncapped: true },
  { id: 'a_system', group: 'Office & admin', def: 'text', label: 'Admin / system alerts (backup / health failures, executive notes, problem reports)', who: 'Admins', when: 'Something failed', often: 'Rare' },
  { id: 'a_other', group: 'Office & admin', def: 'bell', since: '12/16', label: 'Other automated staff texts', who: 'Varies', when: 'Varies', often: 'Rare' },
  { id: 'emergency', group: 'Safety', def: 'text', label: 'Emergencies and call-outs (water / fire / storm, sick / late)', who: 'On call, admins, the PM', when: 'At once, any hour', often: 'Rare', fixed: true }
];
/* step B: each staff text's bucket + recommendation (docs/MESSAGES.md) and whether the staff daily digest may fold it in */
const BUCKET = {
  jobstatus: ['useful', 'Bell only — the PM knows the job is won; one bell per job.', 1],
  n_job: ['useful', 'Bell only (owner 12/11; 12/16 texts only for urgent things).', 1],
  n_inspection: ['useful', 'Bell only; a FAILED inspection still texts (the job is stopped until it is fixed and re-inspected).', 0],
  n_doc: ['useful', 'Bell only (12/16).', 1],
  a_jobmsg: ['useful', 'Bell only (12/16) — 💬 Job Messages; a person who needs someone now sends a nudge.', 0],
  a_assigned: ['useful', 'Bell only (12/16) — one 🔔 per assignment; a lead given to you with the customer\'s number to call still texts.', 0],
  n_lead: ['useful', 'Bell only (12/16).', 0],
  a_lead: ['useful', 'Bell only (12/16); an emergency or a new customer lead (a customer waiting on a call) still texts.', 0],
  a_bidreq: ['useful', 'A text only the morning a Priority 10 bid is due (owner 12/11); every other bid reminder 🔔.', 1],
  a_gcinvite: ['useful', 'Keep — answer with a priority and a name.', 0],
  a_approvals: ['useful', 'Urgent with a time crunch only (owner 12/11); everything else 🔔 / ✅ Approvals.', 1],
  n_approval: ['useful', 'Bell only (12/16).', 0],
  a_cust: ['useful', 'Keep — a customer is waiting.', 0],
  a_subs: ['useful', 'Keep — a sub is waiting.', 0],
  a_missed: ['useful', 'Keep — call back.', 0],
  a_direct: ['useful', 'Keep — a customer answered an appointment and is waiting.', 0],
  n_problem: ['useful', 'Bell only.', 1],
  n_info: ['useful', 'Bell only.', 1],
  a_owner: ['useful', 'Bell only (12/16).', 0],
  a_system: ['useful', 'Keep — a backup / health check failed.', 1],
  a_other: ['useful', 'Bell only.', 1],
  emergency: ['required', 'Required — locked.', 0]
};
/* NUDGETEXT (owner 12/16: "when I nudge someone … I want those alerts to be texts"; "no nudge at night, wait till next morning for
   employees"; "only admin can nudge"): 📌 Follow up — an admin's typed note to a PM / APM / superintendent / estimator (never to an
   admin: the To-Do only). Fixed on Text (the person cannot switch it to Bell / Off), never in the digest, no daily cap and no 24 h
   de-dupe (a person typed it); the employee quiet hours still hold it to 7 AM (smsalert.nudgeText → staffDirect). Kept in its own
   lines so the defaults above can change without touching it. */
KINDS.push({ id: 'nudge', group: 'Jobs', def: 'text', label: '📌 Follow-ups from an admin (the note they typed)', who: 'The PM / APM / superintendent / estimator followed up (never an admin)', when: 'An admin taps 📌 Follow up on a lead or job', often: 'By hand — rare', fixed: true });
BUCKET.nudge = ['required', 'Required — an admin typed it. Held in the employee quiet hours (sent 7 AM).', 0];
KINDS.forEach(k => { const b = BUCKET[k.id] || ['useful', '', 0]; k.bucket = b[0]; k.rec = b[1]; k.digest = !!b[2]; k.aud = 'employee'; if (k.fixed) k.why = 'Safety — an emergency or a call-out must reach people at once, any hour.'; });
const BY = {}; KINDS.forEach(k => { BY[k.id] = k; });
BY.nudge.why = 'An admin typed it by hand — always a text (held to 7 AM in the employee quiet hours).';   /* NUDGETEXT */
const CAT = require('./msgcatalog.js');
/* every row (employee texts + the rest), one id space */
const ROWS = KINDS.map(k => ({ id: k.id, aud: 'employee', group: 'Texts — ' + k.group, label: k.label, ch: 'Text (push first)', trigger: k.when, often: k.often, approves: 'Nobody (automatic)', today: k.today || (k.def === 'bell' ? 'Bell only (since ' + (k.since || '12/11') + ')' : 'Text'),
  modes: k.fixed ? [] : MODES, def: k.fixed ? 'text' : k.def, bucket: k.bucket, rec: k.rec, why: k.why || '', wired: 'yes', locked: !!k.fixed, digest: k.digest, chatty: !!k.chatty }))
  .concat(CAT.EMPLOYEE, CAT.SUB, CAT.CUST).map(r => Object.assign({ locked: r.bucket === 'required' }, r));
const ROW = {}; ROWS.forEach(r => { ROW[r.id] = r; });
const SUBK = {}; CAT.SUB.forEach(r => { if (r.sk) SUBK[r.sk] = r.id; if (r.sk2) SUBK[r.sk2] = r.id; });
const CUSTK = {}; CAT.CUST.forEach(r => { (r.ck || []).forEach(k => { CUSTK[k] = r.id; }); });
const CAPS = { employee: CAP, sub: 2, customerDay: 1, customerWeek: 3 };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }

/* ── which kind a notice is ── */
const JOBSTATUS_RX = /(\bwon\b|\bis active\b|\bis approved\b)\s*[—–-]\s*no sub (picked|selected)|no sub (picked|selected) yet|^.{1,90}\s(won|is active)\s*$/i;
/* a window._gcNotify call (appr-away op notify): { kind, title, body } */
function classifyNotice(o){
  o = o || {}; const k = low(o.kind), t = s(o.title) + ' ' + s(o.body);
  if (/^(callout|call-out|emergency)$/.test(k)) return 'emergency';
  if (k === 'nudge') return 'nudge';   /* NUDGETEXT: 📌 Follow up */
  if (k === 'jobstatus' || JOBSTATUS_RX.test(s(o.title)) || /no sub (picked|selected)/i.test(t)) return 'jobstatus';
  return ({ job: 'n_job', approval: 'n_approval', lead: 'n_lead', assign: 'n_lead', doc: 'n_doc', info: 'n_info', inspection: 'n_inspection', problem: 'n_problem' })[k] || 'n_info';
}
/* a smsalert.notify() call: { type, thread, text, emergency, stKind } */
function kindOfAlert(o){
  o = o || {};
  if (o.emergency) return 'emergency';
  if (s(o.stKind) && BY[s(o.stKind)]) return s(o.stKind);
  if (isNudge(o)) return BY.nudge ? 'nudge' : 'a_other';   /* TEXTDIET: a nudge always texts (urgentOf) */
  if (/no sub (picked|selected)/i.test(s(o.text))) return 'jobstatus';
  const ty = s(o.type), th = s(o.thread);
  const m = /^notice:(.+)$/.exec(th); if (m && ty === 'system') return classifyNotice({ kind: m[1], title: o.text });
  return ({ lead: 'a_lead', assigned: 'a_assigned', cust: 'a_cust', subs: 'a_subs', missed: 'a_missed', approvals: 'a_approvals', system: 'a_system', jobmsg: 'a_jobmsg', bidreq: 'a_bidreq', stuck: 'a_owner', friday: 'a_owner', welcome: 'a_direct' })[ty] || 'a_other';
}

/* ── settings ── */
function capN(v, d, lo, hi){ const n = parseInt(v, 10); return isFinite(n) && n >= lo && n <= hi ? n : d; }
/* TEXTRULES (owner 12/11): new defaults. A save before them stored every row's mode (the old defaults too), so a stored value that is
   just the OLD default of a row whose default changed is read as "not chosen" → the new default. A save from now on stores dv. */
const DEFV = 3, REDEF = { n_job: { was: 'text', v: 2 } };
/* TEXTDIET (owner 12/16): these moved from 'text' to 'bell' — a stored 'text' saved before (dv < 3) was the old default, not a choice */
['n_inspection', 'n_doc', 'a_jobmsg', 'a_assigned', 'n_lead', 'a_lead', 'n_approval', 'n_problem', 'n_info', 'a_owner', 'a_other'].forEach(id => { REDEF[id] = { was: 'text', v: 3 }; });
function clean(v){
  v = obj(v); const m = obj(v.modes), out = {}, ci = obj(v.caps), di = obj(v.digest), dv = +v.dv || 1, ch0 = v.chosen && typeof v.chosen === 'object' ? v.chosen : null, chosen = {};
  ROWS.forEach(r => { if (r.locked || !r.modes.length) { out[r.id] = r.def; return; } let x = low(m[r.id]); const rd = REDEF[r.id]; if (rd && dv < rd.v && x === rd.was) x = ''; out[r.id] = r.modes.indexOf(x) >= 0 ? x : r.def;
    /* TEXTDIET: chosen = an admin picked this row (then URGENT never overrides it). A save from now on lists them; an older save:
       a stored mode that is not the default it was saved under */
    if (x && r.modes.indexOf(x) >= 0 && (ch0 ? !!ch0[r.id] : x !== (rd && dv < rd.v ? rd.was : r.def))) chosen[r.id] = true; });
  const caps = { employee: capN(ci.employee != null ? ci.employee : v.cap, CAPS.employee, 1, 50), sub: capN(ci.sub, CAPS.sub, 1, 20), customerDay: capN(ci.customerDay, CAPS.customerDay, 1, 10), customerWeek: capN(ci.customerWeek, CAPS.customerWeek, 1, 30) };
  const digest = { on: di.on === true, channel: low(di.channel) === 'email' ? 'email' : 'text', hour: capN(di.hour, 16, 7, 17) };
  return { modes: out, chosen, caps, cap: caps.employee, digest, at: s(v.at), by: s(v.by), dv: DEFV };
}
function modeOf(set, id){ const r = ROW[id] || ROW.a_other; if (r.locked || !r.modes.length) return r.def; return clean(set).modes[r.id] || r.def; }
/* TEXTDIET: the urgent case of a kind that is on 🔔 bell still texts. ev = the notify() / staffDirect() / notice call ({ title, text,
   body, kind, emergency, type, stKind, ctx }). 'off', 'email' and an admin's 'text' are never changed. A nudge (a person texting a
   coworker on purpose) always texts. */
function evText(ev){ return s(ev.title) + ' ' + s(ev.text) + ' ' + s(ev.body); }
function isNudge(ev){ ev = ev || {}; return ev.nudge === true || [ev.type, ev.stKind, ev.kind, ev.ctx && ev.ctx.type].some(x => low(x) === 'nudge'); }
const PHONE_RX = /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const URGENT = {
  /* a FAILED inspection stops the job until it is fixed and re-inspected — the PM must act today; "partly passed" and "you meet the
     inspector" reminders are planned work → 🔔 */
  n_inspection: ev => /\binspection failed\b|\bfailed inspection\b/i.test(evText(ev)),
  /* a lead: an emergency, or a customer waiting on a call — a brand-new customer lead (not a bid invitation) or one in the text-reply
     lead flow (GOOD / BAD / YES, sent to a PM: ev.lsa with the customer's phone). Lead chatter (office notes, bid invitations,
     follow-ups without a customer to call) → 🔔 */
  /* a lead given to you to call (the customer's number is in the text) or an emergency; a signed contract, a bid invitation, a job
     link → 🔔 */
  a_assigned: ev => !!ev.emergency || /^(lead|lsa):[^:]+:pm:/.test(s(ev.thread)) || PHONE_RX.test(evText(ev)),   /* lead:<id>:pm:<e-mail> = a lead sent to a PM to call */
  a_lead: ev => !!ev.emergency || low(ev.kind) === 'emerg' || (!!ev.newLead && low(ev.kind) !== 'bids') || !!(ev.lsa && typeof ev.lsa === 'object' && s(ev.lsa.phone))
};
function urgentOf(id, ev){ ev = ev || {}; if (isNudge(ev)) return true; const f = URGENT[id]; return !!(f && f(ev)); }
function modeFor(set, id, ev){ const c = clean(set), m = modeOf(c, id); return m === 'bell' && !c.chosen[id] && urgentOf(id, ev) ? 'text' : m; }
/* the 📬 sub kind (subnotify) / the customer kind (custreach) → its row id and mode ('' = not in the list: as today) */
function subRow(kind){ return SUBK[s(kind)] || ''; }
function custRow(kind){ return CUSTK[s(kind)] || ''; }
function subMode(set, kind){ const id = subRow(kind); return id ? modeOf(set, id) : 'auto'; }
function custMode(set, kind){ const id = custRow(kind); return id ? modeOf(set, id) : 'auto'; }
function noCap(id){ const r = ROW[id]; return !!(r && (r.locked || r.person)); }
function isLocked(id){ const r = ROW[id]; return !!(r && r.locked); }
function view(set){
  const c = clean(set);
  const rows = ROWS.map(r => ({ id: r.id, aud: r.aud, group: r.group, label: r.label, ch: r.ch, trigger: r.trigger, often: r.often, approves: r.approves, today: r.today, modes: r.locked ? [] : r.modes, def: r.def,
    mode: c.modes[r.id], locked: !!r.locked, why: r.why || '', bucket: r.bucket, rec: r.rec, wired: r.wired, paused: !!r.paused, auto: r.auto || '', chatty: !!r.chatty }));
  /* the step-A shape (kinds = the employee texts) stays for older screens */
  const kinds = KINDS.map(k => ({ id: k.id, group: k.group, label: k.label, who: k.who, when: k.when, often: k.often, def: k.def, mode: c.modes[k.id], fixed: !!k.fixed, chatty: !!k.chatty }));
  return { ok: true, cap: c.caps.employee, caps: c.caps, digest: c.digest, at: c.at, by: c.by, rows, kinds };
}
function L(){ return require('../bid-inbox.js')._lib; }
const _D = { kvGet: k => L().kvGet(k), kvCas: (k, f) => L().kvCas(k, f), now: () => Date.now() };
let CACHE = null;
async function settings(force){
  if (!force && CACHE && _D.now() - CACHE.at < 60e3) return CACHE.v;
  let raw = null; try { raw = await _D.kvGet(KEY); } catch (e) { raw = null; }
  const v = clean(raw); CACHE = { at: _D.now(), v }; return v;
}
async function mode(id){ return modeOf(await settings(), id); }
async function save(body, by){
  const cur = await settings(true), m = Object.assign({}, cur.modes), inm = obj(body && body.modes), chosen = Object.assign({}, cur.chosen);
  Object.keys(inm).forEach(id => { const r = ROW[id]; if (r && !r.locked && r.modes.indexOf(low(inm[id])) >= 0) { m[id] = low(inm[id]); chosen[id] = true; } });   /* TEXTDIET: what the admin picked */   /* a locked (required) kind never changes */
  const caps = Object.assign({}, cur.caps, obj(body && body.caps)); if (body && body.cap != null) caps.employee = body.cap;
  const digest = Object.assign({}, cur.digest, obj(body && body.digest));
  const next = clean({ modes: m, chosen, caps, digest, at: new Date(_D.now()).toISOString(), by: low(by), dv: DEFV });   /* TEXTRULES: an explicit choice from now on is kept */
  await _D.kvCas(KEY, () => next);
  CACHE = { at: _D.now(), v: next };
  return next;
}

/* ── the in-CRM bell: one item per person + key ── */
function normText(t){ return low(t).replace(/^grayco( \(\+\d+ more\))?:\s*/, '').replace(/\s+open:\s+\S+$/, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160); }
/* the key of a notice: the caller's key, else for a job-status notice the job's name (the trade list may change), else kind + text */
function noticeKey(o, kid){
  o = o || {}; if (s(o.key)) return s(o.key).slice(0, 120);
  if (kid === 'jobstatus') { const n = normText(s(o.title).replace(/^grayco:\s*/i, '').replace(/\s+(won|is active|is approved)\b[\s\S]*$/i, '').replace(/\s*[—–-]\s*no sub[\s\S]*$/i, '')); return 'jobstatus:' + n.slice(0, 100); }
  return '';
}
function bellKey(o){ return s(o.key) ? s(o.key).slice(0, 120) : (s(o.kind) || 'x') + '|' + normText(o.title).slice(0, 100); }
function bellMerge(list, emails, o, now){
  const at = new Date(now).toISOString(), key = bellKey(o), cut = now - BELL_DAYS * DAY_MS, added = [];
  let l = arr(list).filter(x => Date.parse(x.at || 0) > cut);
  emails.map(low).filter(Boolean).forEach(e => {
    if (l.some(x => low(x.to) === e && s(x.key) === key)) return;
    const it = { id: 'B' + now.toString(36) + Math.random().toString(36).slice(2, 7), to: e, key, kind: s(o.kind), title: clip(o.title, 140), body: clip(o.body, 240), link: s(o.link).slice(0, 300), at };
    l.push(it); added.push(e);
  });
  if (l.length > 800) l = l.slice(-800);
  return { list: l, added };
}
async function bell(emails, o){
  emails = (Array.isArray(emails) ? emails : [emails]).map(low).filter(Boolean);
  if (!emails.length) return { added: [] };
  let added = [];
  try { await _D.kvCas(BELL, v => { const r = bellMerge(v, emails, o || {}, _D.now()); added = r.added; return r.added.length ? r.list : undefined; }); } catch (e) { return { added: [], error: s(e && e.message) }; }
  return { added };
}
async function bellFor(email){
  let v = null; try { v = await _D.kvGet(BELL); } catch (e) { v = null; }
  const e = low(email), cut = _D.now() - BELL_DAYS * DAY_MS;
  return arr(v).filter(x => low(x.to) === e && Date.parse(x.at || 0) > cut).sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 40)
    .map(x => ({ id: s(x.id), key: s(x.key), kind: s(x.kind), title: s(x.title), body: s(x.body), link: s(x.link), at: s(x.at) }));
}

/* ── the guard (pure — works on smsalert's state object st; returns { ok } or { ok: false, why: 'dup' | 'cap' }) ──
   o = { kindId, key (kind + job), text, emergency }; st.guard = { k24: { 'email|key': at }, day: { email: { d, n } }, log: [] } */
function guardOf(st){
  const g = st.guard = obj(st.guard); g.k24 = obj(g.k24); g.day = obj(g.day); g.log = Array.isArray(g.log) ? g.log.filter(x => x && typeof x === 'object') : [];
  return g;
}
function guardPrune(st, now){
  const g = guardOf(st), today = centralDay(now);
  Object.keys(g.k24).forEach(k => { if (now - Date.parse(g.k24[k] || 0) > DAY_MS) delete g.k24[k]; });
  Object.keys(g.day).forEach(e => { if (obj(g.day[e]).d !== today) delete g.day[e]; });
  if (g.log.length > 200) g.log = g.log.slice(-200);
  return g;
}
function guardClaim(st, email, o, now, cap){
  o = o || {}; const e = low(email); const k = BY[o.kindId] || BY.a_other;
  if (o.emergency || k.fixed) return { ok: true };
  const g = guardPrune(st, now), at = new Date(now).toISOString(), today = centralDay(now);
  const keys = [];
  if (!k.convo) { const nt = normText(o.text); if (nt && !(o.keyOnly && s(o.key))) keys.push('m:' + nt); if (s(o.key)) keys.push('k:' + k.id + ':' + s(o.key)); }   /* PMTEXTONLY: keyOnly — the caller's own once-rule (one text per assignment: given back = a new one) */
  const log = why => { g.log.push({ at, to: e, kind: k.id, why, text: clip(o.text, 120) }); if (g.log.length > 200) g.log = g.log.slice(-200); return { ok: false, why }; };
  if (keys.some(x => g.k24[e + '|' + x])) return log('dup');
  if (!k.convo && !k.uncapped) {
    const d = obj(g.day[e]); const n = d.d === today ? (+d.n || 0) : 0;
    if (n >= (cap || CAP)) return log('cap');
    g.day[e] = { d: today, n: n + 1 };
  }
  keys.forEach(x => { g.k24[e + '|' + x] = at; });
  return { ok: true };
}

/* ── generic scopes: never a missing trade ── */
const GENERIC = /^(general|general conditions?|sub|subs|subcontract(or|ors)?|travel|misc|miscellaneous|other|other work|others|scope|scopes|scope of work|sow|work|labor|labour|materials?|equipment|allowances?|contingency|overhead|profit|permit|permits|fees?|supervision|project management|cleanup|clean up|final clean|dumpster|mobilization|demo prep|notes?|exclusions?|trade|trades|tbd|n a|na|none|line item|items?)$/i;
function isGenericScope(t){ const k = low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); return !k || GENERIC.test(k); }

/* ── per-audience caps (step B): subs and customers — required kinds never count; over → the portal / bell ──
   st = { sub: { key: { d, n } }, cust: { key: { days: { ymd: n } } }, log: [] }; key = an e-mail or a 10-digit phone */
const CAPKEY = 'gc_msg_caps';
function audClaim(st, aud, key, now, caps){
  st = st && typeof st === 'object' ? st : {}; caps = Object.assign({}, CAPS, caps || {});
  st.sub = obj(st.sub); st.cust = obj(st.cust); st.log = Array.isArray(st.log) ? st.log.slice(-200) : [];
  const k = low(key); if (!k) return { ok: true };
  const today = centralDay(now), at = new Date(now).toISOString();
  const log = why => { st.log.push({ at, aud, why, key: k.replace(/^(.{3}).*(.{2})$/, '$1…$2') }); return { ok: false, why }; };
  if (aud === 'sub') {
    Object.keys(st.sub).forEach(x => { if (obj(st.sub[x]).d !== today) delete st.sub[x]; });
    const c = obj(st.sub[k]), n = c.d === today ? (+c.n || 0) : 0;
    if (n >= caps.sub) return log('sub-day');
    st.sub[k] = { d: today, n: n + 1 }; return { ok: true };
  }
  if (aud === 'customer') {
    const days = obj(obj(st.cust[k]).days), keep = {};
    const wk = []; for (let i = 0; i < 7; i++) wk.push(centralDay(now - i * DAY_MS));
    Object.keys(days).forEach(d => { if (wk.indexOf(d) >= 0) keep[d] = +days[d] || 0; });
    const nDay = keep[today] || 0, nWeek = Object.keys(keep).reduce((a, d) => a + keep[d], 0);
    if (nDay >= caps.customerDay) return log('customer-day');
    if (nWeek >= caps.customerWeek) return log('customer-week');
    keep[today] = nDay + 1; st.cust[k] = { days: keep }; return { ok: true };
  }
  return { ok: true };
}
async function claimAud(aud, key, set){
  set = set || await settings(); let r = { ok: true };
  try { await _D.kvCas(CAPKEY, v => { const st = obj(v); r = audClaim(st, aud, key, _D.now(), set.caps); return st; }); } catch (e) { r = { ok: true }; }
  return r;
}

/* ── the staff daily digest (step B): one summary text / e-mail a day instead of many ──
   gc_staff_digest = { q: { email: [{ at, kind, text, link }] }, sent: { email: 'YYYY-MM-DD' } } */
const DIGKEY = 'gc_staff_digest';
function digestable(set, id){ const c = clean(set), r = ROW[id]; return !!(c.digest.on && r && r.aud === 'employee' && r.digest && !r.locked); }
async function digestAdd(emails, it){
  emails = (Array.isArray(emails) ? emails : [emails]).map(low).filter(e => /@/.test(e)); if (!emails.length) return 0;
  const text = clip(it && it.text, 200), at = new Date(_D.now()).toISOString(); let n = 0;
  await _D.kvCas(DIGKEY, v => { const st = obj(v); st.q = obj(st.q); emails.forEach(e => { const l = Array.isArray(st.q[e]) ? st.q[e] : [];
    if (l.some(x => normText(x.text) === normText(text))) return; l.push({ at, kind: s(it && it.kind), text, link: s(it && it.link) }); st.q[e] = l.slice(-40); n++; }); return st; });
  return n;
}
function hourC(ms){ try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)), 10) % 24; } catch (e) { return new Date(ms - 6 * 3600e3).getUTCHours(); } }
function digestText(items){
  const l = items.map(x => '• ' + clip(x.text, 90));
  return clip('Daily summary (' + items.length + '): ' + l.join(' '), 280);
}
/* deps = { text(email, body), email(email, subject, html) } — called by smsalert.flushHeld (every 5 min); sends once a day at the hour */
async function digestFlush(deps){
  const set = await settings(), d = set.digest, now = _D.now(), today = centralDay(now);
  if (!d.on || hourC(now) < d.hour) return { sent: 0, why: d.on ? 'not yet' : 'off' };
  let take = {};
  await _D.kvCas(DIGKEY, v => { const st = obj(v); st.q = obj(st.q); st.sent = obj(st.sent); take = {};
    Object.keys(st.q).forEach(e => { if (st.sent[e] === today || !arr(st.q[e]).length) return; take[e] = arr(st.q[e]); delete st.q[e]; st.sent[e] = today; });
    return Object.keys(take).length ? st : undefined; });
  let sent = 0;
  for (const e of Object.keys(take)) {
    const items = take[e];
    try {
      if (d.channel === 'email' && deps && deps.email) { const html = '<p>GrayCo — your daily summary (' + items.length + '):</p><ul>' + items.map(x => '<li>' + clip(x.text, 200).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]) + '</li>').join('') + '</ul><p>Open the CRM To-Do for each one.</p>';
        if (await deps.email(e, 'GrayCo daily summary (' + items.length + ')', html)) sent++; }
      else if (deps && deps.text) { if (await deps.text(e, digestText(items))) sent++; }
    } catch (er) {}
  }
  return { sent, people: Object.keys(take).length };
}

function _reset(){ CACHE = null; }
module.exports = { ALLMODES, ROWS, ROW, CAPS, noCap, subRow, custRow, subMode, custMode, isLocked, audClaim, claimAud, CAPKEY, DIGKEY, digestable, digestAdd, digestFlush, digestText, KEY, BELL, CAP, MODES, KINDS, BY, classifyNotice, kindOfAlert, clean, modeOf, modeFor, urgentOf, isNudge, URGENT, DEFV, REDEF, view, settings, mode, save, normText, noticeKey, bellKey, bellMerge, bell, bellFor,
  guardClaim, guardPrune, centralDay, isGenericScope, _D, _reset };
