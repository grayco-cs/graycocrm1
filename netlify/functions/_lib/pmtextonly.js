/* ============================================================================
   GrayCo — A PM GETS ONE LEAD TEXT: THE ASSIGNMENT (patch PMTEXTONLY).   netlify/functions/_lib/pmtextonly.js

   Owner 12/18, after PMLSA went live (the PM: "Hey bro I've got 8 Text already about these lsa things still coming in" — 7:00 / 9:30 AM
   "⏰ Google LSA lead … is not rated yet" and "⏰ BID DUE TODAY"):
     "He should only be getting texts if we assign them to him only. No PMs get leads unless it says 'admin with my name - assigned you lead
      with phone number and link to lsa or whatever the lead is'. I do not want to bombard my team like that."

   THE TEAM = a PM, an APM, an estimator, a superintendent / field person — by POSITION (myscope.js index: the derived preset, the same
   GC.position() the CRM page uses), never by a name. Owners / admins, the office and the Marketing Manager are not on it.

   1. The ONLY lead text a team member ever gets is the ASSIGNMENT text, sent when a person with the ADMIN or OFFICE ROLE gives him the lead:
        GrayCo: <assigner first name> assigned you a lead: <lead name or "New caller"> · <customer phone | "no phone number yet"> ·
        CRM: https://crm.grayco-cs.com/#leads&lead=<id>[ · LSA: <the lead's Google LSA link> | · Source: <the lead's source link>]
      (owner 12/18, later: the first name only — no "(Admin)" / "(Office)"; both links tappable)
      Who assigned it: pmlsa.verdict (the pmAssign record every assign path writes; the old assignedBy names) — or, for a person's own save
      (manual), the signed-in person doing it. Automation (Auto · …, the 5 PM rule, a released hold, no record) counts as NOT assigned:
      no text. He took it himself / his own lead: no text (he knows). Once per assignment (smsalert st.pmAsg[lead] = the last person it
      was texted to — a re-save is nothing; given to someone else and back is a new assignment). The staff quiet-hours hold stays as the
      assignment text had it (smsalert notify hold / sqOnly: employees 6 PM–7 AM → 7 AM).
   2. Every other lead / bid reminder to a team member is IN THE CRM ONLY (To-Do, 📅, the 🔔 notice): no text, no e-mail — the LSA rating
      steps, the reply / GOOD / BAD ladders' PM step, BID DUE TODAY and the bid e-mails, "⏰ reach out", lead watch, nudges, new-lead / bid
      invitation texts, "assigned to you" for an automatic assignment. smsalert.notify drops team members from every lead-kind alert that is
      not the assignment text (o.pmAsg) — they get a 🔔 instead; bid-alerts deliver drops them from lead / bid e-mails (emergencies stay:
      safety). Owners' / admins' own alerts and the Marketing Manager's LSA turn are unchanged.
   Not leads (unchanged): the time clock, payroll, schedule changes, customer replies forwarded to him, sub messages, his own text
   commands' answers, emergencies (on call).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function MS(){ return require('./myscope.js'); }
function PL(){ return require('./pmlsa.js'); }

/* ── the team, by position ── */
function index(pp, owners){ try { return MS().index(pp || {}, owners || []); } catch (e) { return {}; } }
function isTeam(pp, owners, email, ix){ const p = (ix || index(pp, owners))[low(email)]; return !!(p && p.scoped); }
function teamOf(pp, owners, emails){ const ix = index(pp, owners); return (emails || []).map(low).filter(e => e && isTeam(null, null, e, ix)); }

/* ── which alerts are lead alerts (smsalert.notify options) ── */
function leadAlert(o){ o = obj(o); return (o.type === 'lead' || o.type === 'assigned' || s(o.stKind) === 'a_bidreq') && !o.pmAsg && !o.nonLead && !o.emergency; }

/* ── patch PMTEXTSTRICT (owner 12/22: "still getting way too many texts"; "PMs get leads only from admin or office. We text them the lead or
   assign on CRM and it texts them"): the ONLY automated texts a team member gets are the assignment text (o.pmAsg), an admin's typed 📌
   Follow up (nudge) and an emergency that names him (on call / his job). Everything else — customer / sub texts, missed calls, approvals,
   job notices, LSA rating steps — is a 🔔 in the CRM. Every sender to a staff cell asks this. ── */
function mayText(o, email){
  o = obj(o); const e = low(email), has = l => (Array.isArray(l) ? l : []).some(x => low(x && typeof x === 'object' ? x.email : x) === e);
  if (o.pmAsg || o.nudge === true || [o.type, o.stKind, o.kind].some(x => low(x) === 'nudge')) return true;
  return !!o.emergency && (o.direct1 === true || has(o.only) || has(o.mine) || has(o.direct));
}

/* ── the assignment text ── */
function canon(id, rec){ id = s(id) || s(obj(rec).id); const inb = s(obj(rec).inboxId); if (/^LEADIN-/.test(id)) return 'LI-' + id.slice(7); if (!/^LI-/.test(id) && /^LI-/.test(inb)) return inb; return id; }
function crmLink(key){ key = s(key); return site().replace(/^https?:\/\//, '') + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(key) ? 'LEADIN-' + key.slice(3) : key); }
const GENERIC = /^(google( lsa)? (call|caller|lead)\b.*|new (caller|lead)\b.*|unknown( caller)?|caller|lead|website lead|phone lead|missed call.*|customer|n\/a)$/i;
function nameOf(rec){ rec = obj(rec); const c = obj(rec.contact), ex = obj(rec.leadExtra);
  for (const v of [c.name, rec.contactName, ex.contactName, rec.client, rec.name, rec.title]) { const n = s(v).replace(/\s+/g, ' '); if (n && !GENERIC.test(n) && !/@/.test(n)) return clip(n, 50); }
  return 'New caller'; }
function phoneOf(rec){ rec = obj(rec); let p = ''; try { p = PL().phoneOf(rec); } catch (e) { p = ''; } if (p) return p;
  const ex = obj(rec.leadExtra); for (const v of [rec.clientPhone, rec.customerPhone, ex.clientPhone, rec.contactPhone, ex.contactPhone]) { const d = d10(v); if (d.length === 10) return d; } return ''; }
function isLsa(rec){ try { return !!require('./smsalert.js')._r.isLsaLead(rec, rec); } catch (e) { return false; } }
function googleFacts(rec){ try { return require('./lsaopen.js').headline(rec); } catch (e) { return ''; } }
/* Google's page for this call; its e-mail links stop opening after a few days, then the list of leads */
function hearLink(rec){ const u = lsaLinkOf(rec); let t = 0; try { t = require('./smsalert.js')._r.arrivedOf(rec); } catch (e) {} return u && !(/c\.gle\//.test(u) && t && require('./pmlsa.js')._D.now() - t > 3 * 864e5) ? u : 'https://ads.google.com/localservices/leads'; }
function https(v){ v = s(v); return /^https:\/\/\S+$/.test(v) ? v : ''; }
function lsaLinkOf(rec){ rec = obj(rec); const ex = obj(rec.leadExtra); return https(ex.lsaLink) || https(rec.lsaLink); }
function srcLinkOf(rec){ rec = obj(rec); const ex = obj(rec.leadExtra);
  for (const v of [rec.sourceLink, ex.sourceLink, rec.sourceUrl, ex.sourceUrl, rec.leadUrl, ex.leadUrl, obj(rec.planRoom).url, obj(rec.leadInbox).url]) { const u = https(v); if (u) return u; } return ''; }
/* o = { first, role: 'admin' | 'office', rec, key (the lead id), name / phone / link (a bid portal job's own), head (a role rule's opening,
   roleassign.js: "🚨 Mitigation lead — it's yours" … in place of "<first name> assigned you a lead") } */
function line(o){
  o = obj(o); const rec = obj(o.rec), ph = d10(o.phone).length === 10 ? d10(o.phone) : phoneOf(rec);
  const lsa = '', src = isLsa(rec) ? '' : (https(o.src) || srcLinkOf(rec));   /* patch LSANUM (owner 12/23: "These lsa links our old can't get into them"): never a Google link in the PM's text — the number */
  /* LSASENDNOPH (owner 12/28): a Google lead with no number — when they called, what / where if known, Google's page to hear the call, the CRM */
  if (isLsa(rec) && ph.length !== 10 && !s(o.head) && !s(o.link)) { const nm = s(o.name) ? clip(o.name, 50) : nameOf(rec);
    return 'GrayCo: ' + (s(o.first) || (o.role === 'admin' ? 'An admin' : 'The office')) + ' assigned you a Google lead: ' + [nm === 'New caller' ? '' : nm, googleFacts(rec)].filter(Boolean).join(' · ')
      + ' · no number yet, tap to hear the call: ' + hearLink(rec) + ' · CRM: https://' + crmLink(o.key || canon('', rec)); }
  const who = s(o.first) || (o.role === 'admin' ? 'An admin' : 'The office');   /* owner 12/18: the first name only — no "(Admin)" / "(Office)" */
  const crm = s(o.link) ? (/^https?:\/\//.test(s(o.link)) ? s(o.link) : 'https://' + s(o.link)) : 'https://' + crmLink(o.key || canon('', rec));
  return (s(o.head) ? 'GrayCo: ' + s(o.head) + ': ' : 'GrayCo: ' + who + ' assigned you a lead: ') + (s(o.name) ? clip(o.name, 50) : nameOf(rec)) + ' · '
    + (ph.length === 10 ? tidy(ph) : 'no phone number yet') + (crm.indexOf(site()) === 0 || !s(o.link) ? ' · CRM: ' : ' · Bid portal: ') + crm   /* a bid portal job with no CRM lead: its own link */
    + (lsa ? ' · LSA: ' + lsa : src ? ' · Source: ' + src : '');
}

/* ── who gave it to him: { ok, role, first, byEmail, why } — only a person with the ADMIN or OFFICE role counts ── */
const OKR = { admin: 1, office: 1 };
function firstOf(c, by){ by = s(by).replace(/\s*\([^)]*\)\s*/g, ' ').trim(); if (/@/.test(by)) by = s(obj(c && c.nameOf)[low(by)]); if (/@/.test(by)) by = ''; return clip(by.split(/\s+/)[0] || '', 20); }
async function assigner(rec, email, o){
  o = obj(o); let c = o.c || null; if (!c) { try { c = await PL().ctx(o.pp); } catch (e) { c = null; } }
  if (!c) return { ok: false, why: 'people not read' };
  let v = {}; try { v = PL().verdict(rec, email, c); } catch (e) { v = { ok: false, why: 'could not check' }; }
  if (v.ok && OKR[v.role]) { const pa = obj(obj(rec).pmAssign); return { ok: true, role: v.role, first: firstOf(c, v.by || pa.by || pa.byEmail), byEmail: low(pa.byEmail), why: v.why }; }
  /* a person's own save (the CRM assign, a text command): the signed-in person doing it now */
  const be = low(o.byEmail);
  if (o.manual && be && be !== low(email)) { const r = PL().roleOfEmail(c, be); if (OKR[r]) return { ok: true, role: r, first: firstOf(c, s(c.nameOf[be]) || o.byName), byEmail: be, why: 'assigned by the ' + r + ' (this save)' }; }
  /* owner 12/18: the Lead Insurance PM may give a lead the 2-hour insurance rule gave HIM to another PM — a person's assignment */
  const rr = obj(obj(rec).roleRule);
  if (o.manual && be && be !== low(email) && rr.rule === 'ins' && low(rr.to) === be) return { ok: true, role: 'insLead', first: firstOf(c, s(c.nameOf[be]) || o.byName), byEmail: be, why: 'handed on by the Lead Insurance PM (a 2-hour insurance rule lead)' };
  return { ok: false, auto: !!v.auto, why: v.role === 'self' || v.role === 'own' ? 'he took it himself / his own lead (no text)' : 'not assigned by the office or an admin — ' + s(v.why || 'no record') };
}

module.exports = { isTeam, teamOf, index, leadAlert, mayText, canon, crmLink, nameOf, phoneOf, lsaLinkOf, srcLinkOf, line, assigner, firstOf };
