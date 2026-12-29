/* netlify/functions/_lib/autoappr.js — patch AUTOAPPROVE (owner 12/2: "I wouldn't say never but Feb 1 let's start doing
   automatically after 24 hours with no approval by admin or office").

   The rules (pure: no network, no clock of its own — every caller passes nowMs):
     * From the start date (default 2027-02-01, Central), an item on ✅ Approvals (gc_kv gc_approval_queue, status 'waiting')
       that nobody approved, rejected or held goes out by itself 24 hours (the admin setting "hours") after it ENTERED the list
       (createdAt), exactly as if it had been approved. patch GOLIVE2 (owner 12/4): ONLY an item CREATED on / after the start
       date (00:00 Central) — a card that came in before it (a January card still waiting on Feb 1) never goes by itself; it
       stays for a person to approve or dismiss (the old "counts from the start date → everything Tue Feb 2 8 AM" is gone).
     * Weekends and after hours: the owner's standing rule is no weekend notifications. A due time on Saturday / Sunday, or
       outside 8:00 AM–6:00 PM Central, moves to the next weekday 8:00 AM Central.
     * Never by itself ("needs a person"): the admin setting's exclusion list (defaults all ON) —
         price   💲 price changes (they keep their own 48 h admin → office / estimator rule);
         ads     paid-ads drafts and anything that spends money;
         payments payments and refunds (credits, payouts, charges);
         security items flagged security (and staff access / sign-in / portal sign-ups);
         legal   items flagged legal;
       and always (GOLIVE2): the job-paid thank-you + Google review request (kind thank_you — a person always approves it) and a
       lead's first e-mail (lead_first_contact — never a day late); a lead-source card (lead_source / lead_source_adj, patch LEADSRC);
       patch ESTREVIEW (owner 12/13): the estimate follow-up texts on day 3 and 7 (estimate_followup) and the signed-estimate kickoff
       cards (deposit invoice draft, welcome note, draft schedule — meta.kickoff);
       and always: an item a person put ⏸ On hold, a rejected one (it is not waiting), owner money / permission kinds
       (office-kinds.js isAdminOnly: payroll, offer letters, referral credits, ad spend …), an item a PM approved as "don't
       send", the sub-contact card (someone must pick what to share), and one whose automatic send already failed once.
     * ⏸ Data-entry mode holds everything (the caller checks pause.isPaused before calling due()).
     * The reminder: about 4 hours before an item goes, the admins and the office are told ONCE per batch (items going out at
       the same minute): "3 items go out automatically at 2:00 PM unless you stop them". Weekdays 7 AM–6 PM Central only.
   patch APPRINBOX (owner 12/13): + NEVER anything customer-facing (apprrisk.js autoBlock; allowlist: lead_good_text), subs /
   suppliers wait (exclude.outside), High risk never.
   patch INSREVIEW (owner decision 12/13, insurance review #5) — THE ONE PER-KIND SERIES EXCEPTION (an explicit allowlist, not a general rule):
     SERIES_AUTO lists the only kinds where a PERSON approving the FIRST card of a series lets the later messages of that same series go
     out by themselves. Today it holds exactly one kind:
       adjuster_followup — the 7-day adjuster follow-ups of one claim (field-auto.js, switch adjuster_followups, OFF until data-entry mode
       ends). The FIRST follow-up per claim (and per thing asked: supplement / depreciation) is an ✅ Approvals card for the claim's PM. Once
       a person approved and sent it, follow-up 2, 3 … go every 7 days by themselves while the claim stays unanswered; they stop when the
       adjuster replies (claims@ mail filed on the claim) or the claim moves (a phase change, the supplement / depreciation answered).
     seriesMaySend(kind, firstCard) is true ONLY for a kind on that list AND a first card that a person approved (status sent, no
     autoApproved, no approval step marked auto). A 24 h auto-approval or an auto-approve rule never starts a series. Nothing else changes:
     the first card itself never goes by itself (apprrisk.js: an adjuster is customer-facing). index.html carries the same list
     (window._gcAutoAp.SERIES_AUTO / seriesMaySend).
   Settings: gc_kv "gc_appr_auto" = { on, start: 'YYYY-MM-DD', hours, exclude: { price, ads, payments, security, legal } }
   (Admin settings → ✅ Approvals; only an admin may change it — portal.js op 'auto_cfg_set').
   index.html (patch AUTOAPPROVE, window._gcAutoAp) carries the same time rules for the "Goes out automatically …" line;
   tools/tests/test_AUTOAPPROVE.mjs checks that both agree. */
'use strict';
const TZ = 'America/Chicago';
const KEY = 'gc_appr_auto';
const NOTE = 'Auto-approved after 24 h (no answer)';
const DEFAULTS = { on: true, start: '2027-02-01', hours: 24, exclude: { price: true, ads: true, payments: true, security: true, legal: true, outside: true } };   /* APPRINBOX: + outside (subs / suppliers wait — an admin may turn it off) */
const OPEN_H = 8, CLOSE_H = 18, REMIND_MS = 4 * 3600e3, REMIND_OPEN_H = 7;
const EXCL_LABEL = { price: '💲 price change', ads: 'paid ads / spends money', payments: 'payment or refund', security: 'security', legal: 'legal',
  hold: '⏸ on hold', review: 'thank-you / review request — a person always approves it', late: 'a lead reply is never sent a day late', january: 'a January card — a person approves or dismisses it', adminOnly: 'owner money / permission decision', noSend: 'a PM asked not to send it', choice: 'someone must pick what to share', estimator: 'a bid with no PDF — the estimator decides', failed: 'the automatic send failed', leadsrc: 'lead-source decision — the Owner / Admin always answers it',
  estfollow: 'estimate follow-up text (day 3 / 7) — a person always approves it (owner 12/13)', kickoff: 'signed-estimate kickoff (deposit / welcome / schedule) — the PM approves it', record: 'a record change — always a person',
  customer: 'goes to a customer / GC / adjuster / the public — a person always approves it (owner 12/13)', outside: 'goes to a sub or supplier — waits for a person', high: 'high risk — always a person, one at a time', trust: 'a person’s own click / a trusted (Automatic) action — never waits' };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── settings ── */
function cfgOf(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  v = v && typeof v === 'object' ? v : {};
  const ex = Object.assign({}, DEFAULTS.exclude);
  if (v.exclude && typeof v.exclude === 'object') Object.keys(ex).forEach(function(k){ if (typeof v.exclude[k] === 'boolean') ex[k] = v.exclude[k]; });
  const h = Number(v.hours);
  return { on: v.on !== false, start: /^\d{4}-\d{2}-\d{2}$/.test(s(v.start)) ? s(v.start) : DEFAULTS.start,
    hours: isFinite(h) && h >= 1 && h <= 336 ? Math.round(h) : DEFAULTS.hours, exclude: ex,
    updatedBy: s(v.updatedBy), updatedAt: s(v.updatedAt) };
}
/* what an admin may save (anything else is refused) → { cfg } or { error } */
function cleanSet(body, cur){
  const c = cfgOf(cur), b = body && typeof body === 'object' ? body : {};
  if (b.on != null) c.on = b.on === true;
  if (b.start != null) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s(b.start)) || isNaN(Date.parse(s(b.start) + 'T12:00:00Z'))) return { error: 'The start date must look like 2027-02-01.' }; c.start = s(b.start); }
  if (b.hours != null) { const h = Number(b.hours); if (!isFinite(h) || h < 1 || h > 336) return { error: 'Hours: a number from 1 to 336.' }; c.hours = Math.round(h); }
  if (b.exclude && typeof b.exclude === 'object') Object.keys(DEFAULTS.exclude).forEach(function(k){ if (typeof b.exclude[k] === 'boolean') c.exclude[k] = b.exclude[k]; });
  return { cfg: c };
}

/* ── the Central clock ── */
function parts(ms){
  const o = {};
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
    return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute };
  } catch (e) { const d = new Date(ms - 6 * 3600e3); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
}
function atCentral(y, mo, d, h, mi){
  const want = Date.UTC(y, mo - 1, d, h, mi || 0, 0); let g = want;
  for (let i = 0; i < 3; i++) { const p = parts(g), diff = want - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, 0); if (!diff) break; g += diff; }
  return g;
}
function wday(p){ return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); }   /* 0 Sunday … 6 Saturday */
function addDay(p, n){ const t = new Date(Date.UTC(p.y, p.mo - 1, p.d + n)); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
function startMs(cfg){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(cfgOf(cfg).start)); return m ? atCentral(+m[1], +m[2], +m[3], 0) : 0; }
function weekday(p){ const w = wday(p); return w >= 1 && w <= 5; }
/* a time on a weekday 8:00 AM–6:00 PM Central stays; anything else → the next weekday 8:00 AM Central */
function businessShift(ms){
  const p = parts(ms), mins = p.h * 60 + p.mi;
  if (weekday(p) && mins >= OPEN_H * 60 && mins < CLOSE_H * 60) return ms;
  let day = (weekday(p) && mins < OPEN_H * 60) ? p : addDay(p, 1);
  for (let i = 0; i < 7 && !weekday(day); i++) day = addDay(day, 1);
  return atCentral(day.y, day.mo, day.d, OPEN_H);
}
function active(cfg, nowMs){ const c = cfgOf(cfg); return c.on && nowMs >= startMs(c); }

/* ── which items never go by themselves → '' (it may) or the reason key ── */
const RE = {
  price: /price|pricechg/,
  ads: /(^|_)ads?($|_)|ad_?spend|addraft|mkt_ad|lsa|budget|boost|spend|payout/,
  payments: /refund|payout|payment(?!_reminder)|^pay$|^pay_(out|run|ment)|charge|refcredit|refgift|credit|^draw/,
  security: /security|access|password|login|(^|_)sign_?in($|_)|permission|staff|(^|_)roles?($|_)|portal_signup|token|2fa|mfa/,
  legal: /legal|attorney|lawyer|lawsuit|subpoena|demand_letter|dispute|lien_notice|notice_of_lien/
};
function flagsOf(x){ return arr(x && x.flags).map(function(f){ return low(f && typeof f === 'object' ? (f.id || f.kind || f.flag) : f); }); }
function excluded(x, cfg){
  const c = cfgOf(cfg), k = low(x && x.kind), m = (x && x.meta) || {}, fl = flagsOf(x), t = s(x && x.title);
  if (x && x.onHold) return 'hold';
  if (x && (x.byClick || x.trustAuto || x.trustRun)) return 'trust';   /* patch APPRTRUST: a person's own click / a trusted (Automatic) kind never waits for the 24 h rule */
  try { const hd = require('../../../cardsrc-core.js').holdFor(null, x); if (hd && hd.active) return 'hold'; } catch (e) {}   /* patch CARDSRC: hold words in a file name / the invoice notes */
  if (/thank_?you|review_req/.test(k)) return 'review';   /* patch GOLIVE2 */
  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */
  if (k === 'record_fix') return 'record';                 /* patch SRVJOBS: a record change (paid / archive / job link) — always a person */
  if (/^(jan_)?estimate_?follow/.test(k) || m.autoCard === 'estimate_followup' || m.auto === 'estimate_followup') return 'estfollow';   /* patch ESTREVIEW (owner decision 7): estimate follow-up texts (day 3 / 7) — ALWAYS a person */
  if (m.kickoff === true) return 'kickoff';               /* patch ESTREVIEW (owner decision 3): the signature kickoff cards — the PM approves */
  if (/^lead_source/.test(k) || m.leadSource === true) return 'leadsrc';
  if (m.neverAuto === true || k === 'mkt_spend' || k === 'mkt_postretry' || k === 'social_post' || k === 'soc_week' /* patch MKTEITHER */) return 'choice';   /* patch MKTTRENDS: ad spend suggestions, trend-timed posts and post retries wait for a person — never by themselves */   /* patch LEADSRC (owner 12/10): a lead-source decision is the owner's, never automatic */
  if (m.january === true) return 'january';                /* patch GOLIVE2 JANUARY: a card made in January — a person approves or dismisses it */
  if (c.exclude.price && (RE.price.test(k) || m.priceChange === true || /^💲/.test(t))) return 'price';
  if (c.exclude.ads && (RE.ads.test(k) || fl.indexOf('ad-spend') >= 0 || m.paidAds === true || m.spends === true || m.adSpend === true)) return 'ads';
  if (c.exclude.payments && (RE.payments.test(k) || m.payment === true || m.refund === true)) return 'payments';
  if (c.exclude.security && (RE.security.test(k) || fl.indexOf('security') >= 0 || m.security === true)) return 'security';
  if (c.exclude.legal && (RE.legal.test(k) || fl.indexOf('legal') >= 0 || m.legal === true)) return 'legal';
  try { if (require('./office-kinds.js').isAdminOnly(x)) return 'adminOnly'; } catch (e) {}
  if (x && x.noSendAsk) return 'noSend';
  if (k === 'sub_contact') return 'choice';
  if (k === 'bid_review') return 'estimator';
  if (k === 'sub_autoinvite') return 'choice';   /* patch SUBGROUPS2: an auto-invite waits for a person (the owner: "first land in ✅ Approvals") — never by itself */   /* patch BIDPDF2: a bid with no PDF waits for the estimator — never by itself */
  if (x && x.autoFailed) return 'failed';
  /* patch APPRINBOX (OWNER DECISION 12/13): keep the 24 h rule for INTERNAL items only — never anything that goes to a customer, GC,
     adjuster or the public (the one explicit exception: apprrisk.js AUTO_OK_CUSTOMER = lead_good_text); subs / suppliers wait unless an
     admin turns exclude.outside off; High risk never. Unreadable → fail closed (a person approves it). */
  try { const rk = require('./apprrisk.js').autoBlock(x, c); if (rk) return rk; } catch (e) { return 'customer'; }
  return '';
}
/* ── patch INSREVIEW: the per-kind series allowlist (see the header) ── */
const SERIES_AUTO = Object.freeze({ adjuster_followup: 'Depreciation follow-ups to the adjuster (every 7 days): only the first one per claim needs approval; the rest go by themselves while the adjuster has not answered', payment_reminder: 'Past-due invoice reminders: the office approves the FIRST reminder per invoice; the later steps of that invoice go by themselves (customer quiet hours; data-entry mode holds all of them until January 8)' });   /* patch MONEYREVIEW (owner 12/14, Review 6 decision 5): + payment_reminder (_lib/auto-ar.js) */
function personApproved(x){
  if (!x || typeof x !== 'object' || s(x.status) !== 'sent' || x.autoApproved) return false;
  const ap = arr(x.approvals); if (!ap.length) return false;
  return !ap.some(function(a){ return !a || a.auto === true || low(a.role) === 'auto' || /auto-?approved/i.test(s(a.by)); });
}
function seriesMaySend(kind, firstCard){
  const k = low(kind);
  if (!Object.prototype.hasOwnProperty.call(SERIES_AUTO, k)) return false;
  if (!firstCard || low(firstCard.kind) !== k) return false;
  return personApproved(firstCard);
}
/* when it goes by itself (ms), or 0 when it never does */
function dueAt(x, cfg){
  const c = cfgOf(cfg);
  if (!c.on || !x || x.status !== 'waiting' || excluded(x, c)) return 0;
  const made = Date.parse(s(x.createdAt)); if (!isFinite(made)) return 0;
  if (made < startMs(c)) return 0;   /* patch GOLIVE2: made before the start date → never by itself */
  return businessShift(made + c.hours * 3600e3);
}
function isDue(x, cfg, nowMs){ const d = dueAt(x, cfg); return !!d && active(cfg, nowMs) && d <= nowMs; }
/* the reminder for an item: ~4 h before it goes; weekdays 7 AM–6 PM Central (an 8:00 AM Monday item → 7 AM Monday) */
function remindNow(x, cfg, nowMs){
  if (x && x.autoRemindedAt) return false;
  const d = dueAt(x, cfg); if (!d || !active(cfg, nowMs) || nowMs >= d || nowMs < d - REMIND_MS) return false;
  const p = parts(nowMs); return weekday(p) && p.h >= REMIND_OPEN_H && p.h < CLOSE_H;
}

/* ── words ── */
function fmt(ms, o){ try { return new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: TZ }, o)); } catch (e) { return new Date(ms).toISOString(); } }
function timeL(ms){ return fmt(ms, { hour: 'numeric', minute: '2-digit' }); }
function sameDay(a, b){ const p = parts(a), q = parts(b); return p.y === q.y && p.mo === q.mo && p.d === q.d; }
/* "Mon 2:00 PM" (a week or more ahead: "Mon Feb 1, 8:00 AM") */
function whenL(ms, nowMs){
  const far = nowMs != null && ms - nowMs > 6 * 864e5;
  return fmt(ms, { weekday: 'short' }) + ' ' + (far ? fmt(ms, { month: 'short', day: 'numeric' }) + ', ' : '') + timeL(ms);
}
function remindText(n, due, nowMs){
  return n + (n === 1 ? ' item goes' : ' items go') + ' out automatically at ' + timeL(due) + (sameDay(due, nowMs) ? '' : ' ' + fmt(due, { weekday: 'short' })) + ' unless you stop them';
}
function startL(cfg){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cfgOf(cfg).start); return m ? fmt(atCentral(+m[1], +m[2], +m[3], 12), { month: 'short', day: 'numeric' }) : ''; }
function noteFor(cfg){ return 'Auto-approved after ' + cfgOf(cfg).hours + ' h (no answer)'; }

module.exports = { TZ, KEY, NOTE, DEFAULTS, EXCL_LABEL, REMIND_MS, cfgOf, cleanSet, parts, atCentral, startMs, businessShift, active,
  excluded, dueAt, isDue, remindNow, whenL, timeL, remindText, startL, noteFor, SERIES_AUTO, seriesMaySend, personApproved };
