/* ============================================================================
   GrayCo — ⛔ BLOCK THIS SUB (FOREVER) (patch SUBBLOCK).   netlify/functions/_lib/subblock.js

   Owner 12/10 (an invite row "<sub e-mail> · … [Copy Link] ✕" on the bid site): "remove him from everything forever".
   An Owner, an Executive or the office (by role — never a name) blocks a sub by its e-mail, and — a tick, on by default when the
   domain is not a public mail service (gmail / yahoo / outlook …) — everyone @ that company's domain. Owners unblock.

   STORE: gc_kv "gc_sub_blocks" (written ONLY here, through bid-hub.js op subblock / subunblock, compare-and-set on updated_at):
     { v: 1, blocks: { "<id>": { id, email, domain ('' = only the e-mail), name, company, crmSubId, phones[], reason,
                                  by, byName, at, active, unblockedBy, unblockedByName, unblockedAt, unblockWhy, applied,
                                  history: [ { what: 'block' | 'unblock' | 'reblock', by, byName, at, reason } ] } } }
     Unblock keeps the entry and its history (archive, never purge). A sub's past bids, invoices, lien waivers, COIs, payments and
     job history are never touched by a block — only what is still to come (invites, sign-in, sends, new mail).

   ENFORCED ON THE SERVER, at the places every path passes:
     • _lib/pause.js guardedFetch (the fetch wrapper every function installs): every Resend e-mail / Twilio text — a blocked address is
       taken off to / cc / bcc (nothing left → the send is skipped, logged "blocked"); a text to a blocked sub's number is skipped.
       No "send anyway": a block has no override.
     • subportal.js (bids.grayco-cs.com): sign-in (every request — so open sessions end at once), sign-up, invite links, confirm links,
       password resets, invite-send (a manual invite of a blocked e-mail is refused with a message), the invite pickers.
     • portal-access.js (portal.grayco-cs.com): the sub behind a link / code / password / device session.
     • bid-hub.js (the CRM's 🏗 Bid portal): invite (refused with a message), Invite all / trade matching, the subs list.
     • bid-inbox.js: mail from a blocked sub to bids@ / invoices@ / receipts@ is KEPT (gc_kv "gc_sub_blocked_mail", files stored) but
       marked "⛔ blocked sub" — never put on a job, nobody is told (one quiet log line).
   FAIL OPEN when the list cannot be read (one log line) — data-entry mode is the fail-closed switch; a read error never stops sends.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_blocks', MAIL_KEY = 'gc_sub_blocked_mail', CACHE_MS = 30 * 1000;
const STAFF = /@([a-z0-9-]+\.)*grayco-cs\.com$/i;
/* public mail services: a domain block is never offered / accepted for them (it would block strangers) */
const PUBLIC = ['gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'aol.com',
  'icloud.com', 'me.com', 'mac.com', 'comcast.net', 'att.net', 'sbcglobal.net', 'bellsouth.net', 'verizon.net', 'charter.net', 'cox.net', 'earthlink.net',
  'frontier.com', 'windstream.net', 'centurylink.net', 'spectrum.net', 'protonmail.com', 'proton.me', 'pm.me', 'gmx.com', 'gmx.net', 'mail.com', 'zoho.com',
  'yandex.com', 'aim.com', 'juno.com', 'netzero.net', 'optonline.net', 'roadrunner.com', 'rr.com', 'twc.com', 'q.com', 'embarqmail.com', 'outlook.es',
  'hotmail.es', 'yahoo.es', 'yahoo.com.mx', 'hotmail.com.mx', 'live.com.mx', 'prodigy.net.mx', 'fastmail.com', 'hey.com', 'tutanota.com', 'duck.com'];
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function addrOf(x){ const m = /<([^>]+)>/.exec(s(x)); return low(m ? m[1] : x); }
function addrs(v){ const out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (x && typeof x === 'object') x = x.email || x.address || ''; s(x).split(/[,;]/).forEach(function(p){ const a = addrOf(p); if (okEmail(a)) out.push(a); }); }); return out; }
function ph10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
function domainOf(e){ const a = addrOf(e); const i = a.lastIndexOf('@'); return i > 0 ? a.slice(i + 1) : ''; }
function publicDomain(d){ d = low(d).replace(/^@/, ''); return !d || PUBLIC.indexOf(d) > -1 || /^(yahoo|hotmail|outlook|live|gmail|aol|icloud)\./.test(d); }
function staffDomain(d){ return /(^|\.)grayco-cs\.com$/i.test(low(d)); }
/* may this e-mail's domain be blocked as a whole? (not public mail, not GrayCo) */
function domainBlockable(e){ const d = domainOf(e); return !!d && !publicDomain(d) && !staffDomain(d); }
function blockId(email){ return 'sb_' + low(email).replace(/[^a-z0-9]+/g, '_').slice(0, 80); }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }   /* store reads / writes: never a "send" */
function kvRw(key){
  return {
    read: async function(){
      const e = sbEnv(); if (!e.key) throw new Error('no service key');
      const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
      if (!r.ok) throw new Error('read ' + r.status);
      const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
      return { v: row ? row.value : null, at: row ? s(row.updated_at) : '' };
    },
    cas: async function(value, at){
      const e = sbEnv(), now = new Date(_D.now()).toISOString();
      if (!at) {
        const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: value, updated_at: now }) });
        if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
      }
      const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) });
      if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
    }
  };
}
const _D = {
  now: function(){ return Date.now(); },
  read: async function(){ const r = await kvRw(KEY).read(); return { v: obj(r.v), at: r.at }; },
  cas: function(value, at){ return kvRw(KEY).cas(value, at); },
  mailRead: async function(){ const r = await kvRw(MAIL_KEY).read(); return { v: arr(r.v), at: r.at }; },
  mailCas: function(value, at){ return kvRw(MAIL_KEY).cas(value, at); }
};

/* ── the index: who is blocked ── */
let cache = { at: 0, idx: null };
function emptyIdx(){ return { email: {}, domain: {}, phone: {}, n: 0 }; }
function index(v){
  const idx = emptyIdx();
  Object.keys(obj(obj(v).blocks)).forEach(function(k){
    const b = obj(v.blocks[k]); if (b.active === false) return;
    const e = low(b.email);
    const who = { id: s(b.id) || k, email: e, domain: low(b.domain), name: s(b.company) || s(b.name) || e, at: s(b.at), by: s(b.byName) || s(b.by), reason: s(b.reason) };
    if (okEmail(e) && !STAFF.test(e)) { idx.email[e] = who; idx.n++; }
    const d = low(b.domain).replace(/^@/, ''); if (d && !publicDomain(d) && !staffDomain(d)) { idx.domain[d] = who; idx.n++; }
    arr(b.phones).forEach(function(x){ const p = ph10(x); if (p) idx.phone[p] = who; });
  });
  return idx;
}
async function load(force){
  if (!force && cache.idx && _D.now() - cache.at < CACHE_MS) return cache.idx;
  try { const r = await _D.read(); cache = { at: _D.now(), idx: index(r.v) }; }
  catch (e) { try { console.log('[subblock] the blocked-subs list could not be read — nothing is refused this time'); } catch (e2) {} cache = { at: _D.now() - CACHE_MS + 5000, idx: emptyIdx() }; }
  return cache.idx;
}
function reset(){ cache = { at: 0, idx: null }; }
/* the block entry for an e-mail (its own address, else its domain) — sync, on a loaded index */
function hitIn(idx, email){
  const a = addrOf(email); if (!okEmail(a) || STAFF.test(a)) return null;
  return idx.email[a] || idx.domain[domainOf(a)] || null;
}
function phoneIn(idx, p){ const d = ph10(p); return d ? idx.phone[d] || null : null; }
async function hit(email){ return hitIn(await load(), email); }
async function isBlocked(email){ return !!(await hit(email)); }
/* → fn(email) → entry | null (one load for a whole list) */
async function matcher(){ const idx = await load(); return function(e){ return hitIn(idx, e); }; }
/* the first blocked address among many (a sub record's e-mails, a profile's e-mail + its company's) */
async function anyHit(list){ const idx = await load(); const l = addrs(list); for (const e of l) { const h = hitIn(idx, e); if (h) return h; } return null; }
const MSG = 'This account is closed. GrayCo is not taking bids or work from it.';
const SAY_CUST = 'Not sent: this customer\u2019s e-mail or phone is on the blocked subs list. Take it off that list, or put another one on the job, then press Send.';   /* patch SENTTRUTH */
const MSG_ES = 'Esta cuenta está cerrada. GrayCo no acepta ofertas ni trabajo de ella.';
function say(h, es){ return es ? MSG_ES : MSG; }
/* the staff message for a refused invite / pick */
function sayStaff(list){
  const l = arr(list); if (!l.length) return '';
  return '⛔ Blocked sub' + (l.length === 1 ? '' : 's') + ' — never invited: ' + l.map(function(x){ return x.email + (x.hit && x.hit.domain && x.hit.email !== x.email ? ' (everyone @' + x.hit.domain + ' is blocked)' : ''); }).join(', ') + '.';
}

/* ── pause.js: every Resend e-mail / Twilio text ── */
function fake(status, body){
  const b = Object.assign({}, body, { skipped: 'blocked sub', subBlocked: true });
  const headers = { 'Content-Type': 'application/json', 'x-gc-sub-blocked': '1' };
  if (typeof Response === 'function') return new Response(JSON.stringify(b), { status: status, headers: headers });
  return { ok: status < 300, status: status, headers: { get: function(k){ return headers[k] || headers[low(k)] || null; } }, json: async function(){ return b; }, text: async function(){ return JSON.stringify(b); } };
}
function bodyText(o){ const b = o && o.body; return typeof b === 'string' ? b : (b && typeof b.toString === 'function' && !(b instanceof ArrayBuffer) ? s(b) : ''); }
function strip(m, idx, gone){
  const keep = function(list){ if (list == null) return list; const one = !Array.isArray(list); const l = one ? [list] : list;
    const k = l.filter(function(x){ const a = addrOf(x); const w = hitIn(idx, a); if (w) { gone.push({ to: a, id: w.id }); return false; } return true; });
    return one ? (k.length ? k[0] : undefined) : k; };
  const n = Object.assign({}, m); ['to', 'cc', 'bcc'].forEach(function(f){ if (n[f] != null) { const v = keep(n[f]); if (v === undefined || (Array.isArray(v) && !v.length)) delete n[f]; else n[f] = v; } });
  if (n.reply_to != null) { const r = keep(n.reply_to); if (r === undefined || (Array.isArray(r) && !r.length)) delete n.reply_to; else n.reply_to = r; }   /* never invite a reply to them */
  return n;
}
/* → null (send as is) · { opts } (some addresses taken off) · { fake, hits } (nothing left to send) */
async function guard(kind, opts){
  const idx = await load(); if (!idx.n && !Object.keys(idx.phone).length) return null;
  if (kind === 'sms') {
    const p = {}; try { new URLSearchParams(bodyText(opts)).forEach(function(v, k){ p[k] = v; }); } catch (e) {}
    const w = phoneIn(idx, p.To);
    if (!w) return null;
    try { console.log('[subblock] text not sent — a blocked sub'); } catch (e) {}
    return { fake: fake(201, { sid: 'SMblk' + _D.now().toString(36), status: 'canceled' }), hits: [{ to: ph10(p.To), id: w.id }] };
  }
  let body; try { body = JSON.parse(bodyText(opts)); } catch (e) { return null; }
  const gone = [];
  if (kind === 'batch') {
    if (!Array.isArray(body)) return null;
    const out = body.map(function(m){ return strip(m, idx, gone); });
    if (!gone.length) return null;
    const live = out.filter(function(m){ return addrs(m.to).length; });
    try { console.log('[subblock] ' + gone.length + ' blocked-sub address(es) taken off an e-mail batch'); } catch (e) {}
    if (!live.length) return { fake: fake(200, { data: body.map(function(_, i){ return { id: 'blk-' + i }; }) }), hits: gone };
    return { opts: Object.assign({}, opts, { body: JSON.stringify(live) }), hits: gone };
  }
  if (!body || typeof body !== 'object') return null;
  const m = strip(body, idx, gone);
  if (!gone.length) return null;
  try { console.log('[subblock] ' + gone.length + ' blocked-sub address(es) taken off an e-mail'); } catch (e) {}
  if (!addrs(m.to).length) return { fake: fake(200, { id: 'blk-' + _D.now().toString(36) }), hits: gone };
  return { opts: Object.assign({}, opts, { body: JSON.stringify(m) }), hits: gone };
}
function blockedAnswer(r){ try { return !!(r && r.headers && typeof r.headers.get === 'function' && s(r.headers.get('x-gc-sub-blocked')) === '1'); } catch (e) { return false; } }

/* ── who may (by role, never a name): who = bid-hub whoIs / bid-inbox staffAuth ── */
function canBlock(who){ return !!(who && who.ok !== false && (who.admin === true || who.exec === true || who.office === true)); }
function canUnblock(who){ return !!(who && who.ok !== false && who.admin === true && who.exec !== true); }   /* an Owner (an admin who is not an Executive) */

/* ── the list (bid-hub.js) ── */
async function update(fn){
  for (let i = 0; i < 4; i++) {
    const r = await _D.read(); const v = obj(r.v); v.v = 1; v.blocks = obj(v.blocks);
    const next = fn(v); if (!next) return v;
    if (await _D.cas(next, r.at)) { reset(); return next; }
  }
  throw new Error('Someone else changed the blocked-subs list at the same moment — try again.');
}
/* o: { email, domain: true|false, name, company, crmSubId, phones[], reason } */
async function block(o, who){
  o = o || {};
  if (!canBlock(who)) return { ok: false, code: 403, error: 'Only an Owner, an Executive or the office blocks a sub.' };
  const email = addrOf(o.email);
  if (!okEmail(email)) return { ok: false, code: 400, error: 'Which e-mail? Type the sub\'s e-mail address.' };
  if (STAFF.test(email)) return { ok: false, code: 400, error: 'That is a GrayCo address — it cannot be blocked.' };
  const wantDomain = o.domain === true || (o.domain == null && domainBlockable(email));
  const dom = wantDomain && domainBlockable(email) ? domainOf(email) : '';
  const id = blockId(email), at = new Date(_D.now()).toISOString(), by = low(who.email), byName = s(who.name) || by;
  const reason = s(o.reason).slice(0, 300);
  const phones = arr(o.phones).map(ph10).filter(Boolean).slice(0, 10);
  let was = null;
  const v = await update(function(v){
    const b = obj(v.blocks[id]); was = b.active === true ? 'active' : b.id ? 'off' : '';
    b.id = id; b.email = email; b.domain = dom || (b.active === true ? low(b.domain) : '');
    b.name = s(o.name).slice(0, 120) || s(b.name); b.company = s(o.company).slice(0, 160) || s(b.company); b.crmSubId = s(o.crmSubId).slice(0, 80) || s(b.crmSubId);
    b.phones = Array.from(new Set(arr(b.phones).map(ph10).filter(Boolean).concat(phones)));
    if (b.active !== true) { b.by = by; b.byName = byName; b.at = at; b.reason = reason; }
    else if (reason && !s(b.reason)) b.reason = reason;
    b.active = true;
    b.history = arr(b.history).concat([{ what: was === 'off' ? 'reblock' : was === 'active' ? 'block-again' : 'block', by: by, byName: byName, at: at, reason: reason, domain: b.domain || '' }]).slice(-100);
    v.blocks[id] = b; return v;
  });
  return { ok: true, id: id, already: was === 'active', block: v.blocks[id] };
}
async function unblock(id, who, why){
  if (!canUnblock(who)) return { ok: false, code: 403, error: 'Only an Owner unblocks a sub.' };
  id = s(id); let found = false;
  const at = new Date(_D.now()).toISOString(), by = low(who.email), byName = s(who.name) || by;
  const v = await update(function(v){
    const b = v.blocks[id]; if (!b) return null; found = true;
    if (b.active === false) return null;
    b.active = false; b.unblockedBy = by; b.unblockedByName = byName; b.unblockedAt = at; b.unblockWhy = s(why).slice(0, 300);
    b.history = arr(b.history).concat([{ what: 'unblock', by: by, byName: byName, at: at, reason: s(why).slice(0, 300) }]).slice(-100);
    return v;
  });
  if (!found) return { ok: false, code: 404, error: 'No such block.' };
  return { ok: true, id: id, block: v.blocks[id] };
}
/* what the CRM / the bid site show (no phone numbers leave here) */
function view(b){ b = obj(b); return { id: s(b.id), email: low(b.email), domain: low(b.domain), name: s(b.name), company: s(b.company), crmSubId: s(b.crmSubId), reason: s(b.reason),
  by: s(b.by), byName: s(b.byName), at: s(b.at), active: b.active !== false, unblockedBy: s(b.unblockedByName) || s(b.unblockedBy), unblockedAt: s(b.unblockedAt), applied: b.applied || null,
  history: arr(b.history).slice(-20).map(function(h){ return { what: s(h.what), byName: s(h.byName) || s(h.by), at: s(h.at), reason: s(h.reason), domain: s(h.domain) }; }) }; }
async function list(){ const r = await _D.read(); const b = obj(obj(r.v).blocks); return Object.keys(b).map(function(k){ return view(b[k]); }).sort(function(a, c){ return c.at.localeCompare(a.at); }); }
/* what one block did (invites archived, accounts signed out) — kept on the entry */
async function noteApplied(id, applied, phones){ try { await update(function(v){ const b = v.blocks[s(id)]; if (!b) return null; b.applied = Object.assign({}, applied, { at: new Date(_D.now()).toISOString() });
  b.phones = Array.from(new Set(arr(b.phones).map(ph10).concat(arr(phones).map(ph10)).filter(Boolean))).slice(0, 20); return v; }); } catch (e) {} }   /* + the phones found on their accounts / CRM records (texts refused) */

/* ── bid-inbox.js: a blocked sub's mail is kept, marked, never filed on a job, nobody told ── */
async function keepMail(rec){
  for (let i = 0; i < 4; i++) {
    const r = await _D.mailRead(); const l = arr(r.v);
    if (l.some(function(x){ return x && x.id === rec.id; })) return { ok: true, already: true, id: rec.id };
    if (await _D.mailCas(l.concat([rec]).slice(-500), r.at)) { try { console.log('[subblock] mail from a blocked sub kept (not on a job, nobody told)'); } catch (e) {} return { ok: true, id: rec.id }; }
  }
  throw new Error('the blocked-sub mail log could not be written');
}
async function mailList(){ try { return arr((await _D.mailRead()).v).slice(-200).reverse(); } catch (e) { return []; } }

module.exports = { KEY, MAIL_KEY, PUBLIC, MSG, MSG_ES, SAY_CUST, load, reset, index, hit, hitIn, phoneIn, isBlocked, matcher, anyHit, say, sayStaff, guard, blockedAnswer,
  canBlock, canUnblock, block, unblock, list, view, noteApplied, keepMail, mailList, domainOf, publicDomain, domainBlockable, blockId, okEmail, addrs, ph10, _D };
