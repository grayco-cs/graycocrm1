/* netlify/functions/_lib/doorguard.js — patch DOORGUARD: one place for the checks every door of the CRM, the portals and the bid site shares.
     may(who, data)            what a signed-in staff member may do on the server, by ROLE (never a name): { off, office, price, sub, pm }
     code(v) · page(html)      a page a function answers with: the code from the link is checked for its shape, put in the page's script safely, and
                               the page gets its own strict content policy (one script, by its nonce; nothing from anywhere else)
     clean(v) · cleanBody(b)   words typed by people outside GrayCo: a tag, an "on…=" or a "javascript:" in them can do nothing in any screen
     fetchOut(url, o)          opening a web address somebody pasted: https / http on the open internet only, every redirect checked again
     staffDomain(email)        the company's own e-mail domain: made in Team access only
     note(kind, who, what)     one line in ⚙ Admin → 🛡 Security (who, what, when; no amounts, no codes, no links)
   The page has the same clean() rule word for word (tools/patch_DOORGUARD.py). */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── who may do what ── */
function row(who, data){ const em = low(who && who.email); return arr(data && data.users).filter(function(u){ return u && em && low(u.email) === em; }); }
const PROFILES = { pm: 'Project Manager', apm: 'Assistant Project Manager', super: 'Superintendent', estimator: 'Estimator', insurance: 'Insurance', mitigation: 'Mitigation Manager', office: 'Office' };
function may(who, data){
  const NM = require('./nomoney.js'), no = { off: true, office: false, price: false, sub: false, pm: false };
  if (!who || who.ok === false || NM.switchedOff(who, data)) return no;
  let admin = who.admin === true; try { admin = admin || require('./staff-role.js').isAdmin(who); } catch (e) {}
  /* no role in the people list: the profile an admin picked in Team access says what the person does */
  const mine = row(who, data).filter(function(u){ return u.active !== false; }).map(function(u){ return s(u.role || u.title); }).filter(Boolean), pf = low(who.profile);
  const roles = [s(who.role)].concat(mine.length ? mine : [PROFILES[pf] || '']).filter(Boolean);
  let R = null; try { R = require('./roles.js'); } catch (e) {}
  const txt = roles.map(function(r){ try { return R ? R.gateText(r, data) : r; } catch (e) { return r; } });
  const office = admin || who.office === true || pf === 'office' || (txt.some(function(r){ return /^(office|office manager|office admin|bookkeeper|accounting|accountant)\b/i.test(r); }) && !txt.some(function(r){ return /marketing/i.test(r); }));
  /* a position that works with prices, in any spelling the CRM has used ("Mitigation", "P.M."): the page's own list of those (nomoney.js moneyRole) */
  const priced = function(l){ return l.length > 0 && l.every(function(r){ return NM.moneyRole(r) && !/canvasser/i.test(r); }); };
  const price = office || NM.seesPrices(who, data) || (!NM.noMoney(who, data) && pf !== 'marketing' && priced(mine.length ? txt.slice(-mine.length) : [PROFILES[pf] || ''].filter(Boolean)));
  /* a superintendent and an Assistant PM work with the subs of their jobs (their bids and signed papers), never with the customer's money */
  const sub = price || txt.some(function(r){ return NM.isApm(r) || NM.isSuper(r); });
  return { off: false, admin: admin, office: office, price: price, sub: sub, pm: txt.some(function(r){ return !NM.isApm(r) && !NM.isSuper(r) && NM.postAll(r); }) };
}
/* the same, for a caller that did not read the profile: it is looked up only for somebody without a role in the people list */
async function mayOf(who, data){
  if (who && who.ok !== false && who.profile === undefined && !row(who, data).some(function(u){ return u.active !== false && s(u.role || u.title); })) { try { const r = await require('./office-access.js').staffRow(who.email); if (r) who = Object.assign({}, who, { profile: s(r.profile) }); } catch (e) {} }
  return may(who, data);
}
const REFUSE = 'That is for the office, the estimators and the project managers. Ask your PM.';

/* ── pages a function answers with ── */
function code(v){ v = s(v); return /^[A-Za-z0-9_-]{30,80}$/.test(v) ? v : ''; }
function inScript(v){ return JSON.stringify(v === undefined ? null : v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }
function page(html, status){
  const nonce = crypto.randomBytes(16).toString('base64');
  return { statusCode: status || 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" },
    body: String(html).replace(/<script>/, '<script nonce="' + nonce + '">') };
}
function deadPage(){ return page('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>GrayCo</title></head><body style="margin:0;background:#F6F3EC;font-family:system-ui,Arial,sans-serif;color:#14202E"><main style="max-width:520px;margin:0 auto;padding:28px 16px"><h1 style="font-size:22px">This link is not active</h1><p>Open the newest link we e-mailed you, or sign in and tap "Resend link".</p></main></body></html>', 404); }

/* ══ the shared rule: index.html has these lines word for word ══ */
function clean(v){
  v = String(v).replace(/<(?=[a-z!\/?])(?![a-z0-9._%+-]+@[a-z0-9.-]+>)/gi, '\u2039'); return soft(v, 1);
}
/* the code only: an "on…=" in a tag, a "javascript:", and a quote that ends a button's text and goes on with a command. A measurement (12'); a quoted
   'word'); a style's url('a.png'); and words such as only, onsite, once stay letter for letter. */
var WS = '(?:\\s|\\\\+[ntrf])*', ONW = '(?:^|[^?&\\w-]|\\\\[ntrf])on(?!(?:ly|ce|to|es?|line|set|site|going|wards?|board|ions?|yx|shore|stage|us|sale|hand|call|demand|street|screen|top)\\b)[a-z]{3,24}' + WS + '=';
var ON = new RegExp(ONW, 'i'), ONG = new RegExp('(' + ONW.slice(0, -1) + ')=', 'gi'), JSW = 'javascript'.replace(/[a-z](?=[a-z])/g, '$&' + WS) + WS, JS = new RegExp(JSW + ':', 'i'), JSG = new RegExp('(' + JSW + '):', 'gi');
/* signs written as a code (&#39; &lpar;): a button's command reads them as the sign itself */
var SGN = { colon: ':', tab: '\t', newline: '\n', apos: "'", lpar: '(', rpar: ')', grave: '`', lsqb: '[', lbrack: '[', rsqb: ']', rbrack: ']', lcub: '{', lbrace: '{', rcub: '}', rbrace: '}', equals: '=', plus: '+', sol: '/', semi: ';', comma: ',', ast: '*', midast: '*', period: '.', excl: '!', verbar: '|', vert: '|', quest: '?', percnt: '%', lowbar: '_', dollar: '$' }, SN = Object.keys(SGN).join('|');
var ENT = new RegExp('&(?:#0*(?:9|10|13|39|4\\d|58|59|6[15-9]|[789]\\d|1[01]\\d|12[0-5])(?!\\d)|#x0*(?:9|a|d|2[789a-f]|3[abd]|[4-7][0-9a-f])(?![0-9a-f])|(?:' + SN + ');)', 'i'), ENTG = new RegExp('&(?:#(x?)([0-9a-f]{1,8});?|(' + SN + ');)', 'gi');
function read(v){ return v.replace(ENTG, function(m, x, n, w){ if (w) return /^(tab|newline)$/i.test(w) ? '' : SGN[w.toLowerCase()]; var c = parseInt(n, x ? 16 : 10); return c < 32 ? '' : c < 128 ? String.fromCharCode(c) : ' '; }); }
/* 0 = nothing hidden in such codes, 1 = an address that runs, 2 = the end of a button's text */
function hid(v){ if (!ENT.test(v)) return 0; var d = read(v); return JS.test(d) ? 1 : brk(d, 0) >= 0 && brk(d, 0) !== brk(v, 0) ? 2 : 0; }
/* where a quote ends the text and a command follows that also ends itself: the place of the quote, or -1 */
var QT = /'(?:\s|\\+[ntr])*(?:[)\]}][\s)\]}]*;|[)\]}]*(?:[-+*\/|&?^%,:<>=]+|in(?:stanceof)?\b)[\s(!~]*(?:[\w$.\[\],]+[\s)]*(?:\((?!e?s\))|`|=(?!=))|[\w$.]*(?:\[[^\[\]]{0,99}\])+[\s)]*\()|\/\*)/g, DO = /`|=|[\w$\])]\s*\(/g, END = /(?:^|[^:])\/\/|\/\*|<!--/g, ENDQ = /[)`;}\]]\s*"/g;
function lastAt(re, v){ var m, i = -1; re.lastIndex = 0; while ((m = re.exec(v))) i = re.lastIndex; return i; }
function brk(v, from){
  var m, w = null, till = -1, tillq = -1; QT.lastIndex = from || 0;
  while ((m = QT.exec(v))) {
    var i = m.index; QT.lastIndex = i + 1;
    if (w === null) { w = v.replace(/\b(?:url|format|local)\(\s*'[^'()`]*'\s*\)/gi, function(x){ return x.replace(/[^]/g, 'x'); }); var q = w.lastIndexOf("'"), t = /(?:[(\[{,;+\-*\/=|&?:!~<>^%]|\bin(?:stanceof)?)\s*$/.test(w.slice(Math.max(0, q - 40), q)) ? q : -1; var go = lastAt(DO, w); till = Math.min(go, Math.max(lastAt(END, w), t)); tillq = Math.min(go, lastAt(ENDQ, w)); }
    if (i >= till && i >= tillq) return -1; if (w.charAt(i) === "'" && (i < till || /^'(?:\s|\\+[ntr])*[)\]}]/.test(m[0]))) return i;
  }
  return -1;
}
/* q: 1 = quotes too, 2 = quotes, but not the ones written as a code (the words of an e-mail page), 0 = leave the quotes */
function soft(v, q){
  v = v.replace(/<(?=\/?(?:script|iframe|object|embed)\b)/gi, '\u2039').replace(ONG, '$1\uA78A').replace(JSG, '$1\uA789'); var h = hid(v);
  if (h > 1 && q === 1) { v = v.replace(/&(?:#0*39(?!\d);?|#x0*27(?![0-9a-f]);?|apos;)/gi, '\u2019'); h = hid(v); if (h > 1) v = v.replace(ENTG, function(m){ return '\uFF06' + m.slice(1); }); }
  if (h === 1) v = v.replace(/&/g, '\uFF06');
  if (q) for (var i = brk(v, 0), n = 0; i >= 0 && n < 500; i = brk(v, i + 1), n++) v = v.slice(0, i) + '\u2019' + v.slice(i + 1);
  return v;
}
/* ══ end of the shared rule ══ */
const KEEP = /pass|^pw|pw$|^html$/i, LINK = /url$|^link$|^href$|^website$/i;
const NAMES = /^(name|firstName|lastName|company|companyName|dbaName|contact|contactName|contactTitle|customer|customerName|client|clientName|address|businessAddress|businessCity|street|city|title|subject|vendor|vendorName|trade|fileName|filename|role|yearsInBusiness|serviceArea)$/;
/* a picture or a file sent as text (nothing but its letters); a text that only starts like one is a text */
function isData(v){ return /^data:/i.test(v) && /^data:[\w.+\/-]*(;[\w.+=-]+)*,/i.test(v.slice(0, 200)) && !/[\s<>"'`]/.test(v); }
/* the usual page tags of a pasted text go first, so its words read as before */
function tags(v){ return v.replace(/<\/?(?:a|b|i|u|p|s|br|div|em|h[1-6]|hr|img|li|ol|ul|small|span|strong|style|svg|table|tbody|td|th|tr|font|script|iframe|video|audio|object|embed|link|meta|form|input|button)\b[^<>]*>/gi, ''); }
/* only = 'names': just the short fields (a signed-in caller's long texts stay as they typed them) */
function cleanBody(b, only, depth){
  depth = depth || 0; let hit = 0;
  if (!b || typeof b !== 'object' || depth > 40) return 0;
  Object.keys(b).forEach(function(k){
    const v = b[k];
    if (typeof v === 'string') { if (!v || (!Array.isArray(b) && KEEP.test(k)) || (!LINK.test(k) && isData(v))) return; if (LINK.test(k) && /^[\s\u0000-\u001f]*((java|vb)script[\s\u0000-\u001f]*:|data:(text|image\/svg|application\/(x|j)))/i.test(v)) { b[k] = ''; hit++; return; } if (only === 'names' && !NAMES.test(k)) return; const c = clean(tags(v)); if (c !== v) { b[k] = c; hit++; } }
    else if (v && typeof v === 'object') hit += cleanBody(v, only, depth + 1);
  });
  return hit;
}

/* ── a web address somebody pasted ── */
const net = require('net');
function innerIp(ip){
  ip = low(ip).replace(/^\[|\]$/g, ''); const m = /^::ffff:(?:([0-9.]+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(ip);
  if (m) ip = m[1] || [parseInt(m[2], 16) >> 8, parseInt(m[2], 16) & 255, parseInt(m[3], 16) >> 8, parseInt(m[3], 16) & 255].join('.');
  if (net.isIPv4(ip)) { const p = ip.split('.').map(Number); return p[0] === 0 || p[0] === 10 || p[0] === 127 || (p[0] === 100 && p[1] > 63 && p[1] < 128) || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] > 15 && p[1] < 32) || (p[0] === 192 && (p[1] === 168 || (p[1] === 0 && p[2] === 0))) || (p[0] === 198 && (p[1] === 18 || p[1] === 19)) || p[0] > 223; }
  if (net.isIPv6(ip)) return ip === '::' || ip === '::1' || /^f[cd]|^fe[89ab]|^ff|^64:ff9b|^2002:/.test(ip);
  return false;
}
const D = { lookup: function(h){ return require('dns').promises.lookup(h, { all: true }); } };   /* tests swap it */
async function openAddress(u){
  let x; try { x = new URL(s(u)); } catch (e) { return ''; }
  const h = low(x.hostname).replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !/^(80|443)$/.test(x.port))) return '';
  if (net.isIP(h) ? innerIp(h) : (!/\./.test(h) || /(^|\.)(localhost|local|internal|intranet|lan|home|arpa)$/.test(h))) return '';
  if (!net.isIP(h)) { let l = null; try { l = await D.lookup(h); } catch (e) { return x.href; }   /* a name nobody knows: the fetch itself fails */ if (arr(l).some(function(a){ return innerIp(a && a.address); })) return ''; }
  return x.href;
}
const CLOSED = 'That address cannot be opened here. Paste the public web page of the bid.';
async function fetchOut(u, o){
  o = Object.assign({}, o); let at = s(u);
  for (let i = 0; i < 6; i++) {
    const ok = await openAddress(at); if (!ok) { const e = new Error(CLOSED); e.closed = true; throw e; }
    const r = await fetch(ok, Object.assign({}, o, { redirect: 'manual' })), to = r.status > 299 && r.status < 400 && r.headers && r.headers.get('location');
    if (!to) return r;
    at = new URL(to, ok).href; if (r.status === 303) { delete o.body; o.method = 'GET'; }
  }
  throw new Error('Too many redirects.');
}

function staffDomain(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/.test(low(e)); }
/* one line in 🛡 Security; never stops the work it notes */
async function note(kind, who, what, sev){
  try { const by = s(who && (who.name || who.email)) || 'someone'; await require('./mailguard.js').incident('door-' + kind, low(who && who.email) + '|' + s(what).slice(0, 40), by.slice(0, 60) + ' ' + s(what).slice(0, 130), sev || 'info'); } catch (e) {}
}
/* an uploaded file that we hand on from our own address: only a picture, a video, a sound or a PDF, never a page, and it can run nothing.  null = refuse */
const MEDIA = /^(image\/(jpeg|png|webp|gif|heic|heif|avif|bmp|tiff)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/;
function fileHeaders(type, more){
  const ct = String(type || '').split(';')[0].trim().toLowerCase(); if (!MEDIA.test(ct)) return null;
  const h = { 'Content-Type': ct, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }; if (ct !== 'application/pdf') h['Content-Security-Policy'] = "default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'; sandbox";
  return Object.assign(h, more || {});
}
module.exports = { fileHeaders: fileHeaders, may: may, mayOf: mayOf, REFUSE: REFUSE, code: code, inScript: inScript, page: page, deadPage: deadPage, clean: clean, cleanBody: cleanBody, innerIp: innerIp, openAddress: openAddress, fetchOut: fetchOut, CLOSED: CLOSED, staffDomain: staffDomain, note: note, D: D };
