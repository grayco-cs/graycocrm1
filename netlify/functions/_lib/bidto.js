/* ============================================================================
   GrayCo — "SEND BID TO" (patch LEADHIDE, part 3).   netlify/functions/_lib/bidto.js

   Owner 12/10: "I want to make sure who we are sending to, whose e-mail it's to, is automatically the e-mail for the bid."
   Every bid / lead has ONE recipient per GC (🏢 Bidding to row), picked in this order (_lib/leadhide.js pickBidTo):
     1. an Owner / Admin's choice — kept server-side only (gc_lead_inbox_kv "gc_bid_recipients": { "<lead>|<gc>": { to, by, at } },
        no browser writes it; set through bid-inbox ?bidto=1 or the ✅ Approvals card "Bid recipient needed");
     2. the GC's bid e-mail from the invitation / bid form / ITB (the Lead Inbox item, server-side: submitWhere / bidEmail);
     3. the GC contact's e-mail (dueToEmail; a Bidding to row's contact e-mail).
   A non-admin's 📤 Send bid goes to exactly that address (send-email.js mode 'bid' refuses any other), and with none known the
   send waits: an ✅ Approvals card "Bid recipient needed — <job>" for the Owners / Admins (never a guess).
   I/O through _D (tests replace it). Tests: tools/tests/test_LEADHIDE.mjs.
   ========================================================================== */
'use strict';
const LH = require('./leadhide.js');
const KEY = 'gc_bid_recipients';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function env(k){ return s(process.env[k]); }
function sbUrl(){ return env('SUPABASE_URL').replace(/\/$/, ''); }
function sbKey(){ return env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'); }
function parse(v){ if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
async function sb(path, o){
  o = o || {};
  return fetch(sbUrl() + '/rest/v1/' + path, { method: o.method || 'GET', headers: Object.assign({ apikey: sbKey(), Authorization: 'Bearer ' + sbKey(), 'Content-Type': 'application/json' }, o.headers || {}), body: o.body });
}
async function readRow(table, key){
  const r = await sb(table + '?select=value,updated_at&key=eq.' + encodeURIComponent(key));
  if (!r.ok) { if (table === 'gc_lead_inbox_kv' && (r.status === 404 || r.status === 400)) return readRow('gc_kv', key); throw new Error('database read failed (' + r.status + ')'); }
  const rows = await r.json(); return rows && rows[0] ? { v: parse(rows[0].value), at: s(rows[0].updated_at), table } : { v: null, at: '', table };
}
const _D = {
  ready: () => !!(sbUrl() && sbKey()),
  kvGc: async key => (await readRow('gc_kv', key)).v,                      /* the CRM's rows: leads, gc_bid_bidders */
  kvSrv: async key => (await readRow('gc_lead_inbox_kv', key)).v,         /* server-only rows: gc_lead_inbox, gc_bid_recipients */
  kvSrvCas: async (key, fn) => {
    for (let i = 0; i < 5; i++) {
      const cur = await readRow('gc_lead_inbox_kv', key), next = fn(cur.v == null ? null : JSON.parse(JSON.stringify(cur.v)));
      if (next === undefined) return { ok: true, value: cur.v };
      const now = new Date().toISOString(), T = cur.table;
      const r = cur.at ? await sb(T + '?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: next, updated_at: now }) })
        : await sb(T, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ key, value: next, updated_at: now }) });
      if (r.ok) { const rows = await r.json().catch(() => []); if (Array.isArray(rows) && rows.length) return { ok: true, value: next }; }
    }
    return { ok: false };
  },
  queueApproval: async o => require('../portal.js')._core.queueApproval(o),
  now: () => Date.now()
};

function leadsOf(v){ v = parse(v); return Array.isArray(v) ? v : []; }
/* everything the rule needs for one lead (+ one GC row) */
async function ctx(leadId, gcId){
  leadId = s(leadId); gcId = s(gcId);
  const [leads, bidders, set, inbox] = await Promise.all([_D.kvGc('leads').catch(() => null), _D.kvGc('gc_bid_bidders').catch(() => null), _D.kvSrv(KEY).catch(() => null), _D.kvSrv('gc_lead_inbox').catch(() => null)]);
  let lead = leadsOf(leads).find(l => l && s(l.id) === leadId) || null;
  if (!lead) {   /* a split-up list (leads__chunkN + leads__manifest) */
    try { const m = obj(parse(await _D.kvGc('leads__manifest'))); for (let i = 0; i < Math.min(+m.count || 0, 40) && !lead; i++) lead = leadsOf(await _D.kvGc('leads__chunk' + i)).find(l => l && s(l.id) === leadId) || null; } catch (e) {}
  }
  const bm = obj(parse(bidders)), rec = obj(bm['lead:' + leadId] || bm['est:' + leadId]);
  const rows = arr(rec.list);
  const row = gcId ? rows.find(b => b && s(b.id) === gcId) || null : rows[0] || null;
  const inboxId = s(lead && lead.inboxId) || (/^LI-/.test(leadId) ? leadId : '');
  const item = inboxId ? arr(parse(inbox)).find(x => x && s(x.id) === inboxId) || null : null;
  return { lead, row, rows, item, set: obj(parse(set)), leadId, gcId: gcId || s(row && row.id) };
}
async function recipient(leadId, gcId){
  const c = await ctx(leadId, gcId);
  const p = LH.pickBidTo({ lead: c.lead || { id: c.leadId }, item: c.item, row: c.row, set: c.set, leadId: c.leadId, gcId: c.gcId, trustRow: false });
  const ro = LH.roomOnly(c.lead || {}, c.item);
  return Object.assign({ leadId: c.leadId, gcId: c.gcId, gc: s(c.row && c.row.company) || s(c.lead && (c.lead.dueToCompany || c.lead.gc)), job: s(c.lead && (c.lead.name || c.lead.title)), found: !!c.lead,
    due: s(c.lead && (c.lead.bidDue || c.lead.bidDueDate)) || s(c.item && c.item.bidDue), roomOnly: ro.on, roomWhy: ro.why, roomManual: ro.manual, room: ro.room, roomLink: ro.link }, p);
}
/* an Owner / Admin sets (or clears) the address */
async function setRecipient(leadId, gcId, to, by){
  leadId = s(leadId).slice(0, 120); gcId = s(gcId).slice(0, 40) || '*'; to = low(to);
  if (!leadId) return { ok: false, error: 'Which lead?' };
  if (to && !LH.EMAIL_RE.test(to)) return { ok: false, error: 'That is not an e-mail address.' };
  const r = await _D.kvSrvCas(KEY, v => { const m = obj(v); const k = leadId + '|' + gcId; if (!to) { if (!m[k]) return undefined; delete m[k]; return m; } m[k] = { to, by: s(by).slice(0, 120), at: new Date(_D.now()).toISOString() }; return m; });
  return r.ok ? { ok: true, to, leadId, gcId } : { ok: false, error: 'Could not save it — try again.' };
}
/* no address known: one ✅ Approvals card for the Owners / Admins (the same card again is not added twice) */
async function needCard(leadId, gcId, info, who){
  info = info || {};
  const job = s(info.job) || 'a bid', gc = s(info.gc);
  const id = 'appr_bidto_' + s(leadId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + (s(gcId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x');
  const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const html = '<p><b>' + esc(s(who && (who.name || who.email)) || 'Someone') + '</b> wants to send the bid for <b>' + esc(job) + '</b>' + (gc ? ' to <b>' + esc(gc) + '</b>' : '') + ', but the CRM has no bid e-mail for it (none on the invitation / bid form, no contact e-mail).</p>'
    + '<p>Put the GC’s bid e-mail in <b>To</b> and approve: it becomes this bid’s <b>Send bid to</b> address. Nothing is e-mailed from this card.</p>';
  const ok = await _D.queueApproval({ id, kind: 'bid_recipient', title: 'Bid recipient needed — ' + job + (gc ? ' (' + gc + ')' : ''), pid: '', jobName: job, pm: null, to: '', subject: 'Send bid to: ' + job,
    html, attachments: [], priority: 'high', officeOk: true, meta: { leadId: s(leadId), gcId: s(gcId), gc, by: low(who && who.email) } });
  return { ok: !!ok, id };
}
/* send-email.js mode 'bid': may this person send to this address? → { ok } | { ok: false, code, error, need?, to? } */
async function checkSend(body, who, admin){
  const leadId = s(body && body.pid), gcId = s(body && body.gcId);
  const to = low(Array.isArray(body && body.to) ? body.to[0] : s(body && body.to).split(/[,;]/)[0]);
  if (admin) return { ok: true, admin: true };
  if (!leadId) return { ok: false, code: 409, error: 'This bid is not on a lead yet — the CRM cannot tell who it goes to. Ask an admin.' };
  if (!_D.ready()) return { ok: false, code: 503, error: 'The CRM cannot check the bid e-mail just now (database not set up) — try again or ask an admin.' };
  let r; try { r = await recipient(leadId, gcId); } catch (e) { return { ok: false, code: 503, error: 'The CRM cannot check the bid e-mail just now — try again.' }; }
  if (r.roomOnly) return { ok: false, code: 409, roomOnly: true, error: 'GrayCo office submits this bid on the plan room — tap "Ready to submit" when the estimate is done. Nothing was e-mailed.' };
  if (!r.to) {
    let card = { ok: false }; try { card = await needCard(leadId, gcId, { job: r.job, gc: r.gc }, who); } catch (e) {}
    return { ok: false, code: 409, need: true, card: card.ok ? card.id : '', error: 'No bid e-mail is known for ' + (r.gc || 'this GC') + ' — an admin has been asked (✅ Approvals: "Bid recipient needed — ' + (r.job || 'this bid') + '"). The bid waits; nothing was sent.' };
  }
  if (to !== r.to) return { ok: false, code: 403, to: r.to, error: 'This bid goes to ' + r.to + ' (the bid e-mail on file). Only an Owner / Admin can change who it goes to.' };
  return { ok: true, to: r.to, from: r.from };
}
/* ── owner 12/10 (2): "For the jobs with plan rooms if they require no email and only entering on the plan room then flag that to
   admin or office". The PM / estimator taps "Ready to submit" → ONE ✅ Approvals card for the Owners / Admins and the office
   (officeOk): "Submit bid on <plan room> — <job>, due <date>" with the plan-room link, the estimate PDF and the amount. They mark it
   "Submitted ✓" (a confirmation # if there is one) → kept in gc_bid_submitted (server-only) + the CRM moves the lead on.
   Due within 24 h and still waiting → the card turns urgent and the admins / the office get ONE text / push (the 5-minute
   approvals run, appr-ping-scheduled.js). ── */
const SUB_KEY = 'gc_bid_submitted';
function cardId(leadId, gcId){ return 'appr_bidsub_' + s(leadId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + (s(gcId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x'); }
function dueTxt(d){ d = s(d); if (!d) return 'no due date'; const t = Date.parse(d.length === 10 ? d + 'T12:00:00' : d); return isFinite(t) ? new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: d.length === 10 ? undefined : 'numeric', minute: d.length === 10 ? undefined : '2-digit' }) : d; }
function dueMs(d){ d = s(d); if (!d) return NaN; return Date.parse(d.length === 10 ? d + 'T17:00:00-06:00' : d); }
function money(n){ n = +n; return isFinite(n) && n > 0 ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : ''; }
async function readyCard(leadId, gcId, o, who){
  o = o || {};
  const r = await recipient(leadId, gcId);
  if (!r.found) return { ok: false, code: 404, error: 'That lead was not found.' };
  if (!r.roomOnly) return { ok: false, code: 409, error: 'This bid is sent by e-mail (📤 Send bid) — it is not a plan-room-only bid.' };
  const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const amt = money(o.amount), job = r.job || 'a bid', id = cardId(leadId, gcId);
  const html = '<p><b>' + esc(s(who && (who.name || who.email)) || 'The estimator') + '</b> finished the estimate — the bid is <b>ready to submit on ' + esc(r.room) + '</b> (this bid is not e-mailed: ' + esc(r.roomWhy) + ').</p>'
    + '<p>Job: <b>' + esc(job) + '</b>' + (r.gc ? ' · GC: <b>' + esc(r.gc) + '</b>' : '') + '<br>Due: <b>' + esc(dueTxt(r.due)) + '</b>' + (amt ? '<br>Amount: <b>' + esc(amt) + '</b>' : '') + (s(o.estName) ? '<br>Estimate: ' + esc(o.estName) : '') + '</p>'
    + (r.roomLink ? '<p>Plan room: <a href="' + esc(r.roomLink) + '">' + esc(r.room) + ' — open the project</a></p>' : '<p>Plan room: ' + esc(r.room) + ' (no link on the lead)</p>')
    + '<p>Submit it there, then tap <b>Submitted ✓</b> (add the confirmation # if the plan room gives one). Nothing is e-mailed from this card.</p>';
  const pdf = obj(o.pdf), att = s(pdf.content) && s(pdf.content).length < 6e6 ? [{ filename: s(pdf.filename).slice(0, 120) || 'GrayCo Bid.pdf', content: s(pdf.content) }] : [];
  const ok = await _D.queueApproval({ id, kind: 'bid_portal_submit', title: 'Submit bid on ' + r.room + ' — ' + job + ', due ' + dueTxt(r.due), pid: '', jobName: job, pm: null, to: '', subject: 'Submit bid on ' + r.room + ' — ' + job,
    html, attachments: att, priority: 'high', officeOk: true, meta: { leadId: s(leadId), gcId: s(gcId), gc: r.gc, room: r.room, roomLink: r.roomLink, due: r.due, amount: +o.amount || 0, estId: s(o.estId), by: low(who && who.email), byName: s(who && who.name) } });
  return { ok: !!ok, id, due: r.due };
}
async function submitted(leadId, gcId, info){
  info = info || {};
  const k = s(leadId) + '|' + (s(gcId) || '*');
  const r = await _D.kvSrvCas(SUB_KEY, v => { const m = obj(v); m[k] = { at: new Date(_D.now()).toISOString(), by: s(info.by).slice(0, 120), email: low(info.email), confirmation: s(info.confirmation).slice(0, 120), room: s(info.room).slice(0, 120), card: s(info.card) }; return m; });
  return r.ok ? { ok: true, key: k } : { ok: false, error: 'Could not save it — try again.' };
}
/* the 5-minute approvals run: a plan-room bid due within 24 h and still waiting → urgent, ONE text / push to the admins + the office */
async function escalateRoom(o){
  o = o || {}; const now = _D.now(), core = o.core || require('../portal.js')._core, hit = [];
  const r = await core.kvListUpdate(core.AQ_KEY, function(l){
    let ch = false;
    l.forEach(x => { if (!x || x.kind !== 'bid_portal_submit' || x.status !== 'waiting' || x.escalatedDueAt) return;
      const d = dueMs(x.meta && x.meta.due); if (!isFinite(d) || d - now > 24 * 3600e3) return;
      x.escalatedDueAt = new Date(now).toISOString(); x.priority = 'urgent'; x.urgency = 'urgent'; if (!/^⚠️/.test(s(x.title))) x.title = '⚠️ DUE ' + (d < now ? 'PASSED' : 'WITHIN 24 H') + ' — ' + s(x.title);
      hit.push({ id: x.id, title: x.title }); ch = true; });
    return ch ? { list: l, check: function(a){ return hit.every(h => a.some(y => y && y.id === h.id && y.escalatedDueAt)); } } : null; });
  if (!hit.length) return { ok: true, escalated: 0 };
  let told = 0;
  try { const to = await (o.staff || _D.srcStaff)(); const SA = o.sms || require('./smsalert.js');
    for (const h of hit) { const text = 'GrayCo: ' + h.title + ' — not submitted yet. ✅ Approvals: ' + (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/#approvals';
      try { await SA.notify({ type: 'approval', text, body: () => text, only: to, mine: to, thread: 'bidsub:' + h.id }); told++; } catch (e) {} } } catch (e) {}
  return { ok: r.ok, escalated: hit.length, told };
}
_D.srcStaff = async () => { const r = await sb('gc_staff?select=email,role,active,profile'); const rows = r.ok ? await r.json() : []; return arr(rows).filter(x => x && x.active !== false && LH.isSrcAdmin(Object.assign({ ok: true }, x))).map(x => low(x.email)).filter(Boolean); };
module.exports = { KEY, SUB_KEY, recipient, setRecipient, needCard, checkSend, ctx, readyCard, submitted, escalateRoom, cardId, _D };
