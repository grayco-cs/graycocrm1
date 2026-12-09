/* ============================================================================
   GrayCo — PERMIT-OFFICE E-MAIL ONTO THE JOB (patch PERMITMAIL).   netlify/functions/_lib/permitmail.js

   Owner: permit and inspection e-mails from the county / city permit office should post themselves to the right job's
   permits. They go to one person (the one who pulled the permit), so an org-wide Google content-compliance rule ALSO
   delivers them to permitmail@in.grayco-cs.com (the same Resend receiving domain and webhook as bids@ / leads@ / orders@ —
   bid-inbox.js hands them here; the MSCCE reply address permits@in is read the same way). Forwarding one there by hand works too; a copy that reaches leads@ / bids@ or the
   e-mail history (mail@in) is read the same way, and the same notice twice is kept once.

   1. parse(mail): is it a permit-office notice (by the subject's and the body's words — not by one sender: Shelby County,
      Memphis, Arlington, Bartlett, Collierville, Germantown, DeSoto … all word it differently)? Inspection result /
      status, permit issued / approved, plan review comments, permit expiring. Read: permit #, permit type, address,
      inspection date, inspection type, result (Passed / Failed / Partial / Cancelled / Scheduled / Not ready), comments,
      the inspector, the office.
   2. match(n, data, prior): the job — FIRST a permit number already on a job (its 🏛 Permits rows, or an earlier notice
      put on it); ELSE the job's address (house number + street name, words like VALLEY / VLY made the same; the ZIP must
      agree when both have one). Exactly one job, or no match: never a guess. An address match keeps the permit # with
      the notice, so the next notice for that permit matches by number (and the CRM saves it on the job's 🏛 Permits).
   3. gc_kv "gc_permit_notices" (newest last, the last 1500): one record per notice — the same permit # + inspection
      type + date + result is one notice. No job: status 'unmatched' → the office's To-Do "🏛 Permit notices to put on a
      job" with a job picker (index.html patch PERMITMAIL → portal-extra.js permit-assign).
   4. A FAILED (or partial) inspection on a job: a To-Do in gc_office_tasks for the job's PM (by assignment — the job's
      PM; the office when the job has none), high priority: "Re-inspection needed: <type> failed — <comments>". In-app
      only: no e-mail, no text, no push from here. A PASSED one is only logged (the CRM ticks the matching scheduled
      inspection on the job's 📋 Inspections).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_permit_notices', KEEP = 1500;
function inboxes(){ return (s(process.env.PERMIT_MAIL_TO) || 'permitmail@in.grayco-cs.com').split(',').map(low).filter(Boolean); }
const INBOX = inboxes()[0];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function one(v){ return s(v).replace(/\s+/g, ' '); }
function P(){ return require('../portal.js')._core; }

/* ── the words ── */
const KIND_RX = [
  ['inspection', /\binspections?\b[^.\n]{0,80}\b(status|result|results|update|passed|failed|approved|disapproved|cancel+ed|scheduled|complete[d]?|partial)\b|\b(status|result)s?\b[^.\n]{0,40}\binspection\b|\binspection result information\b/i],
  ['review', /\bplan(s)? review\b|\breview comments?\b|\bcorrections? (are )?required\b|\bplans? (have been |were )?(reviewed|returned)\b|\bresubmi(t|ttal)\b/i],
  ['expiring', /\b(will expire|about to expire|is expiring|expiring|expiration (notice|date|warning)|has expired|permit expired)\b/i],
  ['issued', /\bpermit\b[^.\n]{0,60}\b(has been |was |is )?(issued|approved|ready (to|for) (be )?issu\w*)\b|\bapproved for issuance\b|\bpermit issuance\b/i]
];
const NOT_NOTICE = /\binvitation to bid\b|\bbid (invite|invitation|due|opening)\b|\brequest for (proposals?|quotes?|qualifications)\b|\b(rfp|rfq|itb)\b|\bpublic records?\b|\brecords request\b|\bpermit (list|report|data)\b|\blist of (issued )?permits\b|\bunsubscribe from (our )?newsletter\b/i;
const PERMIT_WORD = /\b(permit|record|application|case)\b/i;
/* the permit # — a token with at least three digits after "Permit" / "Record" / "Permit #" / "numbered" */
const NUM_TOK = '([A-Z0-9](?:[A-Z0-9]|[-/.](?=[A-Z0-9])){3,30})';
const NUM_RXS = [
  new RegExp('\\b(?:permit|record|application|case)\\s*(?:number|no\\.?|num\\.?|#|id)\\s*(?:is\\s*)?[:#]?\\s*' + NUM_TOK, 'i'),
  new RegExp('\\bnumbered\\s*[:#]?\\s*' + NUM_TOK, 'i'),
  new RegExp('\\bpermit\\s*[:#]\\s*' + NUM_TOK, 'i'),
  new RegExp('\\b(?:permit|record)\\s+' + NUM_TOK, 'i')
];
/* a permit-number-looking token anywhere (RES-ADD-26-000482, BLD2026-01234, B26-00123) when no "Permit #" words lead to it */
const NUM_LOOSE = /\b([A-Z]{1,6}(?:-[A-Z]{1,6})*-?\d{2,4}-\d{3,8}(?:-[A-Z0-9]{1,6})?)\b/;
function goodNum(t){ t = s(t).replace(/[.,;:)]+$/, ''); return (t.match(/\d/g) || []).length >= 3 && !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(t) && !/^\d{5}$/.test(t) ? t.toUpperCase() : ''; }
function permitNorm(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

/* labelled fields: "Date: … Type: … Result: … Comments: …" on one line or many */
const LABELS = ['inspection result information', 'inspection information', 'inspection date', 'scheduled date', 'result date', 'date inspected', 'date', 'inspection type', 'type of inspection', 'inspection', 'type',
  'inspection result', 'inspection status', 'result', 'status', 'outcome', 'comments', 'comment', 'notes', 'remarks', 'inspector comments', 'inspector name', 'inspected by', 'inspector',
  'permit number', 'permit no', 'permit #', 'permit type', 'record number', 'record type', 'record #', 'address', 'site address', 'project address', 'job address', 'property address', 'location', 'parcel', 'expiration date', 'expires', 'issued date', 'issue date', 'description', 'work description'];
const LABEL_RX = new RegExp('(?:^|[\\s.;,])(' + LABELS.slice().sort(function(a, b){ return b.length - a.length; }).map(function(l){ return l.replace(/[#.]/g, function(c){ return '\\' + c; }).replace(/ /g, '\\s+'); }).join('|') + ')\\s*:', 'gi');
function fields(text){
  const out = {}, hits = [];
  let m; LABEL_RX.lastIndex = 0;
  while ((m = LABEL_RX.exec(text))) hits.push({ k: low(m[1]).replace(/\s+/g, ' '), at: m.index + m[0].length, start: m.index + (m[0].length - m[0].replace(/^[\s.;,]/, '').length) });
  hits.forEach(function(h, i){
    const end = i + 1 < hits.length ? hits[i + 1].start : Math.min(text.length, h.at + 600);
    let v = text.slice(h.at, end).split(/\n\s*\n/)[0];
    if (h.k !== 'comments' && h.k !== 'comment' && h.k !== 'notes' && h.k !== 'remarks' && h.k !== 'inspector comments' && h.k !== 'description' && h.k !== 'work description') v = v.split('\n')[0];
    v = one(v).replace(/^[-–:]+\s*/, '');
    if (v && !(h.k in out)) out[h.k] = v;
  });
  return out;
}
function pick(F, keys){ for (const k of keys) if (s(F[k])) return s(F[k]); return ''; }

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function ymd(y, m, d){ y = +y; if (y < 100) y += 2000; m = +m; d = +d; if (!(y > 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
function dateOf(v){
  v = s(v); let m;
  if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) return ymd(m[1], m[2], m[3]);
  if ((m = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/.exec(v))) return ymd(m[3], m[1], m[2]);
  if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(v))) return ymd(m[3], MONTHS[low(m[1]).slice(0, 3)], m[2]);
  return '';
}
function resultOf(v){
  const t = low(v);
  if (!t) return '';
  if (/partial/.test(t)) return 'Partial';
  if (/\b(fail(ed|ure)?|disapprov\w*|not approved|reject\w*|correction notice|corrections? required|denied)\b/.test(t)) return 'Failed';
  if (/\bcancel+(ed|led)?\b/.test(t)) return 'Cancelled';
  if (/\b(not ready|no access|no show|re-?schedul\w*)\b/.test(t)) return 'Not ready';
  if (/\b(pass(ed)?|approved|complete[d]?|ok)\b/.test(t)) return 'Passed';
  if (/\b(scheduled|requested|pending)\b/.test(t)) return 'Scheduled';
  return '';
}
/* "006 Building - Framing" → "006 Building – Framing" */
function typeText(v){ return clip(one(v).replace(/\s+-\s+/g, ' – ').replace(/[.;,]+$/, ''), 90); }
function sentences(v){ return one(v).replace(/\s*[.;]\s*(?=\S)/g, '; ').replace(/[.;\s]+$/, ''); }

/* the address: a labelled one, else "for / at <number> <street …> <ZIP>" */
const ST = { TN: 1, MS: 1, AR: 1, AL: 1, KY: 1, MO: 1, GA: 1 };
function addressOf(F, text, num){
  let a = pick(F, ['site address', 'project address', 'job address', 'property address', 'address', 'location']);
  if (a && !/\d/.test(a)) a = '';
  if (!a) {
    const after = num ? text.slice(Math.max(0, text.toUpperCase().indexOf(num)) + num.length) : text;
    const m = /\b(?:for|at|located at|address(?:ed)?)\s+(\d{1,6}[A-Z]?\s+[A-Za-z0-9 .,#'&-]{3,80}?(?:,?\s*[A-Z]{2})?,?\s*\d{5}(?:-\d{4})?)\b/.exec(after) || /\b(\d{1,6}[A-Z]?\s+[A-Za-z0-9 .,#'&-]{3,80}?(?:,?\s*[A-Z]{2})?,?\s*\d{5}(?:-\d{4})?)\b/.exec(after);
    a = m ? m[1] : '';
  }
  return clip(one(a).replace(/[.;]+$/, ''), 160);
}
function officeOf(mail, text){
  const m = /\b((?:City|Town) of [A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)?|(?:Memphis(?: and| &)? )?Shelby County(?: Code Enforcement)?|DeSoto County|[A-Z][a-z]+ County)\b/.exec(text);
  if (m) return clip(m[1].replace(/\s+(Development|Code|Department|Building|Planning|Inspections?)$/, ''), 80);
  const d = /@([a-z0-9.-]+)$/i.exec(s(mail && mail.from && mail.from.email));
  return d ? d[1].toLowerCase() : '';
}

function expDate(text){ const rx = /\b(?:expire[sd]?|expiring|expiration(?: date)?)\s+(?:on\s+)?([^\n]{6,40})/gi; let m; while ((m = rx.exec(text))) { const d = dateOf(m[1]); if (d) return d; } return ''; }
/* ── 1. parse ── */
function parse(mail){
  if (!mail) return null;
  const subj = one(mail.subject), body = s(mail.text).replace(/\r/g, '').slice(0, 20000);
  const text = subj + '\n' + body;
  if (NOT_NOTICE.test(text) || !PERMIT_WORD.test(text)) return null;
  let kind = '';
  for (const k of KIND_RX) { if (k[1].test(subj)) { kind = k[0]; break; } }
  if (!kind) for (const k of KIND_RX) { if (k[1].test(body.slice(0, 4000))) { kind = k[0]; break; } }
  if (!kind) return null;
  const F = fields(body);
  let num = goodNum(pick(F, ['permit number', 'permit no', 'permit #', 'record number', 'record #']));
  if (!num) for (const rx of NUM_RXS) { const m = rx.exec(subj) || rx.exec(body); if (m && (num = goodNum(m[1]))) break; }
  if (!num) { const m = NUM_LOOSE.exec(subj) || NUM_LOOSE.exec(body.slice(0, 4000)); if (m) num = goodNum(m[1]); }
  const addr = addressOf(F, text, num);
  if (!num) return null;                                                  /* a permit office always names the permit (a homeowner asking about one does not) */
  let ptype = pick(F, ['permit type', 'record type']);
  if (!ptype) { const m = /\byour\s+([A-Za-z][A-Za-z /&-]{2,60}?)\s+permit\b/i.exec(text) || /\b([A-Z][A-Za-z /&-]{2,60}?)\s+permit\s+(?:numbered|number|no\.?|#)/.exec(text); if (m) ptype = m[1]; }
  ptype = clip(one(ptype).replace(/^(the|a|an)\s+/i, ''), 80);
  const resRaw = pick(F, ['inspection result', 'result', 'inspection status', 'outcome', 'status']);
  let result = resultOf(resRaw);
  if (!result && kind === 'inspection') result = resultOf((/\b(passed|failed|partial(?:ly)? (?:passed|approved)|disapproved|cancel+ed|not ready|approved|scheduled)\b/i.exec(subj + ' ' + body.slice(0, 1500)) || [])[1]);
  const n = {
    kind: kind,
    permitNo: num, permitType: ptype, address: addr,
    date: dateOf(pick(F, ['inspection date', 'date inspected', 'result date', 'scheduled date', 'date'])) || (kind === 'inspection' ? dateOf(body) : ''),
    inspType: kind === 'inspection' ? typeText(pick(F, ['inspection type', 'type of inspection', 'type', 'inspection'])) : '',
    result: kind === 'inspection' ? result : (kind === 'issued' ? 'Issued' : kind === 'expiring' ? (/has expired|permit expired/i.test(text) ? 'Expired' : 'Expiring') : 'Comments'),
    comments: clip(sentences(pick(F, ['comments', 'comment', 'inspector comments', 'remarks', 'notes'])), 1200),
    inspector: clip(pick(F, ['inspector', 'inspector name', 'inspected by']).replace(/\b(comments?|result|date|type)\b.*$/i, ''), 80),
    expires: dateOf(pick(F, ['expiration date', 'expires'])) || (kind === 'expiring' ? expDate(text) : ''), issued: dateOf(pick(F, ['issued date', 'issue date'])),
    office: officeOf(mail, text)
  };
  if (n.kind === 'review' && !n.comments) n.comments = clip(sentences(body.replace(/^.*?(comments?|corrections?)[^:\n]*:/is, '').slice(0, 600)), 600);
  return n;
}
function isNotice(mail){ try { return !!parse(mail); } catch (e) { return false; } }
function forPermits(recips){ const w = inboxes(); return (Array.isArray(recips) ? recips : []).map(low).some(function(x){ return w.indexOf(x) >= 0; }); }

/* ── 2. addresses and matching ── */
const SUFFIX = { ALLEY: 'ALY', AVENUE: 'AVE', AV: 'AVE', BOULEVARD: 'BLVD', BEND: 'BND', CIRCLE: 'CIR', CIRCL: 'CIR', COURT: 'CT', COVE: 'CV', CREEK: 'CRK', CROSSING: 'XING', DRIVE: 'DR', DRV: 'DR', EXTENSION: 'EXT',
  GLEN: 'GLN', GROVE: 'GRV', HEIGHTS: 'HTS', HIGHWAY: 'HWY', HOLLOW: 'HOLW', LANE: 'LN', LOOP: 'LOOP', PARKWAY: 'PKWY', PKY: 'PKWY', PASS: 'PASS', PATH: 'PATH', PIKE: 'PIKE', PLACE: 'PL', PLAZA: 'PLZ', POINT: 'PT',
  RIDGE: 'RDG', ROAD: 'RD', ROW: 'ROW', RUN: 'RUN', SQUARE: 'SQ', STREET: 'ST', STR: 'ST', TERRACE: 'TER', TRAIL: 'TRL', TRACE: 'TRCE', VALLEY: 'VLY', VIEW: 'VW', VILLAGE: 'VLG', VISTA: 'VIS', WAY: 'WAY', WALK: 'WALK',
  CV: 'CV', CT: 'CT', DR: 'DR', LN: 'LN', RD: 'RD', ST: 'ST', AVE: 'AVE', BLVD: 'BLVD', CIR: 'CIR', PL: 'PL', TRL: 'TRL', TER: 'TER', PKWY: 'PKWY', HWY: 'HWY', VLY: 'VLY', XING: 'XING', CRK: 'CRK', GLN: 'GLN', GRV: 'GRV',
  HTS: 'HTS', HOLW: 'HOLW', PLZ: 'PLZ', PT: 'PT', RDG: 'RDG', SQ: 'SQ', TRCE: 'TRCE', VW: 'VW', VLG: 'VLG', VIS: 'VIS', BND: 'BND', ALY: 'ALY', EXT: 'EXT' };
const DIRS = { N: 1, S: 1, E: 1, W: 1, NE: 1, NW: 1, SE: 1, SW: 1, NORTH: 1, SOUTH: 1, EAST: 1, WEST: 1, NORTHEAST: 1, NORTHWEST: 1, SOUTHEAST: 1, SOUTHWEST: 1 };
const UNIT = /\b(APT|UNIT|STE|SUITE|BLDG|LOT|#)\b.*$/;
function tok(w){ w = s(w).toUpperCase().replace(/[^A-Z0-9]/g, ''); return SUFFIX[w] || w; }
/* { num, name: [street-name words, suffixes made the same, the last suffix dropped], words: [every word after the number], zip } */
function addrParts(a){
  const t = s(a).toUpperCase();
  const m = /^\s*(\d{1,6})[A-Z]?\b\s*(.*)$/.exec(t.replace(/^[^0-9]*?(?=\d{1,6}\s+[A-Z])/, ''));
  if (!m) return null;
  const rest = m[2], firstPart = rest.split(',')[0].replace(UNIT, '');
  const zipM = /\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/.exec(rest), zip = zipM ? zipM[1] : '';
  const words = rest.replace(zip, ' ').split(/[\s,.]+/).map(tok).filter(function(w){ return w && !DIRS[w] && !ST[w]; });
  let name = firstPart.split(/[\s.]+/).map(tok).filter(function(w){ return w && !DIRS[w]; });
  if (/,/.test(rest) && name.length > 1 && SUFFIX[name[name.length - 1]]) name = name.slice(0, -1);
  else if (!/,/.test(rest)) name = [];                                    /* no comma: the street ends somewhere in "words" */
  return { num: m[1], name: name, words: words, zip: zip };
}
function runIn(needle, hay){
  if (!needle.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) { let ok = true; for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) { ok = false; break; } if (ok) return true; }
  return false;
}
/* the job's address and the notice's agree: house number, the street name (in order), and the ZIP when both have one */
function sameAddress(jobAddr, noticeAddr){
  const J = addrParts(jobAddr), N = addrParts(noticeAddr);
  if (!J || !N || J.num !== N.num) return false;
  if (J.zip && N.zip && J.zip !== N.zip) return false;
  let jn = J.name.length ? J.name : J.words.slice(0, 1);
  if (!jn.some(function(w){ return w.length >= 3 && !/^\d+$/.test(w); }) && !jn.some(function(w){ return /^\d+(ST|ND|RD|TH)$/.test(w); })) return false;
  if (runIn(jn, N.words)) return true;
  /* the job wrote the suffix as part of the name ("Ashlyn Valley Cv") and the notice dropped the last word — or the other way */
  return jn.length > 1 && !!SUFFIX[jn[jn.length - 1]] && runIn(jn.slice(0, -1), N.words);
}
function jobAddr(p){ return s(p && (p.address || p.jobAddress || p.siteAddress || p.propertyAddress)); }
const CLOSED = /^(archived|cancell?ed|deleted|dead|lost)$/i;
function liveJobs(data){
  const del = (Array.isArray(data && data.gc_deleted_projects) ? data.gc_deleted_projects : []).map(String);
  return arr(data && data.projects).filter(function(p){ return p.id != null && del.indexOf(String(p.id)) < 0 && p.deleted !== true && p.archived !== true && !CLOSED.test(s(p.status)); });
}
function permitNosOf(p){ return arr(p.permits).filter(function(r){ return r.deleted !== true; }).map(function(r){ return permitNorm(r.number); }).concat([permitNorm(p.permitNumber), permitNorm(p.permitNo)]).filter(Boolean); }
/* → { pid, by: 'permit' | 'address' } or { pid: '', cands: [pid…] } */
function match(n, data, prior){
  const jobs = liveJobs(data), num = permitNorm(n && n.permitNo);
  if (num) {
    const byNum = jobs.filter(function(p){ return permitNosOf(p).indexOf(num) >= 0; });
    if (byNum.length === 1) return { pid: s(byNum[0].id), by: 'permit' };
    if (!byNum.length) {
      const before = {}; arr(prior).forEach(function(r){ if (r.pid && !r.deleted && permitNorm(r.permitNo) === num) before[s(r.pid)] = 1; });
      const ids = Object.keys(before).filter(function(id){ return jobs.some(function(p){ return s(p.id) === id; }); });
      if (ids.length === 1) return { pid: ids[0], by: 'permit' };
    }
    if (byNum.length > 1) return { pid: '', cands: byNum.map(function(p){ return s(p.id); }).slice(0, 8), why: 'that permit # is on more than one job' };
  }
  if (s(n && n.address)) {
    const byAddr = jobs.filter(function(p){ return sameAddress(jobAddr(p), n.address); });
    if (byAddr.length === 1) return { pid: s(byAddr[0].id), by: 'address' };
    if (byAddr.length > 1) return { pid: '', cands: byAddr.map(function(p){ return s(p.id); }).slice(0, 8), why: 'more than one job at that address' };
  }
  return { pid: '', cands: [], why: 'no job with that permit # or address' };
}

/* ── 3. the record ── */
function noticeKey(n){ return [permitNorm(n.permitNo) || low(n.address).replace(/[^a-z0-9]/g, ''), low(n.kind === 'inspection' ? n.inspType : n.kind).replace(/[^a-z0-9]/g, ''), s(n.date), low(n.result)].join('|'); }
function idOf(n){ return 'PMN-' + crypto.createHash('sha256').update(noticeKey(n)).digest('hex').slice(0, 16); }
function needsReinspection(rec){ return rec && rec.kind === 'inspection' && (rec.result === 'Failed' || rec.result === 'Partial'); }
function headline(rec){
  if (rec.kind === 'inspection') return (rec.inspType || 'Inspection') + ' — ' + (rec.result || 'status update');
  if (rec.kind === 'issued') return (rec.permitType ? rec.permitType + ' permit' : 'Permit') + ' issued';
  if (rec.kind === 'expiring') return (rec.permitType ? rec.permitType + ' permit' : 'Permit') + (rec.result === 'Expired' ? ' expired' : ' expiring') + (rec.expires ? ' ' + rec.expires : '');
  return 'Plan review comments';
}
function summary(rec){
  return clip('🏛 Permit office: ' + headline(rec) + (rec.permitNo ? ' · permit #' + rec.permitNo : '') + (rec.date ? ' · ' + rec.date : '') + (rec.comments ? ' — ' + rec.comments : ''), 500);
}

/* the job's PM, by assignment (the job's own PM field → the people list's e-mail) */
function pmOf(p, users){
  const n = s(p && (p.pm || p.projectManager));
  if (!n) return null;
  const u = arr(users).find(function(x){ return x.active !== false && (low(x.name) === low(n) || (/@/.test(n) && low(x.email) === low(n))); }) || null;
  return { name: u ? s(u.name) : n, email: u && /@/.test(s(u.email)) ? low(u.email) : (/@/.test(n) ? low(n) : '') };
}
function todoFor(rec, p, pm){
  const label = 'Re-inspection needed: ' + (rec.inspType || 'inspection') + ' ' + (rec.result === 'Partial' ? 'partly passed' : 'failed') + (rec.comments ? ' — ' + rec.comments : '');
  return { id: 'permit_fail_' + rec.id, kind: 'permit_fail', noticeId: rec.id, pid: s(p.id), label: clip(label, 240),
    note: [s(p.name) + (jobAddr(p) ? ' · ' + jobAddr(p) : ''), (rec.permitType ? rec.permitType + ' permit ' : 'Permit ') + (rec.permitNo ? '#' + rec.permitNo : ''), 'Inspection ' + (rec.date || '') + ': ' + (rec.inspType || '') + ' — ' + rec.result,
      rec.comments ? 'Comments: ' + rec.comments : '', rec.inspector ? 'Inspector: ' + rec.inspector : '', 'From the permit office\'s e-mail. Fix the items, then book the re-inspection (job → 🏛 Permits / 📋 Inspections).'].filter(Boolean).join('\n'),
    assignees: pm && pm.email ? [pm.email] : [], forRole: pm && pm.email ? 'PM' : 'office', urgency: 'high', priority: 'high', prio: 'high',
    addedBy: 'Permit office e-mail', addedAt: rec.at, createdAt: rec.at, updatedAt: rec.at, done: false };
}
async function addTodo(rec, p, data, C){
  if (!needsReinspection(rec) || !p) return null;
  const t = todoFor(rec, p, pmOf(p, data && data.users));
  const has = function(l){ return l.some(function(x){ return s(x.id) === t.id; }); };
  const w = await C.kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([t]), check: has }; });
  return w.ok ? { id: t.id, assignees: t.assignees } : { error: w.error || 'busy' };
}

/* bid-inbox.js hands over an e-mail that parse() reads as a permit-office notice */
async function fromEmail(mail, deps){
  const C = deps || P();
  const n = parse(mail);
  if (!n) return { ok: true, ignored: 'not a permit-office notice' };
  const data = await C.crmData(true);
  const cur = await C.kvListRead(KEY);
  const prior = cur ? cur.list : [];
  const id = idOf(n);
  if (prior.some(function(r){ return s(r.id) === id; })) return { ok: true, already: true, notice: id };
  const m = match(n, data, prior), now = new Date().toISOString();
  const rec = Object.assign({ id: id, key: noticeKey(n), at: now, pid: m.pid || '', matchedBy: m.by || '', status: m.pid ? 'matched' : 'unmatched', cands: m.pid ? [] : arr([]).concat(m.cands || []), why: m.pid ? '' : s(m.why) }, n, {
    subject: clip(mail.subject, 240), from: clip(mail.from && mail.from.email, 120), fromName: clip(mail.from && mail.from.name, 80), messageId: clip(mail.messageId, 240), mailDate: s(mail.date).slice(0, 40), text: clip(mail.text, 4000) });
  const has = function(l){ return l.some(function(x){ return s(x.id) === id; }); };
  const w = await C.kvListUpdate(KEY, function(l){ return has(l) ? null : { list: l.concat([rec]).slice(-KEEP), check: has }; });
  if (!w.ok) throw new Error('could not save the permit notice (' + (w.error || 'busy') + ')');
  if (w.unchanged) return { ok: true, already: true, notice: id };
  let todo = null;
  if (rec.pid) { const p = liveJobs(data).find(function(x){ return s(x.id) === rec.pid; }); try { todo = await addTodo(rec, p, data, C); } catch (e) { todo = { error: s(e && e.message).slice(0, 80) }; } }
  return { ok: true, notice: id, pid: rec.pid, matchedBy: rec.matchedBy, status: rec.status, kind: rec.kind, result: rec.result, todo: todo };
}

/* the office picks the job for an unmatched notice (portal-extra.js permit-assign), or sets it aside */
async function assign(id, pid, who, dismiss, deps){
  const C = deps || P();
  id = s(id); pid = s(pid);
  const data = await C.crmData(true);
  const p = pid ? liveJobs(data).find(function(x){ return s(x.id) === pid; }) : null;
  if (!dismiss && !p) return { ok: false, code: 404, error: 'That job is not in the cloud yet.' };
  const now = new Date().toISOString(); let rec = null;
  const r = await C.kvListUpdate(KEY, function(l){
    const o = l.find(function(x){ return s(x.id) === id; }); if (!o) return null;
    if (dismiss) { if (o.deleted) return null; o.deleted = true; o.status = 'dismissed'; o.deletedBy = s(who); o.updatedAt = now; rec = o; return { list: l, check: function(a){ return a.some(function(x){ return s(x.id) === id && x.deleted; }); } }; }
    if (s(o.pid) === pid) { rec = o; return null; }
    o.pid = pid; o.status = 'assigned'; o.matchedBy = 'office'; o.assignedBy = s(who); o.assignedAt = now; o.updatedAt = now; rec = o;
    return { list: l, check: function(a){ return a.some(function(x){ return s(x.id) === id && s(x.pid) === pid; }); } };
  });
  if (!r.ok) return { ok: false, code: 503, error: 'Could not save — try again.' };
  if (!rec) return { ok: false, code: 404, error: 'That notice is not here any more.' };
  let todo = null; if (!dismiss && rec.pid) { try { todo = await addTodo(rec, p, data, C); } catch (e) {} }
  return { ok: true, notice: rec.id, pid: rec.pid || '', todo: todo };
}

module.exports = { KEY, INBOX, parse, isNotice, forPermits, fields, dateOf, resultOf, addrParts, sameAddress, permitNorm, match, noticeKey, idOf, needsReinspection, headline, summary, pmOf, todoFor, fromEmail, assign, liveJobs };
