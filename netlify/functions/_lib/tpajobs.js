/* ============================================================================
   GrayCo — JOBS FROM A TPA PROGRAM.   netlify/functions/_lib/tpajobs.js     (patch TPAJOBS)

   Owner (12/28): jobs from the Accuserve program come through their portal, Sublynk and Xactimate / XactAnalysis: "make sure when we get
   jobs into those systems they automatically go into our system too".

   The road is e-mail: each of these systems can tell an e-mail address about a new job, and claims@ is that address. There is no other open
   road (a direct link needs a partner agreement and stays switched off). No real sample of these mails is known, so nothing here leans on one
   exact layout: labels are read wherever they stand (a line, a table, the label above the value, a PDF).

   claim-inbox.js calls this for a mail whose sender the mail check PROVED to be one of these companies, or whom an admin let in. Everything
   else goes the old way and is held as before. One such mail is one of:
     job     a new (or changed) assignment → one claim AND one lead, whoever announces it first; the next one only adds what is missing
     blank   a new assignment that says nothing about which one → a card and a notice, never an empty claim
     ask     it names a claim, but not in words we know: onto that claim, or a card and a notice when we do not have it
     cancel  cancelled / given to somebody else → a note and a mark on the claim, an alert; nothing is deleted
     verify  "confirm this address"  ·  test   the test notification → a card; only the admins hear it, only they can read the code
     other   onboarding, training, bills, papers, marketing → a card, never a lead
   What the notice does not say stays empty and is listed ("Not in the notice"). Nothing is ever sent to a program or to a customer from here.
   ========================================================================== */
'use strict';
const JC = require('./jobclaim.js'), R = require('./insrule.js');
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function alnum(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n) : v; }

/* ── 1. who it is ── the companies' own web domains, exactly (or a part of them: x.accuserve.com). A name in the text is never enough */
const HOME = { 'accuserve.com': 'Accuserve', 'sublynk.com': 'Sublynk', 'xactanalysis.com': 'XactAnalysis', 'xactware.com': 'XactAnalysis', 'verisk.com': 'XactAnalysis' }, NAMES = ['Accuserve', 'XactAnalysis', 'Sublynk'];
function byHost(h){ h = low(h).replace(/\.$/, ''); const k = Object.keys(HOME).find(d => h === d || h.endsWith('.' + d)); return k ? HOME[k] : ''; }
function programOf(email){ const m = /@([a-z0-9.-]+)$/.exec(low(email)); return m ? byHost(m[1]) : ''; }
function named(t){ t = s(t); return /\baccu\s?serve\b/i.test(t) ? 'Accuserve' : /\bxact\s?(?:analysis|net|ware)\b/i.test(t) ? 'XactAnalysis' : /\bsublynk?\b/i.test(t) ? 'Sublynk' : ''; }
/* → { name } when this mail may be treated as the program's, else null */
function of(mail, snd){
  if (!snd || snd.hold) return null;
  const let_in = snd.ask === false && snd.kind === 'unconfirmed', home = programOf(mail.from && mail.from.email);   /* let_in: an admin released exactly this mail */
  if (home) return snd.ok || let_in ? { name: home } : null;
  if (snd.kind === 'approved' || let_in) { const t = named([mail.from && mail.from.name, mail.subject].join(' ')) || named(mail.text); return t && /assign|new (?:job|claim)|cancel|dispatch/i.test(s(mail.subject) + ' ' + s(mail.text)) ? { name: t, other: true } : null; }
  if (snd.kind === 'team' && snd.ok) { const m = /(?:^|\n)[\s>]*From:\s*[^\n]*?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i.exec(s(mail.text)), t = m ? programOf(m[1]) : ''; return t ? { name: t, other: true } : null; }   /* a GrayCo person forwarded the notice */
  return null;
}

/* ── 2. the words of the mail ── labels as these systems, carriers and TPAs write them, compared as a whole ("Claim #" = "claim") */
const L = {}, lab = (k, ...v) => v.forEach(x => { L[x] = k; });
lab('claim', 'claim', 'claim no', 'claim number', 'claim num', 'claim id', 'claim nbr', 'carrier claim number', 'carrier claim', 'carrier claim no', 'insurance claim', 'insurance claim number', 'insurance claim no', 'client claim number', 'ins claim number');
lab('xa', 'xactanalysis id', 'xactanalysis assignment id', 'xactanalysis assignment number', 'xactanalysis assignment', 'xactanalysis number', 'xa id', 'xa number', 'xa assignment id', 'xa assignment', 'xactanalysis transaction id', 'transaction id');
lab('asg', 'assignment id', 'assignment number', 'assignment no', 'assignment', 'assignment ref', 'assignment reference');
lab('ref', 'job number', 'job no', 'job id', 'job', 'work order', 'work order number', 'work order no', 'reference number', 'reference no', 'reference', 'ref', 'referral id', 'referral number', 'file number', 'file no', 'accuserve job number', 'accuserve job', 'accuserve id', 'accuserve number', 'accuserve reference', 'accuserve claim id', 'program id', 'order number', 'dispatch number', 'dispatch id');
lab('carrier', 'carrier', 'carrier name', 'insurance carrier', 'insurance company', 'insurance co', 'insurer', 'insurance', 'underwriter', 'insurance carrier name');
lab('program', 'program', 'program name', 'assigned by', 'assignor', 'assignor name', 'assigned from', 'assignment from', 'tpa', 'tpa name', 'network', 'referred by', 'sent by');
lab('insured', 'insured', 'insured name', 'insureds name', 'name of insured', 'named insured', 'policyholder', 'policyholder name', 'policy holder', 'policy holder name', 'homeowner', 'homeowner name', 'home owner', 'customer', 'customer name', 'property owner', 'property owner name', 'claimant', 'claimant name', 'primary insured');
lab('first', 'insured first name', 'policyholder first name', 'homeowner first name', 'customer first name'); lab('last', 'insured last name', 'policyholder last name', 'homeowner last name', 'customer last name');
lab('email', 'insured email', 'insured e mail', 'insured email address', 'insureds email', 'policyholder email', 'policyholder e mail', 'homeowner email', 'homeowner e mail', 'customer email', 'customer e mail', 'customer email address');
lab('address', 'loss address', 'loss location', 'location of loss', 'address of loss', 'property address', 'risk address', 'risk location', 'insured address', 'policyholder address', 'homeowner address', 'customer address', 'service address', 'job address', 'site address', 'property location', 'job location', 'address', 'location', 'loss street', 'street address', 'property');
lab('city', 'city', 'loss city', 'property city'); lab('state', 'state', 'loss state', 'property state'); lab('zip', 'zip', 'zip code', 'loss zip', 'loss zip code', 'postal code', 'property zip'); lab('csz', 'city state zip', 'city state', 'city st zip');
lab('loss', 'type of loss', 'loss type', 'cause of loss', 'loss cause', 'peril', 'cause', 'damage type', 'type of damage', 'kind of loss', 'cause of damage');
lab('date', 'date of loss', 'loss date', 'dol', 'date loss occurred', 'loss occurred', 'loss date time', 'date of damage');
lab('work', 'work type', 'type of work', 'service type', 'type of service', 'service requested', 'services requested', 'requested service', 'requested services', 'service', 'services', 'service needed', 'scope', 'scope of work', 'assignment type', 'type of assignment', 'job type', 'type of job', 'trade', 'trades', 'program type', 'line of service');
lab('emer', 'emergency', 'is emergency', 'emergency service', 'emergency services', 'emergency services required', 'emergency services needed', 'emergency job', 'emergency response', 'priority', 'job priority', 'assignment priority', 'urgency');
lab('desc', 'loss description', 'description of loss', 'description', 'loss notes', 'notes', 'comments', 'details', 'instructions', 'special instructions', 'loss details');
lab('status', 'status', 'assignment status', 'job status', 'claim status');
lab('-', 'phone', 'phone number', 'cell', 'cell phone', 'mobile', 'home phone', 'work phone', 'insured phone', 'insured phone number', 'insureds phone', 'insured cell', 'insured home phone', 'insured cell phone', 'policyholder phone', 'policyholder phone number', 'homeowner phone', 'homeowner phone number', 'customer phone', 'customer phone number', 'primary phone', 'contact phone', 'contact', 'contact name', 'e mail', 'email', 'email address', 'adjuster', 'adjuster name', 'adjuster phone', 'adjuster phone number', 'adjuster email', 'adjuster e mail', 'desk adjuster', 'field adjuster', 'claim rep', 'policy', 'policy number', 'policy no', 'deductible', 'date received', 'date assigned', 'assigned', 'assigned to', 'assignee', 'received', 'due date', 'type', 'coverage', 'year built');
const norm = v => low(v).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), key = v => { const n = norm(v); return n.length > 34 ? '' : L[n] || ''; };
/* words that stand in a field but say nothing */
const EMPTY = /^(?:n\s*\/?\s*a|none|null|undefined|unknown|tbd|tba|pending|not (?:available|provided|stated|given|specified|set|assigned|yet.*)|see (?:the )?(?:portal|system|xact\w*|details|attached|attachment|file|below|assignment|link).*|(?:please )?(?:log|sign)[ -]?in.*|view (?:in|on|the).*|click.*|open (?:the|in).*|hidden|restricted|confidential|to be (?:determined|assigned|provided).*|x{3,}|[*•#_\-–—.\s]*)$/i;
const val = v => { v = s(v).replace(/\s+/g, ' ').replace(/^[\s*_]+|[\s*_]+$/g, ''); return EMPTY.test(v) || /^https?:\/\//i.test(v) ? '' : v; };
function number(v){ v = val(v); const m = /^#?\s*([A-Z0-9][A-Z0-9\-/.]{2,30}(?: [A-Z0-9\-/]{1,12}(?=$| \d))?)/i.exec(v); const x = m ? m[1].replace(/[.,;:/-]+$/, '') : ''; return /\d/.test(x) && x.replace(/[^a-z0-9]/gi, '').length >= 4 && !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(x) ? x : ''; }
const cased = v => v === v.toUpperCase() && /[A-Z]{3}/.test(v) ? v.toLowerCase().replace(/(^|[\s'’\-&(])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : v;
function person(v){ v = val(v).replace(/\s*[(<].*$/, '').replace(/[,;]\s*(?:phone|tel|cell|e-?mail)\b.*$/i, '').trim(); const m = /^([A-Za-z'’\-]{2,}),\s*([A-Za-z][A-Za-z'’\- .]*)$/.exec(v); if (m && !/\b(?:llc|inc|ltd|corp|co|lp)\b/i.test(m[2])) v = m[2].trim() + ' ' + m[1]; return /[A-Za-z]{2}/.test(v) && v.length <= 80 && !/@|https?:/.test(v) ? cased(v) : ''; }
/* one line → [label, value] pairs. sep: a colon, a bar or a tab; several pairs may stand on one line */
function pairs(line){
  line = s(line).replace(/:[ \u00a0]{2,}/g, ': '); const out = [], bits = line.split(/\t|\s\|\s|\s{3,}|;\s+|,\s+(?=[A-Z][A-Za-z #/'’.]{1,32}:)/);
  if (bits.length === 2 && key(bits[0]) && !/:/.test(line)) return [[bits[0], bits[1]]];
  bits.forEach(b => { const m = /^[\s*_•\-]*([A-Za-z][A-Za-z0-9 #/'’.()&\-]{1,44}?)[\s*_]*(?::|#:?(?=\s*[A-Z0-9])|\s[-–—]\s)[\s*_]*(.*)$/i.exec(b); if (m && key(m[1].replace(/\(.*?\)/g, ' '))) return out.push([m[1].replace(/\(.*?\)/g, ' '), m[2]]); const q = /^[\s*_•\-]*([^:]{2,40}?)\s*:\s*(.*)$/.exec(b); if (q && key(q[1])) out.push([q[1], q[2]]); });
  return out;
}
/* several "Label: value" on one line (a PDF read as one line): each gets its own */
function unroll(line){
  if ((line.match(/:/g) || []).length < 2) return line; let out = '', at = 0;
  for (let i = line.indexOf(':'); i > 0; i = line.indexOf(':', i + 1)) { const from = Math.max(at, i - 260), w = [...line.slice(from, i).matchAll(/\S+/g)].slice(-6); for (let n = 0; n < w.length; n++) { const p = from + w[n].index; if (!key(line.slice(p, i))) continue; if (p > at && /\S/.test(line.slice(at, p))) { out += line.slice(at, p) + '\n'; at = p; } break; } }
  return out + line.slice(at);
}
function labels(text){
  const f = {}, lines = s(text).split('\n').map(unroll).join('\n').replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/^(?:\s*>)+\s?/, '')), put = (k, v) => { if (k && k !== '-' && v && !f[k]) f[k] = v; };
  for (let i = 0; i < lines.length; i++) {
    const p = pairs(lines[i]); if (!p.length) { const k = key(lines[i]); if (!k) continue; p.push([lines[i], '']); }   /* a label alone on its line: the value stands under it */
    p.forEach(([a, v], n) => { let k = key(a), x = val(v);
      if (!s(v) && n === p.length - 1) { let j = i + 1; while (j < lines.length && !s(lines[j])) j++; if (j < lines.length && j - i < 4 && !key(lines[j]) && !pairs(lines[j]).length) x = val(lines[j]); }
      if (k === 'address' && x && !/\d{5}|,\s*[A-Z]{2}\b/.test(x)) { const at = s(v) ? i : lines.findIndex((l, j) => j > i && s(l)), nx = s(lines[at + 1]); if (/^[A-Z][A-Za-z .'’-]+,?\s+[A-Z]{2}\.?(?:\s+\d{5}(?:-\d{4})?)?$/.test(nx)) x += ', ' + nx; }
      put(k, x); });
  }
  return f;
}
/* a table in the mail → one "Label: value" line per fact (two columns, four columns, or the labels on top) */
const inner = h => s(String(h).replace(/<br\s*\/?>/gi, ', ').replace(/<\/(?:p|div|li|h\d)>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/(?:^,\s*|,\s*$)/g, ''));
function tables(html){
  let h = String(html || ''), guard = 0; const one = /<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/i, isL = v => !!key(v) || /:$/.test(v), bare = v => v.replace(/\s*:$/, '');
  for (let m; guard < 200 && (m = one.exec(h)); guard++) {
    const rows = (m[1].match(/<tr\b[\s\S]*?(?:<\/tr>|(?=<tr\b)|$)/gi) || []).map(r => (r.match(/<t[dh]\b[^>]*>[\s\S]*?(?:<\/t[dh]>|(?=<t[dh]\b)|$)/gi) || []).map(c => /\u0001/.test(c) ? c.split('\u0001').map(inner).filter(Boolean).join('\u0001') : inner(c))), out = [];
    for (let i = 0; i < rows.length; i++) { const r = rows[i], full = r.filter(Boolean), nx = rows[i + 1]; if (r.some(x => /\u0001/.test(x))) { out.push(full.join('\u0001')); continue; }   /* a table around a table: its lines stay lines */
      if (r.length > 1 && full.length === r.length && r.every(isL) && nx && nx.length === r.length && !nx.some(isL)) { for (let j = i + 1; j < rows.length && rows[j].length === r.length && !rows[j].some(isL); j++) { r.forEach((x, n) => { if (rows[j][n]) out.push(bare(x) + ': ' + rows[j][n]); }); i = j; } continue; }
      if (r.length >= 2 && r.length % 2 === 0 && r.every((x, n) => n % 2 || !x || isL(x))) { for (let n = 0; n < r.length; n += 2) if (r[n]) out.push(bare(r[n]) + ': ' + r[n + 1]); continue; }
      out.push(full.length === 2 && full[0].length < 40 && !/[.!?]$/.test(full[0]) ? bare(full[0]) + ': ' + full[1] : full.join('   ')); }
    h = h.slice(0, m.index) + '<br>' + out.map(x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('\u0001<br>') + '\u0001<br>' + h.slice(m.index + m[0].length);
  }
  return h.replace(/(?:\u0001|<br>)+/g, '<br>');
}
function linksOf(html, text){
  const out = [], add = (u, t) => { u = s(u).replace(/&amp;/g, '&').replace(/[).,;>\]]+$/, ''); if (/^https:\/\//i.test(u) && !out.some(x => x.u === u)) { let h = ''; try { const U = new URL(u); if (U.username || U.password) return; h = U.hostname; } catch (e) { return; } out.push({ u: u.slice(0, 1500), t: clip(t, 80), own: !!byHost(h) }); } };
  const H = String(html || ''), A = /<a\s([^<>]{1,3000})>/gi; for (let m, n = 0; n < 200 && (m = A.exec(H)); n++) { const q = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]), t = H.slice(A.lastIndex, A.lastIndex + 1500), e = t.search(/<\/a>/i); if (q) add(q[1] || q[2], e < 0 ? '' : inner(t.slice(0, e))); } s(text).replace(/https?:\/\/[^\s<>"']+/gi, u => { add(u, ''); return ''; }); return out;
}
/* the mail made readable (after its sender is known): tables as lines; the links aside. vis = the html without its hidden parts */
function prepare(mail, toText){
  const vis = s(mail.vis), h = vis ? s(toText(tables(vis))) : ''; mail.links = linksOf(vis, mail.text);
  if (h.length > 30 && Object.keys(labels(h)).length >= Object.keys(labels(mail.text)).length) mail.text = h.slice(0, 20000);
  return mail;
}

/* ── 3. the facts ── what stands behind a label wins; the reader's word fills the rest; nothing is worked out from something else */
const WORK = [[/mitigat|water (?:extraction|removal)|\bdry(?:ing|[- ]?out)\b|\bemergency service|\bboard[- ]?up|\btarp/i, 'Mitigation'], [/\brebuild|reconstruct|\brepairs?\b|\binterior|\bstructural/i, 'Rebuild'], [/\broof/i, 'Roof']];
function facts(mail, f0, prog, extra){
  const f = Object.assign({}, f0), all = [mail.text].concat(arr(extra)), P = {}; all.map(labels).forEach(x => Object.keys(x).forEach(k => { if (!P[k]) P[k] = x[k]; }));
  const subj = s(mail.subject), text = all.join('\n'), xa = prog.name === 'XactAnalysis', free = /\bclaim(?:\s*(?:#|no\.?|number|num)(?:\s+is\b)?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-]{3,30})/gi;
  let no = number(P.claim); if (!no) for (const t of [subj, text]) { free.lastIndex = 0; for (let m; !no && (m = free.exec(t));) no = number(m[1]); if (no) break; }
  if (!no && /\d/.test(s(f.claim_number))) no = number(f.claim_number); if (no) f.claim_number = no; else delete f.claim_number; if (f.policy_number && !/\d/.test(s(f.policy_number))) delete f.policy_number;
  const p = { name: prog.name, at: '', xaId: number(P.xa) || (xa ? number(P.asg) : ''), ref: number(P.ref) || (xa ? '' : number(P.asg)) };
  const who = person(P.insured) || (P.first && P.last ? person(P.first + ' ' + P.last) : '') || person(f.insured_name); if (who) f.insured_name = who; else delete f.insured_name;
  let ad = s(P.address) || val(f.loss_address); if (ad && !/,\s*[A-Z]{2}\b|\b\d{5}\b/.test(ad)) { const tail = s(P.csz) || [P.city, [P.state, P.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '); if (tail) ad += ', ' + tail; } if (/\d/.test(ad) && /[a-z]{2}/i.test(ad)) f.loss_address = cased(ad).replace(/\b(tn|ms|ar|al|mo|ky|ga|la|tx|fl)\b(?=[ ,]*(?:\d{5}|$))/i, x => x.toUpperCase()); else delete f.loss_address;
  if (P.carrier) f.carrier = P.carrier; else if (EMPTY.test(s(f.carrier)) || named(f.carrier)) delete f.carrier;
  const m = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.exec(s(P.email)); if (m && !programOf(m[0]) && low(m[0]) !== low(f.adjuster_email)) f.insured_email = low(m[0]);
  if (P.loss) f.loss_type = P.loss; if (P.date) { const d = require('./x12.js').dateOf(P.date); if (d) f.date_of_loss = d.slice(0, 10); } if (f.date_of_loss && Date.parse(f.date_of_loss) > Date.now() + 2 * 864e5) delete f.date_of_loss;
  const w = [P.work, subj, P.desc].map(s), src = WORK.some(x => x[0].test(w[0])) ? w[0] : w.slice(1).join(' ') + ' ' + (/\b(?:mitigation|roof(?:ing)?|rebuild|reconstruction|interior) (?:assignment|job|work order|referral)\b/i.exec(text) || [''])[0]; p.work = WORK.filter(x => x[0].test(src)).map(x => x[1]);
  const e = s(P.emer); p.emergency = /^(?:no|n|false|none|non|standard|normal|routine|low|regular|not)\b|non[- ]?emerg/i.test(e) ? false : /^(?:y|yes|true|emergency|urgent|high|immediate|critical|asap|1)\b/i.test(e) ? true : /(?<!non[- ])\bemergency (?:assignment|job|mitigation|response|water|loss)\b|\b(?:this is|marked as|flagged as) an? (?:emergency|urgent)\b/i.test(subj + '\n' + text) ? true : null;
  const by = s(P.program), txt = by || s(f.tpa); p.program = prog.name === 'Accuserve' || prog.name === 'Sublynk' || named(by) === 'Accuserve' || named(f.tpa) === 'Accuserve' || /\baccu\s?serve\b/i.test(subj + ' ' + text) ? 'Accuserve' : txt && named(txt) !== 'XactAnalysis' && JC.progOf(txt) !== 'Other TPA' ? JC.progOf(txt) : ''; if (prog.name === 'Sublynk' && !/\baccu\s?serve\b/i.test(subj + ' ' + text)) p.program = ''; p.by = by;
  if (p.program) f.tpa = p.program; else if (named(f.tpa)) delete f.tpa;
  const more = no ? others(all.join('\n'), no) : []; if (more.length) p.more = more;
  p.status = s(P.status); const ok = arr(mail.links).filter(x => x.own && !/unsubscribe|privacy|preferences|terms|settings|notification/i.test(x.u + ' ' + x.t)); p.link = s((ok.find(x => /view|open|accept|assignment|claim|job|log ?in|sign ?in|detail/i.test(x.t)) || ok.find(x => /job|claim|assign|portal|login/i.test(x.u)) || ok[0] || {}).u);
  return { facts: Object.assign(f, { ok: true }), prog: p };
}

/* ── 4. what kind of mail ── */
const TEST = /\btest (?:notification|message|e-?mail|notice)\b|\bthis is (?:only )?a test\b/i;
const VERIFY = /\b(?:verif(?:y|ication)|confirm(?:ation)?|activat(?:e|ion)|validat(?:e|ion))\b[^.\n]{0,40}\b(?:e-?mail|contact method|account|code|link|registration|address below)\b|\b(?:one[- ]time|security|verification|confirmation|access) (?:pass)?code\b/i;
const NEWJOB = /\b(?:new|updated?|revised|changed|re-?sent|corrected) (?:\w+ ){0,3}?assignment\b|\bassignment (?:has been |was |is )?(?:received|updated|revised|changed|re-?sent|available|notice|notification|waiting|ready)\b|\b(?:has been|was|have been|is) (?:re-?)?(?:assigned|dispatched|referred) to (?:you|your|gray\s?co)\b|\byou (?:have|were|have been|'ve been|’ve been) (?:been )?(?:assigned|received|dispatched)\b|\bnew (?:job|claim|loss|referral|work order)(?:\s+(?:assigned|notification|notice|received|for you|dispatched)\b|\s*(?:[:#–—-]|$))|\byou have (?:a|an|one|1) new (?:job|claim|loss|referral|work order)\b|\bnotice of (?:loss|assignment)\b/im;
const OTHER = /\b(?:on-?boarding|training|course|webinar|certificat(?:e|ion)s?|complian(?:ce|t)|background check|general liability|workers.? comp|certificate of insurance|\bcoi\b|w-?9|licen[cs]e|subscription|invoice|billing|payment (?:is )?(?:due|received|failed)|receipt|newsletter|survey|password|sign-?in|maintenance window|scheduled maintenance|release notes|job board|job post(?:ed|ing)?|opportunit(?:y|ies)|contractors? needed|in your area|grow your|join (?:us|our)|welcome to|profile|promotion|sponsor)\b/i;
const GONE = '(?:cancel+ed|withdrawn|rescinded|recalled|revoked|removed|re-?assigned|taken back)';
const CANCEL_S = new RegExp('\\b(?:cancel+(?:ed|ation)|withdrawn|rescinded|recalled|revoked|re-?assigned|re-?assignment)\\b', 'i'), CANCEL_B = new RegExp('\\b(?:assignment|claim|job|referral|work order|loss|file)\\b[^.\\n]{0,90}?\\b(?:has been|have been|was|were|is|is being|been)\\s+(?:now\\s+)?' + GONE + '\\b(?!\\s+(?:back\\s+)?to\\s+(?:you|your|gray))|\\bno longer assigned to (?:you|your|gray)', 'i');
/* an answer in the thread ("RE: ..."): what is new stands above the old mail; the old words must not make or take back a job a second time */
const OLD = /(?:^|\n)[ \t>]*(?:On [^\n]{6,200}(?:\n[^\n]{0,160})?\bwrote:|-{2,}\s*Original (?:Message|Appointment)\s*-{2,}|From:[^\n]+\n[ \t>]*(?:Sent|Date|To):|>)/i;
function answer(subj, text){ if (!/^\s*re\s*:/i.test(subj)) return ''; const m = OLD.exec(text), t = m ? s(text.slice(0, m.index)) : ''; return /[a-z]{2}/i.test(t) ? t : ''; }
const ANSWERED = new RegExp('\\b(?:this(?: one| job| claim| assignment)?|it)\\s+(?:has been|was|is)\\s+(?:now\\s+)?' + GONE + '\\b(?!\\s+(?:back\\s+)?to\\s+(?:you|your|gray))', 'i');
const TO_US = /\bre-?assigned\s+(?:back\s+)?to\s+(?:you|your|gray)/i, IF = /\b(?:if|unless|until|once|when|should|in case|before)\b[^.\n]*$/i;
function cancelled(subj, text, status){
  if (TO_US.test(subj + '\n' + text)) return ''; const k = t => /re-?assign|no longer assigned/i.test(t) ? 'reassigned' : 'cancelled';
  if (/^(?:cancel|withdraw|re-?assign|rescind|recall|revoke)/i.test(s(status))) return k(status); if (CANCEL_S.test(subj) && !/\b(?:policy|fee|request)\b/i.test(subj)) return k(subj);
  const m = CANCEL_B.exec(text); return m && !IF.test(text.slice(Math.max(0, m.index - 60), m.index)) ? k(m[0]) : '';
}
/* a list of jobs in one mail: the first one is the claim, the others are named so nobody misses them */
function others(text, no){ const by = {}; s(text).split('\n').map(unroll).join('\n').split('\n').forEach(l => pairs(l).forEach(([a, v]) => { if (key(a) !== 'claim') return; const n = number(v), k = norm(a); if (n) (by[k] = by[k] || []).push(n); })); const out = []; Object.keys(by).forEach(k => by[k].forEach(n => { if (by[k].length > 1 && !same(n, no) && !out.some(x => same(x, n))) out.push(n); })); return out.slice(0, 20); }
function which(mail, f, p){ return { no: s(f.claim_number), xa: s(p.xaId), ref: s(p.ref), name: s(f.insured_name), street: street(f.loss_address), unit: unit(f.loss_address) }; }
function kindOf(mail, f, p){
  const re = answer(s(mail.subject), s(mail.text)), subj = re ? '' : s(mail.subject), text = (re || s(mail.text)).slice(0, 12000), all = subj + '\n' + text, w = which(mail, f, p), hard = !!(w.no || w.xa || w.street || (w.ref && w.name)), any = hard || !!(w.ref || w.name);
  if (TEST.test(all)) return 'test'; if (VERIFY.test(all) && !w.no && !w.xa) { if (/\b(?:password|sign[- ]?in|log[- ]?in)\b/i.test(subj)) p.login = true; return 'verify'; }
  const c = cancelled(subj, text, re ? labels(re).status : p.status) || (re && !TO_US.test(re) && ANSWERED.test(re) && !IF.test(re.slice(0, re.search(ANSWERED))) ? (/re-?assign/i.test(re) ? 'reassigned' : 'cancelled') : ''); if (c) { p.gone = c; return 'cancel'; }
  const now = all.replace(/[^.\n]*\b(?:will|when|whenever|once|if|how to|each time|every time)\b[^.\n]*/gi, ' '), nw = NEWJOB.test(subj) || NEWJOB.test(now) || TO_US.test(now);   /* "you will receive a new assignment" is not one */
  if (OTHER.test(subj) ? !w.no && !w.xa : OTHER.test(all) && !(w.no || w.xa || (w.name && (w.street || w.ref)))) return 'other';
  if (nw) return any ? 'job' : 'blank';
  if (re) return any || w.no ? 'ask' : 'other';
  if (f.ai && /^(?:new_assignment|first_notice_of_loss)$/.test(s(f.mail_kind)) && hard) return 'job';
  if (w.no && w.street && w.name && !OTHER.test(subj) && !/\b(?:estimate|supplement|payment|status|returned|rejected|approved|invoice|photo|document|note|message|reminder)/i.test(subj)) return 'job';   /* a whole job on it, whatever it calls itself */
  return (w.no || w.xa) && !OTHER.test(subj) ? 'ask' : 'other';   /* about a claim, but not in words we know: a person looks when we have no such claim */
}

/* ── 5. do we have it already? ── */
/* the apartment is not part of the street: two notices write it in two ways; two different ones are two homes */
const UNIT = /[\s,]*(?:\b(?:apartment|apt|unit|suite|ste|lot|building|bldg)\b\.?\s*#?\s*|#\s*)(?=[a-z0-9-]*\d|[a-z]\b)([a-z0-9-]{1,6})\b/gi;
function unit(a){ return [...s(a).matchAll(UNIT)].map(m => alnum(m[1])).join('-'); }
function street(a){ const k = low(a).replace(UNIT, '').split(',')[0].replace(/\b(street|road|avenue|drive|lane|court|cove|boulevard|place|circle|parkway|highway|terrace|trail)\b/g, x => ({ street: 'st', road: 'rd', avenue: 'ave', drive: 'dr', lane: 'ln', court: 'ct', cove: 'cv', boulevard: 'blvd', place: 'pl', circle: 'cir', parkway: 'pkwy', highway: 'hwy', terrace: 'ter', trail: 'trl' }[x])).replace(/[^a-z0-9]/g, ''); return k.length >= 6 && /^\d/.test(k) && /[a-z]/.test(k) ? k : ''; }
const no0 = v => alnum(v).replace(/^0+/, ''), same = (a, b) => { a = no0(a); b = no0(b); return a.length >= 4 && a === b; };
function kin(a, b){ if (!a || !b || same(a, b)) return false; const [x, y] = s(a).length < s(b).length ? [s(a), s(b)] : [s(b), s(a)]; return x.length >= 6 && low(y).indexOf(low(x)) === 0 && /^[-/. ][a-z0-9]{1,4}$/i.test(y.slice(x.length)); }   /* 123456 and 123456-01 */
const words = v => low(v).replace(/[^a-z ]+/g, ' ').split(' ').filter(x => x.length > 1).sort().join(' '), nameEq = (a, b) => { a = words(a); b = words(b); return a.indexOf(' ') > 0 && a === b; };
const days = (a, b) => Math.abs((Date.parse(a) || 0) - (Date.parse(b) || 0)) / 864e5;
/* one home? two apartments are two; when only one of them says the apartment, the name must agree */
function home(u, v, nameOk){ return u && v ? u === v : u || v ? !!nameOk : true; }
/* a lead of ours that is about another job than this notice: another claim number, another house or another apartment. w: { claimNumber, name, address } */
function apart(w, x){
  const E = x.leadExtra || {}, n = s(x.claimNumber) || s(E.claimNumber), a = s(w.address), b = s(x.address), nm = nameEq(w.name, (x.contact || {}).name), no = !w.name || !s((x.contact || {}).name);
  if (no0(w.claimNumber).length >= 4 && no0(n).length >= 4) return !same(w.claimNumber, n) && !(kin(w.claimNumber, n) && (nm || (street(a) && street(a) === street(b))));
  return !!(street(a) && street(b)) && (street(a) !== street(b) || !home(unit(a), unit(b), nm || no));
}
function against(w, c, proj, at){
  const p = proj[s(c.projectId)] || {}, no = s(c.claimNumber), cn = s(c.insured) || s(p.client), st = street(s(c.address) || p.address), pn = c.progNotice || {}, r = (conf, why) => ({ conf, why });
  if (w.no && same(w.no, no)) return r(.98, 'claim #'); const clash = w.no && no && !kin(w.no, no); if (clash) return null;
  if (w.xa && same(w.xa, ((c.links || {}).xa || {}).assignmentId)) return r(.97, 'XactAnalysis number'); if (w.ref && alnum(w.ref).length >= 5 && same(w.ref, pn.ref)) return r(.96, 'the program’s job number');
  if (/^closed$/i.test(s(c.phase))) return null; const nm = nameEq(w.name, cn), sq = w.street && st === w.street && home(w.unit, unit(s(c.address) || p.address), nm || !w.name || !cn);
  if (kin(w.no, no) && (nm || sq)) return r(.96, 'claim #, name or address');
  if (sq && (nm || !w.name || !cn || c.progNotice) && days(at, c.createdAt) <= 60) return r(.96, 'the same address');
  if (nm && !(w.street && st) && !(w.no && no) && days(at, c.createdAt) <= 14) return r(.95, 'the same customer');
  return null;
}
/* → { claimId, conf, why, c } : the claim it belongs to. An open insurance job at that address without a claim yet: c is its claim, not saved yet */
function find(w, claims, projects, at){
  const proj = {}; arr(projects).forEach(p => { if (p && p.id != null) proj[s(p.id)] = p; }); let best = null;
  arr(claims).forEach(c => { if (!c || c.deleted === true) return; const h = against(w, c, proj, at); if (h && (!best || h.conf > best.conf)) best = { claimId: s(c.id), conf: h.conf, why: h.why, c }; });
  if (best) return best;
  const J = w.street ? arr(projects).filter(p => p && JC.openJob(p) && street(p.address) === w.street && home(w.unit, unit(p.address), !w.name || !s(p.client) || nameEq(w.name, p.client)) && !(w.no && R.claimNoOf(p) && !same(w.no, R.claimNoOf(p)) && !kin(w.no, R.claimNoOf(p))) && (p.isInsurance === true || R.claimNoOf(p) || R.ofJob(p, null)) && !arr(claims).some(c => c && c.deleted !== true && s(c.projectId) === s(p.id))) : [];
  if (J.length === 1) { const o = JC.make(J[0], null); return { claimId: o.id, conf: .96, why: 'the insurance job at this address', c: o }; }
  return null;
}

/* ── 6. onto the claim ── only empty fields are filled; what a person typed stays. The stamp moves by one millisecond, so a person's newer change on a computer still wins and only the empty fields join it */
const FIELDS = (f, p) => ({ claimNumber: s(f.claim_number), carrier: s(f.carrier), policyNumber: s(f.policy_number), insured: s(f.insured_name), address: s(f.loss_address), phone: s(f.insured_phone), email: low(f.insured_email), dateOfLoss: s(f.date_of_loss).slice(0, 10), causeOfLoss: JC.cause(f.loss_type) || clip(f.loss_type, 60), jobType: typeOf(f, p), scope: scopeOf(p.work), program: s(p.program), tpa: s(p.program) });
function scopeOf(w){ w = arr(w); const m = w.indexOf('Mitigation') >= 0, r = w.indexOf('Rebuild') >= 0 || w.indexOf('Roof') >= 0; return m && r ? 'both' : m ? 'mitigation' : r ? 'reconstruction' : ''; }
function typeOf(f){ return { 'Water': 'water', 'Fire / smoke': 'fire', 'Mold': 'mold', 'Wind / hail': 'storm', 'Storm': 'storm' }[JC.cause(f.loss_type)] || ''; }
const NOPROG = /^(?:|none.*|other tpa)$/i;
/* pure: one filed mail (item.prog) → its facts on the claim, once. → { list, changed } */
function join(claims, item){
  const p = item && item.prog, id = s(item && item.match && item.match.claimId), list = arr(claims).slice(), i = list.findIndex(c => c && s(c.id) === id); if (!p || !id || i < 0 || list[i].deleted === true) return { list, changed: false };
  const c = JSON.parse(JSON.stringify(list[i])), n = c.progNotice = c.progNotice || { first: s(p.at) || s(item.at), from: s(p.name), notices: [] }; if (arr(n.notices).some(x => x && x.itemId === item.id)) return { list, changed: false };
  n.notices = arr(n.notices).concat([{ itemId: item.id, at: s(p.at) || s(item.at), from: s(p.name), kind: s(p.kind) }]).slice(-30); if (!s(n.from)) n.from = s(p.name);
  if (p.kind !== 'cancel') { const F = FIELDS(item.facts || {}, p); Object.keys(F).forEach(k => { if (F[k] && (k === 'program' ? NOPROG.test(s(c[k])) : !s(c[k]))) c[k] = F[k]; });
    if (p.xaId) { c.links = c.links || {}; if (!s((c.links.xa || {}).assignmentId)) c.links.xa = Object.assign({}, c.links.xa, { assignmentId: p.xaId }); }
    arr(p.more).forEach(x => { if (!same(x, c.claimNumber)) n.more = arr(n.more).filter(y => y !== x).concat([x]).slice(-20); }); ['ref', 'link', 'by'].forEach(k => { if (!s(n[k]) && s(p[k])) n[k] = s(p[k]); }); if (n.emergency == null && p.emergency != null) n.emergency = p.emergency; const wk = arr(n.work).concat(arr(p.work)).filter((x, k, a) => a.indexOf(x) === k); if (wk.length > arr(n.work).length) { if (arr(n.work).length && c.scope === scopeOf(n.work)) c.scope = scopeOf(wk); n.work = wk; }
    const f = item.facts || {}, A = c.adjuster = c.adjuster || {}; [['name', 'adjuster_name'], ['phone', 'adjuster_phone'], ['email', 'adjuster_email']].forEach(([k, v]) => { if (!s(A[k]) && s(f[v]) && !programOf(f[v])) A[k] = s(f[v]); }); }
  const at = Date.parse(s(p.at) || s(item.at)) || 0; if (p.kind === 'cancel' && !(Date.parse(s((n.status || {}).at)) > at) && !(Date.parse(s(n.backAt)) > at)) n.status = { k: s(p.gone) || 'cancelled', at: s(p.at) || s(item.at), from: s(p.name), itemId: item.id }; else if (p.kind === 'job' && n.status && n.status.k && at >= (Date.parse(n.status.at) || 0)) { n.was = arr(n.was).concat([n.status]).slice(-5); n.status = {}; n.backAt = s(p.at) || s(item.at); }
  c.updatedAt = new Date(Math.max(Date.parse(c.updatedAt) || 0, Date.parse(c.createdAt) || 0) + 1).toISOString(); list[i] = c; return { list, changed: true };
}
/* the claim of a new lead, saved: the same id the Insurance tab gives that lead, so the two can never make two */
function claimFor(leadId, item, lead){
  const id = 'CLM-L-' + s(leadId).replace(/[|<>"'\s]/g, '_'), at = s(item.prog.at) || item.at, c = { id, projectId: '', leadId: s(leadId), createdAt: at, updatedAt: at, createdBy: item.prog.name + ' (e-mail)', savedFrom: 'program', savedBy: 'CRM', savedAt: new Date().toISOString(), phase: 'New loss', phaseHistory: [{ id: 'PH-' + id, phase: 'New loss', at, by: 'CRM' }], title: '', adjuster: {}, deskAdjuster: {}, notes: [], estimates: [], payments: [], docs: [], moisture: [], checks: {}, links: {}, pm: s(lead && lead.pm) };
  if (s(lead && lead.companyId) && s(lead.companyId) !== 'construction') c.companyId = s(lead.companyId); return c;
}
const crmLead = id => /^LI-/.test(s(id)) ? 'LEADIN-' + s(id).slice(3) : s(id);

/* ── 7. a new job: its lead and its claim ── one at a time, so the same job from two systems in the same second meets the first one */
async function locked(CM, fn){
  const T = await require('./mailguard.js').D.table(), K = 'prog:lock', me = Math.random().toString(36).slice(2) + Date.now(); let got = false;
  for (let i = 0; i < 240 && !got; i++) { const r = await CM.change(T, K, v => { got = false; if (v && v.by && Date.now() - Date.parse(v.at) < 9e4) return undefined; got = true; return { by: me, at: new Date().toISOString() }; }); if (!r.ok) got = false; if (!got) await CM.D.wait(200 + Math.floor(Math.random() * 300)); }
  if (!got) throw new Error('another program job is being filed');
  try { return await fn(); } finally { try { await CM.change(T, K, v => v && v.by === me ? { by: '', at: '' } : undefined); } catch (e) {} }
}
/* o: { CM, item, mail, facts, projects, auto (claims of jobs not saved yet), makeLead(claims) } → { claimId, conf, why, opens, lead (the lead result), made } */
async function open(o){
  const { CM, item } = o, w = which(o.mail, o.facts, item.prog), read = async () => arr((await CM.readKv('gc_kv', 'gc_claims')).v);
  return locked(CM, async () => {
    const now = await read(), h = find(w, now.concat(arr(o.auto)), o.projects, item.prog.at); if (h) return { claimId: h.claimId, conf: h.conf, why: h.why, opens: now.some(c => c && c.id === h.claimId) ? null : h.c };
    const lead = await o.makeLead(now); if (!lead || !lead.id) return { lead, claimId: '' };
    const lid = crmLead(lead.id); let id = '';
    const r = await CM.change('gc_kv', 'gc_claims', (v, cur) => { if (v == null && !cur.exists) v = []; if (!Array.isArray(v)) throw new Error('claims unreadable');
      const mine = v.find(c => c && c.deleted !== true && s(c.leadId) === lid && !(w.no && s(c.claimNumber) && !same(w.no, c.claimNumber) && !kin(w.no, c.claimNumber))); if (mine) { id = mine.id; return undefined; }
      const c = claimFor(lid, item, lead); if (v.some(x => x && x.id === c.id)) c.id += '-' + (no0(w.no) || alnum(item.id).slice(-10)); if (v.some(x => x && x.id === c.id)) { id = c.id; return undefined; } c.phaseHistory[0].id = 'PH-' + c.id; id = c.id; return join(v.concat([c]), Object.assign({}, item, { match: { claimId: id } })).list; });   /* its number, name and address are on it before the next notice looks */
    if (!r.ok) throw new Error('the claim could not be saved'); return { lead, claimId: id, conf: 1, why: 'a new job from ' + item.prog.name, made: true };
  });
}
/* more about a job we have: the empty lines of its lead are filled too, and the e-mail is on it */
async function onLead(Lb, id, item, mail, files, facts){
  id = s(id).replace(/^LEADIN-/, 'LI-'); if (!/^LI-/.test(id)) return false; const CL = require('./claim-lead.js'), loc = CL.splitAddress(s(facts.loss_address)), phone = s(facts.insured_phone);
  const r = await Lb.kvCas(Lb.KV, v => { const x = arr(v).find(y => y && s(y.id) === id && !y.stub); if (!x || arr(x.emails).some(e => e && e.claimInboxId === item.id)) return undefined; const at = new Date().toISOString(), E = x.leadExtra = x.leadExtra || {}, C = x.contact = x.contact || {}, had = [];
    x.emails = arr(x.emails).concat([{ id: s(mail.id), from: mail.from.email, fromName: mail.from.name, subject: mail.subject, date: mail.date || at, snippet: s(mail.text).slice(0, 1200), claimInboxId: item.id }]).slice(-40);
    if (item.prog.kind !== 'cancel') { const fill = (o, k, val, say) => { if (!s(o[k]) && s(val)) { o[k] = s(val); if (say) had.push(say); } };
      fill(C, 'name', facts.insured_name, 'customer'); fill(C, 'phone', phone, 'phone'); fill(C, 'email', facts.insured_email, 'e-mail'); if (!s(x.address) && s(loc.address)) { x.address = loc.address; ['city', 'state', 'zip'].forEach(k => { if (!s(x[k])) x[k] = s(loc[k]); }); had.push('address'); }
      [['claimNumber', facts.claim_number, 'claim number'], ['carrier', facts.carrier, 'carrier'], ['tpa', item.prog.program, ''], ['lossType', facts.loss_type, 'kind of loss'], ['dateOfLoss', facts.date_of_loss, 'date of loss'], ['adjusterName', facts.adjuster_name, ''], ['adjusterPhone', facts.adjuster_phone, ''], ['adjusterEmail', facts.adjuster_email, '']].forEach(([k, val, say]) => { fill(x, k, val, say); if (k in E || !s(E[k])) fill(E, k, val, ''); });
      if (!s(E.contactName) && s(C.name)) E.contactName = s(C.name);
      if (s(x.titleAuto) ? x.title === x.titleAuto : /^Insurance claim(?: — |$)/.test(s(x.title))) { const t = ['Insurance claim', s(C.name), s(x.address).split(',')[0], s(x.claimNumber) ? '#' + s(x.claimNumber) : ''].filter(Boolean).join(' — '); if (s(x.titleAuto)) x.titleAuto = t; x.title = t; } }
    arr(files).forEach(f => { if (f && f.ref && !arr(x.files).some(y => y && y.ref === f.ref)) x.files = arr(x.files).concat([{ ref: f.ref, name: f.name, type: f.type, size: f.size, hash: s(f.ref).replace(/^.*\//, '').replace(/\.[^.]+$/, ''), kind: 'claim-doc', at }]); });
    x.notes = arr(x.notes).concat([item.prog.kind === 'cancel' ? item.prog.name + ' says this job is ' + (item.prog.gone === 'reassigned' ? 'given to somebody else' : 'cancelled') + '. Nothing is deleted. Call them before more work is done.' : item.prog.name + ' sent a notice about this job too' + (had.length ? ': ' + had.join(', ') + ' added' : '') + '.']); x.rev = (parseInt(x.rev, 10) || 1) + 1; x.updatedAt = at; return v; }); return !!r;
}
/* the customer's lines a notice does not carry, in plain words */
function missing(f, p){ const F = FIELDS(f, p); return [['insured', 'customer name'], ['phone', 'phone'], ['email', 'e-mail'], ['address', 'address'], ['claimNumber', 'claim number'], ['carrier', 'insurance company'], ['causeOfLoss', 'kind of loss'], ['dateOfLoss', 'date of loss']].filter(x => !F[x[0]] && !(x[0] === 'phone' && arr(f.phone_ask).length) /* several numbers: the lead asks which one */).map(x => x[1]).concat(arr(p.work).length ? [] : ['kind of work'], p.emergency == null ? ['emergency or not'] : []); }
/* "Emergency: No" is not an emergency, whoever reads the text after us */
const calm = t => s(t).replace(/^[^\n]*\b(?:emergency|priority|urgency)\b[^\n:|]{0,24}[:|][ \t]*(?:no\b|n\b|false\b|none\b|not\b|non[- ]?emergency\b|standard\b|normal\b|routine\b)[^\n]*$/gim, '');

/* ── 8. what came last from each system ── (Insurance, Integrations; admins only). Only what really arrived: never "connected" */
const STAT = 'prog:mail';
async function mark(CM, name, what, o){
  if (NAMES.indexOf(name) < 0) return; o = o || {}; const T = await require('./mailguard.js').D.table(), at = s(o.at) || new Date().toISOString();
  await CM.change(T, STAT, v => { v = v && typeof v === 'object' ? v : {}; const p = v.p = v.p || {}, x = p[name] = p[name] || {}; if (s(x[what] && x[what].itemId) === s(o.itemId) && s(o.itemId)) return undefined; if (!(x[what] && s(x[what].at) > at)) x[what] = { at, itemId: s(o.itemId), claimId: s(o.claimId) || undefined }; if (o.secret) v.verify = arr(v.verify).filter(y => y && y.itemId !== o.itemId && Date.now() - Date.parse(y.at) < 30 * 864e5).concat([Object.assign({ name, at, itemId: s(o.itemId) }, o.secret)]).slice(-10); return v; });
}
async function status(CM){ const T = await require('./mailguard.js').D.table(), v = (await CM.readKv(T, STAT)).v || {}; return { ok: true, programs: NAMES.map(n => Object.assign({ name: n }, (v.p || {})[n] || {})), verify: arr(v.verify).slice().reverse() }; }
/* the code and the link of "confirm this address": only the company's own https link can be pressed; another one is only shown */
function secret(mail){
  const t = s(mail.subject) + '\n' + s(mail.text), m = /\b(?:code|pin|passcode)\b[^\n]{0,30}?[:\s]\s*([A-Z0-9][A-Z0-9-]{3,11})\b/g, ls = arr(mail.links); let code = ''; for (let x; !code && (x = m.exec(t.replace(/\b(code|pin|passcode)\b/gi, y => y.toLowerCase())));) if (/\d/.test(x[1])) code = x[1];
  if (!code) { const x = /(?:^|\n)\s*(\d{4,8})\s*(?:\n|$)/.exec(t); code = x ? x[1] : ''; } const good = ls.filter(x => x.own), pick = good.find(x => /verif|confirm|activ|validat/i.test(x.t + ' ' + x.u)) || good[0], odd = pick ? null : ls.find(x => /verif|confirm|activ|validat/i.test(x.t + ' ' + x.u));
  return { code, link: s(pick && pick.u), other: s(odd && odd.u), text: clip(mail.text, 3000) };
}
module.exports = { NAMES, programOf, named, of, prepare, labels, tables, facts, kindOf, which, find, join, open, onLead, crmLead, missing, calm, mark, status, secret, street, unit, apart };
