/* ============================================================================
   GrayCo — "WHAT THEY SAID" IN THE STAFF LEAD TEXT (patch LEADINFO).   netlify/functions/_lib/leadinfo.js

   Owner 12/10: "i need the messages and what they say on websites phone calls recordings for calls voicemails etc when we get the
   lead text so i know some info on the project before i call back".

   The new-lead text (smsalert.js leads), the PM's lead text (pmLeadText / pmAssignText), the new-lead / assigned phone push
   (bid-alerts.js) and the 🔔 For you notice (jobassign.js leadNotice) carry a short part with what the customer actually said:
     · a website form / an e-mail to leads@ / a text to the GrayCo number / a Google LSA message: their own words;
     · a call with a transcript: the start of the transcript (only the caller's lines when the transcript names the speakers);
     · a voicemail: its transcription;
     · a missed call: what they said to the call screening ("in a few words, what work do you need?");
   trimmed to about 300 characters ("…" when cut), then the source and the key facts that are on the lead (service / type, the
   address or town, best time to call, insurance claim yes / no — each only when present), and "Listen / read all: <the lead in
   the CRM>" (the CRM lead page plays the recording through the signed-in call-recording function — never a raw recording URL).
   ONLY what is on the lead: nothing is made up or summarized. A recording with no transcript yet says so in the text; the
   transcript shows on the lead in the CRM when it is ready (no second text from here).
   Cleaned first: HTML tags, quoted reply chains ("On … wrote:", "> …", "-----Original Message-----"), signatures ("-- ",
   "Sent from my iPhone"), system lines the CRM itself wrote. Card / bank / SSN-like numbers are masked.
   Pure: no I/O. Tests: tools/tests/test_LEADINFO_fn.mjs.
   ========================================================================== */
'use strict';
const WORDS = 300;    /* the excerpt */
const MAX = 459;      /* the whole text: 3 SMS segments of 153 characters */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x != null) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function one(v){ return s(v).replace(/\s+/g, ' ').trim(); }
function clip(v, n){ v = one(v); if (v.length <= n) return v; const c = v.slice(0, Math.max(0, n - 1)), w = c.replace(/\s+\S*$/, ''); return (w.length > n * 0.6 ? w : c).replace(/[\s,;:.-]+$/, '') + '…'; }

/* ── never a card / bank / SSN number ── */
function mask(t){
  t = String(t == null ? '' : t);
  t = t.replace(/\b(routing|account|acct|a\/c|bank)(\s*(?:no\.?|number|num|#))?\s*[:#]?\s*\d[\d -]{3,}\d/gi, (m, k, n) => k + (n || '') + ' [number hidden]');
  t = t.replace(/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, '[number hidden]');                       /* SSN shape */
  t = t.replace(/\d(?:[ -]?\d){8,}/g, m => { const d = m.replace(/\D/g, '').length; if (d === 9 || (d >= 12 && d <= 19)) return '[number hidden]'; return m; });   /* 9 digits (SSN / routing), 12–19 (a card / an account); a phone (10 / 11) stays */
  return t;
}
/* ── HTML, quoted replies, signatures ── */
function unhtml(t){
  t = String(t == null ? '' : t);
  if (!/<[a-z!\/][^>]*>/i.test(t)) return t;
  return t.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<blockquote[\s\S]*$/i, '').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => { try { return String.fromCharCode(+n); } catch (e) { return ' '; } });
}
const CUT = [
  /^\s*On\s.{0,200}?\bwrote:\s*$/im,                        /* Gmail / Apple quoted reply */
  /^\s*-{2,}\s*(Original|Forwarded) Message\s*-{2,}/im,
  /^\s*_{6,}\s*$/m,                                         /* Outlook */
  /^\s*From:\s.+\n\s*(Sent|Date):\s/im,
  /^\s*--\s*$/m,                                            /* signature delimiter */
  /^\s*Sent from my\s\w+/im, /^\s*Get Outlook for\s/im, /^\s*Sent via\s/im,
  /^\s*(Thanks|Thank you|Regards|Best|Best regards|Sincerely|Cheers),?\s*\n\s*[A-Z][\w.'-]*(\s+[A-Z][\w.'-]*){0,2}\s*(\n|$)(?![\s\S]*\?)/m   /* "Thanks,\nPat Smith" at the end */
];
function clean(t){
  t = unhtml(t).replace(/\r\n?/g, '\n');
  t = t.split('\n').filter(l => !/^\s*>/.test(l)).join('\n');
  let cut = t.length; CUT.forEach(rx => { const m = rx.exec(t); if (m && m.index > 0 && m.index < cut) cut = m.index; }); t = t.slice(0, cut);
  return one(mask(t));
}
/* the caller's side of a transcript, when it names the speakers; else the whole text without "Speaker 1:" labels */
const SPK = /^\s*(caller|customer|client|homeowner|speaker\s*\d+|agent|rep|office|grayco|staff|receptionist|voicemail)\s*(\([^)]*\))?\s*[:\-–]\s*/i;
function callerSide(t){
  const lines = s(t).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (lines.some(l => /^\s*(caller|customer|client|homeowner)\s*(\([^)]*\))?\s*[:\-–]/i.test(l))) return lines.filter(l => /^\s*(caller|customer|client|homeowner)\b/i.test(l)).map(l => l.replace(SPK, '')).join(' ');
  return lines.map(l => l.replace(SPK, '')).join(' ');
}
/* lines the CRM wrote itself, never the customer's words */
const SYSTEM = /^(missed call \d{4}-|a potential customer (called|messaged)|a google local services|text message \d|referred by .{1,80}\(grayco referral program)/i;

function merged(rec){ rec = obj(rec); return Object.assign({}, rec, { leadExtra: Object.assign({}, obj(obj(rec.raw).leadExtra), obj(rec.leadExtra)) }); }
function srcName(r){ const ex = obj(r.leadExtra); return one(r.source || ex.leadSource || r.leadSource); }
function msgLabel(r){
  const ex = obj(r.leadExtra), src = low(srcName(r));
  if (r.websiteLead || ex.websiteLead || /^website/.test(src) || s(r.origin) === 'website') return /e-?mail|leads@/.test(src) ? 'E-mail' : 'Website form';
  if (/e-?mail|leads@|bids@|claims@/.test(src)) return 'E-mail';
  if (/google\s*lsa|local services/.test(src)) return 'Google LSA';
  return srcName(r) ? clip(srcName(r), 30) : 'Message';
}

/* ── what is on the lead → { kind, label, words, cut, pending, facts[] } ── */
function info(rec, o){
  const r = merged(rec), ex = obj(r.leadExtra), said = Object.assign({}, obj(r.said), obj(ex.said));
  const recs = arr(ex.callRecs).filter(x => x && typeof x === 'object'), tr = obj(ex.callTranscript), trText = s(tr.text);
  const vm = s(tr.kind) === 'voicemail' || (!!recs.length && recs.every(x => s(x.kind) === 'voicemail'));
  const lsa = /google\s*lsa|local services/i.test(srcName(r)) || s(r.lsaCheck || ex.lsaCheck) === 'pending';
  let kind = '', label = '', raw = '';
  if (trText) { kind = vm ? 'voicemail' : 'call'; label = vm ? 'Voicemail' : (lsa ? 'Google LSA call' : 'Call') + ' transcript'; raw = callerSide(trText); }
  else if (arr(ex.lsaTexts).length) { kind = 'message'; label = 'Google LSA message'; raw = arr(ex.lsaTexts).map(s).filter(Boolean).join(' / '); }
  else if (s(ex.textBody || r.textBody)) { kind = 'text'; label = 'Text message'; raw = s(ex.textBody || r.textBody); }
  else if (s(ex.callerSaid || r.callerSaid)) { kind = 'said'; label = 'Said on the call'; raw = s(ex.callerSaid || r.callerSaid); }
  else {
    const m = [said.message, r.message, r.scope].map(s).find(x => x && !SYSTEM.test(x)) || '';
    if (m) { kind = 'message'; label = msgLabel(r); raw = m; }
  }
  let words = kind === 'call' || kind === 'voicemail' ? one(mask(raw)) : clean(raw);
  const pending = !trText && (recs.length > 0 || /^https:\/\//.test(s(ex.lsaRecUrl)));
  if (!label) label = pending ? (vm ? 'Voicemail' : lsa ? 'Google LSA call' : 'Call') : ex.missedCall || r.missedCall ? 'Missed call' : lsa ? 'Google LSA' : msgLabel(r);
  /* patch LEADHIDE (owner 12/10): for a non-admin (o.admin === false) never the source / channel — "GrayCo lead", or what the recording is */
  const hide = !!(o && o.admin === false);
  if (hide) { label = kind === 'call' ? 'Call transcript' : kind === 'voicemail' || (pending && vm) ? 'Voicemail' : pending ? 'Call' : 'GrayCo lead'; try { words = require('./leadhide.js').staffText(words, require('./leadhide.js').namesOf(r)); } catch (e) {} }
  /* the key facts, each only when it is there */
  const facts = [];
  const svc = one(said.service || ex.service || ex.lsaJob || r.service || r.projectType || (hide ? '' : r.websiteForm || ex.websiteForm));
  if (svc && low(svc) !== low(label)) facts.push(clip(svc, 40));
  const addr = one(r.address), town = [one(r.city), one(r.state)].filter(Boolean).join(', ');
  const where = addr ? (town && low(addr).indexOf(low(one(r.city))) < 0 ? addr + ', ' + town : addr) : town;
  if (where) facts.push(clip(where, 60));
  if (s(said.bestTime)) facts.push('Best time: ' + clip(said.bestTime, 40));
  const cl = low(said.claim || said.claimFiled || ex.claimFiled || r.claimFiled);
  if (/^(y|yes|true|filed|already)/.test(cl)) facts.push('Insurance claim: yes'); else if (/^(n|no|false|not)/.test(cl)) facts.push('Insurance claim: no');
  return { kind, label, words, pending, vm, facts };
}

/* ── the text part: room = the characters left for it (the head and the tail are the caller's) ──
   "Said (Website form): "…"\nRoof repair · 12 Oak St, Bartlett, TN · Best time: mornings\nListen / read all: <link>" */
function part(rec, o){
  o = o || {}; const i = info(rec, o), link = s(o.link).replace(/^https?:\/\//, '');
  const tail = link ? '\nListen / read all: ' + link : '';
  const note = i.pending ? ' (' + (i.vm ? 'voicemail' : 'call') + ' recorded; transcript will be on the lead)' : '';
  const facts = [i.label + note].concat(i.facts).join(' · ');
  const pre = o.pre == null ? '\n"' : o.pre, post = o.post == null ? '"' : o.post;   /* pre / post: ' says "' … '".' when the words follow the name */
  const build = (n, withFacts) => (i.words && n > 0 ? pre + clip(i.words, n) + post : '') + (withFacts ? '\n' + facts : '') + tail;
  const room = o.room == null ? MAX : o.room;
  let n = Math.min(WORDS, o.words || WORDS), out = build(n, true);
  while (out.length > room && n > 60 && i.words) { n -= Math.max(10, out.length - room); out = build(Math.max(60, n), true); }
  if (out.length > room) out = build(Math.max(60, n), false);
  if (out.length > room) out = build(0, true);
  if (out.length > room) out = tail;
  return out;
}
/* a one-line version for a phone push / the 🔔 notice (no link: the notice / push opens the lead) */
function short(rec, n, o){
  const i = info(rec, o); n = n || 160;   /* patch LEADHIDE: o.admin === false → no source */
  const f = [i.label + (i.pending ? ' (recorded; transcript on the lead)' : '')].concat(i.facts).join(' · ');
  if (!i.words && !i.facts.length && !i.pending) return '';
  return (i.words ? '"' + clip(i.words, Math.max(40, n - f.length - 4)) + '" ' : '') + '(' + f + ')';
}
module.exports = { info, part, short, clean, mask, callerSide, clip, MAX, WORDS };
