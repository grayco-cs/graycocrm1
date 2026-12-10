/* ============================================================================
   GrayCo — WHAT IN AN E-MAIL IS NOT THE BID.   netlify/functions/_lib/mailnoise.js   (patch MAILQUOTE2, owner 12/10)

   Owner (12/10, a job's "Bids received"): an e-mailed sub bid (forwarded to bids@, vague body "Appreciate you letting us give you a
   quote!…") showed "$166,460 summed — the lines added up" — the pieces were the sub's SIGNATURE: the street ("41 County Road 512" → 512),
   the Google-Maps links Gmail puts under an address ("…/maps/search/41+County+Road+512+Wynne,+AR+72999" → 512 + 72,999), the zip and the
   phone's URL form ("(501)%20555-0199" → 501 + 20,555). The same signature (the town, the road, "maps/search") also put the bid on the
   WRONG job ("this is for belltower not this job").

   contactLine(L)  a line that is contact info, never a price or a job name: a URL / mailto / tel / maps link, a phone / fax / cell
                   line, an e-mail address line, a street-address line, a "City, ST 12345" line, a bare zip.
   strip(t)        URLs, e-mail addresses and phone numbers taken out of a line (same text otherwise).
   sigAt(lines)    where a signature block starts: "--", "Sent from my …", "Get Outlook…", or a short sign-off line ("Thanks,",
                   "Regards", "Best,") — -1 when none.
   jobText(text)   the e-mail's words that can NAME a job: each message in the thread (the quoted ones too — a sub replying to
                   GrayCo's "Bid Request – <job>" names it) without its signature block, contact lines, links, phones or e-mails.
   Pure — no I/O.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }

const URL_RE = /<?\b(?:https?:\/\/|www\.)[^\s<>]*>?|<?\b(?:mailto|tel|sms):[^\s<>]*>?/gi;
const EMAIL_RE = /<?[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}>?/gi;
const PHONE_RE = /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})(?:[\s.-]|%20)?\d{3}(?:[\s.-]|%20)?\d{4}\b/g;
const CONTACT_HEAD = /^\s*(?:[-*•|]\s*)?(?:phone|ph|tel|telephone|cell|cel|mobile|mob|office|ofc|fax|direct|main|work|text|c|o|m|p|f|t|e|w|email|e-mail|web|website|address|addr)\s*[:.#]/i;
const STREET_WORD = '(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|pkwy|parkway|hwy|highway|cv|cove|pl|place|cir|circle|trl|trail|pike|loop|run|sq|square|ter|terrace|county\\s+road|county\\s+rd|co\\.?\\s+rd|cr|state\\s+route|route|rte|sr|us|box)';
const STREET_LINE = new RegExp('^\\s*(?:\\d{1,6}[a-z]?\\s+(?:[NSEW]\\.?\\s+)?(?:[A-Za-z0-9.\'-]+\\s+){0,4}' + STREET_WORD + '\\b\\.?(?:\\s+\\d{1,6}[a-z]?)?(?:\\s*,?\\s*(?:suite|ste|apt|unit|#)\\s*[\\w-]+)?(?:\\s*,?\\s*[A-Za-z .\'-]{2,40},?\\s+[A-Z]{2}\\.?(?:\\s+\\d{5}(?:-\\d{4})?)?)?\\s*\\.?|(?:p\\.?\\s?o\\.?\\s+box|box)\\s+\\d+.*)\\s*$', 'i');
const ST = '(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|Arkansas|Tennessee|Mississippi|Alabama|Texas|Missouri|Kentucky|Georgia|Louisiana)';
const CITY_LINE = new RegExp("^\\s*[A-Za-z][A-Za-z.'-]*(?:\\s+[A-Za-z][A-Za-z.'-]*){0,2}(?:,\\s*" + ST + "\\.?(?:,?\\s+\\d{5}(?:-\\d{4})?)?|\\s+" + ST + "\\.?,?\\s+\\d{5}(?:-\\d{4})?)\\s*$");
const ZIP_LINE = /^\s*\d{5}(?:-\d{4})?\s*$/;
const SIGNOFF = /^\s*(?:thanks?(?:\s+(?:you|again|so\s+much))?|thank\s+you(?:\s+(?:again|so\s+much))?|many\s+thanks|regards|best(?:\s+regards)?|kind\s+regards|warm\s+regards|sincerely|respectfully|cheers|gracias|saludos|atentamente|v\/r|thx)\s*[,.!-]*\s*$/i;
function linkish(L){
  const t = s(L); if (!t) return false;
  const left = t.replace(URL_RE, ' ').replace(EMAIL_RE, ' ').replace(/[<>()\[\]\s]+/g, '');
  return left.length <= 2 && t.length > 4;
}
function contactLine(L){
  const t = s(L); if (!t) return false;
  if (/\$\s?\d/.test(t)) return false;   /* a priced line is never contact info */
  if (linkish(t)) return true;
  if (/%20|\+[A-Za-z]+,?\+[A-Z]{2}\+\d{5}|maps\/(?:search|place|dir)\//i.test(t)) return true;
  if (CONTACT_HEAD.test(t) && (PHONE_RE.test(t) || EMAIL_RE.test(t) || URL_RE.test(t) || /\d{3}/.test(t))) { PHONE_RE.lastIndex = 0; EMAIL_RE.lastIndex = 0; URL_RE.lastIndex = 0; return true; }
  PHONE_RE.lastIndex = 0; EMAIL_RE.lastIndex = 0; URL_RE.lastIndex = 0;
  const noPhone = t.replace(PHONE_RE, ' ').replace(EMAIL_RE, ' ').replace(URL_RE, ' ').replace(/\b(?:ext|x)\.?\s*\d{1,5}\b/gi, ' ').replace(/[\s|•·,;:()<>\/-]+/g, '');
  if (noPhone.length <= 3 && /\d{3}/.test(t)) return true;   /* only phone numbers / e-mails on the line */
  if (STREET_LINE.test(t) || CITY_LINE.test(t) || ZIP_LINE.test(t)) return true;
  return false;
}
function strip(L){ return s(L).replace(URL_RE, ' ').replace(EMAIL_RE, ' ').replace(PHONE_RE, ' ').replace(/[ \t]{2,}/g, ' '); }
/* where the signature starts in these lines (-1 none) */
function sigAt(lines){
  for (let i = 0; i < lines.length; i++) {
    const L = s(lines[i]);
    if (/^--\s*$/.test(L) || /^(?:sent from my|get outlook for|enviado desde mi)\b/i.test(L)) return i;
    if (SIGNOFF.test(L) && i > 0) return i;
  }
  return -1;
}
/* split a thread into its messages at the quoted-history markers (each keeps its own lines) */
const MARKS = /\n(?=[ \t>]*(?:On [^\n]{4,220}wrote:|El [^\n]{4,220}escribi[oó]:|-{2,}\s*(?:Original Message|Forwarded message|Mensaje reenviado)\s*-{2,}|Begin forwarded message:|_{8,}[ \t]*\n[ \t]*\*?From:|\*?From:\*?[^\n]+\n[ \t>]*\*?(?:Sent|Date):))/i;
function jobText(text){
  const t = '\n' + s(text).replace(/\r\n?/g, '\n');
  return t.split(MARKS).map(function(part){
    const lines = part.split('\n').map(function(L){ return L.replace(/^[ \t>]+/, ''); });
    const at = sigAt(lines);
    return (at >= 0 ? lines.slice(0, at) : lines).filter(function(L){ return !contactLine(L); }).map(strip).join('\n');
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
module.exports = { contactLine, strip, sigAt, jobText, linkish, SIGNOFF };
