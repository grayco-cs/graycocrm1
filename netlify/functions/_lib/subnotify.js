/* ============================================================================
   GrayCo — ONE GATE FOR EVERY NOTICE TO A SUB OR SUPPLIER (patch SUBQUIET).   netlify/functions/_lib/subnotify.js

   Owner (12/9): "Don't send a bunch of e-mails to subs. They use the portal — don't bombard their e-mail, just when it's urgent."

   send(n) — every automatic sub / supplier notice goes through here (bid site, sub portal, papers, schedule, payment):
     1. PORTAL, ALWAYS: the notice is saved for the sub (sp_rows 'duenotes', the bid site's 🔔 Reminders and the sub portal's
        📋 Jobs to bid read it; a job-less one shows on top too). A sender that already shows it in the portal (its own 🔔 row,
        the sub portal thread, the papers banner) passes portalDone: true.
     2. E-MAIL / TEXT ONLY WHEN URGENT: urgent(kind, ctx, settings) — the Owner's list (⚙ Admin → 📬 Urgent for subs, gc_kv
        "gc_sub_urgent"); every kind that is not on it, or whose condition is not met, stays portal-only.
        Transactional kinds (a password reset, a sign-up / sign-in code, "you are approved", a coworker's join link) always go —
        the person just asked for them.
        Exception (Owner-editable, ON by default): a person with no portal account at all (nothing to sign in to) still gets the
        e-mail — the portal cannot reach them.
     3. AT MOST ONE non-transactional e-mail per sub per day (and one text): a second urgent notice the same day waits in the
        queue and goes in ONE bundled e-mail the next morning. Quiet hours (6 PM – 7 AM Central by default): no text —
        it waits for 7 AM (an urgent e-mail still goes; the bundled digest waits for 7 AM too). The queue (gc_kv "gc_sub_notify") is sent by sub-notify-scheduled.js (hourly) — flush().
   Never a customer: only the addresses / numbers the sender passes (subs and suppliers); nothing about a customer is added.

   patch INVITEHOLD (owner 12/10: "when i invite people after 6pm on bid site send that invite 7 am the next day not at 10 pm lol"):
     every BID-SITE notice (the 'Bids' kinds: invites, re-invites, plans posted, addenda, bid-due reminders, Q&A answers, bid notes,
     award / not awarded …) is held in the same quiet hours — the e-mail too, not only the text — and goes at 7:00 AM Central (the
     sub-notify-scheduled run at :02 each hour; quiet hours from the Owner's 📬 Urgent for subs, 6 PM – 7 AM by default; the Central
     clock with daylight saving). 2 AM → that same morning. Weekends: a bid invite waits for Monday 7:00 AM (INVITEMON, below); the other bid-site notices: 7–6 every day.
     Transactional sends (sign-in / password links the person asked for) still go at once.
     SUB_BID_HOLD_OFF=1 on Netlify turns this e-mail hold off (texts keep the quiet hours, as before).
     · out.sendsAt — when a held notice goes; n.inviteId → the invite row is stamped (sendsAt) and, when it goes, mailedAt.
     · each queued item is sent ONCE: a run marks it "sending" (compare-and-set) before it sends, and takes it off after; one a run
       is still sending is never picked up by another run or by "Send now" (a stale one is dropped and logged — never sent twice).
     · before a held item goes it is checked (checkItem): its invite removed (archived) → not sent; its bid job deleted → not sent;
       every check added with addCheck(fn) (fn(item) → '' or the reason) and an optional _lib/subblock.js holdCheck(item) → not sent.
     · sendNow({ inviteId | ids }) — staff's "Send now" on the invite row: those items go now (no cap), once.

   n = { kind, to: e-mail | [e-mails], phone?, subject, html, text? (the text body), title?, body? (portal words), link?, jobId?,
         userId? (bid-site account), subId? (CRM sub), lang?, ref? (dedupe id), ctx? (facts for the rule), portalDone?,
         send?(to, subject, html) → ok, sendText?(phone10, body) → { ok } }
   → { urgent, transactional, portal, mail: 'sent'|'queued'|'portal'|'failed'|'none', text: same, why }
   mail(kind, to, subject, html, opts) → true only when an e-mail went out now (the old sendMail answer).
   Shared: unreleased senders (bid items posting, plans posted) call send() / mail() with their kind.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_urgent', QKEY = 'gc_sub_notify';
/* [kind, group, urgent by default, label, the rule in plain words] */
const KINDS = [
  ['bid_invite', 'Bids', 1, 'Bid invite (a sub we picked for the job)', 'Only when GrayCo picked this sub for the job — never a mass "new public bid".'],
  ['bid_new_public', 'Bids', 0, 'New public bid posted', 'A bid job open to every sub in that trade.'],
  ['plans_posted', 'Bids', 0, 'Plans / bid items posted', 'Plans or bid items added to a job they asked about.'],
  ['bid_due', 'Bids', 1, 'Bid due reminder', 'Only when the bid is due within 24 hours AND the sub said "I\'m bidding" AND has not sent a bid.'],
  ['addendum', 'Bids', 1, 'Addendum / due date changed', 'Only when it changes the scope or the due date AND the sub is bidding (said "I\'m bidding" or already bid).'],
  ['bid_intent', 'Bids', 1, 'Are you bidding? (one nudge)', 'patch INVONCE: once per sub per bid job — downloaded and no answer (2 days after the first download or 5 days before due, whichever first), or only viewed with the bid due within 7 days. Three one-tap answer links. Never after the due date or once they answered.'],
  ['bid_update', 'Bids', 0, 'Bid job update', 'A general update on a bid job (details, bidding closed / open).'],
  ['qa_answer', 'Bids', 0, 'Question answered', 'GrayCo\'s answer to a bid question (to every bidder or to the one who asked).'],
  ['bid_note', 'Bids', 0, 'Note / question on their bid', 'GrayCo asks about a scope line or comments on their bid.'],
  ['award', 'Bids', 1, 'Award — you got the job', 'Their bid / quote was accepted.'],
  ['not_awarded', 'Bids', 0, 'Not awarded / job lost', 'We used another bid, or GrayCo did not win the project.'],
  ['schedule_change', 'Work', 1, 'Schedule change', 'Only when the work it changes is within the next 72 hours.'],
  ['schedule_reminder', 'Work', 0, 'Schedule reminder', 'The evening-before / start-of-day reminder and the first-day portal text.'],
  ['message', 'Work', 0, 'Message / site note from GrayCo', 'A message in their job thread (site notes, PO questions, schedule confirmations).'],
  ['scope_sent', 'Work', 0, 'Scope / PO / change order to review', 'A scope, PO or change order posted for them, or added to a job.'],
  ['sign_request', 'Work', 0, 'Paper to sign', 'A paper posted in their portal with ✍️ Needs signature.'],
  ['materials', 'Work', 0, 'Materials request', 'A materials request or answer.'],
  ['paper_expired', 'Papers', 1, 'Paper expiring in 7 days / expired (COI / WC / license / W-9)', 'Owner 12/14: 7 days before, on the day, then weekly while expired — e-mail + text (text only with Twilio). An expired COI on an active job: no new dates, pay held.'],
  ['paper_expiring', 'Papers', 0, 'Paper expiring soon', '30 and 14 days before — a portal notice only (the banner says it until it is fixed).'],
  ['paper_denied', 'Papers', 0, 'Paper not accepted', 'GrayCo did not accept an uploaded COI / W-9.'],
  ['paper_request', 'Papers', 0, 'W-9 / COI request', 'A bid waiting on papers, or a request for a W-9 / COI.'],
  ['payment_problem', 'Pay', 1, 'Payment problem', 'Something stops their payment (an invoice sent back, a check problem).'],
  ['lien_waiver', 'Pay', 1, 'Lien waiver to sign (needed to get paid)', 'The automatic waiver request — the waiver is in their GrayCo Portal to sign (this e-mail is the notice), and they are not paid without it.']
];
const TRANSACTIONAL = { password_reset: 1, signup_confirm: 1, signin_code: 1, account_approved: 1, team_join: 1 };
const BY = {}; KINDS.forEach(function(k){ BY[k[0]] = { kind: k[0], group: k[1], on: !!k[2], label: k[3], rule: k[4] }; });
/* patch INVITEHOLD: the bid site's notices — the e-mail waits in quiet hours too */
function bidKind(kind){ return !!(BY[s(kind)] && BY[s(kind)].group === 'Bids'); }
const DEF = { kinds: {}, quietFrom: 18, quietTo: 7, cap: 1, noPortalMail: true };
KINDS.forEach(function(k){ DEF.kinds[k[0]] = !!k[2]; });

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function phone10(v){ const d = s(v).replace(/\D/g, ''); const t = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return t.length === 10 ? t : ''; }
function hourOk(v, d){ const n = parseInt(v, 10); return isFinite(n) && n >= 0 && n <= 23 ? n : d; }
function clean(v){
  v = obj(v); const k = obj(v.kinds), out = { kinds: {} };
  KINDS.forEach(function(x){ out.kinds[x[0]] = typeof k[x[0]] === 'boolean' ? k[x[0]] : !!x[2]; });
  out.quietFrom = hourOk(v.quietFrom, DEF.quietFrom); out.quietTo = hourOk(v.quietTo, DEF.quietTo);
  const c = parseInt(v.cap, 10); out.cap = isFinite(c) && c >= 1 && c <= 5 ? c : DEF.cap;
  out.noPortalMail = v.noPortalMail !== false;
  if (s(v.setBy)) { out.setBy = low(v.setBy); out.setAt = s(v.setAt); }
  return out;
}

/* ── the Central clock ── */
function hourC(ms){ try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)), 10) % 24; } catch (e) { return new Date(ms - 6 * 3600e3).getUTCHours(); } }
function dayC(ms){ try { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }
function quiet(ms, set){ set = set || DEF; const f = hourOk(set.quietFrom, 18), t = hourOk(set.quietTo, 7); if (f === t) return false; const h = hourC(ms); return f > t ? (h >= f || h < t) : (h >= f && h < t); }
/* patch INVITEHOLD: the next quietTo:00 Central (7:00 AM) — this morning's before it, else tomorrow's (daylight saving read from the time zone) */
function nextOpen(ms, set){
  set = set || DEF; const to = hourOk(set.quietTo, 7), CQ = require('./custquiet.js'), p = CQ.parts(ms);
  const d = new Date(Date.UTC(p.y, p.mo - 1, p.d + (p.h < to ? 0 : 1)));
  return CQ.atCentral(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), to);
}
/* patch INVITEMON (owner 12/24: "bid invites wait until Monday if in weekend … for us to assign or invite"): a bid INVITE to a sub made on
   Saturday or Sunday (or held Friday evening) goes Monday 7:00 AM Central. Every other notice as before; a person's "Send now" still sends it at once. */
function wkend(kind, ms){ if (s(kind) !== 'bid_invite') return false; const d = new Date(dayC(ms) + 'T12:00:00Z').getUTCDay(); return d === 0 || d === 6; }
function nextFor(kind, ms, set){ let at = nextOpen(ms, set); for (let i = 0; i < 3 && wkend(kind, at); i++) at = nextOpen(at, set); return at; }

/* ── patch BIDPATH SUB3 (owner 12/16: "Emails to subs only go 3 a day — if I have to group notifications together then do that, but max 3
   a day"). At most DAY_MAX (3) e-mails to one sub address per Central day, every kind together (invites, awards, updates / addenda,
   messages, bid confirmations, reminders — through send() here, and every other sub e-mail through mailguard's gateMail below):
     · the first NOW_MAX (2) go at once;
     · after that every notice waits in the queue (never dropped, kept in order, identical ones once) and goes in ONE grouped e-mail
       (a list of everything, with links) in slot 3 — at GROUP_HOUR (4 PM Central; the hourly run), or at once when a notice comes in
       after 4 PM, before the 6 PM – 7 AM hold; whatever comes after the 3rd goes in tomorrow's 7 AM group (it then counts for that day);
     · staff's "Send now" (admins) counts too: with 3 already gone it says it goes in tomorrow's group.
   Sign-in / reset / verify CODES are not notices: never counted, never held (CODE_KINDS; mailguard's own code check). ── */
const DAY_MAX = 3, NOW_MAX = 2, GROUP_HOUR = 16;
const CODE_KINDS = { password_reset: 1, signup_confirm: 1, signin_code: 1, team_join: 1 };
const slotAls = new (require('async_hooks').AsyncLocalStorage)();
function withSlot(fn, group){ return slotAls.run({ slot: true, group: !!group }, fn); }   /* this send already took its slot — mailguard does not count it again */
function inSlot(){ try { const b = slotAls.getStore(); return !!(b && b.slot); } catch (e) { return false; } }
function inGroup(){ try { const b = slotAls.getStore(); return !!(b && b.group); } catch (e) { return false; } }   /* a grouped e-mail: its items were deduped in the queue — not the 10-min repeat check */
function groupDue(ms, set){ return !quiet(ms, set) && hourC(ms) >= GROUP_HOUR; }
/* when today's grouped e-mail goes: 4 PM Central; after 4 PM → now; in the 6 PM – 7 AM hold → the next 7 AM */
function groupTime(ms, set){
  if (quiet(ms, set)) return nextOpen(ms, set);
  if (hourC(ms) >= GROUP_HOUR) return ms;
  const CQ = require('./custquiet.js'), p = CQ.parts(ms); return CQ.atCentral(p.y, p.mo, p.d, GROUP_HOUR);
}
function codeSend(fn){ try { return require('./mailguard.js').codeSend(fn); } catch (e) { return fn(); } }

/* ── the rule ── */
function num(v){ const n = Number(v); return v === '' || v == null || !isFinite(n) ? null : n; }
function hoursTo(ctx, ms){ const h = num(ctx.hoursLeft); if (h != null) return h; const t = Date.parse(s(ctx.dueAt || ctx.workAt)); return isFinite(t) ? (t - ms) / 3600e3 : null; }
/* is this notice urgent? (pure) */
function urgent(kind, ctx, set, ms){
  kind = s(kind); ctx = obj(ctx); set = set || DEF; ms = ms == null ? Date.now() : ms;
  if (TRANSACTIONAL[kind]) return true;
  if (!BY[kind] || !(set.kinds && set.kinds[kind])) return false;
  if (kind === 'bid_invite') return ctx.picked !== false && ctx.mass !== true;
  if (kind === 'bid_due') { const h = hoursTo(ctx, ms); return ctx.bidding === true && ctx.submitted !== true && h != null && h <= 24 && h > -1; }
  if (kind === 'addendum') return ctx.bidding === true && (ctx.scopeChanged === true || ctx.dueChanged === true);
  if (kind === 'schedule_change') { const h = hoursTo(ctx, ms); return h != null && h <= 72 && h > -24; }
  if (kind === 'paper_expired') { const d = num(ctx.days); return d == null || d <= 7; }   /* patch SUBREVIEW: 7 days before, the day, weekly after */
  return true;
}
function why(kind, ctx, set, ms){
  if (TRANSACTIONAL[kind]) return 'transactional';
  if (!BY[kind]) return 'unknown kind — portal only';
  if (!(set.kinds && set.kinds[kind])) return 'not on the urgent list — portal only';
  return urgent(kind, ctx, set, ms) ? 'urgent' : 'urgent kind, but not now (' + BY[kind].rule + ') — portal only';
}

/* ── deps (tests replace them) ── */
function HUB(){ return require('../subportal.js')._hub; }
function L(){ return require('../bid-inbox.js')._lib; }
function trade(fn){ try { return require('./custquiet.js').run('trade', fn); } catch (e) { return fn(); } }
const D = {
  now: function(){ return Date.now(); },
  readSettings: async function(){ return L().kvGet(KEY); },
  writeSettings: async function(v){ return L().kvCas(KEY, function(){ return v; }); },
  state: async function(){ return L().kvGet(QKEY); },
  cas: function(fn){ return L().kvCas(QKEY, fn); },
  /* the bid-site account for an e-mail → { id, approved } | null */
  account: async function(email){ const H = HUB(); const r = (await H.listRows([H.eq('collection', 'users'), H.eq('email', low(email))]))[0]; return r && r.data ? { id: s(r.id || r.data.id), approved: r.data.approved !== false, role: s(r.data.role) } : null; },
  portal: async function(rec){ const H = HUB(); await H.upsertRows([H.rowFor('duenotes', rec)], 'sub notices'); return true; },
  sendMail: async function(to, subject, html){ return trade(function(){ return HUB().sendMail(to, subject, html); }); },
  sendText: async function(ph, body){
    let from = ''; try { const S0 = require('./sms.js'); from = require('./smsroute.js').fromFor('subs', S0.settings(await L().kvGet(S0.SETTINGS_KEY)), process.env); } catch (e) {}
    return trade(function(){ return require('../missed-call.js')._test.sendSms(ph, body, from); });
  },
  optouts: async function(){ try { return obj(await require('./smsalert.js')._D.optouts()); } catch (e) { return {}; } },
  mailHtml: function(title, lines, button){ return HUB().mailHtml(title, lines, button); },
  esc: function(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
  bidsUrl: function(){ const v = s(process.env.BIDS_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; },
  /* patch INVITEHOLD: the bid-site rows a held item points at (null = not there; throws = cannot read → the item is NOT cancelled) */
  invite: async function(id){ const r = await HUB().getRow('invites', id); return r && r.data ? r.data : null; },
  job: async function(id){ const r = await HUB().getRow('jobs', id); return r && r.data ? r.data : null; },
  /* stamp the invite row: { sendsAt } held · { mailedAt } sent · { cancelled } dropped */
  markInvite: async function(id, patch){
    const H = HUB(), r = await H.getRow('invites', id); if (!r || !r.data) return false;
    const d = Object.assign({}, r.data);
    if (patch.sendsAt) { d.sendsAt = patch.sendsAt; d.mailQueuedAt = patch.at; delete d.mailCancelled; if (patch.why) d.sendsWhy = patch.why; }   /* + BIDPATH SUB3: 'grouped' */
    if (patch.mailedAt) { d.mailedAt = patch.mailedAt; d.mailedHow = patch.how || 'morning'; delete d.sendsAt; delete d.sendsWhy; }
    if (patch.textedAt) { d.textedAt = patch.textedAt; delete d.sendsAt; }
    if (patch.cancelled) { d.mailCancelled = { at: patch.at, why: patch.cancelled }; delete d.sendsAt; }
    await H.upsertRows([H.rowFor('invites', d)], 'sub notices'); return true;
  }
};
let CACHE = null;
async function settings(force){
  if (!force && CACHE && D.now() - CACHE.at < 60e3) return CACHE.v;
  let v; try { v = clean(await D.readSettings()); } catch (e) { v = clean(null); }   /* cannot read → the defaults (the Owner's list) */
  CACHE = { at: D.now(), v: v }; return v;
}
async function save(v, by){
  const nv = Object.assign(clean(v), { setBy: low(by), setAt: new Date(D.now()).toISOString() });
  await D.writeSettings(nv); CACHE = null; return clean(nv);
}
const ACC = new Map();
async function accountOf(email){
  const k = low(email); if (!okEmail(k)) return null;
  const c = ACC.get(k); if (c && D.now() - c.at < 60e3) return c.v;
  let v = null; try { v = await D.account(k); } catch (e) { v = undefined; }   /* unknown (cannot read) ≠ none */
  ACC.set(k, { at: D.now(), v: v }); if (ACC.size > 500) ACC.clear();
  return v;
}
function crypto(){ return require('crypto'); }
function hid(x){ return crypto().createHash('sha1').update(s(x)).digest('hex').slice(0, 20); }
function plain(html){ return s(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim(); }
function clip(t, n){ t = s(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

/* ── the queue (gc_kv gc_sub_notify = { mail: { <email>: day }, text: { <phone>: day }, q: [items], log: [] }) ── */
function load(v){ v = obj(v); return { mail: obj(v.mail), text: obj(v.text), q: arr(v.q), log: arr(v.log) }; }
async function claim(ch, key, cap, today){
  /* take today's slot for this sub (compare-and-set: two runs never both send) → true when it is ours */
  let mine = false;
  try {
    await D.cas(function(v){ const st = load(v), m = st[ch], cur = obj(m[key]); const n = cur.day === today ? (Number(cur.n) || 0) : 0;
      if (n >= cap) { mine = false; return undefined; } m[key] = { day: today, n: n + 1 }; mine = true; return st; });
  } catch (e) { mine = true; }   /* the store cannot be read → send (an urgent notice that goes is better than one that is lost) */
  return mine;
}
async function unclaim(ch, key, today){ try { await D.cas(function(v){ const st = load(v), cur = obj(st[ch][key]); if (cur.day !== today) return undefined; cur.n = Math.max(0, (Number(cur.n) || 1) - 1); st[ch][key] = cur; return st; }); } catch (e) {} }
async function enqueue(item, replace){
  try {
    await D.cas(function(v){ const st = load(v); const old = st.q.find(function(x){ return x.id === item.id; });
      if (replace && !old) return undefined;   /* patch INVONCE: nothing waiting any more (it went) → never a second message */
      if (old) { if (!replace || old.sending) return undefined; ['subject', 'html', 'title', 'body', 'link', 'lang'].forEach(function(k){ if (item[k] !== undefined) old[k] = item[k]; }); old.mergedAt = new Date(D.now()).toISOString(); return st; }   /* patch INVONCE: a trade added to a waiting invite re-writes that ONE message */
      st.q = st.q.concat([item]).slice(-1500); return st; });
    return true;
  } catch (e) { return false; }
}

/* ── send(n) ── */
async function send(n){
  n = obj(n); const kind = s(n.kind), ctx = obj(n.ctx), t = D.now(), today = dayC(t);
  const set = await settings(), trans = !!TRANSACTIONAL[kind];
  const emails = (Array.isArray(n.to) ? n.to : [n.to]).map(low).filter(okEmail).filter(function(e, i, a){ return a.indexOf(e) === i; });
  const ph = phone10(n.phone);
  const subject = clip(n.subject, 240), html = s(n.html);
  const title = clip(n.title || n.subject, 200), body = clip(n.body || plain(html), 600);
  const out = { kind: kind, urgent: urgent(kind, ctx, set, t), transactional: trans, portal: !!n.portalDone, mail: 'none', text: 'none', why: why(kind, ctx, set, t), to: emails.length };
  /* QUIETTEXT step B: ⚙ Admin → 📱 Texts & e-mails — this kind's mode (auto = as above · email · text · bell = portal only · off);
     a required kind (sign-in / reset, lien waiver, payment problem, paper expired) is locked on auto; the sub cap (2 a day) below */
  let pm = 'auto', ST = null, sset = null;
  if (!trans) { try { ST = require('./stafftext.js'); sset = await ST.settings(); pm = ST.subMode(sset, kind); } catch (e) { pm = 'auto'; ST = null; } }
  const capOn = !!(ST && !ST.noCap(ST.subRow(kind)) && !n.now);   /* a person's own send (an invite, a message, Send now) is never capped — texts only now (BIDPATH SUB3: an e-mail over the limit is grouped, never dropped to the portal) */
  out.mode = pm;
  if (pm === 'off') { out.why = 'off in 📱 Texts & e-mails — no e-mail / text (their portal list still shows it)'; pm = 'bell'; out.mode = 'off'; }   /* a sub's portal is their own inbox, not outreach */
  /* patch INVITEHOLD: what a held item carries (the invite / bid job it is for — checked again before it goes) */
  const held = {}; if (s(n.jobId)) held.jobId = s(n.jobId); if (s(n.inviteId)) held.inviteId = s(n.inviteId);
  if (s(n.subId)) held.subId = s(n.subId); if (s(n.userId)) held.userId = s(n.userId);   /* patch SUBREPLY: who it is for (the reply address of a held e-mail) */
  const SR = require('./subreply.js'), mctx = SR.ctxForNotice(n, bidKind(kind));   /* patch SUBREPLY: From bids@ / portal@ + the reply address the CRM reads */
  const satSun = !n.now && wkend(kind, t), bidHold = !trans && bidKind(kind) && (quiet(t, set) || satSun) && s(process.env.SUB_BID_HOLD_OFF) !== '1';   /* SUB_BID_HOLD_OFF=1 (Netlify): the bid-site e-mail hold is off — e-mails go at once, as before */
  out.sendsAt = new Date(nextFor(kind, t, set)).toISOString();   /* quiet → this / next 7 AM; capped (one e-mail a day) → tomorrow's 7 AM */
  /* 1. the portal, always (the transactional ones answer the person's own request — nothing to keep) */
  if (!trans && !n.portalDone) {
    for (const e of emails.length ? emails : ['']) {
      const acc = e ? await accountOf(e) : null;
      const uid = s(n.userId) || (acc && acc.id) || (e ? 'e:' + e : (s(n.subId) ? 's:' + s(n.subId) : ''));
      if (!uid) continue;
      const rec = { id: 'sn_' + hid(kind + '|' + uid + '|' + s(n.ref || n.jobId) + '|' + (n.ref ? '' : subject)), jobId: s(n.jobId), userId: uid, email: e, step: 'sn:' + kind, kind: kind, due: '', why: '',
        title: title, body: body, link: s(n.link), at: new Date(t).toISOString(), urgent: out.urgent, readAt: '' };
      try { if (await D.portal(rec)) out.portal = true; } catch (e2) { out.portalError = s(e2 && e2.message).slice(0, 120); }
    }
  }
  /* 2. the e-mail */
  let mailWant = out.urgent;
  if (pm === 'bell' || pm === 'text') mailWant = false; else if (pm === 'email') mailWant = true;   /* QUIETTEXT step B */
  if (!mailWant && !trans && set.noPortalMail && emails.length && !n.portalDone && !s(n.subId) && !s(n.userId)) {
    /* nobody to sign in as: the portal cannot reach them → the e-mail (still capped) */
    let none = true; for (const e of emails) { const a = await accountOf(e); if (a !== null) { none = false; break; } }
    if (none) { mailWant = true; out.why = 'no portal account — e-mail instead'; }
  }
  if (emails.length && subject && html) {
    if (!mailWant) out.mail = 'portal';
    else if (trans) {
      const go = function(){ return SR.within(mctx, function(){ return (n.send || D.sendMail)(emails.length === 1 ? emails[0] : emails, subject, html); }); };
      let ok = false; try { ok = !!(await (CODE_KINDS[kind] ? codeSend(go) : go())); } catch (e) { ok = false; }   /* patch BIDPATH SUB3: a code never counts */
      out.mail = ok ? 'sent' : 'failed';
    } else {
      const res = [], groupNow = [];
      for (const e of emails) {
        const item = Object.assign({ id: 'q_' + hid(kind + '|' + e + '|' + subject + '|' + s(n.ref)), ch: 'mail', key: e, kind: kind, subject: subject, html: html.slice(0, 60000), title: title, body: body, link: s(n.link), at: new Date(t).toISOString(), lang: s(n.lang) }, held);
        /* quiet hours hold texts only — an urgent e-mail goes at once (the owner: "6 PM – 7 AM: no texts") */
        /* patch INVITEHOLD: … except a bid-site notice: its e-mail waits for 7:00 AM too (owner 12/10) */
        if (bidHold || (n.merge && s(n.ref))) { res.push(await enqueue(Object.assign({}, item, { sendsAt: out.sendsAt, why: 'quiet' }), !!n.merge) ? 'queued' : 'failed'); continue; }   /* patch INVONCE: n.merge = the invite is still waiting → the same message, re-written */
        /* patch BIDPATH SUB3: slots 1–2 go now; then the notice waits for the grouped e-mail (slot 3) — an award click counts too */
        if (!(await claim('mail', e, NOW_MAX, today))) {
          const ga = new Date(groupTime(t, set)).toISOString();
          res.push(await enqueue(Object.assign({}, item, { why: 'grouped', grouped: true, sendsAt: ga })) ? 'queued' : 'failed');
          out.held = out.held || 'grouped'; out.groupAt = ga; if (groupDue(t, set)) groupNow.push(res.length - 1); continue;
        }
        let ok = false; try { ok = !!(await withSlot(function(){ return SR.within(mctx, function(){ return (n.send || D.sendMail)(e, subject, html); }); })); } catch (x) { ok = false; }
        if (!ok) await unclaim('mail', e, today);
        res.push(ok ? 'sent' : 'failed');
      }
      for (const i of groupNow) { const r = await flushAddr(emails[i], 'group'); if (r.sent) { res[i] = 'sent'; out.grouped = true; } else if (r.full) out.groupAt = await resched([{ id: 'q_' + hid(kind + '|' + emails[i] + '|' + subject + '|' + s(n.ref)) }], t, set); }   /* 3 gone today → tomorrow's 7 AM group */   /* after 4 PM: the group goes at once */
      if (res.indexOf('queued') < 0 && out.held === 'grouped') { delete out.held; delete out.groupAt; }
      out.mail = res.indexOf('sent') > -1 ? 'sent' : res.indexOf('queued') > -1 ? 'queued' : res.length && res.every(function(x){ return x === 'portal'; }) ? 'portal' : 'failed';
      out.each = res;
    }
  }
  /* 3. the text — never in quiet hours (it waits for the morning), urgent only */
  if (ph && s(n.text)) {
    if (!trans && ((!out.urgent && pm !== 'text') || pm === 'bell' || pm === 'email')) out.text = 'portal';   /* QUIETTEXT step B: the mode */
    else if (!trans && capOn && !quiet(t, set) && !satSun && !(await ST.claimAud('sub', ph, sset)).ok) { out.text = 'portal'; out.capped = true; }   /* QUIETTEXT step B: the sub cap */
    else {
      const item = Object.assign({ id: 'q_' + hid('text|' + kind + '|' + ph + '|' + s(n.text)), ch: 'text', key: ph, kind: kind, text: clip(n.text, 600), at: new Date(t).toISOString() }, held);
      if (!trans && (quiet(t, set) || satSun)) out.text = await enqueue(item) ? 'queued' : 'failed';
      else if (!trans && !(await claim('text', ph, set.cap, today))) out.text = await enqueue(item) ? 'queued' : 'failed';
      else {
        let ok = false; try { const r = await (n.sendText || D.sendText)(ph, s(n.text)); ok = !!(r && (r.ok === true || r === true)); } catch (e) { ok = false; }
        if (!ok && !trans) await unclaim('text', ph, today);
        out.text = ok ? 'sent' : 'failed';
      }
    }
  }
  if (out.mail !== 'queued' && out.text !== 'queued') delete out.sendsAt;   /* patch INVITEHOLD */
  else if (out.held === 'grouped' && out.groupAt) out.sendsAt = out.groupAt;   /* patch BIDPATH SUB3 */
  else if (bidHold) out.held = 'quiet';
  else if (!out.held && out.text === 'queued' && (quiet(t, set) || satSun)) out.held = 'quiet';
  return out;
}
/* the old sendMail answer: true when an e-mail went out now */
async function mail(kind, to, subject, html, opts){
  const r = await send(Object.assign({}, opts || {}, { kind: kind, to: to, subject: subject, html: html }));
  return r.mail === 'sent';
}
/* "handled": sent, queued for the morning, or kept in the portal (a sender's "once" record can be written) */
function handled(r){ return !!r && (r.mail === 'sent' || r.mail === 'queued' || r.mail === 'portal' || (r.mail === 'none' && r.portal) || r.text === 'sent' || r.text === 'queued'); }

/* ── flush (sub-notify-scheduled.js, hourly): the queue → at most one bundled e-mail / text per sub per day ── */
function bundle(items){
  if (items.length === 1) return { subject: items[0].subject, html: items[0].html };
  const es = items.every(function(x){ return x.lang === 'es'; });
  const subject = (es ? 'GrayCo: ' + items.length + ' novedades para usted' : 'GrayCo: ' + items.length + ' updates for you');
  const lines = items.map(function(x){ return '<b>' + D.esc(x.title || x.subject) + '</b>' + (x.body ? '<br>' + D.esc(clip(x.body, 400)).replace(/\n/g, '<br>') : '') + (/^https:\/\//.test(s(x.link)) ? '<br><a href="' + D.esc(x.link) + '">' + (es ? 'Abrir' : 'Open') + '</a>' : ''); });
  lines.push(es ? 'Todo está también en su portal.' : 'Everything is in your portal too.');
  if (items.some(function(x){ return x.grouped; })) lines.unshift(es ? 'Para no llenar su correo, GrayCo junta sus avisos: como máximo 3 correos al día. Aquí está todo lo demás, en orden:' : 'To keep your inbox light, GrayCo groups its notices — at most 3 e-mails a day. Here is everything else, in order:');   /* patch BIDPATH SUB3 */
  return { subject: subject, html: D.mailHtml(es ? 'Novedades de GrayCo' : 'Updates from GrayCo', lines, { href: D.bidsUrl() + '/', label: es ? 'Abrir mi portal' : 'Open my portal' }) };
}
/* ── patch INVITEHOLD: a held item is checked before it goes, marked "sending" while it goes (never twice), then taken off ── */
const CHECKS = [];
function addCheck(fn){ if (typeof fn === 'function' && CHECKS.indexOf(fn) < 0) CHECKS.push(fn); return CHECKS.length; }
const STALE_MS = 15 * 60e3;
const JOB_CHECK = { bid_invite: 1, bid_new_public: 1, plans_posted: 1, bid_due: 1, addendum: 1, bid_update: 1, qa_answer: 1 };   /* a job taken off the bid site: these no longer make sense (an award still goes) */
/* '' = send it; else the reason it is NOT sent (a check that cannot read sends — an urgent notice that goes is better than one lost) */
async function checkItem(x){
  if (s(x.inviteId)) { try { const inv = await D.invite(s(x.inviteId)); if (!inv) return 'invite removed'; if (inv.archivedAt) return 'invite removed'; } catch (e) {} }
  if (s(x.jobId) && JOB_CHECK[s(x.kind)]) { try { const j = await D.job(s(x.jobId)); if (!j) return 'bid job removed'; if (j.deleted === true || /^(deleted|archived)$/i.test(s(j.status)) || s(j.archivedAt)) return 'bid job removed'; } catch (e) {} }
  try { const h = await require('./invonce.js').holdCheck(x, { invite: D.invite, account: accountOf }); if (h) return h; } catch (e) {}   /* patch INVONCE: a sub not approved in the portal → held */
  let hooks = CHECKS.slice(); try { const B = require('./subblock.js'); if (B && typeof B.holdCheck === 'function') hooks.push(B.holdCheck); } catch (e) {}   /* claude/subblock: a blocked sub */
  for (const fn of hooks) { let r = ''; try { r = s(await fn(Object.assign({}, x))); } catch (e) { r = ''; } if (r) return r; }
  return '';
}
/* mark the items pick(x) chose as sending (only ones nobody else is sending) → copies of the ones that are now ours */
async function take(pick, tag){
  let got = [];
  await D.cas(function(v){ const st = load(v), at = new Date(D.now()).toISOString(); got = [];
    st.q.forEach(function(x){ if (!x.sending && pick(x)) { x.sending = tag; x.sendingAt = at; got.push(JSON.parse(JSON.stringify(x))); } });
    return got.length ? st : undefined; });
  return got;
}
/* done: off the queue (+ one log line); back: not sent, waits again */
async function finish(done, back, log){
  const d = {}, b = {}; done.forEach(function(x){ d[x.id] = 1; }); back.forEach(function(x){ b[x.id] = 1; });
  await D.cas(function(v){ const st = load(v);
    st.q = st.q.filter(function(x){ return !d[x.id]; }); st.q.forEach(function(x){ if (b[x.id]) { delete x.sending; delete x.sendingAt; } });
    if (log) st.log = st.log.concat([log]).slice(-200);
    Object.keys(st.mail).forEach(function(k){ if (obj(st.mail[k]).day < dayC(D.now() - 7 * 864e5)) delete st.mail[k]; });
    Object.keys(st.text).forEach(function(k){ if (obj(st.text[k]).day < dayC(D.now() - 7 * 864e5)) delete st.text[k]; });
    return st; });
}
async function stampInvites(items, patch){
  const seen = {};
  for (const x of items) { const id = s(x.inviteId); if (!id || seen[id + x.ch]) continue; seen[id + x.ch] = 1;
    const p = Object.assign({ at: new Date(D.now()).toISOString() }, typeof patch === 'function' ? patch(x) : patch);
    try { await D.markInvite(id, p); } catch (e) {} }
}
/* send one group (one channel, one sub): the checks, then ONE bundled e-mail / text → { ok, sent: [], cancelled: [] } */
async function sendGroup(items, how){
  const go = [], cancelled = [];
  const hold = [];
  for (const x of items) { const why = await checkItem(x); if (/^hold:/.test(why)) hold.push(x); else if (why) cancelled.push(Object.assign(x, { cancelled: why })); else go.push(x); }   /* patch INVONCE: 'hold: …' stays queued */
  if (!go.length) return { ok: true, sent: [], cancelled: cancelled, back: hold, held: hold.length, nothing: true };
  const ch = go[0].ch, key = go[0].key; let ok = false, optedOut = false;
  if (ch === 'text') {
    const optout = await D.optouts().catch(function(){ return {}; });
    if (optout[key] || optout['+1' + key] || optout['1' + key]) { ok = true; optedOut = true; }   /* STOP: never texted — taken off the queue (it is in the portal) */
    else { try { const r = await D.sendText(key, clip(go.map(function(x){ return x.text; }).join(' · '), 600)); ok = !!(r && r.ok); } catch (e) { ok = false; } }
  } else { const b = bundle(go); try { ok = !!(await require('./subreply.js').within(groupCtx(go), function(){ return D.sendMail(key, b.subject, b.html); })); } catch (e) { ok = false; } }
  return { ok: ok, sent: ok ? go : [], back: (ok ? [] : go).concat(hold), held: hold.length || undefined, cancelled: cancelled, optedOut: optedOut, how: how };
}
/* patch SUBREPLY: a bundled e-mail — bids@ when every item is a bid notice; the job's reply address when they are all for one job + sub */
function groupCtx(go){
  const allBid = go.every(function(x){ return bidKind(x.kind); }), one = function(k){ const v = s(go[0][k]); return v && go.every(function(x){ return s(x[k]) === v; }) ? v : ''; };
  return allBid ? { kind: 'bids', bidJob: one('jobId'), bidUser: one('userId') } : { kind: 'portal', pid: go.every(function(x){ return !bidKind(x.kind); }) ? one('jobId') : '', subId: one('subId') };
}
function logLine(t, ch, r, how){
  return { at: new Date(t).toISOString(), ch: ch, n: r.sent.length, kinds: r.sent.map(function(x){ return x.kind; }).slice(0, 10), ids: r.sent.map(function(x){ return x.id; }).slice(0, 20),
    cancelled: r.cancelled.length ? r.cancelled.map(function(x){ return { id: x.id, kind: x.kind, why: x.cancelled }; }).slice(0, 20) : undefined, how: how, optedOut: r.optedOut || undefined };
}

/* ── flush (sub-notify-scheduled.js, hourly at :02): the queue → at most one bundled e-mail / text per sub per day ── */
async function flush(opts){
  opts = opts || {};
  const t = D.now(), today = dayC(t), set = await settings(true), out = { at: new Date(t).toISOString(), mailed: 0, texted: 0, waiting: 0, failed: 0, cancelled: 0 };
  if (quiet(t, set)) { out.quiet = true; return out; }
  let st = load(await D.state().catch(function(){ return null; }));
  /* a run that stopped while sending: dropped and logged — never sent a second time */
  const stale = st.q.filter(function(x){ return x.sending && t - Date.parse(x.sendingAt || 0) > STALE_MS; });
  if (stale.length) { await finish(stale, [], { at: new Date(t).toISOString(), stale: stale.map(function(x){ return { id: x.id, kind: x.kind }; }).slice(0, 20), why: 'stopped while sending — not sent again' }); st = load(await D.state().catch(function(){ return null; })); }
  const ready = st.q.filter(function(x){ return !x.sending && !wkend(x.kind, t); });   /* INVITEMON: an invite waits for Monday */
  if (!ready.length) return out;
  const groups = {}; ready.forEach(function(x){ const k = s(x.ch) + '|' + s(x.key); (groups[k] = groups[k] || []).push(x); });
  const tag = 'f' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  for (const g of Object.keys(groups)) {
    const ch = groups[g][0].ch, key = groups[g][0].key, cch = ch === 'text' ? 'text' : 'mail';
    /* patch BIDPATH SUB3: a grouped e-mail goes at 4 PM (or the next morning for yesterday's); quiet-hour holds go at 7 AM as before */
    if (cch === 'mail' && !groups[g].some(function(x){ return !x.grouped || groupDue(t, set) || dayC(Date.parse(s(x.at)) || t) < today; })) { out.waiting += groups[g].length; continue; }
    if (!(await claim(cch, key, cch === 'mail' ? DAY_MAX : set.cap, today))) { out.waiting += groups[g].length; if (cch === 'mail') await resched(groups[g], t, set); continue; }
    const ids = {}; groups[g].forEach(function(x){ ids[x.id] = 1; });
    const mine = await take(function(x){ return !!ids[x.id]; }, tag);
    if (!mine.length) { await unclaim(cch, key, today); continue; }   /* another run / "Send now" has them */
    const r = cch === 'mail' ? await withSlot(function(){ return sendGroup(mine, 'morning'); }, true) : await sendGroup(mine, 'morning');
    out.cancelled += r.cancelled.length;
    if (r.nothing || !r.ok) await unclaim(cch, key, today);
    if (!r.nothing && !r.ok) out.failed++;
    else if (!r.nothing && !r.optedOut) { if (ch === 'text') out.texted++; else out.mailed++; }
    await finish(r.sent.concat(r.cancelled), r.back || [], logLine(t, ch, r, 'morning'));
    if (r.sent.length) await stampInvites(r.sent, function(x){ return x.ch === 'text' ? { textedAt: new Date(D.now()).toISOString() } : { mailedAt: new Date(D.now()).toISOString(), how: 'morning' }; });
    if (r.cancelled.length) await stampInvites(r.cancelled, function(x){ return { cancelled: x.cancelled }; });
  }
  return out;
}
/* ── patch BIDPATH SUB3: the grouped e-mail for one sub address now (slot 3 — or tomorrow's first) ── */
const FULL_SAY = 'This sub already had 3 GrayCo e-mails today (the 3-a-day limit) — it goes in tomorrow\'s grouped e-mail at 7:00 AM.';
async function resched(items, t, set){
  const at = new Date(nextOpen(t, set)).toISOString(), ids = {}, atOf = function(x){ return x.kind === 'bid_invite' ? new Date(nextFor('bid_invite', t, set)).toISOString() : at; }; items.forEach(function(x){ ids[x.id] = 1; });
  try { await D.cas(function(v){ const st = load(v); let ch = false; st.q.forEach(function(x){ if (ids[x.id] && x.sendsAt !== atOf(x)) { x.sendsAt = atOf(x); ch = true; } }); return ch ? st : undefined; }); } catch (e) {}
  await stampInvites(items.filter(function(x){ return s(x.inviteId); }), function(x){ return { sendsAt: atOf(x), why: 'grouped' }; });
  return at;
}
async function flushAddr(e, how){
  e = low(e); const t = D.now(), today = dayC(t), set = await settings();
  if (!(await claim('mail', e, DAY_MAX, today))) return { sent: false, full: true };
  const mine = await take(function(x){ return x.ch === 'mail' && x.key === e && !wkend(x.kind, t); }, 'g' + t.toString(36) + Math.random().toString(36).slice(2, 6));
  if (!mine.length) { await unclaim('mail', e, today); return { sent: false }; }
  const r = await withSlot(function(){ return sendGroup(mine, how || 'group'); }, true);
  if (r.nothing || !r.ok) await unclaim('mail', e, today);
  await finish(r.sent.concat(r.cancelled), r.back || [], logLine(t, 'mail', r, how || 'group'));
  if (r.sent.length) await stampInvites(r.sent, function(){ return { mailedAt: new Date(D.now()).toISOString(), how: 'group' }; });
  if (r.cancelled.length) await stampInvites(r.cancelled, function(x){ return { cancelled: x.cancelled }; });
  return { sent: !!(r.ok && !r.nothing), n: r.sent.length };
}
function linkOf(html){ const m = /href="(https:\/\/(?:[a-z0-9-]+\.)*grayco-cs\.com[^"]*)"/i.exec(s(html)) || /href="(https:\/\/[^"]+)"/i.exec(s(html)); return m ? m[1].replace(/&amp;/g, '&') : ''; }
/* mailguard → every OTHER sub e-mail (not through send()): { go } | { queued, sendsAt } | { grouped (went in the group now) } */
async function gateMail(e, msg){
  e = low(e); msg = obj(msg);
  if (inSlot() || !okEmail(e)) return { go: true };
  const t = D.now(), today = dayC(t), set = await settings();
  if (await claim('mail', e, NOW_MAX, today)) return { go: true };
  const ga = new Date(groupTime(t, set)).toISOString(), html = s(msg.html || msg.text);
  const item = { id: 'g_' + hid(e + '|' + s(msg.subject) + '|' + hid(html)), ch: 'mail', key: e, kind: 'other', subject: clip(msg.subject, 240), html: html.slice(0, 60000), title: clip(msg.subject, 200),
    body: clip(plain(html), 600), link: linkOf(html), at: new Date(t).toISOString(), why: 'grouped', grouped: true, sendsAt: ga };
  if (!(await enqueue(item))) return { go: true };   /* the queue cannot be written → it goes (never lost) */
  if (groupDue(t, set)) { const r = await flushAddr(e, 'group'); if (r.sent) return { go: false, grouped: true }; if (r.full) { const at = await resched([item], t, set); return { go: false, queued: true, sendsAt: at }; } }
  return { go: false, queued: true, sendsAt: ga };
}

/* patch INVITEHOLD: staff's "Send now" on a held invite (sel = { inviteId } | { ids: [...] }) — those items go now, once (no cap, no quiet:
   a person pressed it; a text still meets the 7 PM – 7 AM text hold of _lib/custquiet.js) */
async function sendNow(sel){
  sel = obj(sel); const inv = s(sel.inviteId), want = {}; arr([]).concat(Array.isArray(sel.ids) ? sel.ids : []).forEach(function(i){ want[s(i)] = 1; });
  if (!inv && !Object.keys(want).length) return { ok: false, error: 'Which one?' };
  const t = D.now(), tag = 'n' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  const mine = await take(function(x){ return inv ? s(x.inviteId) === inv : !!want[x.id]; }, tag);
  if (!mine.length) return { ok: false, none: true, error: 'Nothing is waiting for that one any more (already sent?).' };
  const groups = {}; mine.forEach(function(x){ const k = s(x.ch) + '|' + s(x.key); (groups[k] = groups[k] || []).push(x); });
  const out = { ok: true, mailed: 0, texted: 0, cancelled: [], failed: 0 };
  for (const g of Object.keys(groups)) {
    /* patch BIDPATH SUB3: Send now counts toward the 3 a day — with 3 already gone it waits for tomorrow's 7 AM group */
    if (groups[g][0].ch !== 'text') {
      const today = dayC(t);
      if (!(await claim('mail', groups[g][0].key, DAY_MAX, today))) { await finish([], groups[g], null); await resched(groups[g], t, await settings()); out.full = true; out.ok = false; continue; }
      const r0 = await withSlot(function(){ return sendGroup(groups[g], 'now'); }, true);
      if (r0.nothing || !r0.ok) await unclaim('mail', groups[g][0].key, today);
      if (!r0.nothing && !r0.ok) { out.failed++; out.ok = false; } else if (!r0.nothing && !r0.optedOut) out.mailed++;
      r0.cancelled.forEach(function(x){ out.cancelled.push(x.cancelled); }); if (r0.held) out.held = (out.held || 0) + r0.held;
      await finish(r0.sent.concat(r0.cancelled), r0.back || [], logLine(t, 'mail', r0, 'now'));
      if (r0.sent.length) await stampInvites(r0.sent, function(){ return { mailedAt: new Date(D.now()).toISOString(), how: 'now' }; });
      if (r0.cancelled.length) await stampInvites(r0.cancelled, function(x){ return { cancelled: x.cancelled }; });
      continue;
    }
    const r = await sendGroup(groups[g], 'now');
    if (!r.nothing && !r.ok) { out.failed++; out.ok = false; }
    else if (!r.nothing && !r.optedOut) { if (groups[g][0].ch === 'text') out.texted++; else out.mailed++; }
    r.cancelled.forEach(function(x){ out.cancelled.push(x.cancelled); }); if (r.held) out.held = (out.held || 0) + r.held;   /* patch INVONCE */
    await finish(r.sent.concat(r.cancelled), r.back || [], logLine(t, groups[g][0].ch, r, 'now'));
    if (r.sent.length) await stampInvites(r.sent, function(x){ return x.ch === 'text' ? { textedAt: new Date(D.now()).toISOString() } : { mailedAt: new Date(D.now()).toISOString(), how: 'now' }; });
    if (r.cancelled.length) await stampInvites(r.cancelled, function(x){ return { cancelled: x.cancelled }; });
  }
  if (out.full && !out.mailed && !out.texted) { out.error = FULL_SAY; return out; }   /* patch BIDPATH SUB3 */
  if (!out.mailed && !out.texted && out.held && !out.cancelled.length) { out.ok = false; out.error = 'Held: this sub is not approved in the portal yet — approve them first (or add them by hand as an approver).'; }
  else if (!out.mailed && !out.texted && out.cancelled.length) { out.ok = false; out.error = 'Not sent: ' + out.cancelled[0] + '.'; }
  else if (!out.ok) out.error = 'It did not go out — it waits for 7:00 AM.';
  return out;
}
/* what is waiting for one invite (or job) — the staff rows */
async function waiting(sel){
  sel = obj(sel); let st = { q: [] }; try { st = load(await D.state()); } catch (e) {}
  return st.q.filter(function(x){ return (s(sel.inviteId) && s(x.inviteId) === s(sel.inviteId)) || (s(sel.jobId) && s(x.jobId) === s(sel.jobId)); })
    .map(function(x){ return { id: x.id, ch: x.ch, kind: x.kind, inviteId: s(x.inviteId), sendsAt: s(x.sendsAt), sending: !!x.sending }; });
}
/* the CRM's 📬 Urgent for subs tab: the list, the rules and the saved choices (never an address) */
async function view(){
  const set = await settings(true); let st = { q: [], log: [] }; try { st = load(await D.state()); } catch (e) {}
  return { kinds: KINDS.map(function(k){ return { kind: k[0], group: k[1], label: k[3], rule: k[4], dflt: !!k[2], on: !!set.kinds[k[0]] }; }),
    transactional: Object.keys(TRANSACTIONAL), quietFrom: set.quietFrom, quietTo: set.quietTo, cap: set.cap, noPortalMail: set.noPortalMail, setBy: set.setBy || '', setAt: set.setAt || '',
    waiting: st.q.length, lastSends: st.log.slice(-10).reverse() };
}
module.exports = { KEY, QKEY, KINDS, BY, TRANSACTIONAL, DEF, clean, quiet, dayC, hourC, urgent, why, settings, save, send, mail, handled, flush, bundle, view, _D: D,
  DAY_MAX, NOW_MAX, GROUP_HOUR, CODE_KINDS, FULL_SAY, gateMail, flushAddr, withSlot, inSlot, inGroup, groupTime,   /* patch BIDPATH SUB3 */
  bidKind, nextOpen, nextFor, wkend, addCheck, checkItem, sendNow, waiting,   /* patch INVITEHOLD */
  _reset: function(){ CACHE = null; ACC.clear(); } };
