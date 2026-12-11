/* patch LEADACCT (owner 12/11: "The leads@ email needs to send emails that are sign ups on bid websites to office so we can see them, all
   others just go to CRM … If I forget user or password and I reset passwords, it needs to [reach me too] so I can do admin stuff for those
   accounts. But the actual leads need to go in CRM." Decision: account e-mails go to BOTH office@ AND the owner).

   leads@grayco-cs.com is used to sign up on bid sites and plan rooms, and by partners who send GrayCo leads. Their ACCOUNT e-mail
   (sign-up / registration, verify or confirm your e-mail, activation, password reset, forgot username, one-time and 2-step codes,
   account locked, login alerts, vendor registration approved / expiring, subscription or billing notices, welcome) is:
     · classify(mail)  → 'account' (account mail only), 'both' (account words AND a bid / lead in it: forward it AND keep it as a lead),
                         or 'none' (a lead or a bid: the CRM only). Conservative: a bid invitation that only says "log in to view the
                         documents" is a bid, never account mail.
     · forward(...)    → at once, server side, the ORIGINAL e-mail (subject "[leads@ account] …", the full body with its links, its
                         attachments, "From … via leads@", Reply-To the sender) to office@ (a role mailbox, LEADACCT_OFFICE_TO) and
                         to the owner: Owner 1 by role (Admin → 👥 Team roles, or the Employee title "Owner 1"); not set → the
                         OWNER_EMAILS setting; else every active admin (_lib/owners.js — never a name in code). Only @grayco-cs.com
                         addresses are ever sent to (never a customer). Once per e-mail; a Resend hiccup → 503 so the webhook retries.
     · the 🔑 Bid site accounts log (gc_lead_inbox_kv "gc_leadacct_log", service key only): the site, the kind, the date and who it
                         was forwarded to — NEVER the subject, body, links or codes. Newest LIVE_MAX stay live; older entries move to
                         "gc_leadacct_log_archive" (archived, never purged). Admins and the office only (view(who)).
   Pure mail is never a lead. Partners' lead e-mails are not account mail, so they still become leads. */
'use strict';
const crypto = require('crypto');
const LOG_KEY = 'gc_leadacct_log', ARCH_KEY = 'gc_leadacct_log_archive', LIVE_MAX = 300;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function nowIso(){ return new Date().toISOString(); }
function staffAddr(e){ return /^[a-z0-9._%+-]+@grayco-cs\.com$/.test(low(e)); }
function uniq(l){ return l.filter((x, i) => x && l.indexOf(x) === i); }

/* ── the bid platforms (sender domain → the name shown in the log) ── */
const PLATFORMS = [
  [/(^|\.)(bonfirehub|gobonfire)\.(com|ca)$/, 'Bonfire'], [/(^|\.)ionwave\.net$/, 'Ion Wave'], [/(^|\.)opengov\.com$/, 'OpenGov'],
  [/(^|\.)(buildingconnected\.com|autodesk\.com)$/, 'BuildingConnected'], [/(^|\.)planhub\.com$/, 'PlanHub'],
  [/(^|\.)(centralbidding|centralauctionhouse)\.com$/, 'Central Bidding'], [/(^|\.)(ariba\.com|sap\.com)$/, 'SAP Ariba'],
  [/(^|\.)(bidnetdirect\.com|bidnet\.com|mitn\.info)$/, 'BidNet Direct'], [/(^|\.)demandstar\.com$/, 'DemandStar'],
  [/(^|\.)(periscopeholdings\.com|bidsync\.com|periscopes2g\.com)$/, 'Periscope'], [/(^|\.)questcdn\.com$/, 'QuestCDN'],
  [/(^|\.)(isqft|constructconnect|bidclerk)\.com$/, 'ConstructConnect'], [/(^|\.)(dodge|construction|cmdgroup)\.com$/, 'Dodge'],
  [/(^|\.)procore\.com$/, 'Procore'], [/(^|\.)smartbidnet\.com$/, 'SmartBid'], [/(^|\.)pipelinesuite\.com$/, 'Pipeline Suite'],
  [/(^|\.)jaggaer\.com$/, 'Jaggaer'], [/(^|\.)publicpurchase\.com$/, 'Public Purchase'], [/(^|\.)vendorregistry\.com$/, 'Vendor Registry'],
  [/(^|\.)edison\.tn\.gov$/, 'TN Edison'], [/(^|\.)arbuy\.arkansas\.gov$/, 'ARBuy'], [/(^|\.)ms\.gov$/, 'MAGIC (MS)'],
  [/(^|\.)([a-z0-9-]*planroom[a-z0-9-]*)\.(com|net|org)$/, ''], [/(^|\.)([a-z0-9-]*plan-?room[a-z0-9-]*)\.(com|net|org)$/, '']
];
function siteOf(email){
  const host = low(s(email).split('@')[1]); if (!host) return '';
  for (const p of PLATFORMS) if (p[0].test(host)) return p[1] || host.split('.').slice(-2).join('.');
  const parts = host.split('.');
  return parts.slice(/\.(gov|us|k12)$|\.(co|com|org|gov)\.[a-z]{2}$/.test(host) ? -3 : -2).join('.');
}
function platformOf(email){ const host = low(s(email).split('@')[1]); return !!host && PLATFORMS.some(p => p[0].test(host)); }
const ACCT_LOCAL = /^(no-?reply|do-?not-?reply|donotreply|accounts?|account-?services|support|security|verify|verification|notifications?|notify|registration|register|auth|login|admin|help|team|hello|billing|subscriptions?|members?|customer-?(care|service|success)|service)([._+-]|\d|$)/;

/* ── what kind of account e-mail (the first group that matches; the order is the priority) ── */
const KINDS = [
  ['code', /\b((one[- ]?time|verification|security|sign[- ]?in|log[- ]?in|login|access|authentication|auth|confirmation|2[- ]?step|two[- ]?step|two[- ]?factor|2fa|mfa|multi[- ]?factor) (code|passcode|pass code|pin|password|token)|your (security |verification |one[- ]?time )?(code|passcode|pin) is|passcode\b|enter (this|the) code)/i],
  ['reset', /\b(reset (your |the )?password|password reset|forgot (your )?(password|user ?name|user ?id|login)|user ?name (reminder|recovery|request)|recover (your )?(account|user ?name|password)|your password (has been|was) (changed|reset|updated)|password (changed|change request|expir\w*)|change (your )?password)/i],
  ['verify', /\b(verify (your )?(e-?mail|account|address|identity|registration)|verification (link|e-?mail|required)|confirm (your )?([\w&'.-]+ ){0,3}(e-?mail|account|registration|subscription|address|sign[- ]?up)|confirm(ation)? (of )?(your )?(e-?mail|registration|account)|e-?mail (verification|confirmation)|activat(e|ion) (your |the )?(account|registration|profile|link|e-?mail)|activate\b[\w\s]{0,30}\baccount|account activation)/i],
  ['signup', /\b(thanks? (you )?for (registering|signing up|joining|creating)|registration (confirmation|received|complete|successful|submitted)|account (created|registration|confirmation|set ?up|has been created)|your account (is|has been) (ready|created|set up)|complete (your )?([\w&'.-]+ ){0,2}(registration|sign[- ]?up|profile)|finish (setting up|signing up|your registration)|sign[- ]?up (confirmation|complete)|new (vendor|supplier|user) (registration|account)|welcome to\b|welcome aboard)/i],
  ['notice', /\b(account (is |has been |was )?(locked|suspended|disabled|deactivated|expir\w*|approved|reactivated)|(new|unusual|suspicious|unrecognized) (sign[- ]?in|log[- ]?in|login|device|activity)|(sign[- ]?in|log[- ]?in|login|security) alert|(vendor|supplier) (registration|account|profile) (is )?(approved|approval|expir\w*|renew\w*|pending|reminder|received|rejected|update[ds]?|incomplete|status)|registration (is )?(approved|expir\w*|renew\w*|reminder|pending)|(subscription|membership|plan) (renew\w*|expir\w*|receipt|cancel\w*|confirm\w*|payment|upgrade|ending)|(payment|billing) (receipt|failed|declined|method|information|reminder)|receipt (for|from) your (subscription|payment|order)|auto[- ]?renew\w*|free trial (ends|ending|expir\w*)|your (invoice|receipt) (for|from) (your )?(subscription|membership))/i]
];
const KLABEL = { code: 'code', reset: 'reset', verify: 'verify', signup: 'sign-up', notice: 'notice' };
function kindIn(t){ for (const k of KINDS) if (k[1].test(t)) return k[0]; return ''; }
const STRONG = { code: 1, reset: 1, verify: 1 };
/* a bid / an invitation / a project notice (the subject or the body) */
const BIDW = /\b(invitations? to (bid|quote|propose)|invited to (bid|quote|submit)|invite to bid|bid invit\w*|itb|ifb|rfps?|rfqs?|rfis?|request for (proposals?|quotes?|qualifications|bids?)|addend(um|a)|pre-?bid|bids? (are |is )?due|bid (due|date|opening|deadline|documents?)|proposals? (are )?due|solicitation|plans (and|&) specs|scope of work|new projects? (posted|available|matching|in your area)|bid opportunit\w*|project (name|location|number)\s*:|submit (a |your )?(bid|proposal|quote))\b/i;
/* a lead someone sends us (a homeowner, a referral partner) */
const LEADW = /\b(new lead|lead for (you|grayco)|referr(al|ed|ing)|homeowner|customer (needs|wants|is looking|asked)|needs? (a |an )?(new )?(roof|estimate|quote|inspection|repair|bid|contractor)|looking for (a )?(roofer|contractor|quote|estimate|bid)|roof (leak|repair|replacement)|storm damage|hail damage|water damage|insurance claim|call (her|him|them|the customer) at|wants? (a |an )?(quote|estimate|price))\b/i;
const GENERIC = /^\s*((re|fwd?):\s*)*(action (is )?required|welcome\b|important\b|please (confirm|verify|activate)|confirm\b|verify\b|activate\b|your account\b|account\b|security\b|one more step|almost done|you're almost|get started|finish (setting|signing)|complete (your )?(registration|sign[- ]?up)|reminder\b|notice\b)/i;

/* → { kind: 'account' | 'both' | 'none', sub: 'code' | 'reset' | 'verify' | 'signup' | 'notice' | '', site, why } */
function classify(mail){
  const m = mail || {}, from = low(m.from && m.from.email), local = from.split('@')[0];
  const subj = s(m.subject).replace(/\s+/g, ' '), body = s(m.text).slice(0, 4000);
  const site = siteOf(from), sKind = kindIn(subj), bKind = kindIn(body);
  const bidSubj = BIDW.test(subj), leadSubj = LEADW.test(subj), bidBody = BIDW.test(body) || LEADW.test(body);
  const out = (kind, sub, why) => ({ kind, sub: kind === 'none' ? '' : sub, site, why });
  if (/@(.+\.)?grayco-cs\.com$/.test(from)) return out('none', '', 'our own mail');
  if (bidSubj || leadSubj) {
    /* the subject names a bid / a lead: a bid — unless the subject is also plainly a code / reset / verify e-mail (then both) */
    return sKind && STRONG[sKind] ? out('both', sKind, 'account words and a bid / lead in the subject') : out('none', '', 'a bid or a lead');
  }
  if (sKind) return bidBody ? out('both', sKind, 'an account subject, with a bid / lead in the body') : out('account', sKind, 'account words in the subject');
  if (bKind && (GENERIC.test(subj) || !subj)) return bidBody ? out('both', bKind, 'a generic subject; account words and a bid / lead in the body') : out('account', bKind, 'a generic subject, account words in the body');
  if (bKind && STRONG[bKind] && (platformOf(from) || ACCT_LOCAL.test(local))) return bidBody ? out('both', bKind, 'a bid site account sender; a bid / lead in the body too') : out('account', bKind, 'a bid site account sender, account words in the body');
  return out('none', '', 'no account words');
}

/* a subject safe to keep in the CRM's mail logs: no links, no codes (any 4–12 character word with a digit in it) */
function safeSubject(t){ return s(t).replace(/https?:\/\/\S+/gi, '[link]').replace(/\b(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{4,12}\b/g, '•••').slice(0, 200); }

/* ── who gets it: office@ (a role mailbox) + the owner by role ── */
function officeTo(){ return (env('LEADACCT_OFFICE_TO') || 'office@grayco-cs.com').split(',').map(low).filter(staffAddr); }
async function ownerTo(deps){
  const O = require('./owners.js');
  let list = [];
  try { list = arr(deps && typeof deps.owners === 'function' ? await deps.owners() : await O.load()); } catch (e) { list = []; }
  const h = O.holder(list, 1);
  if (h && staffAddr(h.email)) return { to: [low(h.email)], how: 'Owner 1' };
  const e = O.envEmails().filter(staffAddr); if (e.length) return { to: e, how: 'OWNER_EMAILS' };
  const all = list.map(x => low(x && x.email)).filter(staffAddr); if (all.length) return { to: uniq(all), how: 'every admin (Owner 1 not set)' };
  return { to: [], how: 'none' };
}
async function recipients(deps){
  const office = officeTo(), own = await ownerTo(deps);
  return { office, owner: own.to, how: own.how, to: uniq(office.concat(own.to)).filter(staffAddr) };   /* only GrayCo addresses — never a customer */
}

/* ── the forward ── */
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function payloadOf(mail, box, to){
  const from = low(mail.from && mail.from.email), name = s(mail.from && mail.from.name);
  const who = name ? name + ' <' + from + '>' : from;
  const head = 'From ' + who + ' via ' + box + (mail.date ? ' · ' + mail.date : '') + ' — a bid site account e-mail, forwarded at once by the CRM to the office and the owner. Reply goes to the sender.';
  const skipped = arr(mail.skipped).length ? ' ' + arr(mail.skipped).length + ' attachment(s) could not be carried (' + arr(mail.skipped).map(x => s(x.name)).join(', ').slice(0, 200) + ').' : '';
  const html = '<div style="font:12px Arial;color:#555;border-bottom:1px solid #ddd;padding:6px 0;margin-bottom:10px">' + esc(head + skipped) + '</div>'
    + (s(mail.html) ? s(mail.html) : '<pre style="font:14px Arial;white-space:pre-wrap">' + esc(mail.text) + '</pre>');
  let size = 0;
  const attachments = arr(mail.files).filter(f => f && f.buf && (size += f.buf.length) <= 35 * 1024 * 1024).map(f => ({ filename: s(f.name) || 'attachment', content: f.buf.toString('base64') }));
  const p = { from: env('LEADACCT_FROM') || env('LEADS_FWD_FROM') || 'GrayCo leads@ <leads@grayco-cs.com>', to, reply_to: from,
    subject: ('[' + box + ' account] ' + (s(mail.subject) || '(no subject)')).slice(0, 300),
    html, text: head + skipped + '\n\n' + s(mail.text), headers: { 'X-GrayCo-CRM': 'leads-account', 'X-GC-Private': '1' } };   /* X-GC-Private: the send log (pause.js) keeps no subject / body */
  if (attachments.length) p.attachments = attachments;
  return p;
}
async function resendSend(payload){
  const key = env('RESEND_API_KEY'); if (!key) return { ok: false, status: 0, why: 'RESEND_API_KEY is not set', config: true };
  const send = () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  let r; try { r = await require('./custquiet.js').run('staff', send); } catch (e) { try { r = await send(); } catch (e2) { return { ok: false, status: 0, why: 'Resend unreachable' }; } }
  return r && r.ok ? { ok: true, status: r.status } : { ok: false, status: r ? r.status : 0, why: 'Resend answered ' + (r ? r.status : 0) };
}

/* ── the log (no subject, body, link or code — ever) ── */
function entryId(mail){ return 'LA-' + crypto.createHash('sha256').update(s(mail.messageId) || s(mail.id) || (low(mail.from && mail.from.email) + '|' + s(mail.date))).digest('hex').slice(0, 16); }
function cleanEntry(x){ return { id: s(x.id), at: s(x.at), site: s(x.site).slice(0, 80), kind: s(x.kind), box: s(x.box), alsoLead: !!x.alsoLead, sent: !!x.sent, to: s(x.to), why: s(x.why).slice(0, 120), tries: +x.tries || 0 }; }
async function archiveOverflow(kv){
  let over = [];
  await kv.kvCas(LOG_KEY, v => { const l = arr(v); over = l.length > LIVE_MAX ? l.slice(0, l.length - LIVE_MAX) : []; return undefined; });
  if (!over.length) return 0;
  const ids = {}; over.forEach(x => { ids[x.id] = 1; });
  await kv.kvCas(ARCH_KEY, v => { const a = arr(v), have = {}; a.forEach(x => { if (x) have[x.id] = 1; }); const add = over.filter(x => !have[x.id]); return add.length ? a.concat(add) : undefined; });   /* archive first … */
  await kv.kvCas(LOG_KEY, v => { const l = arr(v), n = l.filter(x => !(x && ids[x.id])); return n.length === l.length ? undefined : n; });   /* … then off the live list: never purged */
  return over.length;
}

/* handle(mail, box, cls, deps): the forward + the log entry. deps: { kvCas, kvGet, owners?, send? }.
   → { forwarded, to, how, already, retry, why, id } */
async function handle(mail, box, cls, deps){
  deps = deps || {};
  const from = low(mail && mail.from && mail.from.email), id = entryId(mail || {}), at = nowIso();
  const base = { id, at, site: cls.site || siteOf(from), kind: KLABEL[cls.sub] || 'notice', box, alsoLead: cls.kind === 'both' };
  if (!from || /@(.+\.)?grayco-cs\.com$/.test(from) || /^\s*\[(leads|bids)@ account\]/i.test(s(mail.subject))) return { forwarded: false, why: 'our own mail (no loop)', id };
  /* claim it (a webhook retry of a forwarded e-mail is not sent twice) and find the owner — both at once, so it goes out fast */
  let already = false;
  const claim = deps.kvCas(LOG_KEY, v => { const l = arr(v), x = l.find(y => y && y.id === id);
    if (x && x.sent) { already = true; return undefined; }
    if (x) { x.tries = (+x.tries || 0) + 1; x.why = 'sending'; return l; }
    return l.concat([cleanEntry(Object.assign({}, base, { sent: false, why: 'sending', tries: 1 }))]); });
  const [, rc] = await Promise.all([claim, recipients(deps)]);
  if (already) return { forwarded: false, already: true, why: 'already forwarded', id };
  const toLine = rc.owner.length ? 'office + owner' : 'office only (no owner found)';
  let r;
  if (!rc.to.length) r = { ok: false, why: 'no GrayCo address to send to', config: true };
  else { try { r = await (typeof deps.send === 'function' ? deps.send : resendSend)(payloadOf(mail, box, rc.to)); } catch (e) { r = { ok: false, why: s(e && e.message).slice(0, 80) || 'send failed' }; } }
  const ok = !!(r && r.ok), why = ok ? '' : s(r && r.why) || 'not sent';
  try { await deps.kvCas(LOG_KEY, v => { const l = arr(v), x = l.find(y => y && y.id === id); if (!x) return l.concat([cleanEntry(Object.assign({}, base, { sent: ok, to: ok ? toLine : '', why, tries: 1 }))]);
    x.sent = ok; x.to = ok ? toLine : ''; x.why = why; return l; }); } catch (e) {}
  try { await archiveOverflow(deps); } catch (e) {}
  return { forwarded: ok, to: ok ? rc.to : [], how: rc.how, why: why || undefined, retry: !ok && !(r && r.config), id };
}

/* ── 🔑 Bid site accounts (Admin and Office only — by role, never by name) ── */
function canSee(who){ return !!(who && who.ok !== false && (who.admin || who.office || /^(admin|owner|office)/i.test(s(who.role)))); }
async function view(who, deps, opts){
  if (!canSee(who)) return { code: 403, body: { error: 'Only an admin or the office sees the bid site accounts log.' } };
  const live = arr(await deps.kvGet(LOG_KEY)).filter(Boolean).map(cleanEntry);
  const arch = arr(await deps.kvGet(ARCH_KEY)).filter(Boolean).map(cleanEntry);
  const all = opts && opts.all ? arch.concat(live) : live;
  return { code: 200, body: { ok: true, entries: all.slice().sort((a, b) => b.at.localeCompare(a.at)), archived: arch.length, at: nowIso() } };
}

module.exports = { LOG_KEY, ARCH_KEY, LIVE_MAX, classify, safeSubject, siteOf, recipients, ownerTo, officeTo, payloadOf, handle, view, canSee, cleanEntry, entryId };
