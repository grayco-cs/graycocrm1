/* ============================================================================
   GrayCo — WHICH INBOX MEANS WHAT.   netlify/functions/_lib/subbids.js   (patch EST4)

   Owner (10/22): "Bids should also be leads — all bids go to the leads e-mail, that group. bids@ will just be
   when a sub sends a bid in, and it should go to the estimator."

   leads@  → bid invitations (ITB / RFP / RFQ / BuildingConnected / PlanHub / planroom / agency notices, plan
             links, a bid date) take the BID path (Lead Inbox bid, due date, Senior Estimator, alerts, private
             bid-portal draft); everything else (homeowners, website forms, people writing in) the customer-lead
             path (website-intake.js fromEmail).                                       → isBidInvite(mail)
   bids@   → (patch BIDSEND, owner 10/22: our bids now go out FROM bids@ and replies come back to it — bids@ is a Google
             Group: the estimator, the admins, the office and bids@in.grayco-cs.com) THREE kinds, sorted in this order:
             (a) a GC's REPLY to one of OUR bids — In-Reply-To names the bid we sent, the sender is a contact on a lead's
                 "Bidding to" list, or "Re: <the project / the GC's bid #>" from someone who is not a sub → filed on that
                 lead's GC row
                 (_lib/bid-replies.js: urgency, the estimator alerted);
             (b) a SUBCONTRACTOR's bid (a SUB BID) — a sub we know (invited on the sub portal / on the subs list) or
                 "our price / our bid is attached" wording → the sub-bid path below;
             (c) an INVITATION to bid still sent to bids@ → the bid path (isInviteForBids);
             anything else waits in "Unsorted bids@ mail" for the estimator to say what it is.
   bids@ (b) → a SUBCONTRACTOR's bid / proposal / quote for one of our bid jobs. It is matched to the bid-portal
             job, its files are kept, the job's estimator (else the Senior Estimator, else the admins) is told
             "Sub bid received: <sub> — <project>". Unmatched ones wait in "Unmatched sub bids". Never a customer
             lead. An old-style bid INVITATION still sent to bids@ (sign-ups made before the switch) is
             recognised and handled on the bid path, so nothing is lost.                → isInviteForBids(mail)
   ========================================================================== */
'use strict';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }

/* strong signs of a bid invitation / solicitation */
const INVITE = /\b(invitations? to bid|invited to bid|you(?:'ve| have) been invited|request for (?:proposals?|qualifications?|quotes?|bids?)|itb|ifb|rfp|rfq|rfqs|solicitation|sealed bids?|bids? (?:are )?due|bid (?:due|date|opening|invitation|package|documents?|form|bond|results)|pre-?bid|addend(?:um|a)|plan ?room|plans and spec(?:ification)?s|bidding documents|bid board|project invitation|new projects? (?:in|near) your)\b/i;
const PLATFORM = /buildingconnected|planhub|isqft|constructconnect|bidclerk|dodge|smartbid|pipelinesuite|bidnet|centralbidding|ionwave|opengov|bonfire|demandstar|questcdn|periscope|bidsync|aandbplanroom|rkaplanroom|a2hplanroom|wtplanroom|centralauctionhouse|procore/i;   /* PLANSCAN: + A2H / WT plan rooms, Central Bidding's list host */
/* a homeowner / customer writing in */
const HOMEOWNER = /\b(my (?:house|home|roof|basement|kitchen|bathroom|ceiling|garage|deck|yard)|our (?:house|home|roof)|free (?:estimate|inspection|quote)|squarespace|form submission|new (?:form|contact) (?:entry|submission)|homeowner|leak(?:s|ing)? (?:in|into|from)|water in my|storm damaged my|need (?:a|my) (?:roof|estimate))\b/i;

function hay(mail){ return s(mail && mail.subject) + '\n' + s(mail && mail.text).slice(0, 5000); }
function fwdDomains(mail){ const out = []; const m = s(mail && mail.text).match(/(?:^|\n)\s*(?:from|de)\s*:\s*[^\n<]*<?[a-z0-9._%+-]+@([a-z0-9.-]+)>?/gi) || []; m.forEach(l => { const x = l.match(/@([a-z0-9.-]+)/i); if (x) out.push(low(x[1])); }); return out; }

/* mail to leads@: is it a bid invitation (bid path) or a customer (lead path)? boardOf(host) → board name or '' */
function isBidInvite(mail, boardOf){
  const bo = typeof boardOf === 'function' ? boardOf : () => '';
  const from = mail && mail.from || {}, dom = low(from.domain || s(from.email).split('@')[1]);
  if (bo(dom) || PLATFORM.test(dom)) return { bid: true, why: 'from a bid board / agency (' + dom + ')' };
  if (fwdDomains(mail).some(d => bo(d) || PLATFORM.test(d))) return { bid: true, why: 'forwarded from a bid board' };
  const subj = s(mail && mail.subject), body = s(mail && mail.text).slice(0, 5000), h = subj + '\n' + body;
  const home = HOMEOWNER.test(subj + '\n' + body.slice(0, 2000));
  if (INVITE.test(subj)) return { bid: true, why: 'the subject reads like a bid invitation' };
  if (PLATFORM.test(h)) return { bid: !home, why: home ? 'a homeowner mentions a bid site' : 'mentions a bid platform' };
  if (INVITE.test(body) && !home) return { bid: true, why: 'the e-mail reads like a bid invitation' };
  /* a bid due date with commercial words and no homeowner words */
  if (!home && /\bbids?\b/i.test(h) && /\b(due|deadline|no later than)\b/i.test(h) && /\b(general contractor|subcontractor|gc|owner|agency|county|city of|school|project no\.?|project number|drawings|specs?)\b/i.test(h))
    return { bid: true, why: 'a bid deadline on a commercial project' };
  return { bid: false, why: home ? 'a homeowner / customer' : 'no bid-invitation signs' };
}

/* mail to bids@: an old-style invitation (bid path) rather than a sub's bid? Narrower than isBidInvite — a sub
   writing "our bid for the church reroof is attached" is a sub bid. */
const STRICT_INVITE = /\b(invitations? to bid|invited to bid|you(?:'ve| have) been invited|request for (?:proposals?|qualifications?)|itb|ifb|rfp|rfq|solicitation|sealed bids?|pre-?bid (?:meeting|conference)|addend(?:um|a)\b|plan ?room|bidding documents|project invitation|new projects? (?:in|near) your)\b/i;
function isInviteForBids(mail, boardOf){
  const bo = typeof boardOf === 'function' ? boardOf : () => '';
  const from = mail && mail.from || {}, dom = low(from.domain || s(from.email).split('@')[1]);
  if (bo(dom) || PLATFORM.test(dom)) return true;
  if (fwdDomains(mail).some(d => bo(d) || PLATFORM.test(d))) return true;
  const h = s(mail && mail.subject) + '\n' + s(mail && mail.text).slice(0, 1500);
  if (SUB_BID.test(h)) return false;   /* "our bid / proposal / quote is attached" → a sub's bid */
  return STRICT_INVITE.test(h) || ASKS_US.test(h);
}
/* a sub sending its own number */
const SUB_BID = /\b(?:(?:our|my) (?:bid|proposal|quote|quotation|price|pricing|number|estimate)\b|attached (?:is|are) (?:our|my)|please find (?:our|my|the) (?:attached|bid|proposal|quote)|(?:proposal|quote|bid) (?:is )?attached)/i;
/* someone asking GrayCo to bid (a GC, an adjuster, an owner writing to the old address) */
const ASKS_US = /\b(?:please (?:bid|quote|price)|request(?:ing)? (?:a |your )?(?:bid|quote|pricing|proposal)|bids? (?:are )?due|bid due|invite you|would you (?:like to )?(?:bid|quote)|looking for (?:bids|pricing|a bid)|(?:can|could|would) you (?:look at|price|bid|quote|give us (?:a )?(?:price|number|bid)))\b/i;

/* ── matching a sub's bid to a bid-portal job ──────────────────────────────────
   jobs: [{ id, title, po, address, estimatorEmail, invited: [emails] }] */
const STOP = { the: 1, and: 1, for: 1, with: 1, from: 1, project: 1, bid: 1, bids: 1, proposal: 1, quote: 1, job: 1, new: 1, phase: 1, building: 1, construction: 1, re: 1, fw: 1, fwd: 1, inc: 1, llc: 1, our: 1, your: 1, this: 1, that: 1 };
function words(t){ return low(t).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP[w]); }
function streetKey(a){ const m = /^\s*(\d+)\s+([A-Za-z]+)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }
/* patch MAILQUOTE2 (owner 12/10: a forwarded bid with a vague body — "Appreciate you letting us give you a quote!" — landed on the wrong job:
   "this is for belltower not this job"). The job evidence is read from the e-mail's own WORDS only (_lib/mailnoise.js jobText): the sub's
   signature, street address, town, Google-Maps links ("…/maps/search/41+County+Road…" made "county" + "search" = a job's name), phones and
   e-mails never name a job. The job's name counts only when most of it is there (2+ of its words AND at least half of them, or the
   whole name); its street address only as whole words ("3 county" is not in "63 county"). Not clearly named → no job: it waits in
   "Needs a job" (CRM → Leads → 📨 Sub bids) for a person to pick. */
function jobHay(mail){
  let t = s(mail && mail.text).slice(0, 8000); try { t = require('./mailnoise.js').jobText(t); } catch (e) {}
  return s(mail && mail.subject) + '\n' + t.slice(0, 5000) + '\n' + arr(mail && mail.files).map(f => s(f && f.name)).join('\n');
}
const GENERIC_W = /^(?:county|counties|church|school|schools|office|offices|building|apartments?|warehouse|clubhouse|station|center|centre|parking|drainage|paving|asphalt|renovation|remodel|addition|improvements?|elementary|district|medical|clinic|hospital|restaurant|community|regional|national|memorial|baptist|methodist|catholic|estimate|commercial|residential|interior|exterior|roofing|concrete|plumbing|electrical|mechanical|sitework|excavation|demolition|replacement|construction|facility|facilities|library|housing|village|gardens?|terrace|heights|crossing|landing|subdivision|phase|private|public|street|avenue|highway|courthouse|sheriffs?|department|services|stadium|terminal|airport|storage|industrial|lighting|upgrades?|repairs?|general|central|western|eastern|northern|southern|american|international)$/;
function nameHit(tw, hw, h){
  if (!tw.length) return 0;
  const hit = tw.filter(w => hw[w]).length;
  if (tw.length === 1) return hit;
  /* the name's first two words, together ("Bell Tower" / "belltower" — how people write it): the job is named */
  const flat = ' ' + h.replace(/[^a-z0-9]+/g, ' ') + ' ';
  if (tw.length >= 2 && (flat.indexOf(' ' + tw[0] + ' ' + tw[1] + ' ') >= 0 || flat.indexOf(' ' + tw[0] + tw[1] + ' ') >= 0)) return Math.max(hit, 2);
  /* …or its first word alone when that word is a real name ("Belltower" for "Belltower Club - Clubhouse"), never a common word */
  if (tw[0].length >= 7 && !/\d/.test(tw[0]) && !GENERIC_W.test(tw[0]) && hw[tw[0]]) return Math.max(hit, 2);
  if (hit >= 2 && hit / tw.length >= 0.5) return hit;
  if (hit >= 2 && (' ' + h.replace(/[^a-z0-9]+/g, ' ') + ' ').indexOf(' ' + tw.join(' ') + ' ') >= 0) return hit;
  return 0;
}
function evidence(h, hw, j, from){
  let sc = 0; const why = [];
  const po = low(j.po); if (po && po.length >= 3 && new RegExp('\\b' + po.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(h)) { sc += 10; why.push('PO'); }
  const sk = streetKey(j.address); if (sk && new RegExp('(^|[^a-z0-9])' + sk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(h)) { sc += 4; why.push('address'); }
  if (from && arr(j.invited).map(low).indexOf(from) >= 0) { sc += 2; why.push('invited'); }   /* patch MAILQUOTE: being invited alone is not evidence (owner: "bids@ don't go to jobs just randomly") */
  const tw = words(j.title).filter((w, i, a) => a.indexOf(w) === i);
  const hit = nameHit(tw, hw, h);
  if (hit >= 2) { sc += Math.min(8, hit * 2) + (hit / tw.length >= 0.6 ? 1 : 0); why.push('title'); } else if (tw.length === 1 && hit === 1) { sc += 2; why.push('title'); }
  return { sc, why };
}
/* is this job CLEARLY named in the e-mail (its PO, street address or most of its name, from the e-mail's own words)? */
function named(mail, j){
  if (!j) return [];
  const h = low(jobHay(mail)), hw = {}; words(h).forEach(w => { hw[w] = 1; });
  const notes = arr(mail && mail.staffNotes).map(n => s(n && n.text)).join('\n');
  const nh = low(notes), nw = {}; words(nh).forEach(w => { nw[w] = 1; });
  const a = evidence(h, hw, j, '').why, b = notes ? evidence(nh, nw, j, '').why : [];
  return Array.from(new Set(a.concat(b)));
}
function matchJob(mail, jobs){
  const h = low(jobHay(mail)), from = low(mail && mail.from && mail.from.email);
  const hw = {}; words(h).forEach(w => { hw[w] = 1; });
  let best = null, second = 0;
  arr(jobs).forEach(j => {
    if (!j || !j.id) return;
    const e = evidence(h, hw, j, from), sc = e.sc, why = e.why;
    if (!best || sc > best.score) { second = best ? best.score : 0; best = { job: j, score: sc, why }; } else if (sc > second) second = sc;
  });
  if (!best || best.score < 4 || best.score === second) return null;   /* too weak or a tie: the estimator decides */
  if (!best.why.some(w => w !== 'invited')) return null;   /* patch MAILQUOTE: a PO#, the address or the job's name must be in the e-mail */
  return best;
}
function subName(mail){
  const f = mail && mail.from || {};
  const sig = s(mail && mail.text).match(/\n\s*(?:thanks|thank you|regards|sincerely|best)[,!.]?\s*\n+\s*([^\n]{2,60})\n+\s*([^\n]{2,80})/i);
  const company = sig && /\b(llc|inc|co\.?|company|roofing|construction|contracting|services|electric|plumbing|mechanical|drywall|painting|flooring)\b/i.test(sig[2]) ? s(sig[2]) : '';
  return { name: s(f.name) || s(f.email), company, email: low(f.email) };
}

/* patch BIDSEND: a sub sending its own number ("our price is attached") */
function isSubBid(mail){ return SUB_BID.test(s(mail && mail.subject) + '\n' + s(mail && mail.text).slice(0, 1500)); }

/* ── patch BIDSITEOK (owner 12/3: "if nick or me forward a bid from someone from our email to bids@ will that bid go
   directly into the bid portal"): a bid FORWARDED to bids@ by GrayCo staff (any @grayco-cs.com address — by domain,
   never by name) is the ORIGINAL sender's bid. unforward(mail) reads the forwarded header block (Gmail
   "---------- Forwarded message ---------", Outlook "From: … Sent: …" / "-----Original Message-----", Apple
   "Begin forwarded message:") and returns a copy of the e-mail with from = the original sender, subject = the original
   subject, text = the original body (then the staff note), and fwdBy = the staff forwarder. The files stay as they are.
   Not a staff forward (or no readable original sender) → the same e-mail back, unchanged. The staff forwarder is never
   the bidder. */
function isStaffEmail(e){ return /@(?:[a-z0-9-]+\.)*grayco-cs\.com$/i.test(low(e)); }
const FWD_MARK = /(?:^|\n)[ \t>]*(?:-{2,}\s*(?:Forwarded message|Original Message)\s*-{2,}|_{8,}|Begin forwarded message:)[^\n]*/i;
const HDR = /^[ \t>]*\*?(From|Sent|Date|To|Cc|Subject|Reply-To)\s*:\*?\s*(.*)$/i;
function unforward(mail, depth){
  const from = (mail && mail.from) || {};
  if (!mail || !isStaffEmail(from.email)) return mail;
  const t = s(mail.text).replace(/\r\n?/g, '\n');
  let at = -1; const mk = FWD_MARK.exec(t);
  if (mk) at = mk.index + (mk[0][0] === '\n' ? 1 : 0);
  else { const m = /(?:^|\n)[ \t>]*\*?From:\*?[^\n]*\n[ \t>]*\*?(?:Sent|Date):/i.exec(t); if (m) at = m.index + (m[0][0] === '\n' ? 1 : 0); }
  if (at < 0) return replyLayer(mail, t, depth || 0);   /* patch MAILQUOTE: a staff reply / forward-as-reply quoting the sub ("On … wrote:") */
  const lines = t.slice(at).split('\n'); let i = mk ? 1 : 0;
  while (i < lines.length && !s(lines[i])) i++;
  const hdr = {}; let last = '';
  for (; i < lines.length; i++) {
    const L = lines[i]; if (!s(L)) { if (Object.keys(hdr).length) break; continue; }
    const h = HDR.exec(L);
    if (h) { last = h[1].toLowerCase(); if (last === 'sent') last = 'date'; if (!hdr[last]) hdr[last] = s(h[2]); }
    else if (last && Object.keys(hdr).length && /^\s/.test(L)) hdr[last] += ' ' + s(L);   /* a wrapped header line */
    else break;
  }
  const fl = s(hdr.from), em = fl.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  if (!em) return mail;
  const email = low(em[0]);
  const name = fl.replace(/\[mailto:[^\]]*\]|<[^>]*>|\([^)]*@[^)]*\)/gi, '').replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '').replace(/["*]/g, '').replace(/\s+/g, ' ').trim();
  const body = lines.slice(i).join('\n').replace(/^\s+/, '');
  const note = stripSig(t.slice(0, at), from.name);
  const subj = s(hdr.subject) || s(mail.subject).replace(/^\s*(?:(?:fwd?|fw)\s*:\s*)+/i, '');
  const by = { email: low(from.email), name: s(from.name) };
  /* patch MAILQUOTE: the forwarded message is a GrayCo person's own (Wesley forwarding his reply to the sub) → look under it for the sub */
  if (isStaffEmail(email)) {
    if ((depth || 0) >= 3) return mail;
    const inner = unforward({ from: { email, name }, subject: subj, text: body, files: mail.files }, (depth || 0) + 1);
    if (!inner || !inner.fwdBy) return mail;
    return Object.assign({}, mail, { from: inner.from, subject: inner.subject, text: inner.text, fwdBy: by, staffNotes: (note ? [{ by, text: note }] : []).concat(inner.staffNotes || []) });
  }
  return Object.assign({}, mail, {
    from: { email, name, domain: email.split('@')[1] },
    subject: subj,
    text: body + (note ? '\n\n[Forwarded by ' + (s(from.name) || low(from.email)) + ']\n' + note : ''),
    fwdBy: by, staffNotes: note ? [{ by, text: note }] : []
  });
}
/* patch MAILQUOTE: "On Tue, Dec 1, 2026 at 9:14 AM Daniel Demo <daniel@…> wrote:" under a GrayCo person's words → the quoted message is the
   sub's (its "> " taken off); the words above are GrayCo's note */
const ON_WROTE = /(?:^|\n)[ \t>]*On\s([^\n]{4,220}?(?:\n[^\n]{0,160}?)?)\s*wrote:[ \t]*\n/i;
function replyLayer(mail, t, depth){
  const m = ON_WROTE.exec(t); if (!m) return mail;
  const em = m[1].match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  const from = mail.from || {}, by = { email: low(from.email), name: s(from.name) };
  const note = stripSig(t.slice(0, m.index), from.name);
  const quoted = t.slice(m.index + m[0].length).split('\n').map(function(L){ return L.replace(/^[ \t]*>[ \t]?/, ''); }).join('\n').replace(/^\s+/, '');
  const subj = s(mail.subject).replace(/^\s*(?:(?:fwd?|fw|re|aw)\s*:\s*)+/i, '');
  if (!em) return mail;
  const email = low(em[0]);
  const name = m[1].replace(/<[^>]*>|\[mailto:[^\]]*\]/g, '').replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '').replace(/^.*?\b(?:\d{4}|[AP]M)\b[,\s]*/i, '').replace(/^(?:at\s+)?\d{1,2}:\d{2}\s*(?:[AP]M)?\s*/i, '').replace(/["*,]/g, '').replace(/\s+/g, ' ').trim();
  if (isStaffEmail(email)) {   /* a GrayCo reply quoting another GrayCo reply: go one deeper */
    if (depth >= 3) return mail;
    const inner = replyLayer({ from: { email, name }, subject: subj, text: quoted, files: mail.files }, quoted, depth + 1);
    if (!inner || !inner.fwdBy) return mail;
    return Object.assign({}, mail, { from: inner.from, subject: inner.subject, text: inner.text, fwdBy: by, staffNotes: (note ? [{ by, text: note }] : []).concat(inner.staffNotes || []) });
  }
  return Object.assign({}, mail, { from: { email, name, domain: email.split('@')[1] }, subject: subj,
    text: quoted + (note ? '\n\n[Forwarded by ' + (s(from.name) || low(from.email)) + ']\n' + note : ''), fwdBy: by, staffNotes: note ? [{ by, text: note }] : [], viaReply: true });
}
/* a GrayCo person's typed words, without their signature / disclaimer */
function stripSig(t, nm){
  let x = s(t).replace(/\n[^\n]*(?:confidential|intended (?:solely|only) for|this e-?mail (?:and any|is|may))[\s\S]*$/i, '');
  const cut = x.search(/\n\s*(?:--\s*\n|thanks?\b[^\n]{0,20}\n|thank you\b[^\n]{0,20}\n|regards\b|best\b[^\n]{0,20}\n|sent from my )/i);
  if (cut > 0) x = x.slice(0, cut);
  x = x.split('\n').filter(function(L){ return !/grayco construction|grayco-cs\.com|^\s*\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\s*$/i.test(L) && !(s(nm) && low(L) === low(nm)) && !(s(nm) && low(L) === low(s(nm).split(/\s+/)[0])); }).join('\n');
  return s(x).slice(0, 1500);
}
/* patch MAILQUOTE (owner 12/3: "this is for cordova club apartments"): the job named in GrayCo's own note comes FIRST, ahead of the
   subject and the quoted body; then the usual evidence (PO#, address, the job's name) */
function matchJobNoted(mail, jobs){
  const notes = arr(mail && mail.staffNotes).map(function(n){ return s(n && n.text); }).filter(Boolean).join('\n');
  if (notes) { const m = matchJob({ from: { email: '' }, subject: '', text: notes }, jobs); if (m) { m.why = ['staff note'].concat(m.why); return m; } }
  return matchJob(mail, jobs);
}
/* ── patch MAILQUOTE (owner 12/3, the live Belltower "Bids received": "none of these are right") ─────────────────────────────────
   isOwnRec(x): a stored bids@ record that is GrayCo's OWN mail — sent from a GrayCo address and not a forward of an outside sender's
   message (a bid request / invitation to subs, a group mailing with the bids+unsubscribe@ footer, a staff reply) — or a "bidder" named
   GrayCo. It is never a sub bid: never on a job, never ranked (records kept, archive never purge — they are only not shown as bids).
   fixRec(x): a record stored before unforward() could read its forward (the staff forwarder became the bidder) is read again at load
   time from its own text — the original sender is the bidder. Nothing is written. */
function isGrayCoName(t){ return /\bgray\s?co\b|grayco-cs/i.test(s(t)); }
function fixRec(x){
  if (!x || typeof x !== 'object') return x;
  const sub = x.sub || {};
  if (x.fwdBy || !isStaffEmail(sub.email)) return x;
  const m = unforward({ from: { email: low(sub.email), name: s(sub.name) }, subject: s(x.subject), text: s(x.text), files: [] });
  if (!m || !m.fwdBy) return x;
  return Object.assign({}, x, { sub: { name: s(m.from.name), email: low(m.from.email), company: '' , phone: '' }, subject: s(m.subject) || s(x.subject), text: s(m.text), fwdBy: m.fwdBy, staffNotes: m.staffNotes || [], refwd: true });
}
function isOwnRec(x){
  if (!x || typeof x !== 'object') return false;
  const y = fixRec(x), sub = y.sub || {};
  if (isStaffEmail(sub.email) && !y.fwdBy) return true;
  if (isGrayCoName(sub.company) || (isGrayCoName(sub.name) && !y.fwdBy)) return true;
  if (/\bbids\+unsubscribe@/i.test(s(y.text)) && !y.fwdBy) return true;
  return false;
}
module.exports = { named, jobHay, matchJobNoted, stripSig, isOwnRec, fixRec, isGrayCoName, isBidInvite, isInviteForBids, isSubBid, matchJob, subName, words, streetKey, unforward, isStaffEmail, INVITE, HOMEOWNER };
