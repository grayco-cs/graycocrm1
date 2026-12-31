// netlify/functions/cust-release.js — patch CUSTQUIET, the 7:00 AM release (netlify.toml: every 10 minutes).
//   Owner: "never post to portal or send texts anything after 7pm -7am". Everything a customer or a sub would have got
//   7 PM–7 AM Central was held (_lib/custquiet.js): texts and customer e-mails in the queue (gc_lead_inbox_kv
//   "gc_cust_quiet"), approvals as status "scheduled" (portal.js). The first run at / after 7:00 AM Central sends them,
//   oldest first, each exactly once (claimed before sending — a second run, or two at once, find nothing left), then the
//   portal's new-papers notices that waited. Inside the window (and on every run with nothing due) it does nothing.
//   A scheduled function cannot be called by its URL in production; an admin can run it from cust-quiet.js (op release).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function s(v){ return v == null ? '' : String(v).trim(); }
function core(){ return require('./portal.js')._core; }
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }

/* a released text's Job Messages line loses its "⏰ Scheduled 7:00 AM" label */
async function jobMsgReleased(item, how){
  if (item && item.meta && item.meta.vet) { try { await require('./_lib/leadvet.js').onReleased(item, item.sid); } catch (e) {} return; }   /* patch LEADVET: a lead's first text went out now */
  /* patch ESTPDF: a held estimate e-mail went out now — its version's sentAt is this moment (gc_kv gc_est_sent) */
  const esid = s(item && item.meta && item.meta.estSentId);
  if (esid) { try { await require('./_lib/estpdf.js').markSent(core(), esid, how); } catch (e) {} }
  const mid = s(item && item.meta && item.meta.jobMsgId); if (!mid) return;
  const at = new Date().toISOString();
  await core().kvListUpdate('gc_job_messages', function(l){
    const m = l.find(function(x){ return x && s(x.id) === mid; }); if (!m || !m.heldUntil) return null;
    m.authorName = s(m.authorName).replace(/ · ⏰ Scheduled [^·]*$/, '');   /* patch PHONETEXT: also "Scheduled 8:00 AM Eastern" */ delete m.heldUntil; m.releasedAt = at; if (how === 'override') m.sentNow = true;
    return { list: l, check: function(l2){ const z = l2.find(function(x){ return x && s(x.id) === mid; }); return !!(z && !z.heldUntil); } };
  });
}
/* patch CUST95: one turn = at most one held customer message (custquiet's slot) — a held text or an approved card, taking turns so neither waits
   behind the other. The 5-minute approvals run (appr-ping-scheduled.js) calls it too: up to 12 an hour, 96 a day, never together. */
async function customerTurn(out){
  const CQ = require('./_lib/custquiet.js'); CQ.setAfterSend(jobMsgReleased); CQ.setOnDrop(onDropped); CQ.setOnStopped(onStopped);
  const q = async function(){ try { out.queue = await CQ.release({}); } catch (e) { out.queue = { error: s(e && e.message || e) }; } };
  const a = async function(){ try { out.approvals = await core().releaseScheduled({}); } catch (e) { out.approvals = { error: s(e && e.message || e) }; } };
  try { await CQ.massSweep(); } catch (e) {}   /* patch NOMASS */
  if (Math.floor(Date.now() / 300000) % 2) { await a(); await q(); } else { await q(); await a(); }
  try { out.waited = await core().massSettle(); } catch (e) { out.waited = { error: s(e && e.message || e) }; }   /* patch SENTFAIL: invoices that waited on a ✋ card: gone or refused */
  return out;
}
/* patch CUST95: a waiting message that is not true any more was dropped — the job's 💬 says so; an appointment notice → the office calls */
async function onDropped(item, why){
  const m = (item && item.meta) || {}, pid = s(m.pid), appt = /^appt/.test(s(item && item.key)), at = new Date().toISOString();
  /* patch PERSONWALL: it only waited too long (one automatic message a day) and is still true → its words go on the job's portal page, no text, no e-mail, no push */
  let posted = false; if (/more than 3 days/.test(why) && item.auto && !appt) { try {
    if (pid && await require('./_lib/personwall.js').onJob(pid, s(item.to).split(/[,;]/).filter(s)) && !(await require('./_lib/pause.js').isPaused()) && !(await require('./_lib/custstale.js').why(item, Date.now()))) { const w = wordsOf(item); posted = !!(w && (await require('./_lib/custreach.js').postPortal(pid, w, 'waited', item.id, true)).ok); } } catch (e) { posted = false; }
    if (!posted) { try { await core().officeTodo('cust_missed_' + s(item.id), '📨 A customer message did not go: ' + (wordsOf(item).split('\n')[0].slice(0, 80) || 'see the job'), 'It waited more than 3 days (customers get one automatic message a day). Send it yourself if it is still needed. To: ' + s(item.to).slice(0, 120) + '.', { kind: 'cust_missed', pid: pid }); } catch (e) {} } }
  if (pid) { const id = 'CQDROP_' + s(item.id), has = function(l){ return l.some(function(x){ return x && s(x.id) === id; }); };
    try { await core().kvListUpdate('gc_job_messages', function(l){ return has(l) ? null : { list: l.concat([{ id: id, pid: pid, authorId: 'gc:custquiet', authorName: 'GrayCo (automatic)', text: 'An automatic customer message was not sent: ' + why + (posted ? ' — it is on their portal page instead' : '') + '.', at: at, source: 'custquiet', staffOnly: true, tags: [] }]), check: has }; }); } catch (e) {} }
  if (appt) { try { await core().officeTodo('appt_call_' + s(item.id), '📞 Call the customer — an appointment notice did not go', 'The automatic appointment notice was not sent: ' + why + '.', { kind: 'appt_notice', pid: pid }); } catch (e) {} }
}
/* patch PERSONWALL: automatic messages were stopped for more than a day → the old ones never go late; the office gets them as one list */
async function onStopped(l){
  const day = new Date().toISOString().slice(0, 10), rows = l.map(function(x){ return { at: x.heldAt, to: x.to, words: wordsOf(x) }; });
  await require('./_lib/mailguard.js').stoppedList(day, rows);
  for (const x of l) if (/^appt/.test(s(x.key))) await onDropped(x, x.error);   /* an appointment: its own "call the customer" */
}
/* the words of a waiting text / e-mail, as plain text without links */
function wordsOf(x){
  const p = (x && x.payload) || {}, html = require('./_lib/custquiet.js')._t.innerOf(p.html || '');
  const t = x && x.kind === 'sms' ? s(x.body) : s(p.subject) + '\n' + s(html ? html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<a\b[\s\S]*?<\/a>/gi, '').replace(/<(br|\/p|\/div|\/li|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : p.text);
  return t.replace(/https?:\/\/\S+/g, '').replace(/\s*(Reply STOP[^.\n]*\.?)/gi, '').replace(/[ \t]+/g, ' ').replace(/ *\n[\s]*/g, '\n').trim().slice(0, 900);
}
async function runRelease(opts){
  opts = opts || {};
  const CQ = require('./_lib/custquiet.js');
  CQ.setAfterSend(jobMsgReleased); CQ.setOnDrop(onDropped); CQ.setOnStopped(onStopped);
  const t = Date.now();
  /* patch NEWONLY: until January 8 who is known now is kept as marks; on January 8, 9 AM, before anything goes, everything from before is closed (one list for the office) */
  let start = null; try { const NC = require('./_lib/newcust.js'); start = NC.started(t) ? await NC.sweep() : await NC.remember(); } catch (e) { start = { error: s(e && e.message || e) }; try { console.log('[newonly] ' + start.error.slice(0, 160)); } catch (e2) {} }
  /* patch WELCOME: the customer welcome / appointment notices — new appointments, jobs in estimating / turned green, moved or
     cancelled appointments; what is due goes now, the rest waits for 7 AM / Monday 8 AM in its own list (_lib/welcome.js) */
  let welcome = null; try { welcome = await require('./_lib/welcome.js').tick({}); } catch (e) { welcome = { error: s(e && e.message || e) }; }
  if (CQ.postQuiet(t)) return { ok: true, quiet: true, releaseAt: new Date(CQ.nextRelease(t)).toISOString(), welcome };   /* patch CUST95: 7 AM–7 PM: subs + portal posts; customers inside it only 9 AM–5 PM (each release asks the one rule) */
  const AUTO = require('./_lib/automations.js');   /* patch AUTOPANEL: the 7 AM release (default ON — only what a person approved) */
  { const h = await AUTO.gate('cust_release'); if (h) return Object.assign({ ok: true }, h); }
  const out = { ok: true, welcome };
  if (start && start.stopped) out.beforeStart = start.stopped;
  await customerTurn(out);
  try { out.signup = await require('./_lib/memberhome.js').run({}); } catch (e) { out.signup = { error: s(e && e.message || e) }; }   /* patch SIGNUPHOME: the text with the portal link to who signed up, a few at a time, 9 AM–5 PM */
  if (CQ.quiet(t)) return out;
  /* patch SCHEDREVIEW: approved 🌧 weather-day notes for customers that waited for data-entry mode to end (only while their dates are still ahead) */
  try { out.wxNotes = await require('./_lib/schedreview.js').releaseHeld(); } catch (e) { out.wxNotes = { error: s(e && e.message || e) }; }
  if (out.queue && out.queue.notices) { try { out.notices = (await AUTO.gate('portal_docs_notice')) || await core().notifyAll({}); } catch (e) { out.notices = { error: s(e && e.message || e) }; } }
  return out;
}
exports.handler = async function(event){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = (event && event.queryStringParameters) || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo customer quiet-hours release' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  if (!s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  let report = {};
  try { report = await runRelease({}); } catch (e) { report = { ok: false, error: s(e && e.message || e) }; }
  try { if (!report.quiet) console.log('[cust-release]', JSON.stringify(report).slice(0, 600)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify(report) };
};
exports._t = { runRelease, jobMsgReleased, customerTurn, onDropped, onStopped };
