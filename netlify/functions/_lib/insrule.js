/* netlify/functions/_lib/insrule.js — patch CLAIMAUTO (owner 12/23: "Insurance, TPA and word-of-mouth jobs that get into the system
   automatically as insurance go into the Insurance tab too, as a lead and a claim, with TPA or not. If anything gets in the system with
   a claim number it's automatically insurance."). Pure, no I/O. The SAME text is in index.html (window._gcInsRule, tools/patch_CLAIMAUTO.py).
   ONE RULE, for leads and jobs, whatever door they came in:
     1. a claim number in a field → insurance, always;
     2. a person said "not insurance" (isInsurance / insuranceClaim false, insurance "no") → not insurance;
     3. flagged insurance, insurance "yes", a claim record, a TPA / program, or a type / source that says insurance → insurance;
     4. "Claim # …" in the words that came with it (message, notes) → insurance;
     5. else null: the caller's own words decide (water damage, storm …).
   verdict(r) → true | false | null · claimNoOf(r) · claimNoInText(t) · textClaimNo(r) · tpaOf(r) → name or '' · saidNo(r)
   stamp(rec, f) → puts the claim number / TPA / flag on a new Lead Inbox record (server intake) */
var GC_INSRULE = (function(){
'use strict';
function s(v){ return v == null ? '' : typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function key(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
var NO_KEYS = ['claimNumber', 'claimNo', 'claimNum', 'claim_number', 'insClaimNumber', 'insuranceClaimNumber', 'claim'];
/* a typed claim number: something with a digit in it ("none", "n/a", "pending", "0" are not) */
function okTyped(v){ v = s(v); var k = key(v); return k.length >= 3 && /\d/.test(k) && !/^0+$/.test(k) && !/^\d{4}-\d{2}-\d{2}T/.test(v) && !/^(none|na|tbd|pending|no|yes)$/.test(k) ? v.slice(0, 60) : ''; }
function fieldNo(o){
  for (var i = 0; i < NO_KEYS.length; i++) { var v = o[NO_KEYS[i]]; if (v && typeof v === 'object') v = v.number || v.claimNumber || v.claimNo; v = okTyped(v); if (v) return v; }
  return '';
}
function claimNoOf(r){ r = obj(r); return fieldNo(r) || fieldNo(obj(r.leadExtra)); }
/* "Claim #: 12-34B56", "claim number is 0012345678", "Claim No. AB-99812" — never a phone number, a date or a warranty / lien claim */
var TX = /(^|[^a-z])((?:warranty|lien|small)\s+)?claims?\s*(?:(?:#|no\b\.?|num(?:ber)?\b\.?|id\b)(?:\s*(?:is\b|=|:|#|\u2013|\u2014|-))*\s*|:\s*)([a-z0-9][a-z0-9\-\/]{3,29})/ig;
function claimNoInText(t){
  t = s(t); if (!/claim/i.test(t)) return ''; t = t.slice(0, 20000); TX.lastIndex = 0; var m;
  while ((m = TX.exec(t))) {
    var v = m[3].replace(/[\-\/]+$/, ''), d = v.replace(/\D/g, ''), named = /#|no\b|num|id\b/i.test(m[0].slice(0, m[0].length - m[3].length).replace(/claims?/i, ''));
    if (m[2] || d.length < (named ? 3 : 5) || key(v).length < (named ? 5 : 6) || /^0+$/.test(d)) continue;
    if (/^\d{3}-\d{3}-\d{4}$/.test(v) || /^\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}$/.test(v) || /^\d{4}-\d{2}-\d{2}$/.test(v)) continue;
    return v;
  }
  return '';
}
function words(r){
  r = obj(r); var x = obj(r.leadExtra), out = [];
  [r.message, r.subject, r.title, r.scope, r.desc, r.description, r.need, x.message, obj(x.said).message].forEach(function(v){ v = s(v); if (v) out.push(v); });
  [r.notes, r.matchNotes].forEach(function(n){ if (Array.isArray(n)) n.slice(0, 12).forEach(function(y){ out.push(s(y) || s(obj(y).text) || s(obj(y).note)); }); else if (s(n)) out.push(s(n)); });
  return out;
}
function textClaimNo(r){ var l = words(r); for (var i = 0; i < l.length; i++) { var v = claimNoInText(l[i]); if (v) return v; } return ''; }
/* patch CLAIMWAY: what happened, in the caller's words, where the word itself does not say insurance: "a car hit my house", a break-in, a sewage backup, a burst pipe.
   A car, a driveway or a garage that is only mentioned is no loss: something has to have hit a building. → 'Vehicle' · 'Theft / vandalism' · 'Water' · '' */
var V = '(?:cars?|trucks?|suvs?|vans?|vehicles?|automobiles?|pick-?ups?|semis?|bus|buses|trailers?|motorcycles?|drivers?)', B = '(?:house|home|garage|building|store|shop|office|church|restaurant|apartments?|condo|property|wall|porch|carport|storefront|living room|bedroom|kitchen|bathroom|roof|brick)', HIT = '(?:hit|hits|struck|crash(?:ed|es)|rammed|slammed|smashed|plow(?:ed|s)|collided)';
var VEH = [new RegExp('\\b' + V + '\\b[^.!?;|\\n]{0,60}?\\b' + HIT + '\\b[^.!?;|\\n]{0,40}?\\b' + B + '\\b', 'i'), new RegExp('\\b' + HIT + '\\b[^.!?;|\\n]{0,30}?\\b' + B + '\\b[^.!?;|\\n]{0,30}?\\bwith (?:his|her|their|a|the|my) ' + V + '\\b', 'i'),
  new RegExp('\\b' + B + '\\b[^.!?;|\\n]{0,30}?\\b(?:hit|struck|rammed|damaged) by (?:a|an|the|my|our|his|her|some)?\\s*(?:\\w+ ){0,2}' + V + '\\b', 'i'), /\bvehicle (?:impact|strike|collision|crash)\b/i, new RegExp('\\b' + V + ' (?:damage|crash|accident)\\b[^.!?;|\\n]{0,20}?\\b(?:to|into|at|on)\\b[^.!?;|\\n]{0,20}?\\b' + B + '\\b', 'i')];
var RAN = new RegExp('(\\w+)\\s+(?:ran|drove|backed|rolled|went)\\s+(?:up |right |straight |off the road |back )*(into|through)\\b[^.!?;|\\n]{0,40}?\\b' + B + '\\b', 'i'), VWORD = new RegExp('\\b' + V + '\\b', 'i');
function vehicleIn(t){
  if (!VWORD.test(t)) return false; if (VEH.some(function(r){ return r.test(t); })) return true;
  return t.split(/[.!?;|\n]/).some(function(x){ var m = RAN.exec(x); return !!m && !/^(be|been|being|get|gets)$/i.test(m[1]) && VWORD.test(x.slice(0, m.index + m[0].length)); });   /* "so a truck can be backed into the garage" is a wish */
}
function loss(t){
  t = s(t).slice(0, 20000); if (!t) return '';
  if (vehicleIn(t)) return 'Vehicle';
  if (/\bburglar(y|ies|ized)\b|\bvandal(ism|ized|s)\b|\bbroke(n)? into\b|\bbreak-?in\b(?! prevent)|\b(some(body|one)|they|burglars?|thie(f|ves)) broke in\b|\b(was|were|been|got) robbed\b|\btheft\b(?! (prevent|protect|proof))|\b(copper|pipes?|wir(e|ing)|appliances?|units?|ac|materials?) (was|were|got) stolen\b/i.test(t) && !/\b(prevent|avoid|protect(ion)? (from|against)|deter)\b[^.!?;|\n]{0,20}\b(theft|break-?ins?|burglar|vandal)/i.test(t)) return 'Theft / vandalism';
  if (/\bsew(age|er)\b[^.!?;|\n]{0,20}\b(back(s|ed|ing)?[- ]?(ed )?up|overflow(s|ed|ing)?|spill(s|ed)?|flood(s|ed)?)\b|\braw sewage\b|\b(burst|busted) (water )?pipes?\b|\bpipes? (has |have |just )?(burst|busted)\b/i.test(t)) return 'Water';
  return '';
}
/* the TPA / program: its own field, else a program we know named as the source */
var KNOWN = [['Contractor Connection', /contractor\s*connection/i], ['Alacrity', /\balacrity\b/i], ['Altimeter', /\baltimeter\b/i], ['Code Blue', /\bcode\s*blue\b/i], ['Accuserve', /\baccuserve\b/i], ['Sedgwick', /\bsedgwick\b/i], ['Westhill', /\bwesthill\b/i], ['Lionsbridge', /\blionsbridge\b/i]];
function okName(v){ v = s(v); return v.length >= 2 && !/^(none|no|n\/?a|tbd|direct|not set|-+)\b/i.test(v) && !/^(yes|true)$/i.test(v) ? v.slice(0, 60) : ''; }
function tpaOf(r){
  r = obj(r); var x = obj(r.leadExtra), i, v;
  var f = [r.tpa, r.tpaName, r.tpaProgram, r.insuranceProgram, x.tpa, x.tpaName, x.insuranceProgram]; for (i = 0; i < f.length; i++) { v = okName(f[i]); if (v) return v; }
  var src = [r.program, r.source, r.leadSource, r.sourceRef, r.company, r.gc, r.partner, r.fromEmail, r.referredBy, x.program, x.leadSource, x.partner, x.company].map(s).join(' | ');
  for (i = 0; i < KNOWN.length; i++) if (KNOWN[i][1].test(src)) return KNOWN[i][0];
  v = okName(r.program); return v && /\btpa\b|insur/i.test(v) ? v : '';
}
function saidNo(r){
  r = obj(r); var x = obj(r.leadExtra), no = /^(no|false|none)$/i;
  return r.isInsurance === false || r.insuranceClaim === false || no.test(String(r.insurance == null ? '' : r.insurance).trim()) || no.test(String(x.insurance == null ? '' : x.insurance).trim());
}
var TYPE_INS = /\binsur(?:ance|ed)\b|\bclaims?\b|\btpa\b|third.party.admin|(?:insurance|carrier|tpa|managed.repair|restoration)\s+(?:program|network)/i;
function verdict(r){
  r = obj(r); if (claimNoOf(r)) return true;
  if (saidNo(r)) return false;
  var x = obj(r.leadExtra);
  if (r.isInsurance === true || r.insuranceClaim === true || x.isInsurance === true || x.insuranceClaim === true || s(r.claimId) || low(r.leadRole) === 'insurance' || /^(yes|true|y)$/i.test(String(r.insurance == null ? '' : r.insurance).trim()) || /^(yes|true|y)$/i.test(String(x.insurance == null ? '' : x.insurance).trim())) return true;
  if (tpaOf(r)) return true;
  if (TYPE_INS.test([r.type, r.jobType, r.leadKind, r.projectType, r.category, r.source, r.leadSource, r.sourceRef, r.origin].map(s).join(' | '))) return true;
  if (textClaimNo(r)) return true;
  return null;
}
/* a new record from an intake (form, call, text, e-mail, partner): the number and the TPA found go in their fields */
function stamp(rec, f){
  if (!rec || typeof rec !== 'object') return rec; f = obj(f);
  var x = rec.leadExtra = obj(rec.leadExtra), no = claimNoOf(rec) || okTyped(f.claimNumber) || claimNoInText(f.message) || textClaimNo(rec), tpa = okName(f.tpa) || tpaOf(rec);
  var filed = /^(y|yes|true|filed|already)\b/i.test(s(f.claimFiled));
  if (!no && saidNo(rec)) return rec;
  if (!no && !tpa && !filed && verdict(rec) !== true) return rec;
  rec.isInsurance = true; x.isInsurance = true; x.insurance = 'yes';
  if (no) { rec.claimNumber = no; x.claimNumber = no; }
  if (tpa) { rec.tpa = tpa; x.tpa = tpa; }
  return rec;
}
/* patch CLAIMJOB: a job and its own lead are one claim. "Not insurance" on a job counts only when a person said it (insuranceTaggedBy carries who);
   a job that was made by itself, or before this rule, carries a bare "false" that nobody said: then the lead's word counts */
function ofJob(p, l){
  p = obj(p); if (claimNoOf(p)) return true;
  if (p.isInsurance === false && !s(p.insuranceTaggedBy) && l && typeof l === 'object') { var q = {}, k; for (k in p) q[k] = p[k]; delete q.isInsurance; if (saidNo(q)) return false; return verdict(l) === true; }
  var v = verdict(p); return v !== null ? v : !!l && verdict(l) === true;
}
function leadOf(p, leads){
  p = obj(p); var pid = s(p.id), own = [p.leadId, p.fromLeadId, p.fromLead, p.convertedFrom].map(s).filter(Boolean), i, l; if (!Array.isArray(leads)) return null;
  for (i = 0; i < leads.length; i++) { l = leads[i]; if (l && s(l.id) && own.indexOf(s(l.id)) >= 0) return l; }
  if (pid) for (i = 0; i < leads.length; i++) { l = leads[i]; if (l && (s(l.projectId) === pid || s(l.pid) === pid || s(l.convertedTo) === pid || s(l.jobId) === pid)) return l; }
  return null;
}
/* the adjuster: his own fields, else the line the claims mailbox wrote in the lead's notes ("Adjuster: name · phone · e-mail") */
/* a name as people write it: one to four words of letters with capitals ("Ada Adjuster", "J. van Dyke", "Smith, John", "Pat Sample (adjuster)"), or two
   small ones typed on a phone. A sentence, an e-mail, a phone number or a remark is not a name: then ''. The customer's page shows only this. */
var NOT_NAME = /^(a|the|and|or|but|not?|yes|us|we|our|he|him|his|she|her|hers|they|them|their|it|its|you|your|me|i|is|was|are|be|has|had|have|to|of|for|on|at|by|with|this|that|too|very|wont|won't|dont|don't|cant|can't|does|did|do|call|called|calls|ask|push|pushed|wait|waiting|hard|bad|slow|rude|mean|liar|lies|lied|lowball|lowballed|lowballs|cheap|idiot|jerk|difficult|stubborn|never|always|again|need|needs|send|sent|tbd|tba|none|unknown|pending|unassigned|denied|denies|refused|refuses|claim|estimate|supplement|office|lady|someone|still|new|old|same|see|check|today|tomorrow|soon)$/i;
function personName(v){
  v = s(v).replace(/\s+/g, ' ').slice(0, 200); var tag = (/ \((?:(?:desk|field|independent) )?adjuster\)$/i.exec(v) || [''])[0], n = tag ? v.slice(0, -tag.length) : v, w = n.replace(/, /g, ' ').split(' '), L = 'A-Za-z\\u00C0-\\u024F';
  if (!n || n.length > 50 || w.length > 4 || (n.match(/,/g) || []).length > 1 || !w.every(function(x){ return new RegExp('^[' + L + "][" + L + ".'\\u2019-]*$").test(x) && !NOT_NAME.test(x.replace(/\.$/, '')) && !/^(an|my|will|guy|soon|nice)$/.test(x); })) return '';
  if (w.every(function(x){ return x === x.toLowerCase(); })) return w.length === 2 ? w.map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); }).join(' ') + tag : '';
  return w.every(function(x, i){ return x.charAt(0) !== x.charAt(0).toLowerCase() || (i > 0 && /^(van|von|der|den|de|del|della|da|di|du|la|le|bin|al|el|y|ter)$/.test(x)); }) ? v : '';
}
/* a phone number out of its box: the number (and extension), never the words around it */
function phoneOnly(v){ var m = /(?:\+|\()?\d[\d\s().-]{5,18}\d(?:\s*(?:x|ext\.?|#)\s*\d{1,6})?/i.exec(s(v)); return m ? m[0].trim() : ''; }
function adjOf(r){
  function adjLine(t){ var c = { name: '', phone: '', email: '' }, q = /^(.*[a-z.)])[ ,]+(\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4})$/i.exec(s(t)); if (q && !/ · /.test(t) && personName(q[1])) t = q[1] + ' · ' + q[2];   /* "Ada Adjuster 901-555-0177" */
    s(t).split(' · ').map(s).filter(Boolean).forEach(function(v){ if (/^\S+@\S+\.\S+$/.test(v)) c.email = c.email || v; else if (v.replace(/\D/g, '').length >= 10 && !/[a-z]{4,}/i.test(v)) c.phone = c.phone || v; else if (!c.name) c.name = personName(v); });
    return c; }
  r = obj(r); var x = obj(r.leadExtra), a = obj(r.adjuster), o = { name: s(a.name) || s(r.adjusterName) || s(x.adjusterName) || s(r.adjuster), phone: s(a.phone) || s(r.adjusterPhone) || s(x.adjusterPhone), email: s(a.email) || s(r.adjusterEmail) || s(x.adjusterEmail) };
  if (o.name || o.phone || o.email) return o;
  var best = null; words(r).forEach(function(w){ var re = /(?:^|\n)[ \t]*Adjuster:[ \t]*([^\n]{2,200})/gi, m, c; while ((m = re.exec(w))) { c = adjLine(m[1]); if (!c.phone && !c.email) continue; if (best && best.name && c.name === best.name) { best.phone = best.phone || c.phone; best.email = best.email || c.email; } else if (!best || (!best.name && c.name)) best = c; } });   /* patch ADJLINE: every such line, not only the first (the e-mail's own words come before ours) */
  return best || o;   /* a remark that starts with "Adjuster:" is not an adjuster: his line has a phone or an e-mail */
}
/* what the job made from a claim lead takes along, in the names the job page uses; {} = a normal lead, its job stays as it was */
function toJob(l){
  if (verdict(l) !== true) return {};
  var x = obj(l.leadExtra), a = adjOf(l), f = function(){ for (var i = 0; i < arguments.length; i++) { var v = s(l[arguments[i]]) || s(x[arguments[i]]); if (v) return v; } return ''; }, tp = tpaOf(l);
  var o = { isInsurance: true, insuranceTaggedBy: 'lead', claimNumber: claimNoOf(l) || textClaimNo(l), insCarrier: f('insCarrier', 'carrier', 'insuranceCompany', 'insuranceCarrier', 'insuranceCo'), tpa: tp, tpaName: tp, policyNumber: f('policyNumber', 'policyNo'),
    dateOfLoss: f('dateOfLoss', 'lossDate', 'damageDate'), lossType: f('lossType', 'causeOfLoss'), deductible: f('deductible'), mortgageCo: f('mortgageCo'), adjusterName: a.name, adjusterPhone: a.phone, adjusterEmail: a.email, claimInboxId: f('claimInboxId') };
  if (o.deductible) o.deductible = parseFloat(o.deductible.replace(/[^0-9.]/g, '')) || '';
  Object.keys(o).forEach(function(k){ if (o[k] === '') delete o[k]; }); return o;
}
return { ofJob: ofJob, leadOf: leadOf, adjOf: adjOf, personName: personName, phoneOnly: phoneOnly, toJob: toJob, verdict: verdict, claimNoOf: claimNoOf, claimNoInText: claimNoInText, textClaimNo: textClaimNo, tpaOf: tpaOf, saidNo: saidNo, loss: loss, key: key, stamp: stamp };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GC_INSRULE;
