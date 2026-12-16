/* ═══ patch ERRDIGEST — a PII-free digest of the bid site's errors, for watching bids.grayco-cs.com from the team's chat.
   The bid site's full error log (gc_kv 'gc_bidsite_errlog', patch BIDSITEOK in subportal.js) stays staff-only through the
   'client-errors' action. This file builds a SECOND, much smaller key, 'gc_bidsite_errdigest', written by the same code path
   (subportal.js clientError / serverError — only when something actually failed; no timers anywhere):
     { v, updatedAt, total24h, hours: { 'YYYY-MM-DDTHH': n },   (UTC hours, the last 25 kept — only to count total24h)
       groups: [ { sig, kind, call, status, where, msg, count, firstAt, lastAt } ] }
   · kind   'error' (an uncaught page error) · 'call' (a failed API call the page saw) · 'server' (a 5xx / throw in subportal.js or bid-hub.js)
            · 'download' (a plan / file download that failed after its quiet retry — bid site and GrayCo portal; patch DLFIX)
   · call   the API action name only ([\w:-], ≤ 40)
   · where  a route / view name only — no ids, no query string, no host (≤ 60)
   · msg    the already-scrubbed message, scrubbed again here (scrub): e-mails, phones, numbers of 4+ digits, amounts, URL query
            strings / hashes, tokens / JWTs / long ids, quoted free text and anything that looks like a person or company name are
            removed — only the code-ish error text is kept (≤ 140)
   · sig    sha256(kind|call|status|normalized msg), 16 hex — the same error from many people is ONE group
   Last 7 days only (by lastAt), at most 40 groups (the most recent kept). No user id, hash of a user, browser, build or IP.
   READ ACCESS (documented on purpose): gc_kv read rights are decided by public.gc_kv_class() (docs/security-data.sql and the
   patches that extend it: roles.sql, bidfit.sql, google-tokens.sql …). 'gc_bidsite_errdigest' is NOT in any admin / payroll /
   server list, so it is class 'staff' — read exactly like 'projects' or 'leads'. Do NOT add it to a server-only list, and never
   put anything private in it: everything written here passes scrub() / whereOf() first. */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_bidsite_errdigest', DAYS = 7, MAX_GROUPS = 40, MSG_MAX = 140, HOURS_KEEP = 25;

function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* words that look like Title-case but are code / error text — never taken for a name */
const CODEISH = /^(Error|TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError|NetworkError|AbortError|TimeoutError|DOMException|ChunkLoadError|QuotaExceededError|SecurityError|NotAllowedError|NotFoundError|InvalidStateError|UnknownError|Failed|Cannot|Unexpected|Uncaught|Unhandled|Invalid|Missing|Request|Response|Load|Loading|Network|Script|Maximum|Not|No|The|A|An|Is|In|At|On|Of|To|For|And|Or|Object|Array|String|Number|Function|Promise|Undefined|Null|True|False|Something|Try|Please|Unknown|Server|Timeout|Internal|Bad|Gateway|Service|Unavailable|Too|Many|Requests|Method|Allowed|Forbidden|Unauthorized|Conflict|Gone|Fetch|Chrome|Safari|Firefox|Edge|Bid|Bids|Job|Jobs|Sub|Subs|Supplier|Quote|Quotes|Upload|Download|File|Files|Plans|Scope|Save|Saving|Submit|Sign|Login|Logout|Password|Account|Profile|Documents|Messages|Activity|Award|Invite|Portal|Site|Page|Read|Write|Ok|OK|Yes)$/;
const COSUFFIX = /^(LLC|L\.L\.C\.|Inc\.?|Co\.?|Corp\.?|Ltd\.?|LP|LLP|PLLC|Company|Construction|Contracting|Contractors?|Roofing|Builders?|Services?|Group|Enterprises?|Electric(al)?|Plumbing|Drywall|Painting|Concrete|Masonry|Mechanical|Supply|Holdings)$/;

function isNameWord(w){
  const t = w.replace(/^[("'[]+|[)"'\],.:;!?]+$/g, '');
  if (!t) return false;
  if (COSUFFIX.test(t)) return true;
  if (CODEISH.test(t)) return false;
  return /^[A-Z][a-z]+(?:['-][A-Z]?[a-z]+)?$/.test(t);
}

/* the message → code-ish error text only */
function scrub(v, max){
  let m = s(v).replace(/[\u0000-\u001f\u007f]+/g, ' ');
  m = m.replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '[e-mail]')                                 /* e-mails */
    .replace(/eyJ[\w-]{6,}\.[\w-]+(?:\.[\w-]+)?/g, '[token]')                                           /* JWTs */
    .replace(/\b(https?:\/\/|www\.)[^\s'"<>]*/gi, function(u){                                           /* URLs: path only, no host / query / hash */
      const p = u.replace(/^(https?:\/\/|www\.)[^/\s]*/i, '').replace(/[?#].*$/, '');
      return '[url]' + p.split('/').filter(function(x){ return x && !/\d/.test(x) && x.length <= 30; }).map(function(x){ return '/' + x; }).join('');
    })
    .replace(/\b(Bearer|Basic|token|apikey|api_key|key|secret|password|pwd|code|sig|signature)\s*[:=]?\s*[\w\-.~+/]{6,}=*/gi, '$1 [token]')
    .replace(/\b(?:sk|pk|rk|gck|whsec|sb|xox[abp]?)[_-][\w-]{8,}/gi, '[token]')                         /* api-key shapes */
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')             /* uuids */
    .replace(/\b(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{16,}\b/gi, '[id]')                                    /* long mixed ids / hashes / tokens */
    .replace(/(\/[\w./-]*)[?#][^\s'"]*/g, '$1')                                                         /* a bare path's query string */
    .replace(/[?&][\w.-]+=[^\s&'"]*/g, '')                                                              /* stray query pairs */
    .replace(/\$\s?\d[\d,]*(?:\.\d+)?|\$\[n\]/g, '$#')                                                  /* amounts (also ceClean's "$[n]") */
    .replace(/\+?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '#')                                          /* phones */
    .replace(/\+?\d[\d ().-]{6,}\d/g, '#')
    .replace(/\[n\]/g, '#')
    .replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, '#')                                                  /* 48,250 */
    .replace(/\d{4,}/g, '#')                                                                            /* any number of 4+ digits */
    .replace(/"[^"]*"|“[^”]*”|'[^']*'|‘[^’]*’|`[^`]*`/g, function(q){                                  /* quoted text: identifiers only */
      const inner = q.slice(1, -1);
      return /^[A-Za-z_$][\w$.\-:]{0,40}$/.test(inner) && !isNameWord(inner) ? q : "'…'";
    });
  /* names: a run of 2+ Title-case words (or one followed by a company word), and one Title-case word right after for / by / from … */
  const w = m.split(/(\s+)/), out = [];
  for (let i = 0; i < w.length; i++) {
    if (i % 2 === 1 || !isNameWord(w[i])) { out.push(w[i]); continue; }
    let j = i;   /* w[i], w[i+2] … are words; a run ends at a word that is not a name or one that ends a sentence / clause */
    while (j + 2 < w.length && !/[,.:;!?)]$/.test(w[j]) && (isNameWord(w[j + 2]) || w[j + 2] === '&' && isNameWord(w[j + 4] || ''))) j += 2;
    if (j > i) { const trail = w[j].match(/[),.:;!?]+$/); out.push('[name]' + (trail ? trail[0] : '')); i = j; continue; }
    out.push(w[i]);
  }
  m = out.join('')
    .replace(/\b(for|by|from|to|with|dear|hi|hello|thanks|user|customer|sub|supplier|company|contact)(\s+)([A-Z][a-z]+(?:['-][A-Z]?[a-z]+)?)\b/g, function(all, p, sp, nm){
      return CODEISH.test(nm) ? all : p + sp + '[name]';
    })
    .replace(/(\[name\][\s,]*){2,}/g, '[name] ')
    .replace(/\s+/g, ' ').trim();
  max = max || MSG_MAX;
  return m.length > max ? m.slice(0, max - 1) + '…' : m;
}

/* the same error with different numbers / names is one group */
function normalize(msg){ return s(msg).toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(); }

/* a route / view name only: no host, query, hash value ids, file line numbers or anything with a digit */
function whereOf(v){
  let t = s(v).trim();
  if (!t) return '';
  t = t.replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/\?.*$/, '').replace(/[:.]\d+(?::\d+)?(?=$|[/#\s])/g, '');   /* host, query, :line:col */
  const parts = [];
  t.split(/[/#\s]+/).forEach(function(x){
    const ext = (x.match(/\.(jsx?|tsx?|mjs|html)$/i) || [''])[0]; x = x.slice(0, x.length - ext.length);
    if (!x || x.length > 30 || /\d/.test(x) || !/^[A-Za-z][\w-]*$/.test(x)) return;            /* ids, hashes, anything with a digit */
    if (/^[a-z][a-z_-]*$/.test(x) || /^[A-Z][a-z]+[A-Z]\w*$/.test(x) || ext || CODEISH.test(x)) parts.push(x + ext);   /* a component file keeps its extension (App.jsx), so a re-scrub keeps it too */   /* route words, ViewNames, a component file — never a lone Title-case word (a name?) */
  });
  return parts.slice(0, 3).join('/').slice(0, 60);
}

function callOf(v){ return s(v).replace(/[^\w:-]/g, '').slice(0, 40); }
function kindOf(v){ v = s(v); return v === 'call' || v === 'server' || v === 'download' ? v : 'error'; }   /* patch DLFIX: + 'download' (a sub's file download that failed after its retry) */
function statusOf(v){ return Math.max(0, Math.min(999, parseInt(v, 10) || 0)); }

/* one digest entry from a raw error (client or server) — nothing else passes into the digest */
function entryOf(raw){
  raw = raw || {};
  const e = { kind: kindOf(raw.kind), call: callOf(raw.call), status: statusOf(raw.status), where: whereOf(raw.where), msg: scrub(raw.msg != null ? raw.msg : raw.message) };
  e.sig = sigOf(e);
  return e;
}
function sigOf(e){ return crypto.createHash('sha256').update([e.kind, e.call, e.status, normalize(e.msg)].join('|')).digest('hex').slice(0, 16); }

function hourKey(ms){ return new Date(ms).toISOString().slice(0, 13); }

/* the digest after one more error. Pure: (old value, raw error, now ms) → new value */
function fold(cur, raw, nowMs){
  nowMs = nowMs == null ? Date.now() : nowMs;
  const now = new Date(nowMs).toISOString(), cut = new Date(nowMs - DAYS * 864e5).toISOString();
  const d = cur && typeof cur === 'object' && !Array.isArray(cur) ? cur : {};
  const e = entryOf(raw);
  const groups = arr(d.groups).filter(function(g){ return g && typeof g === 'object' && s(g.sig) && s(g.lastAt) >= cut; })
    .map(function(g){ return { sig: s(g.sig), kind: kindOf(g.kind), call: callOf(g.call), status: statusOf(g.status), where: whereOf(g.where), msg: scrub(g.msg), count: Math.max(1, parseInt(g.count, 10) || 1), firstAt: s(g.firstAt) || s(g.lastAt), lastAt: s(g.lastAt) }; });
  if (e.msg || e.call) {
    const have = groups.find(function(g){ return g.sig === e.sig; });
    if (have) { have.count += 1; have.lastAt = now; if (e.where && !have.where) have.where = e.where; }
    else groups.push({ sig: e.sig, kind: e.kind, call: e.call, status: e.status, where: e.where, msg: e.msg, count: 1, firstAt: now, lastAt: now });
  }
  groups.sort(function(a, b){ return a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0; });
  const hours = {}, h0 = d.hours && typeof d.hours === 'object' ? d.hours : {};
  const keep = {}; for (let i = 0; i < HOURS_KEEP; i++) keep[hourKey(nowMs - i * 3600e3)] = true;
  Object.keys(h0).forEach(function(k){ if (keep[k]) hours[k] = Math.max(0, parseInt(h0[k], 10) || 0); });
  if (e.msg || e.call) { const hk = hourKey(nowMs); hours[hk] = (hours[hk] || 0) + 1; }
  let total24h = 0; for (let i = 0; i < 24; i++) total24h += hours[hourKey(nowMs - i * 3600e3)] || 0;
  return { v: 1, updatedAt: now, total24h: total24h, hours: hours, groups: groups.slice(0, MAX_GROUPS) };
}

module.exports = { KEY, DAYS, MAX_GROUPS, MSG_MAX, scrub, normalize, whereOf, entryOf, sigOf, fold };
