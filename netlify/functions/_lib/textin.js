/* ============================================================================
   GrayCo — 📱 TEXT IT IN (patch TEXTIN).   netlify/functions/_lib/textin.js

   Owner 12/9: "I should be able to text plans, documents, whatever I want into the GrayCo text too" — the same way e-mailing
   bids@ works (patch BIDPDF, _lib/biddocs.js).

   Called by missed-call.js (the Twilio "A message comes in" webhook, signature already checked there) for every text in,
   right after STOP / blocked numbers / the Owners' commands and BEFORE the staff text commands (clock-out, lead codes …).

   WHO: the sender's phone is the phone / cell on exactly ONE active GrayCo staff record (users list; a @grayco-cs.com address,
     not a sub / customer / vendor / marketing profile — by role, never a name). Anyone else → null: the text goes on exactly as
     before (customers, subs, leads, unknown numbers — nothing new is ever sent to them).

   A STAFF TEXT WITH FILES (MMS: photos, PDFs, any file Twilio passes on):
     · each file is downloaded server-side from Twilio (Basic auth: the account SID + token) and kept like every CRM file:
       crm-files/<sha256>.<ext> (bid-inbox.js storeFile). Twilio's limits: at most 10 files and 5 MB in all per text (carriers
       often shrink photos); a file that does not come whole is said plainly in the answer.
     · WHERE IT GOES — exact evidence only, never a guess. The words of this text, else the texts this person sent in the last
       10 minutes (newest first), else the place their previous texted-in files went in those 10 minutes:
         a CRM job     its PO / job number, its street address (house number + street name), its customer's full name, its
                       full job name;
         a bid job     _lib/bidshow.js exactJob (the bid id, PO, full project name, street, plan-room link) — as bids@ does;
         a lead        its 4-character code (the one on lead texts) or its street / full name;
         a receipt     the word "receipt" → the receipts intake (the same as e-mailing receipts@: read, placed on its job by
                       PO / address, waits in the office's review — _lib/money-mail.js fromEmail);
         General       the word "general" ("general", "for general", "general files") → kept as General files.
       Two different places named, or none → "📱 Texted in" (the CRM's inbox: open each file, "Attach to job / bid / lead…")
       + ONE Office To-Do for that text. A bid job linked to the named CRM job counts once (plans / specs words → the bid job).
     · ON A JOB: the files are on the job (🔒 staff only until someone adds them to the job's Documents and shares them),
       the job's Job Messages + 💬 timeline say "📱 texted in <date> by <name>", and the job's PM / estimator get the usual
       in-CRM notice (🔔 For you — routing: _lib/route.js 'portal_message', the owner's setting; nobody → the office).
       A bid job: subportal.js bdAttach (the bid site's Plans & Documents, 🔒 GrayCo only until shared, the job's log).
     · ONE short answer back to the sender only (an immediate answer to their own text, any hour):
         "GrayCo: Got 3 files → Bell Tower Hunting Club — Plans & Documents (🔒 staff only)."
         "GrayCo: Got it — not sure which job, it's in 📱 Texted in. Text the PO or street address in the next 10 min to file it."
       Never to a phone that texted STOP. When the background run is late (> 10 min) inside the person's quiet hours
       (_lib/staffquiet.js: employees 6 PM–7 AM, Owners until 9 PM) nothing is texted.
   A STAFF TEXT WITHOUT FILES: remembered for 10 minutes as context (by the person's e-mail — no phone numbers kept) and
     otherwise goes on exactly as before — UNLESS files they texted in the last 10 minutes are waiting in 📱 Texted in and this
     text names exactly one place: then those files are filed there, one answer, and the text is done.
   STORE: gc_kv "gc_textin" (newest 400; staff read it through textin.js) — { id, at, by: { email, name }, text, ctx, files,
     skipped, status: filed | unfiled | done, target: { kind, id, title, why }, ... }. Context: the service-only
     gc_lead_inbox_kv "gc_textin_ctx".
   Tests: tools/tests/test_TEXTIN.mjs swaps _D.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_textin', CTX = 'gc_textin_ctx', KEEP = 400, WINDOW_MS = 10 * 60e3;
const MAX_FILES = 10, MAX_TOTAL = 5 * 1024 * 1024;   /* Twilio MMS: 10 media, 5 MB per message */
const LIMIT_TEXT = 'Texts carry at most 10 files and 5 MB in all (phones often shrink photos) — e-mail big plans to bids@ or upload them in the CRM.';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function env(k){ return s(process.env[k]); }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function site(){ return (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 16); }
function norm(t){ return ' ' + low(t).replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function md(iso){ const d = new Date(iso); try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric' }).format(d); } catch (e) { return iso.slice(5, 10); } }
function hm(iso){ const d = new Date(iso); try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }).format(d).replace(/\s/g, '').toLowerCase(); } catch (e) { return iso.slice(11, 16); } }
function core(){ return require('../portal.js')._core; }
function L(){ return require('../bid-inbox.js')._lib; }
function MC(){ return require('../missed-call.js')._test; }
function PT(){ return require('./pmtext.js'); }   /* patch PMTEXT */

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  people: async () => obj(await core().kvRead(['users'])),
  data: async () => obj(await core().kvRead(['projects', 'leads', 'gc_deleted_projects', 'users'])),
  bidJobs: async () => { try { return await L().portalJobs(); } catch (e) { return []; } },
  /* one Twilio media file (Basic auth — the account's own credentials; the redirect to Twilio's file store drops the header) */
  media: async url => {
    const sid = env('TWILIO_ACCOUNT_SID'), tok = env('TWILIO_AUTH_TOKEN');
    if (!/^https:\/\/api\.twilio\.com\//.test(s(url))) return { ok: false, why: 'not a Twilio file' };
    const r = await fetch(url, { headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + tok).toString('base64') }, redirect: 'follow' });
    if (!r.ok) return { ok: false, why: 'Twilio ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer());
    return { ok: true, buf, type: low(s(r.headers && r.headers.get && r.headers.get('content-type')).split(';')[0]) };
  },
  store: (buf, type, name) => L().storeFile(buf, type, name),
  listRead: async key => { const r = await core().kvListRead(key); return r ? r.list : []; },
  listUpdate: (key, f) => core().kvListUpdate(key, f),
  kvGet: k => L().kvGet(k),
  kvCas: (k, f) => L().kvCas(k, f),
  optedOut: async ph => { try { return !!(await MC().stateGet()).optout[phone10(ph)]; } catch (e) { return false; } },
  sms: (ph, body, from) => require('./custquiet.js').run('staff', () => MC().sendSms(ph, body, from), { answer: true }),
  quiet: async (email, ms) => { try { return await require('./staffquiet.js').isQuietFor(email, ms); } catch (e) { return false; } },
  bdAttach: (jobId, files, meta) => require('../subportal.js')._hub.bdAttach(jobId, files, meta),
  comms: (pid, o) => require('./comms.js').addMessage(pid, o),
  leadlog: (leadId, entry) => require('./leadlog.js').add(require('./leadlog.js').tok(leadId), entry),
  officeTodo: (id, label, note, extra) => core().officeTodo(id, label, note, extra),
  notifyTo: async emails => { try { return (await require('./route.js').routeNow('portal_message', { job: emails })).to; } catch (e) { return emails; } },
  receipt: async mail => require('./money-mail.js').fromEmail(mail, 'receipt', require('./money-box.js').moneyDeps((b, t, n) => L().storeFile(b, t, n), { via: '📱 text' })),
  /* patch PMTEXT */
  alertCells: async () => { const v = obj(await L().kvGet('gc_sms_alerts')), o = {}; Object.keys(obj(v.people)).forEach(e => { const d = phone10(obj(v.people[e]).phone); if (d.length === 10) o[low(e)] = d; }); return o; },
  /* a paper's words: the PDF's own (pdftext), a scan by the existing AI reader when it is set up (doc-post textOf) */
  readText: async (buf, ext, type) => { try { return await require('../doc-post.js')._t.textOf(buf, ext, type); } catch (e) { return { text: '' }; } },
  loadRef: async ref => require('./invmail.js').loadRef(ref),
  /* one job document = its own gc_kv row "doc:<id>" (how the CRM syncs every document: each computer pulls new rows); never over one */
  docRow: async rec => { const r = await L().sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ key: 'doc:' + rec.id, value: rec, updated_at: new Date(_D.now()).toISOString() }) }); return !!(r && r.ok); },
  photoAdd: rec => core().photoRecAdd(rec),
  money: async (mail, kind) => require('./money-mail.js').fromEmail(mail, kind, require('./money-box.js').moneyDeps((b, t, n) => L().storeFile(b, t, n), { via: '📱 text' })),
  textNote: async row => { const w = await core().kvListUpdate('gc_text_notes', l => l.some(x => x && x.id === row.id) ? null : { list: l.concat([row]).slice(-1000), check: l2 => l2.some(x => x && x.id === row.id) }); return !!(w && w.ok); },
  handOff: async params => {
    const base = (env('URL') || env('DEPLOY_PRIME_URL')).replace(/\/$/, ''), key = env('TWILIO_AUTH_TOKEN');
    if (!base || !key || env('TEXTIN_INLINE') === '1') return false;
    const raw = JSON.stringify({ type: 'textin', p: params }), ts = String(Date.now());
    try { const r = await fetch(base + '/.netlify/functions/textin-background', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ti-ts': ts, 'x-ti-sig': sigOf(ts, raw) }, body: raw }); return r.status === 202 || r.ok; }
    catch (e) { return false; }
  }
};
function sigOf(ts, raw){ return crypto.createHmac('sha256', 'textin-handoff:' + env('TWILIO_AUTH_TOKEN')).update(ts + '.' + raw, 'utf8').digest('hex'); }
function handoffOk(headers, raw, nowMs){
  const h = {}; Object.keys(headers || {}).forEach(k => { h[low(k)] = s(headers[k]); });
  const ts = h['x-ti-ts'], got = h['x-ti-sig'];
  if (!env('TWILIO_AUTH_TOKEN') || !ts || !got || Math.abs((nowMs || Date.now()) - parseInt(ts, 10)) > 120000) return false;
  const want = sigOf(ts, raw);
  return want.length === got.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

/* ── who: ONE active GrayCo staff record with this phone (role gate: never a sub / customer / vendor / marketing profile) ── */
const EXTERNAL = /\b(sub|subcontractor|customer|client|vendor|supplier|homeowner|marketing|agency|portal)\b/i;
function isStaffUser(u){
  if (!u || !staffEmail(u.email)) return false;
  let active = true; try { active = require('./people.js').isActive(u); } catch (e) { active = u.active !== false; }
  if (!active) return false;
  if (EXTERNAL.test([u.role, u.profile, u.type, u.kind].map(s).join(' ')) || u.isSub || u.isCustomer || u.marketing === true) return false;
  return true;
}
/* patch PMTEXT: every number on the record (STAFFPHONE — phone, cell, mobile, cellPhone, smsPhone, notifyPhone, textPhone, workPhone,
   phoneNumber, profile.*) and the person's 🔔 "📱 Cell for texts" (cells: { email: 10 digits }, gc_sms_alerts) */
function phonesOf(u, cells){
  const SP = require('./staffphone.js'), out = SP.FIELDS.map(f => phone10(u[f]));
  const pr = u.profile && typeof u.profile === 'object' ? u.profile : null; if (pr) ['phone', 'cell', 'mobile'].forEach(f => out.push(phone10(pr[f])));
  const c = cells && staffEmail(u.email) ? phone10(cells[low(u.email)]) : ''; if (c) out.push(c);
  return out.filter(d => d.length === 10);
}
function staffOf(users, ph, cells){
  ph = phone10(ph); if (ph.length !== 10) return null;
  const hits = arr(users).filter(u => phonesOf(u, cells).indexOf(ph) >= 0);
  const staff = hits.filter(isStaffUser), emails = Array.from(new Set(staff.map(u => low(u.email))));
  if (emails.length !== 1 || hits.some(u => !isStaffUser(u) && low(u.email) !== emails[0])) return null;   /* shared / ambiguous phone: not this */
  const u = staff[0];
  return { email: emails[0], name: s(u.name) || emails[0], role: s(u.role), id: s(u.id), pm: PT().canFile(u) };   /* PMTEXT: may file each item by text (by role) */
}
/* the sender (the people list + the 🔔 alerts cells) */
async function whoIs(ph){
  let users = []; try { users = (await _D.people()).users; } catch (e) { return null; }
  let cells = {}; try { cells = obj(await _D.alertCells()); } catch (e) { cells = {}; }
  return staffOf(users, ph, cells);
}

/* ── where: exact evidence only ── */
const DOCWORDS = /\b(plans?|drawings?|specs?|specifications?|addend(?:um|a)|bid (?:form|documents?|set)|blueprints?)\b/i;
const RECEIPT = /\b(receipts?|rcpts?)\b/i;
const SPEND = /\b(expens(?:e|es|ed)|spent|bought|purchased)\b/i;   /* patch TEXTRECEIPT: a photo with these words is a receipt too */
const GENERAL = /(^|\s)(general|for general|general files?|general docs?)(\s|$|[.!])/i;
const SUF = /^(st|street|rd|road|dr|drive|ave|avenue|ln|lane|ct|court|blvd|boulevard|way|pl|place|pkwy|parkway|hwy|highway|cir|circle|trl|trail|cv|cove|ter|terrace|loop|pike)$/i;
function streetKey(a){ const m = /^\s*(\d{1,6})\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?([A-Za-z0-9]+)(?:\s+([A-Za-z]+))?/.exec(s(a)); if (!m || /^\d+$/.test(m[2]) || SUF.test(m[2])) return ''; return norm(m[1] + ' ' + m[2]); }
function jobDead(p, dead){ return !p || p.id == null || !s(p.id) || dead[s(p.id)] || p.deleted === true || p._deleted === true || !!s(p.mergedInto) || /^(lost|dead|cancell?ed|declined|deleted|void|merged)$/i.test(s(p.status)); }
function liveJobs(data){ const dead = {}; (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(x => { dead[s(x && typeof x === 'object' ? x.id : x)] = 1; }); return arr(data.projects).filter(p => !jobDead(p, dead)); }
function openLeads(data){ let ok = l => !!l && !l.deleted; try { ok = require('./leadscore.js').openLead || ok; } catch (e) {} return arr(data.leads).filter(l => { try { return ok(l); } catch (e) { return false; } }); }
function fullName(v){ const n = norm(v).trim(); return n.split(' ').filter(w => w.length >= 2).length >= 2 && n.length >= 6 ? ' ' + n + ' ' : ''; }
function leadCode(id){ const h = crypto.createHash('sha256').update(s(id)).digest('hex'), A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 4; i++) c += A[parseInt(h.slice(i * 2, i * 2 + 2), 16) % A.length]; return c; }   /* smsalert.js lsaCode */
function jobTitle(p){ return s(p.name || p.client || p.address) || 'job'; }
function jobPO(p){ return s(p.autoPO || p.po || p.poNumber); }
/* every place this one text names → [{ kind, id, title, why, raw }] */
function hitsIn(text, ctx){
  const raw = noLinks(text), nh = norm(raw), out = [];   /* TEXTJOB: links out first */
  if (!s(raw)) return out;
  const JM = require('./jobmatch.js'), T = JM.poTokens(raw);
  const add = (kind, id, title, why, x) => { const h = out.find(o => o.kind === kind && o.id === id); if (h) { if (h.why.indexOf(why) < 0) h.why.push(why); return; } out.push({ kind, id, title, why: [why], raw: x }); };
  ctx.jobs.forEach(p => {
    const nums = JM.jobNums(p).filter(k => T[k]); if (nums.length) add('job', s(p.id), jobTitle(p), 'PO ' + nums[0], p);
    const sk = streetKey(p.address || p.jobAddress || p.siteAddress); if (sk && nh.indexOf(sk) >= 0) add('job', s(p.id), jobTitle(p), 'address ' + sk.trim(), p);
    const cn = fullName(p.client || p.customer || p.clientName); if (cn && nh.indexOf(cn) >= 0) add('job', s(p.id), jobTitle(p), 'customer ' + cn.trim(), p);
    const jn = fullName(p.name); if (jn && jn.trim().length >= 8 && nh.indexOf(jn) >= 0) add('job', s(p.id), jobTitle(p), 'job name', p);
  });
  /* the full street with its suffix (jobmatch: Rd = Road …) — one certain job */
  try { const m = JM.match({ text: raw }, ctx.jobs); if (m && m.certain && m.by === 'address') { const p = ctx.jobs.find(x => s(x.id) === m.pid); if (p) add('job', s(p.id), jobTitle(p), m.why, p); } } catch (e) {}
  try { const BS = require('./bidshow.js'), m = BS.exactJob({ id: 'text', subject: raw, text: '', files: [] }, ctx.bids); if (m) { const b = ctx.bids.find(j => s(j.id) === s(m.jobId)) || {}; add('bid', s(m.jobId), s(m.jobTitle) || s(b.title) || 'bid job', m.why.join(' + '), b); } } catch (e) {}
  const codes = {}; (raw.match(/\b[A-Z0-9]{4}\b/g) || []).forEach(c => { if (/\d/.test(c) || /\blead\s+[A-Za-z0-9]{4}\b/i.test(raw)) codes[c] = 1; });
  (raw.match(/\blead\s+([A-Za-z0-9]{4})\b/gi) || []).forEach(x => { codes[x.slice(-4).toUpperCase()] = 1; });
  ctx.leads.forEach(l => {
    const t = s(l.name || l.client || l.customer || l.title) || 'lead';
    if ([leadCode(l.id), s(l.lsaCode), s(l.code)].filter(c => /^[A-Z0-9]{4}$/.test(c)).some(c => codes[c])) add('lead', s(l.id), t, 'lead code', l);
    const sk = streetKey(l.address || l.jobAddress); if (sk && nh.indexOf(sk) >= 0) add('lead', s(l.id), t, 'address ' + sk.trim(), l);
    const cn = fullName(l.client || l.customer || l.contactName || l.name); if (cn && nh.indexOf(cn) >= 0) add('lead', s(l.id), t, 'name ' + cn.trim(), l);
  });
  return out;
}
/* the ONE place a text names, or { unsure, cands } / null (nothing named) */
function decide(text, ctx){
  let hits = hitsIn(text, ctx);
  if (!hits.length) return null;
  /* one place counted once: a bid job linked to the named CRM job; a lead that became the named job */
  const jobs = hits.filter(h => h.kind === 'job');
  if (jobs.length === 1) {
    const J = jobs[0], linkedBid = h => h.kind === 'bid' && [s(h.raw && h.raw.raw && h.raw.raw.crmProjectId), s(h.raw && h.raw.crmProjectId)].indexOf(J.id) >= 0;
    const linkedLead = h => h.kind === 'lead' && (s(J.raw.leadId) === h.id || s(h.raw.projectId || h.raw.pid || h.raw.convertedTo) === J.id);
    const bid = hits.filter(linkedBid);
    if (bid.length === 1 && DOCWORDS.test(text)) hits = hits.filter(h => h.kind !== 'job' && !linkedLead(h));
    else hits = hits.filter(h => !linkedBid(h) && !linkedLead(h));
  }
  if (hits.length === 1) { const h = hits[0]; return { kind: h.kind, id: h.id, title: h.title, why: h.why.join(' + ') }; }
  return { unsure: true, why: hits.length + ' places named', cands: hits.slice(0, 6).map(h => ({ kind: h.kind, id: h.id, title: h.title, why: h.why.join(' + ') })) };
}
function intent(text){ if (RECEIPT.test(text) || SPEND.test(text)) return 'receipt'; if (GENERAL.test(' ' + text + ' ')) return 'general'; return ''; }

/* ── context (last 10 minutes, by e-mail) ── */
async function ctxRead(email){
  let v = {}; try { v = obj(await _D.kvGet(CTX)); } catch (e) { v = {}; }
  const cut = _D.now() - WINDOW_MS;
  return arr(v[low(email)]).filter(x => Date.parse(x.at || 0) >= cut);
}
async function ctxAdd(email, row){
  const cut = _D.now() - WINDOW_MS, e = low(email);
  try { await _D.kvCas(CTX, v => { const o = obj(v); Object.keys(o).forEach(k => { o[k] = arr(o[k]).filter(x => Date.parse(x.at || 0) >= cut); if (!o[k].length) delete o[k]; });
    const l = arr(o[e]); if (row.sid && l.some(x => x.sid === row.sid)) return undefined; o[e] = l.concat([row]).slice(-8); return o; }); } catch (e2) {}
}

/* patch TEXTJOB: the job / lead this person just texted in (stafflead.js) — what they text in the next 10 minutes with no place named is its */
async function ctxPlace(email, target, sid){ await ctxAdd(email, { at: new Date(_D.now()).toISOString(), body: '', sid: 'place_' + s(sid), place: { kind: s(target.kind), id: s(target.id), title: s(target.title) } }); }
function noLinks(t){ return s(t).replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' '); }   /* a link's own numbers and words name no job */
/* the words name a street address or a PO the CRM does not know: never guessed from the texts before */
const STREET = /\b\d{1,6}\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?(?:[A-Za-z][A-Za-z'’.-]*\s+){1,3}(?:st|street|rd|road|dr|drive|ave|avenue|ln|lane|ct|court|blvd|boulevard|way|pl|place|pkwy|parkway|hwy|highway|cir|circle|trl|trail|cv|cove|ter|terrace|loop|pike)\b/i, POLIKE = /\b(?:po|p\.o\.)\s*#?\s*[a-z]?-?\d{3,6}\b|^\s*[A-Za-z]-?\d{4}\b/i;
function namesPlace(t){ t = noLinks(t); return STREET.test(t) || POLIKE.test(t); }

/* ── a file's name: "Texted 12-9 3.41pm photo 1.jpg" ── */
const EXT = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/tiff': 'tif', 'image/bmp': 'bmp',
  'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/3gpp': '3gp', 'video/quicktime': 'mov', 'audio/amr': 'amr', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'text/vcard': 'vcf', 'text/x-vcard': 'vcf',
  'text/csv': 'csv', 'text/plain': 'txt', 'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/zip': 'zip', 'application/rtf': 'rtf' };
function kindWord(type){ return /^image\//.test(type) ? 'photo' : type === 'application/pdf' ? 'document' : /^video\//.test(type) ? 'video' : /^audio\//.test(type) ? 'audio' : 'file'; }
function nameFor(type, i, at){ const d = md(at).replace('/', '-'); return 'Texted ' + d + ' ' + hm(at).replace(':', '.') + ' ' + kindWord(type) + ' ' + (i + 1) + '.' + (EXT[type] || 'bin'); }

/* ── the inbound hook (missed-call.js): null = not ours, the text goes on as before ── */
async function inbound(p, opt){
  opt = opt || {};
  const ph = phone10(p && p.From); if (ph.length !== 10) return null;
  const n = Math.max(0, parseInt(p.NumMedia, 10) || 0), body = s(p.Body), sid = s(p.MessageSid || p.SmsSid);
  let who = null; try { who = await whoIs(ph); } catch (e) { who = null; }
  if (!who) return null;
  const at = new Date(_D.now()).toISOString();
  if (!n) {
    if (!body) return null;
    /* files they texted in the last 10 minutes still waiting → this text may name their place */
    /* (patch PMTEXT: items held for a PO wait 48 hours) */
    const waiting = (await listOf()).filter(x => x && x.status === 'unfiled' && low(x.by && x.by.email) === who.email && Date.parse(x.at || 0) >= _D.now() - (x.held && !x.held.done ? HOLD_MS : WINDOW_MS) && (x.words || arr0(x.heldWords).length || !arr(x.files).every(f => !f.ref)));   /* PMTEXT3: + held words */
    /* patch TEXTRECEIPT: a texted expense with no photo (a lost receipt) → that job's expense, or one ask */
    if (!waiting.length && TX().isExpenseText(body)) { const ex = await textExpense(p, who, body, at, sid); if (ex) return ex; }
    await ctxAdd(who.email, { at, body: clip(body, 500), sid });
    if (!waiting.length) return null;
    const ctx = await placesCtx();
    /* patch PMTEXT: their answer with the PO ("Z3797", "PO 3797") → every waiting item is filed on that job, item by item; one answer */
    if (who.pm) {
      const pj = PT().poJobs(body, ctx.jobs);
      let job = pj.length === 1 ? pj[0] : null;
      if (!job && !pj.length) { const d0 = decide(body, ctx); if (d0 && !d0.unsure && d0.kind === 'job') { const p0 = ctx.jobs.find(x => s(x.id) === d0.id); if (p0) job = { p: p0, why: d0.why }; } }
      if (job) {
        const target = jobT(job.p, job.why), all = []; let noted = false;
        for (let i = 0; i < waiting.length; i++) { const r = await pmFile(waiting[i], target, { by: who, how: 'their next text', extra: body, noNote: noted }); if (r && r.ok) { all.push.apply(all, r.items); if (r.note) noted = true; } }
        if (all.length || noted) {
          const reply = PT().reply(target.po || target.title, all, { note: noted, title: target.title });
          const sent = await answer(ph, reply, p.To, who, at);
          return { handled: true, kind: 'po answer', staff: who.email, filed: waiting.length, target, items: all, reply, sent };
        }
      }
    }
    const d = decide(body, ctx), it = intent(body);
    const target = d && !d.unsure ? d : it === 'general' ? { kind: 'general', id: 'general', title: 'General', why: 'the word general' } : null;
    if (!target) return null;
    const done = [];
    for (const x of waiting) { const r = await fileTo(x, target, { by: who, how: 'their next text' }); if (r && r.ok) done.push(r); }
    const files = done.reduce((a, r) => a + (r.files || 0), 0);
    const reply = 'GrayCo: Filed ' + files + ' file' + (files === 1 ? '' : 's') + ' → ' + placeLabel(done.length ? done[0].target : target) + '.';
    const sent = await answer(ph, reply, p.To, who, at);
    return { handled: true, kind: 'context', staff: who.email, filed: done.length, target, reply, sent };
  }
  /* files: hand the slow part to the background function (answers Twilio at once); inline when that is not available */
  if (sid && (await listOf()).some(x => x && x.id === 'TI_' + sid)) return { handled: true, staff: who.email, skipped: 'already handled' };
  if (!opt.inline && await _D.handOff(p)) return { handled: true, staff: who.email, background: true };
  return processMms(p, who);
}
async function listOf(){ try { return arr(await _D.listRead(KEY)); } catch (e) { return []; } }
async function placesCtx(){
  let data = {}; try { data = await _D.data(); } catch (e) { data = {}; }
  let bids = []; try { bids = arr(await _D.bidJobs()); } catch (e) { bids = []; }
  return { data, jobs: liveJobs(data), leads: openLeads(data), bids };
}
function placeLabel(t){
  if (!t) return '📱 Texted in';
  if (t.kind === 'bid') return s(t.title) + ' — Plans & Documents';
  if (t.kind === 'job') return s(t.title) + (t.po ? ' (PO ' + t.po + ')' : '') + ' — job files';
  if (t.kind === 'lead') return 'lead ' + s(t.title);
  if (t.kind === 'receipt') return '🧾 Receipts' + (t.title ? ' (' + t.title + ')' : '');
  if (t.kind === 'general') return 'General files';
  return s(t.title);
}
async function answer(ph, text, to, who, atIso){
  try { if (await _D.optedOut(ph)) return { ok: false, skipped: 'texted STOP' }; } catch (e) {}
  const late = _D.now() - Date.parse(atIso || 0) > WINDOW_MS;
  if (late) { try { if (await _D.quiet(who.email, _D.now())) return { ok: false, skipped: 'quiet hours (late)' }; } catch (e) {} }
  const from = phone10(to); try { return await _D.sms(ph, text, from.length === 10 ? '+1' + from : ''); } catch (e) { return { ok: false, why: s(e && e.message) }; }
}

/* ── one MMS from a staff phone: keep the files, decide, file, answer ── */
async function processMms(p, who){
  const ph = phone10(p.From), sid = s(p.MessageSid || p.SmsSid) || hash(ph + '|' + s(p.Body) + '|' + new Date(_D.now()).toISOString().slice(0, 16));
  const id = 'TI_' + sid, body = s(p.Body), at = new Date(_D.now()).toISOString();
  if ((await listOf()).some(x => x && x.id === id)) return { handled: true, staff: who.email, skipped: 'already handled' };
  const n = Math.min(MAX_FILES, Math.max(0, parseInt(p.NumMedia, 10) || 0));
  const files = [], skipped = [], keep = []; let total = 0;
  for (let i = 0; i < n; i++) {
    const url = s(p['MediaUrl' + i]); let type = low(s(p['MediaContentType' + i]).split(';')[0]);
    if (/smil/.test(type)) continue;   /* the carrier's layout part, not a file */
    let r = null; try { r = await _D.media(url); } catch (e) { r = { ok: false, why: 'download failed' }; }
    if (!r || !r.ok || !r.buf || !r.buf.length) { skipped.push({ name: kindWord(type) + ' ' + (i + 1), why: s(r && r.why) || 'did not come through' }); continue; }
    if (!type || type === 'application/octet-stream') type = s(r.type) || type || 'application/octet-stream';
    if (type === 'image/jpg') type = 'image/jpeg';
    total += r.buf.length;
    if (r.buf.length > MAX_TOTAL || total > MAX_TOTAL * 1.2) { skipped.push({ name: kindWord(type) + ' ' + (i + 1), why: 'over 5 MB' }); continue; }
    if (type === 'text/plain' && r.buf.length < 4000) { const t = r.buf.toString('utf8').trim(); if (t && t !== body) { keep.push(t); continue; } }   /* a carrier's text part: words, not a file */
    const name = nameFor(type, files.length, at);
    let st = null; try { st = await _D.store(r.buf, type, name); } catch (e) { st = { stored: false, why: 'storage unreachable' }; }
    if (!st || !st.stored || !st.ref) { skipped.push({ name, why: s(st && st.why) || 'not kept' }); continue; }
    files.push({ name, type, size: r.buf.length, ref: st.ref, sha: s(st.hash), buf: r.buf });
  }
  const said = [body].concat(keep).filter(Boolean).join('\n');
  const prev = await ctxRead(who.email);
  const recent = (await listOf()).filter(x => x && x.id !== id && low(x.by && x.by.email) === who.email && Date.parse(x.at || 0) >= _D.now() - WINDOW_MS).sort((a, b) => s(b.at).localeCompare(s(a.at)));
  const ctx = await placesCtx();
  if (body) await ctxAdd(who.email, { at, body: clip(body, 500), sid });
  /* patch TEXTRECEIPT: a photo / PDF within 10 minutes of the expense they texted → that expense's receipt (unless the words name another job) */
  const pend = prev.slice().reverse().find(x => x && x.exp && x.exp.mail && !x.exp.got);
  if (pend && files.length && files.every(f => /^image\/|^application\/pdf$/.test(f.type))) {
    const d0 = said ? decide(said, ctx) : null;
    if (!d0 || (!d0.unsure && d0.kind === 'job' && s(d0.id) === s(pend.exp.pid))) { const r0 = await expenseReceipt(p, who, pend, { id, at, body, files, skipped, prev }); if (r0) return r0; }
  }
  /* where: this text's words → the last 10 minutes' texts (newest first) → where their previous files went */
  let target = null, how = '', unsure = null, it = intent(said);
  const tries = [{ t: said, how: 'this text' }].concat(prev.slice().reverse().map(x => ({ t: s(x.body), place: x.place, how: 'their text at ' + hm(x.at) })));
  for (const t of tries) {
    if (!t.t && !t.place) continue;
    if (t !== tries[0] && namesPlace(said)) break;   /* TEXTJOB: this text names a place the CRM does not know → asked, never the job of an earlier text */
    if (t !== tries[0] && it === 'general') break;   /* "general" in this text wins over an earlier text */
    if (!it) it = intent(t.t);
    const d = t.place ? placeNow(t.place, ctx) : decide(t.t, ctx);
    if (d && d.unsure) { unsure = d; break; }
    if (d) { target = d; how = t.how; break; }
  }
  if (!target && !unsure && recent.length && recent[0].target && recent[0].status === 'filed' && !said) { target = Object.assign({}, recent[0].target); how = 'with their files at ' + hm(recent[0].at); }
  /* patch PMTEXT: a PM / APM / super / estimator / the office / an admin (by role) — the PO anywhere ("PO 3797" too); each item is read
     and goes to its own spot on the job. No job → "Which PO?" once and the items wait in 📥 Unsorted (PMTEXT4, owner 12/10: never the
     sender's "only open job", however many jobs they have). */
  /* patch TEXTRECEIPT: no receipt words, but every picture (up to 3) reads clearly as a store receipt → the receipts intake; unsure → as before */
  if (!who.pm && !it && target && target.kind === 'job' && files.length && files.length <= 3 && files.every(f => /^image\//.test(f.type)) && !PT().keywords(said).length) {
    let all = true; for (const f of files) { if (!(await readsAsReceipt(f))) { all = false; break; } }
    if (all) it = 'receipt';
  }
  let pmGo = false, pmHold = false;
  if (who.pm && files.length && it !== 'general' && !(target && (target.kind === 'bid' || target.kind === 'lead'))) {
    const pj = PT().poJobs(said, ctx.jobs);
    if (pj.length === 1) { target = jobT(pj[0].p, pj[0].why); unsure = null; how = how || 'this text'; }
    else if (pj.length > 1) { target = null; unsure = { unsure: true, why: pj.length + ' POs named', cands: pj.slice(0, 6).map(x => ({ kind: 'job', id: s(x.p.id), title: jobTitle(x.p), why: x.why })) }; }
    if (target && target.kind === 'job') pmGo = true;
    else if (!target && !(it === 'receipt' && !unsure)) pmHold = true;
    if (pmGo || pmHold) for (const f of files) {
      let read = null;
      if (/^application\/pdf$|word|excel|spreadsheet|msword|rtf|csv/.test(f.type) && !(PT().keywords(said).filter(k => k !== 'photo' && k !== 'note').length === 1)) {
        try { read = await _D.readText(f.buf, EXT[f.type] || 'bin', f.type); } catch (e) { read = null; }
      }
      f.cls = PT().classify(f, said, read);
      /* patch TEXTRECEIPT: a picture with no words that reads clearly as a store receipt → Receipts (unsure → a photo, as before) */
      if (pmGo && files.length <= 3 && f.cls.kind === 'photo' && f.cls.by === 'type' && await readsAsReceipt(f)) f.cls = { kind: 'receipt', by: 'read', why: 'the picture reads as a store receipt', signed: false };
    }
  }
  if (it === 'receipt' && files.length && !pmGo && !pmHold) target = { kind: 'receipt', id: 'receipt', title: '', why: 'the word receipt', job: target && target.kind === 'job' ? target : null };
  else if (!target && !unsure && it === 'general') target = { kind: 'general', id: 'general', title: 'General', why: 'the word general' };
  const rec = { id, at, by: { email: who.email, name: who.name }, text: clip(body, 1500), ctx: prev.slice(-4).map(x => ({ at: x.at, body: clip(x.body, 300) })),
    files: files.map(f => Object.assign({ name: f.name, type: f.type, size: f.size, ref: f.ref, sha: f.sha }, f.cls ? { cls: f.cls } : {})), skipped: skipped.slice(0, 10), status: 'unfiled', target: null, cands: unsure ? unsure.cands : [] };
  if (pmHold) rec.held = { at, why: unsure ? s(unsure.why) : 'no PO named' };   /* patch PMTEXT: waits in 📥 Unsorted for the PO */
  if (keep.length) rec.text = clip([body].concat(keep).filter(Boolean).join(' · '), 1500);
  const saved = await save(rec);
  if (!saved) return { handled: true, staff: who.email, error: 'could not save' };
  if (saved === 'dup') return { handled: true, staff: who.email, skipped: 'already handled' };
  /* patch PMTEXT */
  if (pmGo) {
    const r = await pmFile(rec, target, { by: who, how, bufs: files, said });
    let reply0 = r.ok ? r.reply : 'GrayCo: Got it — it\'s in 📱 Texted in (the job could not be opened just now). Text the PO again in a minute to file it.';
    const lost0 = skipped.length; if (lost0) reply0 += ' ' + lost0 + ' file' + (lost0 === 1 ? '' : 's') + ' did not come through. ' + LIMIT_TEXT;
    const sent0 = await answer(ph, reply0, p.To, who, at);
    return { handled: true, staff: who.email, id, files: files.length, skipped: lost0, target: r.ok ? r.target : null, items: r.items, note: r.note, reply: reply0, sent: sent0 };
  }
  if (pmHold) {
    const r = await pmHoldIt(rec, who, unsure);
    let reply0 = r.ask ? (askWhich(unsure, ctx, files.length === 1 ? 'it' : 'them') || PT().ASK_PO + (files.length === 1 ? 'it' : 'them') + ' (held in 📥 Unsorted).') : '';
    const lost0 = skipped.length; if (reply0 && lost0) reply0 += ' ' + lost0 + ' file' + (lost0 === 1 ? '' : 's') + ' did not come through. ' + LIMIT_TEXT;
    const sent0 = reply0 ? await answer(ph, reply0, p.To, who, at) : { ok: false, skipped: 'asked already' };
    return { handled: true, staff: who.email, id, files: files.length, skipped: lost0, target: null, held: true, unsure: true, reply: reply0, sent: sent0 };
  }
  let res = null;
  if (target && files.length) res = await fileTo(rec, target, { by: who, how, bufs: files, said });
  const placed = res && res.ok;
  if (!placed && files.length) {
    try { await _D.officeTodo('textin_' + id, '📱 ' + clip(who.name, 40) + ' texted in ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ' — attach to a job / bid / lead', (rec.text ? '"' + clip(rec.text, 160) + '" — ' : '') + (unsure ? 'It names more than one place (' + unsure.cands.map(c => c.title).join(' / ') + '). ' : 'No job, bid or lead is named exactly. ') + 'CRM → 📱 Texted in (' + site() + '/?textin=1) → open each file → Attach to…', { kind: 'textin', textinId: id }); } catch (e) {}
  }
  /* the answer */
  const nf = files.length, big = skipped.filter(k => /5 MB|did not come|Twilio 413/.test(k.why)).length, lost = skipped.length;
  let reply = '';
  if (!nf) reply = 'GrayCo: Your file' + (n === 1 ? '' : 's') + ' did not come through. ' + LIMIT_TEXT;
  else if (placed) reply = 'GrayCo: Got ' + nf + ' file' + (nf === 1 ? '' : 's') + ' → ' + placeLabel(res.target) + (res.target.kind === 'job' || res.target.kind === 'bid' ? ' (🔒 staff only)' : '') + '.';
  else reply = 'GrayCo: Got it — not sure which job, it\'s in 📱 Texted in. Text the PO or street address in the next 10 min to file it.';
  if (nf && lost) reply += ' ' + lost + ' file' + (lost === 1 ? '' : 's') + ' did not come through' + (big ? '' : '') + '. ' + LIMIT_TEXT;
  const sent = await answer(ph, reply, p.To, who, at);
  return { handled: true, staff: who.email, id, files: nf, skipped: lost, target: placed ? res.target : null, unsure: !placed, reply, sent };
}
/* the job / lead just texted in, as it is now (a lead that became a job → the job) */
function placeNow(pl, ctx){
  if (pl.kind === 'lead') { const j = require('./textjob.js').jobOf(ctx.jobs, pl.id, ctx.leads.find(l => s(l.id) === pl.id) || {}, []); if (j) return jobT(j, 'the lead they just texted in'); return ctx.leads.some(l => s(l.id) === pl.id) ? { kind: 'lead', id: pl.id, title: pl.title, why: 'the lead they just texted in' } : null; }
  const p = ctx.jobs.find(x => s(x.id) === pl.id); return p ? jobT(p, 'the job they just texted in') : null;
}
async function save(rec){
  const has = l => l.some(x => x && x.id === rec.id);
  try { const w = await _D.listUpdate(KEY, l => has(l) ? null : { list: l.concat([rec]).slice(-KEEP), check: has }); return w && w.unchanged ? 'dup' : !!(w && w.ok !== false); } catch (e) { return false; }
}
async function patch(id, f){
  let out = null;
  try { await _D.listUpdate(KEY, l => { const x = l.find(y => y && y.id === id); if (!x) return null; f(x); out = x; return { list: l, check: l2 => l2.some(y => y && y.id === id && s(y.status) === s(x.status)) }; }); } catch (e) {}
  return out;
}

/* ── patch PMTEXT: each item in its spot on the job (_lib/pmtext.js says what and where) ── */
const HOLD_MS = 48 * 3600e3, ASK_AGAIN_MS = 30 * 60e3;
function jobT(p, why){ const t = { kind: 'job', id: s(p.id), title: jobTitle(p), why: s(why) }; const po = jobPO(p); if (po) t.po = po; return t; }
function ymdC(iso){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(iso)); } catch (e) { return s(iso).slice(0, 10); } }
function itemNoun(x){ return /^image\//.test(low(x.type)) ? 'photo' : low(x.type) === 'application/pdf' ? 'PDF' : /^video\//.test(low(x.type)) ? 'video' : 'file'; }
async function msgUpsert(msg, check){
  try { return await _D.listUpdate('gc_job_messages', l => { const m = l.find(x => x && x.id === msg.id);
    if (m) { if (check && check(m)) return null; const was = s(m.pid); Object.assign(m, msg); if (was !== s(msg.pid)) { m.movedFrom = was || '📥 Unsorted'; m.movedAt = new Date(_D.now()).toISOString(); } return { list: l, check: l2 => l2.some(x => x && x.id === msg.id && s(x.pid) === s(msg.pid)) }; }
    return { list: l.concat([msg]), check: l2 => l2.some(x => x && x.id === msg.id) }; }); } catch (e) { return null; }
}
async function todoDone(ids, by){
  const at = new Date(_D.now()).toISOString();
  try { await _D.listUpdate('gc_office_tasks', l => { let n = 0; l.forEach(tk => { if (tk && ids.indexOf(tk.id) >= 0 && !tk.done) { tk.done = true; tk.doneAt = at; tk.doneBy = by; tk.updatedAt = at; n++; } }); return n ? { list: l, check: () => true } : null; }); } catch (e) {}
}
async function todoAdd(item){
  try { await _D.listUpdate('gc_office_tasks', l => l.some(x => x && x.id === item.id) ? null : { list: l.concat([item]), check: l2 => l2.some(x => x && x.id === item.id) }); } catch (e) {}
}
/* file one texted-in record on a job, item by item → { ok, target, items, note, reply, files } */
async function pmFile(rec, t, o){
  o = o || {};
  const data = (await placesCtx()).data, p = arr(data.projects).find(x => s(x.id) === s(t.id));
  if (!p) return { ok: false, error: 'No such job.' };
  const by = rec.by || {}, name = s(by.name) || s(by.email) || 'staff', email = low(by.email), po = jobPO(p), at = new Date(_D.now()).toISOString(), day = md(rec.at);
  const target = { kind: 'job', id: s(p.id), title: jobTitle(p), why: s(t.why) }; if (po) target.po = po;
  const said = [s(o.said || rec.text), s(o.extra)].filter(Boolean).join('\n');
  const extraKw = o.extra ? PT().keywords(o.extra).filter(k => k !== 'note') : [];
  const files = arr(rec.files).filter(f => f.ref), bufs = arr(o.bufs), items = [], count = {};
  const bufOf = async f => { const b = bufs.find(x => x.ref === f.ref); if (b && b.buf) return b.buf; try { return await _D.loadRef(f.ref); } catch (e) { return null; } };
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    let c = f.cls || PT().classify(f, said, null);
    if (extraKw.length) { const c2 = PT().classify(f, o.extra, null); if (c2.by === 'words') c = c2; }   /* the answer's own paper word wins ("Z3797 contract") */
    const sl = PT().slotOf(c), k = c.kind; count[k] = (count[k] || 0) + 1;
    const ext = low(s(f.name).split('.').pop()) || 'bin';
    const it = { name: f.name, type: f.type, ref: f.ref, size: f.size || 0, kind: k, label: sl.label, where: sl.where, why: s(c.why), check: !!sl.check, ok: false };
    if (sl.photo) {
      const id = 'ph_text_' + hash(rec.id + '|' + f.ref + '|' + target.id);
      const ph = { id, jobId: target.id, ref: f.ref, thumbRef: f.ref, tag: 'During', note: clip(said, 300), by: name, byKey: 'staff:' + email, source: 'text', label: 'Texted in', labels: ['Texted in', name, ymdC(rec.at)],
        at: rec.at, addedAt: at, updatedAt: at, lat: null, lng: null, shared: false, shareSet: false, hideSubs: true, annotatedRef: '', pairId: '', hash: s(f.sha), srcHash: s(f.sha), size: f.size || 0, fileName: f.name, textin: rec.id };
      try { it.ok = !!(await _D.photoAdd(ph)); } catch (e) { it.ok = false; }
      if (it.ok) it.photoId = id;
    } else if (sl.money) {
      /* a bill / a receipt → the same intake as e-mailing invoices@ / receipts@ (read, placed by the PO, waits for approval — never paid here) */
      const buf = await bufOf(f);
      const mail = { id: rec.id + '_' + i, messageId: '<' + rec.id + '_' + i + '@text.grayco>', from: { email, name }, subject: clip((po ? 'PO ' + po + ' — ' : '') + sl.label + ' texted in by ' + name, 200),
        text: [said, po ? 'PO ' + po : '', s(p.address || p.jobAddress)].filter(Boolean).join('\n'), date: rec.at, files: buf ? [{ name: f.name, type: f.type, size: f.size, buf }] : [], skipped: [] };
      let r = null; if (buf) { try { r = await _D.money(mail, sl.money); } catch (e) { r = null; } }
      if (r && r.ok !== false && !r.ignored) { it.ok = true; it.moneyId = s(r.id); if (r.route) it.route = s(r.route); }
    } else {
      /* a paper → the job's Documents in its category, 🔒 not shared (portalShare false) — its own synced row "doc:<id>" */
      const id = 'DOCtx' + hash(rec.id + '|' + f.ref + '|' + target.id);
      const nm = (sl.check ? '❓ Check type — ' : '') + (po ? po + ' ' : '') + (sl.check ? 'texted file' : sl.label.toLowerCase()) + (c.signed ? ' (signed)' : '') + ' ' + day.replace('/', '-') + (count[k] > 1 ? ' (' + count[k] + ')' : '') + '.' + ext;
      const doc = { id, pid: target.id, cat: sl.cat || 'Other', name: nm, size: f.size || 0, type: f.type || 'application/octet-stream', ref: f.ref, uploaded: ymdC(at), uploadedAt: at, by: name, byEmail: email,
        confirmed: false, portalShare: false, source: 'text', textinId: rec.id, note: clip(said, 200), textKind: k, updatedAt: at, savedAt: at };
      if (c.signed) doc.signed = true;   /* a signed contract / CO / customer PO (the text or the paper says so): the 💲 contract reader may use it — a typed contract always wins */
      if (sl.check) { doc.checkType = true; doc.tags = ['Check type']; doc.checkWhy = s(c.why); }
      try { it.ok = !!(await _D.docRow(doc)); } catch (e) { it.ok = false; }
      if (it.ok) it.docId = id;
    }
    items.push(it);
  }
  /* the words → the job's notes (the same store as a "PO note" text, JOBNOTE: the CRM adds it to the job's notes, dated and signed) */
  let note = '';
  /* PMTEXT3: held words are the note as they were texted (+ any words with the PO answer) */
  const hw = arr0(rec.heldWords), ex = hw.length && o.extra ? PT().noteText(o.extra, po) || (PT().justPo(o.extra) ? '' : s(o.extra).replace(/\bp\.?\s?o\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*[a-z]{0,2}-?\d{3,6}\b/gi, ' ').replace(new RegExp('#?\\b' + s(po).replace(/[^A-Za-z0-9]/g, '').split('').join('-?') + '\\b', 'gi'), ' ').replace(/^[\s:,.;\-–—]+/, '').trim()) : '';
  const nt = hw.length ? hw.concat(ex ? [ex] : []).join('\n').slice(0, 1000) : PT().noteText(o.extra != null && o.noteFrom === 'extra' ? o.extra : said, po);
  if (nt && !o.noNote) { const row = { id: 'TN_' + (po || target.id) + '_' + hash(rec.id + '|note'), pid: target.id, po: po || '', text: nt, by: name, byEmail: email, at, via: '📱 text', textin: rec.id };
    try { if (await _D.textNote(row)) note = nt; } catch (e) {} }
  /* ❓ Check type: ONE quiet To-Do for the sender (nobody else) */
  const checks = items.filter(x => x.check && x.ok);
  if (checks.length) await todoAdd({ id: 'pmtext_check_' + rec.id, label: '❓ Check type — ' + checks.length + ' item' + (checks.length === 1 ? '' : 's') + ' you texted for ' + (po ? 'PO ' + po : target.title),
    note: 'The CRM could not tell what ' + (checks.length === 1 ? 'this paper is' : 'these papers are') + ' (' + checks.map(x => x.why).filter(Boolean).join('; ') + '). It is in the job\'s Documents as "❓ Check type" — open it and set its category. Nothing else was done with it.',
    pid: target.id, assignees: [email], assignee: name, forUser: email, personal: true, shared: false, office: false, prio: 'low', quiet: true, kind: 'pmtext_check', textinId: rec.id, due: ymdC(at), addedBy: '📱 Texted in', addedAt: at, createdAt: at, updatedAt: at, done: false });
  /* Job Messages: ONE message per text, with where each item went (the one held in 📥 Unsorted moves to the job) */
  const tell = await tellFor(data, p, rec);
  const lines = items.map(x => '• ' + itemNoun(x) + ' → ' + (x.ok ? x.where : x.label + ' — not filed (📱 Texted in)'));
  if (note) lines.push('• note → Job notes');
  const msg = { id: 'PT_' + rec.id, pid: target.id, authorId: email, authorName: '📱 ' + name + ' (texted in)', authorEmail: email,
    text: '📱 Texted in ' + day + ' by ' + name + (rec.text ? ': "' + clip(rec.text, 300) + '"' : '') + (o.extra ? ' · then "' + clip(o.extra, 120) + '"' : '') + '\n' + lines.join('\n'),
    tags: tell.map(x => x.id), mentions: tell.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: tell, at: rec.at, source: 'pmtext', textin: rec.id, po,
    filed: items.map(x => ({ n: itemNoun(x), name: x.name, type: x.type, ref: x.ref, kind: x.kind, label: x.label, where: x.where, ok: x.ok, check: x.check || undefined, docId: x.docId, photoId: x.photoId, moneyId: x.moneyId })), note: note || undefined, held: false };
  await msgUpsert(msg, m => s(m.pid) === target.id && Array.isArray(m.filed) && m.filed.length && !m.held);
  try { await _D.comms(target.id, { id: 'textin_' + rec.id, kind: 'note', dir: 'in', at: rec.at, from: email, fromName: name, subject: '📱 Texted in', text: msg.text, files: items.map(x => ({ name: x.name, ref: x.ref, type: x.type, size: x.size })) }); } catch (e) {}
  const allOk = items.every(x => x.ok);
  target.told = tell.map(x => x.e);
  await patch(rec.id, x => { x.status = allOk ? 'filed' : 'unfiled'; x.target = target; x.items = items; x.note = note || undefined; x.filedAt = at; x.filedBy = o.byCrm ? s(o.byCrm) : 'text (' + (o.how || 'PO') + ')'; if (x.held) x.held.done = at; });
  await todoDone(['textin_' + rec.id, 'pmtext_hold_' + rec.id], o.byCrm ? s(o.byCrm) : 'filed by text');
  return { ok: true, target, items, note, files: items.filter(x => x.ok).length, reply: PT().reply(po || target.title, items, { note: !!note, title: target.title }) };
}
/* no job: keep it in 📥 Unsorted (Job Messages with no job), labeled; ask "Which PO?" once (→ { ask }) */
async function pmHoldIt(rec, who, unsure){
  const at = new Date(_D.now()).toISOString(), name = s(who.name) || who.email, files = arr(rec.files).filter(f => f.ref);
  const asked = (await listOf()).some(x => x && x.id !== rec.id && x.held && s(x.held.asked) && !x.held.done && x.status === 'unfiled' && low(x.by && x.by.email) === who.email && Date.parse(x.held.asked) >= _D.now() - ASK_AGAIN_MS);
  await patch(rec.id, x => { x.held = Object.assign({}, x.held || {}, { asked: asked ? '' : at }); });
  const lines = files.map(f => '• ' + itemNoun(f) + (f.cls ? ' (reads as ' + PT().slotOf(f.cls).label + ')' : ''));
  await msgUpsert({ id: 'PT_' + rec.id, pid: '', authorId: who.email, authorName: '📱 ' + name + ' (texted in)', authorEmail: who.email,
    text: rec.words ? holdText(rec, name) : '📥 Waiting for the PO — ' + name + ' texted ' + PT().noun(files) + (rec.text ? ': "' + clip(rec.text, 300) + '"' : '') + (unsure && arr(unsure.cands).length ? ' (names ' + unsure.cands.map(c => c.title).join(' / ') + ')' : '') + '. Held until they text the PO — or attach it in 📱 Texted in.\n' + lines.join('\n'),
    tags: [], at: rec.at, source: 'pmtext', textin: rec.id, held: true, filed: [] });
  await todoAdd({ id: 'pmtext_hold_' + rec.id, label: rec.words ? '📥 Your texted note is waiting for a PO' : '📥 ' + PT().noun(files) + ' you texted are waiting for a PO', note: 'Text the job\'s PO to the GrayCo number (just the PO) and they are filed — or CRM → 📱 Texted in (' + site() + '/?textin=1) → Attach to job.',
    assignees: [who.email], assignee: name, forUser: who.email, personal: true, shared: false, office: false, prio: 'low', quiet: true, kind: 'textin', textinId: rec.id, due: ymdC(at), addedBy: '📱 Texted in', addedAt: at, createdAt: at, updatedAt: at, done: false });
  return { ask: !asked };
}
/* patch PMTEXT3 (owner 12/10, replaces PMTEXT2's "only open job"): a words-only staff text (no PO, no file) from a filing role (admin /
   office / PM / APM / super / estimator — never crew, customers or subs) is NEVER put on a job by itself. It is held in 📥 Unsorted (the
   same "Which PO?" hold as texted files) and they are asked "Which PO?" ONCE; more words while a hold of theirs is open are added to it
   (no second ask). Their next text with the PO (alone or with words) files the held words to that job's notes + Job Messages + one
   answer (textin inbound, the held-items path). missed-call.js asks this LAST among the staff paths (PO-first job note, estimate
   drafts, appointments, alert answers, clock-out). A PO in the words, a one-word / "ok thanks" / 👍 → null (as before). STOP: held,
   never texted. */
const ACK = /^\s*(?:(?:ok(?:ay)?|k|thanks?|thank you|thx|ty|yes|yep|yeah|no|nope|got it|will do|on it|sounds good|cool|great|perfect|👍|👌|✅|🙏)[\s,.!]*)+$/i;
function openHolds(l, email){ return arr(l).filter(x => x.held && !x.held.done && x.status === 'unfiled' && low(x.by && x.by.email) === email && Date.parse(x.at || 0) >= _D.now() - HOLD_MS); }
async function wordsOnly(p, o){
  const ph = phone10(p && p.From), body = s(p && p.Body), sid = s(p && (p.MessageSid || p.SmsSid));
  if (ph.length !== 10 || !body || (parseInt(p.NumMedia, 10) || 0) > 0) return null;
  if (ACK.test(body) || body.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).length < 2) return null;
  let who = null; try { who = await whoIs(ph); } catch (e) { who = null; }
  if (!who || !who.pm) return null;
  if (!(o && o.held)) { let pn = null; try { pn = await placeNote(p, { last: true }); } catch (e) { pn = null; } if (pn) return pn; }   /* TEXTJOB: an address / job name / the lead just texted in → its notes */
  const ctx = await placesCtx();
  if (PT().poJobs(body, ctx.jobs).length) return null;
  const at = new Date(_D.now()).toISOString(), key = sid || hash(ph + '|' + body + '|' + at.slice(0, 16)), name = s(who.name) || who.email;
  const all = await listOf();
  if (all.some(x => x && (x.id === 'TW_' + key || arr0(x.wordSids).indexOf(key) >= 0))) return { handled: true, staff: who.email, skipped: 'already handled' };
  const open = openHolds(all, who.email).sort((x, y) => s(y.at).localeCompare(s(x.at)));
  if (open.length) {
    /* a hold of theirs is open: the words join the newest one — no second "Which PO?" */
    const h = open[0];
    const y = await patch(h.id, x => { x.heldWords = arr0(x.heldWords).concat([clip(body, 1000)]).slice(-20); x.wordSids = arr0(x.wordSids).concat([key]).slice(-40); });
    if (!y) return null;
    await msgUpsert({ id: 'PT_' + h.id, pid: '', authorId: who.email, authorName: '📱 ' + name + ' (texted in)', authorEmail: who.email, text: holdText(y, name), tags: [], at: y.at, source: 'pmtext', textin: y.id, held: true, filed: [] });
    return { handled: true, kind: 'words held', staff: who.email, id: h.id, added: true, held: true, reply: '', sent: { ok: false, skipped: 'asked already' } };
  }
  const rec = { id: 'TW_' + key, at, by: { email: who.email, name }, text: clip(body, 1500), ctx: [], files: [], skipped: [], status: 'unfiled', target: null, cands: [], words: true,
    heldWords: [clip(body, 1000)], wordSids: [key], held: { at, why: 'no PO named' } };
  const saved = await save(rec);
  if (!saved) return null;
  if (saved === 'dup') return { handled: true, staff: who.email, skipped: 'already handled' };
  const r = await pmHoldIt(rec, who, null);
  const reply = r.ask ? 'GrayCo: Which PO? Text just the job\'s PO (like Z3797) and I\'ll put your note on it (held in 📥 Unsorted).' : '';
  const sent = reply ? await answer(ph, reply, p.To, who, at) : { ok: false, skipped: 'asked already' };
  return { handled: true, kind: 'words held', staff: who.email, id: rec.id, held: true, reply, sent };
}
function arr0(v){ return Array.isArray(v) ? v.filter(x => x != null && x !== '') : []; }
/* TEXTJOB: "which one?" with up to 3 choices by PO and job name, one text */
function askWhich(unsure, ctx, what){
  const jobs = arr(unsure && unsure.cands).filter(c => c.kind === 'job').map(c => ctx.jobs.find(p => s(p.id) === c.id)).filter(p => p && jobPO(p)); if (jobs.length < 2) return '';
  return 'GrayCo: Which job? ' + jobs.slice(0, 3).map(p => clip(jobPO(p) + ' ' + jobTitle(p), 32)).join(' / ') + '. Text just the PO and I\'ll file ' + what + '.';
}
/* may this person add to this job / lead by text: an admin or the office any, everyone else their own (the "PO note" rule) */
function mayAdd(who, r){
  if (/admin|owner|office/i.test(s(who.role))) return true;
  const nm = low(who.name), em = low(who.email); r = r || {};
  return [r.pm, r.apm, r.estimator, r.superintendent, r.super, r.pmName, r.assignedTo, r.addedBy, r.createdBy, r.createdByName].map(low).filter(Boolean).some(x => x === nm || x === em) || [r.pmEmail, r.estimatorEmail, r.apmEmail, r.superEmail, r.addedByEmail].map(low).indexOf(em) >= 0;
}
/* ── patch TEXTJOB (owner 12/23: "we can also text notes … or link … and that puts that information into the job's notes if it has address"):
   words from a filing role that name exactly ONE job or open lead (street address, job name or the customer's full name), or that follow
   the lead they texted in during the last 10 minutes → that job's / lead's notes with who and when, one short answer. Two places named →
   asked once with the choices, held as before. No place → null (as before: "Which PO?").
   o.open = a customer's message waits for this phone's answer (an alert or a portal message, ISO time or true): then only words that START
   with the place, "note …" or a link are a note — anything else is still the answer to that customer. */
async function placeNote(p, o){
  o = o || {};
  const ph = phone10(p && p.From), body = s(p && p.Body), sid = s(p && (p.MessageSid || p.SmsSid));
  if (ph.length !== 10 || !body || (parseInt(p.NumMedia, 10) || 0) > 0 || ACK.test(body) || body.split(/\s+/).length < 2 && !/https?:\/\//i.test(body)) return null;
  let who = null; try { who = await whoIs(ph); } catch (e) { who = null; }
  if (!who || !who.pm) return null;
  const ctx = await placesCtx(), text = body.replace(/^\s*notes?\s*(?:for|on|:|-)?\s*/i, '');
  if (PT().poJobs(noLinks(body), ctx.jobs).length) return null;   /* a PO: the PO note */
  if (openHolds(await listOf(), who.email).length) return o.open || o.last ? null : wordsOnly(p, { held: true });   /* words / files of theirs wait for a PO: these words join them, not asked again */
  let d = decide(text, ctx), just = false;
  if (!d && !namesPlace(text)) { const pl = (await ctxRead(who.email)).slice().reverse().find(x => x.place); if (pl && !(o.open && !(Date.parse(pl.at) > Date.parse(s(o.open))))) { d = placeNow(pl.place, ctx); just = !!d; } }
  if (!d) return null;
  if (o.open && !just && !/^\s*(?:notes?\b|https?:\/\/)/i.test(body)) { const head = decide(noLinks(text).split(/\s+/).slice(0, 4).join(' '), ctx); if (!head) return null; }
  const at = new Date(_D.now()).toISOString(), name = s(who.name) || who.email;
  /* two places named, one of them theirs → that one; none theirs → not added */
  if (d.unsure && arr(d.cands).every(c => c.kind === 'job') && !/admin|owner|office/i.test(s(who.role))) {
    const own = d.cands.filter(c => mayAdd(who, ctx.jobs.find(x => s(x.id) === c.id)));
    if (own.length < d.cands.length) d = own.length === 1 ? own[0] : own.length ? Object.assign({}, d, { cands: own }) : d.cands[0];
  }
  if (d.unsure) {
    const ask = askWhich(d, ctx, 'your note'); if (!ask) return null;
    const key = sid || hash(ph + '|' + body + '|' + at.slice(0, 16));
    const rec = { id: 'TW_' + key, at, by: { email: who.email, name }, text: clip(body, 1500), ctx: [], files: [], skipped: [], status: 'unfiled', target: null, cands: d.cands, words: true, heldWords: [clip(body, 1000)], wordSids: [key], held: { at, why: d.why } };
    const saved = await save(rec); if (!saved) return null; if (saved === 'dup') return { handled: true, staff: who.email, skipped: 'already handled' };
    const r = await pmHoldIt(rec, who, d), sent = r.ask ? await answer(ph, ask, p.To, who, at) : { ok: false, skipped: 'asked already' };
    return { handled: true, kind: 'words held', staff: who.email, id: rec.id, held: true, unsure: true, reply: r.ask ? ask : '', sent };
  }
  if (d.kind !== 'job' && d.kind !== 'lead') return null;
  const R = d.kind === 'job' ? ctx.jobs.find(x => s(x.id) === d.id) : ctx.leads.find(x => s(x.id) === d.id); if (!R) return null;
  const po = d.kind === 'job' ? jobPO(R) : '', label = clip((po ? po + ' ' : d.kind === 'lead' ? 'lead ' : '') + (d.kind === 'job' ? jobTitle(R) : s(d.title)), 46);
  if (!just && !mayAdd(who, R)) { const no = 'GrayCo: ' + label + ' is not one of your ' + d.kind + 's — note not added.'; return { handled: true, staff: who.email, placeNote: 'not yours', reply: no, sent: await answer(ph, no, p.To, who, at) }; }
  const ok = await require('./textjob.js').note(d.kind === 'job' ? { pid: d.id, po, who, sid, at, text: body } : { leadId: d.id, who, sid, at, text: body });
  if (ok && d.kind === 'job') await msgUpsert({ id: 'TNM_' + hash((sid || at) + d.id), pid: d.id, authorId: who.email, authorName: '📱 ' + name + ' (text)', authorEmail: who.email, text: '📝 Note by text: ' + body.slice(0, 1000), tags: [], at, source: 'jobnote', po });
  const reply = ok ? 'GrayCo: Added to ' + label + ' notes.' : 'GrayCo: could not save the note on ' + label + ' — try again or add it in the CRM.';
  return { handled: true, staff: who.email, placeNote: ok ? 'added' : 'failed', target: { kind: d.kind, id: d.id }, reply, sent: await answer(ph, reply, p.To, who, at) };
}
function holdText(rec, name){
  const files = arr(rec.files).filter(f => f.ref), words = arr0(rec.heldWords);
  const head = '📥 Waiting for the PO — ' + name + ' texted ' + (files.length ? PT().noun(files) + (rec.text && !rec.words ? ': "' + clip(rec.text, 300) + '"' : '') : 'a note');
  const lines = files.map(f => '• ' + itemNoun(f) + (f.cls ? ' (reads as ' + PT().slotOf(f.cls).label + ')' : '')).concat(words.map(w => '• "' + clip(w, 300) + '"'));
  return head + '. Held until they text the PO' + (files.length ? ' — or attach it in 📱 Texted in.' : '.') + (lines.length ? '\n' + lines.join('\n') : '');
}
/* who on the job hears (🔔 For you): its PM / estimator through the owner's routing (route.js 'portal_message'); never the sender */
async function tellFor(data, p, rec){
  const users = arr(data.users), emails = [];
  try { const pm = core().pmOf(data, p); if (pm && pm.email) emails.push(low(pm.email)); } catch (e) { const u = users.find(x => low(x.name) === low(p.pm || p.projectManager)); if (u) emails.push(low(u.email)); }
  [p.estimator, p.estimatorName].forEach(n0 => { const u = users.find(x => s(n0) && (low(x.name) === low(n0) || low(x.email) === low(n0))); if (u) emails.push(low(u.email)); });
  if (s(p.pmEmail)) emails.push(low(p.pmEmail)); if (s(p.estimatorEmail)) emails.push(low(p.estimatorEmail));
  let to = []; try { const r0 = await _D.notifyTo(Array.from(new Set(emails))); to = (Array.isArray(r0) ? r0 : []).map(low); } catch (e) { to = emails; }
  return Array.from(new Set(to)).filter(e => e && e !== low(rec.by && rec.by.email)).map(e => { const u = users.find(x => low(x.email) === e); return u ? { id: s(u.id) || e, e, n: s(u.name) || e, why: 'mention' } : null; }).filter(Boolean);
}
/* ── put a texted-in item on its place (also the CRM's "Attach to…") → { ok, target, files } ── */
async function fileTo(rec, t, o){
  o = o || {};
  const by = o.by || rec.by || {}, name = s(by.name) || s(by.email) || 'someone', day = md(rec.at), files = arr(rec.files).filter(f => f.ref);
  const names = files.map(f => f.name).join(', ');
  const line = '📱 texted in ' + day + ' by ' + s(rec.by && rec.by.name || name) + ': ' + files.length + ' file' + (files.length === 1 ? '' : 's') + (rec.text ? ' — "' + clip(rec.text, 200) + '"' : '');
  const target = { kind: t.kind, id: s(t.id), title: s(t.title), why: s(t.why) };
  let ctxData = null; const dataNow = async () => ctxData || (ctxData = (await placesCtx()).data);
  /* patch PMTEXT: a PM's items (read when they came in) go item by item, also when the office attaches them in 📱 Texted in */
  if (t.kind === 'job' && files.some(f => f.cls)) { const r = await pmFile(rec, t, o); return r.ok ? { ok: true, target: r.target, files: r.files, items: r.items } : r; }
  if (t.kind === 'job') {
    const data = await dataNow(), p = arr(data.projects).find(x => s(x.id) === target.id);
    if (!p) return { ok: false, error: 'No such job.' };
    target.title = jobTitle(p); const po = jobPO(p); if (po) target.po = po;
    /* the job's 💬 timeline (staff only) with the files */
    try { await _D.comms(target.id, { id: 'textin_' + rec.id, kind: 'note', dir: 'in', at: rec.at, from: s(rec.by && rec.by.email), fromName: s(rec.by && rec.by.name), subject: '📱 Texted in', text: line, files: files.map(f => ({ name: f.name, ref: f.ref, type: f.type, size: f.size })) }); } catch (e) {}
    /* Job Messages + the usual in-CRM notice to the job's PM / estimator (route.js; the sender never) */
    const tell = await tellFor(data, p, rec);
    const msg = { id: 'TI_' + hash(rec.id + '|' + target.id), pid: target.id, authorId: s(rec.by && rec.by.email), authorName: '📱 ' + s(rec.by && rec.by.name || name) + ' (texted in)', authorEmail: s(rec.by && rec.by.email),
      text: line + ' · ' + names.slice(0, 300) + ' — CRM → 📱 Texted in', tags: tell.map(x => x.id), mentions: tell.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: tell, at: new Date(_D.now()).toISOString(), source: 'textin', textin: rec.id };
    try { const has = l => l.some(x => x && x.id === msg.id); await _D.listUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); } catch (e) {}
    target.told = tell.map(x => x.e);
  } else if (t.kind === 'bid') {
    let a = null;
    try { a = await _D.bdAttach(target.id, files, { id: rec.id, sender: s(rec.by && rec.by.name || name), at: rec.at, via: '📱 text' }); } catch (e) { return { ok: false, error: s(e && e.message) || 'Not attached.' }; }
    if (a && a.jobTitle) target.title = s(a.jobTitle);
    target.attached = { files: a && a.files, already: a && a.already, notCopied: a && a.notCopied };
  } else if (t.kind === 'lead') {
    const data = await dataNow(), l = arr(data.leads).find(x => s(x.id) === target.id);
    if (!l) return { ok: false, error: 'No such lead.' };
    target.title = s(l.name || l.client || l.customer || l.title) || target.title;
    try { await _D.leadlog(target.id, { id: 'textin_' + rec.id, kind: 'note', dir: 'in', via: '📱 text', at: rec.at, from: { name: s(rec.by && rec.by.name), email: s(rec.by && rec.by.email) }, to: [], cc: [], subject: '📱 Texted in by ' + s(rec.by && rec.by.name), text: line, files: files.map(f => f.name) }); } catch (e) {}
    /* TEXTJOB: and in the lead's notes, the files with it (the CRM puts them on the lead; its job gets them) */
    try { await require('./textjob.js').note({ leadId: target.id, who: rec.by, sid: rec.id, at: rec.at, text: s(rec.text) || 'Texted ' + files.length + ' file' + (files.length === 1 ? '' : 's'), files }); } catch (e) {}
  } else if (t.kind === 'receipt') {
    let bufs = arr(o.bufs);
    if (!bufs.length) { for (const f of files) { try { const b = await require('./invmail.js').loadRef(f.ref); if (b && b.length) bufs.push(Object.assign({}, f, { buf: b })); } catch (e) {} } }
    const mail = { id: rec.id, messageId: '<' + rec.id + '@text.grayco>', from: { email: s(rec.by && rec.by.email), name: s(rec.by && rec.by.name) }, subject: clip(o.said || rec.text || 'Receipt texted in', 200) || 'Receipt texted in',
      text: [o.said || rec.text].concat(arr(rec.ctx).map(x => x.body)).filter(Boolean).join('\n'), date: rec.at, files: bufs.filter(f => f.buf).map(f => ({ name: f.name, type: f.type, size: f.size, buf: f.buf })), skipped: [] };
    let r = null; try { r = await _D.receipt(mail); } catch (e) { return { ok: false, error: s(e && e.message) || 'Receipt not kept.' }; }
    if (!r || r.ok === false || r.ignored) return { ok: false, error: s(r && (r.ignored || r.error)) || 'Receipt not kept.' };
    target.title = s(r.job) || ''; target.moneyId = s(r.id); target.route = s(r.route);
  } else if (t.kind === 'general') {
    target.title = 'General';
  } else return { ok: false, error: 'Pick a job, bid or lead.' };
  const at = new Date(_D.now()).toISOString();
  await patch(rec.id, x => { x.status = 'filed'; x.target = target; x.filedAt = at; x.filedBy = o.byCrm ? s(o.byCrm) : 'text (' + (o.how || 'exact match') + ')'; });
  if (o.byCrm) { try { await _D.listUpdate('gc_office_tasks', l => { const tk = l.find(y => y && y.id === 'textin_' + rec.id && !y.done); if (!tk) return null; tk.done = true; tk.doneAt = at; tk.doneBy = s(o.byCrm); tk.updatedAt = at; return { list: l, check: () => true }; }); } catch (e) {} }
  else { try { await _D.listUpdate('gc_office_tasks', l => { const tk = l.find(y => y && y.id === 'textin_' + rec.id && !y.done); if (!tk) return null; tk.done = true; tk.doneAt = at; tk.doneBy = 'filed by text'; tk.updatedAt = at; return { list: l, check: () => true }; }); } catch (e) {} }
  return { ok: true, target, files: files.length };
}

/* ── patch TEXTRECEIPT: texted receipts and texted expenses (lost receipts) ── */
function TX(){ return require('./textexpense.js'); }
/* the existing reader (doc-post textOf) says, clearly, a store receipt: the receipt kind only, a total with cents, and tax / tender / thanks */
function receiptWords(t){
  t = s(t); if (t.length < 20) return false;
  let P = null; try { P = require('./docpost.js').parse(t, ''); } catch (e) { return false; }
  if (!P || P.kind !== 'receipt' || arr0(P.kinds).some(k => k !== 'receipt' && k !== 'invoice')) return false;
  return /\btotal\b[^\n]{0,40}\d+\.\d{2}/i.test(t) && /\b(sub\s*-?\s*total|tax|change\s+due|visa|mastercard|amex|discover|debit|cash|thank\s+you)\b/i.test(t);
}
async function readsAsReceipt(f){
  if (!f || !f.buf || !/^image\//.test(s(f.type))) return false;
  let r = null; try { r = await _D.readText(f.buf, EXT[f.type] || 'jpg', f.type); } catch (e) { r = null; }
  return receiptWords(r && r.text);
}
/* the ONE job a texted expense names: PO / job number, street, customer full name, full job name — two or none → null (+ why) */
function expenseJob(body, ctx){
  const ids = {}, why = {};
  const d = decide(body, ctx);
  if (d && d.unsure) { arr(d.cands).forEach(c => { ids[c.kind + ':' + c.id] = 1; }); }
  else if (d) { ids[d.kind + ':' + d.id] = 1; why[d.kind + ':' + d.id] = d.why; }
  PT().poJobs(body, ctx.jobs).forEach(x => { const k = 'job:' + s(x.p.id); ids[k] = 1; if (!why[k]) why[k] = x.why; });
  const keys = Object.keys(ids);
  if (keys.length !== 1 || keys[0].indexOf('job:') !== 0) return { p: null, n: keys.length };
  const p = ctx.jobs.find(x => 'job:' + s(x.id) === keys[0]);
  return p ? { p, why: s(why[keys[0]]) || 'exact match', n: 1 } : { p: null, n: 0 };
}
async function textExpense(p, who, body, at, sid){
  const ph = phone10(p.From), key = sid || hash(ph + '|' + body + '|' + at.slice(0, 16)), tiId = 'TX_' + key;
  if ((await listOf()).some(x => x && x.id === tiId)) return { handled: true, staff: who.email, skipped: 'already handled' };
  const ctx = await placesCtx(), J = expenseJob(body, ctx), p0 = J.p;
  const remove = p0 ? [jobPO(p0), s(p0.client || p0.customer || p0.clientName), s(p0.name)] : [];
  const P = TX().parse(body, _D.now(), { remove });
  const name = s(who.name) || who.email;
  if (!p0 || P.amount == null) {
    /* nothing recorded: one ask, the text in 📱 Texted in + ONE Office To-Do */
    const why = P.amount == null ? (P.amounts.length > 1 ? 'more than one amount' : 'no amount') : (J.n > 1 ? 'more than one job named' : 'no job named exactly');
    const rec = { id: tiId, at, by: { email: who.email, name }, text: clip(body, 1500), ctx: [], files: [], skipped: [], status: 'unfiled', target: null, cands: [], kind: 'expense', expense: { why, amount: P.amount, vendor: P.vendor, what: P.what, date: P.date } };
    const saved = await save(rec);
    if (saved === 'dup') return { handled: true, staff: who.email, skipped: 'already handled' };
    try { await _D.officeTodo('textin_' + tiId, '📱 ' + clip(name, 40) + ' texted an expense — not logged (' + why + ')', '"' + clip(body, 160) + '" — It needs the amount and ONE job (PO or street address). CRM → 📱 Texted in (' + site() + '/?textin=1). Nothing was booked.', { kind: 'textin', textinId: tiId }); } catch (e) {}
    await ctxAdd(who.email, { at, body: clip(body, 500), sid });
    const reply = 'GrayCo: Not logged — ' + (P.amount == null ? 'I need the amount' : 'not sure which job') + '. Text the amount and the job\'s PO or street address together (like "expense $45.20 Home Depot PO T601").';
    const sent = await answer(ph, reply, p.To, who, at);
    return { handled: true, kind: 'expense ask', staff: who.email, id: tiId, recorded: false, why, reply, sent };
  }
  const title = jobTitle(p0), po = jobPO(p0), label = P.vendor || P.what || 'expense', mid = 'MM-' + hash('textexpense|' + key);
  const job = { pid: s(p0.id), name: title, address: s(p0.address || p0.jobAddress), po, pm: s(p0.pm || p0.projectManager), conf: 100, why: J.why + ' (texted by ' + name + ')' };
  /* the expense (the same fields as an expense on the job; lostReceipt: true like the CRM's "Lost receipt — post the expense") */
  const exp = { amount: P.amount, amt: P.amount, vendor: P.vendor, what: P.what, desc: clip((P.vendor ? P.vendor + (P.what ? ' — ' + P.what : '') : P.what) || 'Texted expense', 120), date: P.date,
    paidWith: P.paidWith, cardLast4: P.cardLast4, pid: job.pid, po, job: title, lostReceipt: true, source: 'text', who: { email: who.email, name }, when: at, text: clip(body, 300) };
  const mrec = { id: mid, kind: 'receipt', at, from: who.email, fromName: name, subject: clip('Lost receipt — ' + TX().money(P.amount) + ' ' + label + ' — texted in by ' + name, 200), text: clip(body, 1500),
    files: [], skipped: [], via: '📱 text', vias: ['📱 text'], cameTo: [], mids: [], textin: tiId, textExpense: true, lostReceipt: true, source: 'text', po, exp,
    si: { v: 1, route: 'book', why: job.why, placedBy: job.why, job, top: [job], read: { vendor: P.vendor || P.what, total: P.amount, invoiceDate: P.date, po }, at } };
  let w = null; try { w = await _D.listUpdate('gc_mail_money', l => l.some(x => x && x.id === mid) ? null : { list: l.concat([mrec]).slice(-800), check: l2 => l2.some(x => x && x.id === mid) }); } catch (e) { w = null; }
  if (!w || w.ok === false) return null;   /* not kept: the text goes on as before */
  const target = { kind: 'job', id: job.pid, title, why: J.why, expense: true, moneyId: mid }; if (po) target.po = po;
  await save({ id: tiId, at, by: { email: who.email, name }, text: clip(body, 1500), ctx: [], files: [], skipped: [], status: 'filed', target, cands: [], kind: 'expense', expense: exp, filedAt: at, filedBy: 'text (exact match)' });
  await ctxAdd(who.email, { at, body: clip(body, 500), sid, exp: { mail: mid, ti: tiId, pid: job.pid, title, amount: P.amount, label } });
  const reply = 'GrayCo: Logged ' + TX().money(P.amount) + ' ' + label + ' → ' + title + ' (no receipt). Text a photo if you find it.';
  const sent = await answer(ph, reply, p.To, who, at);
  return { handled: true, kind: 'expense', staff: who.email, id: tiId, recorded: true, moneyId: mid, target, expense: exp, reply, sent };
}
/* the photo that follows a texted expense: it becomes that expense's receipt (gc_mail_money: files + lostReceipt false) */
async function expenseReceipt(p, who, pend, o){
  const e = pend.exp, at = o.at, name = s(who.name) || who.email, ph = phone10(p.From);
  const fl = o.files.map(f => ({ name: f.name, type: f.type, size: f.size, ref: f.ref, sha: f.sha }));
  let found = false;
  try { await _D.listUpdate('gc_mail_money', l => { const r = l.find(x => x && x.id === e.mail); if (!r) return null; found = true; if (arr(r.files).length) return null;
    r.files = fl; r.lostReceipt = false; r.receiptFound = at; r.receiptBy = name; if (r.exp) { r.exp.lostReceipt = false; r.exp.receiptFound = at; }
    return { list: l, check: l2 => l2.some(x => x && x.id === e.mail && arr(x.files).length) }; }); } catch (err) { found = false; }
  if (!found) return null;
  const target = { kind: 'receipt', id: 'receipt', title: s(e.title), why: 'the expense they texted at ' + hm(pend.at), moneyId: e.mail, expense: true };
  const saved = await save({ id: o.id, at, by: { email: who.email, name }, text: clip(o.body, 1500), ctx: o.prev.slice(-4).map(x => ({ at: x.at, body: clip(x.body, 300) })), files: fl, skipped: o.skipped.slice(0, 10), status: 'filed', target, cands: [], filedAt: at, filedBy: 'text (' + target.why + ')' });
  if (saved === 'dup') return { handled: true, staff: who.email, skipped: 'already handled' };
  try { await _D.kvCas(CTX, v => { const c = obj(v), l = arr(c[low(who.email)]), row = l.find(x => x.exp && x.exp.mail === e.mail); if (!row) return undefined; row.exp.got = at; return c; }); } catch (err) {}
  let reply = 'GrayCo: Receipt attached → ' + TX().money(e.amount) + ' ' + s(e.label) + ' (' + s(e.title) + ').';
  if (o.skipped.length) reply += ' ' + o.skipped.length + ' file' + (o.skipped.length === 1 ? '' : 's') + ' did not come through. ' + LIMIT_TEXT;
  const sent = await answer(ph, reply, p.To, who, at);
  return { handled: true, kind: 'expense receipt', staff: who.email, id: o.id, files: fl.length, target, reply, sent };
}

/* ── the CRM's 📱 Texted in (textin.js) ── */
async function list(o){
  o = o || {};
  let items = (await listOf()).slice().reverse();
  if (o.pid) items = items.filter(x => x.target && x.target.kind === 'job' && s(x.target.id) === s(o.pid));
  return items.slice(0, 150);
}
async function choices(){
  const ctx = await placesCtx();
  const st = a => s(a).split(',')[0].trim();
  return { jobs: ctx.jobs.filter(p => !/^(complete|completed|closed|archived|paid)$/i.test(s(p.status))).map(p => ({ id: s(p.id), name: jobTitle(p), po: jobPO(p), street: st(p.address || p.jobAddress) })).slice(0, 800),
    bids: ctx.bids.map(b => ({ id: s(b.id), title: s(b.title), po: s(b.po) })).slice(0, 500),
    leads: ctx.leads.map(l => ({ id: s(l.id), name: s(l.name || l.client || l.customer || l.title) || 'Lead', street: st(l.address) })).slice(0, 500) };
}
async function act(who, b){
  b = obj(b);
  const x = (await listOf()).find(y => y && y.id === s(b.id)); if (!x) return { code: 404, error: 'That texted-in item is gone.' };
  const me = s(who && (who.name || who.email)) || 'staff';
  if (s(b.op) === 'done') { const y = await patch(x.id, z => { z.status = 'done'; z.doneBy = me; z.doneAt = new Date(_D.now()).toISOString(); });
    try { await _D.listUpdate('gc_office_tasks', l => { const tk = l.find(t => t && t.id === 'textin_' + x.id && !t.done); if (!tk) return null; tk.done = true; tk.doneBy = me; tk.updatedAt = new Date(_D.now()).toISOString(); return { list: l, check: () => true }; }); } catch (e) {}
    return { ok: true, item: y }; }
  if (s(b.op) === 'docs') { const y = await patch(x.id, z => { z.inDocs = arr(b.docIds).map(s).slice(0, 20); z.inDocsBy = me; z.inDocsAt = new Date(_D.now()).toISOString(); }); return { ok: true, item: y }; }
  if (s(b.op) !== 'attach') return { code: 400, error: 'Unknown action.' };
  const kind = s(b.kind), id = s(b.targetId).slice(0, 120);
  if (['job', 'bid', 'lead', 'general'].indexOf(kind) < 0) return { code: 400, error: 'Pick a job, bid or lead.' };
  if (kind !== 'general' && !id) return { code: 400, error: 'Pick a job, bid or lead.' };
  if (x.status === 'filed' && x.target && x.target.kind === kind && s(x.target.id) === id) return { ok: true, item: x, already: true };
  const r = await fileTo(x, { kind, id: kind === 'general' ? 'general' : id, title: s(b.title).slice(0, 200), why: 'attached by ' + me }, { byCrm: me });
  if (!r.ok) return { code: 409, error: r.error || 'Not attached.' };
  return { ok: true, item: (await listOf()).find(y => y && y.id === x.id) || null, target: r.target };
}

module.exports = { placeNote, ctxPlace, namesPlace, textExpense, expenseReceipt, receiptWords, expenseJob, wordsOnly, whoIs, pmFile, HOLD_MS, KEY, CTX, WINDOW_MS, MAX_FILES, MAX_TOTAL, LIMIT_TEXT, inbound, processMms, fileTo, decide, hitsIn, intent, staffOf, isStaffUser, streetKey, nameFor, placeLabel, list, choices, act, handoffOk, sigOf, leadCode, _D };
