/* netlify/functions/_lib/golive.js — patch PORTALPOL: the customer-portal roll-out and the go-live (owner 11/19).

   1. "We will make portal for active jobs right now" — ONE time, on the first run of this build (the 5-minute appr-ping-scheduled
      run calls tick()): a portal link for every ACTIVE job that has none (weekly-update's "active": in progress / scheduled /
      approved / started, or 1–99 %; never a history-only, deleted, lost, closed, bidding or on-hold job). NOTHING is sent — a
      link is only a row in gc_portal; the customer gets it when someone sends it. Each link is made with created_by
      BACKFILL_TAG, so ⚡ Automations → "Undo" turns exactly those links off again (and nothing else). Logged.
   2. "Jan 1 automatically make a portal for everything; everything will be active by January 1, including auto texts, e-mails
      etc." — the go-live, at 9:00 AM America/Chicago on the plan's date (default startday.js, 2027-01-08; an admin changes the date or cancels
      it in Admin → ⚡ Automations, automations.js op golive):
        · a portal link for every OPEN job that has none (not closed / complete / lost / cancelled / archived / deleted /
          history-only), created_by GOLIVE_TAG — nothing is sent by this;
        · ⏸ data-entry mode OFF (gc_kv gc_automation_pause, logged in gc_automation_pause_log as "go-live") — this replaces the
          earlier "data-entry mode ends Jan 3, 2027" plan: the owner now says January 8, 9 AM (12/28);
        · the automations in SWITCH below ON (patch GOLIVESCOPE: staff / internal, subs, portal, the customer welcome only) (gc_kv gc_automations, each logged "go-live");
        · the day before (from 00:00 the previous day) ONE in-CRM announcement to every active staff member (gc_adm_msgs, the
          "📣 Message from" box; channel crm only — no e-mail, no text).
      Each step runs once; a step that cannot finish in one run (many jobs) carries on in the next run.
   State: gc_kv "gc_golive" = { plan, backfill, golive, announce, log }. Tests swap _D. */
'use strict';
const KEY = 'gc_golive';
const TZ = 'America/Chicago';
const SD = require('./startday.js'), DEFAULT_DATE = SD.DAY, START_HOUR = SD.HOUR;   /* owner 12/28 (patch START8): Friday January 8, 9:00 AM Central, the same moment data-entry mode ends (pause.js ENDS_AT); was January 4. A date saved before that is earlier counts as this one */
const BACKFILL_TAG = 'auto: portal for active jobs (PORTALPOL)';
const GOLIVE_TAG = 'auto: go-live portals (PORTALPOL)';
const BATCH = 100;
/* what the go-live switches ON — the customer e-mail / text automations (⚡ Automations keys). Left as they are (the owner decides
   them himself): marketing (social / newsletter / autopilot / agency report / event reminders / win-back / roof offer / referral
   credits), bid-result e-mails to GCs, adjuster follow-ups, maintenance-plan queueing, the proposal maker, the portal gate queue,
   call recording / voicemail (opt-in only). */
/* patch GOLIVE2 (owner 12/4): the list matches the owner's customer-message decisions — what goes by text / e-mail after go-live.
   Taken OUT (portal only, never e-mailed / texted): portal_docs_notice, monthly_statements, one_year_note, warranty_checkup_offer.
   lead_good_text stays: the welcome (_lib/welcome.js) never sends on a lead marked GOOD / given to a PM (only on an appointment,
   Estimating or a signed job), so the GOOD text is still the only message at that moment. */
/* patch GOLIVESCOPE (owner 12/16: "all data entry for our company that's on hold starts January 1 auto but all texts and emails that go
   out maybe we can try portal … and just keep it in portals"; earlier the same day: "all portal and stuff to our subs … customer emails and
   texts beside the welcome text we can do a trial run as welcome text with portal and everything else do in portal or in person"). The
   go-live date stays Jan 1, 2027. What it switches ON is now: the company's own (staff / internal) automations, everything to subs, customer
   portal publishing, and — for customers — ONLY the 👋 welcome text with its portal link (a trial). Every other automatic customer e-mail or
   text is switched OFF (SWITCH_OFF) and stays off: customer updates go in the portal, or staff send them by hand (manual sends unchanged).
   Inside customer_welcome only the welcome itself goes by itself after go-live (trialBlocks below; welcome.js deliver); the appointment
   notices, new-time / cancelled texts, the 1-hour reminder and the "new project" text stay held — staff can still send any of them by hand.
   Left as they are (the owner decides them himself): marketing, bid-result e-mails to GCs, adjuster follow-ups, the CUSTQUIET 7 AM release of
   items a person approved, approved scheduled posts, signed-estimate kickoff cards (Approvals only), safety (missed-call text-back),
   customer app pushes, record-changing automations (⚡ "Record changes"), the proposal maker, call recording / voicemail. */
const SWITCH_CUST = [
  'customer_welcome',         /* 👋 the welcome text (+ e-mail) with the portal link — the trial; its other notices stay held (trialBlocks) */
  'portal_gate_queue',        /* customer portal publishing: papers the CRM makes show by themselves; uploads wait for the PM */
  /* patch CUSTTEXT3 (owner 12/17: "the main 5"): the automatic customer texts — unsigned paper at 7 days, invoice sent, due in 3 / 1 days,
     the thank-you + Google review on paid completion. Default ON already (no wait for the go-live, no January card); go-live keeps them on. */
  'ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue'
];
const SWITCH_SUB = [
  'sub_schedule_texts',       /* about 1 h before a start, only to a sub who asked for it */
  'sub_firstday_text',        /* first-day note with the sub-portal link */
  'lien_waiver_requests',     /* still per job (only where the PM / an admin turned it on) */
  'w9_requests',              /* W-9 requests on ✅ Approvals */
  'bid_intent_nudge',         /* "Are you bidding this?" */
  'sub_doc_expiry'            /* COI / WC / license / W-9 expiry reminders */
];
const SWITCH_STAFF = [
  'bid_alerts_staff', 'data_check', 'onesource_check', 'company_docs_expiry', 'field_dispatch', 'field_staff_nudges', 'x10_vehicle', 'x10_mydata',
  'crm_health', 'est_price_watch', 'daily_plan', 'sub_unconfirmed_pm', 'mail_followup', 'payroll_check', 'approvals_digest', 'approval_pings',
  'tax_alerts', 'f941_quarter_prep', 'mkt_internal_reports', 'mkt_trends', 'office_todos', 'pm_my_day', 'cash_forecast', 'photo_nudge', 'welcome_profile'
];
/* patch JANQUIET (owner 12/22: "January 1 auto stuff I need to make sure that's not too much … keep most stuff portal"): the go-live turns ON only
   the customer list. The staff and sub automations stay exactly as they are set that day: one an admin turned off stays off. */
const SWITCH = SWITCH_CUST.slice();
/* what go-live turns OFF (whatever it was before): GOLIVE2's portal-only four + (GOLIVESCOPE) every other automatic customer e-mail / text */
const SWITCH_OFF = [
  'portal_docs_notice',       /* "new in your portal" e-mails — the portal shows the papers */
  'monthly_statements',       /* the balance is on the portal's Payments tab */
  'one_year_note',            /* marketing */
  'warranty_checkup_offer',   /* an offer — portal only */
  'lead_good_text_pm',
  'appt_confirmations',       /* appointment confirmations + day-before reminders */
  'estimate_followups',       /* estimate follow-up texts */
  'invoice_email_queue',      /* invoices: in the portal; staff e-mail one by hand when needed */
  'final_invoice_reminders',
  'ar_reminders',
  'we_need_reminders',
  'portal_invite_email'       /* patch CUSTTEXT3 (owner 12/17): no separate portal-link message — the ONE welcome carries the link */
  /* owner 12/16 (CUSTTEXT3 note): the lead intake texts (lead_qualify_text, lead_good_text, text_auto_answers) stay as they are — go-live no longer turns them off */
];
/* GOLIVESCOPE: after go-live only the welcome itself goes by itself inside customer_welcome (welcome.js item kinds: welcome / appt /
   appt_update / appt_cancel / reminder / newproj). Automatic items only — a staff member's own send is never blocked. GOLIVE_TRIAL_OFF=1 lifts it. */
const TRIAL_KINDS = ['welcome', 'appt', 'appt_update', 'appt_cancel'];   /* patch CUSTMSG (owner 12/17): appointment confirmations ON — a later appointment, moved, cancelled by staff; the 1-hour reminder and the new-project text stay held */
function trialBlocks(kind, now){
  if (/^(1|true|yes|on)$/i.test(s(process.env.GOLIVE_TRIAL_OFF).trim())) return false;
  return live(now) && TRIAL_KINDS.indexOf(s(kind).replace(/^welcome_/, '')) < 0;
}
const TRIAL_SAY = 'go-live trial (owner 12/16, 12/17): only the welcome and the appointment notices go to customers by themselves — this one shows in the portal, or staff send it by hand';
function groupOf(k){ return SWITCH_CUST.indexOf(k) >= 0 ? 'customer' : SWITCH_SUB.indexOf(k) >= 0 ? 'sub' : SWITCH_STAFF.indexOf(k) >= 0 ? 'staff' : ''; }
const GROUP_SAY = { customer: '🏠 Customer', sub: '👷 Subs', staff: '🏢 Staff / internal' };

/* ── patch GOLIVE2: THE go-live cutoff (owner 12/4: "i dont want anything from past going out ever … only from then on") ──
   GOLIVE_AT = 2027-01-08 09:00 America/Chicago: from then on it is live. What is dated before that DAY (00:00) is old. An admin may move it (Admin → ⚡ Automations → Go-live, op 'cutoff', logged in
   gc_kv gc_golive .cutoff + .log). Once the clock reaches the cutoff, nothing whose triggering record (an invoice, an estimate, a
   completed job, a request, a paper, a payment, an approval card or a held send) is dated before it ever goes to a customer by
   e-mail or text. Before the cutoff ⏸ data-entry mode is the gate (pause.js), so these checks only bite from the cutoff on.
   One helper for everything: isOld(recordDate[, nowMs]); the last guard (withSource + pause.js guardedFetch) refuses a send whose
   source predates it and logs "skipped: before go-live". */
const GOLIVE_AT = DEFAULT_DATE + 'T' + START_HOUR;   /* America/Chicago */
const CUTOFF_CACHE_MS = 5 * 60 * 1000;
let cutCache = { at: 0, ms: 0, date: '', janMs: 0, janDate: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function core(){ return require('../portal.js')._core; }
function AUTO(){ return require('./automations.js'); }

/* ── time: 00:00 in Chicago on a date, as a UTC instant ── */
function tzOffsetMin(ms){
  const f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = {}; f.formatToParts(new Date(ms)).forEach(function(x){ p[x.type] = x.value; });
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}
function midnightUtc(ymd){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s(ymd))) return '';
  const base = Date.parse(ymd + 'T00:00:00Z');
  let off = tzOffsetMin(base + 6 * 3600e3);
  let t = base - off * 60000;
  off = tzOffsetMin(t); t = base - off * 60000;   /* the offset that holds AT that local midnight */
  return new Date(t).toISOString();
}
function localDay(ms){ return new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ }); }
function nice(ymd){ try { return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return ymd; } }

/* ── patch GOLIVE2: the cutoff ── */
function defaultCutoffDate(){ return GOLIVE_AT.slice(0, 10); }
function cutoffDateOf(st){ const c = obj(obj(st).cutoff); return /^\d{4}-\d{2}-\d{2}$/.test(s(c.date)) && midnightUtc(s(c.date)) && s(c.date) > defaultCutoffDate() ? s(c.date) : defaultCutoffDate(); }   /* an earlier saved day starts nothing sooner */
/* the cutoff in ms, right now (cached value, else the default) — for code that cannot wait */
function cutoffMs(){ return cutCache.ms || Date.parse(midnightUtc(cutCache.date || defaultCutoffDate())); }
/* the moment it starts: 9 AM on that day (the records' cutoff above stays the start of the day: a paper dated January 8 is not old) */
function startUtc(ymd){ const m = Date.parse(midnightUtc(ymd)); return isFinite(m) ? new Date(m + 9 * 3600e3 + (tzOffsetMin(m) - tzOffsetMin(m + 9 * 3600e3)) * 60000).toISOString() : ''; }
function startMs(){ return Date.parse(startUtc(cutCache.date || defaultCutoffDate())); }
function cutoffDay(){ return cutCache.date || defaultCutoffDate(); }
/* read the admin's cutoff (gc_kv gc_golive .cutoff), cached 5 min; unreadable → the default (January 8) */
async function loadCutoff(force){
  if (!force && cutCache.ms && Date.now() - cutCache.at < CUTOFF_CACHE_MS) return cutCache.ms;
  let date = defaultCutoffDate(), jan = JANUARY_END;
  try { const st = await _D.cutoffRead(); date = cutoffDateOf(st); jan = januaryEndOf(st); } catch (e) {}
  cutCache = { at: Date.now(), ms: Date.parse(midnightUtc(date)), date: date, janMs: Date.parse(midnightUtc(jan)), janDate: jan };
  return cutCache.ms;
}
function resetCutoff(){ cutCache = { at: 0, ms: 0, date: '', janMs: 0, janDate: '' }; }
/* a record date → ms. 'YYYY-MM-DD' = 00:00 Central that day; an ISO time / ms / Date as is; anything else NaN */
function whenMs(v){
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  if (v instanceof Date) return v.getTime();
  const t = s(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) { const m = midnightUtc(t); return m ? Date.parse(m) : NaN; }
  const ms = Date.parse(t); return isFinite(ms) ? ms : NaN;
}
/* the EARLIEST usable date of several (a record's created / sent / dated fields) */
function earliest(){ let best = NaN; for (let i = 0; i < arguments.length; i++) { const m = whenMs(arguments[i]); if (isFinite(m) && !(m >= best)) best = m; } return best; }
function nowMs(){ return _D.now(); }
/* has the cutoff come? */
function live(now){ return (now == null ? nowMs() : now) >= startMs(); }
/* THE rule: from the cutoff on, a record dated before it is "old" — never e-mailed / texted. Unknown date → not old. */
function isOld(v, now){ const m = whenMs(v); return live(now) && isFinite(m) && m < cutoffMs(); }

/* ── the last guard: the source date of what is being sent travels with the send (AsyncLocalStorage) ── */
let srcAls = null; try { srcAls = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { srcAls = null; }
function withSource(when, fn, label){ const m = whenMs(when); if (!srcAls || !isFinite(m)) return fn(); return srcAls.run({ at: m, label: s(label) }, fn); }
function sourceOf(){ return srcAls ? srcAls.getStore() || null : null; }
/* pause.js asks: refuse this customer send? → '' or the reason */
async function refuseSend(){
  const c = sourceOf(); if (!c) return '';
  try { await loadCutoff(); } catch (e) {}
  if (!live() || !(c.at < cutoffMs())) return '';
  return 'skipped: before go-live (' + (c.label || 'source') + ' dated ' + new Date(c.at).toISOString().slice(0, 10) + ', cutoff ' + cutoffDay() + ')';
}

/* ── patch GOLIVE2 JANUARY (owner 12/4: "first month january i want everything automatic to go to approvals and then february
   lets roll"). From the go-live (Jan 8 2027 9:00 AM Central) to the January end (Feb 1 2027 00:00 Central — stored with the cutoff,
   gc_kv gc_golive .cutoff.januaryEnd, admin-viewable / admin-changeable, logged) every AUTOMATIC customer text or e-mail becomes a
   ✅ Approvals card instead of going out; a person approves (then it is sent exactly as it would have been) or dismisses it.
   How: the automatic senders run inside auto(kind, fn, info) (welcome / appointment notices, estimate follow-up texts, signed-doc
   copies, final-invoice reminders #2+, "we need" day-7 reminders, lead qualify / GOOD texts …); pause.js guardedFetch turns such
   a send into a card (januaryCard) and answers like a success. Not touched (still go at once): anything not marked automatic — a
   person's own send, STOP / HELP replies, sign-in codes / password resets / sign-up confirmations, emergency texts, the missed-call
   text-back, text auto-answers to the customer's own text (they are tagged reply / emergency / staff, or are not automatic).
   A time-sensitive card (an appointment notice, the 1-hour reminder) carries its deadline (meta.expiresAt): not approved by then
   → it expires and is never sent late. From the January end on everything runs as designed; a card made in January never goes
   by itself (autoappr.js: meta.january → a person). ── */
const JANUARY_END = require('../../../acctans-core.js').send.FROM;   /* patch INVRULE: the one date (2027-02-01) */
function januaryEndOf(st){ const c = obj(obj(st).cutoff), d = s(c.januaryEnd); return /^\d{4}-\d{2}-\d{2}$/.test(d) && midnightUtc(d) ? d : JANUARY_END; }
function januaryEndMs(){ return cutCache.janMs || Date.parse(midnightUtc(cutCache.janDate || JANUARY_END)); }
function januaryEndDay(){ return cutCache.janDate || JANUARY_END; }
/* is it "January" (cutoff ≤ now < January end)? */
function inJanuary(now){ const t = now == null ? nowMs() : now; return t >= startMs() && t < januaryEndMs(); }
/* a local Central date + time ("2027-01-05", "9:30 AM" / "14:00") → ms; no / bad time → 00:00 that day */
function centralAt(ymd, hm){
  const d = s(ymd).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return NaN;
  const base = Date.parse(midnightUtc(d)); if (!isFinite(base)) return NaN;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?/i.exec(s(hm)); if (!m) return base;
  let h = +m[1]; const mi = +(m[2] || 0), ap = low(m[3]);
  if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
  if (h > 23 || mi > 59) return base;
  const t = base + (h * 60 + mi) * 60000;
  return t + (tzOffsetMin(base) - tzOffsetMin(t)) * 60000;   /* a DST change that day */
}
let autoAls = null; try { autoAls = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { autoAls = null; }
/* run an AUTOMATIC customer send: info = { expiresAt, expireWhy, title, pid, jobName, sourceAt, key (what makes it one message) }. The result gets .january = n
   when n of its sends became January cards (so the caller can log "approval card" instead of "sent"). */
function auto(kind, fn, info){
  if (!autoAls) return fn();
  const i = info || {}, st = { kind: s(kind) || 'automatic', expiresAt: whenMs(i.expiresAt), expireWhy: s(i.expireWhy), title: s(i.title), pid: s(i.pid), jobName: s(i.jobName), sourceAt: i.sourceAt, key: s(i.key), hand: s(i.hand), carded: 0 };
  return Promise.resolve(autoAls.run(st, fn)).then(function(r){ if (st.carded && r && typeof r === 'object') { try { r.january = st.carded; } catch (e) {} } return r; });
}
/* a send a person approved (✅ Approvals): never turned into a card, whatever runs around it */
function approvedSend(fn){ return autoAls ? autoAls.run({ approved: true }, fn) : fn(); }
function autoOf(){ const c = autoAls ? autoAls.getStore() : null; return c && !c.approved ? c : null; }
const JAN_SAY = { welcome: '👋 Welcome', appt: '📅 Appointment notice', reminder: '⏰ 1-hour appointment reminder', appt_cancel: '📅 Appointment cancelled', newproj: '🆕 New project text',
  estimate_followup: '📝 Estimate follow-up text', signed_copy: '✍️ Signed copy', final_reminder: '💵 Final-invoice reminder', cneeds_remind: '📎 "We need from you" reminder',
  lead_qualify_text: '💬 Lead first text', lead_good_text: '💬 Lead "a PM will call" text', receipt: '🧾 Payment receipt' };
/* patch APPRINBOX (owner 12/13): two automatic customer messages are ALWAYS an approval card (not only in January):
     lead_good_text   "a project manager will reach out shortly" on GOOD / assigned — Low risk, the office / an admin approves; the ONE
                      customer kind the Feb 1 24-hour rule may still send by itself (apprrisk.js AUTO_OK_CUSTOMER)
     customer_welcome every welcome.js send (the new-customer welcome text + e-mail, its appointment notices / updates / cancel / 1-hour
                      reminder, the repeat-customer "new project" text) — Low risk and PRE-SELECTED in "Approve all low-risk" (one tap
                      sends them all; a person can untick one customer). Never sent by the 24-hour rule. The data-entry-mode
                      exception (the first-appointment welcome from a lead) becomes the same card; its approval still passes
                      data-entry mode for exactly that message (meta.apptWelcome → portal.js janReplay).
   The missed-call text-back and the lead qualify text stay automatic (owner 12/13, no change). */
function alwaysCardOf(kind){ const k = s(kind); if (k === 'lead_good_text') return 'lead_good_text'; if (/^welcome_/.test(k)) return 'customer_welcome'; if (k === 'estimate_followup') return 'estimate_followup'; return ''; }   /* patch ESTREVIEW (owner decision 7): estimate follow-up texts — ALWAYS a card, never the 24 h rule */
/* patch WELCOMEAPPR (owner 12/15): until the go-live (January 8) the "Welcome to GrayCo" message and the new-job portal invite are ✅ Approvals cards
   for an admin; approving one sends it even while data-entry mode is on (pause.js welcomeApprPass). WELCOME_APPR_OFF=1 turns it off. */
function welcomeApprOn(now){ if (/^(1|true|yes|on)$/i.test(s(process.env.WELCOME_APPR_OFF).trim())) return false; return !live(now); }
function janLabel(kind){ const k = s(kind).replace(/^welcome_/, ''); return JAN_SAY[k] || JAN_SAY[s(kind)] || ('Automatic message (' + s(kind) + ')'); }
function escH(v){ return s(v).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function whenSay(ms){ try { return new Date(ms).toLocaleString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return new Date(ms).toISOString(); } }
/* pause.js: an automatic send in January → one waiting card per message (deduped by kind + recipient + content). Returns the ids. */
async function januaryCard(lk, body, ctx){
  ctx = ctx || autoOf() || {};
  const raw = typeof body === 'string' ? body : (body && typeof body.toString === 'function' && !(body && typeof body === 'object' && !(body instanceof URLSearchParams)) ? body.toString() : JSON.stringify(body || {}));
  const msgs = [];
  if (lk === 'sms') { const q = new URLSearchParams(raw); msgs.push({ channel: 'sms', to: s(q.get('To')), subject: '', text: s(q.get('Body')), html: '', replay: { lk: 'sms', body: raw } }); }
  else {
    let j = null; try { j = JSON.parse(raw); } catch (e) { j = null; }
    (Array.isArray(j) ? j : [j]).forEach(function(m){ if (!m || typeof m !== 'object') return;
      let b = JSON.stringify(m), note = '';
      if (b.length > 1500000) { const m2 = Object.assign({}, m); delete m2.attachments; b = JSON.stringify(m2); note = ' (its attachment was too big to keep — it goes without it)'; }
      msgs.push({ channel: 'email', to: [].concat(m.to || []).join(', '), subject: s(m.subject), text: '', html: s(m.html) || ('<pre>' + escH(m.text) + '</pre>'), replay: { lk: 'email', body: b }, note: note }); });
  }
  const now = new Date(nowMs()).toISOString(), ids = [], exp = isFinite(ctx.expiresAt) ? ctx.expiresAt : NaN;
  for (const m of msgs) {
    const id = 'appr_jan_' + require('crypto').createHash('sha1').update([ctx.kind, s(ctx.key), m.channel, m.to, m.subject, m.text, m.html].join('|')).digest('hex').slice(0, 20);
    const label = janLabel(ctx.kind) + (m.channel === 'sms' ? ' (text)' : ' (e-mail)');
    const ac0 = alwaysCardOf(ctx.kind), jan = inJanuary();
    const wa = s(ctx.kind) === 'welcome_welcome' && welcomeApprOn();   /* patch WELCOMEAPPR: before January 8 the "Welcome to GrayCo" card is an admin's / the office's (its approval passes data-entry mode) */
    let awPass = ''; if (ac0 === 'customer_welcome') { try { const cq = require('./custquiet.js').ctx(); awPass = s(cq && cq.meta && cq.meta.apptWelcome); } catch (e) { awPass = ''; } }
    const item = { id: ac0 ? 'appr_card_' + id.slice(9) : id, kind: ac0 || ('jan_' + s(ctx.kind).replace(/[^a-z0-9_]/gi, '').slice(0, 40)), title: (ac0 ? (jan ? '🗓 January — ' : '') : '🗓 January — ') + label + (ctx.jobName ? ' — ' + ctx.jobName : '') + (isFinite(exp) ? ' · ⏰ approve before ' + whenSay(exp) : ''),
      jobId: s(ctx.pid), jobName: s(ctx.jobName), byCrm: s(ctx.hand) ? false : undefined, madeBy: s(ctx.hand) ? { kind: 'person', name: s(ctx.hand) } : undefined, pm: '', pmEmail: '', channel: m.channel, to: m.to, subject: m.subject || (m.channel === 'sms' ? label : ''), html: m.html || ('<p>' + escH(m.text) + '</p>'), text: m.text,
      attachments: [], steps: ['admin'], step: 'admin', approvals: [], officeOk: true, status: 'waiting', createdAt: now, updatedAt: now, priority: isFinite(exp) ? 'high' : 'normal', urgency: isFinite(exp) ? 'high' : 'normal', adminSince: now,
      meta: { january: ac0 ? jan : true, autoCard: ac0 || undefined, preselect: ac0 === 'customer_welcome' ? true : undefined, welcomeAppr: wa || undefined, risk: ac0 ? 'low' : undefined, apptWelcome: awPass || undefined, auto: s(ctx.kind), replay: m.replay, sourceAt: ctx.sourceAt || undefined, expiresAt: isFinite(exp) ? new Date(exp).toISOString() : undefined, expireWhy: ctx.expireWhy || undefined,
        note: (wa ? 'Until ' + SD.LABEL + ' the "Welcome to GrayCo" message waits for an admin or the office — Approve & send sends it even while data-entry mode is on (outside 9 AM–5 PM it waits for 9 AM). Don\'t send keeps it archived here. ' : '') + (ac0 && !jan ? (ac0 === 'estimate_followup' ? 'Owner 12/13: every estimate follow-up text (day 3 / day 7) waits for a person — it never goes by itself, not even after Feb 1.' : ac0 === 'lead_good_text' ? 'Owner 12/13: the lead "a project manager will reach out" text waits for the office / an admin. Not answered in 24 h (from Feb 1, 2027) → it goes by itself.' : 'Owner 12/13: every new-customer welcome / appointment notice waits for one tap (pre-selected in "Approve all low-risk"). Untick it to skip this customer.') + ' Approve & send to send it exactly as written, or dismiss it.' : 'January (owner 12/4): automatic messages wait for a person this month. Approve & send to send it exactly as written, or dismiss it.') + (isFinite(exp) ? ' Not approved before ' + whenSay(exp) + ' → it expires and is never sent late.' : '') + (m.note || '') } };
    const iid = item.id, has = function(l){ return l.some(function(x){ return s(x && x.id) === iid; }); };
    const r = await core().kvListUpdate(core().AQ_KEY, function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; });
    if (!r || r.ok === false) throw new Error('the approvals list could not be written');
    ids.push(iid);
  }
  if (autoAls && autoAls.getStore()) { try { autoAls.getStore().carded = (autoAls.getStore().carded || 0) + ids.length; } catch (e) {} }
  return ids;
}
/* the 15-minute sweep: a waiting card whose deadline passed → dismissed as "Expired" (never sent late) */
async function expireCards(now){
  const t = now == null ? nowMs() : +now, at = new Date(t).toISOString(); let n = 0;
  const due = function(x){ const e = Date.parse(s(x && x.meta && x.meta.expiresAt)); return x && x.status === 'waiting' && isFinite(e) && e <= t; };
  const r = await core().kvListUpdate(core().AQ_KEY, function(l){
    if (!l.some(due)) return null;
    n = 0;
    l.forEach(function(x){ if (!due(x)) return; n++; x.status = 'rejected'; x.rejectedBy = 'Expired (not approved in time)'; x.rejectedAt = at; x.updatedAt = at;
      x.reason = 'Expired — ' + (s(x.meta.expireWhy) || 'its time passed') + '. Never sent late.'; x.meta = Object.assign({}, x.meta, { expired: at });
      x.log = (Array.isArray(x.log) ? x.log : []).concat([{ at: at, by: 'Automatic', what: x.reason }]); });
    return { list: l, check: function(l2){ return !l2.some(due); } };
  });
  return { ok: !r || r.ok !== false, expired: n };
}

/* ── which jobs ── */
function historyJob(p){ return p.importedHistory === true || p.noSend === true || p.historyOnly === true; }
function okPid(p){ return /^[A-Za-z0-9_.:-]{1,80}$/.test(s(p && p.id)); }
function goneSet(data){ const g = {}; (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(function(x){ g[s(x && typeof x === 'object' ? x.id : x)] = 1; }); return g; }
/* ACTIVE (item 4, "portal for active jobs right now") — the weekly update's rule */
function isActive(p){
  const st = low(p.status);
  if (p.deleted === true || historyJob(p) || /complete|closed|cancel|lost|dead|bidding|estimate|lead|hold|archiv|warranty/.test(st)) return false;
  return /active|progress|started|underway|production|approved|scheduled/.test(st) || (num(p.pct) > 0 && num(p.pct) < 100);
}
/* OPEN (the go-live, "a portal for everything") — every job that is not finished, lost or archived */
function isOpen(p){
  const st = low(p.status);
  if (p.deleted === true || historyJob(p)) return false;
  return !/complete|closed|cancel|lost|dead|archiv|void/.test(st);
}
function jobsWanted(data, test, have){
  const gone = goneSet(data), seen = {};
  return arr(data.projects).filter(function(p){
    const id = s(p.id); if (!okPid(p) || gone[id] || seen[id] || have[id]) return false; seen[id] = 1;
    return test(p);
  });
}

/* ── the plan ── */
function planOf(st){
  const pl = obj(st.plan), date = /^\d{4}-\d{2}-\d{2}$/.test(s(pl.date)) && s(pl.date) > DEFAULT_DATE ? s(pl.date) : DEFAULT_DATE;
  return { date: date, at: startUtc(date), tz: TZ, cancelled: pl.cancelled === true, by: s(pl.by), setAt: s(pl.setAt), isDefault: !s(pl.date) };
}
function logAdd(st, what, by, at){ st.log = arr(st.log); st.log.unshift({ at: at, what: s(what).slice(0, 300), by: s(by) || 'CRM (scheduled)' }); st.log = st.log.slice(0, 100); }
function nameOf(k){ const a = AUTO().BY[k]; return a ? a.name : k; }
function announceText(pl){
  return 'Go-live tomorrow, ' + nice(pl.date) + ' at 9:00 AM (Central). Automatic texts and e-mails go only to customers who are new from ' + SD.LABEL + ' on; customers from before see things in their portal only, and nothing that waited goes out. The CRM will: make a customer portal for every open job that has none (nothing is sent by this); turn ⏸ data-entry mode OFF; and turn ON customer portal publishing (' + nameOf('portal_gate_queue') + ') and, for customers, ONLY the 👋 welcome text with the portal link (a trial). Every other automatic customer e-mail or text stays OFF — customer updates go in the portal, or you send them by hand: ' + SWITCH_OFF.map(nameOf).join(', ')
    + '. Nothing dated before the go-live cutoff (' + cutoffDay() + ', 12:00 AM Central) is ever e-mailed or texted to a customer. Until ' + januaryEndDay() + ' every automatic customer text / e-mail waits on ✅ Approvals for a person (STOP / HELP replies, sign-in codes, emergency texts, the missed-call text-back and text auto-answers still go at once). Admins can change the date or cancel it in Admin → ⚡ Automations → Go-live.';
}

/* ── dependencies (tests swap these) ── */
async function sbFetch(path, opt){
  const C = core();
  return globalThis.fetch(C.sbUrl() + '/rest/v1/' + path, Object.assign({}, opt || {}, { headers: Object.assign({}, C.H(), (opt && opt.headers) || {}) }));
}
const _D = {
  now: function(){ return Date.now(); },
  /* patch GOLIVE2: the cutoff — a plain GET with the service key (never a "send"; works in every function bundle) */
  cutoffRead: async function(){
    const url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (!key) throw new Error('no service key');
    const f = globalThis.fetch && globalThis.fetch.__gcRaw ? globalThis.fetch.__gcRaw : globalThis.fetch;
    const r = await f(url + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(KEY), { headers: { apikey: key, Authorization: 'Bearer ' + key } });
    if (!r || !r.ok) throw new Error('gc_kv read ' + (r && r.status)); const rows = await r.json(); return rows && rows[0] ? obj(rows[0].value) : {};
  },
  kvGet: async function(key){ const r = await sbFetch('gc_kv?select=value&key=eq.' + encodeURIComponent(key)); if (!r || !r.ok) throw new Error('gc_kv read ' + (r && r.status)); const rows = await r.json(); return rows && rows[0] ? rows[0].value : null; },
  kvPut: async function(key, value){ const r = await sbFetch('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) }); if (!r || !r.ok) throw new Error('gc_kv write ' + (r && r.status)); return true; },
  crmData: async function(){ return core().crmData(true); },
  activePids: async function(){
    const r = await sbFetch('gc_portal?select=project_id&revoked=eq.false&limit=20000'); if (!r || !r.ok) throw new Error('gc_portal read ' + (r && r.status));
    const o = {}; (await r.json()).forEach(function(x){ o[s(x.project_id)] = 1; }); return o;
  },
  createLinks: async function(pids, tag){
    if (!pids.length) return 0;
    const rows = pids.map(function(pid){ return { token: core().newToken(), project_id: pid, created_by: tag, revoked: false }; });
    const r = await sbFetch('gc_portal', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) });
    if (!r || !r.ok) throw new Error('gc_portal write ' + (r && r.status));
    return rows.length;
  },
  revokeTag: async function(tag){
    const r = await sbFetch('gc_portal?revoked=eq.false&created_by=eq.' + encodeURIComponent(tag), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ revoked: true }) });
    if (!r || !r.ok) throw new Error('gc_portal update ' + (r && r.status));
    const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) ? rows.length : 0;
  },
  pauseOff: async function(at, note){
    const P = require('./pause.js'); let prev = null; try { prev = obj(await _D.kvGet(P.KEY)); } catch (e) {}
    const flag = { on: false, by: 'go-live', byName: 'Go-live (scheduled)', at: at, note: note };
    if (prev && prev.on) flag.lastPause = { from: prev.since || prev.at, to: at };
    await _D.kvPut(P.KEY, flag);
    let log = []; try { log = arr(await _D.kvGet('gc_automation_pause_log')); } catch (e) {}
    log.unshift({ on: false, by: 'go-live', at: at, note: note }); await _D.kvPut('gc_automation_pause_log', log.slice(0, 100));
    try { P.reset(); } catch (e) {}
    return { was: !!(prev && prev.on) };
  },
  autoOn: async function(keys, at, offKeys){
    const A = AUTO(), row = A.parse(await _D.kvGet(A.KEY)), log = Array.isArray(row._log) ? row._log : [], changed = [];
    keys.forEach(function(k){ if (!A.BY[k]) return; const was = A.valueOf(row, k); row[k] = true; if (!was) { changed.push(k); log.unshift({ key: k, on: true, by: 'go-live', byName: 'Go-live (scheduled)', at: at, op: 'golive' }); } });
    /* patch GOLIVE2: the portal-only ones OFF, whatever they were */
    (offKeys || []).forEach(function(k){ if (!A.BY[k]) return; const was = A.valueOf(row, k); row[k] = false; if (was) { changed.push('-' + k); log.unshift({ key: k, on: false, by: 'go-live', byName: 'Go-live (scheduled)', at: at, op: 'golive' }); } });
    row._log = log.slice(0, 200); await _D.kvPut(A.KEY, row); try { A._t.reset(); } catch (e) {}
    return changed;
  },
  announce: async function(rec){
    const has = function(l){ return l.some(function(x){ return s(x.id) === rec.id; }); };
    const r = await core().kvListUpdate('gc_adm_msgs', function(l){ return has(l) ? null : { list: [rec].concat(l).slice(0, 2000), check: has }; });
    if (!r.ok) throw new Error('gc_adm_msgs ' + r.error); return true;
  }
};
function staffRecipients(users){
  return arr(users).filter(function(u){ return u.active !== false && !u.departed && !u.terminated && /@(in\.)?grayco-cs\.com$/i.test(s(u.email)) && !/\b(sub|customer|client|vendor)\b/i.test(s(u.role)); })
    .map(function(u){ return { id: s(u.id), name: s(u.name), email: low(u.email) }; });
}

async function readState(){ return obj(await _D.kvGet(KEY)); }
async function writeState(st){ return _D.kvPut(KEY, st); }

/* links for the jobs `test` picks, BATCH at a time → { made: [pid], left } */
async function makeLinks(data, test, tag){
  const have = await _D.activePids();
  const want = jobsWanted(data, test, have);
  const now = want.slice(0, BATCH).map(function(p){ return s(p.id); });
  if (now.length) await _D.createLinks(now, tag);
  return { made: now, left: want.length - now.length };
}

/* the 5-minute run */
async function tick(opts){
  opts = opts || {};
  const t = _D.now(), at = new Date(t).toISOString(), out = { ok: true };
  let st; try { st = await readState(); } catch (e) { return { ok: false, error: 'state unreadable: ' + s(e && e.message) }; }
  let data = null; const getData = async function(){ if (!data) data = obj(await _D.crmData()); return data; };
  let dirty = false;
  /* 1. the one-time portal links for the active jobs */
  const bf = obj(st.backfill);
  if (!bf.state || bf.state === 'running') {
    try {
      const r = await makeLinks(await getData(), isActive, BACKFILL_TAG);
      st.backfill = { state: r.left > 0 ? 'running' : 'done', startedAt: s(bf.startedAt) || at, at: at, made: arr([]).concat(Array.isArray(bf.made) ? bf.made : [], r.made).slice(-5000), n: (+bf.n || 0) + r.made.length };
      if (st.backfill.state === 'done') logAdd(st, 'Portal links made for ' + st.backfill.n + ' active job' + (st.backfill.n === 1 ? '' : 's') + ' that had none — nothing was sent.', '', at);
      out.backfill = { made: r.made.length, left: r.left }; dirty = true;
    } catch (e) { out.backfill = { error: s(e && e.message).slice(0, 160) }; }
  }
  /* 2. the go-live */
  const pl = planOf(st), gl = obj(st.golive), an = obj(st.announce);
  out.plan = { date: pl.date, at: pl.at, cancelled: pl.cancelled };
  const atMs = Date.parse(pl.at);
  if (!pl.cancelled && gl.state !== 'done') {
    if (t >= atMs - 24 * 3600e3 && t < atMs && s(an.date) !== pl.date) {
      try {
        const d = await getData(), text = announceText(pl);
        await _D.announce({ id: 'AM_golive_' + pl.date, at: at, by: 'go-live', byName: 'GrayCo CRM', subject: '🚀 Go-live tomorrow — ' + nice(pl.date), text: text, to: { mode: 'all', label: 'Everyone' },
          recipients: staffRecipients(d.users), channels: ['crm'], jobs: [], readBy: {}, source: 'golive' });
        st.announce = { date: pl.date, at: at }; logAdd(st, 'Announcement posted to staff: go-live ' + pl.date + '.', '', at); out.announced = true; dirty = true;
      } catch (e) { out.announce = { error: s(e && e.message).slice(0, 160) }; }
    }
    if (t >= atMs) {
      const g = { state: 'running', date: pl.date, startedAt: s(gl.startedAt) || at, at: at, made: Array.isArray(gl.made) ? gl.made : [], n: +gl.n || 0, steps: obj(gl.steps) };
      try {
        if (!g.steps.portals) {
          const r = await makeLinks(await getData(), isOpen, GOLIVE_TAG);
          g.made = g.made.concat(r.made).slice(-10000); g.n += r.made.length;
          if (r.left <= 0) { g.steps.portals = at; logAdd(st, 'Go-live: portal links made for ' + g.n + ' open job' + (g.n === 1 ? '' : 's') + ' — nothing was sent.', '', at); }
          out.golivePortals = { made: r.made.length, left: r.left };
        }
        if (g.steps.portals && !g.steps.pause) { const pr = await _D.pauseOff(at, 'Go-live ' + pl.date + ' (scheduled) — sending is back on'); g.steps.pause = at; logAdd(st, 'Go-live: ⏸ data-entry mode turned OFF' + (pr.was ? '' : ' (it was already off)') + '.', '', at); }
        if (g.steps.pause && !g.steps.auto) { const ch = await _D.autoOn(SWITCH, at, SWITCH_OFF); g.steps.auto = at; g.switched = ch; logAdd(st, 'Go-live: automations turned ON (portal, the customer welcome and the few customer texts; staff and sub ones stay as they were) — ' + (ch.filter(function(k){ return k[0] !== '-'; }).join(', ') || 'all were already on') + '; turned OFF (customer e-mails / texts: portal or by hand) — ' + (ch.filter(function(k){ return k[0] === '-'; }).map(function(k){ return k.slice(1); }).join(', ') || 'all were already off') + '.', '', at); }
        if (g.steps.auto) { g.state = 'done'; g.doneAt = at; }
      } catch (e) { out.golive = { error: s(e && e.message).slice(0, 160) }; }
      st.golive = g; out.goliveState = g.state; dirty = true;
    }
  }
  if (dirty) { try { await writeState(st); } catch (e) { out.ok = false; out.error = 'state write: ' + s(e && e.message); } }
  return out;
}

/* ── admin actions (automations.js op golive) ── */
async function view(){
  const st = await readState(), pl = planOf(st), A = AUTO();
  let settings = {}; try { settings = A.all(await _D.kvGet(A.KEY)); } catch (e) {}
  const bf = obj(st.backfill), gl = obj(st.golive);
  const cd = cutoffDateOf(st), cut = obj(st.cutoff);
  return { ok: true, plan: pl, keys: SWITCH.map(function(k){ const a = A.BY[k] || {}; return { key: k, group: groupOf(k), name: (GROUP_SAY[groupOf(k)] ? GROUP_SAY[groupOf(k)] + ' — ' : '') + (s(a.name) || k), desc: k === 'customer_welcome' ? 'Trial (owner 12/16): ONLY the welcome text (+ e-mail) with the portal link goes by itself. Its appointment notices, new-time / cancelled texts, the 1-hour reminder and the "new project" text stay held — staff send them by hand.' : s(a.desc), on: !!settings[k] }; }),
    off: SWITCH_OFF.map(function(k){ const a = A.BY[k] || {}; return { key: k, name: s(a.name) || k, desc: s(a.desc), on: !!settings[k] }; }),
    january: { from: cd, until: januaryEndOf(st), fromAt: startUtc(cd), untilAt: midnightUtc(januaryEndOf(st)), isDefault: !s(cut.januaryEnd),
      say: 'From ' + nice(cd) + ', 9:00 AM, to ' + nice(januaryEndOf(st)) + ' (12:00 AM Central) every automatic customer text or e-mail waits on ✅ Approvals for a person. Still at once: STOP / HELP replies, sign-in codes / password resets / sign-up confirmations, emergency texts, the missed-call text-back and text auto-answers. An appointment notice not approved before the appointment expires. From then on they go by themselves; a January card never does.' },
    cutoff: { date: cd, at: midnightUtc(cd), tz: TZ, isDefault: !s(cut.date), by: s(cut.by), setAt: s(cut.setAt),
      say: 'Nothing dated before ' + nice(cd) + ', 12:00 AM Central (an invoice, a payment, an estimate or contract sent, a finished job, a request, a paper, an approval card) is ever e-mailed or texted to a customer. It stays in the portal and in the CRM.' },
    steps: ['A portal link for every open job that has none (nothing is sent by this)', '⏸ Data-entry mode OFF — e-mails and texts go out again', 'Staff and sub automations stay as they are set (nothing new turns on)', 'ON: customer portal publishing, and for customers ONLY the 👋 welcome text with the portal link (a trial). OFF: every other automatic customer e-mail or text (listed below) — updates go in the portal, or staff send them by hand', 'The day before: one 📣 announcement to every staff member in the CRM', 'January (to ' + januaryEndOf(st) + '): every automatic customer text / e-mail waits on ✅ Approvals for a person; then they go by themselves'],
    replaces: 'Data-entry mode ends with the go-live (the earlier plan said Jan 3, 2027 — the owner now says ' + SD.LABEL + ', 9 AM). Owner 12/16: customers get only the welcome text by itself; everything else for customers lives in the portal or is sent by hand.',
    backfill: { state: s(bf.state) || 'waiting', n: +bf.n || 0, at: s(bf.at), undoneAt: s(bf.undoneAt), undoneBy: s(bf.undoneBy), undone: +bf.undone || 0 },
    golive: { state: s(gl.state) || 'planned', n: +gl.n || 0, doneAt: s(gl.doneAt), switched: Array.isArray(gl.switched) ? gl.switched : [] },
    announce: obj(st.announce), log: arr(st.log).slice(0, 30) };
}
async function admin(op, body, who){
  const at = new Date(_D.now()).toISOString(), by = s(who && (who.name || who.email)) || 'admin';
  const st = await readState();
  if (op === 'date') {
    const d = s(body && body.date); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < DEFAULT_DATE) return { ok: false, code: 400, error: 'Messages to customers start ' + SD.FULL + ', 9 AM. Pick that day or a later one.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !midnightUtc(d)) return { ok: false, code: 400, error: 'Pick a date (YYYY-MM-DD).' };
    if (Date.parse(midnightUtc(d)) <= _D.now()) return { ok: false, code: 400, error: 'Pick a date in the future.' };
    if (obj(st.golive).state === 'done') return { ok: false, code: 409, error: 'The go-live already ran.' };
    st.plan = { date: d, cancelled: false, by: by, setAt: at }; logAdd(st, 'Go-live date set to ' + d + '.', by, at);
  } else if (op === 'cancel') {
    if (obj(st.golive).state === 'done') return { ok: false, code: 409, error: 'The go-live already ran.' };
    st.plan = Object.assign({}, obj(st.plan), { cancelled: true, by: by, setAt: at }); logAdd(st, 'Go-live cancelled — nothing switches on by itself.', by, at);
  } else if (op === 'resume') {
    st.plan = Object.assign({}, obj(st.plan), { cancelled: false, by: by, setAt: at }); logAdd(st, 'Go-live planned again for ' + planOf(st).date + '.', by, at);
  } else if (op === 'cutoff') {   /* patch GOLIVE2: the go-live cutoff — admin only (automations.js checks the role), logged */
    const d = s(body && body.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !midnightUtc(d)) return { ok: false, code: 400, error: 'Pick a date (YYYY-MM-DD).' };
    const was = cutoffDateOf(st);
    st.cutoff = Object.assign({}, obj(st.cutoff), { date: d, by: by, setAt: at }); logAdd(st, 'Go-live cutoff changed from ' + was + ' to ' + d + ' (12:00 AM Central).', by, at);
    await writeState(st); resetCutoff(); try { await loadCutoff(true); } catch (e) {}
    return view();
  } else if (op === 'january') {   /* patch GOLIVE2 JANUARY: when "everything automatic waits for a person" ends — admin only, logged */
    const d = s(body && body.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !midnightUtc(d)) return { ok: false, code: 400, error: 'Pick a date (YYYY-MM-DD).' };
    if (d <= cutoffDateOf(st)) return { ok: false, code: 400, error: 'The end must be after the go-live cutoff (' + cutoffDateOf(st) + ').' };
    const was = januaryEndOf(st);
    st.cutoff = Object.assign({}, obj(st.cutoff), { januaryEnd: d, januaryBy: by, januarySetAt: at }); logAdd(st, '"Everything automatic waits for approval" now ends ' + d + ' (was ' + was + '), 12:00 AM Central.', by, at);
    await writeState(st); resetCutoff(); try { await loadCutoff(true); } catch (e) {}
    return view();
  } else if (op === 'undo-backfill') {
    const bf = obj(st.backfill); if (bf.state !== 'done' && bf.state !== 'running') return { ok: false, code: 409, error: 'Nothing to undo.' };
    const n = await _D.revokeTag(BACKFILL_TAG);
    st.backfill = Object.assign({}, bf, { state: 'undone', undoneAt: at, undoneBy: by, undone: n }); logAdd(st, 'Undo: ' + n + ' portal link' + (n === 1 ? '' : 's') + ' made for the active jobs turned off.', by, at);
  } else return { ok: false, code: 400, error: 'Unknown go-live action.' };
  await writeState(st);
  return view();
}
module.exports = { SWITCH_CUST, SWITCH_SUB, SWITCH_STAFF, TRIAL_KINDS, trialBlocks, TRIAL_SAY, groupOf, welcomeApprOn, alwaysCardOf, JANUARY_END, januaryEndOf, januaryEndMs, januaryEndDay, inJanuary, centralAt, auto, approvedSend, autoOf, januaryCard, expireCards, janLabel,
  KEY, TZ, DEFAULT_DATE, SWITCH, SWITCH_OFF, GOLIVE_AT, cutoffMs, startMs, cutoffDay, loadCutoff, resetCutoff, whenMs, earliest, isOld, live, withSource, sourceOf, refuseSend, cutoffDateOf, BACKFILL_TAG, GOLIVE_TAG, BATCH, _D, midnightUtc, localDay, isActive, isOpen, jobsWanted, planOf, announceText, staffRecipients, tick, view, admin };
