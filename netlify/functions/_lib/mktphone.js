/* netlify/functions/_lib/mktphone.js — patch MKTNUMS: the phone numbers of everything GrayCo puts out as marketing. ONE place.

   Owner (12/28): "all marketing should be sending our 585 number for during business hours and our 582 number for texting and emergencies".
   Owner (12/23): "we answer 24/7 is the 582 number not 585".
     OFFICE = the office, business hours.   ANY = calls and texts day and night, and every emergency (water, fire, storm).

   * The wording: NORMAL / EMERG, the short ones for places with little room, SIGN for a signature, a sign or a picture.
   * fix(text): the phone sentence of a finished text (an AI's, an older one still waiting, a person's) is put right. Everything else in
     the text stays as it was. A text that already has both numbers right is not touched, so a second run changes nothing.
   * subjectOf(text): is this about water, fire or a storm? · fixLinks(): a post about one of those links that page, not the roofing page.
   * fixPost / fixHtml: the same for a post that is not out yet and for its ✅ Approvals card.
   Pure: no network, no DOM. The CRM page carries this file word for word (tools/patch_MKTNUMS.py). Not for invoices, contracts, the portal
   or the automatic customer messages: those keep their own wording. The text says "business hours", never a time of day. */
(function(root, factory){
  var P = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = P;
  if (root && typeof root === 'object' && typeof root.document !== 'undefined') root.__gcMktPhone = P;
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
var OFFICE = '(901) 585-0944', ANY = '(901) 582-8255';
var W = {
  OFFICE: OFFICE, ANY: ANY, ANY_TEL: '+19015828255',
  NORMAL: 'Call our office at ' + OFFICE + ' during business hours, or text ' + ANY + ' any time.',
  EMERG: 'Emergency? Call or text ' + ANY + ', day or night. Office: ' + OFFICE + ', business hours.',
  NORMAL_S: 'Office hours: ' + OFFICE + '. Text ' + ANY + ' any time.',
  EMERG_S: 'Emergency? Call or text ' + ANY + ', day or night. Office hours: ' + OFFICE + '.',
  SIGN: 'Office ' + OFFICE + ' · Text or emergency ' + ANY,
  SIGN_E: 'Emergency or text ' + ANY + ' · Office ' + OFFICE,
  LINE: 'Office ' + OFFICE + ' · Text ' + ANY, LINE_E: ANY + ' (call or text) · Office ' + OFFICE,   /* on a screen, a slide */
  HEAD: 'Call ' + OFFICE, HEAD_E: 'Call or Text ' + ANY   /* an ad headline: 30 characters, one number */
};
function s(v){ return v == null ? '' : String(v).trim(); }
var NUM = '(?:\\+?1[\\s.\\-]?)?\\(?\\b901\\)?[\\s.\\-\u2010-\u2013]*(?:585[\\s.\\-\u2010-\u2013]*0944|582[\\s.\\-\u2010-\u2013]*8255)\\b';
function rx(f){ return new RegExp(NUM, f || ''); }
function has(t){ return rx().test(t); }
function which(n){ return /0944$/.test(n.replace(/\D/g, '')) ? 5 : 2; }
var TIME = /24\s?\/\s?7|24[\s-]hours?|\b(?:day|morning) (?:or|and|&) night\b|\bany ?time\b|\baround the clock\b|\bafter hours\b|\b(?:7|seven) days a week\b/i;
var LATE = /24\s?\/\s?7|24[\s-]hours?(?! ?(?:of|matter))|\bday (?:or|and|&) night\b|\baround the clock\b|\bafter hours\b/i;   /* these can only be the 24/7 line */
var EMW = /emergenc/i, TXT = /\btext(?:s|ing)?\b/i;

/* a text in pieces: [{ t, sep }]. sep = what stood between this piece and the next */
function split(text){
  var out = [], re = /(\s*\n\s*|[.!?…]+(?=["”’)]*(?:\s|$))["”’)]*[ \t]*|[ \t]*[·|•][ \t]*|;[ \t]+|[ \t]+(?=#[A-Za-z]|https?:\/\/|\{LINK\}))/g, i = 0, m;
  while ((m = re.exec(text))) { if (!m[0].length) { re.lastIndex++; continue; } out.push({ t: text.slice(i, m.index), sep: m[0] }); i = m.index + m[0].length; }
  out.push({ t: text.slice(i), sep: '' }); return out;
}
/* both numbers are there, and the office number is never the one for "any time", a text or an emergency */
function isRight(text){
  var p = split(String(text)), n5 = 0, n2 = 0, bad = false;
  p.forEach(function(x, i){
    var ns = x.t.match(rx('g')); if (!ns) return;
    var parts = x.t.split(rx('g'));
    ns.forEach(function(n, k){
      if (which(n) === 2) { n2++; if (ns.length === 1 && /\boffice\b/i.test(parts[0])) bad = true; return; }
      n5++;
      if (k === 0 && (TIME.test(parts[0]) || EMW.test(parts[0]) || TXT.test(parts[0]))) bad = true;
      if (TIME.test(parts[k + 1]) || (k === ns.length - 1 && (EMW.test(parts[k + 1]) || TXT.test(parts[k + 1])))) bad = true;
      var pr = i && p[i - 1]; if (k === 0 && pr && !has(pr.t) && !/\n/.test(pr.sep) && (LATE.test(pr.t) || EMW.test(pr.t))) bad = true;
    });
  });
  return !bad && n5 > 0 && n2 > 0;
}

/* the words around a number that only say "call": they go with the number */
var VERB = /\b(?:give (?:us|our office|our team) a (?:call|ring|shout)|(?:call|text|phone|ring|dial|reach|contact)(?:ing)?\b(?:\s*(?:,|\/|or|and|&)\s*(?:call|text|phone|message)\b)*|we(?:['’]re| are)?\s+(?:always )?(?:answer|here|available|open|on call)\b|(?:our |the )?(?:24\s?\/\s?7 |24-hour )?(?:emergency |office |phone |main )+(?:line|number|phone)?(?: is)?|(?:our |the )?24\s?\/\s?7(?: (?:line|number|phone)(?: is)?)?|(?:our |the )?(?:number|office|phone|tel)(?: is)?)(?=[\s,:.\-–—(]|$)/gi;
var FILL = '(?:us|now|today|tonight|at|on|our|the|office|team|grayco|out|to|line|number|phone|first|asap|immediately|right away|right now|any ?time|24\\s?\\/\\s?7|24[\\s-]hours?(?: a day)?|day (?:or|and|&) night|around the clock|(?:7|seven) days a week|(?:during |in )?business hours|and|or|is|for emergencies|for an emergency|emergency|in an emergency)';
var FILL0 = new RegExp('^(?:[\\s,:–—\\-]*\\b' + FILL + '(?![\\w]))*[\\s,:–—\\-]*$', 'i');
var LEAD_F = new RegExp('^(?:[\\s,:–—\\-]*(?:us|now|today|at|on|our|the|office|team|grayco|out|line|number|first|asap|immediately|right away|right now|any ?time|24\\s?\\/\\s?7|24[\\s-]hours?(?: a day)?|day (?:or|and|&) night|around the clock|(?:7|seven) days a week)(?![\\w]))+', 'i');
var TAIL_F = /^[\s,–—\-]*(?:any ?time|24\s?\/\s?7|24[\s-]hours?(?: a day)?|day (?:or|and|&) night|around the clock|(?:7|seven) days a week|(?:during |in )?(?:our )?business hours|now|today|right away)(?![\w])/i;
function clauseAt(pre){
  var ms = [], m; VERB.lastIndex = 0;
  while ((m = VERB.exec(pre))) { if (!m[0].length) { VERB.lastIndex++; continue; } if (/^(?:call|text|ring)/i.test(m[0]) && /\b(?:your|a|an|the|phone|one|every|each|this|first)\s+$/i.test(pre.slice(0, m.index))) continue; ms.push([m.index, m.index + m[0].length]); }
  if (!ms.length) return null;
  var k = ms.length - 1; while (k > 0 && FILL0.test(pre.slice(ms[k - 1][1], ms[k][0]))) k--;
  return [ms[k][0], ms[ms.length - 1][1]];
}
/* our own two numbers taken out (for a rule that allows no other one) */
function noNumbers(t){ return String(t == null ? '' : t).replace(rx('g'), ''); }
/* the same text without its phone sentence (the place that uses it adds the line once) */
function without(t){ return split(String(t == null ? '' : t)).filter(function(x, i, l){ return !has(x.t) && !(l[i + 1] && has(l[i + 1].t) && /\?/.test(x.sep) && x.t.length <= 70); }).map(function(x){ return x.t + x.sep; }).join('').trim(); }
function cap(t){ return t.charAt(0).toUpperCase() + t.slice(1); }
/* one piece with a number → { pre, tail } without its phone words */
function around(t){
  var ms = [], re = rx('g'), m; while ((m = re.exec(t))) ms.push([m.index, m.index + m[0].length]);
  var pre = t.slice(0, ms[0][0]), tail = t.slice(ms[ms.length - 1][1]), c = clauseAt(pre), mid = '';
  if (c) { mid = pre.slice(c[1]).replace(LEAD_F, '').replace(/(?:\s|\b)(?:at|on|is)?[\s:,–—\-(]*$/i, '').trim(); pre = pre.slice(0, c[0]); }
  else pre = pre.replace(/(?:\s+(?:at|on|is))?[\s:,–—\-(]*$/i, function(x){ return /:/.test(x) ? ':' : /[–—\-]/.test(x) ? ' —' : ''; });
  var was; do { was = tail; tail = tail.replace(TAIL_F, ''); } while (tail !== was);
  if (/^(?:to|for|about|if|and|so|when|before)\b/i.test(mid) && !TIME.test(mid) && !EMW.test(mid)) tail = ' ' + mid + tail;
  return { pre: pre, tail: tail.replace(/^\s*\)/, '') };
}
/* "…, call" and "Take photos and call" go on in the same sentence; "Free estimates:" is a sentence of its own */
function goesOn(pre){ return /(?:,|\b(?:and|or|then|just|please|so|to|can|always|you|simply))\s*$/i.test(pre); }
function build(a, em, short, noQ){
  var pre = a.pre.replace(/\s+$/, ''), tail = a.tail, on = false, plain = pre.replace(/[^A-Za-z0-9\uE000-\uF8FF]/g, '');
  if (plain) { on = goesOn(pre); if (!on) pre = pre.replace(/[\s:,–—\-]+$/, '') + '.'; }
  if (/^\W*(?:for (?:an? )?emergenc\w*|save|dial|or|and)\W*$/i.test(pre)) { pre = pre.match(/^\W*/)[0].trim(); plain = ''; on = false; }
  if (/questions\.$/i.test(pre)) pre = pre.replace(/\.$/, '?');
  var icons = tail.replace(/[\w\s,.'’&()\-–—:$%\/+"“”!?]/g, ''), words = /[A-Za-z0-9]/.test(tail) ? tail.trim() : '', join = '', after = '';
  if (words) {
    icons = '';
    if (/^(?:for (?:an? )?emergenc|for help|if you need (?:a hand|help|us|anything)|24|day or night)/i.test(words) && em) words = '';
    else if (/^,?\s*(?:and|so)\b/i.test(words)) join = ', ' + words.replace(/^,\s*/, '');
    else if (/^(?:to|for|about|if|when|before|or if|with)\b/i.test(words)) join = (em ? ', ' : ' ') + words;
    else after = ' ' + cap(words.replace(/^[\s,–—\-:]+/, ''));
    if (TIME.test(join) || TXT.test(join) || EMW.test(join)) join = '';
  }
  var t;
  if (em) t = (on || noQ ? '' : 'Emergency? ') + (on ? 'call' : 'Call') + ' or text ' + ANY + ', day or night' + join + '. ' + (short ? 'Office hours: ' + OFFICE : 'Office: ' + OFFICE + ', business hours');
  else if (short && !on && !join) t = 'Office hours: ' + OFFICE + '. Text ' + ANY + ' any time';
  else t = (on ? 'call' : 'Call') + ' our office at ' + OFFICE + ' during business hours, or text ' + ANY + ' any time' + join;
  return { t: (pre ? pre + ' ' : '') + t, after: after, icons: icons };
}
var BIO = /(?:our )?24\s?\/\s?7 emergency line (?:is )?in (?:our|the) bio/i;
/* o = { emerg: this is about water, fire or a storm; short: a place with little room } */
function fix(text, o){
  o = o || {}; text = String(text == null ? '' : text);
  if (o.emerg && BIO.test(text) && !has(text)) text = text.replace(BIO, ANY + ' 24/7');
  if (!has(text)) return text;
  if (isRight(text)) return o.emerg ? text.split(W.NORMAL).join(W.EMERG).split(W.NORMAL_S).join(W.EMERG_S) : text;
  var p = split(text), done = false;
  for (var i = 0; i < p.length; i++) {
    var x = p[i]; if (!has(x.t)) continue;
    var pr = p[i - 1], near = pr && !has(pr.t) && !/\n/.test(pr.sep), q = near && /\?/.test(pr.sep) && pr.t.length <= 70;
    var a = around(x.t), bare = !/[A-Za-z0-9]/.test(x.t.replace(rx('g'), ''));
    var em = !!(o.emerg || EMW.test(x.t) || LATE.test(a.pre + ' ' + a.tail) || (near && (EMW.test(pr.t) || LATE.test(pr.t))));
    var bar = /[·|•]/, side = (pr && bar.test(pr.sep)) || bar.test(x.sep);
    if (!done) {
      done = true;
      if (bare && side) { x.t = em ? W.SIGN_E : W.SIGN; continue; }
      var ask = q && em && /^\W*(?:(?:any |got |have (?:any )?|more )?questions|need (?:a hand|help|us|anything)|(?:is it |got |have )?an? emergency|emergency)\s*$/i.test(pr.t);
      if (ask) { x.t = pr.t.match(/^\W*/)[0] + x.t; pr.t = ''; pr.sep = ''; a = around(x.t); }
      var b = build(a, em, o.short, q && !ask);
      x.t = b.t + '.' + b.after + (b.after && /^\s*[.!?…]/.test(x.sep) ? x.sep.trim() : b.after ? '.' : '') + (b.icons ? ' ' + b.icons : '');
      x.sep = x.sep.replace(/^[.!?…]+/, '');
    } else {   /* the numbers were given once already: what else the sentence said stays */
      var rest = a.pre.replace(/[\s:,–—\-]+$/, ''), tl = /[A-Za-z0-9]/.test(a.tail) ? a.tail.replace(/^[\s,–—\-:]+/, '') : '';
      if (goesOn(a.pre) || /^(?:to|for|if|and|so|when|before)\b/i.test(tl)) tl = '';
      if (goesOn(a.pre)) rest = '';
      if (q && !rest && !tl) { pr.t = ''; pr.sep = ''; }
      x.t = [rest, cap(tl)].filter(function(z){ return /[A-Za-z0-9]/.test(z); }).join('. ');
      if (!x.t) { x.sep = /\n/.test(x.sep) ? x.sep : ''; if (pr && bar.test(pr.sep)) pr.sep = ''; }
      else if (!/^\s*[.!?…·|•]/.test(x.sep)) x.sep = '.' + x.sep;
    }
  }
  var out = p.map(function(y){ return y.t + y.sep; }).join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/([.!?])\.(?!\.)/g, '$1').replace(/\s+$/, '');
  if (!isRight(out)) {   /* never leave it wrong: the whole phone sentence is replaced */
    var one = false, c = o.emerg || LATE.test(out) || EMW.test(out) ? (o.short ? W.EMERG_S : W.EMERG) : (o.short ? W.NORMAL_S : W.NORMAL);
    out = split(text).map(function(y){ if (!has(y.t)) return y.t + y.sep; if (one) return /\n/.test(y.sep) ? y.sep : ''; one = true; return c + y.sep.replace(/^[.!?…;]+/, ''); }).join('');
  }
  return out;
}
/* one line of a script, a slide, a title on the screen: the number is swapped where it stands */
function fixLine(t, emerg){
  t = String(t == null ? '' : t); if (!has(t) || isRight(t)) return t;
  var em = emerg || EMW.test(t) || LATE.test(t); if (!em && (TIME.test(t) || TXT.test(t))) return fix(t, { short: true });
  var n = 0; return t.replace(new RegExp('(?:\\b(?:our )?office:?\\s*)?' + NUM, 'gi'), function(){ return n++ ? '' : (em ? W.LINE_E : W.LINE); }).replace(/\s+$/, '');
}
/* ad copy with a limit: the phone sentence stays whole, other sentences go first */
function fixAd(t, max, emerg, headline){
  t = s(t); if (!has(t)) return t;
  if (headline) { var h = emerg || TIME.test(t) || EMW.test(t) || TXT.test(t) ? W.HEAD_E : W.HEAD; return h.length <= max ? h : (h === W.HEAD_E ? ANY : OFFICE); }
  var r = isRight(t) ? t : fix(t, { emerg: emerg, short: true }); if (r.length <= max) return r;
  var c = emerg || EMW.test(t) || LATE.test(t) ? W.EMERG_S : W.NORMAL_S, o = '';
  split(t).forEach(function(y){ var z = y.t + y.sep.trim(); if (!has(y.t) && (o + z + ' ' + c).length <= max && y.t && !LATE.test(y.t) && !/\?/.test(y.sep)) o += z + ' '; });
  return (o + c).length <= max ? o + c : c.length <= max ? c : '';
}

/* ── what a post is about ── */
var ABOUT = {
  water: /\bburst|\bfrozen (?:water )?pipes?|\bpipes?\b[^.\n]{0,25}\b(?:freez|froze|burst)|\bfreez\w*\b[^.\n]{0,20}\bpipes?|\bshut-?off|\bflood(?!light)|\bwater (?:damage|mitigation|removal|extraction|stain|coming in|gets in|in (?:the|your))|\bstanding water|\bdry-?out|\bhard freeze|\bfreeze (?:night|coming|season|warning)|\bdrip (?:your|the) faucets|\boutside pipes/gi,
  fire: /\bfires?\b(?!\s?-?\s?(?:pit|place|works|rated))|\bsmoke\b|\bsoot\b/gi,
  storm: /\bstorms?\b(?! (?:door|window))|\b(?:wind|hail|ice|thunder)storms?\b|\bhail\b|\bwind damage|\btornado|\btrees? (?:on|fell|down|through|came|and big limbs)|\bfallen (?:tree|limb)|\btarp(?:s|ing|ed)?\b|\bboard(?:ed|ing)?[- ]?up\b/gi
};
/* our own standing lines name all three: they do not say what a post is about */
function plainText(t){
  return split(String(t == null ? '' : t)).filter(function(x, i, l){ return !has(x.t) && !(l[i + 1] && has(l[i + 1].t) && EMW.test(x.t)); }).map(function(x){ return x.t + x.sep; }).join('')
    .replace(/https?:\/\/\S+|#\w+/g, ' ').replace(/water, fire (?:or|and) storm[^.\n?!]*/gi, ' ').replace(/water mitigation, fire and smoke restoration[^.\n]*/gi, ' ').replace(/(?:from )?mitigation to full rebuild/gi, ' ');
}
function subjectOf(t){
  t = plainText(t); var best = '', n = 0, at = 1e9;
  Object.keys(ABOUT).forEach(function(k){ var m = t.match(ABOUT[k]); if (!m) return; var i = t.search(new RegExp(ABOUT[k].source, 'i')); if (m.length > n || (m.length === n && i < at)) { best = k; n = m.length; at = i; } });
  return best;
}

/* ── the link of a post the CRM wrote (utm_campaign=soc-…): the page and the campaign tag follow the subject. Pages and cities: SITE_PAGES. ── */
var PAGES = { water: 'water-damage-mitigation', fire: 'fire-damage-restoration', storm: 'storm-damage-restoration' };
var LINK = /https:\/\/grayco-cs\.com\/(?:(?:water-damage-mitigation|fire-damage-restoration|storm-damage-restoration|roof-repair|roofing|remodeling)-(bartlett|memphis|germantown|collierville|cordova|arlington|lakeland)-tn\/)?(\?[^\s"'<>]*)/g;
function fixLinks(t, sub){
  if (!PAGES[sub]) return t;
  return String(t == null ? '' : t).replace(LINK, function(m, city, q){ return !/utm_campaign=soc-/.test(q) ? m : 'https://grayco-cs.com/' + PAGES[sub] + '-' + (city || 'bartlett') + '-tn/' + q.replace(/utm_campaign=soc-[a-z-]*/, 'utm_campaign=soc-restoration-' + sub); });
}

/* ── a post record ── */
function known(v){ return PAGES[v] ? v : ''; }
/* a tip or a seasonal post is about what it says; a post about a job is about that job */
function subOf(p){
  p = p || {}; var v = p.versions || {}, t = s(p.caption) || s((v.facebook || {}).caption), set = known(p.socSub) || (p.daily ? known(p.topic) : '');
  return p.socType && !/^(tip|seasonal)$/.test(p.socType) ? set : (p.daily && set) || subjectOf(t) || set;
}
var SHORT = { instagram: 1, tiktok: 1, gbp: 1 };
function fixVersion(net, v, emerg, sub){
  if (!v || typeof v !== 'object') return v;
  var x = Object.assign({}, v), sh = !!SHORT[net];
  ['caption', 'text'].forEach(function(k){ if (typeof x[k] === 'string') x[k] = fixLinks(fix(x[k], { emerg: emerg, short: sh }), sub); });
  if (typeof x.hook === 'string') x.hook = fixLine(x.hook, emerg);
  ['script', 'onScreen', 'slides'].forEach(function(k){ if (Array.isArray(x[k])) x[k] = x[k].map(function(y){ return typeof y === 'string' ? fixLine(y, emerg) : y; }); });
  if (typeof x.url === 'string') x.url = fixLinks(x.url, sub);
  return x;
}
function went(p){ var r = p.results || {}; return Object.keys(r).some(function(n){ return r[n] && (r[n].ok || r[n].manualDone); }); }
/* the same post with the right numbers and link. Nothing to change → the very same object. */
function fixPost(p){
  if (!p || typeof p !== 'object') return p;
  var sub = subOf(p), em = !!sub || p.socService === 'restoration', x = Object.assign({}, p);
  if (typeof x.caption === 'string') x.caption = fixLinks(fix(x.caption, { emerg: em }), sub);
  if (typeof x.link === 'string') x.link = fixLinks(x.link, sub);
  if (x.versions && typeof x.versions === 'object') { x.versions = {}; Object.keys(p.versions).forEach(function(n){ x.versions[n] = fixVersion(n, p.versions[n], em, sub); }); }
  if (sub && x.socWeek && x.socSub !== sub) x.socSub = sub;
  return JSON.stringify(x) === JSON.stringify(p) ? p : x;
}
/* still ours to put right: not out, not put away */
function openPost(p){ return !!p && !p.del && /^(?:|draft|waiting|approved|failed)$/.test(s(p.status)) && !went(p); }

/* ── an e-mail or a card (HTML): the words between the block tags are fixed, the tags stay ── */
function decode(t){ return t.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' '); }
function fixBlock(h, o){
  if (!has(h) && !(o.emerg && BIO.test(h))) return h;
  var keep = [], t = h.replace(/<a\b[^>]*href=["']tel:[^>]*>([\s\S]*?)<\/a>/gi, '$1').replace(new RegExp('<(b|strong)\\b[^>]*>\\s*(' + NUM + ')\\s*</\\1>', 'gi'), '$2').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, function(m){ keep.push(m); return String.fromCharCode(0xE000 + keep.length - 1); });
  if (!has(t) || isRight(t)) { if (!(o.emerg && (BIO.test(t) || t.indexOf(W.NORMAL) >= 0 || t.indexOf(W.NORMAL_S) >= 0))) return h; }
  return fix(t, o).replace(/\n/g, '<br>').replace(/[\uE000-\uF8FF]/g, function(c){ return keep[c.charCodeAt(0) - 0xE000] || ''; });
}
var BLOCK = /(<\/?(?:p|div|li|ul|ol|h[1-6]|table|tbody|tr|td|th|blockquote|img|section|header|footer)\b[^>]*>)/i;
function fixHtml(html, o){
  o = o || {}; html = String(html == null ? '' : html); if (!has(html) && !/utm_campaign=soc-|24\s?\/\s?7 emergency line/.test(html)) return html;
  /* the card of a week: each post by itself */
  return html.split(/(?=<div style="border:1px solid #dce3ee)/).map(function(part){
    var t = decode(part), lab = (/restoration \((water|fire|storm)\)/.exec(t) || [])[1] || '', job = /Job in progress|Before \/ after|Customer testimonial|Meet the team/.test(t.slice(0, 160)), sub = o.sub || (job ? lab : subjectOf(t) || lab), em = o.emerg != null ? !!o.emerg : !!sub || /· restoration\b/.test(t), net = '';
    return part.split(BLOCK).map(function(y){
      if (BLOCK.test(y)) return y;
      var n = /(Facebook|Instagram|TikTok|LinkedIn|Google Business)\s*<\/b>/.exec(y); if (n) net = n[1];
      return fixBlock(y, { emerg: em, short: /Instagram|TikTok|Google/.test(net) });
    }).join('').replace(LINK, function(m){ return fixLinks(m, sub); });
  }).join('');
}
/* a marketing card on ✅ Approvals ({ kind, status, html, text }) → the same card, or a copy with the right numbers */
var CARDS = { social_post: 1, soc_week: 1, mkt_campaign: 1, mkt_postretry: 1 };
function fixCard(it){
  if (!it || !CARDS[it.kind] || it.status !== 'waiting') return it;
  var h = typeof it.html === 'string' ? fixHtml(it.html) : it.html, t = typeof it.text === 'string' && it.text ? fixLinks(fix(it.text, { emerg: !!subjectOf(it.text) }), subjectOf(it.text)) : it.text;
  return h === it.html && t === it.text ? it : Object.assign({}, it, { html: h, text: t });
}
/* a campaign (an e-mail to customers) */
function fixCampaign(c){
  if (!c || typeof c !== 'object') return c;
  var x = Object.assign({}, c), em = !!subjectOf(decode(s(c.subject) + '\n' + s(c.body)));
  ['body', 'approvedHtml'].forEach(function(k){ if (typeof x[k] === 'string') x[k] = fixHtml(x[k], { emerg: em }); });
  return x.body === c.body && x.approvedHtml === c.approvedHtml ? c : x;
}
/* the ready-made wording lists of the page: { c: topic, f: format, t: text } */
function fixCopy(r){
  if (!r || !has(s(r.t))) return r;
  var em = /^(?:water|storm|fire)$/.test(s(r.c)) || !!subjectOf(r.t);
  var t = /headlines/i.test(s(r.f)) ? r.t.split('\n').map(function(l){ return l.split(' | ').map(function(h){ return has(h) ? fixAd(h, 30, em, true) : h; }).join(' | '); }).join('\n') : fix(r.t, { emerg: em });
  return Object.assign({}, r, { t: t });
}

return Object.assign({}, W, { has: has, noNumbers: noNumbers, without: without, isRight: isRight, fix: fix, fixLine: fixLine, fixAd: fixAd, subjectOf: subjectOf, fixLinks: fixLinks, subOf: subOf, fixVersion: fixVersion, fixPost: fixPost, openPost: openPost,
  fixHtml: fixHtml, fixCard: fixCard, fixCampaign: fixCampaign, fixCopy: fixCopy, PAGES: PAGES });
});
