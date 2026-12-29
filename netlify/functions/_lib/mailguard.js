/* netlify/functions/_lib/mailguard.js — patch MAILGUARD: 🛡 the mail & attack guard (owner 12/14).

   Owner: "Things to crm@ e-mail can only be actual GrayCo employees' e-mails, and if there is some type of bombardment of e-mails
   to anyone's address (AI or anything) stop the e-mails. If someone got our invoices@ and sent 1000 invoices it would clog up our
   CRM and hurt our business. We need to take precautions for hacking and people and AI doing things to our open CRM."
   + "Admin should be alerted of any attacks" → ONE 7 AM digest (America/Chicago) to every Admin, only when something happened, and a
     Sunday 8 AM "Security summary" card. No real-time / night alerts (setting breakQuiet exists, default OFF).
   + "BLOCK automatically from every angle without waiting for a human" — an offender (IP / fingerprint, sender, domain, a non-staff
     account) stays blocked until an Admin taps Unblock in ⚙ Admin → 🛡 Security (no timeouts). A STAFF account locked by failed logins
     can unlock itself with a code e-mailed to its own GrayCo address (/unlock.html); the IP that failed stays blocked. No other bypass
     (recovery lines for a full lock-out are at the end of docs/mailguard.sql). Conservative thresholds: a known / approved sender or a
     GrayCo person is quarantined / slowed first and blocked only on clear abuse (several times the limit).

   WHAT IT GUARDS (each caller is one line in an existing file):
     inbound mail   bid-inbox.js processEvent (crm@, invoices@, receipts@, bids@, leads@, orders@, estimates@, the Google routing copies)
                    and claim-inbox.js (claims@):  pre(data) before anything is downloaded, post(data, mail, recipients) after.
                      crm@ / estimates@ ('team')  only an ACTIVE GrayCo team member (gc_staff / the CRM's users list) whose message PASSES
                                                  SPF / DKIM / DMARC (the receiving provider's Authentication-Results, or Google's ARC
                                                  verdict for the group hop). Anything else → quarantine log, not processed, no reply.
                      invoices@ receipts@ orders@ claims@ bids@ ('known')  a sender the CRM knows (subs, vendors, suppliers, customers,
                                                  claims' adjusters, approved senders, the plan-room domains for bids@) → normal; an
                                                  unknown sender → 🛡 Quarantine — review (one tap "Approve sender" → known from then on).
                                                  Never a bill / record from an unknown sender.
                      leads@ and the rest ('open') flood rules only (leads come from the public).
                    Spoofed From (DMARC fail, or SPF fail with no DKIM pass) → quarantine everywhere.
                    Floods: > senderHour from one sender (5× for a known sender / team member before a block) → that sender is
                    BLOCKED (quarantined from then on); > boxHour to one address → that address is PAUSED (everything to it waits in
                    quarantine) until an Admin resumes it; > allHour in total → every address paused.
                    Per message: at most maxFiles attachments, maxFileMB each, maxTotalMB in all (the rest are dropped, noted). The same
                    e-mail again is known by the inboxes themselves (_lib/mailsame.js), never by one file in common.
     readers / AI   pause.js: an AI call (api.anthropic.com / api.openai.com) made while an inbound e-mail or a public request is
                    being handled counts against reader.pagesHour / pagesDay (pages estimated from the documents sent). Over budget →
                    the call is refused with 429 (the callers fall back to their plain rules) and the incident is noted.
     outbound       pause.js: an outside e-mail / text: at most out.perAddrDay automatic (or public-triggered) messages to one address a
                    day, at most 8 of any kind (_lib/personwall.js); no limit on everyone together (NOTOTAL, owner 12/22: only noted); one automation kind tripping the per-address cap 3× in an hour → THAT automation paused until
                    reviewed; a bounce storm (> out.bounceHour bounces / complaints an hour, mail-events.js) → automatic sends paused.
     public pages   _lib/pubguard.js (wraps the public functions): blocked IPs / fingerprints refused, oversized / malformed bodies
                    refused early, honeypot → bot blocked, disposable e-mail domains refused on sign-ups, per-IP limits → block,
                    failed logins → account + IP blocked, server-error spikes noted.
   STORE   gc_guard_kv (docs/mailguard.sql: private, service key only) — falls back to gc_kv until the SQL runs. Keys:
           mg_settings · mg_state { paused, outPaused, autoPaused, lastDigest, lastWeekly } · mg_blocks { key: block } ·
           mg_quarantine [ … ] · mg_incidents [ … ] · mg_known [ … ].
   COUNTS  gc_guard_hit() (atomic, shared by every instance); until the SQL runs, per instance.
   Nothing here prints an e-mail address, a subject or a body to the logs. */
'use strict';
const crypto = require('crypto');
const KEYS = { set: 'mg_settings', state: 'mg_state', blocks: 'mg_blocks', q: 'mg_quarantine', inc: 'mg_incidents', known: 'mg_known' };
const Q_MAX = 1500, INC_MAX = 600, KNOWN_MAX = 3000;
const PLAN_ROOMS = ['buildingconnected.com', 'autodesk.com', 'planhub.com', 'isqft.com', 'constructconnect.com', 'bidclerk.com', 'procore.com', 'smartbidnet.com',
  'pipelinesuite.com', 'bidmail.com', 'plangrid.com', 'dodgeprojects.com', 'construction.com', 'bluebeam.com', 'blueprintreprographics.com', 'arcdocuments.com', 'e-arc.com',
  'sam.gov', 'bidnetdirect.com', 'demandstar.com', 'bonfirehub.com', 'questcdn.com', 'planetbids.com', 'bidsync.com', 'periscopeholdings.com', 'bidexpress.com'];
const DEF = {
  on: true,
  mail: { senderHour: 20, knownMult: 5, boxHour: 100, allHour: 400, maxFiles: 10, maxFileMB: 25, maxTotalMB: 50, dedupeDays: 30, noVerdict: 'quarantine',
          boxes: { crm: 'team', estimates: 'team', invoices: 'known', receipts: 'known', orders: 'known', claims: 'known', bids: 'known', leads: 'open', other: 'open' },
          knownDomains: PLAN_ROOMS.slice() },
  reader: { pagesHour: 150, pagesDay: 600 },
  out: { perAddrDay: 3, allHour: 300, bounceHour: 25, custHour: 40, staffTextHour: 10, staffTextDay: 15, staffMailHour: 40, staffMailDay: 150 },   /* patch SENDWALL: the last five · owner 12/22 (NOTOTAL): allHour / custHour stop nothing any more — the limit is per customer */
  pub: { perIpMin: 20, perIpHour: 200, loginFails: 20, ipLoginFails: 50, bodyKB: 512, uploadMB: 15, errSpike: 25 },
  alerts: { digestHour: 7, weekly: true, breakQuiet: false }
};
const BOXES = ['crm', 'estimates', 'invoices', 'receipts', 'orders', 'claims', 'bids', 'leads'];
const BOX_RE = { crm: /^crm@/, estimates: /^estimates@/, invoices: /^(invoices|bills|billing)@/, receipts: /^receipts@/, orders: /^orders@/, claims: /^claims@/, bids: /^bids@/, leads: /^leads@/ };
const FREE = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|protonmail|proton|gmx|mail|zoho|yandex|charter|cox)\.[a-z.]+$/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function list(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function h(v){ return crypto.createHash('sha256').update(low(v)).digest('hex').slice(0, 24); }
function emailOf(x){ x = low(x && typeof x === 'object' ? (x.email || x.address) : x); const m = /<([^>]+)>/.exec(x); return (m ? m[1] : x).trim(); }
function nameOf(x){ if (x && typeof x === 'object') return s(x.name).slice(0, 80); const m = /^\s*"?([^"<]*)"?\s*</.exec(s(x)); return m ? s(m[1]).slice(0, 80) : ''; }
function domOf(e){ return low(e).split('@')[1] || ''; }
function num(v, d, lo, hi){ const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : d; }
function env(k){ return s(process.env[k]); }
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function sbKey(){ return env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'); }
function rawFetch(){ const f = globalThis.fetch; return (f && f.__gcRaw) || f; }
function chicago(ms){
  try { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', hour12: false, weekday: 'short' }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
    return { day: p.year + '-' + p.month + '-' + p.day, hour: parseInt(p.hour, 10) % 24, wd: p.weekday }; }
  catch (e) { const d = new Date(ms - 6 * 3600e3); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours(), wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] }; }
}

/* ── the request context (an inbound e-mail / a public request) — pause.js reads it for the reader budget and the outbound caps ── */
let ALS = null; try { ALS = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { ALS = null; }
function bearerOf(event){ const hs = (event && event.headers) || {}, k = Object.keys(hs).find(x => x.toLowerCase() === 'authorization'), m = /^Bearer\s+(\S+)$/i.exec(s(k && hs[k])); return m ? h(m[1]) : ''; }
function within(kind, fn, event){ if (!ALS) return fn(); const up = ALS.getStore(); return ALS.run({ kind: kind, bearer: event ? bearerOf(event) : (up && up.bearer) || '' }, fn); }
/* patch PERSONWALL: what a staff member types or presses Send on is never stopped by a limit. Who pressed is known by the sign-in that the function
   itself had checked: pause.js sees the sign-in service say "this is <staff e-mail>" and notes that token here (its hash, an hour). A made-up
   token is never noted. seen(handler): for functions that are not behind the public guard. */
const STAFF_SEEN = new Map();
function noteStaff(token){ if (STAFF_SEEN.size > 500) STAFF_SEEN.clear(); if (s(token)) STAFF_SEEN.set(h(s(token)), Date.now() + 3600e3); }
function staffPressed(){ const c = ALS && ALS.getStore(); return !!(c && (c.staff === true || (c.bearer && STAFF_SEEN.get(c.bearer) > Date.now()))); }
/* patch MAILOPEN: a staff member's own tap on their personal page from an e-mail (the caller has just checked who it is): the same as a tap in the CRM */
function asStaff(fn){ return ALS ? ALS.run({ kind: '', bearer: '', staff: true }, fn) : fn(); }
function seen(handler){ return (event, context) => within('', () => handler(event, context), event); }
function ctxKind(){ const c = ALS && ALS.getStore(); return c ? c.kind : ''; }

/* ── the store (tests swap D) ── */
const MEM = { kv: {}, hits: {} };
let TABLE = null, TABLE_AT = 0, HITS_RPC = null;
/* a read that failed because the database was busy: asked once more */
function busyAnswer(r){ return !!r && (r.status >= 500 || r.status === 408 || r.status === 429); }
async function twice(get){ let r = null, err = null; for (let i = 0; i < 2; i++) { if (i) await new Promise(z => setTimeout(z, 200 + Math.random() * 300)); err = null; try { r = await get(); if (!busyAnswer(r)) return r; } catch (e) { err = e; } } if (err) throw err; return r; }
const UNREAD = 'the list of known senders could not be read yet';
const D = {
  now: () => Date.now(),
  async sb(path, opts){ const k = sbKey(); if (!k) throw new Error('no service key'); opts = opts || {};
    return rawFetch()(sbUrl() + '/rest/v1/' + path, Object.assign({}, opts, { headers: Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, opts.headers || {}) })); },
  async table(){
    if (TABLE && D.now() - TABLE_AT < 300000) return TABLE;
    const r = await D.sb('gc_guard_kv?select=key&limit=1');
    if (r.ok) TABLE = 'gc_guard_kv'; else if (r.status === 404 || r.status === 400) TABLE = 'gc_kv'; else throw new Error('database unavailable (' + r.status + ')');
    TABLE_AT = D.now(); return TABLE;
  },
  async read(key){ const T = await D.table(); const r = await D.sb(T + '?select=value,updated_at&key=eq.' + encodeURIComponent(key)); if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0]; let v = row ? row.value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return { exists: !!row, v: v, at: row ? s(row.updated_at) : '' }; },
  async cas(key, fn){
    const T = await D.table();
    const end = process.hrtime.bigint() + 5000000000n;   /* five seconds with random waits: twenty holds at one moment all get their turn */
    for (let i = 0; i < 200; i++) {
      if (i) { if (process.hrtime.bigint() > end) break; await new Promise(z => setTimeout(z, 15 + Math.random() * Math.min(600, 60 * Math.pow(1.5, Math.min(i, 6))))); }
      const cur = await D.read(key), next = fn(cur.v == null ? null : JSON.parse(JSON.stringify(cur.v)));
      if (next === undefined) return { ok: true, unchanged: true, value: cur.v };
      const at = require('./kvlist.js').newStamp(cur.at); let r;
      if (cur.exists) { r = await D.sb(T + '?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: next, updated_at: at }) });
        if (r.ok) { const rows = await r.json().catch(() => []); if (Array.isArray(rows) && rows.length) return { ok: true, value: next }; } }
      else { r = await D.sb(T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: key, value: next, updated_at: at }) }); if (r.ok) return { ok: true, value: next }; }
    }
    return { ok: false };
  },
  /* one atomic counter step: the count in this window (win seconds) after adding n */
  async hit(k, win, n){
    n = n == null ? 1 : n;
    if (HITS_RPC !== false && sbKey()) {
      try { const r = await D.sb('rpc/gc_guard_hit', { method: 'POST', body: JSON.stringify({ p_k: k, p_win: win, p_n: n }) });
        if (r.ok) { HITS_RPC = true; const v = await r.json(); return Number(v) || 0; }
        if (r.status === 404) HITS_RPC = false; } catch (e) {}
    }
    const b = Math.floor(D.now() / 1000 / win), mk = k + '|' + b; MEM.hits[mk] = (MEM.hits[mk] || 0) + n; return MEM.hits[mk];
  },
  /* the people: active team e-mails (gc_staff + the CRM's users list) and the Admins */
  async people(){
    let users = [], staff = [], bad = false;   /* bad: a list could not be read (database busy) — never taken for "there is nobody" */
    try { const r = await twice(() => D.sb('gc_kv?select=value&key=eq.users')); if (r.ok) { const rows = await r.json(); users = list(rows && rows[0] && rows[0].value); } else bad = busyAnswer(r); } catch (e) { bad = true; }
    try { const r = await twice(() => D.sb('gc_staff?select=*')); if (r.ok) staff = list(await r.json()); else bad = bad || busyAnswer(r); } catch (e) { bad = true; }
    return { users, staff, bad };
  },
  /* the e-mail addresses the CRM's own lists hold (subs, vendors, suppliers, customers, claims) — scraped, never shown */
  async crmEmails(keys){
    const out = new Set(); keys = [].concat.apply([], keys.map(require('./kvpieces.js').keysOf));   /* a long list is kept in pieces */
    try { const r = await twice(() => D.sb('gc_kv?select=key,value&key=in.(' + keys.map(encodeURIComponent).join(',') + ')')); if (!r.ok) out.bad = busyAnswer(r); if (r.ok) { const rows = await r.json();
      (Array.isArray(rows) ? rows : []).forEach(row => { (JSON.stringify(row.value || '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).forEach(e => out.add(low(e))); }); } } catch (e) { out.bad = true; }
    return out;
  },
  /* the digest's delivery: an Approvals card + phone push + e-mail to every Admin (by role) */
  async deliver(admins, d){
    const out = { card: false, push: 0, mail: 0 };
    /* patch WATCHQUIET (owner 12/21: "I don't want these security alerts to my email or text. They should be made known and then fixed
       through this chat"): a 🛡 security watch notice (digest, weekly summary, critical "now", sub-ceiling) no longer e-mails, pushes or
       makes an Approvals card (the approvals ping would push / text that card). It stays in ⚙ Admin → 🛡 Security; the chat reads the
       scrubbed GET mailguard?digest=1. Netlify MAILGUARD_NOTIFY=1 brings the old notices back. */
    if (d.watch && !notifyOn()) return Object.assign(out, { silent: true });
    try { const r = await require('./apprinbox.js').addCard({ key: d.key, kind: d.kind || 'security_digest', title: d.title, sub: d.sub, roles: ['admin'], risk: 'high', link: '#gcadm=mailguard', where: '⚙ Admin → 🛡 Security', onApprove: 'Marks it reviewed' }); out.card = !!(r && r.ok); } catch (e) {}
    if (d.push !== false && admins.length) {
      try { const p = await require('./staffpush.js').send(admins, { title: d.title, body: d.sub, url: '/#gcadm=mailguard', tag: 'gc-security' }, { noQuiet: !!d.noQuiet }); out.push = p && Array.isArray(p.to) ? p.to.length : 0; } catch (e) {}
      try { const A = require('./auto-common.js'); const r = await A.staffMail(admins, d.title, A.shell(d.title, d.html || ('<p>' + A.esc(d.sub) + '</p>')), { noQuiet: !!d.noQuiet }); out.mail = r && r.ok ? admins.length : 0; } catch (e) {}
    }
    return out;
  }
};

function PW(){ return require('./personwall.js'); }
function request(){ return ALS ? ALS.getStore() || null : null; }

function notifyOn(){ return s(process.env.MAILGUARD_NOTIFY).trim() === '1'; }   /* patch WATCHQUIET */
/* ── settings ── */
function clean(v){
  const o = obj(v), m = obj(o.mail), r = obj(o.reader), ou = obj(o.out), p = obj(o.pub), a = obj(o.alerts), bx = obj(m.boxes);
  const boxes = {}; Object.keys(DEF.mail.boxes).forEach(k => { const x = low(bx[k]); boxes[k] = /^(team|known|open)$/.test(x) ? x : DEF.mail.boxes[k]; });
  boxes.crm = 'team';   /* the owner's rule: crm@ is GrayCo people only — not a setting */
  const kd = Array.isArray(m.knownDomains) ? m.knownDomains.map(low).map(x => x.replace(/^@/, '')).filter(x => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x) && !FREE.test('@' + x)).slice(0, 200) : DEF.mail.knownDomains.slice();
  return {
    on: o.on !== false,
    mail: { senderHour: num(m.senderHour, DEF.mail.senderHour, 3, 1000), knownMult: num(m.knownMult, DEF.mail.knownMult, 1, 50), boxHour: num(m.boxHour, DEF.mail.boxHour, 10, 10000), allHour: num(m.allHour, DEF.mail.allHour, 20, 50000),
      maxFiles: num(m.maxFiles, DEF.mail.maxFiles, 1, 40), maxFileMB: num(m.maxFileMB, DEF.mail.maxFileMB, 1, 40), maxTotalMB: num(m.maxTotalMB, DEF.mail.maxTotalMB, 1, 200), dedupeDays: num(m.dedupeDays, DEF.mail.dedupeDays, 1, 365),
      noVerdict: m.noVerdict === 'allow' ? 'allow' : 'quarantine', boxes: boxes, knownDomains: kd },
    reader: { pagesHour: num(r.pagesHour, DEF.reader.pagesHour, 5, 100000), pagesDay: num(r.pagesDay, DEF.reader.pagesDay, 10, 1000000) },
    out: { perAddrDay: num(ou.perAddrDay, DEF.out.perAddrDay, 1, 100), allHour: num(ou.allHour, DEF.out.allHour, 10, 100000), bounceHour: num(ou.bounceHour, DEF.out.bounceHour, 3, 10000),
      custHour: num(ou.custHour, DEF.out.custHour, 5, 300), staffTextHour: num(ou.staffTextHour, DEF.out.staffTextHour, 2, 60), staffTextDay: num(ou.staffTextDay, DEF.out.staffTextDay, 3, 200), staffMailHour: num(ou.staffMailHour, DEF.out.staffMailHour, 3, 200), staffMailDay: num(ou.staffMailDay, DEF.out.staffMailDay, 5, 500) },
    pub: { perIpMin: num(p.perIpMin, DEF.pub.perIpMin, 3, 1000), perIpHour: num(p.perIpHour, DEF.pub.perIpHour, 10, 100000), loginFails: num(p.loginFails, DEF.pub.loginFails, 3, 500), ipLoginFails: num(p.ipLoginFails, DEF.pub.ipLoginFails, 5, 5000),
      bodyKB: num(p.bodyKB, DEF.pub.bodyKB, 16, 8192), uploadMB: num(p.uploadMB, DEF.pub.uploadMB, 1, 50), errSpike: num(p.errSpike, DEF.pub.errSpike, 3, 10000) },
    alerts: { digestHour: num(a.digestHour, DEF.alerts.digestHour, 0, 23), weekly: a.weekly !== false, breakQuiet: a.breakQuiet === true }
  };
}
let SET = null, SET_AT = 0, BLK = null, BLK_AT = 0, ST = null, ST_AT = 0;
async function settings(fresh){ if (!fresh && SET && D.now() - SET_AT < 60000) return SET; try { SET = clean((await D.read(KEYS.set)).v); } catch (e) { SET = SET || clean(null); } SET_AT = D.now(); return SET; }
async function saveSettings(v, by){ const c = clean(v); const r = await D.cas(KEYS.set, () => Object.assign({}, c, { by: s(by).slice(0, 80), at: new Date(D.now()).toISOString() })); SET = c; SET_AT = D.now(); return r.ok ? c : null; }
async function state(fresh){ if (!fresh && ST && D.now() - ST_AT < 15000) return ST; try { ST = obj((await D.read(KEYS.state)).v); } catch (e) { ST = ST || {}; } ST_AT = D.now(); return ST; }
async function setState(fn){ const r = await D.cas(KEYS.state, v => { const o = obj(v), was = JSON.stringify(o); fn(o); return JSON.stringify(o) === was ? undefined : o; }); ST = null; return r; }   /* fn changes o in place; no change → nothing written */

/* ── blocks: for good, until an Admin unblocks (key = kind:hash) ── */
async function blocks(fresh){ if (!fresh && BLK && D.now() - BLK_AT < 15000) return BLK; try { BLK = obj((await D.read(KEYS.blocks)).v); } catch (e) { BLK = BLK || {}; } BLK_AT = D.now(); return BLK; }
function bkey(kind, v){ return kind + ':' + h(v); }
async function isBlocked(kind, v){ if (!v) return null; const b = await blocks(); const x = b[bkey(kind, v)]; return x && !x.lifted ? x : null; }
async function block(kind, v, why, label){
  if (!v) return null;
  const k = bkey(kind, v), at = new Date(D.now()).toISOString();
  let made = false;
  await D.cas(KEYS.blocks, cur => { const o = obj(cur); if (o[k] && !o[k].lifted) { o[k].hits = (o[k].hits || 1) + 1; o[k].last = at; return o; }
    made = true; o[k] = { kind: kind, label: s(label || '').slice(0, 120), why: s(why).slice(0, 200), at: at, last: at, hits: 1 }; return o; });
  BLK = null;
  if (made) await incident('block-' + kind, k, (kind === 'acct' ? 'Account locked' : 'Blocked ' + ({ ip: 'IP address', fp: 'device', sender: 'e-mail sender', domain: 'e-mail domain' }[kind] || kind)) + ' — ' + s(why).slice(0, 120), 'high');
  return k;
}
async function unblock(k, by){
  let hit = false;
  await D.cas(KEYS.blocks, cur => { const o = obj(cur); if (!o[k]) return undefined; hit = true; const x = o[k]; delete o[k];
    o['_lifted_' + Date.now().toString(36)] = Object.assign({}, x, { lifted: true, liftedBy: s(by).slice(0, 80), liftedAt: new Date(D.now()).toISOString(), was: k });
    /* keep at most 200 lifted records (archived, not purged from the log: each lift is also an incident line) */
    const lifted = Object.keys(o).filter(z => /^_lifted_/.test(z)).sort(); lifted.slice(0, Math.max(0, lifted.length - 200)).forEach(z => { delete o[z]; });
    return o; });
  BLK = null;
  if (hit) await incident('unblock', k, 'Unblocked by an Admin', 'info', { reviewed: true });
  return hit;
}

/* ── incidents: one per thing per day, the count grows (grouped, never one alert per hit) ── */
async function incident(kind, key, label, sev, extra){
  const day = chicago(D.now()).day, id = kind + ':' + s(key).slice(0, 60) + ':' + day, at = new Date(D.now()).toISOString();
  try {
    await D.cas(KEYS.inc, cur => { const l = list(cur); const x = l.find(y => y.id === id);
      if (x) { x.count = (x.count || 1) + 1; x.last = at; return l; }
      return l.concat([Object.assign({ id: id, kind: kind, label: s(label).slice(0, 200), sev: sev || 'medium', count: 1, first: at, last: at, day: day }, extra || {})]).slice(-INC_MAX); });
  } catch (e) {}
  try { console.log('[mailguard] ' + JSON.stringify({ incident: kind, sev: sev || 'medium' })); } catch (e) {}
  if (sev === 'critical') { const st = await settings(); if (st.alerts.breakQuiet) { try { await alertNow(label); } catch (e) {} } }
}
async function alertNow(label){ const a = await adminEmails(); if (a.length) await D.deliver(a, { key: 'sec:now:' + chicago(D.now()).day + ':' + h(label).slice(0, 8), kind: 'security_alert', title: '🛡 Security: ' + s(label).slice(0, 90), sub: 'Open ⚙ Admin → 🛡 Security', noQuiet: true, watch: true }); }

/* ── who ── */
let PPL = null, PPL_AT = 0;
async function people(){ if (PPL && D.now() - PPL_AT < 300000) return PPL; const p = await D.people(); if (p && p.bad) { if (PPL) return PPL; return p; } PPL = p; PPL_AT = D.now(); return p; }
function activeUser(u){ try { return require('./people.js').isActive(u); } catch (e) { return u.active !== false && !u.departed; } }
async function teamSet(){
  const p = await people(), set = new Set(), off = new Set(); set.bad = !!p.bad;   /* bad: a list could not be read */
  list(p.staff).forEach(r => { const e = low(r.email); if (!e) return; if (r.active === false) off.add(e); else set.add(e); });
  list(p.users).forEach(u => { const e = low(u.email); if (e && /@([a-z0-9-]+\.)*grayco-cs\.com$/.test(e) && activeUser(u) && !off.has(e)) set.add(e); });
  return set;
}
async function adminEmails(){
  const p = await people(), out = new Set(), off = new Set();
  list(p.staff).forEach(r => { const e = low(r.email); if (!e) return; if (r.active === false) { off.add(e); return; } if (low(r.role) === 'admin') out.add(e); });
  list(p.users).forEach(u => { const e = low(u.email); if (e && /^admin$/i.test(s(u.role)) && activeUser(u) && !off.has(e)) out.add(e); });
  return Array.from(out).filter(e => !off.has(e) && /@/.test(e));
}

/* ── which address an e-mail is for ── */
function boxOf(recips){
  const all = (recips || []).map(emailOf).filter(Boolean).filter(e => /@(in\.)?grayco-cs\.com$/.test(e));
  for (const b of BOXES) if (all.some(e => BOX_RE[b].test(e))) return b;
  return 'other';
}
/* the receiving provider's verdict (Authentication-Results; ARC for a Google group hop) */
function verdict(headers){
  const H = headers || {}, get = k => { const v = H[k] != null ? H[k] : H[k.toLowerCase()]; return Array.isArray(v) ? v.join(' ; ') : s(v); };
  const ar = get('authentication-results'), arc = get('arc-authentication-results'), rs = get('received-spf');
  const pick = (txt, m) => { const x = new RegExp('\\b' + m + '\\s*=\\s*([a-z]+)', 'i').exec(txt); return x ? low(x[1]) : ''; };
  const out = { spf: pick(ar, 'spf') || (rs ? low(rs.split(/\s/)[0]) : ''), dkim: pick(ar, 'dkim'), dmarc: pick(ar, 'dmarc'), arcDmarc: pick(arc, 'dmarc'), arcDkim: pick(arc, 'dkim'), any: !!(ar || arc || rs) };
  const fromDom = (/header\.from\s*=\s*([a-z0-9.-]+)/i.exec(ar) || [])[1] || '', dkimDom = (/header\.d\s*=\s*([a-z0-9.-]+)/i.exec(ar) || [])[1] || '';
  out.fromDom = low(fromDom); out.dkimDom = low(dkimDom);
  return out;
}
function passes(v, from){
  const dom = domOf(from), aligned = d => !!d && (d === dom || dom.endsWith('.' + d) || d.endsWith('.' + dom));
  if (v.dmarc === 'pass') return true;
  if (v.dkim === 'pass' && aligned(v.dkimDom)) return true;
  if (v.arcDmarc === 'pass' && !v.dmarc) return true;   /* the group hop: Google's own verdict of the original message */
  return false;
}
function spoofed(v){ return v.dmarc === 'fail' || (v.spf === 'fail' && v.dkim !== 'pass' && v.arcDmarc !== 'pass'); }

/* ── known senders (per address) ── */
let KN = null, KN_AT = 0, CRMK = {}, CRMK_AT = {};
async function knownList(fresh){ if (!fresh && KN && D.now() - KN_AT < 60000) return KN; try { KN = list((await D.read(KEYS.known)).v); } catch (e) { if (KN) return KN; const l = []; l.bad = true; return l; } KN_AT = D.now(); return KN; }
const CRM_KEYS = { invoices: ['subs', 'vendors', 'gc_supplier_accounts'], receipts: ['subs', 'vendors', 'gc_supplier_accounts'], orders: ['subs', 'vendors', 'gc_supplier_accounts'],
  claims: ['gc_claims', 'customers', 'subs', 'vendors'], bids: ['subs', 'vendors', 'gc_supplier_accounts', 'gc_bid_bidders'] };
/* true / false; when a list could not be read and the sender is on none of the others: throws (the e-mail is tried again, never held as a stranger) */
async function isKnown(email, box){
  email = low(email); const dom = domOf(email); if (!email || !dom) return false;
  const team = await teamSet(); if (team.has(email)) return true;
  let bad = team.bad;
  const st = await settings();
  if ((box === 'bids' || box === 'leads') /* SEENKEEP: plan rooms write to leads@ too; a busy bid day must not block them */ && st.mail.knownDomains.some(d => dom === d || dom.endsWith('.' + d))) return true;
  if (box === 'claims' && st.mail.knownDomains.some(d => dom === d || dom.endsWith('.' + d))) return true;
  const kn = await knownList(); bad = bad || !!kn.bad;
  if (kn.some(k => (k.v === email || (k.v === '@' + dom && !FREE.test(email))) && (!Array.isArray(k.boxes) || k.boxes.indexOf('*') >= 0 || k.boxes.indexOf(box) >= 0))) return true;
  const keys = CRM_KEYS[box]; if (!keys) { if (bad) throw Object.assign(new Error(UNREAD), { unread: true }); return false; }
  let set = CRMK[box];
  if (!set || D.now() - (CRMK_AT[box] || 0) > 600000) { const got = await D.crmEmails(keys); if (!got.bad) { CRMK[box] = set = got; CRMK_AT[box] = D.now(); } else if (!set) { set = got; bad = true; } }
  if (set.has(email)) return true;
  if (!FREE.test(email) && !/grayco-cs\.com$/.test(dom)) { for (const e of set) if (domOf(e) === dom) return true; }
  if (bad) throw Object.assign(new Error(UNREAD), { unread: true });
  return false;
}
async function addKnown(email, box, by){
  email = low(email); if (!/@/.test(email)) return false;
  await D.cas(KEYS.known, cur => { const l = list(cur); const x = l.find(k => k.v === email); if (x) { if (Array.isArray(x.boxes) && x.boxes.indexOf(box) < 0) x.boxes.push(box); return l; }
    return l.concat([{ v: email, boxes: [box || '*'], by: s(by).slice(0, 80), at: new Date(D.now()).toISOString() }]).slice(-KNOWN_MAX); });
  KN = null; return true;
}

/* ── quarantine ── */
function relToken(id){ return crypto.createHmac('sha256', 'mailguard-release:' + (env('RESEND_INBOUND_SECRET') || env('BID_INBOUND_SECRET') || sbKey() || 'x')).update(s(id)).digest('hex').slice(0, 32); }
function releaseOk(evt){ return !!(evt && evt.mgRelease && evt.mgTok && s(evt.mgTok) === relToken(evt.mgRelease)); }
async function quarantine(src, data, mail, box, reason, code, v){
  const d = data || {}, from = mail ? mail.from : { email: emailOf(d.from), name: nameOf(d.from) };
  const id = 'Q-' + h((s(d.email_id || d.id) || '') + '|' + emailOf(from) + '|' + s(d.subject || (mail && mail.subject)) + '|' + s(d.created_at)).slice(0, 18);
  const rec = { id: id, at: new Date(D.now()).toISOString(), src: src, box: box, from: emailOf(from).slice(0, 200), fromName: s(from && from.name).slice(0, 80), subject: s((mail && mail.subject) || d.subject).slice(0, 160),
    reason: s(reason).slice(0, 200), code: code, files: mail ? (mail.files || []).length : (Array.isArray(d.attachments) ? d.attachments.length : 0), auth: v ? { spf: v.spf, dkim: v.dkim, dmarc: v.dmarc, arc: v.arcDmarc } : null,
    evt: { email_id: s(d.email_id || d.id), from: d.from, to: d.to, cc: d.cc, subject: s(d.subject).slice(0, 300), created_at: s(d.created_at) }, status: 'held' };
  let dup = false;
  let stored = false;
  try { const w = await D.cas(KEYS.q, cur => { const l = list(cur); if (l.some(x => x.id === id)) { dup = true; return undefined; } return l.concat([rec]).slice(-Q_MAX); }); stored = !!(w && w.ok); } catch (e) { stored = false; }
  /* patch NIGHTAPPR: the hold could not be written (database down / busy) → answer 503 so the e-mail is retried (📬 Mail received
     shows it as failed with a re-run) — never a 200 "quarantined" for an e-mail that was not kept anywhere (it would be lost). */
  if (!stored && !dup) { try { console.log('[mailguard] hold not saved — asking for a retry'); } catch (e) {} return { status: 503, body: { ok: false, inbox: box, guard: code, error: 'could not save this held e-mail yet — retry' } }; }
  if (!dup) { const n = await D.hit('mq:all', 3600); if (n === 50) await incident('quarantine-burst', 'all', '50+ e-mails quarantined in one hour', 'high'); }
  return { status: 200, body: { ok: true, inbox: box, quarantined: true, guard: code, why: reason, qid: id } };
}

/* ── inbound, before anything is downloaded ── */
async function pre(data, src, o){   /* o.again: the same e-mail tried once more — it is not counted a second time for the flood limits */
  let st; try { st = await settings(); } catch (e) { return null; }
  if (!st.on) return null;
  const d = data || {}, from = emailOf(d.from), box = src === 'claims' ? 'claims' : boxOf([].concat(d.to || [], d.cc || []));
  try {
    if (await isBlocked('sender', from)) return await quarantine(src, d, null, box, 'Blocked sender (an Admin can unblock it in 🛡 Security)', 'blocked');
    if (from && !FREE.test(from) && await isBlocked('domain', domOf(from))) return await quarantine(src, d, null, box, 'Blocked e-mail domain', 'blocked');
    const S = await state();
    if (S.paused && (S.paused[box] || S.paused.all)) return await quarantine(src, d, null, box, 'This address is paused after a flood — waiting for an Admin to resume it', 'paused');
    const one = o && o.again ? 0 : 1, n1 = from ? await D.hit('ms:' + h(from), 3600, one) : 0, n2 = await D.hit('mb:' + box, 3600, one), n3 = await D.hit('ma', 3600, one);
    if (n3 > st.mail.allHour) { await setState(o => { o.paused = obj(o.paused); if (o.paused.all) return undefined; o.paused.all = { at: new Date(D.now()).toISOString(), why: n3 + ' e-mails in one hour (limit ' + st.mail.allHour + ')' }; });
      await incident('mail-flood-all', 'all', 'Mail flood — every CRM address paused (' + st.mail.allHour + '+ e-mails / hour)', 'critical'); return await quarantine(src, d, null, box, 'Mail flood — all addresses paused', 'flood'); }
    if (n1 > st.mail.senderHour) {
      const known = await isKnown(from, box).catch(e => !!(e && e.unread));
      if (!known || n1 > st.mail.senderHour * st.mail.knownMult) { await block('sender', from, n1 + ' e-mails in one hour', from); return await quarantine(src, d, null, box, 'Too many e-mails from this sender — blocked until an Admin reviews', 'flood'); }
      if (box === 'claims') { await incident('mail-busy-claims', h(from), 'A known sender sent more than ' + st.mail.senderHour + ' claim e-mails in an hour (all kept)', 'info'); return null; }   /* patch CLAIMSMAIL: a busy adjuster or program is never held */
      await incident('mail-slow-known', h(from), 'A known sender passed ' + st.mail.senderHour + ' e-mails / hour — held for review', 'medium');
      return await quarantine(src, d, null, box, 'A known sender sent more than ' + st.mail.senderHour + ' e-mails this hour — held for review (not blocked)', 'slow');
    }
    if (n2 > st.mail.boxHour) { await setState(o => { o.paused = obj(o.paused); if (o.paused[box]) return undefined; o.paused[box] = { at: new Date(D.now()).toISOString(), why: n2 + ' e-mails in one hour (limit ' + st.mail.boxHour + ')' }; });
      await incident('mail-flood-box', box, 'Mail flood to ' + box + '@ — paused until an Admin resumes it', 'critical'); return await quarantine(src, d, null, box, 'Mail flood to this address — paused', 'flood'); }
  } catch (e) { try { console.log('[mailguard] pre check skipped: ' + s(e && e.message).slice(0, 80)); } catch (x) {} }
  return null;
}
function midKey(v){ return s(v).trim().replace(/^<+|>+$/g, '').trim().toLowerCase(); }
/* ── inbound, after the e-mail is read (headers, attachments) ── */
async function post(data, mail, recips, src){
  let st; try { st = await settings(); } catch (e) { return null; }
  if (!st.on || !mail) return null;
  const from = emailOf(mail.from), box = src === 'claims' ? 'claims' : boxOf((recips && recips.length ? recips : [].concat(data && data.to || [], data && data.cc || [])));
  const pol = st.mail.boxes[box] || 'open', v = verdict(mail.headers);
  try {
    if (spoofed(v)) { await incident('spoof', box, 'Spoofed sender rejected (' + box + '@)', box === 'crm' ? 'high' : 'medium'); return await quarantine(src, data, mail, box, 'Failed SPF / DKIM / DMARC — the From address looks forged', 'spoof', v); }
    if (pol === 'team') {
      const team = await teamSet();
      if (!team.has(from) && team.bad) return { status: 503, body: { ok: false, inbox: box, error: UNREAD + ' — retry' } };
      if (!team.has(from)) { await incident('crm-outsider', box, box + '@: e-mail from someone not on the GrayCo team (dropped)', 'medium'); return await quarantine(src, data, mail, box, 'Not an active GrayCo team member — ' + box + '@ takes only GrayCo people', 'not-team', v); }
      if (!passes(v, from) && !(st.mail.noVerdict === 'allow' && !v.any)) { await incident('crm-unverified', box, box + '@: a GrayCo address that did not pass SPF / DKIM / DMARC', 'high'); return await quarantine(src, data, mail, box, v.any ? 'Did not pass SPF / DKIM / DMARC' : 'No SPF / DKIM / DMARC verdict from the mail provider', 'unverified', v); }
    } else if (pol === 'known') {
      if (!(await isKnown(from, box))) return await quarantine(src, data, mail, box, 'Unknown sender — review (Approve sender once and it is known from then on)', 'unknown', v);
    }
    /* per message: attachment caps */
    const files = Array.isArray(mail.files) ? mail.files : [], keep = [], skipped = Array.isArray(mail.skipped) ? mail.skipped : (mail.skipped = []);
    let total = 0;
    for (const f of files) {
      const size = f && f.buf ? f.buf.length : +(f && f.size) || 0;
      if (keep.length >= st.mail.maxFiles) { skipped.push({ name: s(f.name), why: 'more than ' + st.mail.maxFiles + ' files in one e-mail (🛡 guard)' }); continue; }
      if (size > st.mail.maxFileMB * 1048576) { skipped.push({ name: s(f.name), why: 'over ' + st.mail.maxFileMB + ' MB (🛡 guard)' }); continue; }
      if (total + size > st.mail.maxTotalMB * 1048576) { skipped.push({ name: s(f.name), why: 'over ' + st.mail.maxTotalMB + ' MB in one e-mail (🛡 guard)' }); continue; }
      total += size; keep.push(f);
    }
    mail.files = keep;
    /* The same e-mail again is not looked for here: every inbox looks in what it keeps (_lib/mailsame.js; claims@: _lib/claimmail.js firstOf). One file in
       common — a logo — made a new invoice or bid "already received" and it was nowhere (12/24). */
  } catch (e) { if (e && e.unread) return { status: 503, body: { ok: false, inbox: box, error: UNREAD + ' — retry' } }; try { console.log('[mailguard] post check skipped: ' + s(e && e.message).slice(0, 80)); } catch (x) {} }
  return null;
}

/* ── the reader / AI budget (pause.js, inside an inbound / public request) ── */
function pagesOf(bodyText){
  let j = null; try { j = JSON.parse(bodyText); } catch (e) { return 1; }
  let pages = 0;
  const walk = c => { if (!c || typeof c !== 'object') return; if (Array.isArray(c)) { c.forEach(walk); return; }
    if (c.type === 'document' && c.source && c.source.data) pages += Math.max(1, Math.round(s(c.source.data).length * 0.75 / 80000));
    else if (c.type === 'image' || c.type === 'image_url' || c.type === 'input_image') pages += 1;
    if (c.content) walk(c.content); if (c.messages) walk(c.messages); };
  walk(j && j.messages ? j.messages : j);
  return Math.max(1, pages);
}
async function readerTake(bodyText){
  const kind = ctxKind(); if (!kind) return { ok: true };
  let st; try { st = await settings(); } catch (e) { return { ok: true }; }
  if (!st.on) return { ok: true };
  const p = pagesOf(bodyText);
  try {
    const hr = await D.hit('rp:h', 3600, p), dy = await D.hit('rp:d', 86400, p);
    if (dy > st.reader.pagesDay) { await incident('reader-budget-day', 'day', 'Reader / AI daily page budget reached (' + st.reader.pagesDay + ') — readers stopped until tomorrow', 'high'); return { ok: false, why: 'daily reader budget reached' }; }
    if (hr > st.reader.pagesHour) { await incident('reader-budget-hour', 'hour', 'Reader / AI hourly page budget reached (' + st.reader.pagesHour + ')', 'medium'); return { ok: false, why: 'hourly reader budget reached' }; }
  } catch (e) {}
  return { ok: true };
}

/* ── outbound (pause.js, after the data-entry / blocked-sub / contact-pref checks) ── */
function outAddrs(lk, o){
  let b = null; try { b = typeof o.body === 'string' ? (lk === 'sms' ? null : JSON.parse(o.body)) : null; } catch (e) { b = null; }
  if (lk === 'sms') { const p = new URLSearchParams(typeof o.body === 'string' ? o.body : ''); const to = s(p.get('To')).replace(/\D/g, '').slice(-10); return to ? ['tel:' + to] : []; }
  const one = m => [].concat(m && m.to || [], m && m.cc || [], m && m.bcc || []).map(emailOf).filter(Boolean);
  return lk === 'batch' && Array.isArray(b) ? [].concat.apply([], b.map(one)) : one(b);
}
/* patch PERSONWALL: a limit stopped it → an answer that is NOT ok, so no caller can say "sent" */
function limitOut(lk, why, say){   /* never answered like a send */
  say = say || PW().SAY; const at = PW().retryAt(), body = { error: say, message: say, skipped: why, capped: true, retryAt: at }, headers = { 'Content-Type': 'application/json', 'x-gc-guard': 'limit', 'x-gc-retry-at': at, 'x-gc-say': say };
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: 429, headers: headers });
  return { ok: false, status: 429, headers: { get: k => headers[k] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}
/* paused by the guard: not sent, said so, and an automatic one waits (pause.js) until an Admin resumes */
function stopped(lk, why, short){ return { fake: limitOut(lk, why, 'Not sent: automatic messages are stopped in Security'), why: short, wait: true }; }
function ownHeld(){ try { const c = require('./custquiet.js').ctx(); return !!(c && c.meta && c.meta.own); } catch (e) { return false; } }   /* an automatic message that waited in the queue and goes now */
function fakeOut(lk, why){
  const body = lk === 'sms' ? { sid: 'SMguard' + Date.now().toString(36), status: 'skipped', skipped: why } : lk === 'batch' ? { data: [{ id: 'guard-' + Date.now().toString(36) }], skipped: why } : { id: 'guard-' + Date.now().toString(36), skipped: why };
  const headers = { 'Content-Type': 'application/json', 'x-gc-guard': '1' };
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: lk === 'sms' ? 201 : 200, headers: headers });
  return { ok: true, status: 200, headers: { get: k => headers[k] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}
/* patch SVRESEND: a link the person just asked for themselves (a sub's "Resend link" for their sign-up confirm) — run inside asked(fn).
   It is not counted against the automatic per-address cap (their sign-up mails already use it up); it has its own small daily cap
   (ASK_DAY, on top of the caller's one-a-minute limit) and still counts toward the 8 a day. */
const ASK_DAY = 5;
/* patch PERSONWALL (owner 12/24): codes are counted per person in _lib/personwall.js (3 an hour, 5 a day), at the last wall below. */
const askAls = new (require('async_hooks').AsyncLocalStorage)();
function asked(fn){ return askAls.run({ asked: true }, fn); }
function isAsked(){ try { const b = askAls.getStore(); return !!(b && b.asked); } catch (e) { return false; } }
/* patch BIDPATH SUBNOCAP (owner 12/16: "Subs don't have a daily limit"): an e-mail / text to a SUB or supplier is never held by the
   per-address caps (perAddrDay, the "asked" bucket). A sub send = tagged 'trade' (invites / sign-up links), or an e-mail whose
   Reply-To is the sub reply address (_lib/subreply.js: sub+…@in.grayco-cs.com / subs@in.grayco-cs.com — every bid-site / sub-portal mail),
   or a send run inside subSend(fn) (a sub's sign-in / reset code text). Only a runaway-loop guard is kept:
     · the IDENTICAL message (same subject + body + address — the same template for the same job / bid) within 10 minutes counts as one
       send: the repeat is skipped (a sign-in code differs each time, so codes are never merged);
     · (before PERSONWALL: a ceiling of 50 a day to one sub address — the 51st was skipped and staff got a 🔔 (once a day per
       address). patch PERSONWALL (owner 12/24): codes to subs have the customers' limit too, 3 an hour and 5 a day (_lib/personwall.js).
   Customers keep their caps exactly as before.
   patch BIDPATH SUB3 (owner 12/16, later: "Emails to subs only go 3 a day — if I have to group notifications together then do that, but max
   3 a day"): every sub e-mail that is not a CODE goes through _lib/subnotify.js gateMail — at most 3 a sub address a Central day, the
   first 2 at once, the rest in ONE grouped e-mail (4 PM, or tomorrow 7 AM); held = answered as queued (never "sent", never lost).
   Sign-in / reset / verify codes are not notices: never counted toward the 3, never held (codeSend(fn), or a code / confirm / reset
   subject). patch PERSONWALL (owner 12/24): 3 codes an hour, 5 a day, and everything automatic together 8 a day (_lib/personwall.js). */
const SUB_DUP_SEC = 600;
const codeAls = new (require('async_hooks').AsyncLocalStorage)();
function codeSend(fn, out){ return codeAls.run({ code: true, out: out || {} }, fn); }   /* out.stopped = why, when the limit per person stopped it */
function inCodeSend(){ try { const b = codeAls.getStore(); return !!(b && b.code); } catch (e) { return false; } }
const CODE_SUBJ = /\b(code|c[oó]digo)\b|confirm(e)?\s+(your|su)\s+(e-?mail|correo)|reset\s+(your\s+)?(grayco\s+)?password|restablecer|sign[- ]in\s+link|enlace\s+para\s+entrar/i;
function mailOf(o){ let b = null; try { b = typeof o.body === 'string' ? JSON.parse(o.body) : null; } catch (e) { b = null; } return b && !Array.isArray(b) ? b : null; }
function isCode(lk, o, info){ if (inCodeSend() || (info && info.code === true)) return true; if (lk !== 'email') return false; const m = mailOf(o); return !!(m && CODE_SUBJ.test(s(m.subject))); }
let SN3 = null; function sub3(){ if (SN3 === null) { try { SN3 = require('./subnotify.js'); } catch (e) { SN3 = false; } } return SN3 || null; }
const subAls = new (require('async_hooks').AsyncLocalStorage)();
function subSend(fn){ return subAls.run({ sub: true }, fn); }
function inSubSend(){ try { const b = subAls.getStore(); return !!(b && b.sub); } catch (e) { return false; } }
function isSubMail(lk, o, info){
  if (info && (info.tag === 'trade' || info.sub === true)) return true;
  if (inSubSend()) return true;
  if (lk === 'sms') return false;
  let b = null; try { b = typeof o.body === 'string' ? JSON.parse(o.body) : null; } catch (e) { b = null; }
  const one = m => { const r = [].concat(m && (m.reply_to || m.replyTo) || []).map(emailOf); return r.some(a => /^(sub\+[a-z0-9._-]+|subs)@in\.grayco-cs\.com$/i.test(a)); };
  return lk === 'batch' ? Array.isArray(b) && b.length > 0 && b.every(one) : one(b);
}
function msgSig(lk, o){
  if (lk === 'sms') { const p = new URLSearchParams(typeof o.body === 'string' ? o.body : ''); return h('sms|' + s(p.get('Body'))); }
  let b = null; try { b = typeof o.body === 'string' ? JSON.parse(o.body) : null; } catch (e) { b = null; }
  const one = m => s(m && m.subject) + '|' + s(m && (m.html || m.text));
  return h(lk + '|' + (Array.isArray(b) ? b.map(one).join('||') : one(b)));
}
function queuedOut(why, sendsAt){
  const body = { id: 'grouped-' + Date.now().toString(36), queued: 'grouped', sendsAt: s(sendsAt), skipped: why }, headers = { 'Content-Type': 'application/json', 'x-gc-guard': 'grouped' };
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: 200, headers: headers });
  return { ok: true, status: 200, headers: { get: k => headers[k] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}
async function subGuard(lk, o, info, addrs){
  const code = isCode(lk, o, info), sig = msgSig(lk, o), S3g = sub3(), grouped = !!(S3g && S3g.inGroup && S3g.inGroup());
  for (const a of addrs) {
    if (code || grouped) continue;
    const dup = await D.hit('sdup:' + h(a) + ':' + sig, SUB_DUP_SEC);
    if (dup > 1) return { fake: fakeOut(lk, 'the same message to this sub a moment ago — sent once'), why: 'sub repeat (same message within 10 min)' };
  }
  /* patch BIDPATH SUB3: 3 e-mails a sub a day — the rest grouped */
  if (!code && lk === 'email' && addrs.length === 1 && !/^tel:/.test(addrs[0])) {
    const S3 = sub3(); if (S3 && S3.gateMail) {
      let g = null; try { const m = mailOf(o) || {}; g = await S3.gateMail(addrs[0], { subject: m.subject, html: m.html || m.text }); } catch (e) { g = null; }   /* cannot read the count → it goes */
      if (g && g.go === false) return { fake: queuedOut(g.grouped ? 'sent in the grouped e-mail (3 a day for subs)' : 'grouped — goes with the other notices (3 a day for subs)', g.sendsAt), why: 'sub grouped (3 a day)', grouped: true };
    }
  }
  return null;
}
/* patch BIDPATH: a 🔔 for the Admins (card + push) — one per key a day */
async function staffBell(key, title, sub){ try { const ad = await adminEmails(); if (!ad.length) return false; await D.deliver(ad, { key: 'bell:' + s(key).slice(0, 60) + ':' + chicago(D.now()).day, kind: 'security_alert', title: s(title).slice(0, 120), sub: s(sub).slice(0, 300), noQuiet: true }); return true; } catch (e) { return false; } }
/* info: { tag, auto (golive.autoOf()), staffOnly } → null (send) | { fake } (skip) */
async function outGuard(lk, o, info){
  info = info || {};
  if (!lk || info.staffOnly || info.tag === 'emergency' || info.tag === 'staff') return null;
  let st; try { st = await settings(); } catch (e) { return null; }
  if (!st.on) return null;
  const autoKind = info.auto ? s(info.auto.kind) || 'automatic' : ''; if (!autoKind && staffPressed()) return null;   /* PERSONWALL: a staff member's own click */
  const triggered = !!(autoKind || info.tag === 'reply' || ctxKind());
  try {
    const S = await state();
    if ((triggered || ownHeld()) && S.outPaused) return stopped(lk, 'automatic sends paused by the guard (🛡 Security)', 'out paused');
    if (autoKind && S.autoPaused && S.autoPaused[autoKind] && !/per-address cap/.test(s(S.autoPaused[autoKind].why))) return stopped(lk, 'this automation is paused by the guard', 'automation paused');   /* PERSONWALL: a limit never switches an automation off for everybody (r328 and before did; such a mark is ignored) */
    const addrs = outAddrs(lk, o).filter(a => !/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(a));
    if (!addrs.length) return null;
    const nAll = await D.hit('oa', 3600, 1);
    if (nAll === st.out.allHour + 1 && triggered) await incident('busy-hour', 'all', 'More than ' + st.out.allHour + ' messages to outside people in one hour (nothing was stopped: the limit is per customer)', 'info');   /* NOTOTAL (owner 12/22) */
    if (isSubMail(lk, o, info)) return await subGuard(lk, o, info, addrs);   /* patch BIDPATH SUBNOCAP: subs have no daily limit */
    const ask = isAsked() && !autoKind;   /* patch SVRESEND */
    if (isCode(lk, o, info)) return null;   /* PERSONWALL: codes are counted at the last wall */
    let queued = false; if (autoKind) try { const CQ = require('./custquiet.js'); queued = !CQ.off() && (CQ.isAuto() || !!require('./golive.js').autoOf()); } catch (e) {}
    for (const a of addrs) {
      const nAuto = triggered && !ask ? await D.hit('odt:' + h(a), 86400) : 0, nAsk = ask ? await D.hit('oask:' + h(a), 86400) : 0;   /* everything together: 8 a day at the last wall (PERSONWALL) */
      /* PERSONWALL: an automatic customer message waits for its turn (one a day, the rest in one e-mail: custquiet.js), and the limit per person is counted at the last wall,
         so it is not refused here; more than 20 a day to one address is a loop: those are refused, the automation goes on for everybody else, the office gets a To-Do */
      if ((triggered && !ask && nAuto > (queued ? 20 : st.out.perAddrDay)) || (ask && nAsk > ASK_DAY)) {
        await incident('out-cap', h(a), 'Too many messages to one address today — further sends to it skipped', 'medium');
        if (queued && nAuto === 21) { await incident('auto-loop', autoKind, 'Automation "' + autoKind + '" kept messaging one person (a loop?) — only that person\'s messages were stopped', 'high');
          try { await require('../portal.js')._core.officeTodo('auto_loop_' + h(a) + '_' + chicago(D.now()).day, '📵 One person was about to get more than 20 automatic messages today', 'They were stopped. Kind: ' + autoKind + '. Look at ⚙ Admin → 🛡 Security, and call the customer if something is still needed.', { kind: 'cust_missed' }); } catch (e) {} }
        return { fake: limitOut(lk, 'daily limit to this address reached (🛡 guard)'), why: 'per-address cap', limit: true, later: queued && /appt/i.test(autoKind) };   /* an appointment waits for the next day, with the To-Do above */
      }
    }
  } catch (e) {}
  return null;
}
/* patch SENDWALL (owner 12/22: "we need a safeguard for too many texts or emails to customers and to our employees that cannot happen no matter
   what only things meant to be sent"): THE LAST WALL. pause.js asks it right before a text / e-mail really leaves (after the night hold, so a
   message held for 7 AM is counted once, when it goes). It works even when 🛡 is switched off, whatever part of the CRM sends. Counts are
   shared by every server (the counter table, else one gc_guard row). The rules:
     customer, automatic   the same message to the same person: once in 24 hours; at most perAddrDay a day to one person (outGuard above).
                           NOTOTAL (owner 12/22: "we don't need a limit we send out total just by customer"): no limit on all customers
                           together — a busy hour is only noted in the security list
     customer, by a person the same message to the same person within 2 minutes (a double tap) goes once
     employee              the same message at most twice in 10 minutes; at most staffTextHour / staffTextDay texts and staffMailHour /
                           staffMailDay e-mails to one person (the thing itself is still in the CRM). An answer to their own text: 40 an hour
     emergencies / on-call never held by a count; only a loop (the same words to one phone more than 5 times in 10 minutes) stops
     sign-in codes, automatic messages to customers and subs: the limit per person (_lib/personwall.js, patch PERSONWALL)
     a text a person typed: counted, never stopped
   → null (send) or { fake, why } (not sent). failed(): the provider refused it → a retry may go. */
async function wallHit(k, win, n){
  const v = await D.hit(k, win, n);
  if (HITS_RPC !== false || !sbKey()) return v;
  try { let out = 0; const now = Math.floor(D.now() / 1000), b = Math.floor(now / win), id = h(k + '|' + win);
    const r = await D.cas('mg_wall', cur => { const o = obj(cur); Object.keys(o).forEach(x => { if (!(o[x] && o[x][0] > now)) delete o[x]; }); const c = o[id]; out = (c ? c[1] : 0) + (n == null ? 1 : n); o[id] = [(b + 1) * win, out]; return o; });
    return r && r.ok ? Math.max(v, out) : v; } catch (e) { return v; }
}
function wallKey(lk, o, a){ return h(a) + ':' + msgSig(lk, o); }
/* 'code' | 'typed' (a person wrote it or sent it with a click) | 'auto': one answer for the limit per person (wall) and for "new customers only"
   (_lib/newcust.js). A person's "Question about the code" is not a sign-in code. meta.self = the CRM sends it by itself, also when a staff member's
   request is what woke it up; meta.backlog = a pile that goes by itself */
function kindOf(lk, o, info){
  info = info || {}; const meta = obj(info.meta), auto = !!info.auto; if (inCodeSend()) return 'code'; if (meta.byHand && !meta.self) return 'typed'; if (meta.backlog || (meta.self && info.tag !== 'manual')) return 'auto';
  const words = lk === 'sms' ? s(new URLSearchParams(typeof o.body === 'string' ? o.body : '').get('Body')) : '', isC = isCode(lk, o, info) || (lk === 'sms' && info.tag === 'reply' && /\b\d{6}\b/.test(words));
  let cls = 'strict'; try { cls = require('./custquiet.js').massClass(); } catch (e) {}
  if (cls === 'strict' && !auto && !meta.mainFive && !meta.apptWelcome && !meta.auto && (meta.click || staffPressed())) cls = 'person';
  return info.tag === 'manual' || cls === 'typed' || cls === 'person' ? 'typed' : isC ? 'code' : 'auto';
}
/* what a message is: 'staff' | 'emergency' | 'sub' | 'answer' (asked for with that word, like HELP) | the three above */
function whatIs(lk, o, info){
  info = info || {}; const meta = obj(info.meta); if (info.staffOnly || info.tag === 'staff') return 'staff'; if (info.tag === 'emergency' || meta.emergency || meta.oncall) return 'emergency';
  if (isSubMail(lk, o, info) || /^(subdoc|insurer)$/.test(s(info.tag))) return 'sub'; if (meta.davisWeek) return 'typed'; const k = kindOf(lk, o, info); return k === 'auto' && info.tag === 'reply' ? 'answer' : k;
}
async function wall(lk, o, info){
  info = info || {}; const meta = obj(info.meta), addrs = outAddrs(lk, o); if (!lk || !addrs.length) return null;
  let out = DEF.out; try { out = Object.assign({}, DEF.out, (await settings()).out); } catch (e) {}
  const stop = async (why, key, label, sev) => { try { await incident('send-wall', key, label, sev || 'high'); } catch (e) {} return { fake: fakeOut(lk, why), why: why }; };
  const staff = !!info.staffOnly || info.tag === 'staff', auto = info.auto ? s(info.auto.kind) || 'automatic' : '', code = isCode(lk, o, info) || info.tag === 'reply';
  const words = lk === 'sms' ? s(new URLSearchParams(typeof o.body === 'string' ? o.body : '').get('Body')) : '';
  if (info.tag === 'emergency' || meta.emergency || meta.oncall || (staff && /🚨|🆘|\bEMERGENCY\b/.test(words))) {
    for (const a of addrs) if (await wallHit('w:e:' + wallKey(lk, o, a), 600) > 5) return stop('the same emergency message 5 times in 10 minutes', h(a), 'An emergency message was repeating to one phone — the repeats were stopped');
    return null;
  }
  if (staff) {
    if (info.tag === 'manual' || code) return null;
    for (const a of addrs) {
      if (meta.answer) { if (await wallHit('w:a:' + h(a), 3600) > 40) return stop('too many answers to one phone this hour', h(a), 'The text assistant was answering one phone in a loop — stopped for the hour'); continue; }
      if (await wallHit('w:s2:' + wallKey(lk, o, a), 600) > 2) return stop('the same message to this person a moment ago', h(a), 'The same staff message was repeating — the repeats were stopped');
      const t = lk === 'sms', hr = await wallHit('w:sh:' + lk + h(a), 3600), dy = await wallHit('w:sd:' + lk + h(a), 86400);
      if (hr > (t ? out.staffTextHour : out.staffMailHour) || dy > (t ? out.staffTextDay : out.staffMailDay)) return stop('this person’s limit for ' + (t ? 'texts' : 'e-mails') + ' is reached — it is in the CRM', h(a), 'One employee was getting too many ' + (t ? 'texts' : 'e-mails') + ' — the rest stay in the CRM');
    }
    return null;
  }
  /* patch PERSONWALL (owner 12/24): the limit per person — customers, subs and everybody else outside GrayCo. A text answered to a HELP / a notice
     tagged "reply" that holds no code counts as an automatic message; what a person typed or sent with a click is only counted. */
  const sub = isSubMail(lk, o, info), kind = kindOf(lk, o, info);
  const free = info.tag === 'manual' || code || sub, mine = addrs.filter(a => !/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(a)); if (!mine.length) return null;
  const byItself = !!(auto || ctxKind() || meta.mainFive || meta.apptWelcome || meta.own);
  if (!free) for (const a of mine) {
    const k = wallKey(lk, o, a), win = byItself ? 86400 : 120, n = await wallHit('w:c:' + win + k, win), f = await wallHit('w:cf:' + win + k, win, 0);
    if (n - f > 1) return stop('this customer already got this exact message', h(a), 'The same message was about to go to one customer twice — the second was stopped', 'medium');
  }
  const no = await PW().gate(kind, addrs, { sub: sub, triggered: !!(auto || ctxKind() || meta.own || meta.backlog), appt: !!meta.apptWelcome || /appt/i.test(auto + ' ' + s(meta.mainFive)) });
  if (no) { try { const b = codeAls.getStore(); if (b && b.out) b.out.stopped = no; } catch (e) {} await stop('', h(addrs[0]), no === 'unreadable' ? 'A message was not sent: the count per person could not be read' : 'One person reached the daily limit of messages: the rest was not sent', 'medium'); return { fake: limitOut(lk, 'limit per person (' + no + ')'), why: 'limit per person (' + no + ')', limit: true }; }
  if (byItself && !free) {
    let S = {}; try { S = await state(); } catch (e) {}
    if (S.outPaused) return stopped(lk, 'automatic sends paused by the guard (🛡 Security)', 'out paused');
    const n = await wallHit('w:ch', 3600);   /* NOTOTAL: counted, never stopped */
    if (n === out.custHour + 1) { try { await incident('busy-hour', 'cust', 'More than ' + out.custHour + ' automatic customer messages in one hour (nothing was stopped: the limit is per customer)', 'info'); } catch (e) {} }
  }
  return null;
}
async function wallFailed(lk, o, info){ try { for (const a of outAddrs(lk, o)) { const k = wallKey(lk, o, a); await wallHit('w:cf:86400' + k, 86400); await wallHit('w:cf:120' + k, 120); } } catch (e) {} }
/* PERSONWALL: who got nothing while automatic messages were stopped → ONE office To-Do per day with who, when and the first words (no push, no e-mail) */
async function stoppedList(day, rows){
  const L = list(rows).map(x => '• ' + new Date(Date.parse(x.at)).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · ' + (list(x.to).join(', ') || s(x.to)).slice(0, 80) + ' · ' + s(x.words).split('\n')[0].slice(0, 70)); if (!L.length) return true;
  const id = 'cust_stopped_' + day, now = new Date().toISOString(), C = require('../portal.js')._core, head = 'Automatic messages were stopped, so these did not go and will not go late by themselves. Look at each one: call, or send it yourself if it is still needed.';
  const w = await C.kvListUpdate('gc_office_tasks', l => { const i = l.findIndex(x => s(x && x.id) === id), was = i > -1 && !l[i].done ? l[i] : null, had = was ? s(was.note).split('\n').slice(1) : [], all = had.concat(L.filter(x => had.indexOf(x) < 0)), note = [head].concat(all.slice(0, 150)).join('\n') + (all.length > 150 ? '\n… and ' + (all.length - 150) + ' more: Sent by the CRM' : '');
    const it = Object.assign({ addedBy: 'Customer portal', addedAt: now, kind: 'cust_missed' }, was || {}, { id: was || i < 0 ? id : id + '_' + D.now().toString(36), label: '📨 ' + all.length + ' customer message' + (all.length === 1 ? '' : 's') + ' did not go: please look', note: note, updatedAt: now, done: false });
    return { list: was ? l.map(x => x === was ? it : x) : l.concat([it]), check: l2 => l2.some(x => s(x && x.id) === it.id && s(x.note) === note) }; });
  return !!(w && w.ok);
}
/* r328 and before switched an automation off when the limit per person was met: those marks go, and what they swallowed ("skipped: guard") is listed once */
async function oldMarks(S){
  const A = obj(S.autoPaused), ks = Object.keys(A).filter(k => /per-address cap/.test(s(A[k].why))); if (!ks.length) return 0;
  const from = ks.map(k => s(A[k].at)).sort()[0], rows = (await require('./mailidx.js').crmRows()).filter(x => x && s(x.at) >= from && /^skipped: guard \((automation paused|per-address cap)\)/.test(s(x.status)));
  if (!(await stoppedList(chicago(D.now()).day, rows.map(x => ({ at: x.at, to: list(x.to).length ? x.to : s(x.subject).replace(/^Text to /, ''), words: list(x.to).length ? x.subject : x.snippet }))))) return 0;   /* not saved: next hour */
  await setState(o => { o.autoPaused = obj(o.autoPaused); ks.forEach(k => { delete o.autoPaused[k]; }); }); return rows.length;
}
/* mail-events.js: a bounce / complaint storm pauses automatic sends */
async function onDelivery(evt){
  const t = low(evt && evt.type); if (!/bounced|complained/.test(t)) return null;
  let st; try { st = await settings(); } catch (e) { return null; }
  const n = await D.hit('ob', 3600);
  if (n > st.out.bounceHour) {
    let first = false; await setState(x => { first = false; if (x.outPaused) return undefined; first = true; x.outPaused = { at: new Date(D.now()).toISOString(), why: n + ' bounces / complaints in one hour' }; });
    if (first) { try { await require('../portal.js')._core.officeTodo('auto_stopped_' + chicago(D.now()).day, '⏸ Automatic messages to customers and subs are stopped', 'Too many e-mails came back in one hour. Customer messages wait one day; older ones come here as a list and never go late. An Admin looks at ⚙ Admin → 🛡 Security and presses Resume.', { kind: 'cust_missed' }); } catch (e) {} }   /* PERSONWALL: seen the same hour, not only in the 7 AM summary (no push, no e-mail) */
    await incident('bounce-storm', 'all', 'Bounce storm — automatic sends paused until an Admin resumes them', 'critical');
    return { paused: true };
  }
  return { n: n };
}

/* ── the 7 AM digest + the Sunday 8 AM summary (mailguard-scheduled.js, hourly) ── */
function digestHtml(incs, blk, held){
  const A = require('./auto-common.js');
  const rows = incs.map(x => '<li>' + A.esc(x.label) + (x.count > 1 ? ' <b>×' + x.count + '</b>' : '') + '</li>').join('');
  return '<p>The guard blocked these on its own — nothing waits on you to stay safe. Review and unblock anything that was a mistake in <b>⚙ Admin → 🛡 Security</b>.</p>'
    + (rows ? '<ul style="padding-left:18px">' + rows + '</ul>' : '') + '<p>Active blocks: <b>' + blk + '</b> · E-mails in quarantine: <b>' + held + '</b></p>';
}
async function tick(opts){
  opts = opts || {};
  const now = opts.now == null ? D.now() : opts.now, c = chicago(now), st = await settings(true), S = await state(true), out = { ok: true };
  try { const om = await oldMarks(S); if (om) out.oldMarks = om; } catch (e) { out.oldMarksError = s(e && e.message).slice(0, 120); }
  const incs = list((await D.read(KEYS.inc)).v), b = obj((await D.read(KEYS.blocks)).v), q = list((await D.read(KEYS.q)).v);
  const nBlk = Object.keys(b).filter(k => !/^_lifted_/.test(k)).length, held = q.filter(x => x.status === 'held').length;
  if (c.hour === st.alerts.digestHour && S.lastDigest !== c.day) {
    const since = s(S.lastDigestAt) || new Date(now - 864e5).toISOString();
    const fresh = incs.filter(x => s(x.last) > since && x.sev !== 'info');
    await setState(o => { o.lastDigest = c.day; o.lastDigestAt = new Date(now).toISOString(); });
    if (fresh.length) {
      const a = await adminEmails();
      const crit = fresh.filter(x => x.sev === 'critical' || x.sev === 'high').length;
      const title = '🛡 Security: ' + fresh.length + ' incident' + (fresh.length === 1 ? '' : 's') + ' overnight' + (crit ? ' (' + crit + ' serious)' : '');
      const sub = fresh.slice(0, 3).map(x => x.label.slice(0, 60) + (x.count > 1 ? ' ×' + x.count : '')).join(' · ') + ' · ' + nBlk + ' blocked · ' + held + ' in quarantine';
      out.digest = await D.deliver(a, { key: 'sec:digest:' + c.day, kind: 'security_digest', title: title, sub: sub, html: digestHtml(fresh, nBlk, held), watch: true });
      out.digest.incidents = fresh.length;
    } else out.digest = { incidents: 0, sent: false };
  }
  if (st.alerts.weekly && c.wd === 'Sun' && c.hour === 8 && S.lastWeekly !== c.day) {
    const wk = incs.filter(x => Date.parse(x.last) > now - 7 * 864e5 && x.sev !== 'info');
    await setState(o => { o.lastWeekly = c.day; });
    const a = await adminEmails();
    out.weekly = await D.deliver(a, { key: 'sec:weekly:' + c.day, kind: 'security_summary', title: '🛡 Security summary — ' + wk.length + ' incident' + (wk.length === 1 ? '' : 's') + ' this week',
      sub: (wk.length ? wk.slice(0, 4).map(x => x.label.slice(0, 50)).join(' · ') + ' · ' : 'Nothing got through. ') + nBlk + ' blocked · ' + held + ' in quarantine', push: false, watch: true });
    out.weekly.incidents = wk.length;
  }
  return out;
}

/* ── Admin → 🛡 Security ── */
/* patch HELDBIDS: bids@ / leads@ e-mails held only because the sender is new (never a forged, blocked or flooding one) — for the Leads page */
async function heldBids(){
  const q = list((await D.read(KEYS.q).catch(() => ({ v: [] }))).v), from = D.now() - 45 * 864e5;
  return q.filter(x => x && x.status === 'held' && x.code === 'unknown' && (x.box === 'bids' || x.box === 'leads') && Date.parse(x.at) > from).slice(-50).reverse()
    .map(x => ({ id: x.id, at: x.at, box: x.box, from: s(x.from), name: s(x.fromName), subject: s(x.subject) }));
}
/* patch HELDBILL (owner 12/28: "I'm not sure these got into our CRM or not"): the same for invoices@ / receipts@ — for ✅ Approvals. Only "a new sender";
   mail held for a real danger (forged, blocked, a flood, a bad file) stays in Security */
async function heldBills(){
  const q = list((await D.read(KEYS.q).catch(() => ({ v: [] }))).v), from = D.now() - 45 * 864e5;
  return q.filter(x => x && x.status === 'held' && x.code === 'unknown' && (x.box === 'invoices' || x.box === 'receipts') && Date.parse(x.at) > from).slice(-50).reverse()
    .map(x => ({ id: x.id, at: x.at, box: x.box, from: s(x.from), name: s(x.fromName), subject: s(x.subject), files: +x.files || 0 }));
}
async function view(){
  const st = await settings(true), S = await state(true), b = await blocks(true);
  let tbl = ''; try { tbl = await D.table(); } catch (e) { tbl = ''; }
  const q = list((await D.read(KEYS.q).catch(() => ({ v: [] }))).v), incs = list((await D.read(KEYS.inc).catch(() => ({ v: [] }))).v), kn = await knownList(true);
  const act = Object.keys(b).filter(k => !/^_lifted_/.test(k)).map(k => Object.assign({ key: k }, b[k])).sort((x, y) => s(y.at) < s(x.at) ? -1 : 1);
  return { ok: true, sqlReady: tbl === 'gc_guard_kv' && HITS_RPC !== false, table: tbl, settings: st, defaults: clean(null),
    paused: obj(S.paused), outPaused: S.outPaused || null, autoPaused: obj(S.autoPaused), lastDigest: s(S.lastDigest),
    blocks: act.slice(0, 500), quarantine: q.filter(x => x.status === 'held').slice(-400).reverse().map(x => { const y = Object.assign({}, x); delete y.evt; return y; }),
    reviewed: q.filter(x => x.status !== 'held').slice(-60).reverse().map(x => ({ id: x.id, at: x.at, box: x.box, from: x.from, subject: x.subject, status: x.status, by: x.by })),
    incidents: incs.filter(x => Date.parse(x.last) > D.now() - 14 * 864e5).reverse().slice(0, 200), known: kn.length };
}
/* patch WATCHQUIET: the scrubbed, read-only digest the chat reads (GET mailguard?digest=1, no sign-in). Incidents (kind, label, severity,
   count, first / last) and COUNTS of active blocks and quarantined mail — never an address, phone, IP, subject, block key or id:
   nothing in it can unblock anything or open a held e-mail. A mailbox alias with no domain ("leads@") is kept. */
function scrubLabel(t){
  return s(t)
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, '[e-mail]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]')
    .replace(/[0-9a-f]{0,4}(?::{1,2}[0-9a-f]{0,4}){2,8}/gi, m => (m.indexOf('::') > -1 || m.split(':').length >= 5) ? '[ip]' : m)
    .replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, '$[n]')
    .replace(/\+?\d[\d ().-]{6,}\d/g, '[n]')
    .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, '[removed]')
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}
async function digest(){
  const now = D.now(), b = await blocks(true), S = await state(true);
  const q = list((await D.read(KEYS.q).catch(() => ({ v: [] }))).v), incs = list((await D.read(KEYS.inc).catch(() => ({ v: [] }))).v);
  const act = Object.keys(b).filter(k => !/^_lifted_/.test(k)).map(k => obj(b[k])), byKind = {};
  act.forEach(x => { const k = s(x.kind).replace(/[^a-z]/g, '').slice(0, 12) || 'other'; byKind[k] = (byKind[k] || 0) + 1; });
  return { ok: true, at: new Date(now).toISOString(), days: 14,
    incidents: incs.filter(x => Date.parse(x.last) > now - 14 * 864e5).reverse().slice(0, 200).map(x => ({ kind: s(x.kind).replace(/[^a-z0-9-]/gi, '').slice(0, 30), label: scrubLabel(x.label), sev: s(x.sev).slice(0, 10) || 'medium',
      count: +x.count || 1, first: s(x.first), last: s(x.last), reviewed: !!x.reviewed })),
    blocks: { active: act.length, byKind }, quarantined: q.filter(x => x.status === 'held').length,
    outPaused: !!S.outPaused, autoPaused: Object.keys(obj(S.autoPaused)).length, boxesPaused: Object.keys(obj(S.paused)).length };
}
async function qTake(id, status, by){
  let rec = null;
  await D.cas(KEYS.q, cur => { const l = list(cur); const x = l.find(y => y.id === id); if (!x || x.status !== 'held') return undefined; x.status = status; x.by = s(by).slice(0, 80); x.doneAt = new Date(D.now()).toISOString(); rec = JSON.parse(JSON.stringify(x)); return l; });
  return rec;
}
/* release one held e-mail: back through the normal intake, the guard skipped for it (signed, so a webhook cannot fake it) */
async function release(rec, deps){
  const evt = { type: 'email.received', data: rec.evt || {}, mgRelease: rec.id, mgTok: relToken(rec.id) };
  if (deps && deps.run) return deps.run(rec, evt);
  if (rec.src === 'claims') { const CI = require('../claim-inbox.js'); if (CI._handOff && await CI._handOff(JSON.stringify(evt))) return { queued: true }; const r = await CI._test.processEvent(evt); return { status: r.status }; }
  const L = require('../bid-inbox.js')._lib; if (await L.handOffJson(evt)) return { queued: true };
  const r = await require('../bid-inbox.js')._test.processEvent(evt, {}); return { status: r.status };
}
async function act(b, who, deps){
  const by = s(who && (who.name || who.email)) || 'Admin', op = s(b && b.op);
  if (op === 'approve' || op === 'release') {
    const rec = await qTake(s(b.id), op === 'approve' ? 'approved' : 'released', by); if (!rec) return { ok: false, error: 'Already handled (or not found).' };
    if (op === 'approve' && rec.box !== 'crm' && rec.box !== 'estimates' && rec.code !== 'spoof') { await addKnown(rec.from, rec.box, by); await unblock(bkey('sender', rec.from), by); }
    let r = null; try { r = await release(rec, deps); } catch (e) { r = { error: s(e && e.message).slice(0, 120) }; }
    return { ok: true, released: r };
  }
  if (op === 'archive') { const rec = await qTake(s(b.id), 'archived', by); return { ok: !!rec, error: rec ? undefined : 'Already handled.' }; }
  if (op === 'block-sender') { const rec = list((await D.read(KEYS.q)).v).find(x => x.id === s(b.id)); if (!rec) return { ok: false, error: 'Not found.' }; await block(b.domain ? 'domain' : 'sender', b.domain ? domOf(rec.from) : rec.from, 'Blocked by an Admin', b.domain ? '@' + domOf(rec.from) : rec.from); await qTake(rec.id, 'archived', by); return { ok: true }; }
  if (op === 'unblock') return { ok: await unblock(s(b.key), by) };
  if (op === 'resume') {
    const what = s(b.what);
    await setState(o => { if (what === 'out') { o.outPaused = null; } else if (/^auto:/.test(what)) { o.autoPaused = obj(o.autoPaused); delete o.autoPaused[what.slice(5)]; } else { o.paused = obj(o.paused); delete o.paused[what]; } });
    await incident('resume', what, 'Resumed by an Admin: ' + what, 'info', { reviewed: true });
    return { ok: true };
  }
  if (op === 'save') { const c = await saveSettings(b.settings, by); return c ? { ok: true, settings: c } : { ok: false, error: 'Could not save — try again.' }; }
  if (op === 'known-add') { const e = low(b.email); if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) return { ok: false, error: 'Enter an e-mail address.' }; await addKnown(e, BOXES.indexOf(s(b.box)) >= 0 ? s(b.box) : '*', by); return { ok: true }; }
  return { ok: false, error: 'Unknown action.' };
}

/* ── a STAFF account locked by failed logins can unlock itself with a code e-mailed to its own GrayCo address (owner 12/14).
   The attacking IP stays blocked until an Admin reviews. Anyone else (customers, subs, unknown) waits for an Admin. Always the same
   answer, so this cannot be used to learn who is locked. ── */
const SAME = { ok: true, say: 'If that is a locked GrayCo staff account, a code is on its way to that GrayCo e-mail.' };
async function unlockStart(email, deps){
  email = low(email); if (!/^[^@\s]+@([a-z0-9-]+\.)*grayco-cs\.com$/.test(email)) return SAME;
  if (!(await teamSet()).has(email)) return SAME;
  const k = bkey('acct', email), b = await blocks(true); if (!b[k] || b[k].lifted) return SAME;
  const code = String(crypto.randomInt(100000, 1000000)), exp = new Date(D.now() + 15 * 60000).toISOString();
  await D.cas(KEYS.blocks, cur => { const o = obj(cur); if (!o[k]) return undefined; o[k].code = crypto.createHash('sha256').update(code + k).digest('hex'); o[k].codeExp = exp; o[k].codeTries = o[k].codeTries || 0; return o; });   /* patch NIGHTAPPR: wrong tries add up across new codes (asking for a new code no longer resets them) */
  BLK = null;
  const send = (deps && deps.send) || (async (to, c) => { const key = env('RESEND_API_KEY'); if (!key) return false;
    return require('./custquiet.js').run('reply', () => globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to: [to], subject: 'Your GrayCo unlock code', html: '<p>Your account was locked after too many wrong sign-in tries.</p><p>Unlock code: <b style="font-size:20px">' + c + '</b> (15 minutes).</p><p>If this was not you, tell an Admin — someone may be trying your password.</p>', headers: { 'X-GrayCo-CRM': 'mailguard', 'X-GC-Private': '1' } }) })); });
  try { await send(email, code); } catch (e) {}
  return SAME;
}
async function unlockFinish(email, code, ip){
  email = low(email); const k = bkey('acct', email), b = await blocks(true), x = b[k];
  const bad = { ok: false, error: 'That code is not right or has expired.' };
  if (!x || x.lifted || !x.code || !(await teamSet()).has(email)) return bad;
  if (Date.parse(x.codeExp) < D.now() || (x.codeTries || 0) >= 10) return bad;   /* patch NIGHTAPPR: 10 wrong codes in all → an Admin unlocks it */
  if (crypto.createHash('sha256').update(s(code).replace(/\D/g, '') + k).digest('hex') !== x.code) { await D.cas(KEYS.blocks, cur => { const o = obj(cur); if (!o[k]) return undefined; o[k].codeTries = (o[k].codeTries || 0) + 1; return o; }); BLK = null; return bad; }
  await unblock(k, 'self-unlock (code to the staff e-mail)');
  await incident('self-unlock', k, 'A staff account unlocked itself with an e-mailed code (the IP that failed stays blocked)', 'medium');
  return { ok: true, say: 'Unlocked — sign in again.' };
}

function _reset(){ SET = null; BLK = null; ST = null; KN = null; PPL = null; CRMK = {}; CRMK_AT = {}; TABLE = null; HITS_RPC = null; MEM.kv = {}; MEM.hits = {}; }
module.exports = { stoppedList, whatIs, limitOut, outAddrs, codeSend, inCodeSend, isCode, CODE_SUBJ, KEYS, DEF, D, MEM, clean, settings, saveSettings, state, blocks, isBlocked, block, unblock, bkey, incident, boxOf, verdict, passes, spoofed, isKnown, addKnown, teamSet, adminEmails, heldBills, heldBids,
  pre, post, quarantine, unlockStart, unlockFinish, releaseOk, relToken, within, ctxKind, pagesOf, readerTake, wall, wallFailed, outGuard, staffBell, subSend, inSubSend, isSubMail, asked, isAsked, ASK_DAY, sbKey, request, noteStaff, staffPressed, asStaff, seen, onDelivery, tick, view, digest, scrubLabel, notifyOn, act, chicago, h, emailOf, _reset };
