/* netlify/functions/_lib/pause.js — patch PAUSE: "⏸ Data-entry mode" (owner 10/23: "a button that stops all automatic
   everything … I need to enter all my data but don't want to send invoices to people that already got invoices").

   ONE RULE, enforced here at the lowest level (every function file installs it on its first line, so it wraps the
   global fetch before any other code of that bundle runs):
     While gc_kv "gc_automation_pause" has { on: true }, nothing leaves GrayCo for a customer, a sub, a GC or the public.
       • Resend e-mail (POST /emails, /emails/batch): sent ONLY when every to / cc / bcc address is @grayco-cs.com (or a
         subdomain such as in.grayco-cs.com) — staff alerts keep working; anything with an outside address is skipped.
       • Twilio (SMS / calls): skipped (a phone number cannot be told apart as staff).
       • Social posting / review replies: Facebook + Instagram (graph.facebook.com), TikTok (/post/), LinkedIn
         (api.linkedin.com), Google Business (mybusiness.googleapis.com), Ayrshare — every write skipped; reads go on.
       • Google Ads: ":mutate" skipped (the CRM never spends; reads go on).
       • QuickBooks writes (POST / DELETE to the QuickBooks API): refused with an error, so no fake QuickBooks id is ever
         recorded — the item simply stays "not in QuickBooks". Reads go on.
       • Any write (POST / PUT / PATCH / DELETE) to a host that is not on the known list below: refused (fail safe).
     A skipped send answers like the provider would on success (so nothing retries it later and nothing piles up for
     when the pause ends) with  paused: true, skipped: 'data-entry mode'  in the body, and logs one line.
     Not affected: reads, Supabase (incl. sign-in e-mails), our own sites / functions, AI services, CompanyCam,
     Autodesk, geocoding / solar, Turnstile, staff web-push (web-push only ever goes to staff phones).
   FAIL CLOSED: when the flag cannot be read (no service key, Supabase down, bad answer) the CRM counts as PAUSED.
   The flag is read only when something is about to be sent, and cached 30 s per function instance.
   patch OWNERDEC (owner 12/4): data-entry mode ENDS BY ITSELF on Friday 2027-01-08 at 9:00 AM America/Chicago (startday.js; owner 12/28, was January 4) — a date rule read here,
   no timer: a flag turned on before that moment counts as OFF from that moment on (customer automations resume). Staff can
   turn it on again afterwards (a flag saved on / after the end date is obeyed as usual). */
'use strict';
const KEY = 'gc_automation_pause';
const CACHE_MS = 30 * 1000;
const STAFF_DOMAIN = /(^|\.)grayco-cs\.com$/i;
const ALLOW_WRITE_HOSTS = [
  /(^|\.)supabase\.co$/i, /(^|\.)grayco-cs\.com$/i, /(^|\.)netlify\.app$/i, /(^|\.)netlify\.com$/i,
  /^api\.anthropic\.com$/i, /^api\.openai\.com$/i, /^api\.deepgram\.com$/i,
  /(^|\.)companycam\.com$/i, /^developer\.api\.autodesk\.com$/i, /(^|\.)tracerfy\.com$/i,
  /^challenges\.cloudflare\.com$/i, /^oauth2\.googleapis\.com$/i, /^accounts\.google\.com$/i, /^www\.googleapis\.com$/i,
  /^solar\.googleapis\.com$/i, /^tile\.googleapis\.com$/i, /^routes\.googleapis\.com$/i,   /* patch DRIVETIMES: road drive times — a POST that only reads */
  /^maps\.googleapis\.com$/i, /^oauth\.platform\.intuit\.com$/i,
  /^www\.linkedin\.com$/i, /^tools\.brightlocal\.com$/i, /^api\.bls\.gov$/i,   /* patch PRICEUP: BLS price index — a POST that only reads */
  /^localhost$/i, /^127\.0\.0\.1$/i
];
let state = { at: 0, paused: null, why: '' };
const SD = require('./startday.js'), ENDS_AT = SD.START, ENDS_LABEL = SD.SHORT;   /* Friday 2027-01-08 09:00 America/Chicago; golive.js starts at the same moment */
const _clock = { now: function(){ return Date.now(); } };
/* a flag turned on before the end date, read at / after it → ended (the flag's own `at` is when it was last saved) */
function autoEnded(v, now){
  if (!v || !v.on) return false;
  const t = now == null ? _clock.now() : now; if (!(t >= ENDS_AT)) return false;
  const set = Date.parse(s(v.at) || s(v.since)); return !isFinite(set) || set < ENDS_AT;
}
/* patch AUTOPANEL: the custquiet tags that pass data-entry mode for texts / calls (see guardedFetch) */
const PASS_TAGS = { staff: 1, emergency: 1, reply: 1, subdoc: 1, manual: 1 };   /* patch PHONETEXT: 'manual' = a staff member typed this one text and tapped Send (texts.js send, b.manual) — not an automation (owner 12/14) */   /* patch SUBDOCDENY: 'subdoc' = a COI / W-9 we denied, told to that sub (texts and e-mails) */
/* AWAY: the phone push services. Found 11/16: "staff web-push is allowed" (above) was not true — a push host was an unknown
   host, so every push was skipped in data-entry mode. Now a push tagged 'staff' (_lib/staffpush.js: only ever staff phones)
   goes; any other push (the customer app) stays skipped. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/i, /^fcm\.googleapis\.com$/i, /^android\.googleapis\.com$/i, /(^|\.)push\.services\.mozilla\.com$/i, /(^|\.)notify\.windows\.com$/i];
function safetyTag(){ try { return String(require('./custquiet.js').tag() || ''); } catch (e) { return ''; } }
/* patch APPTWELCOME (owner 12/10: "once the lead gets made into an appointment from the lead it auto sends text to customer with
   portal link"): the ONE customer send that passes data-entry mode — the 👋 welcome for a new customer's FIRST appointment set
   from a lead (_lib/welcome.js marks its own text / e-mail with custquiet meta { apptWelcome } for exactly that item, nothing
   else). Everything after this guard still applies (🔕 switches, quiet hours, January cards). APPT_WELCOME_OFF=1 → held again. */
function apptWelcomeOff(){ return /^(1|true|yes|on)$/i.test(s(process.env.APPT_WELCOME_OFF).trim()); }
function apptWelcomePass(){
  if (apptWelcomeOff()) return false;
  try { const c = require('./custquiet.js').ctx(); return !!(c && c.meta && c.meta.apptWelcome); } catch (e) { return false; }
}
/* patch WELCOMEAPPR (owner 12/15: "Let the welcome to Grayco texts and customer portals send out but keep all other auto texts and emails
   until January 1 … as approvals to admin"): an ADMIN-APPROVED "👋 Welcome to GrayCo" or customer-portal invite card (portal.js aqSend marks
   exactly that one send with custquiet meta { welcomeAppr: <card id> }) passes data-entry mode — only before the January 8 end date (from then
   on the normal rules apply), never when WELCOME_APPR_OFF=1. Everything after this guard still applies (STOP, 🔕, quiet hours 7 PM–7 AM). */
function welcomeApprOff(){ return /^(1|true|yes|on)$/i.test(s(process.env.WELCOME_APPR_OFF).trim()); }
function welcomeApprPass(){
  if (welcomeApprOff() || !(_clock.now() < ENDS_AT)) return false;
  try { const c = require('./custquiet.js').ctx(); return !!(c && c.meta && c.meta.welcomeAppr); } catch (e) { return false; }
}

/* patch CUSTTEXT3 (owner 12/17: "the main 5" — "we can turn those on"): THE automatic customer messages that go now, with no wait for the
   go-live, no January card and no approval card: the ONE welcome with the portal link (_lib/welcome.js: first appointment / first photos /
   signing), the unsigned-paper-at-7-days text, the invoice-sent text, the due-in-3 / 1-days texts and the thank-you + review text on paid
   completion (_lib/custtext3.js). Each marks exactly its own send with custquiet meta { mainFive: <key> }; it passes data-entry mode.
   Everything after this guard still applies (STOP, consent, 🔕, customer quiet hours: 7 PM–7 AM held for 7 AM, caps). MAIN5_AUTO_OFF=1 →
   back to held (data-entry mode) / approval cards. */
function portalInviteAutoOff(){ return /^(1|true|yes|on)$/i.test(s(process.env.MAIN5_AUTO_OFF).trim()); }
function mainFiveMeta(){ try { const c = require('./custquiet.js').ctx(); return c && c.meta && c.meta.mainFive ? s(c.meta.mainFive) : ''; } catch (e) { return ''; } }
/* patch HOLDREMIND (owner 12/24: "No old messages or texts are going out, it's only for all new customers"; the start: startday.js):
   the three reminders nobody presses (unsigned paper, invoice due soon, thank-you + review) wait for the start too. The invoice-sent text stays:
   a person sent that invoice. The one welcome with the portal link stays (owner 12/21). _lib/custtext3.js does not even make them before it. */
const _hold = { until: ENDS_AT };
const REMINDERS = /^(ctext_sign7|ctext_due|thank_you_queue)(:|$)/;
function reminderHeld(key){ return REMINDERS.test(s(key)) && _clock.now() < _hold.until; }
function portalInvitePass(){
  if (portalInviteAutoOff() || !(_clock.now() < ENDS_AT)) return false;
  const k = mainFiveMeta(); return !!k && !reminderHeld(k);
}
function s(v){ return v == null ? '' : String(v); }
/* patch HOLPOST (owner 12/23: "if we press approve it'll post for us"): a social post a PERSON approved (_lib/mkt.js runDue marks exactly that
   one post with custquiet meta { approvedPost: <post id> }) goes to GrayCo's own pages in data-entry mode. Social hosts only — never an e-mail,
   a text, a call, a push, an ad change or any other outside call. APPROVED_POST_OFF=1 → held again. */
const SOCIAL_HOSTS = /^(graph\.facebook\.com|open\.tiktokapis\.com|api\.linkedin\.com|mybusiness\.googleapis\.com|api\.ayrshare\.com)$/i;
function approvedPostPass(url){
  if (/^(1|true|yes|on)$/i.test(s(process.env.APPROVED_POST_OFF).trim())) return false;
  try { const c = require('./custquiet.js').ctx(); return !!(c && c.tag === 'approvedpost' && c.meta && c.meta.approvedPost) && SOCIAL_HOSTS.test(new URL(s(url)).hostname); } catch (e) { return false; }
}
/* patch DAVISWEEK (owner 12/23: "send in all documents needed for that week to get paid with one button"): the certified payroll a PERSON sent
   with the green button on the job (_lib/davisweek.js marks exactly that send with custquiet meta { davisWeek: { to, left: 1 } }) passes data-entry
   mode: ONE e-mail, with its papers attached, that goes to the address on the panel. Never a second one, a batch, a text or anything else; nobody
   pressed = no mark = held as always. DAVIS_WEEK_OFF=1 → held. */
function davisWeekPass(opts){
  if (/^(1|true|yes|on)$/i.test(s(process.env.DAVIS_WEEK_OFF).trim())) return false;
  try { const c = require('./custquiet.js').ctx(), k = c && c.meta && c.meta.davisWeek; if (!k || !(k.left > 0) || !s(k.to)) return false;
    const m = bodyJson(opts); if (!m || Array.isArray(m) || !Array.isArray(m.attachments) || !m.attachments.length || addrList(m.to).concat(addrList(m.cc)).indexOf(s(k.to).toLowerCase()) < 0) return false;
    k.left--; return true; } catch (e) { return false; }
}
/* patch CLAIMPAUSE (owner: "a person pressing Send still sends"): an e-mail a signed-in person sends from a claim to the adjuster's side passes data-entry
   mode: exactly that one send (integrations.js marks it after _lib/claimsend.js checked person and address), nobody else on it. A customer never. */
function claimSendPass(opts){
  try { const c = require('./custquiet.js').ctx(), k = c && c.meta && c.meta.claimSend; if (!k || !(k.left > 0) || !Array.isArray(k.to) || !require('./mailguard.js').staffPressed()) return false;
    const m = bodyJson(opts); if (!m || Array.isArray(m)) return false; const all = addrList(m.to).concat(addrList(m.cc), addrList(m.bcc)); if (!all.length || !all.every(function(a){ return k.to.indexOf(a) >= 0; })) return false;
    k.left--; return true; } catch (e) { return false; }
}
function envHosts(){
  return ['URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL', 'CRM_URL', 'PORTAL_BASE_URL', 'SUPABASE_URL', 'SITE_URL'].map(function(k){
    try { return new URL(s(process.env[k])).hostname.toLowerCase(); } catch (e) { return ''; }
  }).filter(Boolean);
}
function sbEnv(){
  return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''),
           key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) };
}
function parseFlag(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return v && typeof v === 'object' ? v : null;
}
/* the flag, read with the service key straight from gc_kv; anything unreadable = paused. Until the end date a missing, empty or broken setting is
   paused too (only a saved on:false opens it); after it a missing one is not paused */
function flagOk(v){ return !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.on === 'boolean' && !(v.on === false && v.by === 'go-live'); }   /* asked before the start only: a go-live that ran on an earlier day does not open anything (START8) */
async function readFlag(){
  const e = sbEnv(), f = globalThis.fetch;   /* a GET to Supabase is never a "send", so the guard lets it through */
  if (!e.key) return { paused: true, why: 'the pause flag cannot be read (no SUPABASE_SERVICE_KEY) — failing closed' };
  try {
    const r = await f(e.url + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(KEY), { headers: { apikey: e.key, Authorization: 'Bearer ' + e.key } });
    if (!r || !r.ok) return { paused: true, why: 'the pause flag cannot be read (answer ' + (r && r.status) + ') — failing closed' };
    const rows = await r.json();
    if (!Array.isArray(rows)) return { paused: true, why: 'the pause flag answer was not a list — failing closed' };
    const v = rows[0] ? parseFlag(rows[0].value) : null;
    if (autoEnded(v)) return { paused: false, why: '', flag: Object.assign({}, v, { on: false, autoEnded: true, endedAt: new Date(ENDS_AT).toISOString() }) };   /* OWNERDEC */
    if (_clock.now() < ENDS_AT && !flagOk(v)) return { paused: true, why: 'the pause setting is missing — failing closed', flag: null };
    return { paused: !!(v && v.on), why: v && v.on ? 'data-entry mode is on' : '' , flag: v };
  } catch (err) { return { paused: true, why: 'the pause flag cannot be read (' + s(err && err.message) + ') — failing closed' }; }
}
async function isPaused(opts){
  if (!(opts && opts.fresh) && state.paused !== null && Date.now() - state.at < CACHE_MS) return state.paused;
  const r = await readFlag();
  state = { at: Date.now(), paused: r.paused, why: r.why, flag: r.flag || null };
  return r.paused;
}
function why(){ return state.why; }
function reset(){ state = { at: 0, paused: null, why: '' }; }

function addrList(v){
  const out = [];
  (Array.isArray(v) ? v : [v]).forEach(function(x){
    s(x).split(',').forEach(function(p){ const m = /<([^>]+)>/.exec(p); const a = (m ? m[1] : p).trim().toLowerCase(); if (a) out.push(a); });
  });
  return out;
}
function staffOnly(mail){
  const all = addrList(mail && mail.to).concat(addrList(mail && mail.cc), addrList(mail && mail.bcc));
  if (!all.length) return false;
  /* patch OFFICEFIX: staff = @grayco-cs.com, or a gc_staff staff e-mail (the Marketing Manager's personal address) — the
     list is loaded by guardedFetch only when a paused e-mail has an outside address (_lib/staff-mail.js, cached 5 min) */
  return all.every(function(a){ const d = a.split('@')[1] || ''; return STAFF_DOMAIN.test(d) || staffMail().isStaffEmail(a); });
}
function staffMail(){ return require('./staff-mail.js'); }
/* patch GCDOCS: a COI request to OUR insurance agent (custquiet tag 'insurer'): exactly ONE outside address (the agent), the rest ours */
function insurerOnly(mail){
  const all = addrList(mail && mail.to).concat(addrList(mail && mail.cc), addrList(mail && mail.bcc));
  const out = all.filter(function(a){ return !STAFF_DOMAIN.test(a.split('@')[1] || ''); });
  return out.length === 1 && addrList(mail && mail.to).indexOf(out[0]) >= 0;
}
/* patch PERSONWALL: an automatic customer message the limit stopped waits for the next day (_lib/custquiet.js), so it is neither lost nor "sent" */
async function waitTurn(url, o, lk, w){
  let h = null; try { const at = w.fake && w.fake.headers && w.fake.headers.get ? s(w.fake.headers.get('x-gc-retry-at')) : ''; h = await require('./custquiet.js').holdStopped(url, o, at, !!w.wait); } catch (e) { h = null; }
  if (h) await logSend(lk, o, h.ok ? (w.wait ? 'waits: automatic messages are stopped' : 'waits: daily limit reached') : 'not sent, daily limit reached', h);
  return h;
}
function bodyText(opts){ const b = opts && opts.body; return typeof b === 'string' ? b : (b && typeof b.toString === 'function' && !(b instanceof ArrayBuffer) ? s(b) : ''); }
function bodyJson(opts){ try { return JSON.parse(bodyText(opts)); } catch (e) { return null; } }

/* what a request is: null = let it through; { kind, fake } = a send to skip while paused */
function classify(url, opts){
  let u; try { u = new URL(s(url)); } catch (e) { return null; }
  const host = u.hostname.toLowerCase(), path = u.pathname, method = s((opts && opts.method) || 'GET').toUpperCase();
  const write = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  if (!write) return null;
  const tag = 'paused-' + Date.now().toString(36);
  if (host === 'api.resend.com') {
    if (/^\/emails\/batch\/?$/.test(path)) {
      const list = bodyJson(opts);
      if (Array.isArray(list) && list.length && list.every(staffOnly)) return null;
      return { kind: 'e-mail (batch)', mail: true, status: 200, fake: { data: (Array.isArray(list) ? list : [0]).map(function(_, i){ return { id: tag + '-' + i }; }) } };
    }
    if (/^\/emails\/?$/.test(path)) {
      if (staffOnly(bodyJson(opts))) return null;
      return { kind: 'e-mail', mail: true, status: 200, fake: { id: tag } };
    }
    return null;   /* domains, receiving, … */
  }
  if (host === 'api.twilio.com') {
    if (/\/Calls(\.json)?$/i.test(path)) return { kind: 'phone call', twilio: true, status: 201, fake: { sid: 'CA' + tag, status: 'queued' } };
    return { kind: 'text message', twilio: true, status: 201, fake: { sid: 'SM' + tag, status: 'queued' } };
  }
  if (PUSH_HOSTS.some(function(re){ return re.test(host); })) return { kind: 'phone push', push: true, status: 503, fake: { error: 'Data-entry mode is on — this push is paused.' } };   /* AWAY: a push service; a staff push (tagged 'staff') goes, see guardedFetch */
  if (host === 'graph.facebook.com') return { kind: 'Facebook / Instagram post', status: 200, fake: { id: tag, post_id: tag } };
  if (host === 'open.tiktokapis.com') {
    if (/\/oauth\//.test(path)) return null;
    return { kind: 'TikTok post', status: 200, fake: { data: { publish_id: tag }, error: { code: 'ok', message: '' } } };
  }
  if (host === 'api.linkedin.com') return { kind: 'LinkedIn post', status: 201, fake: { id: 'urn:li:share:' + tag }, headers: { 'x-restli-id': 'urn:li:share:' + tag } };
  if (host === 'mybusiness.googleapis.com' || host === 'mybusinessbusinessinformation.googleapis.com') return { kind: 'Google Business post / reply', status: 200, fake: { name: 'paused/' + tag } };
  if (host === 'api.ayrshare.com') return { kind: 'social post (Ayrshare)', status: 200, fake: { status: 'success', id: tag, postIds: [] } };
  if (host === 'googleads.googleapis.com') { if (/:mutate/i.test(path)) return { kind: 'Google Ads change', status: 200, fake: { results: [] } }; return null; }
  if (/(^|\.)quickbooks\.api\.intuit\.com$/i.test(host)) return { kind: 'QuickBooks write', status: 503, fake: { Fault: { Error: [{ Message: 'Data-entry mode is on — nothing is sent to QuickBooks.', code: 'paused' }], type: 'paused' } } };
  if (ALLOW_WRITE_HOSTS.some(function(re){ return re.test(host); }) || envHosts().indexOf(host) > -1) return null;
  return { kind: 'outside call (' + host + ')', status: 503, fake: { error: 'Data-entry mode is on — outside calls are paused.' } };
}

function fakeResponse(c){
  const gl = !!(c.headers && c.headers['x-gc-golive']);   /* patch GOLIVE2: a "before go-live" skip is not data-entry mode */
  const jan = !!(c.headers && c.headers['x-gc-january']);   /* patch GOLIVE2 JANUARY: a card on ✅ Approvals, not data-entry mode */
  const body = Object.assign({}, c.fake, jan ? { january: true, queuedForApproval: c.headers['x-gc-january'] === 'card' } : gl ? { skipped: 'before go-live', beforeGoLive: true } : { paused: true, skipped: 'data-entry mode' });
  const headers = Object.assign({ 'Content-Type': 'application/json' }, gl || jan ? {} : { 'x-gc-paused': '1' }, c.headers || {});
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: c.status, headers: headers });
  return { ok: c.status < 300, status: c.status, headers: { get: function(k){ return headers[k] || headers[s(k).toLowerCase()] || null; } }, json: async function(){ return body; }, text: async function(){ return JSON.stringify(body); } };
}
/* patch MAILALL: every e-mail / text the CRM itself sends (sent, paused or failed) goes into the admins' "🌐 All GrayCo
   e-mail" index — metadata only (from, to, subject, kind, job, status), never the body. Logged here, at the one place
   every send passes, so no function can be missed. A slow or broken index never holds a send up (0.8 s cap, errors ignored). */
function sendKind(url, opts){
  let u; try { u = new URL(s(url)); } catch (e) { return null; }
  const method = s((opts && opts.method) || 'GET').toUpperCase(); if (method !== 'POST') return null;
  const host = u.hostname.toLowerCase();
  if (host === 'api.resend.com' && /^\/emails\/batch\/?$/.test(u.pathname)) return 'batch';
  if (host === 'api.resend.com' && /^\/emails\/?$/.test(u.pathname)) return 'email';
  if (host === 'api.twilio.com' && /\/Messages(\.json)?$/i.test(u.pathname)) return 'sms';
  return null;
}
/* patch MYEMAIL: a person writes from his own mailbox in "My email" and presses Send (my-email.js). It is in his own Sent folder, so the CRM keeps no copy of it */
function ownMail(){ try { const c = require('./apprsend.js').senderOf(); return !!(c && c.own === true && safetyTag() === 'manual'); } catch (e) { return false; } }
async function logSend(kind, opts, status, res){
  if (kind === 'email' && ownMail()) return;
  try {
    const X = require('./mailidx.js');
    let ids = [];
    try { const r = res && typeof res.clone === 'function' ? res.clone() : null; const j = r ? await r.json() : null; if (j) ids = j.sid ? [j.sid] : j.id ? [j.id] : Array.isArray(j.data) ? j.data.map(function(x){ return x && x.id; }) : []; } catch (e) {}
    let rows = [], payloads = [];
    if (kind === 'sms') { const p = {}; try { new URLSearchParams(bodyText(opts)).forEach(function(v, k){ p[k] = v; }); } catch (e) {} rows = [X.crmRow('sms', '', p, status, ids[0])]; payloads = [null]; }
    else if (kind === 'batch') { payloads = bodyJson(opts) || []; rows = payloads.map(function(m, i){ return X.crmRow('email', '', m, status, ids[i]); }); }
    else { payloads = [bodyJson(opts) || {}]; rows = [X.crmRow('email', '', payloads[0], status, ids[0])]; }
    /* patch LEADACCT: a forwarded bid-site account e-mail (header X-GC-Private) — its row and kept body hold no subject, snippet or body
       (verification links, reset links and codes are never kept in the CRM) */
    payloads.forEach(function(m, i){ const h = (m && m.headers) || {}; if (!(h['X-GC-Private'] || h['x-gc-private']) || !rows[i]) return;
      rows[i].subject = '[account e-mail — not kept]'; rows[i].snippet = ''; payloads[i] = Object.assign({}, m, { subject: rows[i].subject, html: '', text: '' }); });
    /* patch MAILOPEN: a staff member's own button in an e-mail is for that person only: the kept copy has the normal CRM address */
    if (bodyText(opts).indexOf('mail-open') > -1) payloads = payloads.map(function(m){ return m && Object.assign({}, m, { html: require('./mailopen.js').plain(m.html), text: require('./mailopen.js').plain(m.text) }); });
    /* patch SENTLOG: each e-mail's type, its body kept (we wrote it) and — when it asks for something — its follow-up */
    let SL = null; try { SL = require('./sentlog.js'); SL.decorate(rows, payloads); } catch (e) { SL = null; }
    await Promise.race([Promise.all([X.logCrmSend(rows), SL ? SL.onSent(rows, payloads).catch(function(){}) : null]), new Promise(function(r){ setTimeout(r, 1500); })]);
  } catch (e) {}
}
/* patch BIDPATH (CODEFIX:130): a fetch the guard already checked is not checked again. When a bundle wraps fetch twice (pause → brand.js
   installResend → a lazily required function file installs pause again), the outer guard's send ran through the inner guard too: every
   sign-in code counted twice against the per-address cap and the second code of the day was dropped. The final send now runs inside
   guardAls, and a guard reached from inside it passes the call straight through. */
/* NEWONLY: the same stopped message is asked again by the next run: one line a day in "Sent by the CRM" is enough */
async function onceADay(lk, o){ try { const M = require('./mailguard.js'); return (await M.D.hit('nb:' + M.chicago(M.D.now()).day + ':' + M.h(M.outAddrs(lk, o).join(',') + '|' + bodyText(o).slice(0, 400)), 86400)) === 1; } catch (e) { return true; } }
const guardAls = new (require('async_hooks').AsyncLocalStorage)();
async function guardedFetch(raw, url, opts){
  if (guardAls.getStore()) return raw.call(globalThis, url, opts);
  const target = url && typeof url === 'object' && url.url ? url.url : url;
  let o = opts || (url && typeof url === 'object' && url.method ? { method: url.method } : undefined);
  /* patch PERSONWALL: the sign-in service says who this is: a staff member → what this request sends is a person's own click, never "automatic" */
  if (/\/auth\/v1\/user$/.test(s(target).split('?')[0]) && (!o || !o.method || s(o.method).toUpperCase() === 'GET')) {
    const ru = await raw.call(globalThis, url, opts);
    try { if (ru && ru.ok && typeof ru.clone === 'function') { const hs = (o && o.headers) || {}, m = /^Bearer\s+(\S+)$/i.exec(s(hs.Authorization || hs.authorization)), em = m ? s((await ru.clone().json()).email).toLowerCase() : '';
      if (em) { if (!staffOnly({ to: em })) await staffMail().load(); if (staffOnly({ to: em })) require('./mailguard.js').noteStaff(m[1]); } } } catch (e) {}
    return ru;
  }
  let c = classify(target, o); const lk = sendKind(target, o);
  if (lk && lk !== 'sms' && !staffOnly(bodyJson(o))) { try { await staffMail().load(); } catch (e) {} }   /* a staff member's own address is staff, not a customer */
  /* patch MAILGUARD: an AI reader called while an inbound e-mail / public request is handled → the reader budget (over → 429, the caller
     falls back to its plain rules) */
  if (o && s(o.method).toUpperCase() === 'POST' && /^https:\/\/api\.(anthropic|openai)\.com\//i.test(s(target))) {
    let MGr = null; try { MGr = require('./mailguard.js'); } catch (e) { MGr = null; }
    if (MGr && MGr.ctxKind()) { let ok = { ok: true }; try { ok = await MGr.readerTake(bodyText(o)); } catch (e) {} if (!ok.ok) { const bj = JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'GrayCo reader budget: ' + ok.why } }); return typeof Response === 'function' ? new Response(bj, { status: 429, headers: { 'Content-Type': 'application/json', 'x-gc-guard': '1' } }) : { ok: false, status: 429, headers: { get: function(){ return null; } }, json: async function(){ return JSON.parse(bj); }, text: async function(){ return bj; } }; } }
  }
  /* patch OFFICEFIX: an e-mail to staff at a personal address (a gc_staff row) still goes while paused — one cached read */
  if (c && c.mail && await isPaused()) { try { await staffMail().load(); c = classify(target, o); } catch (e) {} }
  /* patch AUTOPANEL: safety keeps working in data-entry mode — a text or call (Twilio) that the sender tagged with
     custquiet.run('staff' | 'emergency' | 'reply', …) still goes: staff alerts / on-call / staff relays ('staff'), the
     emergency call chain and replies to an emergency the customer started ('emergency'), and the HELP answer / a sign-in
     code the person just asked for ('reply'). Every other send stays skipped. */
  /* patch RESETMAIL (owner 11/13: a sub's "Forgot password" never arrived): a sign-in code or password-reset link the person
     just asked for (tagged custquiet.run('reply', …)) is e-mailed in data-entry mode too — it is not GrayCo reaching out. */
  if (c && c.mail && safetyTag() === 'subdoc' && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (a denied COI / W-9, to that sub)'); } catch (e) {} c = null; }   /* patch SUBDOCDENY */
  if (c && c.mail && safetyTag() === 'insurer' && insurerOnly(bodyJson(o)) && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (COI request to our insurance agent)'); } catch (e) {} c = null; }   /* patch GCDOCS: to OUR insurer, not a customer */
  if (c && c.mail && safetyTag() === 'reply' && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (sign-in / reset the person asked for)'); } catch (e) {} c = null; }
  /* patch BIDINVITE (owner 11/20: "I need to be able to send links right now to subs to sign up for the portal, with data entry still on"):
     a bid invite / sign-up link to a SUB or SUPPLIER (tagged custquiet.run('trade', …) — bid-hub invite / signuplink, subportal invite-send)
     is not a customer send: its e-mail and its text go in data-entry mode. Customer sends stay blocked. */
  if (c && c.kind === 'e-mail' && ownMail()) c = null;   /* patch MYEMAIL: a person's own Send is not an automatic message: the pause does not stop it; every guard below still looks */
  if (c && (c.mail || c.twilio) && safetyTag() === 'trade' && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (sub / supplier invite)'); } catch (e) {} c = null; }
  if (c && (c.mail || c.twilio) && apptWelcomePass() && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (first-appointment welcome, owner 12/10)'); } catch (e) {} c = null; }   /* patch APPTWELCOME */
  if (c && (c.mail || c.twilio) && welcomeApprPass() && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (admin-approved welcome / portal invite card, owner 12/15)'); } catch (e) {} c = null; }   /* patch WELCOMEAPPR */
  if (c && (c.mail || c.twilio) && portalInvitePass() && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (the main 5: ' + mainFiveMeta() + ', owner 12/17)'); } catch (e) {} c = null; }   /* patch CUSTTEXT3 */
  if (c && !c.mail && !c.twilio && !c.push && approvedPostPass(target) && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (approved by a person, owner 12/23)'); } catch (e) {} c = null; }   /* patch HOLPOST */
  if (c && c.kind === 'e-mail' && await isPaused() && davisWeekPass(o)) { try { console.log('[pause] let through ' + c.kind + ' (certified payroll a person sent, owner 12/23)'); } catch (e) {} c = null; }   /* patch DAVISWEEK */
  if (c && c.kind === 'e-mail' && await isPaused() && claimSendPass(o)) { try { console.log('[pause] let through ' + c.kind + ' (a person sent it from a claim to the adjuster)'); } catch (e) {} c = null; }   /* patch CLAIMPAUSE */
  if (c && c.push && safetyTag() === 'staff') c = null;   /* AWAY: a staff phone push */
  if (c && c.twilio && PASS_TAGS[safetyTag()] && await isPaused()) { try { console.log('[pause] let through ' + c.kind + ' (tagged ' + safetyTag() + ')'); } catch (e) {} c = null; }
  if (c && await isPaused()) {
    let host = ''; try { host = new URL(s(target)).hostname; } catch (e) {}
    try { console.log('[pause] skipped ' + c.kind + ' → ' + host + ' (data-entry mode' + (state.why && !/data-entry mode is on/.test(state.why) ? '; ' + state.why : '') + ')'); } catch (e) {}
    if (c.mail || c.twilio) { try { const b = skipAls.getStore(); if (b) b.skipped.push(c.kind); } catch (e) {} }   /* patch WELCOMEAPPR item 4: an approved card's send that was skipped here is HELD, never marked sent */
    const fake = fakeResponse(c);
    if (lk) await logSend(lk, o, 'paused', fake);
    return fake;
  }
  /* patch NEWONLY (owner 12/24: "Start Jan 4 yes … only for all new customers"): automatic texts and e-mails go to customers first added on or
     after January 8 only; everybody from before sees it on the portal page. One rule: _lib/newcust.js. It cannot run → not sent. */
  if (lk) {
    let meta = {}, wn = null; try { const cx = require('./custquiet.js').ctx(); meta = (cx && cx.meta) || {}; } catch (e) {} let GLn = null; try { GLn = require('./golive.js'); } catch (e) {}
    const son = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
    try { wn = await require('./newcust.js').gate(lk, o, { tag: safetyTag(), auto: GLn && GLn.autoOf ? GLn.autoOf() : null, staffOnly: son, meta: meta }); }
    catch (e) { const say = 'Not sent: the check for new customers could not run'; wn = { why: say, fake: fakeResponse({ status: 503, fake: { error: say }, headers: { 'x-gc-guard': 'before', 'x-gc-say': say } }) }; }
    if (wn && wn.wait) { const hw = await waitTurn(target, o, lk, wn); if (hw) return hw; }
    if (wn) { try { console.log('[newonly] ' + (lk === 'sms' ? 'text' : 'e-mail') + ' not sent (' + wn.why + ')'); } catch (e) {} try { const b = skipAls.getStore(); if (b) b.skipped.push(wn.before ? 'before: ' + wn.why : 'guard: ' + wn.why); } catch (e) {}
      if (await onceADay(lk, o)) await logSend(lk, o, 'not sent: ' + wn.why, wn.fake); return wn.fake; }
  }
  /* patch GOLIVE2 (owner 12/4: "nothing from past going out ever"): the last guard — an automatic customer e-mail / text whose
     source record (marked by golive.withSource) is dated before the go-live cutoff is refused here, answered like a success
     (nothing retries it) and logged "skipped: before go-live". Staff sends are never touched. */
  if (lk) {
    let GL = null; try { GL = require('./golive.js'); } catch (e) { GL = null; }
    if (GL && GL.sourceOf() && safetyTag() !== 'staff' && safetyTag() !== 'manual') {   /* patch PHONETEXT: a person's own text is not "from the past" */
      const staffMailOnly = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
      let why = ''; if (!staffMailOnly) { try { why = await GL.refuseSend(); } catch (e) { why = ''; } }
      if (why) {
        try { console.log('[golive] ' + why + ' — ' + (lk === 'sms' ? 'text' : 'e-mail') + ' not sent'); } catch (e) {}
        const tagG = 'golive-' + Date.now().toString(36);
        const fakeG = fakeResponse({ status: lk === 'sms' ? 201 : 200, fake: lk === 'sms' ? { sid: 'SM' + tagG, status: 'skipped' } : lk === 'batch' ? { data: [{ id: tagG }] } : { id: tagG }, headers: { 'x-gc-golive': 'skipped' } });
        await logSend(lk, o, 'skipped: before go-live', fakeG);
        return fakeG;
      }
    }
  }
  /* patch SUBBLOCK: a ⛔ blocked sub (_lib/subblock.js) — never an e-mail or a text from the CRM, whatever the tag (no "send anyway"):
     their address is taken off the e-mail (nothing left → skipped, logged "blocked sub"), a text to their number is skipped */
  if (lk) {
    let SBK = null; try { SBK = require('./subblock.js'); } catch (e) { SBK = null; }
    if (SBK) {
      let g = null; try { g = await SBK.guard(lk, o); } catch (e) { g = null; }
      if (g && g.fake) { await logSend(lk, o, 'blocked sub', g.fake); return g.fake; }
      if (g && g.opts) { o = g.opts; opts = g.opts; }
    }
  }
  /* patch OWNERDEC C: a person whose e-mail / texts are switched off (_lib/contactpref.js) — their address is taken off the
     e-mail, or the send is skipped (logged "blocked"); a staff member's "send anyway" runs inside contactpref.allow() */
  if (lk) {
    let CP = null; try { CP = require('./contactpref.js'); } catch (e) { CP = null; }
    if (CP) {
      let g = null; try { g = await CP.guard(lk, o); } catch (e) { g = null; }
      if (g && g.fake) { await logSend(lk, o, 'blocked', g.fake); return g.fake; }
      if (g && g.opts) { o = g.opts; opts = g.opts; }
    }
  }
  /* patch NOMASS (owner 12/23: "never think it's ok to mass email or text anyone, don't let that happen"): the same or near-same message to
     more than a handful of different people → the rest wait as ONE ✅ Approvals card (_lib/custquiet.js mass). It fails closed. */
  if (lk) {
    const soM = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
    let hm = null; try { hm = await require('./custquiet.js').mass(lk, o, { staffOnly: soM }); } catch (e) { hm = fakeResponse({ status: 503, fake: { error: 'The mass-send guard could not run — not sent' }, headers: { 'x-gc-mass': 'refused' } }); }
    if (hm) { await logSend(lk, o, hm.ok ? 'held: same message to many people (✅ Approvals)' : 'not sent: mass-send guard', hm); return hm; }
  }
  /* patch MAILGUARD: 🛡 the outbound guard — at most N automatic messages to one address a day, a system-wide hourly cap, loops pause
     their automation, a bounce storm pauses automatic sends (_lib/mailguard.js). Staff-only mail and emergencies are never touched. */
  if (lk) {
    let MGo = null; try { MGo = require('./mailguard.js'); } catch (e) { MGo = null; }
    if (MGo) {
      let GLo = null; try { GLo = require('./golive.js'); } catch (e) { GLo = null; }
      const so = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
      let g = null; try { g = await MGo.outGuard(lk, o, { tag: safetyTag(), auto: GLo && GLo.autoOf ? GLo.autoOf() : null, staffOnly: so }); } catch (e) { g = null; }
      if (g && g.fake && g.grouped) { await logSend(lk, o, 'queued: ' + g.why, g.fake); return g.fake; }   /* patch BIDPATH SUB3: grouped = it will go (never reported as skipped) */
      if (g && (g.wait || g.later)) { const hw = await waitTurn(target, o, lk, g); if (hw) return hw; }
      if (g && g.fake) { try { console.log('[mailguard] outbound skipped (' + g.why + ')'); } catch (e) {} try { const b = skipAls.getStore(); if (b) b.skipped.push('guard: ' + (g.limit ? 'daily limit reached' : g.why)); } catch (e) {} await logSend(lk, o, g.limit ? 'not sent, daily limit reached' : 'skipped: guard (' + g.why + ')', g.fake); return g.fake; }   /* patch SVRESEND: a guard skip is a skip too (trackSkips) — never reported as sent */
    }
  }
  /* patch GOLIVE2 JANUARY (owner 12/4: "first month january i want everything automatic to go to approvals"): from the cutoff to
     the January end an AUTOMATIC customer e-mail / text (sent inside golive.auto(): welcome / appointment notices, estimate
     follow-up texts, signed copies, final-invoice reminders, "we need" reminders, lead texts …) becomes a waiting ✅ Approvals
     card instead (golive.januaryCard), answered like a success (logged "card: January"). Never: staff-only mail, a send tagged
     staff / emergency / reply / trade / subdoc, anything not marked automatic, a send a person approved. */
  if (lk) {
    let GL = null; try { GL = require('./golive.js'); } catch (e) { GL = null; }
    const ac = GL && GL.autoOf();
    if (ac && !PASS_TAGS[safetyTag()] && safetyTag() !== 'trade') {
      try { await GL.loadCutoff(); } catch (e) {}
      const staffMailOnly = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
      if (!staffMailOnly && !(mainFiveMeta() && !portalInviteAutoOff()) && (GL.inJanuary() || (GL.alwaysCardOf && GL.alwaysCardOf(ac.kind)))) {   /* CUSTTEXT3: the main 5 are never a card */   /* APPRINBOX (owner 12/13): lead_good_text + every customer welcome → always a card */
        let ids = null; try { ids = await GL.januaryCard(lk, bodyText(o), ac); } catch (e) { ids = null; try { console.log('[golive] January card failed: ' + s(e && e.message)); } catch (e2) {} }
        if (ids) {
          try { console.log('[golive] January: ' + ac.kind + ' ' + (lk === 'sms' ? 'text' : 'e-mail') + ' → ✅ Approvals card ' + ids.join(', ')); } catch (e) {}
          const tagJ = 'jan-' + Date.now().toString(36);
          const fakeJ = fakeResponse({ status: lk === 'sms' ? 201 : 200, fake: lk === 'sms' ? { sid: 'SM' + tagJ, status: 'queued-for-approval' } : lk === 'batch' ? { data: [{ id: tagJ }] } : { id: tagJ }, headers: { 'x-gc-january': 'card' } });
          await logSend(lk, o, 'card: January (waits for approval)', fakeJ);
          return fakeJ;
        }
        /* the card could not be written: NOT sent (never send in January without a person) */
        const fakeF = fakeResponse({ status: 503, fake: { error: 'January: the approval card could not be saved — not sent' }, headers: { 'x-gc-january': 'failed' } });
        await logSend(lk, o, 'failed: January card not saved', fakeF);
        return fakeF;
      }
    }
  }
  /* patch CUSTQUIET: 7 PM–7 AM Central a text (or an e-mail marked as a customer notice) is queued for 7 AM, not sent.
     After the data-entry check (paused = nothing, not even later). Logged when it really goes (the 7 AM release). */
  if (lk) {
    let CQ = null; try { CQ = require('./custquiet.js'); } catch (e) { CQ = null; }
    if (CQ) { const held = await CQ.guard(target, o); if (held) return held; }
  }
  /* patch APPRSEND: an approved ✉️ Auto e-mail goes from the person (Gmail as them, else Reply-To them) — AFTER every guard above */
  let SA = null; if (lk === 'email') { try { SA = require('./apprsend.js'); if (!SA.senderOf()) SA = null; } catch (e) { SA = null; } }
  /* patch SENDWALL: the last wall — nothing passes it, whatever sent it (_lib/mailguard.js wall) */
  let MGw = null, wi = null; if (lk) { try { MGw = require('./mailguard.js'); } catch (e) { MGw = null; } }
  if (MGw && MGw.wall) {
    let GLw = null, meta = {}; try { GLw = require('./golive.js'); } catch (e) {} try { const cx = require('./custquiet.js').ctx(); meta = (cx && cx.meta) || {}; } catch (e) {}
    const sw = lk === 'email' ? staffOnly(bodyJson(o)) : lk === 'batch' ? (function(l){ return Array.isArray(l) && l.length > 0 && l.every(staffOnly); })(bodyJson(o)) : false;
    wi = { tag: safetyTag(), auto: GLw && GLw.autoOf ? GLw.autoOf() : null, staffOnly: sw, meta: meta };
    let w = null; try { w = await MGw.wall(lk, o, wi); } catch (e) { w = null; }
    if (w && (w.limit || w.wait)) { const hw = await waitTurn(target, o, lk, w); if (hw) return hw; }
    if (w && w.fake) { try { console.log('[sendwall] not sent (' + w.why + ')'); } catch (e) {} try { const b = skipAls.getStore(); if (b) b.skipped.push('guard: ' + (w.limit ? 'daily limit reached' : w.why)); } catch (e) {} await logSend(lk, o, w.limit ? 'not sent, daily limit reached' : 'skipped: guard (' + w.why + ')', w.fake); return w.fake; }
  }
  const res = await guardAls.run(true, function(){ return SA ? SA.deliver(raw, url, opts) : raw.call(globalThis, url, opts); });
  if (lk && MGw && MGw.wallFailed && !(res && res.ok)) await MGw.wallFailed(lk, o, wi);
  if (lk) await logSend(lk, o, res && res.ok ? 'sent' : 'failed', res);
  if (lk && res && res.ok && !(wi && wi.staffOnly)) { const b = skipAls.getStore(); if (b) b.went.push(lk === 'sms' ? 'text' : 'e-mail'); }   /* patch INVPAGESEND: it really left, past every guard, to somebody outside the company */
  return res;
}
/* install once per bundle: wraps the global fetch (the function files call this on their first line). Each wrapper
   keeps the fetch it wrapped, so a second install (another wrapper in between, e.g. brand.js) only checks twice. */
function install(){
  if (typeof globalThis.fetch !== 'function') return module.exports;
  if (globalThis.fetch && globalThis.fetch.__gcPause) return module.exports;
  /* patch BIDPATH (CODEFIX:130): another wrapper (brand.js __orig) on top of our own → already installed below it */
  for (let f = globalThis.fetch, n = 0; f && n < 12; n++) { if (f.__gcPause) return module.exports; f = f.__orig || f.__gcRaw || null; }
  let raw = globalThis.fetch; try { raw = require('./kvsame.js').wrap(raw); } catch (e) {}   /* patch KVSAME: an unchanged big list is not downloaded again */
  const g = function(url, opts){ return guardedFetch(raw, url, opts); };
  g.__gcPause = true; g.__gcRaw = raw;
  globalThis.fetch = g;
  return module.exports;
}
/* for code that holds its own fetch: true when this send must be skipped right now */
async function shouldSkip(url, opts){ const c = classify(url, opts); if (c && c.twilio && PASS_TAGS[safetyTag()]) return false; if (c && c.mail && (safetyTag() === 'reply' || safetyTag() === 'subdoc')) return false; if (c && (c.mail || c.twilio) && safetyTag() === 'trade') return false; if (c && (c.mail || c.twilio) && apptWelcomePass()) return false; if (c && (c.mail || c.twilio) && welcomeApprPass()) return false; return !!(c && await isPaused()); }

/* patch WELCOMEAPPR item 4 (owner 12/15): portal.js runs an approved card's send inside trackSkips — a customer e-mail / text this guard
   skipped (data-entry mode) is reported back, so the card is kept "✅ Approved — not sent (data-entry mode)" (not "sent") and
   goes when the pause ends (cust-release, quiet hours kept). Only the kinds are recorded — never an address or a phone number. */
const skipAls = new (require('async_hooks').AsyncLocalStorage)();
async function trackSkips(fn){ const box = { skipped: [], went: [] }; const result = await skipAls.run(box, fn); return { result: result, skipped: box.skipped.slice(), went: box.went.slice() }; }

/* patch PORTALFIX: did pause.js answer this send itself (skipped — NOT sent, nothing queued)? Callers report "held", never "e-mailed". */
function heldAnswer(r){ try { return !!(r && r.headers && typeof r.headers.get === 'function' && s(r.headers.get('x-gc-paused')) === '1'); } catch (e) { return false; } }
module.exports = { install, isPaused, heldAnswer, why, reset, classify, staffOnly, shouldSkip, KEY, PASS_TAGS, ENDS_AT, ENDS_LABEL, autoEnded, apptWelcomeOff, apptWelcomePass, welcomeApprOff, welcomeApprPass, portalInviteAutoOff, mainFiveMeta, portalInvitePass, reminderHeld, _hold, davisWeekPass, trackSkips, _clock, _t: { readFlag, addrList, fakeResponse, sendKind, logSend } };
