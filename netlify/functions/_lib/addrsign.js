/* ============================================================================
   GrayCo — PORTAL SIGN-IN BY JOB ADDRESS (patch ESTFLOW).   netlify/functions/_lib/addrsign.js

   Owner 12/4: "customers can sign in with their address and their job will already be in there, no approval needed."
   An address alone is guessable, so the address is never enough: it must come with ONE proof —
     · the last 4 digits of a phone number on file for that job (the job's customer phone / the customer record's), or
     · a one-time code the customer asks for, sent to the phone / e-mail on file for that job (portal-access addr-code-*), or
     · the job's own link / QR code (that already opens the portal by itself — portal-access 'open').
   The address is matched loosely: the street NUMBER and the street NAME (St / Street, Ave / Avenue …, directions and the city
   ignored). On success the person sees only the jobs whose phone / e-mail on file is theirs (portal-access customerMatch) —
   no staff approval. Every try is logged (service-only gc_lead_inbox_kv "gc_portal_addr_log": time, ok / why, the street
   number + name, a fingerprint of the internet address — never the digits typed), rate limited per internet address AND per
   address typed, and the answer is the same whether or not the address is on file.
   Pure helpers here; portal-access.js does the database work.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function digits(v){ return s(v).replace(/\D/g, ''); }
function phone10(v){ if (/(?:ext(?:ension)?\.?|x|#)\s*\d{1,8}\s*$/i.test(s(v))) return ''; const d = digits(v); return d.length >= 10 ? d.slice(-10) : ''; }   /* patch LSAEXT: a number with an extension: its last 10 digits are somebody else's phone */
const SUF = { street: 1, st: 1, avenue: 1, ave: 1, av: 1, road: 1, rd: 1, drive: 1, dr: 1, lane: 1, ln: 1, court: 1, ct: 1, cove: 1, cv: 1, boulevard: 1, blvd: 1,
  place: 1, pl: 1, way: 1, circle: 1, cir: 1, parkway: 1, pkwy: 1, highway: 1, hwy: 1, trail: 1, trl: 1, terrace: 1, ter: 1, loop: 1, run: 0 };
const DIR = { n: 1, s: 1, e: 1, w: 1, north: 1, south: 1, east: 1, west: 1, ne: 1, nw: 1, se: 1, sw: 1 };
/* "12 Sample Street, Bartlett TN" → { num: '12', name: 'sample' } ; null when there is no number or no street */
function key(addr){
  const first = low(addr).split(',')[0].replace(/[#.]/g, ' ').replace(/\b(apt|unit|suite|ste)\b.*$/, '');
  const w = first.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!w.length || !/^\d{1,6}[a-z]?$/.test(w[0])) return null;
  const num = w.shift().replace(/[a-z]$/, '');
  const rest = w.filter((x, i) => !(DIR[x] && (i === 0 || i === w.length - 1)));
  while (rest.length > 1 && SUF[rest[rest.length - 1]]) rest.pop();
  const name = rest.join(' ');
  return name.length >= 2 ? { num, name, id: num + '|' + name } : null;
}
function jobsAt(projects, k){
  if (!k) return [];
  return arr(projects).filter(p => { if (p.portalOff === true) return false; const j = key(p.address || p.jobAddress); return !!j && j.id === k.id; });
}
function custOf(p, customers){ return require('./custrec.js').sure(customers, p) || {}; }
function phonesOf(p, customers){ const c = custOf(p, customers); return [p.clientPhone, p.phone, p.clientCell, c.phone, c.cell, c.mobile].map(phone10).filter(Boolean); }
function emailsOf(p, customers){ const c = custOf(p, customers); return [p.clientEmail, p.email, c.email].map(low).filter(e => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)); }
/* the phone on file whose last 4 are these (one phone — two different customers' phones ending the same → no) */
function phoneByLast4(jobs, customers, last4){
  const l4 = digits(last4); if (l4.length !== 4) return '';
  const hit = {}; jobs.forEach(p => phonesOf(p, customers).forEach(ph => { if (ph.slice(-4) === l4) hit[ph] = 1; }));
  const k = Object.keys(hit); return k.length === 1 ? k[0] : '';
}
/* where a code goes: the jobs' cell first (texted, when texting is set up), else their e-mail */
function contactOf(jobs, customers){
  const ph = {}, em = {};
  jobs.forEach(p => { phonesOf(p, customers).forEach(x => { ph[x] = 1; }); emailsOf(p, customers).forEach(x => { em[x] = 1; }); });
  const P = Object.keys(ph), E = Object.keys(em);
  return { phone: P.length === 1 ? P[0] : '', email: E.length === 1 ? E[0] : '', phones: P, emails: E };
}
function masked(k){ return k ? k.num + ' ' + k.name : '(not an address)'; }
const SAY = 'We could not sign you in with that. Check the street number and name, and the last 4 digits of the phone number we have for you — or ask for a code, or open the link / QR code on your proposal.';
module.exports = { key, jobsAt, phonesOf, emailsOf, phoneByLast4, contactOf, masked, SAY };
