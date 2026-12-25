/* ── The automations' customer e-mails / texts → the ONE approvals list (patch AUT2) ──────────────────────
   portal.js { action:'approval', op:'queue', kind, projectId, ref?, subject, html, channel?, title? } for these kinds
   (the CRM's automations ask; nothing here sends without approval, except the appointment rule below):
     welcome          👋 welcome / portal link / what happens next (job signed)          job switch: welcome
     next_steps       🗓 "what happens next" (materials ordered / scheduled)               job switch: scheduleUpdates
     appt_confirm     📅 appointment confirmation (made or moved)                         job switch: scheduleUpdates
     appt_reminder    ⏰ the day-before reminder                                            job switch: scheduleUpdates
     closeout         🏁 Certificate of Completion / warranty in your portal               job switch: warrantyCert
     checkup          🔧 one-year checkup                                                   job switch: yearlyCheckup
     contract         ✍️ contract for signature (PM, then an admin: money / legal)          job switch: contractSign
     progress_update  📸 the weekly progress update                                         job switch: progressPosts
     document         📄 a paper from the document library (patch DOCLIB; ref = template id)  no job switch
   The recipient is always the job's own customer e-mail (or phone for a text) — never one the page sends.
   One item per (kind, job, ref): asking again is harmless.
   APPOINTMENTS ("the PM approves the first; later ones go with the approved wording", as final-invoice reminders):
   once a person approved and sent an appointment message on a job, or the job's switch apptAuto is on, later
   appointment messages on that job go out at once — recorded on the list as sent, "auto". */
'use strict';
const KINDS = {
  welcome: { key: 'welcome', title: '👋 Welcome e-mail' },
  next_steps: { key: 'scheduleUpdates', title: '🗓 What happens next' },
  appt_confirm: { key: 'scheduleUpdates', title: '📅 Appointment confirmation', appt: true },
  appt_reminder: { key: 'scheduleUpdates', title: '⏰ Appointment reminder', appt: true },
  closeout: { key: 'warrantyCert', title: '🏁 Closeout papers' },
  checkup: { key: 'yearlyCheckup', title: '🔧 One-year checkup' },
  contract: { key: 'contractSign', title: '✍️ Contract for signature' },
  progress_update: { key: 'progressPosts', title: '📸 Progress update' },
  document: { key: 'docSend', title: '📄 Document' }   /* patch DOCLIB: a paper from 📚 the document library, sent from a job */
};
function s(v){ return v == null ? '' : String(v).trim(); }
function clip(v, n){ return s(v).slice(0, n); }
function handles(kind){ return Object.prototype.hasOwnProperty.call(KINDS, s(kind)); }
const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;
function switchOff(p, key, data){
  try { const ja = require('./job-auto.js'); if (ja && typeof ja.allows === 'function') return ja.allows(p, key, ja.parseAdmin(data && data.jobAutoDefaults)) === false; } catch (e) {}   /* patch JA: + the Admin defaults */   /* patch JA, when present */
  return !!(p && p.auto && p.auto[key] === false);
}
function commercialJob(p, data){
  const t = [p.type, p.jobType, p.category, p.projectType, p.kind, p.segment].map(s).join(' ');
  if (p.isCommercial === true || p.commercial === true) return true;
  if (/commercial|government|municipal|public|school|church|office build|retail|warehouse|tenant|industrial|hotel|restaurant|apartment|multi-?family/i.test(t)) return true;
  try { const cs = (data && (Array.isArray(data.customers) ? data.customers : [])) || []; const c = cs.find(function(x){ return x && (s(x.id) === s(p.customerId) || (s(x.name) && s(x.name) === s(p.client))); }); if (c && /^(gc|general contractor|commercial|business|government)$/i.test(s(c.type))) return true; } catch (e) {}
  return false;
}
function personTurnedOn(p, key){ return !!((p.auto && p.auto[key] === true) || (p.autoX && p.autoX.apptAuto === true) || (p.auto && p.auto.apptAuto === true)); }
async function queue(body, who, I){
  const kind = s(body.kind), K = KINDS[kind];
  const pid = s(body.projectId);
  const data = await I.crmData(true); const p = pid && I.findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
  if (switchOff(p, K.key, data)) return { status: 200, out: { ok: false, off: K.key, error: 'Turned off for this job.' } };
  const sms = s(body.channel) === 'sms';
  /* EPAHUD: a lead / asbestos paper for the occupants (tenants) goes to the occupant contact saved on the job (🏛 EPA / HUD facts) —
     still never an address the page sends */
  const occ = kind === 'document' && s(body.recipient) === 'occupant';
  const to = occ ? (sms ? s(p.occupantPhone) : s(p.occupantEmail)) : sms ? s(p.clientPhone || p.phone) : s(p.clientEmail || p.customerEmail || p.email);
  if (occ && !to) return { status: 200, out: { ok: false, noEmail: true, error: sms ? 'No occupant phone on this job (🏛 EPA / HUD facts).' : 'No occupant e-mail on this job (🏛 EPA / HUD facts).' } };
  if (sms ? !/^\+?[0-9 ()-]{7,20}$/.test(to) : !EMAIL_RE.test(to)) return { status: 200, out: { ok: false, noEmail: true, error: sms ? 'No customer phone on this job.' : 'No customer e-mail on this job.' } };
  const ref = clip(body.ref, 80).replace(/[^A-Za-z0-9_.:-]/g, '');
  const qid = 'appr_' + kind + '_' + pid + (ref ? '_' + ref : '') + (occ ? '_occ' : '') + (kind === 'document' && sms ? '_sms' : '');   /* EPAHUD: the occupant copy and the text are their own items */
  const html = String(body.html || '').slice(0, 100000);
  if (!s(html) || !s(body.subject)) return { status: 400, out: { ok: false, error: 'A subject and a message are needed.' } };
  const pm = I.pmOf(data, p);
  let title = clip(body.title, 120) || (K.title + ' — ' + clip(p.name, 80));
  /* patch APPTCONF: no automatic appointment mail on a commercial job unless a person turned it on; one confirmation per job, day and recipient */
  const day = (ref.match(/_(\d{8})/) || [])[1] || '';
  if (K.appt && commercialJob(p, data) && !personTurnedOn(p, K.key)) return { status: 200, out: { ok: false, off: 'commercial', error: 'Commercial job: appointment e-mails are off unless someone turns them on for this job.' } };
  if (kind === 'appt_confirm' && day) {
    const cur0 = await I.kvListRead(I.AQ_KEY);
    const twin = cur0 && cur0.list.find(function(x){ return x && x.kind === 'appt_confirm' && s(x.jobId) === pid && s((x.meta || {}).day || ((s(x.id).match(/_(\d{8})/) || [])[1])) === day && s(x.to).toLowerCase() === to.toLowerCase() && /^(waiting|sending|sent|recorded)$/.test(s(x.status)) && s(x.id) !== qid; });
    if (twin) {
      const whatNew = (s(body.title).match(/Confirm (.+?) — /) || [])[1] || '';
      if (twin.status === 'waiting' && whatNew) {
        await I.kvListUpdate(I.AQ_KEY, function(l){ const x = l.find(function(y){ return s(y.id) === s(twin.id); }); if (!x || x.status !== 'waiting') return null;
          const items = Array.isArray((x.meta || {}).items) ? x.meta.items.slice() : [((s(x.title).match(/Confirm (.+?) — /) || [])[1] || '')].filter(Boolean);
          if (items.indexOf(whatNew) >= 0) return null;
          items.push(whatNew); x.meta = Object.assign({}, x.meta || {}, { items: items, day: day });
          x.title = clip(s(x.title).replace(/Confirm (.+?) — /, 'Confirm ' + items.join(' + ') + ' — '), 120);
          x.html = String(x.html || '').replace(/(<p>Your project manager:)/, '<p>The same day: <b>' + whatNew.replace(/[<>&]/g, '') + '</b>.</p>$1');
          x.updatedAt = new Date().toISOString();
          return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === s(twin.id); }); return !!(z && z.updatedAt === x.updatedAt); }, result: x }; });
      }
      return { status: 200, out: { ok: true, id: s(twin.id), queued: false, merged: true } };
    }
  }
  /* appointment rule: auto after the first approved one (or the job's apptAuto switch) */
  let auto = false;
  if (K.appt) {
    if ((p.autoX && p.autoX.apptAuto === true) || (p.auto && p.auto.apptAuto === true)) auto = 'job switch';   /* p.autoX: switches patch JA does not own */
    else {
      const cur = await I.kvListRead(I.AQ_KEY);
      const prior = cur && cur.list.find(function(x){ return x && KINDS[x.kind] && KINDS[x.kind].appt && s(x.jobId) === pid && x.status === 'sent' && (x.approvals || []).some(function(a){ return a && !a.auto; }); });
      if (prior) auto = 'first one approved by ' + s(((prior.approvals || []).filter(function(a){ return !a.auto; }).slice(-1)[0] || {}).by);
    }
  }
  /* patch SCHEDREVIEW (owner 12/13, decision 7 — this customer message kind approved explicitly): the server's appointment confirmations /
     4 PM day-before reminders (_lib/srvjobs.js, switch appt_confirmations: OFF; GOLIVESCOPE 12/16: the go-live leaves it OFF) go by themselves — still
     held in the customer quiet hours (scheduled for 7 AM below), never in data-entry mode (pause.js), never on a commercial job unless turned on */
  if (K.appt && body.autoAppt === true && who && who.server === true) auto = 'appointment confirmations — automatic (owner approved 12/13)';
  /* patch GOLIVE2 JANUARY (owner 12/4): in January nothing goes by itself — the appointment message waits on ✅ Approvals like the
     rest, and carries the appointment time as its deadline (not approved by then → expired, never sent late). Without a time
     (only the day) the deadline is 12:00 AM that day. */
  let GLq = null; try { GLq = require('./golive.js'); await GLq.loadCutoff(); } catch (e) { GLq = null; }
  if (auto && GLq && GLq.inJanuary() && !(body.autoAppt === true && who && who.server === true)) auto = false;   /* patch SCHEDREVIEW: the owner's 12/13 decision ("then automatic") is newer than the January rule for this one kind */
  let expiresAt;
  if (K.appt && GLq) {
    const ap = s(body.apptAt).split(/\s+/), d0 = /^\d{4}-\d{2}-\d{2}$/.test(ap[0]) ? ap[0] : (day ? day.slice(0, 4) + '-' + day.slice(4, 6) + '-' + day.slice(6, 8) : '');
    const ms = d0 ? GLq.centralAt(d0, ap.slice(1).join(' ')) : NaN;
    if (isFinite(ms)) expiresAt = new Date(ms).toISOString();
  }
  const byHand = (kind === 'document' || body.manual === true) && who && !who.server && (who.email || who.name);   /* owner 12/17: a person's Send (📤 Send…, 📚 library, estimate Send) IS the approval */
  const ok = await I.queueApproval({ clickBy: byHand ? { name: s(who.name), email: s(who.email) } : undefined, id: qid, kind: kind, title: title, pid: pid, jobName: p.name, pm: pm, to: to, channel: sms ? 'sms' : 'email',
    subject: clip(body.subject, 200), html: html, attachments: [], meta: { by: who.email, ref: ref, auto: !!auto, day: day || undefined, sourceAt: clip(body.sourceAt, 40) || undefined, expiresAt: expiresAt, expireWhy: expiresAt ? 'the appointment time passed' : undefined } });   /* patch GOLIVE2: the record's own date (a schedule item made / moved) — portal.js aqSend never sends one dated before the go-live cutoff */
  if (!ok) return { status: 502, out: { ok: false, error: 'Could not add it to the approvals list.' } };
  if (!auto) { let oc = {}; if (byHand && I.aqOutcome) { try { oc = await I.aqOutcome(qid); } catch (e) { oc = {}; } }   /* owner 12/17: say what really happened */
    return { status: 200, out: Object.assign({ ok: true, id: qid, queued: true, to: s(p.client) }, oc) }; }
  /* send it now, recorded on the list like an approval */
  const now = new Date().toISOString(), claim = 'auto' + Date.now().toString(36);
  /* patch CUSTQUIET: 7 PM–7 AM Central the automatic approval is recorded and the item is SCHEDULED for 7:00 AM (cust-release.js) */
  const CQ = require('./custquiet.js'), nowMs = Date.parse(now), cqHold = !CQ.off();   /* patch CUST95: an automatic customer message always takes its turn (cust-release: 9 AM–5 PM, some minutes apart, the one daily limit) */
  let seen; try { seen = require('./heldcheck.js').snap({ kind: kind, jobId: pid, meta: { ref: ref } }, data); } catch (e) { seen = undefined; }   /* HELDCHECK: what it was about when it was approved */
  const r = await I.kvListUpdate(I.AQ_KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === qid; }); if (!x || x.status !== 'waiting') return null;
    x.seen = seen;
    if (cqHold) { x.status = 'scheduled'; x.autoApproved = { at: now, note: 'automatic' }; x.releaseAt = CQ.quiet(nowMs) ? new Date(CQ.nextRelease(nowMs)).toISOString() : now; x.scheduledAt = now; x.scheduledBy = 'Automatic'; } else x.status = 'sending';
    x.claim = claim; x.updatedAt = now;
    x.approvals = (x.approvals || []).concat([{ step: x.step, by: 'Automatic (' + auto + ')', email: '', role: 'auto', at: now, auto: true }]);
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === qid; }); return !!(z && z.claim === claim); }, result: x };
  });
  if (!r || !r.ok || !r.result) return { status: 200, out: { ok: true, id: qid, queued: true } };   /* already handled: leave it */
  if (cqHold) return { status: 200, out: { ok: true, id: qid, queued: true, sent: false, scheduled: true, releaseAt: r.result.releaseAt, say: CQ.SAY, auto: auto } };   /* patch CUSTQUIET */
  const sent = I.aqSendHold ? await I.aqSendHold(r.result, now) : await I.aqSend(r.result, now);   /* patch WELCOMEAPPR item 4: skipped by data-entry mode → held, never "sent" */
  await I.kvListUpdate(I.AQ_KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === qid; }); if (!x || x.claim !== claim) return null;
    if (sent.pauseHeld && I.pauseHoldOn) { I.pauseHoldOn(x, { by: 'Automatic (' + auto + ')', email: '', role: 'auto', at: new Date().toISOString(), auto: true }, new Date().toISOString(), sent.seen); return { list: l, check: function(){ return true; } }; }
    if (sent.ok) { x.status = 'sent'; x.sentAt = new Date().toISOString(); x.sentBy = 'Automatic'; x.went = s(sent.went); x.lastError = ''; }
    else { x.status = 'waiting'; x.lastError = sent.error; x.approvals = (x.approvals || []).filter(function(a){ return !a.auto; }); }
    x.updatedAt = new Date().toISOString();
    return { list: l, check: function(){ return true; } };
  });
  if (sent.pauseHeld) return { status: 200, out: { ok: true, id: qid, queued: true, sent: false, held: true, pauseHeld: true, auto: auto } };   /* WELCOMEAPPR item 4 */
  return { status: 200, out: { ok: true, id: qid, queued: !sent.ok, sent: !!sent.ok, auto: auto, error: sent.ok ? '' : sent.error } };
}
module.exports = { KINDS: KINDS, handles: handles, queue: queue };
