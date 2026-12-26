/* ============================================================================
   GrayCo — SUB / BIDDER REPLIES COME BACK TO THE CRM (patch SUBREPLY).   netlify/functions/_lib/subreply.js

   Owner: "Shouldn't the bids come from bids and all new for their portals come from portal. All replies for these should go to CRM
   to reply back from the CRM. Not other actual employees emails. Or the replies should go to that jobs messages etc"

   OUTGOING (every sub / bidder e-mail the bid site and the sub portal send — subportal.js sendMail, portal-access.js sendMail):
     · From by kind:  bid mail (invites, notices / addenda / Q&A answers, bid-due reminders, results / award, plan requests, "are you
       bidding?", bid notes)  → GrayCo Bids <bids@grayco-cs.com>   (env SUB_BID_FROM)
       portal mail (sign-up / approval, password reset, sign-in codes, portal links, job messages, papers, welcome) → GrayCo Portal
       <portal@grayco-cs.com>   (env SUB_PORTAL_FROM)
       The kind comes from the caller (opts.kind), else from the sub-notice gate's kind (_lib/subnotify.js runs each send inside
       within()), else a guess from the subject, else 'portal'.
     · Reply-To — never a person's mailbox, never replies@:
         sub+<token>@in.grayco-cs.com   the job + the sub are known. token = <type><job>.<who>.<check>
             type p = a CRM job (pid) + a CRM sub (subId)    → the reply goes in that sub's thread on the job (gc_portal_msg)
             type b = a bid-site job + a bid-site account     → the reply is that bidder's bid-site message on the job
             job / who are written lower case only (a-z 0-9 kept; a capital X → _x; anything else → -hh), check = HMAC-SHA256
             (SUB_REPLY_SECRET, else derived from the service key — never printed) of type|job|who, first 12 hex.
         subs@in.grayco-cs.com          anything else (the sender is matched to a sub when it comes back).
       Staff-only e-mail (every recipient @grayco-cs.com: alerts about a sub) keeps the old Reply-To — it is not sub mail.
   INCOMING (bid-inbox.js, before the other routes — the same Resend receiving domain as lead+ / results+):
     sub+<token>@ → the check must match (else: kept as an unsorted sub message, flagged — never dropped);
                    the sender must be that sub's / bidder's own address (else: still filed on the job, flagged "sender not on file");
                    the quoted history / signature cut off; files → crm-files; written exactly as if the sub typed it in their portal
                    (portal-access msgInsert → the job's 💬 Messages + the PM / estimator by the job-message rules; a bidder's →
                    the bid site's message route, which also posts in the CRM job thread when the bid job has one).
     subs@        → the sender matched to ONE sub with ONE active job → that job's thread; otherwise the CRM 💬 Messages
                    📥 Unsorted (gc_job_messages pid '') for the office to send on — never dropped.
     Automatic replies / bounces / newsletters are ignored. The same Message-ID is filed once (gc_kv gc_subreply_seen).
   Nothing here e-mails anyone; ⏸ data-entry mode and custquiet stay in charge of every send (they wrap fetch).
   Tests: tools/tests/test_SUBREPLY_fn.mjs (swap _D).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const DOMAIN = 'in.grayco-cs.com', GENERIC = 'subs@' + DOMAIN, SEEN = 'gc_subreply_seen', TEXT_MAX = 3900;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function env(k){ return s(process.env[k]); }
function arr(v){ return Array.isArray(v) ? v : []; }
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const OURS = /@(in\.)?grayco-cs\.com$/i;

/* ── the kind of mail ── */
const ALS = new AsyncLocalStorage();
function current(){ return ALS.getStore() || {}; }
/* run fn with this mail context (kind, pid + subId, or bidJob + bidUser) — the sends inside pick it up */
function within(o, fn){ return ALS.run(Object.assign({}, current(), o || {}), fn); }
const BID_SUBJ = /\bbid(s|ding)?\b(?!s?\.grayco)|\blicitaci|\baddend|\badenda|\bplans? (posted|ready|request|added)|\bplanos\b|\bawarded?\b|\badjudic|\bitb\b|\brfq\b/i;
function guessKind(subject){ return BID_SUBJ.test(s(subject)) ? 'bids' : 'portal'; }
function normKind(k){ k = low(k); return k === 'bids' || k === 'bid' ? 'bids' : k === 'portal' ? 'portal' : ''; }
/* the options a send runs with: explicit opts first, then the context, then the subject */
function opts(o, subject){
  const c = current(), x = Object.assign({}, c, o || {});
  x.kind = normKind(o && o.kind) || normKind(c.kind) || guessKind(subject);
  return x;
}
function fromFor(kind){
  return normKind(kind) === 'bids' ? (env('SUB_BID_FROM') || 'GrayCo Bids <bids@grayco-cs.com>') : (env('SUB_PORTAL_FROM') || 'GrayCo Portal <portal@grayco-cs.com>');
}
function legacyReplyTo(){ return env('REPLY_TO_ADMIN') || 'replies@grayco-cs.com'; }

/* ── the token ── */
function enc(id){
  let out = '';
  for (const ch of String(id == null ? '' : id)) {
    if (/[a-z0-9]/.test(ch)) out += ch;
    else if (/[A-Z]/.test(ch)) out += '_' + ch.toLowerCase();
    else Buffer.from(ch, 'utf8').forEach(b => { out += '-' + (b < 16 ? '0' : '') + b.toString(16); });
  }
  return out;
}
function dec(t){
  const bytes = []; t = String(t || '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '_') { const n = t[i + 1]; if (!n || !/[a-z]/.test(n)) return null; bytes.push(n.toUpperCase().charCodeAt(0)); i++; }
    else if (c === '-') { const h = t.slice(i + 1, i + 3); if (!/^[0-9a-f]{2}$/.test(h)) return null; bytes.push(parseInt(h, 16)); i += 2; }
    else if (/[a-z0-9]/.test(c)) bytes.push(c.charCodeAt(0));
    else return null;
  }
  return Buffer.from(bytes).toString('utf8');
}
function secret(){
  const v = env('SUB_REPLY_SECRET'); if (v) return v;
  const svc = env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
  return svc ? 'sr|' + svc : '';
}
function sig(type, a, b){ const k = secret(); return k ? crypto.createHmac('sha256', k).update('subreply|' + type + '|' + a + '|' + b).digest('hex').slice(0, 12) : ''; }
function token(type, a, b){
  a = s(a); b = s(b); if (!/^[pb]$/.test(type) || !a || !b) return '';
  const g = sig(type, a, b); if (!g) return '';
  return type + enc(a) + '.' + enc(b) + '.' + g;
}
function address(type, a, b){
  const t = token(type, a, b); if (!t) return '';
  const local = 'sub+' + t;
  return local.length <= 64 ? local + '@' + DOMAIN : '';   /* an address too long for e-mail → the generic one */
}
/* → { type, a, b, ok } | null (not a token) */
function parse(t){
  const m = /^([pb])([a-z0-9_-]+)\.([a-z0-9_-]+)\.([0-9a-f]{12})$/.exec(low(t)); if (!m) return null;
  const a = dec(m[2]), b = dec(m[3]); if (!a || !b) return { type: m[1], a: '', b: '', ok: false };
  const want = sig(m[1], a, b);
  const ok = !!want && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[4]));
  return { type: m[1], a, b, ok };
}
function internalOnly(to){ try { return require('./mailtag.js').internalOnly(to); } catch (e) { return false; } }
/* the Reply-To for one send (o from opts()) */
async function replyTo(o, to){
  o = o || {};
  if (internalOnly(to)) return legacyReplyTo();
  let a = '';
  if (s(o.bidJob)) {
    let who = s(o.bidUser);
    const list = (Array.isArray(to) ? to : [to]).map(low).filter(Boolean);
    if (!who && list.length === 1) { try { who = s(await _D.bidAccount(list[0])); } catch (e) { who = ''; } }
    if (who) a = address('b', o.bidJob, who);
  } else if (s(o.pid) && s(o.subId)) a = address('p', o.pid, o.subId);
  return a || GENERIC;
}
/* the subnotify kind → the mail context */
function ctxForNotice(n, bidKind){
  n = n || {};
  if (bidKind) return { kind: 'bids', bidJob: s(n.jobId), bidUser: s(n.userId) };
  return { kind: 'portal', pid: s(n.jobId), subId: s(n.subId) };
}

/* ── incoming: which reply address is this delivery for ── */
function emailOf(x){ x = low(x && typeof x === 'object' ? (x.email || x.address) : x); const m = /<([^>]+)>/.exec(x); return m ? m[1] : x; }
const ADDR_RE = /^sub\+([a-z0-9._-]{4,80})@in\.grayco-cs\.com$/i;
/* → { token } | { generic: true } | null */
function hitIn(recipients){
  const list = arr(recipients).map(emailOf);
  for (const r of list) { const m = ADDR_RE.exec(r); if (m) return { token: low(m[1]) }; }
  if (list.indexOf(GENERIC) > -1) return { generic: true };
  return null;
}

/* ── deps (tests swap these) ── */
function PA(){ return require('../portal-access.js'); }
function BI(){ return require('../bid-inbox.js')._lib; }
const _D = {
  kvGet: k => BI().kvGet(k),
  kvCas: (k, f) => BI().kvCas(k, f),
  storeFile: (buf, type, name) => BI().storeFile(buf, type, name),
  bidAccount: async email => { const H = require('../subportal.js')._hub; const r = (await H.listRows([H.eq('collection', 'users'), H.eq('email', low(email))]))[0]; return r ? s(r.id || (r.data && r.data.id)) : ''; },
  crmData: () => PA()._acct.crmData(false),
  subs: data => PA()._acct.crmSubs(data),
  subById: (data, id) => PA()._acct.subById(data, id),
  subJobs: (data, sub) => PA()._subreply.subJobs(data, sub),
  project: (data, pid) => arr(data && data.projects).find(p => p && s(p.id) === s(pid) && p.deleted !== true) || null,
  /* the sub's message on the job, exactly as the portal writes it (→ 💬 Messages) */
  insert: (pid, subId, author, text, files, id) => PA()._core.msgInsert(s(pid), 's:' + s(subId), 'them', author, text, files, id ? { id: id, again: true } : undefined),
  /* the PM / estimator hear it by the job-message rules (the same call as the portal's p-send) */
  tellPm: (p, sub, msgId, text, n) => require('./jobmsgnotify.js').run({ email: 'sub@portal.invalid', name: s(sub.name) }, { pid: s(p.id), msgId: 'SPM_' + s(msgId), text: '💬 ' + s(sub.name) + ' (e-mail): ' + (text || '📎 ' + n + ' file(s)').slice(0, 1800), head: s(sub.name) + ' (sub e-mail) on ' + (s(p.name) || 'a job') }),
  /* a bidder's reply → their bid-site message on the job (subportal) */
  bidReply: (jobId, userId, o) => require('../subportal.js')._hub.subReplyIn(jobId, userId, o),
  /* the CRM 💬 Messages 📥 Unsorted (no job) */
  unsorted: async msg => { const has = l => l.some(x => x && x.id === msg.id); const w = await require('../portal.js')._core.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(w && w.ok !== false); },
  now: () => Date.now()
};
function CM(){ return require('./comms.js'); }

/* ── helpers ── */
function idOf(mail){ return 'sre_' + crypto.createHash('sha256').update(s(mail.messageId) || [low(mail.from && mail.from.email), s(mail.date), s(mail.subject)].join('|')).digest('hex').slice(0, 24); }
function emails(v){
  const out = [];
  (Array.isArray(v) ? v : [v]).forEach(x => { if (x && typeof x === 'object' && !Array.isArray(x)) x = x.email || x.address || ''; if (Array.isArray(x)) { emails(x).forEach(e => out.push(e)); return; } (s(x).match(EMAIL_RE) || []).forEach(e => out.push(low(e))); });
  return Array.from(new Set(out));
}
/* the sub's own addresses: its e-mail, contacts, portal team (never GrayCo's) */
function subEmails(sub){
  sub = sub || {};
  const c = arr(sub.contacts).map(x => x && x.email), t = arr(sub.team).map(x => x && x.email), pm = arr(sub.portalMembers).map(x => x && x.email);
  return emails([sub.email, sub.contactEmail, sub.billingEmail, sub.officeEmail, sub.altEmail, arr(sub.emails), c, t, pm]).filter(e => !OURS.test(e));
}
function cleanText(mail){
  let t = CM().stripQuoted(s(mail.text));
  const sigAt = /\n--\s*\n/.exec('\n' + t); if (sigAt && sigAt.index > 0) t = ('\n' + t).slice(0, sigAt.index).trim();
  return t.slice(0, TEXT_MAX);
}
async function seen(id){ try { return arr(await _D.kvGet(SEEN)).indexOf(id) > -1; } catch (e) { return false; } }
async function markSeen(id){ try { await _D.kvCas(SEEN, v => { const l = arr(v); if (l.indexOf(id) > -1) return undefined; return l.concat([id]).slice(-3000); }); } catch (e) {} }
async function files(mail){
  const out = [];
  for (const f of arr(mail.files)) { try { const st = await _D.storeFile(f.buf, f.type, f.name); if (st && st.ref) out.push({ ref: st.ref, name: s(f.name).slice(0, 120), type: s(f.type) }); } catch (e) {} }
  return out;
}
async function toUnsorted(mail, id, text, fl, o){
  o = o || {};
  const from = mail.from || {};
  const msg = { id: 'SRE_' + id.slice(4), pid: '', authorId: 'email:' + low(from.email), authorName: '✉️ ' + (s(o.subName) || s(from.name) || low(from.email)) + ' (sub e-mail)',
    text: (o.flag ? '⚠️ ' + o.flag + '\n' : '') + (s(mail.subject) ? 'Subject: ' + s(mail.subject).slice(0, 200) + '\n' : '') + (text || '') + (fl.length ? '\n📎 ' + fl.map(f => f.name).join(', ') : ''),
    tags: [], at: new Date(_D.now()).toISOString(), source: 'email', channel: 'subreply', dir: 'in', fromEmail: low(from.email), subId: s(o.subId) || undefined, subName: s(o.subName) || undefined,
    files: fl, unsorted: true, why: s(o.why) || undefined };
  const ok = await _D.unsorted(msg);
  if (!ok) throw new Error('the CRM messages could not be written');
  return { ok: true, stored: true, unsorted: true, why: s(o.why) };
}
/* a CRM sub's reply on a CRM job */
async function toThread(mail, id, text, fl, p, sub, flag){
  const from = mail.from || {};
  const author = (s(from.name) || s(sub.contact || sub.name)).slice(0, 60) + ' (e-mail)';
  const body = (flag ? '⚠️ ' + flag + '\n' : '') + (text ? '✉️ ' + text : '');
  const mid = await _D.insert(p.id, sub.id, author, body || '✉️ 📎', fl, 'ME' + id.slice(4));   /* the message's id is made from the e-mail: filed again after a stop, it is the same message */
  try { await _D.tellPm(p, sub, mid, text, fl.length); } catch (e) {}
  return { ok: true, stored: true, thread: true, pid: s(p.id), subId: s(sub.id), flagged: !!flag };
}

/* ── the one entry from bid-inbox.js ── */
async function fromMail(mail, hit, x){
  x = x || {};
  if (!mail || !mail.from) return { ok: true, stored: false };
  const auto = s(x.ownOrAuto) || CM().skip(mail);
  if (auto) return { ok: true, stored: false, why: 'ignored: ' + auto };
  const id = idOf(mail);
  if (await seen(id)) return { ok: true, stored: false, already: true };
  const from = low(mail.from.email), text = cleanText(mail);
  const fl = await files(mail);
  if (!text && !fl.length) { await markSeen(id); return { ok: true, stored: false, why: 'empty e-mail' }; }
  let data = {}; try { data = await _D.crmData(); } catch (e) { data = {}; }
  let out = null;
  const tk = hit && hit.token ? parse(hit.token) : null;
  if (hit && hit.token && (!tk || !tk.ok)) out = await toUnsorted(mail, id, text, fl, { flag: 'The reply address did not check out — check who sent this before filing it.', why: 'bad reply address' });
  else if (tk && tk.type === 'p') {
    const p = _D.project(data, tk.a), sub = _D.subById(data, tk.b);
    if (!p || !sub) out = await toUnsorted(mail, id, text, fl, { subId: sub ? sub.id : '', subName: sub ? s(sub.company || sub.name) : '', flag: !p ? 'The job this reply was for is not in the CRM any more.' : 'The sub this reply was for is not in the CRM any more.', why: !p ? 'no job' : 'no sub' });
    else out = await toThread(mail, id, text, fl, p, sub, subEmails(sub).indexOf(from) > -1 ? '' : 'Sender not on file (' + from + ') — not the sub\'s e-mail on record.');
  } else if (tk && tk.type === 'b') {
    let r = null; try { r = await _D.bidReply(tk.a, tk.b, { from: from, fromName: s(mail.from.name), subject: s(mail.subject), text: text, files: fl, id: id }); } catch (e) { r = null; }
    if (r && r.ok) out = { ok: true, stored: true, bid: true, jobId: tk.a, flagged: !!r.flagged, crm: !!r.crm };
    else out = await toUnsorted(mail, id, text, fl, { flag: 'A reply to a bid e-mail' + (r && r.why ? ' (' + r.why + ')' : '') + '.', why: s(r && r.why) || 'bid job / bidder not found' });
  } else {
    /* subs@ — match the sender */
    const subs = from && !OURS.test(from) ? arr(_D.subs(data)).filter(r => subEmails(r).indexOf(from) > -1) : [];
    if (subs.length === 1) {
      let jobs = []; try { jobs = arr(await _D.subJobs(data, subs[0])); } catch (e) { jobs = []; }
      if (jobs.length === 1) out = await toThread(mail, id, text, fl, jobs[0], subs[0], '');
      else out = await toUnsorted(mail, id, text, fl, { subId: subs[0].id, subName: s(subs[0].company || subs[0].name), why: jobs.length ? 'the sub has ' + jobs.length + ' active jobs' : 'the sub has no active job' });
    } else out = await toUnsorted(mail, id, text, fl, { flag: subs.length ? 'This address is on ' + subs.length + ' subs — pick the right one.' : 'Sender not on file (' + from + ').', why: subs.length ? 'several subs' : 'unknown sender' });
  }
  await markSeen(id);
  return out;
}

module.exports = { DOMAIN, GENERIC, SEEN, within, current, opts, guessKind, fromFor, legacyReplyTo, enc, dec, token, address, parse, replyTo, ctxForNotice, hitIn, subEmails, cleanText, idOf, fromMail, _D };
