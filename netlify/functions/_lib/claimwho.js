/* ============================================================================
   GrayCo — WHOSE phone and e-mail is it in a claim e-mail?   netlify/functions/_lib/claimwho.js     (patch CLAIMPHONE)

   A claim e-mail carries several people: the insured, the adjuster, the TPA, whoever signed it. A phone or an e-mail belongs to the
   person whose heading it stands under ("Insured: … / Phone: …"), whose word stands next to it on the line ("call the insured at …"),
   or whose column or table row it is in. When that is not clear it is NOBODY's: it comes back in "whose" and the lead asks a person.
   Never the first phone in the e-mail, never a guess: the insured's number gets the welcome text, the adjuster's number gets the claim.

   The customer's PHONE is stricter still: it is filled in only when it stands on a form line that says so ("Insured phone:", "Insured's
   cell:"), nowhere else in the mail, and the mail reader says the same (mergeFacts in x12.js). Else the lead asks "Which number is the
   customer's?" with the numbers as buttons. An empty phone costs one tap, a wrong one texts an adjuster.

   whose(subject, text) → { insured_sure: [phones on such a form line], insured_name, insured_phone, insured_email, adjuster_*, desk_adjuster_*, whose: [{ k, v, hint }], others: [{ k, v, who }] }
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
const PHONE = /(?<![\w\-./#])(?:\+?1[\s.\-]?)?(\(?[2-9]\d{2}\)?[\s.\-\/]{0,2}\d{3}[\s.\-]?\d{4})(?![\d\-])(?:\s*(?:x|ext\.?|extension)\s*\d{1,6})?/gi;
const MAIL = /[A-Z0-9][A-Z0-9._%+\-]*@[A-Z0-9.\-]+\.[A-Z]{2,}/gi;
const NOTPHONE = /\b(?:fax|claim|policy|file|ref(?:erence)?|assignment|job|order|po|invoice|loan|acc(?:oun)?t|check|case|id|xa|dash)\s*(?:id|#|no\.?|number|num)?\s*[:#]*\s*\(?\+?$/i;

/* the words for each person. cust = our customer, adj = the adjuster, exam = an examiner / claim rep, desk = the desk adjuster, else = somebody known who is neither */
const WHO = [
  ['else', /\bpublic\s+adjuster\b|\bcustomer\s+(?:service|care|support)\b|\bproperty\s+manager\b|\b(?:tenant|renter|occupant|spouse|neighbou?r|attorney|lawyer|plumber|mortgagee|mortgage\s+company|contractor|vendor)\b|\b(?:insurance\s+)?agent(?:cy)?\b/gi],
  ['firm', /\b(?:TPA|third[\s-]party\s+administrator|carrier|insurer|insurance\s+(?:company|carrier|co\.?)|program\s+manager|network|(?:assignment|claims?)\s+(?:center|department|dept|desk|coordinator)|dispatch(?:er)?|dispatched\s+by|assigned\s+by|coordinator|referred\s+by|reported\s+by|submitted\s+by)\b/gi],
  ['desk', /\b(?:desk|inside|file)\s+adj(?:uster\b|\b\.?)/gi],
  ['adj', /\b(?:(?:field|staff|independent|assigned|outside|senior|property|claims?|insurance)\s+)*adj(?:uster\b|\b\.?)/gi],
  ['exam', /\bexaminer\b|\bclaims?\s+(?:rep(?:resentative|\.)?|handler|specialist|professional|associate|manager|owner|contact)\b|\bfile\s+handler\b/gi],
  ['cust', /\b(?:(?:named|primary)\s+)?insured\b(?!\s+(?:by|with|through)\b)|\bpolicy[\s\-]?holder\b|\b(?:home|property|house|building)[\s\-]?owner(?!s?['’]?s?\s+(?:insurance|policy|claim|coverage|association))\b|\bclaimant\b|\bcustomer\b|\b(?:on[\s\-]?site|site|loss|property|customer|primary|main)\s+contact\b/gi]
];
const SENDER = /\b(?:call|text|reach|contact|e-?mail|ring|phone)\s+(?:me|us)\b|\b(?:my|our)\s+(?:cell|mobile|phone|direct|office|number|line|desk|e-?mail)\b/gi;
const LAB = '(?:home|house|work|business|cell|cellular|mobile|phone|phones|telephone|tele|tel|ph|direct|office|main|primary|secondary|alternate|alt|other|best|day|daytime|evening|night|contact|number|numbers|num|no|line|e-?mail|email|mail|mailto|address|addr|name|first|last|full|info|information|details?|at|is|or|and|to|the|also|h|w|c|p|m|o|e|t|call|text)';
const LABS = new RegExp('\\b' + LAB + '\\b', 'gi');
const CONTACTLAB = /\b(?:home|work|cell|cellular|mobile|phones?|telephone|tel|ph|direct|office|number|e-?mail|mail)\b|\b[hwcpmoet]\s*[:.]\s*$/i;
const NEUTRAL = /\b(?:address|location|loss|peril|date|dol|claim|policy|types?|cause|city|state|zip|county|deductible|coverage|description|name|notes?|comments?|priority|time|language|year|damages?|rooms?|category|class|event|catastrophe|access|gate|emergency|services?|status|file|reference|assignment|company|title|estimate|amount|phones?|tel|cell|mobile|home|work|office|direct|e-?mail|fax|contact|instructions?|received|scope|mitigation|water|roof|fire|subject|re)\b/i;
const PLACE = /\b(?:address|location|loss|cause|peril|damages?|property|scope|description)\b/i;
const SIGNOFF = /^(?:many\s+)?(?:thanks?(?:\s+(?:you|so\s+much|again|in\s+advance))?|(?:best|kind|warm)?\s*regards|best|sincerely|respectfully|cheers|yours\s+truly|have\s+a\s+(?:great|good|nice|wonderful|blessed|safe)\s+\w+|talk\s+soon|sent\s+from\s+my\s.{2,30}|--+)\s*[,.!]*\s*$/i;
const HEADER = /^(?:from|to|cc|bcc|sent|reply-to|on behalf of)\s*:/i, FORWARD = /^-{2,}\s*(?:forwarded|original)\s+message|^begin forwarded message|^on .{6,120}\bwrote:\s*$|^_{8,}$/i;
const NOTNAME = /^(?:will|may|mark|grant|bill|pat|an|the|new|water|fire|roof)$/i;

function nameOf(v){ v = s(v).replace(/[*_|]+/g, ' ').replace(/[.,;:\-\s]+$/, '').replace(/\s+/g, ' ').trim(); return /^[A-Za-z][A-Za-z.'’&\- ]{2,50}$/.test(v) && !/\b(?:phone|e-?mail|address|information|info|details?|claim|name|none|unknown|tbd|n\/a)\b/i.test(v) ? v : ''; }
/* the words of a person on one line → [{ who, i, end, strong, head }] */
function rolesIn(line, names){
  const out = [], put = (who, i, w, strong, head) => { if (!out.some(x => i < x.end && i + w.length > x.i)) out.push({ who, i, end: i + w.length, strong, head, w: s(w) }); };
  WHO.forEach(([who, re]) => { re.lastIndex = 0; let m; while ((m = re.exec(line))) {
    const aft = line.slice(m.index + m[0].length), bef = line.slice(0, m.index), cell = /(?:^|[|\t]|\s{2,}|[;,.)\]]\s*)[\s*_\-•#(]*(?:the\s+)?$/.test(bef);
    const colon = /^(?:['’]?s)?(?:\s*\([^)]{0,20}\))?(?:\s+(?:contact|name|names|info|information|details?|\d)){0,3}\s*(?::|[-–—]\s)/i.test(aft) || (/^(?:['’]?s)?(?:\s+(?:contact|info|information|details?))*\s*[*_]*\s*(?:$|[|\t])/i.test(aft) && cell);
    const lab = new RegExp('^(?:[\'’]?s)?\\s*(?:' + LAB + '[\\s#.]*){1,3}[:#\\-–(\\s]*\\(?\\+?\\d?$|^(?:[\'’]?s)?\\s+(?:contact\\s+)?(?:home|cell|mobile|phone|tel|e-?mail|number)\\b', 'i').test(aft);
    const verb = /\b(?:call|contact|reach(?:\s+out\s+to)?|text|e-?mail|phone)\s+(?:the\s+|our\s+)?$/i.test(bef);
    put(who, m.index, m[0], colon || lab || verb || /[(]\s*$/.test(bef), colon); } });
  SENDER.lastIndex = 0; let m; while ((m = SENDER.exec(line))) put('sender', m.index, m[0], true, false);
  (names || []).forEach(([who, n]) => { const parts = n.split(' '), list = [n]; if (parts.length > 1 && parts.length < 4 && parts[0].length > 2 && !NOTNAME.test(parts[0])) list.push(parts[0]);
    list.forEach(x => { const re = new RegExp('\\b' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'); let k; while ((k = re.exec(line))) if (line[re.lastIndex] !== '@' && line[k.index - 1] !== '@') put(who, k.index, k[0], true, false); }); });
  const v = /\b(?:[Cc]all|[Cc]ontact|[Rr]each(?:\s+out\s+to)?|[Tt]ext|[Ee]-?mail)\s+([A-Z][a-z]+)\b/g; while ((m = v.exec(line))) if (!new RegExp('^' + LAB + '$', 'i').test(m[1])) put('someone', m.index, m[0], true, false);   /* "please contact Al …": somebody we cannot place */
  return out.sort((a, b) => a.i - b.i);
}
function thingsIn(line){
  const out = []; let m;
  MAIL.lastIndex = 0; while ((m = MAIL.exec(line))) { const v = low(m[0]).replace(/\.$/, ''); out.push({ k: 'email', v, i: m.index, end: m.index + m[0].length, skip: /@([\w.-]*\.)?grayco-cs\.com$|^(?:no-?reply|do-?not-?reply|mailer|postmaster|bounce)/.test(v) }); }
  PHONE.lastIndex = 0; while ((m = PHONE.exec(line))) { if (out.some(x => m.index < x.end && m.index + m[0].length > x.i)) continue; const bef = line.slice(0, m.index); out.push({ k: 'phone', v: s(m[1]), i: m.index, end: m.index + m[0].length, skip: NOTPHONE.test(bef), cell: /\b(?:cell(?:ular)?|mobile|c|m)\b[^\w]*(?:phone|number|#)?[^\w]*$/i.test(bef) }); }
  return out.sort((a, b) => a.i - b.i);
}
const plain = (t, names) => { let x = t; (names || []).forEach(n => { x = x.split(n).join(' '); }); return !s(x.replace(MAIL, ' ').replace(LABS, ' ').replace(/\b[A-Z][A-Za-z'’.]*\b/g, ' ').replace(/\d+/g, ' ').replace(/[^A-Za-z]+/g, ' ')); };   /* only labels, names and addresses: no sentence */
/* the insured's number gets our welcome text, so for him the rule is strict: between his word and the number, and after the number in the same cell,
   only labels, his own name or an address. Any other name or word = a person says whose it is. */
const OWNLAB = /\b(?:(?:can|may|could)\s+(?:also\s+)?be\s+reached|home|house|work|business|cell|cellular|mobile|phones?|telephone|tele|tel|ph|direct|office|main|primary|secondary|alternate|alt|other|best|preferred|day|daytime|evenings?|mornings?|night|contact|numbers?|num|no|line|e-?mail|mail|mailto|address|addr|name|first|last|full|info|information|details?|at|is|or|and|the|also|his|her|their|h|w|c|p|m|o|e|t|s|anytime|only|please)\b/gi;
const AFTERLAB = /\b(?:after|before|am|pm|ok|okay|text|texts|texting|call|calls|voicemail|message|leave|if|not?)\b/gi;
const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Z0-9][\w.'’\-]*\s+){1,4}(?:St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ln|Lane|Ct|Court|Cv|Cove|Blvd|Boulevard|Pl|Place|Way|Cir|Circle|Pkwy|Parkway|Hwy|Highway|Ter|Terrace|Trl|Trail|Loop)\b\.?(?:,?\s*(?:Apt|Unit|Ste|Suite|#)\.?\s*\w+)?(?:,?\s+[A-Z][A-Za-z.]+(?:\s+[A-Z][a-z]+)?)?(?:,?\s+[A-Z]{2})?(?:,?\s+\d{5}(?:-\d{4})?)?/g, CITY = /\b[A-Z][A-Za-z.]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z]{2}\.?(?:\s+\d{5}(?:-\d{4})?)?/g;
const rx = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function own(t, name, after){ let x = s(t); if (!x) return true; if (name) [name].concat(name.split(' ').filter(p => p.length > 1)).forEach(p => { x = x.replace(new RegExp('\\b' + rx(p) + '\\b', 'gi'), ' '); });
  x = x.replace(MAIL, ' ').replace(PHONE, ' ').replace(STREET, ' ').replace(CITY, ' ').replace(OWNLAB, ' '); if (after) x = x.replace(AFTERLAB, ' '); return !/[A-Za-z]/.test(x); }
const NOTHIS = /\b(?:this|that|it|number)(?:['’]s|\s+is)?\s+(?:my|mine|our|ours)\b|^\W*(?:my|mine|our|ours)\b|\bnot\s+(?:hers|his|theirs|the\s+(?:insured|customer|homeowner|policy\s?holder))\b/i;
/* "Insured phone: 901…", "Insured's cell: 901…" at the start of its line or cell, and nothing after it but the end of the cell */
const FORMLINE = /(?:^|[|\t]|\s{3,})[\s*•\-]*(?:(?:named|primary)\s+)?(?:insured|policy[\s\-]?holder|home[\s\-]?owner|claimant|customer)(?:['’]?s)?\s+(?:(?:contact|home|cell|cellular|mobile|primary|main)\s+){0,2}(?:phone|telephone|tel|cell|mobile|home|number)(?:\s*(?:#|no\.?|number))?\s*[:|\t]?\s*[:|\t]\s*\(?\+?1?[\s.\-]*$/i;
const formLine = (l, t, next) => FORMLINE.test(l.slice(0, t.i)) && /^\s*(?:\(\s*(?:cell|home|mobile)\s*\)\s*)?[.;]?\s*(?:$|[|\t]|\s{3})/i.test(l.slice(t.end)) && !/(?:x|ext\.?|extension)\s*\d{1,6}$/i.test(l.slice(t.i, t.end)) && !NOTHIS.test(s(next)) && !/^\W*(?:ext|x|office|direct)\b/i.test(s(next));
const mineOf = t => /\b(?:my|mine|our|ours|me|us)\b/i.test(t);
const cellAt = (line, i) => (line.slice(0, i).match(/\t|\||\s{3,}/g) || []).length;

function whose(subject, text){
  const lines = [s(subject)].concat(s(text).replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').slice(0, 600)).map(l => l.replace(/^(?:\s*>)+\s?/, '').replace(/\*\*/g, '').replace(/\s+$/, ''));
  const got = [], N = { cust: '', adj: '', exam: '', desk: '' }, hint = { else: '', firm: '' };
  /* the names first: "Insured: Cora …" and "Name: …" under a heading */
  { let sec = ''; lines.forEach((l, li) => { if (HEADER.test(l) || FORWARD.test(l)) { sec = ''; return; }
      const all = rolesIn(l), h = all.filter(r => r.head);
      h.forEach((r, i) => { const a = l.slice(r.end, h[i + 1] ? h[i + 1].i : undefined).replace(/^[^:\-–—|\t]*[:\-–—|\t]\s*/, ''), n = nameOf(a.split(/[,|\t(<\d;]|\s{3,}|\b(?:phone|tel|cell|mobile|home|work|e-?mail|address|loss|claim|policy)\b/i)[0]); if (r.who === 'cust' && all.some(x => !x.head && x.who !== 'cust' && x.i > r.end)) return; if (n && N[r.who] === '') N[r.who] = n; });
      if (h.length === 1 && h[0].who === 'cust' && N.cust === '' && !s(l.slice(h[0].end).replace(/[^A-Za-z]|information|info|details?|contact/gi, ''))) { const nx = lines.slice(li + 1, li + 3).find(x => s(x)) || ''; if (!/:/.test(nx) && !rolesIn(nx).length) N.cust = nameOf(nx.split(/[,|\t(<\d;]|\s{3,}/)[0]); }
      if (N.cust === '') { const m = /\b(?:[Ii]nsured|[Pp]olicy[ -]?holder|[Hh]ome ?owner|[Cc]laimant|[Cc]ustomer),? (?:is )?([A-Z][a-z'’\-]+(?: [A-Z][a-z.'’\-]+){1,2})(?=\s*[,(.;:]|\s+(?:at|on|is|has|can|may)\b|\s*$)/.exec(l); if (m && !/\b(?:Mutual|Insurance|Company|Adjust\w*|Phone|Cell|Name|Claims?|Service|Loss)\b/.test(m[1])) N.cust = m[1]; }   /* "the insured, Cora …, at" */
      if (h.length) sec = h.length === 1 ? h[0].who : ''; const m = /^\W*(?:full\s+)?name\s*[:|\t]\s*(.+)$/i.exec(l); if (m && N[sec] === '') N[sec] = nameOf(m[1].split(/[,|\t(<\d;]|\b(?:phone|tel|cell|e-?mail)\b/i)[0]); }); }
  const names = ['cust', 'adj', 'exam', 'desk'].filter(k => N[k]).map(k => [k, N[k]]), nm = names.map(x => x[1]);
  let signer = '', sec = '', cols = null, hits = 0, drift = false, loose = 0, blank = false;
  const start = w => { sec = w; cols = null; hits = 0; drift = false; loose = 0; blank = false; };
  let N0 = 0; const give = (t, who, why) => { if (!t.skip) got.push({ k: t.k, v: t.v, cell: !!t.cell, who, why: why || '', form: !why && who === 'cust' && t.k === 'phone' && formLine(lines[N0], t, lines[N0 + 1]) }); };
  /* is this number really his? (l = the line, a = where the text since his word starts, t = the number) */
  const his = (l, a, t) => {
    let e = l.length; const nx = thingsIn(l).find(x => x.i >= t.end); if (nx) e = nx.i;
    const rest = l.slice(t.end, e), c = /[.;](?:\s|$)|[|\t]|\s{3,}|\b[A-Za-z][A-Za-z ]{1,30}[:#]/.exec(rest); let aft = c ? rest.slice(0, c.index) : rest;
    const o = nx && rolesIn(aft, names).find(r => /[,;.\-–—]\s*(?:the\s+)?$/.test(aft.slice(0, r.i))); if (o) aft = aft.slice(0, o.i);
    return own(l.slice(a, t.i), N.cust) && own(aft, N.cust, true) && (nx || !mineOf(rest));
  };
  for (let n = 0; n < lines.length; n++) { const l = lines[n]; N0 = n;
    if (!s(l)) { blank = true; continue; }
    if (FORWARD.test(l) || HEADER.test(l)) { start(''); continue; }              /* who wrote to whom is not a contact of the claim */
    if (SIGNOFF.test(s(l))) {   /* the signature: the person who wrote it. An adjuster's title or name makes it his; otherwise a person says whose it is */
      let e = n + 1; while (e < lines.length && e < n + 14 && !FORWARD.test(lines[e]) && !HEADER.test(lines[e]) && !SIGNOFF.test(s(lines[e])) && !rolesIn(lines[e]).some(r => r.head && s(lines[e].slice(r.end)).length > 1)) e++;
      const block = lines.slice(n + 1, e), all = block.join('\n'), by = nameOf(block.find(x => s(x)) || '');
      const R = block.reduce((a, b) => a.concat(rolesIn(b, names)), []).filter(r => /^(?:cust|adj|exam|desk)$/.test(r.who)), who = /\bgray\s?co\b/i.test(all) ? 'ours' : R.length && R.every(r => r.who === R[0].who) ? R[0].who : 'unclear';
      if (by && !/\bgray\s?co\b/i.test(all)) signer = by; block.forEach(b => thingsIn(b).forEach(t => give(t, who, 'in the signature' + (by ? ' of ' + by : '')))); start(''); n = e - 1; continue;
    }
    const R = rolesIn(l, names), T = thingsIn(l), H = R.filter(r => r.head), live = T.filter(t => !t.skip);
    const label = (/^\W*([A-Za-z][A-Za-z \/'’.&()\-]{1,40}?)\s*:/.exec(l) || [])[1] || '';
    if (/\bgray\s?co\b/i.test(l) && T.length) { T.forEach(t => give(t, 'ours')); continue; }
    /* a line without anybody's word: it stands under the heading above, in its column */
    if (!R.length) {
      if (label && !NEUTRAL.test(label)) start('someone');
      else if (label && PLACE.test(label) && !/phone|mail/i.test(label) && /^(?:adj|exam|desk|firm|else)$/.test(sec) && !live.length) start('someone');   /* after "Loss address:" the adjuster's block is over */
      if (/^\W*contact\s*(?:name)?\s*:/i.test(l) && !live.length) { if (!sec || sec === 'someone') start('cust'); else if (sec !== 'cust' && (N[sec] || hits)) start('someone'); continue; }
      if (!live.length) { if (sec === 'cust' && !label && !own(l, N.cust)) { start('someone'); continue; } if (sec && !label && !/\d/.test(l)) { loose++; if (hits || loose > 3) drift = true; } continue; }
      if (cols) {
        ['phone', 'email'].forEach(k => { const L = live.filter(t => t.k === k); L.forEach((t, i) => { const c = L.length === cols.length ? cols[i] : /\t|\|/.test(l) ? cols.find(x => x.cell === cellAt(l, t.i)) : /\s{3,}/.test(l) ? cols.slice().sort((a, b) => Math.abs(a.i - t.i) - Math.abs(b.i - t.i))[0] : null; const a = Math.max(l.lastIndexOf('|', t.i), l.lastIndexOf('\t', t.i), (/^.*\s{3}/.exec(l.slice(0, t.i)) || [''])[0].length - 1) + 1; give(t, c ? (c.who === 'cust' && !his(l, a, t) ? 'unclear' : c.who) : 'unclear'); }); });
        continue;
      }
      let from = 0; live.forEach(t => { const between = l.slice(from, t.i), ok = sec && !drift && plain(between, nm) && (!blank || CONTACTLAB.test(between) || from > 0); const a = from; from = t.end; give(t, ok && (sec !== 'cust' || his(l, a, t)) ? sec : 'unclear'); }); hits += live.length;
      if (!label) blank = false; continue;
    }
    /* somebody's word on the line */
    let from = 0, last = '', any = false;
    live.forEach(t => {
      const after = R.find(r => r.i >= t.end && !r.head && /^\s*(?:[(\[]|[-–—]\s)\s*(?:the\s+)?$/.test(l.slice(t.end, r.i)));
      const mine = R.filter(r => r.i >= from && r.end <= t.i + 1), tail = l.slice(from, t.i); let who;
      let a = from;
      if (after) { who = after.who; if (who === 'cust' && (!own(l.slice(after.end).split(/[)\].;|\t]|\s{3,}/)[0], N.cust, true) || !own(l.slice(from, t.i), N.cust))) who = 'unclear'; }
      else if (mine.length) { const z = mine[mine.length - 1], same = mine.every(r => r.who === z.who); who = z.strong || same ? z.who : 'unclear'; a = z.end;
        if (who === 'cust' && (!his(l, a, t) || mine.some(r => !/^(?:cust)$/.test(r.who) && !/[.;|\t]|\s{3,}/.test(l.slice(r.end, z.i))))) who = 'unclear'; }
      else if (any) who = plain(tail, nm) ? last : 'unclear';
      else who = sec && !drift && plain(tail, nm) ? sec : 'unclear';
      if (who === 'cust' && !after && !mine.length && !his(l, a, t)) who = 'unclear';
      give(t, who); from = t.end; last = who; any = true;
    });
    if (sec === 'cust' && !H.length && !live.length && R.some(r => r.who !== 'cust')) start('someone');   /* "Adjuster Al …", "Tenant Joe …": his block is over */
    if (H.length > 1) { start(''); if (!live.length) cols = H.map(r => ({ who: r.who, i: r.i, cell: cellAt(l, r.i) })); }
    else if (H.length === 1 && (plain(l.slice(0, H[0].i), nm) || /[.;:!?]\s*$/.test(l.slice(0, H[0].i)))) { const w = H[0].who, had = w === 'firm' && sec === 'cust' && !hits; start(had ? 'someone' : w); hint[w] = H[0].w; hits = live.length; }
    else if (R.length > 1 && !live.length && !s(R.reduce((t, r) => t.replace(r.w, ' '), l).replace(/[^A-Za-z]/g, ''))) { start(''); cols = R.map(r => ({ who: r.who, i: r.i, cell: cellAt(l, r.i) })); }   /* "Insured   Adjuster" over two columns */
  }
  /* one number can stand in several places: one clear person wins, two different people = nobody's */
  const by = new Map(); got.forEach(g => { const key = g.k + (g.k === 'phone' ? d10(g.v) : g.v); if (!by.has(key)) by.set(key, []); by.get(key).push(g); });
  const f = {}, ask = [], others = [], P = { cust: [], adj: [], exam: [], desk: [] };
  by.forEach(list => { if (list.some(g => g.who === 'ours')) return; const clear = list.filter(g => P[g.who]), set = new Set(clear.map(g => g.who)), g = clear[0] || list.find(x => x.who === 'firm' || x.who === 'else') || list[0];
    if (set.size === 1) P[g.who].push(Object.assign({}, g, { cell: list.some(x => x.cell) })); else if (!set.size && (g.who === 'firm' || g.who === 'else')) others.push({ k: g.k, v: g.v, who: s(hint[g.who]) || 'somebody else' }); else ask.push({ k: g.k, v: g.v, hint: s((list.find(x => x.why) || {}).why), from: list.some(x => x.who === 'sender' || x.why) ? 'sender' : '' }); });
  const sure = []; by.forEach(L => { if (L.every(g => g.form)) sure.push(L[0].v); }); if (sure.length) f.insured_sure = sure;
  if (P.exam.length || N.exam) { const to = P.adj.length || N.adj ? 'desk' : 'adj'; if (!P[to].length && !N[to]) { P[to] = P.exam; N[to] = N.exam; } else P.exam.forEach(g => others.push({ k: g.k, v: g.v, who: 'Examiner' })); }
  [['cust', 'insured'], ['adj', 'adjuster'], ['desk', 'desk_adjuster']].forEach(([w, key]) => {
    if (N[w]) f[key + '_name'] = N[w];
    const ph = P[w].filter(g => g.k === 'phone'), ml = P[w].filter(g => g.k === 'email'), p = ph.find(g => g.cell) || ph[0];   /* the cell first: it takes a text */
    if (p) f[key + '_phone'] = p.v; if (ml[0]) f[key + '_email'] = ml[0].v;
    ph.filter(g => g !== p).concat(ml.slice(1)).forEach(g => others.push({ k: g.k, v: g.v, who: w === 'cust' ? 'the customer, second' : 'the adjuster, second' }));
  });
  if (signer && ask.some(x => x.from)) f.signer = signer;
  if (ask.length) f.whose = ask.slice(0, 6); if (others.length) f.others = others.slice(0, 6);
  return f;
}
/* the lines for a lead: what a person still has to place (skip = what already has its owner) */
/* the customer's phone: sure, or the numbers a person picks from. facts = the reader's answer with the rules (mergeFacts) */
function customerPhone(facts){
  facts = facts || {}; if (s(facts.insured_phone)) return { phone: s(facts.insured_phone), ask: [] };
  const seen = {}, ask = []; (facts.phone_ask || []).forEach(x => { const n = d10(x.v); if (n.length === 10 && !seen[n]) { seen[n] = 1; ask.push({ v: s(x.v), hint: s(x.hint).slice(0, 80) }); } });
  return { phone: '', ask: ask.slice(0, 6) };
}
function notes(f, skip){
  const key = v => /@/.test(s(v)) ? low(v) : d10(v), gone = (skip || []).map(key).filter(Boolean), keep = x => gone.indexOf(key(x.v)) < 0, W = k => k === 'phone' ? 'Phone' : 'E-mail';
  return (f && f.whose || []).filter(keep).map(x => W(x.k) + ' in the mail, whose? ' + x.v + (x.hint ? ' (' + x.hint + ')' : '')).concat((f && f.others || []).filter(keep).map(x => W(x.k) + ' of ' + x.who + ': ' + x.v));
}
module.exports = { whose, notes, customerPhone, d10 };
