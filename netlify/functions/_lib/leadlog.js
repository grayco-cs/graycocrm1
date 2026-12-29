/* ============================================================================
   GrayCo — E-MAIL ON THE LEAD (patch LEADLOG).   netlify/functions/_lib/leadlog.js

   Owner 12/3: "when we reach out via email here it should log that the calls and texts when we reach out to leads".
   Before, the lead's Notes & activity only said "✉️ E-mailed from the Leads tab". Now the e-mail itself is there.

   HOW THE MAIL GETS HERE, with nothing for the staff to do:
     · the lead window's ✉️ E-mail button opens Gmail with the lead's own CRM copy address in Bcc:
         lead+<lead token>@in.grayco-cs.com   (the token is the lead id, lower case, [a-z0-9_-])
       Resend receives it (the same receiving domain and webhook as bids@ / leads@ → bid-inbox.js → fromBcc here).
       Only mail FROM a GrayCo address is kept on that route (the BCC is invisible to the lead, so nobody else has it).
     · the lead's replies (and any later mail to / from the lead's address): the e-mail-history copy (the Google routing
       rule → mail@in.grayco-cs.com, comms.js) is matched to the lead by the lead's e-mail address (fromHistory), and the
       "🌐 All GrayCo e-mail" Gmail index (mail-all-sync, when it is set up) tags each row with its lead — those rows go on
       the lead as they are synced (fromRows: subject + snippet), and the older index is looked through once per lead the
       first time its window opens (lead-mail.js). A full copy (Bcc / history) replaces a Gmail preview of the same e-mail.
   WHAT IS KEPT: subject, time, who, to, the text without the quoted history (8,000 characters), attachment names.
   Never logged to the console. Automatic replies / newsletters are skipped (comms.js skip()).
   STORE: the lead inbox's private table (gc_lead_inbox_kv, service key only — never synced to a browser):
     "gc_leadlog__<lead token>" → newest 200 entries. Read by signed-in staff through lead-mail.js only.
   Nothing here sends anything.

   patch OWNERDEC B (owner 12/4): the lead's REPLIES come back without a Gmail sync. The lead window's ✉️ "E-mail from the CRM"
   (lead-mail.js op send) sends with Reply-To: lead+<token>@in.grayco-cs.com (this lead's address — the same receiving route
   as the Bcc copy) and office@ (so the office inbox keeps a copy — nothing is lost); the office gets a Bcc of what was sent.
   A reply that lands on lead+<token>@ (fromReply):
     · from that lead's OWN contact address → on the lead (Notes & activity, the quoted history cut off) and the lead's PM /
       estimator (else the office) get a phone push, the same way an incoming text does. Never an automatic answer.
     · from anyone else (or a token with no lead) → filed for staff ("gc_leadlog_unfiled", newest 300, + one office To-Do),
       never put on a lead by itself.
   All GrayCo staff roles read a lead's e-mail (lead-mail.js); customers, subs and vendors never.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const PREFIX = 'gc_leadlog__', MAX = 200, BODY_MAX = 8000, DOMAIN = 'in.grayco-cs.com';
const OURS = /@(in\.)?grayco-cs\.com$/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
function emails(v){
  const out = [];
  (Array.isArray(v) ? v : [v]).forEach(x => { if (x && typeof x === 'object') x = x.email || x.address || ''; (s(x).match(EMAIL_RE) || []).forEach(e => out.push(low(e))); });
  return Array.from(new Set(out));
}

/* ── the lead's copy address ── */
function tok(id){ return low(id).replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
function address(id){ const t = tok(id); return t ? 'lead+' + t + '@' + DOMAIN : ''; }
const ADDR_RE = /^lead\+([a-z0-9_-]{1,60})@in\.grayco-cs\.com$/i;
/* the lead token among the delivery's recipients ('' = not a lead copy) */
function tokIn(recipients){
  for (const r of arr(recipients)) { const m = ADDR_RE.exec(low(r && typeof r === 'object' ? (r.email || r.address) : r).replace(/^.*<([^>]+)>.*$/, '$1')); if (m) return low(m[1]); }
  return '';
}
/* the lead's own e-mail addresses (never GrayCo's) */
function leadEmails(l){
  l = l || {};
  return emails([l.email, l.clientEmail, l.contactEmail, l.customerEmail, l.contact && typeof l.contact === 'object' ? l.contact.email : '', arr(l.emails)]).filter(e => !OURS.test(e));
}

/* ── deps (tests swap these) ── */
function L(){ return require('../bid-inbox.js')._lib; }
const _D = {
  kvGet: k => L().kvGet(k),
  kvCas: (k, f) => L().kvCas(k, f),
  leads: async () => arr((await require('./mailidx.js').crmData(['leads'])).leads).filter(l => l && l.id && l.deleted !== true),
  now: () => Date.now(),
  /* patch OWNERDEC B */
  people: async () => { const P = require('../portal.js')._core; const d = await P.crmData(false); let office = []; try { office = P.officeEmails(d); } catch (e) {} return { users: arr(d.users), office: arr(office).map(low).filter(Boolean) }; },
  push: (to, p) => require('../portal.js')._core.pushTo(to, p),
  todo: (id, label, note) => require('../portal.js')._core.officeTodo(id, label, note)
};
function CM(){ return require('./comms.js'); }

/* ── one entry ── */
function idOf(mail){ return 'em_' + crypto.createHash('sha256').update(s(mail.messageId) || [low(mail.from && mail.from.email), s(mail.date), s(mail.subject)].join('|')).digest('hex').slice(0, 24); }
function entryOf(mail, via){
  const from = mail.from || {}, dir = OURS.test(low(from.email)) ? 'out' : 'in';
  let at = s(mail.date) && !isNaN(Date.parse(mail.date)) ? new Date(mail.date).toISOString() : new Date(_D.now()).toISOString();
  const files = arr(mail.files).map(f => s(f && f.name).slice(0, 120)).filter(Boolean).concat(arr(mail.skipped).map(f => s(f && f.name).slice(0, 120)).filter(Boolean)).slice(0, 20);
  return { id: idOf(mail), mid: s(mail.messageId).slice(0, 200), kind: 'email', dir, via, at,
    from: { name: s(from.name).slice(0, 80), email: low(from.email).slice(0, 120) },
    to: arr(mail.to).map(x => low(x && x.email)).filter(Boolean).slice(0, 20), cc: arr(mail.cc).map(x => low(x && x.email)).filter(Boolean).slice(0, 20),
    subject: s(mail.subject).slice(0, 250), text: CM().stripQuoted(mail.text).slice(0, BODY_MAX), files };
}
async function add(t, entry){
  t = tok(t); if (!t || !entry || !entry.id) return { ok: false };
  let added = false;
  await _D.kvCas(PREFIX + t, v => {
    const list = arr(v);
    const i = list.findIndex(x => x && (x.id === entry.id || (entry.mid && x.mid && low(x.mid) === low(entry.mid))));
    if (i >= 0) {   /* the same e-mail twice (BCC + history copy + Gmail index) = one entry; the full copy replaces a Gmail preview */
      if (list[i].snippet && !entry.snippet) { list[i] = entry; added = true; return list; }
      return undefined;
    }
    added = true;
    return list.concat([entry]).sort((a, b) => s(a.at) < s(b.at) ? -1 : 1).slice(-MAX);
  });
  return { ok: true, added };
}
async function read(t){ t = tok(t); if (!t) return []; try { return arr(await _D.kvGet(PREFIX + t)); } catch (e) { return []; } }

/* ── 1. the ✉️ E-mail button's Bcc copy: lead+<token>@in.grayco-cs.com (and, OWNERDEC, the lead's replies to that address) ── */
async function fromBcc(mail, t){
  t = tok(t);
  if (mail && mail.from && !OURS.test(low(mail.from.email))) return fromReply(mail, t);   /* patch OWNERDEC B */
  if (!OURS.test(low(mail && mail.from && mail.from.email)) || /@in\./i.test(low(mail.from.email))) return { ok: true, stored: false, why: 'only e-mail a GrayCo person sends is logged on a lead' };
  const sk = CM().skip(Object.assign({}, mail, { from: { email: 'someone@outside.invalid' } }));   /* automatic / bulk mail; our own CRM sends carry X-GrayCo-CRM */
  if (sk) return { ok: true, stored: false, why: sk };
  let lead = null; try { lead = (await _D.leads()).find(l => tok(l.id) === t) || null; } catch (e) { lead = null; }
  if (!lead) return { ok: true, stored: false, why: 'no lead for that copy address' };
  const r = await add(t, entryOf(mail, 'bcc'));
  return { ok: true, stored: true, added: r.added, lead: s(lead.id) };
}

/* ── 1b. patch OWNERDEC B: a reply to the lead's own Reply-To address ── */
const UNFILED = 'gc_leadlog_unfiled';
async function fromReply(mail, t){
  if (!mail || !mail.from) return { ok: true, stored: false };
  if (CM().skip(mail)) return { ok: true, stored: false, why: 'automatic' };   /* auto-replies, bounces, newsletters — never filed */
  let lead = null; try { lead = (await _D.leads()).find(l => tok(l.id) === t) || null; } catch (e) { lead = null; }
  const from = low(mail.from.email);
  if (!lead || leadEmails(lead).indexOf(from) < 0) {
    const e = Object.assign(entryOf(mail, 'reply'), { token: t, why: lead ? 'not the lead\'s own address' : 'no lead for that address', leadId: lead ? s(lead.id) : '' });
    let added = false;
    await _D.kvCas(UNFILED, v => { const l = arr(v); if (l.some(x => x && (x.id === e.id || (e.mid && x.mid === e.mid)))) return undefined; added = true; return l.concat([e]).slice(-300); });
    if (added) { try { await _D.todo('leadmail_unfiled_' + e.id, '📧 A reply to a lead e-mail came from someone who is not that lead — check it before it goes on a lead', (lead ? 'Lead: ' + s(lead.name || lead.title || lead.client).slice(0, 80) + ' · ' : '') + 'Kept under Leads → e-mail to file (not put on a lead by itself).'); } catch (e2) {} }
    return { ok: true, stored: false, filed: true, why: e.why };
  }
  const e = entryOf(mail, 'reply'); e.dir = 'in';
  const r = await add(t, e);
  if (r.added) { try { await notify(lead, e); } catch (e2) {} }
  return { ok: true, stored: true, added: r.added, lead: s(lead.id), reply: true };
}
/* the lead's PM / estimator / owner hear it at once (a phone push) — the same as an incoming text; else the office */
async function notify(lead, e){
  const data = await _D.people();
  const users = arr(data.users).filter(u => u && u.active !== false && s(u.email));
  const byName = n => { const k = low(n); if (!k) return ''; const u = users.find(x => low(x.name) === k || low(x.email) === k); return u ? low(u.email) : (/@/.test(k) ? k : ''); };
  let to = [lead.pm, lead.estimator, lead.assignedTo, lead.owner, lead.createdBy].map(byName).filter(Boolean);
  if (!to.length) to = arr(data.office);
  to = Array.from(new Set(to)).slice(0, 6);
  if (!to.length) return { ok: false };
  const nm = s(lead.client || lead.contactName || lead.name || lead.title || 'the lead').slice(0, 60);
  return _D.push(to, { title: '✉️ Reply from ' + nm, body: (s(e.subject) ? s(e.subject).slice(0, 80) + ' — ' : '') + s(e.text).replace(/\s+/g, ' ').slice(0, 120), tag: 'leadmail-' + tok(lead.id), url: '/#leads&lead=' + encodeURIComponent(s(lead.id)) });
}
async function unfiled(){ try { return arr(await _D.kvGet(UNFILED)).slice(-100).reverse(); } catch (e) { return []; } }

/* ── 2. an e-mail-history copy (mail@in) — the lead's replies and later mail to / from the lead's address ── */
async function fromHistory(mail, opts){
  opts = opts || {};
  if (!mail || !mail.from) return { ok: true, stored: false };
  if (CM().skip(mail)) return { ok: true, stored: false, why: 'automatic' };
  const out = OURS.test(low(mail.from.email));
  const ext = (out ? arr(mail.to).concat(arr(mail.cc)).map(x => low(x && x.email)) : [low(mail.from.email)]).filter(e => e && !OURS.test(e));
  if (!ext.length) return { ok: true, stored: false };
  const leads = opts.leads || await _D.leads();
  const hits = leads.filter(l => { const em = leadEmails(l); return em.length && ext.some(e => em.indexOf(e) >= 0); })
    .sort((a, b) => s(b.updatedAt || b.createdAt).localeCompare(s(a.updatedAt || a.createdAt))).slice(0, 3);
  if (!hits.length) return { ok: true, stored: false };
  const e = entryOf(mail, 'history'); let added = 0;
  for (const l of hits) { const r = await add(l.id, e); if (r.added) added++; }
  return { ok: true, stored: true, added, leads: hits.length };
}

/* ── 3. the lead window asks: its own log + the Gmail index rows with this lead (metadata + snippet) ── */
function rowEntry(r){
  return { id: 'gm_' + s(r.id).slice(0, 80), mid: s(r.mid).slice(0, 200), kind: 'email', dir: r.dir === 'out' ? 'out' : 'in', via: 'gmail', at: s(r.at),
    from: { name: s(r.fromName).slice(0, 80), email: low(r.from) }, to: arr(r.to).slice(0, 20), cc: arr(r.cc).slice(0, 20), subject: s(r.subject).slice(0, 250), text: s(r.snippet).slice(0, 220), snippet: true, files: [] };
}
function rowsFor(lead, rows){
  const em = leadEmails(lead), id = s(lead && lead.id);
  return arr(rows).filter(r => r && r.src !== 'sms' && (s(r.lead) === id || [r.from].concat(arr(r.to), arr(r.cc)).some(e => em.indexOf(low(e)) >= 0)));
}
/* Gmail index rows (mail-all-sync tags each row with its lead) → onto those leads (subject + snippet; newest 40 per lead a run) */
async function fromRows(rows, leadId){
  const by = {};
  arr(rows).forEach(r => { const id = s(leadId || (r && r.lead)); if (!id || !r || r.src === 'sms' || !r.id) return; (by[id] = by[id] || []).push(r); });
  let added = 0;
  for (const id of Object.keys(by).slice(0, 50)) {
    for (const r of by[id].sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 40)) { const x = await add(id, rowEntry(r)); if (x.added) added++; }
  }
  return { ok: true, leads: Object.keys(by).length, added };
}
const SCAN_KEY = 'gc_leadlog_scanned';
async function scanned(t){ try { const v = await _D.kvGet(SCAN_KEY); return !!(v && typeof v === 'object' && v[tok(t)]); } catch (e) { return false; } }
async function markScanned(t){ try { await _D.kvCas(SCAN_KEY, v => { const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; o[tok(t)] = new Date(_D.now()).toISOString(); const ks = Object.keys(o); if (ks.length > 5000) ks.sort((a, b) => s(o[a]).localeCompare(s(o[b]))).slice(0, ks.length - 5000).forEach(k => { delete o[k]; }); return o; }); } catch (e) {} }
function merge(own, rows){
  const by = {}, out = [];
  arr(own).forEach(e => { if (!e || !e.id) return; const k = e.mid ? 'm:' + low(e.mid) : 'i:' + e.id; if (!by[k]) { by[k] = e; out.push(e); } });
  arr(rows).map(rowEntry).forEach(e => { const k = e.mid ? 'm:' + low(e.mid) : 'i:' + e.id; if (!by[k]) { by[k] = e; out.push(e); } });
  return out.sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 60);
}

module.exports = { PREFIX, MAX, DOMAIN, UNFILED, tok, address, tokIn, leadEmails, idOf, entryOf, add, read, fromBcc, fromReply, notify, unfiled, fromHistory, rowEntry, rowsFor, fromRows, scanned, markScanned, SCAN_KEY, merge, _D };
