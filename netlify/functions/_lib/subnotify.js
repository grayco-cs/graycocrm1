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
     clock with daylight saving). 2 AM → that same morning. Weekends: no weekend rule for bid-site notices (7–6 holds every day).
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
    if (patch.sendsAt) { d.sendsAt = patch.sendsAt; d.mailQueuedAt = patch.at; delete d.mailCancelled; }
    if (patch.mailedAt) { d.mailedAt = patch.mailedAt; d.mailedHow = patch.how || 'morning'; delete d.sendsAt; }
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
  const capOn = !!(ST && !ST.noCap(ST.subRow(kind)) && !n.now);   /* a person's own send (an invite, a message, Send now) is never capped */
  out.mode = pm;
  if (pm === 'off') { out.why = 'off in 📱 Texts & e-mails — no e-mail / text (their portal list still shows it)'; pm = 'bell'; out.mode = 'off'; }   /* a sub's portal is their own inbox, not outreach */
  /* patch INVITEHOLD: what a held item carries (the invite / bid job it is for — checked again before it goes) */
  const held = {}; if (s(n.jobId)) held.jobId = s(n.jobId); if (s(n.inviteId)) held.inviteId = s(n.inviteId);
  if (s(n.subId)) held.subId = s(n.subId); if (s(n.userId)) held.userId = s(n.userId);   /* patch SUBREPLY: who it is for (the reply address of a held e-mail) */
  const SR = require('./subreply.js'), mctx = SR.ctxForNotice(n, bidKind(kind));   /* patch SUBREPLY: From bids@ / portal@ + the reply address the CRM reads */
  const bidHold = !trans && bidKind(kind) && quiet(t, set) && s(process.env.SUB_BID_HOLD_OFF) !== '1';   /* SUB_BID_HOLD_OFF=1 (Netlify): the bid-site e-mail hold is off — e-mails go at once, as before */
  out.sendsAt = new Date(nextOpen(t, set)).toISOString();   /* quiet → this / next 7 AM; capped (one e-mail a day) → tomorrow's 7 AM */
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
      let ok = false; try { ok = !!(await SR.within(mctx, function(){ return (n.send || D.sendMail)(emails.length === 1 ? emails[0] : emails, subject, html); })); } catch (e) { ok = false; }
      out.mail = ok ? 'sent' : 'failed';
    } else {
      const res = [];
      for (const e of emails) {
        const item = Object.assign({ id: 'q_' + hid(kind + '|' + e + '|' + subject + '|' + s(n.ref)), ch: 'mail', key: e, kind: kind, subject: subject, html: html.slice(0, 60000), title: title, body: body, link: s(n.link), at: new Date(t).toISOString(), lang: s(n.lang) }, held);
        /* quiet hours hold texts only — an urgent e-mail goes at once (the owner: "6 PM – 7 AM: no texts") */
        /* patch INVITEHOLD: … except a bid-site notice: its e-mail waits for 7:00 AM too (owner 12/10) */
        if (bidHold || (n.merge && s(n.ref))) { res.push(await enqueue(Object.assign({}, item, { sendsAt: out.sendsAt, why: 'quiet' }), !!n.merge) ? 'queued' : 'failed'); continue; }   /* patch INVONCE: n.merge = the invite is still waiting → the same message, re-written */
        if (capOn && !(await ST.claimAud('sub', e, sset)).ok) { res.push('portal'); out.capped = true; continue; }   /* QUIETTEXT step B: over the sub's daily cap → portal only */
        if (!n.now && !(await claim('mail', e, set.cap, today))) { res.push(await enqueue(item) ? 'queued' : 'failed'); out.held = out.held || 'cap'; continue; }   /* patch BIDPATH: a person's own send (n.now: an award click, Send again) is not held by the one-a-day bundle */
        let ok = false; try { ok = !!(await SR.within(mctx, function(){ return (n.send || D.sendMail)(e, subject, html); })); } catch (x) { ok = false; }
        if (!ok) await unclaim('mail', e, today);
        res.push(ok ? 'sent' : 'failed');
      }
      out.mail = res.indexOf('sent') > -1 ? 'sent' : res.indexOf('queued') > -1 ? 'queued' : res.length && res.every(function(x){ return x === 'portal'; }) ? 'portal' : 'failed';
      out.each = res;
    }
  }
  /* 3. the text — never in quiet hours (it waits for the morning), urgent only */
  if (ph && s(n.text)) {
    if (!trans && ((!out.urgent && pm !== 'text') || pm === 'bell' || pm === 'email')) out.text = 'portal';   /* QUIETTEXT step B: the mode */
    else if (!trans && capOn && !quiet(t, set) && !(await ST.claimAud('sub', ph, sset)).ok) { out.text = 'portal'; out.capped = true; }   /* QUIETTEXT step B: the sub cap */
    else {
      const item = Object.assign({ id: 'q_' + hid('text|' + kind + '|' + ph + '|' + s(n.text)), ch: 'text', key: ph, kind: kind, text: clip(n.text, 600), at: new Date(t).toISOString() }, held);
      if (!trans && quiet(t, set)) out.text = await enqueue(item) ? 'queued' : 'failed';
      else if (!trans && !(await claim('text', ph, set.cap, today))) out.text = await enqueue(item) ? 'queued' : 'failed';
      else {
        let ok = false; try { const r = await (n.sendText || D.sendText)(ph, s(n.text)); ok = !!(r && (r.ok === true || r === true)); } catch (e) { ok = false; }
        if (!ok && !trans) await unclaim('text', ph, today);
        out.text = ok ? 'sent' : 'failed';
      }
    }
  }
  if (out.mail !== 'queued' && out.text !== 'queued') delete out.sendsAt;   /* patch INVITEHOLD */
  else if (bidHold) out.held = 'quiet';
  else if (!out.held && out.text === 'queued' && quiet(t, set)) out.held = 'quiet';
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
  const ready = st.q.filter(function(x){ return !x.sending; });
  if (!ready.length) return out;
  const groups = {}; ready.forEach(function(x){ const k = s(x.ch) + '|' + s(x.key); (groups[k] = groups[k] || []).push(x); });
  const tag = 'f' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  for (const g of Object.keys(groups)) {
    const ch = groups[g][0].ch, key = groups[g][0].key, cch = ch === 'text' ? 'text' : 'mail';
    if (!(await claim(cch, key, set.cap, today))) { out.waiting += groups[g].length; continue; }
    const ids = {}; groups[g].forEach(function(x){ ids[x.id] = 1; });
    const mine = await take(function(x){ return !!ids[x.id]; }, tag);
    if (!mine.length) { await unclaim(cch, key, today); continue; }   /* another run / "Send now" has them */
    const r = await sendGroup(mine, 'morning');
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
    const r = await sendGroup(groups[g], 'now');
    if (!r.nothing && !r.ok) { out.failed++; out.ok = false; }
    else if (!r.nothing && !r.optedOut) { if (groups[g][0].ch === 'text') out.texted++; else out.mailed++; }
    r.cancelled.forEach(function(x){ out.cancelled.push(x.cancelled); }); if (r.held) out.held = (out.held || 0) + r.held;   /* patch INVONCE */
    await finish(r.sent.concat(r.cancelled), r.back || [], logLine(t, groups[g][0].ch, r, 'now'));
    if (r.sent.length) await stampInvites(r.sent, function(x){ return x.ch === 'text' ? { textedAt: new Date(D.now()).toISOString() } : { mailedAt: new Date(D.now()).toISOString(), how: 'now' }; });
    if (r.cancelled.length) await stampInvites(r.cancelled, function(x){ return { cancelled: x.cancelled }; });
  }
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
  bidKind, nextOpen, addCheck, checkItem, sendNow, waiting,   /* patch INVITEHOLD */
  _reset: function(){ CACHE = null; ACC.clear(); } };
