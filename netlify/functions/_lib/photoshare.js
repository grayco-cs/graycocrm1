/* netlify/functions/_lib/photoshare.js — patch PHOTOSHARE (owner 12/17): job 📷 Photos → share with a sub.
   "I want to be able to share the photos and any notes visible for the sub, no prices. When we send it or share it to a sub, the text we
   share is just a link to text them. But also be able to put it in that sub's portal as we awarded them the job. We can take the job away
   whenever we want from the photos." · "The text link is for people that are bidding on it, or when we don't have a sub locked in."
   The rules every path uses (photo-share.js — the link; subportal.js my-work — the sub's portal):
     notes(p, recs, photoIds) → the notes staff may tick: the job's scope / job notes / sub notes, and the notes of the chosen photos —
                                each already cleaned (safeNote) or marked { ok:false, why } when it cannot go out at all
     safeNote(text, p)        → the text a sub / anyone with the link may read, or '' : never a price, amount, estimate, invoice, payment or
                                anything financial (a note with money words is refused whole, never half-cleaned), never an e-mail address,
                                never the customer's name (_lib/subnocust.js → the job's address), never the carrier / claim # (_lib/subsafe.js).
                                The customer's phone may stay (owner decision: subs keep the tap-to-call number).
     photoOk(r)               → a GrayCo Photos record that may be shared: this job's, not deleted, not "Hidden from subs", not a paper
                                (receipt / invoice / estimate … photos can carry prices)
     place(p)                 → "<street>, <city>" — the most of the address a link shows
     title(p)                 → "<street> · <scope>" (the job name without the customer's name / carrier)
     token() / hash(t)        → a new unguessable link code (32 chars, 192 bits) / what is stored (SHA-256; the code itself is never kept)
     live(rec, now)           → the link record is on (not turned off, not expired) */
'use strict';
const crypto = require('crypto');
const NC = () => require('./subnocust.js');
const SS = () => require('./subsafe.js');
const KEY = 'gc_photo_shares';
const DAYS = 30, MAX_DAYS = 90, MAX_PHOTOS = 200, MAX_NOTES = 12, MAX_NOTE = 1500;
const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }

/* money / financial words: a note that has one is never shared (a scope line with "$" or "price" is the estimate's, not the sub's) */
const MONEY = /\$|\bUSD\b|\b\d[\d,]*\.\d{2}\b|\b\d+(?:\.\d+)?\s*(?:k|K)\b(?=\s*(?:budget|job|contract|total)?)|\b(?:prices?|pricing|priced|costs?|costing|amounts?|totals?|subtotal|invoices?|invoiced|billing|bill(?:ed)?|estimates?|estimated|quotes?|quoted|proposals?|bids?\s*(?:amount|price|total)|contract\s*(?:amount|price|total|sum|value)|margins?|profit|markup|mark-up|overhead|paid|payments?|pay\s*app|deposits?|balance|budget|dollars?|bucks|retainage|draws?|financ\w*|loan|deductible|depreciation|acv|rcv|supplement|change\s*orders?|po\s*(?:amount|total)|per\s*(?:sq(?:uare)?|sf|lf|hour|hr)|\/\s*(?:sq|sf|lf|hr))\b/i;
const EMAIL = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/gi;
const DOC_PHOTO = /receipt|invoice|bill\b|contract|agreement|estimate|proposal|change\s*order|statement|lien|w-?9|check|payment|quote/i;

function addrOf(p){ const loc = p && p.location && typeof p.location === 'object' ? p.location.address : ''; return s(p && (p.address || p.jobAddress || p.siteAddress)) || s(loc); }
function place(p){
  const a = SS().clean(addrOf(p), p, true).split(',').map(s).filter(Boolean);
  return a.slice(0, 2).join(', ');
}
function BNC(){ return require('./bidnocust.js'); }   /* patch BIDNOCUST: LEADNAME names a job after the customer — that name counts as the customer's */
function title(p){ p = BNC().withPerson(p); try { const q = SS().job(p); const r = NC().title(q, { name: q.name }, null, null); return r.indexOf(' · ') < 0 ? (place(p) || r) : r; }   /* only the address left (the name WAS the customer) → street, city */ catch (e) { return place(p).split(',')[0] || 'Job'; } }

/* the job's customer names → the job's address (subnocust), carrier / claim # out (subsafe), e-mail addresses out, money → refused */
function safeNote(text, p){
  p = BNC().withPerson(p);
  let t = s(text).replace(/\r/g, '');
  if (!t) return '';
  if (MONEY.test(t)) return '';
  t = t.replace(EMAIL, ' ');
  [p && p.clientEmail, p && p.email, p && p.customerEmail].map(s).filter(Boolean).forEach(function(e){ t = t.split(e).join(' '); });
  try { t = SS().clean(t, p); } catch (e) {}
  try { t = NC().scrub(t, NC().list(p ? [p] : [], [])); } catch (e) {}
  try { NC().names(p || {}).forEach(function(n){ if (n.length >= 4) t = t.replace(new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), place(p).split(',')[0] || 'the job'); }); } catch (e) {}
  t = t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (MONEY.test(t)) return '';
  return t.length > MAX_NOTE ? t.slice(0, MAX_NOTE - 1) + '…' : t;
}
function why(text){ return MONEY.test(s(text)) ? 'has a price or money words — never shared' : ''; }

function photoIsDoc(r){ return DOC_PHOTO.test([r && r.tag, r && r.category, r && r.cat, r && r.kind, r && r.docType].concat(arr(r && r.labels)).map(s).join(' ')); }
function photoOk(r, pid){ return !!r && r.deleted !== true && r.source !== 'ccflag' && s(r.jobId) === s(pid) && r.hideSubs !== true && !photoIsDoc(r) && !!s(r.ref || r.annotatedRef); }
function okId(id){ return /^[A-Za-z0-9_.:-]{1,80}$/.test(s(id)); }

/* the notes staff may tick for this job + these photos */
function notes(p, recs, photoIds){
  const out = [], pid = s(p && p.id), want = {}; arr(photoIds).forEach(function(i){ want[s(i)] = 1; });
  const add = function(id, label, text){ const raw = s(text); if (!raw) return; const ok = safeNote(raw, p); out.push(ok ? { id: id, label: label, text: ok, ok: true } : { id: id, label: label, text: '', ok: false, why: why(raw) || 'nothing left to share' }); };
  if (p) {
    add('scope', 'Job scope', s(p.scope).slice(0, 4000));
    add('subnotes', 'Notes for subs', typeof p.subNotes === 'string' ? p.subNotes : s(p.notesForSubs));
    add('notes', 'Job notes', typeof p.notes === 'string' ? p.notes : '');
    add('desc', 'Job description', typeof p.description === 'string' ? p.description : '');
  }
  arr(recs).forEach(function(r){
    if (!r || !want[s(r.id)] || !photoOk(r, pid) || !s(r.note)) return;
    add('ph:' + s(r.id), 'Photo note' + (s(r.tag) ? ' (' + s(r.tag) + ')' : ''), r.note);
  });
  return out;
}

function token(){ return crypto.randomBytes(24).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function hash(t){ return crypto.createHash('sha256').update('gc-photoshare|' + s(t)).digest('hex'); }
function live(rec, now){ now = now || Date.now(); return !!rec && !s(rec.offAt) && !rec.deleted && Date.parse(s(rec.expiresAt)) > now; }
function state(rec, now){ return !rec ? 'gone' : s(rec.offAt) ? 'off' : live(rec, now) ? 'on' : 'expired'; }
/* what staff see of a link record (never the stored hash) */
function view(rec, now){ return { id: s(rec.id), jobId: s(rec.jobId), createdAt: s(rec.createdAt), createdBy: s(rec.createdBy), expiresAt: s(rec.expiresAt), offAt: s(rec.offAt), offBy: s(rec.offBy),
  photos: arr(rec.photoIds).length, notes: arr(rec.notes).length, state: state(rec, now) }; }

module.exports = { KEY, DAYS, MAX_DAYS, MAX_PHOTOS, MAX_NOTES, TOKEN_RE, MONEY, safeNote, why, notes, photoOk, photoIsDoc, okId, place, title, token, hash, live, state, view, addrOf };
