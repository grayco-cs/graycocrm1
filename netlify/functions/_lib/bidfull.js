/* ============================================================================
   GrayCo — 📋 BID INFO: EVERYTHING THE INVITATION GIVES.   netlify/functions/_lib/bidfull.js   (patch BIDFULL)

   Owner (12/11): "I don't want to have to look up any information from these bids. All info that is given I should
   have in my system when we get the lead, all of it."

   bid-inbox.js (bidPath) hands every bid e-mail here (a few one-line hooks, so the leads@ / crm@ branches merge easily):
     build(mail, recs, deps)    → each record gets rec.bidFull: every field the e-mail, its PDFs and its PUBLIC document
                                  links give, each with where it came from (the e-mail, "ITB.pdf p.3", a link); the blanks of
                                  the lead's own fields (address, scope, bid #, owner, GC, bid due, questions due, pre-bid,
                                  value) are filled from it; the files are downloaded (≤ 50 MB each — bigger ones stay a
                                  link), SHA-256 de-duplicated, and handed back for the 📐 plan store (ppSave, like plan pickup)
     preMatch(items, rec)       → the SAME project's lead: the platform's project id, the solicitation / project #, or the
                                  project name + agency (an addendum, a date change, Q&A, "bid due extended")
     afterUpsert(items, o, rec) → a later e-mail onto that lead: changed fields updated, the old values kept (history), and
                                  "📣 Addendum / date change" flagged — a moved bid date goes through the existing DUEFIX
                                  alert (dueMove); nothing new is sent
     forRole(x, admin)          → a copy for a person who is NOT an Admin: no plan-site / plan-room / bid-portal link that
                                  needs a sign-in (owner 12/11: "only admins can get into the plan sites from the CRM") —
                                  "🔐 Docs on <site> — ask an admin" instead; the raw e-mail copy swapped for the copy with
                                  those links taken out
   Never: a password, a sign-in, a message to a GC / customer / agency. Downloading PUBLIC documents only.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const BD = require('./bid-due.js');
const PDF = require('./pdftext.js');
const FIT = require('./bidfit.js');
const BM = require('./bid-merge.js');

const MAX_FILE = 50 * 1024 * 1024;          /* the CRM's own file cap (bid portal / subportal MAX_FILE) */
const MAX_READ = 20 * 1024 * 1024;          /* PDFs read for words up to this size */
const MAX_LINKS = 20, DL_MS = 30000, UA = 'PublicBidReader/1.0 (reads public bid notices once a day; read-only)';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function one(t){ return s(t).replace(/\s+/g, ' '); }
function clip(t, n){ t = one(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function sha256(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function hostOf(u){ try { return low(new URL(u).hostname); } catch (e) { return ''; } }
function nowIso(deps){ return new Date(deps && deps.now ? deps.now() : Date.now()).toISOString(); }
function decode(t){ return String(t || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#039;/g, "'"); }

/* ── plan sites that need a sign-in (Admins only) ───────────────────────────── */
const SITES = [
  [/(^|\.)buildingconnected\.com$/i, 'BuildingConnected'], [/(^|\.)(planhub\.com|planhubprojects\.com)$/i, 'PlanHub'],
  [/(^|\.)(isqft|constructconnect|bidclerk|cmdgroup)\.com$/i, 'ConstructConnect'], [/(^|\.)procore\.com$/i, 'Procore'], [/(^|\.)smartbidnet\.com$/i, 'SmartBid'],
  [/(^|\.)pipelinesuite\.com$/i, 'PipelineSuite'], [/(^|\.)dodge(data|construction)?\.com$/i, 'Dodge'], [/(^|\.)bonfirehub\.(com|ca)$/i, 'Bonfire'],
  [/(^|\.)ionwave\.net$/i, 'Ion Wave'], [/(^|\.)opengov\.com$/i, 'OpenGov'], [/(^|\.)centralbidding\.com$/i, 'Central Bidding'], [/(^|\.)(bidnetdirect|bidnet)\.com$/i, 'BidNet'],
  [/(^|\.)demandstar\.com$/i, 'DemandStar'], [/(^|\.)(periscopeholdings|bidsync)\.com$/i, 'Periscope / BidSync'], [/(^|\.)vendorregistry\.com$/i, 'Vendor Registry'],
  [/(^|\.)(mrplanroom\.com|memphisreprographics\.com)$/i, 'MR Plan Room'], [/(^|\.)a2hplanroom\.com$/i, 'A2H Plan Room'], [/(^|\.)rkaplanroom\.(build|com)$/i, 'RKA Plan Room'],
  [/(^|\.)bargedesign\.com$/i, 'Barge plan room'], [/(^|\.)reproconnect\.com$/i, 'ReproConnect plan room']
];
function siteOf(url){ const h = hostOf(url); if (!h) return ''; const x = SITES.find(z => z[0].test(h)); return x ? x[1] : ''; }
const URL_RE = /https?:\/\/[^\s<>"'`)\]]+/gi;
function redact(text){ return String(text == null ? '' : text).replace(URL_RE, u => { const st = siteOf(u.replace(/[).,;]+$/, '')); return st ? '[🔐 ' + st + ' link — ask an admin]' : u; }); }
/* a deep copy with every sign-in plan-site link taken out (inside text: the address removed; a link object: dropped) */
function scrubLinks(v, depth){
  depth = depth || 0; if (depth > 14) return v;
  if (typeof v === 'string') return v.indexOf('http') < 0 ? v : v.replace(URL_RE, u => siteOf(u.replace(/[).,;]+$/, '')) ? '' : u);
  if (Array.isArray(v)) return v.filter(x => !(x && typeof x === 'object' && !Array.isArray(x) && typeof x.url === 'string' && siteOf(x.url))).map(x => scrubLinks(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { o[k] = scrubLinks(v[k], depth + 1); }); return o; }
  return v;
}
/* the ⚙ 📐 Plan rooms entry a sign-in link maps to: its name, whether a login is saved there, link only — never the login or the address */
function roomView(o, rm){ if (rm && typeof rm === 'object') o.room = { key: s(rm.key), name: s(rm.name), saved: !!rm.saved, linkOnly: !!rm.linkOnly }; return o; }
/* what a person who is not an Admin gets for one Lead Inbox item */
function forRole(item, admin){
  if (!item || typeof item !== 'object' || admin) return item;
  const o = scrubLinks(item);
  const red = s(o.bidFull && o.bidFull.email && o.bidFull.email.ref);
  if (s(o.rawRef)) o.rawRef = red;   /* the e-mail copy without the plan-site links ('' when this lead has none yet) */
  o.emails = arr(o.emails).map(e => Object.assign({}, e, { rawRef: red && s(e.rawRef) === s(item.rawRef) ? red : (s(e.rawRef) ? s(e.redRef) : '') }));
  if (o.bidFull) o.bidFull = Object.assign({}, o.bidFull, { login: arr(item.bidFull && item.bidFull.login).map(l => roomView({ site: l.site, what: l.what }, l.room)) });
  return o;
}

/* ── the e-mail's links, sorted ─────────────────────────────────────────────── */
const DOC_EXT = /\.(pdf|zip|docx?|xlsx?|dwg|dxf|rtf|txt|csv)(?:[?#]|$)/i;
const SHARE = [
  { re: /(^|\.)drive\.google\.com$/i, name: 'Google Drive', dl: u => { const m = /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(u) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(u); return m ? 'https://drive.google.com/uc?export=download&id=' + m[1] : ''; } },
  { re: /(^|\.)docs\.google\.com$/i, name: 'Google Drive', dl: u => { const m = /\/document\/d\/([A-Za-z0-9_-]{10,})/.exec(u); return m ? 'https://docs.google.com/document/d/' + m[1] + '/export?format=pdf' : ''; } },
  { re: /(^|\.)dropbox\.com$/i, name: 'Dropbox', dl: u => /\/(s|scl\/fi)\//.test(u) ? (/[?&]dl=0/.test(u) ? u.replace(/([?&])dl=0/, '$1dl=1') : u + (u.indexOf('?') >= 0 ? '&' : '?') + 'dl=1') : '' },
  { re: /(^|\.)box\.com$/i, name: 'Box', dl: u => { const m = /\/s\/([A-Za-z0-9]{8,})/.exec(u); return m ? 'https://app.box.com/shared/static/' + m[1] : ''; } },
  { re: /(^|\.)(1drv\.ms|onedrive\.live\.com|sharepoint\.com)$/i, name: 'OneDrive', dl: u => u + (u.indexOf('?') >= 0 ? '&' : '?') + 'download=1' },
  { re: /(^|\.)wetransfer\.com$|(^|\.)we\.tl$/i, name: 'WeTransfer', dl: () => '' }
];
const JUNK = /unsubscribe|optout|opt-out|privacy|terms|facebook|twitter|linkedin|instagram|youtube|mailto:|\/(ls|wf)\/open|\.(png|jpe?g|gif|svg)(\?|$)|google\.com\/maps|maps\.apple|calendar|\.ics(\?|$)/i;
function linksIn(mail){
  const out = [], seen = {};
  const add = (url, label) => {
    url = decode(s(url)).replace(/[)>\].,;'"]+$/, ''); if (!/^https?:\/\//i.test(url) || url.length > 1500 || JUNK.test(url)) return;
    const k = url.replace(/#.*$/, ''); if (seen[k]) return; seen[k] = 1; out.push({ url, label: one(label).slice(0, 120) });
  };
  String(mail.html || '').replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, h, inner) => { add(h, decode(inner.replace(/<[^>]+>/g, ' '))); return m; });
  String(mail.text || '').replace(URL_RE, u => { add(u, ''); return u; });
  return out.slice(0, 60);
}
function sortLink(l){
  const site = siteOf(l.url); if (site) return Object.assign({}, l, { type: 'login', site });
  const h = hostOf(l.url), sh = SHARE.find(x => x.re.test(h));
  if (sh) { const dl = sh.dl(l.url); return Object.assign({}, l, { type: dl ? 'share' : 'sharepage', site: sh.name, dl }); }
  if (DOC_EXT.test(l.url)) return Object.assign({}, l, { type: 'file', dl: l.url });
  if (/\b(download|plans?|specs?|specifications|drawings?|documents?|bid (docs|documents|package|form)|itb|ifb|rfp|addend\w*|project manual)\b/i.test(l.label + ' ' + l.url)) return Object.assign({}, l, { type: 'page', dl: l.url });
  return Object.assign({}, l, { type: 'other' });
}
/* the platform's own project id, from its links */
const PLATFORM_ID = [
  ['BuildingConnected', /buildingconnected\.com\/(?:[a-z-]+\/)*(?:opportunities|projects|bid-board)\/([a-f0-9]{16,32})/i], ['PlanHub', /planhub\.com\/.*?project\/([0-9a-f-]{20,40})/i],
  ['Bonfire', /bonfirehub\.(?:com|ca)\/opportunities\/(\d{3,12})/i], ['OpenGov', /opengov\.com\/.*?projects\/(\d{3,12})/i], ['Central Bidding', /centralbidding\.com\/.*?bids?\/(\d{2,12})/i],
  ['Ion Wave', /ionwave\.net\/.*?[?&](?:eventid|sourcingeventid|event_id)=(\d{2,12})/i], ['Procore', /procore\.com\/.*?bid_packages\/(\d{2,12})/i]
];
function platformIdOf(links){ for (const l of links) for (const p of PLATFORM_ID) { const m = p[1].exec(l.url); if (m) return p[0] + ':' + low(m[1]); } return ''; }

/* ── downloading the public documents ───────────────────────────────────────── */
function fileOf(u){ try { const n = decodeURIComponent(new URL(u).pathname.split('/').pop() || ''); return /\.[a-z0-9]{2,4}$/i.test(n) ? n.slice(0, 140) : ''; } catch (e) { return ''; } }
function nameFrom(res, url, label){
  const cd = s(res.headers && res.headers.get && res.headers.get('content-disposition'));
  const m = /filename\*=(?:UTF-8'')?([^;]+)|filename="?([^";]+)"?/i.exec(cd);
  let n = m ? decodeURIComponent(s(m[1] || m[2]).replace(/^"|"$/g, '')) : '';
  if (!n) { try { n = decodeURIComponent(new URL(url).pathname.split('/').pop() || ''); } catch (e) {} }
  if (!/\.[a-z0-9]{2,4}$/i.test(n)) n = (s(label) || n || 'document').replace(/[^\w .()-]+/g, ' ').trim().slice(0, 80);
  const ct = low(res.headers && res.headers.get && res.headers.get('content-type')), ext = Object.keys(EXT_TYPE).find(k => EXT_TYPE[k] === ct.split(';')[0].trim() && k !== 'dxf');
  if (ext && !/\.[a-z0-9]{2,4}$/i.test(n)) n += '.' + ext;
  return n.slice(0, 140) || 'document';
}
const EXT_TYPE = { pdf: 'application/pdf', zip: 'application/zip', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dwg: 'application/octet-stream', dxf: 'application/octet-stream', txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf' };
const LOGIN_WALL = /<input[^>]+type\s*=\s*["']?password|\b(sign[ -]?in|log[ -]?in)\b[^<]{0,80}\b(to (continue|view|download|access))|please (sign|log) in|create (a free )?account to/i;
async function getOne(l, deps){
  const f = deps.fetch, ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ac ? setTimeout(() => ac.abort(), deps.dlMs || DL_MS) : null;
  try {
    const r = await f(l.dl, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: ac ? ac.signal : undefined });
    const type = low(r.headers && r.headers.get && r.headers.get('content-type')).split(';')[0], len = +(r.headers && r.headers.get && r.headers.get('content-length') || 0);
    if (!r.ok) return { why: 'the link answered ' + r.status + (r.status === 401 || r.status === 403 ? ' (a sign-in is needed)' : ''), login: r.status === 401 || r.status === 403 };
    if (len > MAX_FILE) return { big: true, size: len, why: 'over 50 MB — kept as a link (or drop it on the job’s 📐 big plan sets)' };
    if (/text\/html/.test(type)) { const t = await r.text().catch(() => ''); return LOGIN_WALL.test(t) ? { login: true, why: 'the page asks for a sign-in' } : { page: true, why: 'a web page, not a file — kept as a link' }; }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_FILE) return { big: true, size: buf.length, why: 'over 50 MB — kept as a link (or drop it on the job’s 📐 big plan sets)' };
    if (!buf.length) return { why: 'the link gave an empty file' };
    const name = nameFrom(r, l.url, l.label), ext = low(name.split('.').pop());
    return { buf, name, type: type && !/octet-stream/.test(type) ? type : (EXT_TYPE[ext] || 'application/octet-stream') };
  } catch (e) { return { why: e && e.name === 'AbortError' ? 'the link took too long' : 'the link could not be reached' }; }
  finally { if (tm) clearTimeout(tm); }
}
function kindOf(name, label){
  let c = null; try { c = require('./planpick.js').classify({ name, text: label }); } catch (e) {}
  if (c && c.take === 'out') return { kind: 'other', category: '', vis: '', addendum: c.addendum || 0, out: true };
  const n = low(name + ' ' + label);
  const kind = c && c.take === 'in' ? c.kind : /addend/.test(n) ? 'addenda' : /\b(itb|ifb|rfp|rfq|invitation|instructions to bidders|notice to bidders|bid notice|advertisement)\b/.test(n) ? 'itb' : /spec|project manual/.test(n) ? 'specs' : /plan|drawing|sheet|dwg/.test(n) ? 'plans' : 'other';
  return { kind, category: c && c.category || '', vis: c && c.vis || '', addendum: (c && c.addendum) || 0 };
}

/* ── reading the words: the fields and where each came from ─────────────────── */
const CSI_NAMES = { '01': 'General Requirements', '02': 'Existing Conditions', '03': 'Concrete', '04': 'Masonry', '05': 'Metals', '06': 'Wood, Plastics & Composites', '07': 'Thermal & Moisture Protection',
  '08': 'Openings', '09': 'Finishes', '10': 'Specialties', '11': 'Equipment', '12': 'Furnishings', '13': 'Special Construction', '14': 'Conveying Equipment', '21': 'Fire Suppression', '22': 'Plumbing',
  '23': 'HVAC', '25': 'Integrated Automation', '26': 'Electrical', '27': 'Communications', '28': 'Electronic Safety & Security', '31': 'Earthwork', '32': 'Exterior Improvements', '33': 'Utilities' };
const STATES = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';
const STREET = new RegExp('\\b(\\d{2,6}\\s+(?:[NSEW]\\.?\\s+)?[A-Z0-9][A-Za-z0-9.\'-]*(?:\\s+[A-Z0-9][A-Za-z0-9.\'-]*){0,4}\\s+(?:Rd|Road|St|Street|Ave|Avenue|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Pkwy|Parkway|Hwy|Highway|Ct|Court|Pl|Place|Cir|Circle|Trl|Trail|Pike|Loop|Cv|Cove|Sq|Square)\\.?(?:,?\\s+(?:Suite|Ste\\.?|Room|Rm\\.?|Unit|Bldg\\.?)\\s*[\\w-]+)?,?\\s+[A-Z][A-Za-z.]+(?:\\s+[A-Z][A-Za-z.]+){0,2},?\\s+(?:' + STATES + ')\\.?\\s+\\d{5}(?:-\\d{4})?)\\b');
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const LBL = '\\s*(?:[:\\-–—]|\\bis\\b)\\s*';
function labeled(text, label){ const re = new RegExp('(?:^|\\n)[ \\t*•-]*(?:' + label + ')' + LBL + '([^\\n]{2,400})', 'i'); const m = re.exec(text); return m ? { v: one(m[1]), at: m.index, raw: one(m[0]) } : null; }
function sentences(t){ return s(t).replace(/\n+/g, ' \n ').split(/(?<=[.;!?])\s+|\s\n\s/).map(one).filter(x => x.length > 4); }
function findSent(t, re, max){ const seen = {}; return sentences(t).filter(x => re.test(x)).map(x => clip(x, 300)).filter(x => { const k = low(x); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, max || 4); }
function phoneOf(t){ const m = PHONE.exec(s(t)); if (!m) return ''; const d = m[0].replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : m[0]; }
const CO_RE = /\b(inc|llc|l\.l\.c|corp|co\.|company|construction|constructors|contractors?|builders|building|group|general contractors?)\b/i;

/* the zone a time is shown in: every time is kept as Central wall time (the CRM's calendars); the zone it was sent in is said */
function tzLabel(tz, time){ tz = s(tz).toUpperCase(); if (!time) return ''; if (!tz || /^LOCAL/.test(tz)) return 'Central (local time — Central assumed)'; if (/^(C[SD]?T|CENTRAL)$/.test(tz)) return 'Central'; return 'Central (sent as ' + tz + ')'; }
/* a date / time written after a label → { at (Central wall), date, time, tz, written, text } */
function dateAfter(t, ref){
  const win = s(t).split(/\n|;|\s\|\s/)[0].slice(0, 220);
  const d = BD._t.dateIn(win, ref); if (!d) return null;
  const tm = BD._t.timeIn(win.slice(d.end, d.end + 60)) || BD._t.timeIn(win);
  const time = tm ? tm.time : '', tz = tm ? tm.tz : '', at = tz ? BD.toCentral(d.date, time, tz) : d.date + (time ? 'T' + time : '');
  return { at, date: s(at).slice(0, 10) || d.date, time: s(at).slice(11, 16), tz: tzLabel(tz, time), written: one(win.slice(d.at, tm ? Math.max(tm.end, d.end) : d.end)) };
}
const DATE_LABELS = {
  rfiDue: '(?:rfis?|questions?|inquir(?:y|ies)|clarifications?|requests? for information)(?:\\s+(?:submission|submittal))?\\s*(?:deadline|due(?:\\s+date)?|cut-?off(?:\\s+date)?|due by|must be received(?:\\s+(?:by|no later than))?)|deadline for (?:questions|rfis?|inquiries)|last day for questions|questions (?:must|shall) be (?:received|submitted)(?: in writing)?(?: (?:by|no later than))?',
  siteVisit: 'site (?:visits?|walks?|tours?|inspections?)(?:\\s+(?:date|time))?|job ?walk|walk-?through',
  start: '(?:anticipated |estimated |projected |tentative )?(?:project |construction |work )?(?:start(?:\\s+date)?|notice to proceed|ntp|commencement(?:\\s+date)?)',
  completion: '(?:substantial |final |project |anticipated |required )*completion(?:\\s+date)?|(?:project )?end date|finish date|contract time',
  award: '(?:anticipated |estimated |tentative )?(?:contract |bid )?award(?:\\s+date)?|notice of award|board (?:approval|award)'
};
function dateField(t, label, ref){
  const re = new RegExp('(?:^|\\n|[.;]\\s+|\\b)(?:' + label + ')(?:\\s*[:\\-–—]|\\s+(?:is|will be|on|by|of|scheduled for|anticipated|expected|must be received by|no later than|until|held))*\\s*([^\\n]{0,240})', 'i');
  const m = re.exec(t); if (!m) return null;
  const d = dateAfter(m[1], ref); const text = clip(m[0], 240);
  if (d) return Object.assign(d, { text: text.replace(/^[\s.;,]+/, '') });
  if (/\b(within|days|months|weeks)\b/i.test(m[1]) && /\d/.test(m[1])) return { at: '', date: '', time: '', tz: '', written: clip(m[1], 120), text };
  return null;
}
function moneyOf(v, unit){ let n = +s(v).replace(/,/g, ''); if (!isFinite(n)) return NaN; const u = low(unit); if (/^k$/.test(u)) n *= 1e3; else if (/^(m|mm|million)$/.test(u)) n *= 1e6; return n; }

/* one piece of text (the e-mail body, one PDF page, one downloaded document) → fields */
function readPart(t, ref){
  const F = {};
  const put = (k, v, text) => { if (v == null || v === '' || (Array.isArray(v) && !v.length)) return; F[k] = { v, text: text ? clip(text, 300) : '' }; };
  /* project */
  let x = labeled(t, 'project(?: name| title)?|opportunity(?: name)?|(?:bid|solicitation|event) (?:title|name)'); if (x && !/^\d+$/.test(x.v)) put('projectName', clip(x.v.replace(/\s+[-–]\s+(?:bid|invitation).*$/i, ''), 200), x.raw);
  x = labeled(t, '(?:solicitation|bid|project|contract|ifb|itb|rfp|rfq|rfb|tender|reference|event)\\s*(?:no\\.?|number|#)'); if (x) put('projectNumber', x.v.split(/\s{2,}|,|;|\s+[-–]\s+/)[0].slice(0, 40), x.raw);
  if (!F.projectNumber) { const m = /\b(RFP|RFQ|IFB|ITB|RFB|Bid|Solicitation|Project)\s*(?:No\.?|Number|#)?\s*:?\s*#?\s*([A-Z]{0,5}-?\d{2,4}[-\/.]?[\dA-Z]{1,8}(?:-[\dA-Z]{1,6})?)\b/.exec(t); if (m && !/^\d{1,2}$/.test(m[2])) put('projectNumber', m[1].toUpperCase() === 'BID' || /^(solicitation|project)$/i.test(m[1]) ? m[2] : m[1].toUpperCase() + ' ' + m[2], m[0]); }
  x = labeled(t, 'project id|opportunity id|bid id|event id'); if (x) put('platformRef', x.v.slice(0, 60), x.raw);
  x = labeled(t, 'owner|agency|organization|public (?:agency|entity|owner)|issuing (?:agency|organization|department)|buyer|entity|department|awarding authority'); if (x && !EMAIL.test(x.v)) put('owner', clip(x.v, 160), x.raw);
  if (!F.owner) { const m = /\b(?:received|opened|issued|advertised|solicited) by (?:the )?((?:City|County|Town|Village|State|Parish|Board|Department|University|School|Housing|Port|Airport)[A-Za-z.&' ]{2,60}?)(?=,|\.|\s+(?:until|at|in|on|for)\b|\n)/.exec(t) || /\b((?:The )?(?:City|County|Town|Parish) of [A-Z][A-Za-z]+|[A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+){0,3} (?:School District|Public Schools|Housing Authority|County Government|Parish Library|Utilities))\b/.exec(t); if (m) put('owner', one(m[1]).replace(/^The /, ''), m[0]); }
  x = labeled(t, 'general contractor|gc|bidding gc|prime contractor|invited by|inviting company|company'); if (x && !EMAIL.test(x.v.split(',')[0])) put('gcCompany', clip(x.v.split(/,|\s[-–]\s|\(/)[0], 120), x.raw);
  if (!F.gcCompany) { const m = /(?:^|\n|\.\s)\s*([A-Z][\w&.,' ]{2,60}?)\s+(?:has invited you|invites you|is inviting you|would like to invite you|invited you|is requesting (?:your )?(?:bids?|pricing|proposals?))/.exec(t); if (m) put('gcCompany', one(m[1]).replace(/,$/, ''), m[0]); }
  x = labeled(t, '(?:bid |project |procurement |point of )?contact(?: person)?|estimator|project manager|buyer contact|procurement officer|contracting officer');
  if (x) { const parts = x.v.split(/,|\s[|·]\s|\s[-–]\s/).map(one).filter(Boolean); const em = (EMAIL.exec(x.v) || [''])[0], ph = phoneOf(x.v);
    const nm = parts.find(p => !EMAIL.test(p) && !PHONE.test(p) && !CO_RE.test(p) && /^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,3}$/.test(p)) || '';
    const co = parts.find(p => CO_RE.test(p) && !EMAIL.test(p)) || '';
    put('gcContact', nm, x.raw); put('gcEmail', low(em), x.raw); put('gcPhone', ph, x.raw); if (co && !F.gcCompany) put('gcCompany', co, x.raw); }
  if (!F.gcEmail) { x = labeled(t, 'e-?mail'); if (x && EMAIL.test(x.v)) put('gcEmail', low(EMAIL.exec(x.v)[0]), x.raw); }
  if (!F.gcPhone) { x = labeled(t, 'phone|tel(?:ephone)?|office|cell|mobile'); if (x && PHONE.test(x.v)) put('gcPhone', phoneOf(x.v), x.raw); }
  /* the job site */
  x = labeled(t, 'project (?:location|address|site)|job ?site(?: address)?|site address|location|address|project located at');
  if (x && STREET.test(x.v + ' ')) put('address', one(STREET.exec(x.v + ' ')[1]), x.raw);
  else if (x && /,\s*[A-Z]{2}\b/.test(x.v) && !EMAIL.test(x.v)) put('address', clip(x.v, 160), x.raw);
  if (!F.address) { const m = /\b(?:project (?:location|site|address)|located at|job ?site|site of the work|work site)\s*(?:is|:|at)?\s*/i.exec(t); if (m) { const a = STREET.exec(t.slice(m.index, m.index + 260)); if (a) put('address', one(a[1]), t.slice(m.index, m.index + 200)); } }
  if (!F.address) { const re = new RegExp(STREET.source, 'g'); let a; while ((a = re.exec(t))) { const before = t.slice(Math.max(0, a.index - 160), a.index); if (/\b(received|deliver|submit|mail|office|purchasing|attention|attn|clerk|sealed)\b/i.test(before.split(/\n\s*\n/).pop())) continue; put('address', one(a[1]), t.slice(Math.max(0, a.index - 40), a.index + a[0].length)); break; } }
  x = labeled(t, '(?:project |work )?scope(?: of work)?|(?:project )?description|work includes|project summary|summary of work|the work');
  if (x) { const after = t.slice(x.at).split('\n').slice(1), more = []; for (const l of after) { if (!/^\s*[a-z(]/.test(l)) break; more.push(l); if (more.length > 12) break; } put('scope', clip([x.v].concat(more).join(' '), 1500), x.raw); }
  if (!F.scope) { const m = /\b(?:the\s+)?(?:project|work)\s+(?:consists of|includes|will consist of|generally consists of|involves)\b[^\n]{20,900}?(?:\.\s|\n|$)/i.exec(t); if (m) put('scope', clip(m[0], 1500), m[0]); }
  /* trades / CSI */
  x = labeled(t, 'trades?(?:\\(s\\))?(?: requested| invited)?|bid packages?|trade packages?|packages?|scopes? requested|categories|commodity codes?|work categor(?:y|ies)');
  if (x) put('trades', x.v.split(/\s*[;|]\s*|\s*,\s*(?=[A-Z0-9])/).map(one).filter(z => z && z.length < 90).slice(0, 20), x.raw);
  const csi = {}; let m;
  const reS = /\b(\d{2})\s(\d{2})\s(\d{2})\b/g; while ((m = reS.exec(t))) if (CSI_NAMES[m[1]] && !/\b(19|20)\d{2}\b/.test(m[0])) csi[m[1]] = 1;
  const reD = /\bDiv(?:ision)?\.?\s*(\d{1,2})\b/gi; while ((m = reD.exec(t))) { const d = ('0' + m[1]).slice(-2); if (CSI_NAMES[d]) csi[d] = 1; }
  if (Object.keys(csi).length) put('csi', Object.keys(csi).sort().map(d => 'Div ' + d + ' — ' + CSI_NAMES[d]), '');
  /* dates */
  const due = BD.findDue(t, { ref }); if (due && due.due) { const tm0 = s(due.due).slice(11, 16); put('bidDue', { at: due.due, date: s(due.due).slice(0, 10) || due.date, time: tm0, tz: tzLabel(due.tz, tm0), written: BD.snippetAt ? clip(BD.snippetAt(t, due.at), 200) : '' }, BD.snippetAt ? BD.snippetAt(t, due.at) : due.label); }
  let pb = null; try { pb = require('../../../prebid-core.js').parse(t, { ref }); } catch (e) { pb = null; }
  if (pb && pb.at) put('preBid', { at: pb.at, place: s(pb.where).slice(0, 240), mandatory: pb.mandatory === true ? true : pb.mandatory === false ? false : null, written: clip(pb.source, 240) }, pb.source);
  Object.keys(DATE_LABELS).forEach(k => { const d = dateField(t, DATE_LABELS[k], ref); if (d) put(k, d, d.text); });
  if (F.siteVisit && F.preBid && s(F.siteVisit.v.at) === s(F.preBid.v.at)) delete F.siteVisit;   /* the same meeting */
  if (F.siteVisit && !F.siteVisit.v.date) delete F.siteVisit;
  if (F.siteVisit) { const near = t.slice(Math.max(0, t.search(/site (?:visit|walk|tour)|job ?walk|walk-?through/i)), 400); { let mw = { state: '' }; try { mw = require('../../../prebid-core.js').mandWhy(near); } catch (e) {} F.siteVisit.v.mandatory = mw.state === 'mandatory' ? true : mw.state === 'optional' ? false : null; if (mw.says) F.siteVisit.v.says = mw.says; }   /* MANDFIX */ const pl = /\bat\s+([A-Z0-9][^.;\n]{4,120})/.exec(near.replace(/at\s+\d{1,2}(:\d{2})?\s*[ap]\.?m\.?/gi, '')); if (pl) F.siteVisit.v.place = one(pl[1]); }
  const add = []; const reA = /\b(?:(?:last|final)\s+addend(?:um|a)|addend(?:um|a)\s*(?:no\.?|number|#)?\s*(\d{1,3}))\b([^\n.]{0,140})/gi;
  while ((m = reA.exec(t)) && add.length < 12) { const d = BD._t.dateIn(m[2], ref), n = m[1] ? +m[1] : null; if (n != null && add.some(a => a.n === n)) { const a = add.find(z => z.n === n); if (!a.date && d) a.date = d.date; continue; } add.push({ n, date: d ? d.date : '', text: clip(m[0], 160) }); }
  if (add.length) put('addenda', add, '');
  /* requirements */
  m = /\bbid (?:bond|security|guarant(?:ee|y))[^.\n]{0,120}?(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/i.exec(t) || /(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)\)?\s*(?:of the (?:total )?(?:base )?bid(?: amount)?\s*)?(?:as a |for )?(?:bid (?:bond|security))/i.exec(t);
  if (m) put('bidBond', m[1] + '%', findSent(t, /bid (bond|security|guarant)/i, 1)[0] || m[0]); else if (/\bbid (?:bond|security)\b[^.\n]{0,40}\b(required|shall|must)/i.test(t)) put('bidBond', 'required', findSent(t, /bid (bond|security)/i, 1)[0]);
  m = /\bperformance (?:and|&) payment bonds?\b[^.\n]{0,100}/i.exec(t) || /\b(?:payment|performance) bonds?\b[^.\n]{0,100}/i.exec(t);
  if (m && !/\bnot required|no (?:performance|payment)/i.test(m[0])) { const p = /(\d{2,3})\s*(?:%|percent)/.exec(m[0]) || /(\d{2,3})\s*(?:%|percent)[^.\n]{0,40}performance/i.exec(t); put('ppBond', (p ? p[1] + '% ' : '') + (/performance (and|&) payment/i.test(m[0]) ? 'performance & payment bonds' : /payment/i.test(m[0]) ? 'payment bond' : 'performance bond'), m[0]); }
  const ins = findSent(t, /\b(insurance|general liability|cgl|workers'? ?comp|auto(mobile)? liability|umbrella|excess liability|builder'?s risk|professional liability|pollution liability|additional insured)\b/i, 10).filter(z => /\$|\blimit|aggregate|occurrence|additional insured|certificate/i.test(z));
  if (ins.length) put('insurance', ins, ins[0]);
  m = /\bdavis[- ]bacon\b/i.exec(t); const pw = /\bprevailing wages?\b|\bwage (?:rates?|determinations?|decisions?)\b/i.exec(t);
  if (/\bnot subject to (?:prevailing wage|davis)|\bno prevailing wage/i.test(t)) put('prevailingWage', 'No (stated)', findSent(t, /prevailing wage|davis/i, 1)[0]);
  else if (m || pw) put('prevailingWage', (m ? 'Davis-Bacon' : 'Prevailing wage') + (m && pw ? ' / prevailing wage' : ''), findSent(t, /prevailing wage|davis[- ]bacon|wage (rates?|determination)/i, 1)[0]);
  m = /\b(DBE|MBE|WBE|M\/WBE|MWBE|SBE|SDVOSB|HUB(?:Zone)?|minority(?:[- ]owned)?|women[- ]owned|disadvantaged business(?: enterprise)?)\b[^.\n]{0,90}?(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/i.exec(t) || /(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)\s*(?:participation\s+)?(?:goal\s+(?:for\s+)?)?\(?(DBE|MBE|WBE|M\/WBE|MWBE|SBE)\b/i.exec(t);
  if (m) { const pct = /^\d/.test(m[1]) ? m[1] : m[2], who = /^\d/.test(m[1]) ? m[2] : m[1]; put('dbe', pct + '% ' + who.toUpperCase().replace(/^MINORITY.*/, 'minority').replace(/^WOMEN.*/, 'women-owned'), findSent(t, /\b(dbe|mbe|wbe|m\/wbe|sbe|minority|women[- ]owned|disadvantaged)\b/i, 1)[0] || m[0]); }
  else { const d = findSent(t, /\b(dbe|mbe|wbe|m\/wbe|mwbe|sbe|disadvantaged business|minority[- ]owned|women[- ]owned)\b/i, 2); if (d.length) put('dbe', d[0], d[0]); }
  const lic = findSent(t, /\blicens(e|ed|ing|ure)\b/i, 3).filter(z => !/software|plate|driver/i.test(z)); if (lic.length) put('licensing', lic, lic[0]);
  /* how / where the bid goes in */
  const sub = BD.findSubmit(t); let how = '', where = '';
  const portal = /\b(?:submit(?:ted)?|submissions?|upload(?:ed)?|deliver(?:ed)?|respond|responses?|bids?|proposals?)\b[^.\n]{0,80}\b(?:through|via|on|using|in|electronically (?:through|via|on))\s+(?:the\s+)?(bonfire|ion ?wave|opengov|central ?bidding|buildingconnected|planhub|procore|bidnet|demandstar|(?:the\s+)?(?:[a-z]+\s+)?(?:e-?bid(?:ding)?|online|electronic|procurement|vendor|bid)\s+(?:portal|system|site|platform))/i.exec(t);
  const sealed = /\bsealed\s+(?:bids?|proposals?|envelopes?)\b|\bhard cop(?:y|ies)\b|\bdeliver(?:ed)?\s+(?:to|in person)|\bmail(?:ed)?\s+to\b|\bbids? (?:will be )?received (?:at|by)\b/i.exec(t);
  if (sub.method === 'email') { how = 'E-mail'; where = sub.email; }
  else if (portal) { how = 'Online portal (' + one(portal[1]).replace(/^the /i, '') + ')'; }
  if (sealed && !how) { how = 'Sealed hard copy'; const win = t.slice(sealed.index, sealed.index + 500), a = STREET.exec(win); if (a) where = one(a[1]); }
  else if (sealed && how && !/E-mail/.test(how) && /\bhard cop|sealed/i.test(sealed[0])) { const a = STREET.exec(t.slice(sealed.index, sealed.index + 500)); if (a) { how += ' or sealed hard copy'; where = one(a[1]); } }
  x = labeled(t, 'submit (?:bids?|proposals?|quotes?|pricing|to)|bids? (?:due )?to|deliver(?: bids?)? to|send (?:bids?|proposals?) to|submission method|submittal method|method of submission');
  if (x) { if (EMAIL.test(x.v) && !how) { how = 'E-mail'; where = low(EMAIL.exec(x.v)[0]); } else if (!where && STREET.test(x.v + ' ')) where = one(STREET.exec(x.v + ' ')[1]); if (!how && /portal|online|electronic/i.test(x.v)) how = 'Online portal'; }
  if (how) put('submitMethod', how, (portal && portal[0]) || (sealed && t.slice(sealed.index, sealed.index + 200)) || (x && x.raw) || '');
  if (where) put('submitAddress', where, '');
  m = /(?:estimated (?:project |construction |contract )?(?:value|cost|budget|amount|range)|engineer'?s (?:cost )?estimate|construction (?:budget|cost)|project (?:budget|value|size|cost)|budget|estimated value|value)\s*(?:is|of|:|-|–|=)?\s*(?:approximately|approx\.?|about|~|between|up to)?\s*\$\s?([\d,]+(?:\.\d+)?)\s*(k|mm|m|million)?\b(?:\s*(?:-|–|to|and)\s*\$?\s?([\d,]+(?:\.\d+)?)\s*(k|mm|m|million)?\b)?/i.exec(t);
  if (m) { const lo = moneyOf(m[1], m[2] || m[4]), hi = m[3] ? moneyOf(m[3], m[4]) : NaN; if (isFinite(lo) && lo >= 1000) put('estValue', { n: lo, hi: isFinite(hi) ? hi : null, written: one(m[0]) }, m[0]); }
  return F;
}

/* ── one e-mail → each record's bidFull ─────────────────────────────────────── */
const KEYS = ['projectName', 'projectNumber', 'platformId', 'platformRef', 'owner', 'gcCompany', 'gcContact', 'gcEmail', 'gcPhone', 'address', 'scope', 'trades', 'csi',
  'bidDue', 'rfiDue', 'preBid', 'siteVisit', 'addenda', 'start', 'completion', 'award', 'bidBond', 'ppBond', 'insurance', 'prevailingWage', 'dbe', 'licensing', 'submitMethod', 'submitAddress', 'submitLink', 'estValue'];
const MUST = ['bidDue', 'address', 'scope'];
function srcLabel(src){ return src.kind === 'pdf' ? src.name + (src.page ? ' p.' + src.page : '') : src.kind === 'link' ? 'Link: ' + src.name + (src.page ? ' p.' + src.page : '') : src.kind === 'ai' ? 'E-mail (read)' : 'E-mail'; }
function fillFrom(f, F, src){ Object.keys(F).forEach(k => {
  const nv = { v: F[k].v, src: srcLabel(src), kind: src.kind, text: F[k].text };
  /* patch BIDDATE: two documents that give different bid dates — kept so the lead says "⚠ Check bid date" */
  if (k === 'bidDue' && f[k] && f[k].v && nv.v && s(f[k].v.date) && s(nv.v.date) && s(f[k].v.date) !== s(nv.v.date)) {
    const cs = f[k].conflicts = Array.isArray(f[k].conflicts) ? f[k].conflicts : [];
    if (cs.length < 4 && !cs.some(c => c.day === s(nv.v.date))) cs.push({ day: s(nv.v.date), doc: nv.src, text: clip(s(nv.text), 240) });
  }
  if (f[k] == null) f[k] = nv;
  else if (/^(bidDue|rfiDue|preBid|siteVisit|start|completion|award)$/.test(k) && f[k].v && nv.v && !s(f[k].v.time) && s(nv.v.time) && s(f[k].v.date) === s(nv.v.date)) f[k] = Object.assign(nv, { also: f[k].src });   /* the same day, now with its time */
}); }
function pdfPages(buf){ let t = ''; try { t = buf.length <= MAX_READ ? PDF.text(buf, { maxChars: 400000 }) : ''; } catch (e) { t = ''; } return t ? t.split('\f').map(x => s(x)) : []; }

async function geoOf(addr, deps){
  if (!addr || !deps.geocode) return null;
  try { const g = await deps.geocode(addr); return g && isFinite(+g.lat) && isFinite(+g.lng) ? { lat: +g.lat, lng: +g.lng, matched: s(g.matched) } : null; } catch (e) { return null; }
}
function miles(a, b){ const R = 3958.8, r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function cityStateZip(a){ const m = /,\s*([A-Za-z][A-Za-z .]+?),?\s+([A-Z]{2})\.?\s+(\d{5})/.exec(s(a)) || /\b([A-Z][a-z]+(?: [A-Z][a-z]+)?),?\s+([A-Z]{2})\s+(\d{5})/.exec(s(a)); return m ? { city: one(m[1]), state: m[2], zip: m[3] } : null; }

/* deps: { fetch, storeFile, geocode, office, now, have: [file records already kept], fitCtx: async () => ctx, noDownload } */
async function build(mail, recs, deps){
  deps = deps || {}; const at = nowIso(deps), ref = s(mail.date) || at;
  const links = linksIn(mail).map(sortLink), pid = platformIdOf(links);
  const login = links.filter(l => l.type === 'login');
  const have = arr(deps.have).slice(), docs = [], big = [], pages = [], keptLinks = [];
  /* the attachments (already stored by bidPath — their words read here) */
  const parts = [{ src: { kind: 'email', name: 'E-mail' }, text: s(mail.subject) + '\n' + s(mail.text) }];
  const kept = arr(deps.stored);
  arr(mail.files).forEach((f, i) => {
    const hash = f.buf ? sha256(f.buf) : s(f.hash), k = kindOf(f.name, '');
    docs.push({ name: f.name, type: f.type, size: f.size, hash, ref: s(f.ref) || s(kept[i] && kept[i].ref), stored: kept[i] ? kept[i].stored !== false : undefined, from: 'attachment', kind: k.kind, category: k.category, vis: k.vis, addendum: k.addendum || undefined });
    if (f.buf && /pdf/i.test(f.type)) pdfPages(f.buf).forEach((p, i) => { if (p) parts.push({ src: { kind: 'pdf', name: f.name, page: i + 1 }, text: p }); });
    have.push({ hash });
  });
  /* the public document links: downloaded (≤ 50 MB), de-duplicated by SHA-256 */
  const want = links.filter(l => (l.type === 'share' || l.type === 'file' || l.type === 'page') && l.dl).slice(0, MAX_LINKS);
  for (const l of deps.noDownload ? [] : want) {
    const g = await getOne(l, deps);
    if (g.login) { login.push(Object.assign({}, l, { type: 'login', site: l.site || hostOf(l.url).replace(/^www\./, ''), what: 'documents' })); continue; }
    if (!g.buf) { if (l.type !== 'page' || g.big) (g.big ? big : keptLinks).push({ url: l.url, label: l.label || fileOf(l.url) || l.site || hostOf(l.url), why: g.why, size: g.size || undefined }); else keptLinks.push({ url: l.url, label: l.label || hostOf(l.url), why: g.why }); continue; }
    const hash = sha256(g.buf);
    if (have.some(h => h && h.hash === hash)) { docs.forEach(d => { if (d.hash === hash && !d.url) d.alsoAt = l.url; }); continue; }
    const k = kindOf(g.name, l.label); if (k.out) { keptLinks.push({ url: l.url, label: l.label || g.name, why: 'not a bid document (' + g.name + ')' }); continue; }
    const st = deps.storeFile ? await deps.storeFile(g.buf, g.type, g.name) : null;
    if (!st || !st.stored) { keptLinks.push({ url: l.url, label: l.label || g.name, why: 'could not be stored (' + s(st && st.why) + ') — kept as a link' }); continue; }
    have.push({ hash });
    docs.push({ name: g.name, type: g.type, size: g.buf.length, hash, ref: st.ref, from: 'link', url: l.url, site: l.site || hostOf(l.url), kind: k.kind, category: k.category, vis: k.vis, addendum: k.addendum || undefined });
    if (/pdf/i.test(g.type)) pdfPages(g.buf).forEach((p, i) => { if (p) parts.push({ src: { kind: 'link', name: g.name, page: i + 1 }, text: p }); });
    else if (/^text\//.test(g.type)) parts.push({ src: { kind: 'link', name: g.name }, text: g.buf.toString('utf8').slice(0, 60000) });
  }
  links.filter(l => l.type === 'sharepage').forEach(l => keptLinks.push({ url: l.url, label: l.label || l.site, why: l.site + ' folder / page — open it to see every file' }));
  const pdfRead = parts.filter(p => p.src.kind !== 'email').map(p => p.src.name + (p.src.page ? ' p.' + p.src.page : ''));
  /* the e-mail's own words, then each PDF page, then the linked documents: the first one that says it wins */
  const base = {};
  parts.forEach(p => fillFrom(base, readPart(p.text, ref), p.src));
  if (pid) base.platformId = { v: pid, src: 'E-mail link', kind: 'email', text: '' };
  const portalL = login.find(l => /portal|submit|respond|bid|opportunit|event/i.test(l.label + ' ' + l.url)) || login[0];
  if (portalL && (!base.submitMethod || /portal/i.test(s(base.submitMethod.v)))) base.submitLink = { v: portalL.url, src: 'E-mail link', kind: 'email', site: portalL.site, text: portalL.label };
  else { const pub = links.find(l => l.type === 'other' && /submit|respond|upload/i.test(l.label)); if (pub) base.submitLink = { v: pub.url, src: 'E-mail link', kind: 'email', text: pub.label }; }
  /* the e-mail itself: headers + the copy without plan-site links (a crm-files text file) */
  const H = mail.headers || {};
  const head = { from: s(mail.from && mail.from.email), fromName: s(mail.from && mail.from.name), to: arr(mail.to).map(x => x.email).join(', '), cc: arr(mail.cc).map(x => x.email).join(', '),
    date: s(mail.date), subject: s(mail.subject), messageId: s(mail.messageId), replyTo: s(H['reply-to']), id: s(mail.id) };
  let redRef = '';
  if (deps.storeFile) { const body = 'From: ' + (head.fromName ? head.fromName + ' ' : '') + '<' + head.from + '>\nTo: ' + head.to + (head.cc ? '\nCc: ' + head.cc : '') + '\nDate: ' + head.date + '\nSubject: ' + head.subject + (head.messageId ? '\nMessage-ID: ' + head.messageId : '')
      + '\nAttachments: ' + (arr(mail.files).map(f => f.name).join(', ') || 'none') + '\n\n' + redact(s(mail.text)) + (login.length ? '\n\n🔐 Plan-site links in this e-mail (Admins open them in the CRM): ' + login.map(l => l.site).join(', ') : '');
    try { const st = await deps.storeFile(Buffer.from(body, 'utf8'), 'text/plain', 'bid e-mail.txt'); if (st && st.stored) redRef = st.ref; } catch (e) {} }
  recs.forEach(r => { arr(r && r.emails).forEach(e => { if (e && redRef) e.redRef = redRef; }); });
  head.ref = redRef; head.body = clip(redact(s(mail.text)), 6000); head.html = !!s(mail.html);
  const out = [];
  for (const rec of recs) {
    const f = {}; Object.keys(base).forEach(k => { f[k] = Object.assign({}, base[k]); });
    /* what the AI read (the e-mail and its PDFs) fills what the plain reading did not */
    const ai = { projectName: rec.title, projectNumber: rec.bidNumber, owner: rec.owner, gcCompany: rec.gc || (rec.dueToCompany && rec.dueToCompany !== rec.owner ? rec.dueToCompany : ''), gcContact: rec.contact && rec.contact.name, gcEmail: rec.contact && rec.contact.email, gcPhone: rec.contact && rec.contact.phone,
      address: [rec.address, rec.city, rec.state, rec.zip].map(s).filter(Boolean).join(', '), scope: rec.scope, trades: arr(rec.trades).length ? rec.trades : null,
      estValue: rec.estValue ? { n: +rec.estValue, hi: null, written: '' } : null, submitMethod: rec.submitMethod ? ({ email: 'E-mail', portal: 'Online portal', sealed: 'Sealed hard copy', in_person: 'In person' }[rec.submitMethod] || rec.submitMethod) : '', submitAddress: rec.submitWhere && !/^https?:/.test(rec.submitWhere) ? rec.submitWhere : '' };
    if (recs.length > 1) { f.projectName = null; ['address', 'scope', 'trades', 'projectNumber', 'estValue'].forEach(k => { delete f[k]; }); }   /* a digest: the shared words are not this project's */
    Object.keys(ai).forEach(k => { const v = ai[k]; if (v != null && v !== '' && !(Array.isArray(v) && !v.length) && !f[k]) f[k] = { v, src: 'E-mail (read)', kind: 'ai', text: '' }; });
    if (!f.projectName) f.projectName = { v: s(rec.title), src: 'E-mail subject', kind: 'email', text: '' };
    if (rec.bidDue && !f.bidDue) f.bidDue = { v: { at: rec.bidDue, date: rec.bidDue.slice(0, 10), time: rec.bidDue.slice(11), tz: rec.bidDue.length > 10 ? 'Central' : '', written: s(rec.dueSnippet) }, src: 'E-mail', kind: 'email', text: s(rec.dueSnippet) };
    if (rec.preBid && !f.preBid) f.preBid = { v: { at: rec.preBid, place: s(rec.preBidLocation), mandatory: typeof rec.preBidMandatory === 'boolean' ? rec.preBidMandatory : null }, src: 'E-mail', kind: 'email', text: s(rec.preBidSource) };
    /* the lead's own fields: blanks only */
    const v = k => f[k] && f[k].v;
    if (!s(rec.address) && v('address')) { const csz = cityStateZip(v('address')); rec.address = s(v('address')).replace(/,?\s*[A-Za-z .]+,?\s+[A-Z]{2}\s+\d{5}(-\d{4})?\s*$/, '') || s(v('address')); if (csz) { rec.city = rec.city || csz.city; rec.state = rec.state || csz.state; rec.zip = rec.zip || csz.zip; } }
    if (!s(rec.scope) && v('scope')) rec.scope = s(v('scope')).slice(0, 600);
    if (!s(rec.bidNumber) && v('projectNumber')) rec.bidNumber = s(v('projectNumber')).slice(0, 80);
    if (!s(rec.owner) && v('owner')) rec.owner = s(v('owner')).slice(0, 160);
    if (!s(rec.gc) && v('gcCompany') && recs.length === 1) rec.gc = s(v('gcCompany')).slice(0, 160);
    if (!arr(rec.trades).length && (v('trades') || v('csi'))) rec.trades = arr(v('trades')).concat(arr(v('csi'))).slice(0, 12);
    if (rec.estValue == null && v('estValue')) rec.estValue = v('estValue').n;
    if (!s(rec.bidDue) && v('bidDue') && v('bidDue').at) { rec.bidDue = v('bidDue').at; rec.dueSnippet = s(f.bidDue.text).slice(0, 300); }
    else if (s(rec.bidDue).length === 10 && v('bidDue') && s(v('bidDue').at).slice(0, 10) === s(rec.bidDue) && s(v('bidDue').at).length > 10) { rec.bidDue = v('bidDue').at; rec.dueTimeStated = true; rec.dueSnippet = s(f.bidDue.text).slice(0, 300); }   /* the time the ITB gives for the day the e-mail named */
    /* patch BIDDATE: the bid date's words + document, and documents that disagree with it */
    if (s(rec.bidDue) && f.bidDue) { try { const C = require('../../../biddate-core.js'), ck = Object.assign({ flags: [], sentence: '', doc: '', readAt: ref, alts: [] }, rec.bidDueCheck || {});
      if (!s(ck.sentence) && s(f.bidDue.text)) ck.sentence = s(f.bidDue.text); if (!s(ck.doc) || (/^E-mail/.test(ck.doc) && f.bidDue.kind !== 'email' && f.bidDue.kind !== 'ai' && s(f.bidDue.v && f.bidDue.v.date) === s(rec.bidDue).slice(0, 10))) ck.doc = s(f.bidDue.src);
      const day = s(rec.bidDue).slice(0, 10), alts = arr(f.bidDue.conflicts).concat(s(f.bidDue.v && f.bidDue.v.date) && s(f.bidDue.v.date) !== day ? [{ day: s(f.bidDue.v.date), doc: f.bidDue.src, text: clip(s(f.bidDue.text), 240) }] : []).filter(c => c.day !== day);
      if (alts.length) { ck.alts = arr(ck.alts).concat(alts).slice(0, 4); if (ck.flags.indexOf('conflict') < 0) ck.flags = ck.flags.concat(['conflict']); }
      rec.bidDueCheck = C.readRecord(Object.assign(ck, { at: at })); } catch (e) {} }
    if (!s(rec.questionsDue) && v('rfiDue') && v('rfiDue').at) rec.questionsDue = v('rfiDue').at;
    if (!s(rec.preBid) && v('preBid') && v('preBid').at) { rec.preBid = v('preBid').at; rec.preBidLocation = s(v('preBid').place); if (typeof v('preBid').mandatory === 'boolean') rec.preBidMandatory = v('preBid').mandatory; rec.preBidSource = s(f.preBid.text).slice(0, 300) || f.preBid.src; rec.preBidFoundAt = at; rec.preBidAuto = rec.preBid; }
    if (!s(rec.preBid) && v('siteVisit') && v('siteVisit').at) { rec.preBid = v('siteVisit').at; rec.preBidLocation = s(v('siteVisit').place); if (typeof v('siteVisit').mandatory === 'boolean') rec.preBidMandatory = v('siteVisit').mandatory; rec.preBidSource = 'Site visit: ' + s(f.siteVisit.text).slice(0, 280); rec.preBidFoundAt = at; rec.preBidAuto = rec.preBid; }
    if (!s(rec.submitMethod) && v('submitMethod')) rec.submitMethod = /e-?mail/i.test(v('submitMethod')) ? 'email' : /portal/i.test(v('submitMethod')) ? 'portal' : /sealed|hard/i.test(v('submitMethod')) ? 'sealed' : 'other';
    if (!s(rec.submitWhere) && v('submitAddress')) rec.submitWhere = s(v('submitAddress')).slice(0, 200);
    /* where it is (the CRM's address lookup: the Census geocoder) */
    const full = [rec.address, rec.city, rec.state, rec.zip].map(s).filter(Boolean).join(', ');
    let geo = null, mi = null;
    if (full && /\d/.test(rec.address || '')) { geo = await geoOf(full, deps); if (geo) { rec.geoLat = geo.lat; rec.geoLng = geo.lng; const o = deps.office ? await deps.office() : null; if (o) mi = Math.round(miles(o, geo)); } }
    const missing = MUST.filter(k => !(f[k] && (k !== 'bidDue' || (v('bidDue') && v('bidDue').at))) && !(k === 'address' && s(rec.address)) && !(k === 'scope' && s(rec.scope)) && !(k === 'bidDue' && s(rec.bidDue)));
    const bf = { v: 1, at, f, login: login.map(l => { const rm = deps.planRoom ? deps.planRoom(l.url) : null; return { site: l.site, host: hostOf(l.url), url: l.url, label: l.label, what: l.what || 'documents', room: rm || undefined }; }).filter((l, i, a) => a.findIndex(y => y.url === l.url) === i).slice(0, 12),
      docs: docs.slice(0, 60), big: big.slice(0, 20), links: keptLinks.slice(0, 30), pdfRead: pdfRead.slice(0, 200), email: head, emails: [{ subject: head.subject, from: head.from, date: head.date, ref: redRef }],
      missing, history: [], geo: geo ? Object.assign({}, geo, { miles: mi }) : null, platformId: pid };
    /* the fit score (the 🎯 profile, mirrored on the page) and the BuildingConnected size rule */
    try {
      const ctx = deps.fitCtx ? await deps.fitCtx() : {};
      const inp = fitInput(rec, bf);
      bf.fit = FIT.score(inp, ctx); const rt = FIT.route(inp, ctx); bf.route = rt;
      if (rt.sizeUnknown) bf.sizeUnknown = true;
    } catch (e) { bf.fit = null; }
    rec.bidFull = bf;
    rec._bfDocs = docs.filter(d => d.from === 'link').map(d => ({ name: d.name, ref: d.ref, hash: d.hash, size: d.size, type: d.type, kind: d.kind === 'itb' ? 'bid docs' : d.kind, category: d.category, vis: d.vis, addendum: d.addendum || 0,
      section: d.kind === 'addenda' ? 'Addenda' : d.kind === 'specs' ? 'Specs' : d.kind === 'plans' ? 'Plans' : 'Bid documents', via: 'e-mail link', site: d.site, at, by: 'Bid info (e-mail)', id: 'bf' + d.hash.slice(0, 14), label: d.name }))
      .concat(big.map(b => ({ name: b.label, linkOnly: true, why: b.why, size: b.size || 0, url: b.url, at, by: 'Bid info (e-mail)', remote: 'bf:' + b.url })));
    out.push(rec);
  }
  return out;
}
function fitInput(rec, bf){
  const f = (bf && bf.f) || {}, v = k => f[k] && f[k].v;
  const ev = v('estValue');
  return { source: s(rec.source), url: arr(bf && bf.login).map(l => l.url).concat(arr(rec.plansLinks).map(l => s(l && l.url))).join(' '), value: ev ? ev.n : rec.estValue, valueText: ev ? ev.written : '',
    trades: arr(v('trades')).length ? v('trades') : arr(rec.trades), csi: arr(v('csi')), state: s(rec.state), miles: bf && bf.geo ? bf.geo.miles : null, due: s(rec.bidDue),
    gc: s(rec.gc) || s(v('gcCompany')), owner: s(rec.owner) || s(v('owner')), title: s(rec.title), text: [s(rec.scope), s(v('scope'))].join(' '), bidRole: s(rec.bidRole),
    bidBondPct: (/^(\d+(?:\.\d+)?)%/.exec(s(v('bidBond'))) || [])[1], ppBond: !!v('ppBond'), prevailingWage: !!v('prevailingWage') && !/^no/i.test(s(v('prevailingWage'))) };
}

/* ── the same project again ─────────────────────────────────────────────────── */
function nNum(v){ const x = low(v).replace(/^(rfp|rfq|ifb|itb|rfb|bid|no|#)\s*/g, '').replace(/[^a-z0-9]+/g, ''); return x.length >= 4 ? x : ''; }
function nTitle(t){ return low(t).replace(/^((re|fw|fwd)\s*:\s*)+/g, '').replace(/\b(addend(um|a)\s*(no\.?|#)?\s*\d*|bid due extended|extended|date change|revised|reminder|update|q\s*&\s*a|questions and answers|invitation to bid|invitation for bids?|itb|ifb|rfp|rfq|bid notice|project release)\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(the|and|for|bid|bids|project|new|demo)$/.test(w)); }
function jac(a, b){ const A = {}, B = {}; a.forEach(x => { A[x] = 1; }); b.forEach(x => { B[x] = 1; }); const all = Object.keys(Object.assign({}, A, B)); return all.length ? all.filter(x => A[x] && B[x]).length / all.length : 0; }
function nOwner(v){ return low(v).replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function preMatch(items, rec){
  const bf = rec && rec.bidFull; if (!bf) return null;
  const pid = s(bf.platformId), num = nNum(rec.bidNumber || (bf.f.projectNumber && bf.f.projectNumber.v)), tk = nTitle(rec.title), ow = nOwner(rec.owner || (bf.f.owner && bf.f.owner.v));
  let best = null;
  for (const it of arr(items)) {
    if (!it || !it.id || it.id === rec.id || it.stub || it.status === 'merged' || it.origin === 'website' || it.origin === 'brain' || it.origin === 'portal') continue;
    const ib = it.bidFull || {};
    if (pid && s(ib.platformId) === pid) return { item: it, how: 'platform project id' };
    if (num && (nNum(it.bidNumber) === num || nNum(ib.f && ib.f.projectNumber && ib.f.projectNumber.v) === num)) return { item: it, how: 'solicitation / project #' };
    const io = nOwner(it.owner || (ib.f && ib.f.owner && ib.f.owner.v));
    if (ow && io && ow === io && tk.length && jac(tk, nTitle(it.title)) >= 0.6 && !best) best = { item: it, how: 'project name + agency' };
  }
  return best;
}
/* after upsert(): this e-mail's bidFull onto the lead it landed on (a later e-mail: changes kept as history) */
const WATCH = { bidDue: 'Bid due', rfiDue: 'Questions due', preBid: 'Pre-bid', siteVisit: 'Site visit', addenda: 'Addenda', start: 'Start', completion: 'Completion', award: 'Award',
  scope: 'Scope', submitMethod: 'Submission', submitAddress: 'Submit to', bidBond: 'Bid bond', estValue: 'Value', address: 'Address' };
function vKey(v){ if (v && typeof v === 'object' && !Array.isArray(v)) return JSON.stringify(v.at !== undefined ? [v.at, v.place || '', v.mandatory == null ? '' : v.mandatory] : v.n !== undefined ? [v.n, v.hi] : v); return JSON.stringify(v); }
/* patch BFOTHERGC: ONE project, several GCs (BIDMERGE: the lead keeps every GC with its own due, the lead's bid due is the EARLIEST).
   Another GC's plain invitation is not a change to the first GC's: it only fills blanks. (Before: its later date moved the lead's bid
   due past the first GC's, and its other wording flagged "Addendum / date change".) An addendum / extension still changes the facts. */
const CHANGE_RE = /addend|revis|extend|extension|postpon|re-?schedul|clarif|\bchange|\bmoved\b|\bupdate/i;
function otherGc(hit, rec, nw){
  const gs = arr(hit.gcs); if (gs.length < 2 || rec.addendum || CHANGE_RE.test(s(nw.email && nw.email.subject))) return false;
  const k = BM.gcOf(rec).key; return gs[0].key !== k && gs.some(g => g && g.key === k);
}
/* the project's earliest due, this e-mail's new date counted (a due that has passed counts only when the new one has too) */
function earliestDue(hit, rec, nd, today){
  const k = BM.gcOf(rec).key, open = d => s(d).slice(0, 10) >= today;
  return BM.earliest([nd].concat(arr(hit.gcs).filter(g => g && g.key !== k && s(g.due) && (open(g.due) || !open(nd))).map(g => s(g.due)))) || nd;
}
/* the same street written another way ("Rd" / "Road", a comma, no suite) is the same address */
function sameAddr(a, b){ const flat = v => s(v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (flat(a) === flat(b)) return true; const x = BM.streetOf(a), y = BM.streetOf(b); return !!x && (!y || x === y); }
function afterUpsert(items, o, rec, deps){
  const nw = rec && rec.bidFull; if (!nw || !o || !o.id) return { changed: false };
  const hit = arr(items).find(x => x && x.id === o.id); if (!hit) return { changed: false };
  const t = nowIso(deps);
  if (o.action === 'added') { hit.bidFull = nw; delete hit._bfDocs; return { changed: false }; }
  if (o.action === 'dismissed-repeat') return { changed: false };
  const old = hit.bidFull && hit.bidFull.f ? hit.bidFull : { v: 1, at: s(hit.receivedAt), f: {}, login: [], docs: [], big: [], links: [], pdfRead: [], emails: [], history: [], missing: [] };
  if (arr(old.emails).some(e => e && s(e.subject) === s(nw.email.subject) && s(e.date) === s(nw.email.date))) { hit.bidFull = old; return { changed: false }; }   /* the very same e-mail again */
  const changed = [], hist = arr(old.history).slice(), other = otherGc(hit, rec, nw);   /* patch BFOTHERGC */
  Object.keys(nw.f).forEach(k => {
    const a = old.f[k], b = nw.f[k]; if (!b || b.v == null || b.v === '') return;
    if (!a || a.v == null || a.v === '') { old.f[k] = b; return; }
    if (k === 'addenda' || k === 'insurance' || k === 'licensing' || k === 'trades' || k === 'csi') {
      const seen = {}; const merged = arr(a.v).concat(arr(b.v)).filter(x => { const z = JSON.stringify(x); if (seen[z]) return false; seen[z] = 1; return true; }).slice(0, 30);
      if (merged.length > arr(a.v).length) { if (k === 'addenda') { changed.push(k); hist.push({ at: t, k, label: WATCH[k], old: a.v, new: merged, via: s(nw.email.subject).slice(0, 160), src: b.src }); } old.f[k] = Object.assign({}, b, { v: merged }); }
      return;
    }
    if (vKey(a.v) === vKey(b.v) || other || (k === 'address' && sameAddr(a.v, b.v))) return;   /* patch BFOTHERGC */
    if (!WATCH[k]) return;   /* the match keys and the project's own facts stay; only the dates, scope, submission and requirements move */
    hist.push({ at: t, k, label: WATCH[k] || k, old: a.v, oldSrc: a.src, new: b.v, src: b.src, via: s(nw.email.subject).slice(0, 160) });
    old.f[k] = b; if (WATCH[k]) changed.push(k);
  });
  old.history = hist.slice(-80);
  old.login = arr(nw.login).concat(arr(old.login)).filter((l, i, a) => a.findIndex(y => y.url === l.url) === i).slice(0, 12);   /* the newer e-mail's plan-room state first */
  old.docs = arr(old.docs).concat(arr(nw.docs).filter(d => !arr(old.docs).some(x => x.hash && x.hash === d.hash))).slice(-80);
  old.big = arr(old.big).concat(arr(nw.big).filter(d => !arr(old.big).some(x => x.url === d.url))).slice(-30);
  old.links = arr(old.links).concat(arr(nw.links).filter(d => !arr(old.links).some(x => x.url === d.url))).slice(-40);
  old.pdfRead = arr(old.pdfRead).concat(arr(nw.pdfRead)).slice(-200);
  old.emails = arr(old.emails).concat(arr(nw.emails)).slice(-30); old.email = old.email || nw.email;
  if (nw.geo && !old.geo) old.geo = nw.geo; if (nw.platformId && !old.platformId) old.platformId = nw.platformId;
  old.missing = MUST.filter(k => !(old.f[k] && old.f[k].v) && !(k === 'address' && s(hit.address)) && !(k === 'scope' && s(hit.scope)) && !(k === 'bidDue' && s(hit.bidDue)));
  old.at = t;
  let dueMove = null;
  if (changed.length) {
    old.flag = { at: t, text: '📣 Addendum / date change — ' + changed.map(k => WATCH[k]).join(', '), keys: changed, via: s(nw.email.subject).slice(0, 160) };
    hit.flag = old.flag.text.slice(0, 200);
    let nd = nw.f.bidDue && nw.f.bidDue.v && s(nw.f.bidDue.v.at); if (nd && arr(hit.gcs).length > 1 && !hit.bidDueManual) nd = earliestDue(hit, rec, nd, t.slice(0, 10));   /* patch BFOTHERGC: never past another GC's due */
    if (changed.indexOf('bidDue') >= 0 && nd && nd !== s(hit.bidDue)) {
      if (hit.bidDueManual) { const hb = hist.filter(h => h.k === 'bidDue').pop(); if (hb) { hb.kept = true; hb.note = 'Kept the bid due a person set (' + s(hit.bidDue) + ') — check the new date'; old.history = hist.slice(-80); }
        hit.history = arr(hit.history).concat([{ at: t, type: 'due', text: ('📅 Kept bid due ' + s(hit.bidDue) + ' (a person set it) — the e-mail "' + s(nw.email.subject).slice(0, 80) + '" says ' + nd).slice(0, 300) }]).slice(-40); }
      else { dueMove = { from: s(hit.bidDue), to: nd, why: '📣 Addendum / date change' }; hit.bidDueWas = s(hit.bidDue); hit.bidDue = nd; hit.bidDueAt = t; hit.bidDueBy = 'Bid update e-mail';
        hit.history = arr(hit.history).concat([{ at: t, type: 'due', text: ('📅 Bid due ' + (dueMove.from || 'none') + ' → ' + nd + ' (' + s(nw.email.subject).slice(0, 80) + ')').slice(0, 300) }]).slice(-40); }
    }
    const nq = nw.f.rfiDue && nw.f.rfiDue.v && s(nw.f.rfiDue.v.at); if (changed.indexOf('rfiDue') >= 0 && nq) hit.questionsDue = nq;
    const np = nw.f.preBid && nw.f.preBid.v; if (changed.indexOf('preBid') >= 0 && np && s(np.at) && !s(hit.preBidBy) && hit.preBidCleared !== true) { hit.preBid = s(np.at); if (s(np.place)) hit.preBidLocation = s(np.place); if (typeof np.mandatory === 'boolean') hit.preBidMandatory = np.mandatory; hit.preBidSource = ('📣 ' + s(nw.email.subject)).slice(0, 300); hit.preBidFoundAt = t; hit.preBidAuto = hit.preBid; }
  }
  try { if (deps && deps.fitCtx && deps._ctx) { old.fit = FIT.score(fitInput(hit, old), deps._ctx); } } catch (e) {}
  hit.bidFull = old;
  return { changed: true, keys: changed, dueMove };
}

/* the panel's labels (the page keeps its own copy) */
const LABELS = { projectName: 'Project', projectNumber: 'Solicitation / project #', platformId: 'Platform project id', platformRef: 'Platform reference', owner: 'Owner / agency', gcCompany: 'GC', gcContact: 'GC contact', gcEmail: 'GC e-mail', gcPhone: 'GC phone',
  address: 'Job site', scope: 'Description / scope', trades: 'Trades', csi: 'CSI divisions', bidDue: 'Bid due', rfiDue: 'RFI / questions due', preBid: 'Pre-bid meeting', siteVisit: 'Site visit', addenda: 'Addenda', start: 'Project start',
  completion: 'Completion', award: 'Award', bidBond: 'Bid bond', ppBond: 'Performance / payment bond', insurance: 'Insurance', prevailingWage: 'Prevailing wage', dbe: 'DBE / MBE / WBE', licensing: 'Licensing', submitMethod: 'How to submit',
  submitAddress: 'Submit to', submitLink: 'Submission link', estValue: 'Estimated value / budget' };

module.exports = { build, preMatch, afterUpsert, forRole, scrub: scrubLinks, redact, siteOf, linksIn, sortLink, platformIdOf, readPart, fitInput, KEYS, MUST, LABELS, MAX_FILE, SITES, _t: { getOne, dateAfter, labeled, STREET, cityStateZip, miles, nTitle, nNum } };
