/* ============================================================================
   GrayCo — 📤 SEND A LEAD TO A PM / ESTIMATOR + 🧭 THE LEAD TRAIL (patch SENDPM).   netlify/functions/_lib/sendpm.js

   Owner 12/1: "can you make a button for office employees to send leads to PMs from the CRM so that lead gets sent to GrayCo text to
   that PM or estimator, we need to track where our leads go, if the employee calls, makes appointments etc, we need links to the PM for
   the CRM for the lead/project, the Google ad good or bad link, and they need to put these appointments and calls in CRM from there."

   send(d, who)    the office role / an admin (texts.js checks who) sends a lead to a PM or an estimator (by role, never by name):
                   · the lead inbox item (when the lead has one) is assigned to them — a person's action: it IS a lead (lwMade), not
                     "waiting" (LEADMAKE); the CRM page writes the same on its lead (stamped in _fe)
                   · ONE GrayCo text from the staff-alerts path (smsalert notify: tag 'staff' — it goes in data-entry mode, never to a
                     phone that texted STOP, staff quiet hours hold it to 7 AM, the per-person rate limit) with: the lead's name, address,
                     the customer's number (tap to call), the office's note, the link to the lead (#sp=<id>: the PM's landing page), and
                     for a Google LSA lead not marked yet the 👍 Good / 👎 Bad links (the same marking as ?lsamark, and the GOOD / BAD
                     <code> replies) + the recording / Google LSA link
                   · the "Assigned to you" e-mail per their 🔔 notification settings (NOTIFYPROF; texted → no e-mail, TEXTFIRST)
                   · the other "assigned" paths (pmAssignText / pmLeadText / the 10-minute sweep) are told it was sent, so no second text
                   · no cell → nothing to text; the answer says "<name> has no cell number" (the page shows it inline)
                   · every send is a 🧭 trail event; sending it again to someone else is allowed and logged (who had it before)
   opened(d, who)  the PM opened the link (#sp=<id>): recorded once, when the person it was sent to opens it
   log(d, who)     what was done on the lead (📞 call + outcome, 📅 appointment, 📝 note, 👍 / 👎, ✅ made a lead) → the trail
   trail(leadId)   the lead's trail events (oldest first)
   reportOf(...)   the 🧭 Lead trail report: per PM — sent, opened, called within 1 h / 24 h, appointments set, not touched after 24 h
   Store: gc_kv "gc_lead_trail" (newest 3000 events). Nothing here ever contacts a customer.
   ========================================================================== */
'use strict';
function SA(){ return require('./smsalert.js'); }
function NP(){ return require('./notifyprefs.js'); }
function core(){ return require('../portal.js')._core; }
function BI(){ return require('../bid-inbox.js')._lib; }
const TRAIL_KEY = 'gc_lead_trail', KEEP = 3000, MAXLEN = 460;
const KINDS = ['sent', 'open', 'call', 'appt', 'note', 'good', 'bad', 'made'];
const OUTCOMES = { reached: 'reached them', voicemail: 'left a voicemail', noanswer: 'no answer' };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = phone10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function host(){ return site().replace(/^https?:\/\//, ''); }
function now(){ try { return SA()._D.now(); } catch (e) { return Date.now(); } }
function iso(ms){ return new Date(ms == null ? now() : ms).toISOString(); }
function ts(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
/* Memphis time (America/Chicago) — "Tue 12/1, 10:05 AM" */
function memphis(ms){ if (!ms) return ''; try { return new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return iso(ms).slice(0, 16); } }
function newSid(){ const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = require('crypto').randomBytes(8); let c = ''; for (let i = 0; i < 7; i++) c += A[b[i] % A.length]; return c; }
function crmIdOf(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function inboxIdOf(l, id){ l = obj(l); id = s(id || l.id); return s(l.inboxId || l.leadInboxId) || (/^LEADIN-/.test(id) ? 'LI-' + id.slice(7) : /^LI-/.test(id) ? id : ''); }
function stageOf(l){ const st = s(obj(l).stage || obj(l).status); if (/won/i.test(st)) return 'Won'; if (/lost|dead|declin|no ?bid/i.test(st)) return 'Lost'; if (/negotiat/i.test(st)) return 'Negotiating'; if (/estimate|quote|proposal|submit/i.test(st)) return 'Estimate Sent'; if (/estimating/i.test(st)) return 'Estimating'; if (/portal/i.test(st)) return 'On Portal'; if (/site|visit|appoint/i.test(st)) return 'Site Visit'; if (/contact/i.test(st)) return 'Contacted'; return 'New Lead'; }
function leadName(l){ l = obj(l); const c = obj(l.contact), ex = obj(l.leadExtra); const v = s(l.contactName) || s(c.name) || s(ex.contactName) || s(l.client) || s(l.name || l.title); return clip(v.replace(/^Google LSA caller.*$/i, '') || s(l.name || l.title) || 'Lead', 50); }
function leadPhone(l){ l = obj(l); const c = obj(l.contact), ex = obj(l.leadExtra); for (const v of [l.phone, c.phone, ex.phone, ex.smsFrom, l.smsFrom]) { const p = phone10(v); if (p.length === 10) return p; } return ''; }
function leadAddr(l){ l = obj(l); const a = s(l.address) || s(obj(l.contact).address) || s(obj(l.leadExtra).address); const c = s(l.city); return clip(a + (c && a.toLowerCase().indexOf(c.toLowerCase()) < 0 ? ', ' + c : ''), 60); }
function lsaMark(l){ l = obj(l); return low(l.lsaCheck || obj(l.leadExtra).lsaCheck); }

/* ── the store ── */
async function events(){ try { return arr((await core().kvRead([TRAIL_KEY]))[TRAIL_KEY]); } catch (e) { return []; } }   /* gc_kv (written by kvListUpdate) */
async function addEvent(ev){
  ev.id = ev.id || ('TR' + now().toString(36) + Math.random().toString(36).slice(2, 7)); ev.at = ev.at || iso();
  const w = await core().kvListUpdate(TRAIL_KEY, l => ({ list: l.concat([ev]).slice(-KEEP), check: l2 => l2.some(x => x && x.id === ev.id) }));
  return !!(w && w.ok);
}
function sameLead(e, id){ id = s(id); const c = crmIdOf(id); return s(e.leadId) === c || s(e.leadId) === id || (!!s(e.inboxId) && (s(e.inboxId) === id || crmIdOf(e.inboxId) === c)); }
async function trail(leadId){ const id = s(leadId); if (!id) return []; return (await events()).filter(e => sameLead(e, id)).sort((a, b) => ts(a.at) - ts(b.at)); }

/* ── who ── */
async function people(){
  const A = SA(); let pp = {}; try { pp = await A._D.people(); } catch (e) {} await A.loadOwners(pp);
  const set = await A.load(), list = A.staffList(pp);
  return list.filter(x => /^(pm|estimator|owner|admin)$/.test(x.role)).map(x => { const p = set.people[x.email] || {}; const ph = phone10(p.phone || x.phone);
    return { email: x.email, name: x.name, role: x.role, roleLabel: NP().ROLE_LABEL[x.role] || x.role, hasCell: ph.length === 10 }; });
}
async function byNameOf(who){ who = obj(who); const n = s(who.name); if (n && !/@/.test(n)) return n; try { const u = arr((await SA()._D.people()).users).find(z => low(z.email) === low(who.email)); if (u && s(u.name)) return s(u.name); } catch (e) {} return n || s(who.email); }

/* ── the text ── */
/* APPRPM2 (owner 12/3: "they get the grayco text notification for the lead to call any documents for them will be in the link for the
   crm"): a lead sent from its ✅ Approvals card (d.deep) reads "New lead to call: <name>, <phone>, <address> · <scope>" and carries the
   CRM link to the lead (#leads&lead=<id>: the customer's message, contact and every document / photo / plan link that came with it) */
function deepOf(id){ return site() + '/#leads&lead=' + encodeURIComponent(s(id)); }
function scopeOf(m){ m = obj(m); const ex = obj(m.leadExtra); return clip(s(m.websiteForm || ex.websiteForm || m.jobType || ex.jobType || m.leadKind || m.type).replace(/^(website|lead inbox)$/i, ''), 40); }
function textOf(o){
  const sp = host() + '/#sp=' + o.sid;
  const head = o.deep
    ? 'GrayCo: New lead to call' + (o.byFirst ? ' (from ' + o.byFirst + ')' : '') + ': ' + o.nm + ', ' + (o.ph ? tidy(o.ph) : 'no number yet') + (o.addr ? ', ' + o.addr : '') + (o.scope ? ' · ' + o.scope : '')
    : 'GrayCo: ' + (o.isLsa ? 'Google LSA lead ' + o.code : 'Lead') + ' for you' + (o.byFirst ? ' from ' + o.byFirst : '') + ': ' + o.nm + (o.addr ? ' · ' + o.addr : '') + ' 📞 ' + (o.ph ? tidy(o.ph) : 'no number yet — open lead');
  const open = (o.deep ? ' Lead, message + files in the CRM: ' + o.deep.replace(/^https?:\/\//, '') + ' ·' : '') + ' Open: ' + sp;   /* APPRPM2 */
  const gb = o.lsaOpen ? ' 👍 Good: ' + sp + '&v=g 👎 Bad: ' + sp + '&v=b' : '';
  const hint = o.lsaOpen ? ' (or reply GOOD ' + o.code + ' / BAD ' + o.code + ' why)' : '';
  const rec = o.rec || '';
  const build = (note, h, r) => head + (note ? ' Note: "' + note + '"' : '') + open + gb + h + r;
  let out = build(o.note, hint, rec);
  if (out.length > MAXLEN && o.note) { const room = MAXLEN - build('', hint, rec).length - 9; out = build(room >= 20 ? clip(o.note, room) : '', hint, rec); }
  if (out.length > MAXLEN) out = build(o.note ? clip(o.note, 40) : '', '', rec);
  if (out.length > MAXLEN) out = build(o.note ? clip(o.note, 40) : '', '', '');
  return out.length > MAXLEN ? clip(out, MAXLEN) : out;
}
function smsState(res, noCell){
  res = res || {}; const sk = obj(res.skipped);
  if (noCell) return 'nocell';
  if (res.sent) return 'sent';
  if (res.already && res.pmTextOnly) return 'already';   /* PMTEXTONLY */
  if (Array.isArray(sk.held) && sk.held.length) return 'held';
  if (Array.isArray(sk.optout) && sk.optout.length) return 'optout';
  if (Array.isArray(sk.off) && sk.off.length) return 'off';
  if (Array.isArray(sk.rate) && sk.rate.length) return 'rate';
  if (res.off || res.held || res.paused) return 'paused';
  if (res.failed) return 'failed';
  return 'failed';
}
const SMS_SAY = { sent: 'text sent', held: 'text waits for 7:00 AM (staff quiet hours)', optout: 'their phone texted STOP — no text', off: 'their texts for assigned leads are off (their profile)', rate: 'texted them a minute ago — wait a moment to send again', paused: 'staff texts are switched off', failed: 'the text did not go (Twilio)', nocell: 'no cell number on file', already: 'already texted them this lead — one text per assignment' };

/* ── 📤 send ── d = { leadId, to (e-mail), note, lead: { the page's copy } }, who = { name, email, admin, office } */
async function send(d, who){
  d = obj(d); who = obj(who);
  if (!(who.admin || who.office)) return { ok: false, code: 403, error: 'Only the office or an admin sends leads to a PM.' };
  const A = SA(); await A.loadOwners();
  const id = s(d.leadId); if (!id) return { ok: false, code: 400, error: 'Which lead?' };
  const em = low(d.to); if (!em) return { ok: false, code: 400, error: 'Pick the PM or estimator first.' };
  let pp = {}; try { pp = await A._D.people(); } catch (e) {}
  const list = A.staffList(pp), x = list.find(y => y.email === em);
  if (!x) return { ok: false, code: 404, error: 'That person is not an active GrayCo staff member.' };
  const crmId = crmIdOf(id);
  let lead = null; try { lead = arr((await core().kvRead(['leads'])).leads).find(l => l && (s(l.id) === crmId || s(l.id) === id)) || null; } catch (e) {}
  lead = Object.assign({}, obj(d.lead), obj(lead)); if (!s(lead.id)) lead.id = crmId;
  const inboxId = inboxIdOf(lead, crmId);
  let item = null; if (inboxId) { try { item = await A._D.inboxLead(inboxId); } catch (e) { item = null; } }
  let m = Object.assign({}, obj(item), lead, { leadExtra: Object.assign({}, obj(obj(item).leadExtra), obj(lead.leadExtra)), contact: Object.assign({}, obj(obj(item).contact), obj(lead.contact)) });
  const isLsa = !!A._isLsaLead(m, m), code = A._lsaCode(inboxId || crmId), mark = lsaMark(m), lsaOpen = isLsa && !/^(good|bad|pm_good)$/.test(mark) && !s(m.lsaDisputedAt);
  /* LSASENDNOPH (owner 12/28): a Google lead goes with or without the caller's number; one typed here is saved on the lead first. Never to an
     estimator (owner 12/17: they get the commercial leads they are assigned, no Google LSA leads) or a superintendent */
  if (isLsa && !x.admin && !/^(pm|owner|admin)$/.test(x.role)) return { ok: false, code: 400, error: 'A Google lead goes to a PM or an admin. Pick one of them.' };
  if (low(who.email) !== em && !leadPhone(m)) { const nd = await require('./pmlsa.js').need(Object.assign({}, m, { id: inboxId || crmId, inboxId }), d.phone, { name: s(who.name), email: low(who.email) });
    if (!nd.ok) return { ok: false, code: 400, badPhone: true, error: nd.error };
    if (nd.added) m = Object.assign({}, m, { contact: Object.assign({}, obj(m.contact), { phone: nd.phone }) }); }
  const nm = leadName(m), ph = leadPhone(m), addr = leadAddr(m), note = clip(d.note, 300);
  const field = x.role === 'estimator' ? 'estimator' : 'pm';
  const byName = await byNameOf(who), byFirst = clip(s(byName).split(/\s+/)[0], 20), at = iso(), sid = newSid();
  let recUrl = '', lsaLink = '';
  if (isLsa) { try { const rl = A.lsaRecLink(m, m); recUrl = s(rl && rl.url); lsaLink = rl && rl.lsa ? recUrl : ''; } catch (e) {} if (!lsaLink) { const u = s(m.leadExtra.lsaLink || m.lsaLink); lsaLink = /^https:\/\//.test(u) ? u : 'https://ads.google.com/localservices/leads'; } }
  const rec = recUrl ? (recUrl === lsaLink ? ' ▶ Google LSA: ' : ' ▶ ') + recUrl : '';
  const prev = (await trail(crmId)).filter(e => e.kind === 'sent').slice(-1)[0] || null;

  /* the lead inbox item: theirs now (a person's action — a lead, not waiting) */
  let inboxOk = false, dup = null;
  if (item) { try { await A._D.kvCas('gc_lead_inbox', v => { const l = arr(v); const it = l.find(y => y && s(y.id) === inboxId); dup = null; if (!it) return undefined;
    /* LSASENDNOPH: a double tap (d.once, the one-tap names) is one send */
    if (d.once && low(obj(it.sentPm).toEmail) === em && low(it[field + 'Email']) === em && now() - ts(it.sentPm.at) < 90e3) { dup = Object.assign({}, it.sentPm); return undefined; }
    const was = {}; WAS.forEach(k => { was[k] = it[k] === undefined ? null : it[k]; });
    it[field] = x.name; it[field + 'Email'] = em; it.assignedBy = byName + ' (📤 Send to PM)'; it.assignedAt = at; it.assignConfirmed = true;
    it.sentPm = { sid, to: x.name, toEmail: em, by: byName, byEmail: low(who.email), at, note, field, was };
    try { it.pmAssign = Object.assign({ field }, require('./pmlsa.js').stamp({ name: x.name, email: em }, { name: byName, email: low(who.email) }, low(who.email) === em ? 'self' : who.admin ? 'admin' : 'office', at)); } catch (e) {}   /* PMTEXTONLY / PMLSA: who gave it (name + role) */
    if (!s(obj(it.lwMade).at)) it.lwMade = { at, by: byName, byEmail: low(who.email), was: 'sent to PM' };
    if (it.hold) it.hold = Object.assign({}, it.hold, { state: 'approved', name: x.name, email: em, doneAt: at, doneBy: byName + ' (📤 Send to PM)' });
    if (it.status === 'new') it.status = 'imported';
    try { require('./pmlsa.js').markNow(it); } catch (e) {}   /* LSASENDNOPH: no number — one that comes later is noticed */
    it.rev = (it.rev || 1) + 1; it.updatedAt = at; inboxOk = true; return l; }); } catch (e) {} }
  if (dup) return { ok: true, already: true, sid: s(dup.sid), leadId: crmId, inboxId, to: x.name, toEmail: em, role: field, noCell: false, sms: 'already', say: 'sent already', text: '', inbox: true, at: s(dup.at), atLabel: memphis(ts(dup.at)) };
  if (isLsa && inboxId) { try { await require('./lsaopen.js').closeFor(inboxId, 'sent to ' + x.name, byName); } catch (e) {} }   /* LSASENDNOPH: the 24-hour card and Marketing's to-do */

  /* the other "assigned" paths: told it was sent (no second text / "Assigned to you" for this lead and person) */
  try { await A._D.kvCas(A.SKEY, v => { const st = obj(v); st.lsaPmTx = Object.assign({}, obj(st.lsaPmTx)); [inboxId, crmId].filter(Boolean).forEach(k => { st.lsaPmTx[k] = { pm: em, at, via: 'sendpm' }; }); return st; }); } catch (e) {}
  try { await A._D.kvCas('gc_lead_inbox_alerts', v => { const st = obj(v); st.assigned = Object.assign({}, obj(st.assigned)); st.assigned[crmId + '|' + em] = at; st.asgText = Object.assign({}, obj(st.asgText)); st.asgText[crmId] = { e: em, at, texted: true, via: 'sendpm' }; return st; }); } catch (e) {}   /* ASGTEXT: its own text — not a second one */

  /* the text */
  const cell = await A.cellOf(em), noCell = !cell;
  const deep = d.deep ? deepOf(crmId) : '';   /* APPRPM2 */
  const text = textOf({ sid, isLsa, code, byFirst: low(who.email) === em ? '' : byFirst, nm, addr, ph, note, lsaOpen, rec, deep, scope: deep ? scopeOf(m) : '' });
  let res = null;
  /* PMTEXTONLY (owner 12/18): a PM / APM / estimator gets the ONE assignment text — "GrayCo: <first> assigned you a lead:
     <name> · <phone> · CRM: <CRM link>[ · LSA: <link>]" — once per assignment (sent again to the same person → nothing new) */
  let team = null; if (!noCell) { try { team = await A.teamAssignText({ email: em, name: x.name }, inboxId || crmId, Object.assign({}, m, { id: inboxId || crmId }), { byEmail: low(who.email), byName, manual: true }); } catch (e) { team = null; } }
  if (team) res = team.already ? Object.assign({}, team, { sent: 0 }) : team;
  else if (!noCell) {
    try { res = await A.notify({ type: 'assigned', text, body: () => text, link: site() + '/#leads', only: [em], mine: [em], thread: 'sendpm:' + crmId + ':' + em, leadId: inboxId || crmId, hold: true, sqOnly: true,
      lsa: { leadId: inboxId || crmId, code, name: nm, phone: ph, link: lsaLink, said: '', em: false, isLsa, fu: true, label: isLsa ? 'Google LSA lead' : 'lead', staffEmail: em, staffName: x.name, codeOnly: false, adminsOnly: false, done: '' } }); }
    catch (e) { res = { sent: 0, failed: 1, why: s(e && e.message) }; }
  }
  const sms = smsState(res, noCell);
  /* LEADWATCH: a Google LSA lead given to a PM starts the reply ladder (as every assignment does) */
  if (isLsa && inboxId && !noCell) { try { await A.escStart(inboxId, 'reply', { code, name: nm, phone: ph, link: lsaLink, pmName: x.name, item: { pm: x.name, pmEmail: em } }, { sent0: true, again: true }); } catch (e) {} }

  /* the e-mail: per their 🔔 notification settings (texted → no e-mail too) */
  let mail = null;
  try { const AA = BI().alertsApi(); if (AA && typeof AA.deliver === 'function') {
    const subject = clip((deep ? 'New lead to call: ' + nm + (ph ? ', ' + tidy(ph) : '') : 'Assigned to you: ' + nm) + (addr ? ' — ' + addr : ''), 200), link = site() + '/#sp=' + sid;
    const esc = v => s(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const html = '<p>' + esc(byName) + ' sent you this lead' + (isLsa ? ' (Google LSA ' + esc(code) + ')' : '') + ':</p><p><b>' + esc(nm) + '</b>' + (addr ? '<br>' + esc(addr) : '') + (ph ? '<br>📞 <a href="tel:' + ph + '">' + esc(tidy(ph)) + '</a>' : '') + '</p>'
      + (note ? '<p>Note: ' + esc(note) + '</p>' : '') + '<p><a href="' + esc(link) + '">Open the lead</a> — call them, set the appointment and put it in the CRM from there.</p>'
      + (deep ? '<p><a href="' + esc(deep) + '">The lead in the CRM</a> — the customer’s message, contact and every document, photo and plan link that came with it.</p>' : '');   /* APPRPM2 */
    const r = await AA.deliver({ subject, html, text: subject + '\n\n' + (note ? 'Note: ' + note + '\n' : '') + link + (deep ? '\nThe lead in the CRM (message, contact, documents): ' + deep : ''), push: { title: subject.slice(0, 100), body: clip(nm + (note ? ' — ' + note : ''), 170), tag: 'sendpm-' + sid, url: link } }, null, [em], sms === 'sent' || sms === 'held' ? [em] : [], { kind: 'assigned', assigned: [em], asgOk: !!(who.admin || who.office) && !/^(sent|held|already)$/.test(sms) });   /* PMTEXTONLY: an admin / office assignment that could not be texted (no cell, STOP…) → the e-mail (bid-alerts deliver) */
    mail = { sent: !!(r && r.ok && Array.isArray(r.to) && r.to.length && !r.why), why: s(r && r.why) };
  } } catch (e) { mail = { sent: false, why: s(e && e.message) }; }

  const ev = { kind: 'sent', sid, leadId: crmId, inboxId, name: nm, by: byName, byEmail: low(who.email), to: x.name, toEmail: em, role: field, note, sms, smsWhy: SMS_SAY[sms] || '', mail: mail && mail.sent ? 'sent' : '',
    isLsa, code: isLsa ? code : '', lsaOpen, recUrl, lsaLink, at, resend: !!prev, deep: deep || undefined, prevTo: prev ? s(prev.to) : '', prevToEmail: prev ? low(prev.toEmail) : '' };
  const saved = await addEvent(ev);
  return { ok: true, sid, leadId: crmId, inboxId, to: x.name, toEmail: em, role: field, noCell, noCellName: noCell ? x.name : undefined, sms, say: SMS_SAY[sms] || '', text: noCell ? '' : (team && team.text ? team.text : text),   /* PMTEXTONLY: the text that really went (the one assignment text) */
    mail, inbox: inboxOk, resend: !!prev, prevTo: ev.prevTo, event: ev, saved, at, atLabel: memphis(ts(at)) };
}

/* ── ↩ undo (LSASENDNOPH): "Send to <PM>" was the wrong person → off the lead, back as it was. d = { sid }. Ten minutes, an admin or the
   office, only while that send is still the last word on the lead. His text: still waiting for the morning → it does not go; gone → we say so. ── */
const WAS = ['pm', 'pmEmail', 'estimator', 'estimatorEmail', 'assignedBy', 'assignedAt', 'assignConfirmed', 'pmAssign', 'hold', 'lwMade', 'status'], UNDO_MS = 10 * 60e3;
async function undo(d, who){
  d = obj(d); who = obj(who); if (!(who.admin || who.office)) return { ok: false, code: 403, error: 'Only the office or an admin.' };
  const sid = s(d.sid), ev = sid ? (await events()).find(e => e.kind === 'sent' && s(e.sid) === sid) : null; if (!ev || !s(ev.inboxId)) return { ok: false, code: 404, error: 'Nothing to undo.' };
  if (now() - ts(ev.at) > UNDO_MS) return { ok: false, code: 409, error: 'Too late to undo. Pick another PM on the lead instead.' };
  const A = SA(), at = iso(), by = await byNameOf(who), em = low(ev.toEmail); let it = null;
  try { await A._D.kvCas('gc_lead_inbox', v => { const l = arr(v), x = l.find(y => s(y.id) === s(ev.inboxId)), sp = obj(x && x.sentPm), w = obj(sp.was); it = null; if (!x || s(sp.sid) !== sid || low(x[s(sp.field) + 'Email']) !== em) return undefined;
    WAS.forEach(k => { if (w[k] === null || w[k] === undefined) delete x[k]; else x[k] = w[k]; }); delete x.sentPm; x.rev = (x.rev || 1) + 1; x.updatedAt = at; it = Object.assign({}, x); return l; }); } catch (e) { it = null; }
  if (!it) return { ok: false, code: 409, error: 'The lead changed since. Look at it again.' };
  const tb = await A.takeBackText(em, s(ev.inboxId), it), had = /^(sent|held|already)$/.test(s(ev.sms)), textGone = had && tb.gone, first = s(ev.to).split(/\s+/)[0];
  try { await A._D.kvCas('gc_lead_inbox_alerts', v => { const st = obj(v); st.assigned = Object.assign({}, obj(st.assigned)); delete st.assigned[s(ev.leadId) + '|' + em]; st.asgText = Object.assign({}, obj(st.asgText)); delete st.asgText[s(ev.leadId)]; return st; }); } catch (e) {}
  try { await require('./lsaopen.js').reopen(s(ev.inboxId)); } catch (e) {}
  await addEvent({ kind: 'note', leadId: s(ev.leadId), inboxId: s(ev.inboxId), by, byEmail: low(who.email), at, notes: '↩ Taken back from ' + s(ev.to) + (textGone ? ' (his text had gone)' : '') });
  if (textGone) { try { await require('./stafftext.js').bell([em], { kind: 'lead', key: 'lsaback:' + sid, title: 'A Google lead sent to you was taken back', body: 'by ' + by, link: '#leads' }); } catch (e) {} }
  return { ok: true, sid, leadId: s(ev.leadId), inboxId: s(ev.inboxId), to: s(ev.to), textGone, back: { pm: s(it.pm), pmEmail: low(it.pmEmail), estimator: s(it.estimator), estimatorEmail: low(it.estimatorEmail) }, say: 'Taken back from ' + first + (textGone ? '. The text has already gone.' : had ? '. The text will not go.' : '.') };
}

/* ── the PM opened the link (#sp=<id>) ── */
async function opened(d, who){
  d = obj(d); who = obj(who); const sid = s(d.sid).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); if (!sid) return { ok: false, code: 400, error: 'Which link?' };
  const all = await events(), sent = all.find(e => e.kind === 'sent' && e.sid === sid);
  if (!sent) return { ok: false, code: 404, error: 'This link is not on file any more — open the lead from Leads.' };
  const me = low(who.email), mine = me === low(sent.toEmail);
  let first = false;
  if (mine && !all.some(e => e.kind === 'open' && e.sid === sid)) { first = await addEvent({ kind: 'open', sid, leadId: sent.leadId, inboxId: sent.inboxId, by: await byNameOf(who), byEmail: me, at: iso() }); }
  const latest = all.filter(e => e.kind === 'sent' && sameLead(e, sent.leadId)).slice(-1)[0] || sent;
  return { ok: true, sid, leadId: sent.leadId, inboxId: sent.inboxId, name: sent.name, mine, first, sentBy: sent.by, sentAt: sent.at, sentAtLabel: memphis(ts(sent.at)), to: sent.to, toEmail: sent.toEmail, note: sent.note,
    isLsa: !!sent.isLsa, code: sent.code, recUrl: sent.recUrl, lsaLink: sent.lsaLink, resentTo: latest.sid !== sid ? latest.to : '' };
}

/* ── what was done (the landing page / the lead page) → the trail. d = { leadId, sid, kind, outcome, notes, date, time, reason } ── */
async function log(d, who){
  d = obj(d); who = obj(who);
  const kind = s(d.kind); if (KINDS.indexOf(kind) < 1) return { ok: false, code: 400, error: 'call, appt, note, good, bad or made?' };
  const id = crmIdOf(d.leadId); if (!id) return { ok: false, code: 400, error: 'Which lead?' };
  const ev = { kind, leadId: id, inboxId: inboxIdOf({}, s(d.leadId) || id), by: await byNameOf(who), byEmail: low(who.email), at: iso() };
  const sid = s(d.sid).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); if (sid) ev.sid = sid;
  if (kind === 'call') { ev.outcome = OUTCOMES[s(d.outcome)] ? s(d.outcome) : 'reached'; }
  if (kind === 'appt') { if (!/^\d{4}-\d{2}-\d{2}$/.test(s(d.date))) return { ok: false, code: 400, error: 'Pick the day.' }; ev.date = s(d.date); ev.time = /^\d{2}:\d{2}$/.test(s(d.time)) ? s(d.time) : ''; ev.address = clip(d.address, 120); }
  if (s(d.notes)) ev.notes = clip(d.notes, 500);
  if (kind === 'bad' && s(d.reason)) ev.notes = clip(d.reason, 300);
  const ok = await addEvent(ev);
  let lsaCall = null; if (kind === 'call' || kind === 'appt') { try { lsaCall = await require('./lsacall.js').onTrail(ev); } catch (e) { lsaCall = null; } }   /* patch LSACALLRATE: an LSA lead called / booked → rate it in Google LSA */
  return lsaCall ? { ok, event: ev, lsaCall } : { ok, event: ev };
}

/* ── 🧭 the report (pure): events = the trail, leads = the CRM leads, nowMs, o = { days } ──
   one row per lead and person it was sent to (the first send to them); per person: sent, opened, called within 1 h / 24 h,
   appointments set, not touched after 24 h (still theirs, and no call / appointment / note / mark / contacted since). */
function reportOf(evs, leads, nowMs, o){
  o = o || {}; const days = +o.days > 0 ? +o.days : 30, since = nowMs - days * 864e5;
  evs = arr(evs).slice().sort((a, b) => ts(a.at) - ts(b.at));
  const LD = {}; arr(leads).forEach(l => { if (l && l.id) { LD[s(l.id)] = l; if (s(l.inboxId)) LD[crmIdOf(l.inboxId)] = LD[crmIdOf(l.inboxId)] || l; } });
  const byLead = {}; evs.forEach(e => { const k = crmIdOf(e.leadId); (byLead[k] = byLead[k] || []).push(e); });
  const seen = {}, rows = [];
  evs.filter(e => e.kind === 'sent' && ts(e.at) >= since).forEach(e => {
    const lid = crmIdOf(e.leadId), k = lid + '|' + low(e.toEmail); if (seen[k]) return; seen[k] = 1;
    const t0 = ts(e.at), all = byLead[lid] || [], after = all.filter(x => ts(x.at) >= t0), l = LD[lid] || null, me = low(e.toEmail);
    const mine = x => low(x.byEmail) === me;
    const lastSent = all.filter(x => x.kind === 'sent').slice(-1)[0], current = !lastSent || low(lastSent.toEmail) === me;
    const open = after.find(x => x.kind === 'open' && mine(x));
    const call = after.find(x => x.kind === 'call' && mine(x));
    const appt = after.find(x => x.kind === 'appt') || (l && s(l.apptDate) && ts(l.apptSetAt || l.updatedAt) >= t0 ? { date: s(l.apptDate), time: s(l.apptTime), at: s(l.apptSetAt) } : null);
    const ctd = l && ts(l.contactedAt) >= t0 ? ts(l.contactedAt) : 0;
    const touchedAt = Math.min.apply(null, after.filter(x => mine(x) && /^(call|appt|note|good|bad|made)$/.test(x.kind)).map(x => ts(x.at)).concat(ctd ? [ctd] : []).concat([Infinity]));
    const ct = call ? ts(call.at) - t0 : null, st = l ? stageOf(l) : '';
    rows.push({ leadId: lid, name: s(e.name) || (l ? leadName(l) : 'Lead'), to: s(e.to), toEmail: me, by: s(e.by), at: s(e.at), atLabel: memphis(t0), sms: s(e.sms), current,
      openedAt: open ? s(open.at) : '', firstCallAt: call ? s(call.at) : '', callOutcome: call ? s(call.outcome) : '', called1h: ct != null && ct <= 3600e3, called24h: ct != null && ct <= 864e5,
      appt: appt ? { date: s(appt.date), time: s(appt.time) } : null, stage: st, estimate: /^(Estimate Sent|Negotiating|Won)$/.test(st), won: st === 'Won', lost: st === 'Lost',
      untouched: current && touchedAt === Infinity && st !== 'Won' && st !== 'Lost' && nowMs - t0 > 864e5, link: '#leads&lead=' + encodeURIComponent(lid) });
  });
  const per = {};
  rows.forEach(r => { const p = per[r.toEmail] = per[r.toEmail] || { email: r.toEmail, name: r.to, sent: 0, opened: 0, called1h: 0, called24h: 0, appts: 0, estimates: 0, won: 0, lost: 0, untouched: 0, rows: [] };
    p.sent++; if (r.openedAt) p.opened++; if (r.called1h) p.called1h++; if (r.called24h) p.called24h++; if (r.appt) p.appts++; if (r.estimate) p.estimates++; if (r.won) p.won++; if (r.lost) p.lost++; if (r.untouched) p.untouched++; p.rows.push(r); });
  const pms = Object.keys(per).map(k => per[k]).sort((a, b) => b.untouched - a.untouched || b.sent - a.sent || (a.name < b.name ? -1 : 1));
  pms.forEach(p => { p.rows.sort((a, b) => (b.untouched - a.untouched) || ts(b.at) - ts(a.at)); });
  return { days, since: iso(since), pms, rows: rows.length, untouched: rows.filter(r => r.untouched).length };
}
async function report(days){
  let leads = []; try { leads = arr((await core().kvRead(['leads'])).leads); } catch (e) {}
  return reportOf(await events(), leads, now(), { days });
}
module.exports = { deepOf, TRAIL_KEY, KINDS, OUTCOMES, SMS_SAY, send, undo, UNDO_MS, opened, log, trail, events, people, report, reportOf, textOf, memphis, _newSid: newSid };
