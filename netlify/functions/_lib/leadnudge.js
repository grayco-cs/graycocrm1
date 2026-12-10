/* ============================================================================
   GrayCo — 🔔 NUDGE THE PERSON ON A LEAD AT RISK (patch LEADNUDGE).   netlify/functions/_lib/leadnudge.js

   Owner 12/10 (on the "🚨 Leads at risk" card): "be able to push the notification or switch PMs/estimators on the job etc".

   🔔 Nudge (an Owner / admin or the office — by role, never a name; bid-inbox.js ?lwnudge=1) sends the person on the lead — its PM, else
   its estimator, else its APM (the person the card names) — ONE reminder through the staff notification routing (_lib/route.js kind
   "lead_nudge", ⚙ 🔔 Who gets alerts):
     • a 🔔 For you notice in the CRM, EVERY time (a 💬 Job Messages post naming them — the same post _lib/jobassign.js makes);
     • a phone push (_lib/staffpush.js): in the staff quiet hours (_lib/staffquiet.js — employees 6 PM–7 AM, Owners 9 PM–7 AM, the
       Saturday / Sunday rule) it is HELD for the 7 AM bundle, as every staff push is; an away person's goes to their cover (away.js);
     • a text to their cell ONLY in work hours, per their own 📱 text switch (the jobassign.js text: off / no cell / STOP → none);
       outside work hours there is no text and nothing is queued — the 🔔 notice (and the morning push) are enough.
   "In the CRM only" = the 🔔 notice, no push, no text. Never e-mail. Never the customer: only active GrayCo staff (smsalert staffList).
   At most ONE nudge per lead per hour (gc_kv "gc_lead_nudge_state" = { last: { <lead id>: at } } — and the lead's own lwNudge.at).
   Nobody on the lead → no nudge (the card shows 🔁 Assign instead: per LEADSADM every lead goes through the admins, who are the ones
   looking at the card). Who nudged and when is kept on the lead by the CRM page (lwNudge + lwNudgeLog, never purged).
   Tests: tools/tests/test_LEADNUDGE_fn.mjs (swaps _D).
   ========================================================================== */
'use strict';
const KEY = 'gc_lead_nudge_state', HOUR = 3600e3, KEEP_DAYS = 60, MAX = 300;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function iso(t){ return new Date(t).toISOString(); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function bare(u){ return s(u).replace(/^https?:\/\//, ''); }
function JA(){ return require('./jobassign.js'); }
function leadLink(id){ return site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id); }

const _D = {
  now: () => Date.now(),
  kvCas: (k, f) => JA()._D.kvCas(k, f),
  index: () => JA().index(),
  post: msg => JA()._D.post(msg),
  target: async () => { const R = require('./route.js'); return R.targetOf('lead_nudge', await R.settings()); },
  textsOn: () => JA()._D.textsOn(),
  quiet: (email, ms) => JA()._D.quiet(email, ms),
  text: (email, body, link) => JA()._D.text(email, body, link, 'lead_nudge'),
  push: (email, payload) => require('./staffpush.js').send([email], payload)
};

/* the person on the lead, as the card names it: PM, else estimator, else APM (the name first — an e-mail left from an earlier person is
   not theirs) → { field, name, email } (email '' when not active GrayCo staff) or null */
function person(lead, ix){
  lead = obj(lead);
  for (const [f, fe] of [['pm', 'pmEmail'], ['estimator', 'estimatorEmail'], ['apm', 'apmEmail']]) {
    if (!s(lead[f])) continue;
    const W = JA().who, e = W(ix, lead[f]) || W(ix, lead[fe]);
    return { field: f, name: s(lead[f]), email: e };
  }
  return null;
}
function riskLine(lead, t){ try { const r = require('./lead-watch.js').risk(lead, t, { withCleared: true }); return r ? s(r.label) : ''; } catch (e) { return ''; } }

/* nudge(lead, actor) → { ok, rec: { at, by, byEmail, to, field, how } } | { ok: false, code, why [, last, next] } */
async function nudge(lead, actor){
  lead = obj(lead); actor = obj(actor); const id = s(lead.id);
  if (!id) return { ok: false, code: 400, why: 'No lead.' };
  const ix = await _D.index(), p = person(lead, ix);
  if (!p) return { ok: false, code: 400, why: 'Nobody is on this lead yet — 🔁 Assign it to someone.' };
  if (!p.email) return { ok: false, code: 400, why: p.name + ' is not active GrayCo staff — 🔁 Switch it to someone who is.' };
  const by = JA().who(ix, actor.email) || low(actor.email), byName = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || by.split('@')[0] || 'An Owner', 40);
  if (by && by === p.email) return { ok: false, code: 400, why: 'That is your own lead.' };
  const t = _D.now(), at = iso(t), cut = t - KEEP_DAYS * 864e5;
  /* one an hour: the ledger (and the lead's own last nudge, in case the ledger was trimmed) */
  const onLead = Date.parse(s(obj(lead.lwNudge).at)) || 0;
  let claim = false, last = onLead && t - onLead < HOUR ? s(obj(lead.lwNudge).at) : '';
  if (!last) {
    try {
      await _D.kvCas(KEY, v => { const st = obj(v); st.last = obj(st.last); claim = false;
        const prev = Date.parse(s(st.last[id])) || 0; if (t - prev < HOUR) { last = s(st.last[id]); return undefined; }
        Object.keys(st.last).forEach(k => { if ((Date.parse(st.last[k]) || 0) < cut) delete st.last[k]; });
        st.last[id] = at; claim = true; return st; });
    } catch (e) { return { ok: false, code: 503, why: 'Could not save the nudge just now — try again.' }; }
  }
  if (!claim) { last = last || at; return { ok: false, code: 429, why: 'Nudged already this hour.', last, next: iso((Date.parse(last) || t) + HOUR) }; }

  const how = { notice: false, push: '', text: '' }, link = leadLink(id), title = clip(lead.name || lead.title || 'a lead', 120), late = riskLine(lead, t);
  const pp = ix.byEmail[p.email], uid = s(ix.uid[p.email]), first = byName.split(/\s+/)[0];
  const msg = { id: 'M_NDG_' + require('crypto').createHash('sha256').update(id + '|' + p.email + '|' + at).digest('hex').slice(0, 14), pid: id, authorId: 'lead-nudge', authorName: 'Lead reminders',
    text: '🔔 @' + pp.name + ' — ' + byName + ' nudged you about the lead “' + title + '”' + (late ? ' (' + clip(late, 120) + ')' : '') + '. Please reach out and mark it ✅ Contacted. Open: ' + link,
    tags: [uid || p.email], mentions: [{ id: uid, e: p.email, n: pp.name }], notify: [{ id: uid, e: p.email, n: pp.name, why: 'mention' }], at, source: 'lead-nudge', link };
  try { how.notice = !!(await _D.post(msg)); } catch (e) { how.notice = false; }
  let target = 'assignee'; try { target = (await _D.target()) || 'assignee'; } catch (e) {}
  if (target === 'crm') { how.push = how.text = 'in the CRM only (⚙ 🔔 Who gets alerts)'; }
  else {
    /* the push: staffpush holds it for the 7 AM bundle in quiet hours (and hands an away person's to their cover) */
    try { const r = obj(await _D.push(p.email, { title: '🔔 ' + first + ' nudged you: a lead at risk', body: 'Reach out to “' + clip(title, 80) + '” and mark it ✅ Contacted.', url: link, tag: 'gc-lead-nudge' }));
      how.push = Array.isArray(r.held) && r.held.length ? 'held for 7 AM (quiet hours)' : r.sent ? 'sent' : s(r.why) || 'no phone set up for push'; } catch (e) { how.push = 'not sent'; }
    /* the text: work hours only — outside them nothing is sent and nothing is held */
    if (!(await _D.textsOn())) how.text = 'staff texts are off';
    else if (await _D.quiet(p.email, t)) how.text = 'outside work hours — the 🔔 notice only';
    else {
      const head = 'GrayCo: ' + first + ' asks you to reach out to the lead ', tail = ' and mark it contacted — open: ' + bare(link);
      let r = null; try { r = await _D.text(p.email, head + clip(title, Math.max(20, Math.min(90, MAX - head.length - tail.length))) + tail, link); } catch (e) { r = { sent: 0, why: s(e && e.message) }; }
      how.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent';
    }
  }
  return { ok: true, rec: { at, by: byName, byEmail: by, to: p.name, field: p.field, how } };
}

module.exports = { KEY, HOUR, nudge, person, leadLink, _D };
