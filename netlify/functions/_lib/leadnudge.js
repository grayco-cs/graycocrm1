/* netlify/functions/_lib/leadnudge.js — patch NUDGEPM (owner 12/14, on the "🚨 Leads at risk" card: "need to be able to nudge the PM a
   notification").

   🔔 Nudge <PM>: a staff member taps it on a lead at risk (the card on the Leads page / GrayCo Field home, or the lead page) and the
   lead's PM (whoever it is assigned to: PM, else estimator, else APM — by the lead, never by name) gets:
     · ONE phone push (_lib/staffpush.js send): "<Sender> is asking about <lead> — not contacted yet (<age>). Tap to open." + the note.
       Staff quiet hours (_lib/staffquiet.js, employees 6 PM – 7 AM, Owners until 9 PM, weekends) are respected by send(): the push is
       HELD and arrives in the 7 AM bundle — the answer says "<PM> will get it at 7 AM" (or "Monday 7 AM");
     · ONE Approvals-inbox card (_lib/apprinbox.js addCard, kind lead_nudge, only that PM) with the lead link and the quick buttons
       📞 Call / ✓ Mark contacted (apprinbox.js on the page). The 5-minute approval ping skips this kind (apprping quietKind): the push
       above is the one notification. The card leaves the inbox once the lead is contacted (apprinbox extraItems);
     · a text ONLY when the staff text system is set up (Twilio number, SMS_ALERTS_OFF not 1) AND the PM is on the staff text list
       (📱 text alerts on) — through smsalert.notify, so STOP, their own "assigned leads" switch and the text quiet hours all apply.
   Rules: staff only (the endpoint signs them in); at most one nudge per lead every 4 hours (gc_kv "gc_lead_nudges", the log: who, when,
   to whom, the note, what went) — the page also keeps it on the lead (lwNudge / lwNudgeLog). An unassigned lead cannot be nudged
   (the page shows "Assign PM"). Never contacts a customer.
   sendAll: "Nudge all" — one push (and one text, same rules) per PM listing their leads, one inbox card per lead; leads nudged in the last
   4 hours are skipped (said so). */
'use strict';
const KEY = 'gc_lead_nudges', KEEP = 2000, GAP_MS = 4 * 3600e3, NOTE_MAX = 120;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function first(n){ n = s(n); if (/@/.test(n)) n = n.split('@')[0].replace(/[._-]+/g, ' '); const f = n.split(/\s+/)[0] || ''; return f ? f[0].toUpperCase() + f.slice(1) : ''; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function LW(){ return require('./lead-watch.js'); }
function crmIdOf(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }

/* tests swap these */
const D = {
  now: function(){ return Date.now(); },
  core: function(){ return require('../portal.js')._core; },
  leads: async function(){ return arr((await D.core().kvRead(['leads'])).leads); },
  log: async function(){ try { return arr((await D.core().kvRead([KEY]))[KEY]); } catch (e) { return []; } },
  logAdd: async function(recs){ const ids = recs.map(function(r){ return r.id; }); const w = await D.core().kvListUpdate(KEY, function(l){ return { list: l.concat(recs).slice(-KEEP), check: function(l2){ return ids.every(function(id){ return l2.some(function(x){ return x && x.id === id; }); }); } }; }); return !!(w && w.ok); },
  people: async function(){ const A = require('./smsalert.js'); let pp = {}; try { pp = await A._D.people(); } catch (e) {} try { await A.loadOwners(pp); } catch (e) {} return A.staffList(pp); },
  push: function(emails, payload){ return require('./staffpush.js').send(emails, payload); },
  addCard: function(c){ return require('./apprinbox.js').addCard(c); },
  resolveCard: function(k, st, why, by){ return require('./apprinbox.js').resolveCard(k, st, why, by); },
  cards: async function(){ const IB = require('./apprinbox.js'); try { const r = await IB.D.kvListRead(IB.CARDS); return r ? arr(r.list) : []; } catch (e) { return []; } },
  textOk: async function(email){
    if (s(process.env.SMS_ALERTS_OFF) === '1' || !(s(process.env.TWILIO_FROM_ALERTS) || s(process.env.TWILIO_FROM))) return false;
    try { const set = await require('./smsalert.js').load(); const p = obj(set.people)[low(email)]; return !!(p && p.on === true && phone10(p.phone).length === 10); } catch (e) { return false; }
  },
  text: function(email, text, key){ return require('./smsalert.js').notify({ type: 'assigned', text: text, body: function(){ return text; }, link: site() + '/#leads', only: [email], mine: [email], thread: key, stKey: key, hold: true, sqOnly: true }); },
  quietSet: async function(){ const SQ = require('./staffquiet.js'); return { set: await SQ.settings(), owners: await SQ.owners() }; }
};

/* ── pure ── */
function leadName(l){ l = obj(l); const c = obj(l.contact), ex = obj(l.leadExtra); return clip(s(c.name) || s(l.contactName) || s(ex.contactName) || s(l.client) || s(l.name || l.title) || 'Lead', 50); }
function leadPhone(l){ l = obj(l); const c = obj(l.contact), ex = obj(l.leadExtra); for (const v of [c.phone, l.phone, ex.phone]) { const p = phone10(v); if (p.length === 10) return p; } return ''; }
/* who has it: the lead's own assignee (PM, else estimator, else APM) and their e-mail (the lead's stamp, else the staff list by name) */
function assigneeOf(l, staff){
  l = obj(l); const f = s(l.pm) ? 'pm' : s(l.estimator) ? 'estimator' : s(l.apm) ? 'apm' : '';
  if (!f) return null;
  const name = s(l[f]); let email = low(l[f + 'Email']);
  const list = arr(staff);
  if (!/@/.test(email)) {
    const n = low(name), hit = list.filter(function(x){ return low(x.name) === n || low(x.email) === n; });
    if (hit.length === 1) email = low(hit[0].email);
    else if (!hit.length) { const f1 = list.filter(function(x){ return low(first(x.name)) === n; }); if (f1.length === 1) email = low(f1[0].email); }
  }
  return { field: f, name: name, email: /@/.test(email) ? email : '' };
}
/* "3 days" / "26 h" since it was assigned (else since it came in) */
function ageOf(l, now){
  const C = LW(); let h = NaN;
  try { const r = C.risk(l, now, { withCleared: true }); if (r && isFinite(r.h)) h = r.h; } catch (e) {}
  if (!isFinite(h)) { const a = C.asgAt(l), b = C.bornAt(l), from = isFinite(a) ? a : b; if (isFinite(from)) h = Math.max(0, (now - from) / 3600e3); }
  return isFinite(h) ? C.ago(h) : '';
}
function lastOf(log, leadId){ const id = crmIdOf(leadId); return arr(log).filter(function(x){ return crmIdOf(x.leadId) === id; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); })[0] || null; }
/* one nudge per lead every 4 hours → { ok } or { ok: false, last, waitMs } */
function canNudge(log, leadId, now){ const x = lastOf(log, leadId); const t = x ? Date.parse(x.at) : NaN; if (isFinite(t) && now - t < GAP_MS) return { ok: false, last: x, waitMs: GAP_MS - (now - t) }; return { ok: true, last: x }; }
function agoLabel(ms){ const m = Math.max(0, Math.round(ms / 60e3)); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); return h < 48 ? h + 'h ago' : Math.floor(h / 24) + ' days ago'; }
function message(o){ return o.by + ' is asking about ' + o.lead + ' — not contacted yet' + (o.age ? ' (' + o.age + ')' : '') + '. Tap to open.'; }
function cleanNote(v){ return clip(s(v).replace(/[\r\n]+/g, ' '), NOTE_MAX); }
function hourC(ms){ try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)), 10) % 24; } catch (e) { return new Date(ms - 6 * 3600e3).getUTCHours(); } }
function dayKey(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }
function wkday(ms){ try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'long' }).format(new Date(ms)); } catch (e) { return ''; } }
/* when a held push arrives: the first quarter hour that is not quiet for this person → "7 AM" / "Monday 7 AM" */
function whenOpen(now, quietAt){
  let t = now; for (let i = 0; i < 4 * 24 * 5 && quietAt(t); i++) t += 15 * 60e3;
  const h = hourC(t), lab = (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
  const days = Math.round((Date.parse(dayKey(t)) - Date.parse(dayKey(now))) / 864e5);
  return days > 1 ? wkday(t) + ' ' + lab : lab;
}

/* ── the lead (the CRM's saved copy wins; the page's copy for a lead only in the Lead Inbox) ── */
async function findLead(id, pageCopy){
  const cid = crmIdOf(id); let l = null;
  try { l = (await D.leads()).find(function(x){ return x && (s(x.id) === cid || s(x.id) === s(id)); }) || null; } catch (e) { l = null; }
  return l ? Object.assign({}, obj(pageCopy), l) : (s(obj(pageCopy).id) === s(id) || s(obj(pageCopy).id) === cid ? obj(pageCopy) : null);
}
async function senderName(who, staff){ const n = s(who.name); if (n && !/@/.test(n)) return n; const x = arr(staff).find(function(y){ return low(y.email) === low(who.email); }); return x && s(x.name) ? s(x.name) : (n || first(who.email)); }

/* one PM's batch: push + text (rules) → { push, heldUntil, text } */
async function deliver(toEmail, payload, textBody, key, noText){
  const out = { push: 'none', heldUntil: '', text: '' };
  let p = null; try { p = await D.push([toEmail], payload); } catch (e) { p = { why: s(e && e.message) }; }
  p = obj(p);
  if (Array.isArray(p.held) && p.held.indexOf(toEmail) >= 0) {
    out.push = 'held';
    try { const q = await D.quietSet(), SQ = require('./staffquiet.js'); out.heldUntil = whenOpen(D.now(), function(t){ return SQ.quietFor(t, q.set, toEmail, q.owners); }); } catch (e) { out.heldUntil = '7 AM'; }
  } else if (Array.isArray(p.to) && p.to.indexOf(toEmail) >= 0) out.push = 'sent';
  else out.push = /VAPID|not set up/i.test(s(p.why)) ? 'off' : 'nophone';
  if (!noText && await D.textOk(toEmail)) {   /* NUDGETEXT: noText — the CRM's 📌 Follow-up To-Do already texts the PM */
    let r = null; try { r = await D.text(toEmail, textBody, key); } catch (e) { r = null; }
    r = obj(r); const sk = obj(r.skipped);
    out.text = r.sent ? 'sent' : Array.isArray(sk.held) && sk.held.length ? 'held' : 'not sent';
  }
  return out;
}
function sayOf(toFirst, d){
  const bits = [];
  if (d.push === 'sent') bits.push(toFirst + ' got a phone notification');
  else if (d.push === 'held') bits.push('Quiet hours — ' + toFirst + ' will get it at ' + (d.heldUntil || '7 AM'));
  else bits.push(toFirst + ' has no phone notifications on — it is in their inbox');
  if (d.text === 'sent') bits.push('texted too'); else if (d.text === 'held') bits.push('the text waits for 7 AM');
  return bits.join(' · ');
}
async function card(rec, l, msg){
  /* an older nudge card for this lead (still waiting) is replaced by this one */
  try { const old = (await D.cards()).filter(function(c){ return c && c.status === 'waiting' && c.kind === 'lead_nudge' && s(obj(c.meta).leadId) === rec.leadId; }); for (const c of old) await D.resolveCard(c.key, 'done', 'a newer nudge', rec.by); } catch (e) {}
  const r = await D.addCard({ key: 'nudge:' + rec.leadId.replace(/[^A-Za-z0-9_.:|@-]/g, '') + ':' + rec.id, kind: 'lead_nudge', title: '🔔 ' + msg.replace(/ Tap to open\.$/, ''), sub: rec.note ? '“' + rec.note + '” — ' + first(rec.by) : 'Call them, then tap ✓ Mark contacted',
    roles: ['pm'], pmEmail: rec.toEmail, emails: [rec.toEmail], risk: 'medium', where: 'Leads', onApprove: 'Marks the lead contacted', link: '#leads&lead=' + encodeURIComponent(rec.leadId),
    meta: { leadId: rec.leadId, lead: rec.lead, phone: leadPhone(l), note: rec.note, by: rec.by, at: rec.at, age: rec.age } }).catch(function(){ return null; });
  return !!(r && r.ok);
}

/* ── 🔔 one lead. d = { leadId, note, lead (the page's copy) }, who = the signed-in staff member ── */
async function send(d, who){
  d = obj(d); who = obj(who);
  if (!who.email) return { ok: false, code: 401, error: 'Sign in first.' };
  const id = crmIdOf(d.leadId); if (!id) return { ok: false, code: 400, error: 'Which lead?' };
  const now = D.now(), staff = await D.people();
  const l = await findLead(id, d.lead); if (!l) return { ok: false, code: 404, error: 'That lead is not on file.' };
  const C = LW();
  if (C.contacted(l)) return { ok: false, code: 409, contacted: true, error: 'Already contacted — no nudge needed.' };
  const a = assigneeOf(l, staff);
  if (!a) return { ok: false, code: 409, unassigned: true, error: 'No PM on this lead yet — assign one first.' };
  if (!a.email) return { ok: false, code: 409, error: a.name + ' is not on the staff list — no way to reach them.' };
  if (a.email === low(who.email)) return { ok: false, code: 400, error: 'This lead is yours.' };
  const log = await D.log(), g = canNudge(log, id, now);
  if (!g.ok) return { ok: false, code: 429, last: g.last, error: 'Followed up ' + agoLabel(now - Date.parse(g.last.at)) + ' by ' + first(g.last.by) + ' — wait ' + Math.ceil(g.waitMs / 3600e3) + 'h to follow up again.' };
  const by = await senderName(who, staff), nm = leadName(l), age = ageOf(l, now), note = cleanNote(d.note), at = new Date(now).toISOString();
  const msg = message({ by: by, lead: nm, age: age }), url = site() + '/#leads&lead=' + encodeURIComponent(id);
  const rec = { id: 'NG' + now.toString(36) + Math.random().toString(36).slice(2, 6), leadId: id, lead: nm, age: age, by: by, byEmail: low(who.email), to: a.name, toEmail: a.email, note: note, at: at };
  const dl = await deliver(a.email, { title: '🔔 ' + first(by) + ' is asking about ' + nm, body: clip(msg + (note ? ' “' + note + '”' : ''), 240), url: url, tag: 'gc-nudge-' + id.slice(-40) },
    'GrayCo: ' + msg.replace(/ Tap to open\.$/, '') + (note ? ' Note: "' + note + '"' : '') + ' Open: ' + url.replace(/^https?:\/\//, ''), 'nudge:' + id + ':' + rec.id, d.noText === true);
  Object.assign(rec, dl);
  rec.card = await card(rec, l, msg);
  const saved = await D.logAdd([rec]).catch(function(){ return false; });
  return { ok: true, saved: saved, rec: rec, toFirst: first(a.name), say: sayOf(first(a.name), dl) };
}

/* ── "Nudge all": d = { items: [{ leadId, lead }], note } → one push per PM listing their leads ── */
async function sendAll(d, who){
  d = obj(d); who = obj(who);
  if (!who.email) return { ok: false, code: 401, error: 'Sign in first.' };
  const now = D.now(), staff = await D.people(), log = await D.log(), C = LW();
  const by = await senderName(who, staff), note = cleanNote(d.note), at = new Date(now).toISOString();
  const groups = {}, skipped = [];
  for (const it of arr(d.items).slice(0, 60)) {
    const id = crmIdOf(it.leadId); if (!id) continue;
    const l = await findLead(id, it.lead); if (!l) { skipped.push({ leadId: id, why: 'not on file' }); continue; }
    if (C.contacted(l)) { skipped.push({ leadId: id, lead: leadName(l), why: 'already contacted' }); continue; }
    const a = assigneeOf(l, staff);
    if (!a || !a.email) { skipped.push({ leadId: id, lead: leadName(l), why: a ? 'PM not on the staff list' : 'no PM' }); continue; }
    if (a.email === low(who.email)) { skipped.push({ leadId: id, lead: leadName(l), why: 'yours' }); continue; }
    const g = canNudge(log, id, now); if (!g.ok) { skipped.push({ leadId: id, lead: leadName(l), why: 'followed up ' + agoLabel(now - Date.parse(g.last.at)) }); continue; }
    (groups[a.email] = groups[a.email] || { a: a, list: [] }).list.push({ id: id, l: l, nm: leadName(l), age: ageOf(l, now) });
  }
  const recs = [], people = [];
  for (const em of Object.keys(groups)) {
    const G = groups[em], n = G.list.length, gid = 'NG' + now.toString(36) + Math.random().toString(36).slice(2, 6);
    const lines = G.list.map(function(x){ return x.nm + (x.age ? ' (' + x.age + ')' : ''); });
    const title = n === 1 ? '🔔 ' + first(by) + ' is asking about ' + G.list[0].nm : '🔔 ' + first(by) + ' is asking about ' + n + ' of your leads';
    const body = n === 1 ? message({ by: by, lead: G.list[0].nm, age: G.list[0].age }) : by + ' is asking about these — not contacted yet: ' + lines.join(', ') + '. Tap to open.';
    const url = n === 1 ? site() + '/#leads&lead=' + encodeURIComponent(G.list[0].id) : site() + '/#leads';
    const dl = await deliver(em, { title: title, body: clip(body + (note ? ' “' + note + '”' : ''), 240), url: url, tag: 'gc-nudge-all' },
      clip('GrayCo: ' + body.replace(/ Tap to open\.$/, '') + (note ? ' Note: "' + note + '"' : '') + ' Open: ' + url.replace(/^https?:\/\//, ''), 460), 'nudgeall:' + em + ':' + gid, d.noText === true);
    for (const x of G.list) {
      const rec = { id: gid + '-' + recs.length, group: gid, all: true, leadId: x.id, lead: x.nm, age: x.age, by: by, byEmail: low(who.email), to: G.a.name, toEmail: em, note: note, at: at };
      Object.assign(rec, dl); rec.card = await card(rec, x.l, message({ by: by, lead: x.nm, age: x.age })); recs.push(rec);
    }
    people.push({ to: G.a.name, toEmail: em, n: n, leads: lines, push: dl.push, heldUntil: dl.heldUntil, text: dl.text, say: sayOf(first(G.a.name), dl) });
  }
  const saved = recs.length ? await D.logAdd(recs).catch(function(){ return false; }) : true;
  return { ok: true, saved: saved, recs: recs, people: people, skipped: skipped };
}

/* ── the last nudge per lead (the page shows "Nudged 2h ago") ── */
async function status(d){
  const ids = (Array.isArray(obj(d).leadIds) ? d.leadIds : []).slice(0, 300).map(crmIdOf), log = await D.log(), now = D.now(), out = {};
  ids.forEach(function(id){ const x = lastOf(log, id); if (x) out[id] = { at: s(x.at), by: s(x.by), to: s(x.to), push: s(x.push), heldUntil: s(x.heldUntil), note: s(x.note), recent: now - Date.parse(x.at) < GAP_MS }; });
  return { ok: true, last: out, gapH: GAP_MS / 3600e3 };
}

module.exports = { KEY, GAP_MS, NOTE_MAX, D, leadName, leadPhone, assigneeOf, ageOf, canNudge, lastOf, agoLabel, message, cleanNote, whenOpen, first, send, sendAll, status };
