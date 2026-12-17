/* GrayCo — patch SUBNOCUST (owner 12/17): subs see a job by its ADDRESS and their scope / trade ("123 Sample St · Roof & Kitchen"), never the
   customer's name — on the home, the job page, the schedule and the papers to sign. netlify/functions/_lib/subnocust.js
     title(p, view, row, sub) → "<address> · <scope>" (the job name with the customer's name taken out, else the sub's trade)
     list(projects, keep)     → [{ re, addr }] for the jobs the sub can open (the customer's full name and last name, 4+ letters); keep = names
                                never touched (GrayCo staff, the sub's own company / contact: "Sample PM" stays when the customer is "Pat Sample")
     scrub(out, list)         → the same answer with every such name replaced by that job's address (links / file refs untouched; e-mail
                                addresses, mailto: / tel: values and e-mail / phone fields never rewritten — r267b) */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function addrOf(p){ const loc = p && p.location && typeof p.location === 'object' ? p.location.address : ''; return s(p && (p.address || p.jobAddress || p.siteAddress)) || s(loc); }
function shortAddr(a){ return s(a).split(',')[0] || s(a); }
function names(p){
  const out = [];
  [p.client, p.clientName, p.customerName, typeof p.customer === 'string' ? p.customer : (p.customer && p.customer.name), p.homeowner, p.owner && typeof p.owner === 'string' ? p.owner : ''].forEach(function(n){
    n = s(n).replace(/\s+/g, ' '); if (n.length < 3) return;
    out.push(n);
    const w = n.split(' ').filter(function(x){ return /^[A-Za-z'’-]{4,}$/.test(x) && !/^(family|residence|house|home|llc|inc|corp|company|trust|the|and)$/i.test(x); });
    if (n.indexOf(' ') > 0 && w.length) out.push(w[w.length - 1]);   /* the last name ("Pat Quillon" → "Quillon", "Smith Family LLC" → "Smith"), 4+ letters */
  });
  return out.filter(function(n, i, a){ return a.indexOf(n) === i; });
}
function reOf(p, which){ const n = names(p).filter(function(x){ return !which || (which === 'full') === (x.indexOf(' ') > 0); }); return n.length ? new RegExp('\\b(' + n.sort(function(a, b){ return b.length - a.length; }).map(esc).join('|') + ')(?:\'s|’s)?\\b', 'gi') : null; }
function strip(text, p){
  const re = reOf(p); let t = s(text);
  if (re) t = t.replace(re, ' ');
  return t.replace(/\b(family|residence|res\.?|household|home)\b/gi, ' ').replace(/\s*[—–\-:|,·]+\s*(?=[—–\-:|,·]|$)/g, ' ').replace(/^[\s—–\-:|,·]+|[\s—–\-:|,·]+$/g, '').replace(/\s+/g, ' ').trim();
}
function title(p, view, row, sub){
  const a = shortAddr(addrOf(p)) || 'Job';
  let scope = view && view.selfAdded ? '' : strip(s(view && view.name) || s(p.name), p);   /* a self-added sub: the address and their trade only */
  const aLow = a.toLowerCase();
  if (scope.toLowerCase().indexOf(aLow) > -1) scope = s(scope.replace(new RegExp(esc(a), 'i'), '')).replace(/^[\s—–\-:|,·]+|[\s—–\-:|,·]+$/g, '');
  if (scope.length < 3 || /^\d/.test(scope)) scope = s(row && (row.trade || row.scopeTitle)) || s(sub && (sub.trade || sub.cat));
  return scope ? a + ' · ' + scope : a;
}
function list(projects, keep){
  const P = Array.isArray(projects) ? projects : [], full = {};
  P.forEach(function(p){ names(p).forEach(function(n){ if (n.indexOf(' ') > 0) full[n.toLowerCase()] = 1; }); });
  const one = function(which){ return P.map(function(p){ const re = reOf(p, which); return re ? { re: re, addr: shortAddr(addrOf(p)) || 'the job' } : null; }).filter(Boolean); };
  const L = one('full').concat(one('last'));   /* every full name first ("Lee Demo"), then last names alone ("Demo") */
  L.keep = (Array.isArray(keep) ? keep : []).concat(L.map(function(x){ return x.addr; }))   /* every job's address stays whole ("123 Demo St" when another customer is "Lee Demo") */.map(function(k){ return s(k).replace(/\s+/g, ' '); }).filter(function(k, i, a){ return k.length >= 3 && !full[k.toLowerCase()] && a.indexOf(k) === i; }).sort(function(a, b){ return b.length - a.length; });
  return L;
}
const SKIP = { url: 1, ref: 1, href: 1, maps: 1, thumb: 1, thumbRef: 1, f: 1, data: 1, hash: 1, token: 1 };
const CONTACT_KEY = /email|mail|phone|tel/i;   /* r267b: contact fields (a PM's e-mail, a phone) are never rewritten */
function scrubStr(v, L){
  if (!v || /^(https?:|data:|blob:|mailto:|tel:|sms:)/i.test(v)) return v;
  let t = v; const held = [];
  const hold = function(k){ let i = held.indexOf(k); if (i < 0) { i = held.length; held.push(k); } return '\u0002' + i + '\u0003'; };
  t = t.replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g, function(m){ return hold(m); });   /* r267b: an e-mail address stays whole ("pm.sample@…" when the customer is "Pat Sample") */
  (L.keep || []).forEach(function(k){ if (t.indexOf(k) > -1) t = t.split(k).join(hold(k)); });   /* staff / the sub's own names / every job address stay as they are */
  L.forEach(function(x){ t = t.replace(x.re, function(){ return hold(x.addr); }); x.re.lastIndex = 0; });   /* a name → that job's address (never touched again) */
  if (held.length) t = t.replace(/\u0002(\d+)\u0003/g, function(m, i){ return held[+i]; });
  return t;
}
function scrub(out, L, depth){
  if (!L || !L.length) return out;
  depth = depth || 0; if (depth > 12) return out;
  if (typeof out === 'string') return scrubStr(out, L);
  if (Array.isArray(out)) return out.map(function(x){ return scrub(x, L, depth + 1); });
  if (out && typeof out === 'object') { const o = {}; Object.keys(out).forEach(function(k){ o[k] = (SKIP[k] || CONTACT_KEY.test(k)) ? out[k] : scrub(out[k], L, depth + 1); }); return o; }
  return out;
}
module.exports = { title, list, scrub, names, strip };
