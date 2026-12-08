/* ============================================================================
   GrayCo — ⭐ RATE IT IN GOOGLE LSA (patch LSAMM).   netlify/functions/_lib/lsarate.js

   Owner 12/7: the Marketing Manager rates Google LSA leads in the Google LSA app — but only when nobody else did:
     1. at call time the Marketing Manager gets NOTHING;
     2. for the first 24 hours rating the lead in Google LSA is the job of the lead's PM and the office: an office To-Do
        "⭐ Rate it in Google LSA" (id LSARATE_<lead>) for the office role + the lead's PM (not when the PM is an admin);
        the GOOD-lead text says "rate it in Google LSA … reply RATED <code>"; the CRM's 📞 Google calls list has
        "⭐ Rated in Google ✓"; a text "RATED <code>" from any staff cell marks it. Admins never get this step;
     3. not rated after 24 hours → the Marketing Manager's turn (ONE message, daytime only, 7 days a week: a turn that
        lands at night waits for 7 AM Central. Owner 12/8: weekends included — leads sometimes must be rated on a weekend).
        Redacted: call time, service, city, the caller's LAST 4 digits (admin setting "full number" — default off),
        the code, the PM's verdict and comment (scrubbed: no customer name, e-mail, phone, house number). By text to the
        cell on his CRM record when "Marketing Manager gets LSA rating turns" is on, else by e-mail.
        No active Marketing Manager (gc_staff profile 'marketing' + mkt_active) → that turn goes to the admins instead.
     4. his replies: "RATED <code>" marks it rated; "<code> <name>" assigns the lead when it has no PM yet (the same path
        as an admin's assign, logged as by the Marketing Manager); BAD / junk / dispute → refused ("read-only").
   Rated = lsaRatedAt, or qualified in Google (lsaGoogleOkAt), or disputed in Google. Once rated nobody is nagged.
   Who is the Marketing Manager: by profile (mmmsg.managers), never a name.
   ========================================================================== */
'use strict';
const TURN_MS = 24 * 3600e3, LATE_MS = 120 * 3600e3, KEY = 'gc_lsa_rate', TODO = 'LSARATE_';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function SA(){ return require('./smsalert.js'); }
function R(){ return SA()._r; }

/* tests swap these */
const _D = {
  now: () => SA()._D.now(),
  mail: async (to, subject, html) => require('./mktfeat.js').sendMail(to, subject, html),
  todo: o => SA()._D.officeTask(o),
  done: (ids, why) => SA()._D.tasksDone(ids, why),
  core: () => require('../portal.js')._core
};

/* ── who / settings ── */
async function managers(pp){ try { if (!pp) pp = await SA()._D.people(); return require('./mmmsg.js').managers(pp); } catch (e) { return []; } }
function cfgOf(set){ const m = obj(obj(set).mm); return { turns: m.turns !== false, fullPhone: m.fullPhone === true }; }
async function cfg(){ try { return cfgOf(await SA().load()); } catch (e) { return cfgOf(null); } }
function isRated(x){ x = obj(x); const ex = obj(x.leadExtra); return !!s(x.lsaRatedAt || ex.lsaRatedAt || x.lsaGoogleOkAt || ex.lsaGoogleOkAt || x.lsaDisputedAt || ex.lsaDisputedAt); }
function closedLead(x){ x = obj(x); return !!(x.stub || s(x.mergedInto) || /dismiss|merged/.test(low(x.status))); }
async function isAdminEmail(e){ e = low(e); if (!e) return false; try { await SA().loadOwners(); if (SA().lsaAdmins().indexOf(e) >= 0) return true; const pp = await SA()._D.people(); return SA()._r.staffList(pp).some(x => x.email === e && x.admin); } catch (er) { return false; } }

/* ── what the Marketing Manager may see ── */
function cityOf(x){ x = obj(x); const ex = obj(x.leadExtra); const c = s(x.city || ex.city || obj(ex.said).city || obj(x.contact).city); if (c) return clip(c, 30);
  const a = s(x.address || ex.address).split(','); return a.length > 1 ? clip(s(a[1]).replace(/\b[A-Z]{2}\b\s*\d*.*$/, '').trim(), 30) : ''; }
function noNames(text, x){
  x = obj(x); let out = String(text || '');
  [obj(x.contact).name, x.contactName, obj(x.leadExtra).contactName, x.name].map(s).join(' ').split(/[^A-Za-z'-]+/).filter(w => w.length >= 3 && !/^(google|lsa|caller|the|and|roof|water|fire|storm|lead|unknown|customer)$/i.test(w))
    .forEach(w => { out = out.replace(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), 'the customer'); });
  try { out = require('./mm.js').scrubText(out); } catch (e) {}
  return out.replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[e-mail hidden]').replace(/\(?\b\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\b/g, '[phone hidden]');
}
function leadBits(x, c){
  x = obj(x); const ex = obj(x.leadExtra), r = R(), ph = d10(obj(x.contact).phone || x.phone);
  const at = r.arrivedOf(x), job = clip(s(ex.lsaJob) || s(ex.service) || s(x.service), 40), city = cityOf(x);
  const caller = ph.length === 10 ? (c && c.fullPhone ? r.tidy(ph) : '…' + ph.slice(-4)) : 'number not known';
  return { code: r.lsaCode(x.id), when: at ? r.mdhOf(at) : '', job, city, caller };
}
function verdictOf(x){
  x = obj(x); const ex = obj(x.leadExtra), c = low(x.lsaCheck || ex.lsaCheck), pm = s(x.pm).split(/\s+/)[0];
  const v = c === 'good' || c === 'pm_good' ? 'Good' : c === 'bad' || c === 'pm_bad' ? 'Bad' + (s(x.lsaReason) ? ' (' + clip(noNames(x.lsaReason, x), 60) + ')' : '') : c === 'no_answer' ? 'No answer yet' : 'Not marked yet';
  const note = c === 'bad' ? '' : clip(noNames(R().lastNote(x), x), 140);
  return { verdict: v, pm: pm || '', note };
}
function turnText(x, c, who){
  const b = leadBits(x, c), v = verdictOf(x), unassigned = !s(x.pm) && !s(x.estimator);
  return 'GrayCo: ⭐ ' + (who === 'admins' ? 'Rate' : 'Your turn: rate') + ' Google LSA lead ' + b.code + ' in the Google LSA app (not rated in 24 h). '
    + [b.when ? 'Call ' + b.when : '', b.job, b.city, 'caller ' + b.caller].filter(Boolean).join(' · ') + '. '
    + 'Verdict: ' + v.verdict + (v.pm ? ' (PM ' + v.pm + ')' : unassigned ? ' — no PM yet' : '') + (v.note ? ': "' + v.note + '"' : '') + '. '
    + 'Rate it in Google LSA — reply RATED ' + b.code + ' when done.' + (unassigned && who !== 'admins' ? ' To assign it reply ' + b.code + ' <first name>.' : '');
}

/* ── the To-Do: the office + the lead's PM (never an admin) ── */
async function todo(leadId, x){
  leadId = s(leadId); x = obj(x); if (!leadId) return null;
  const pmE = low(x.pmEmail), as = ['office'];
  if (pmE && !(await isAdminEmail(pmE))) as.push(pmE);
  const code = R().lsaCode(leadId), label = '⭐ Rate it in Google LSA: lead ' + code + ' — then tap ⭐ Rated in Google ✓ (or text RATED ' + code + ')';
  const note = 'Open the Google LSA app → Leads → find this call → rate it (or mark it booked / dispute it). Then tap ⭐ Rated in Google ✓ on the lead in 📞 Google calls, or text RATED ' + code + ' to the GrayCo number. Not rated in 24 hours → it goes to the Marketing Manager.';
  let r = null; try { r = await _D.todo({ id: TODO + leadId, kind: 'lsa_rate', leadId, code, assignees: as, prio: 'med', personal: false, label, note }); } catch (e) { r = null; }
  if (as.length > 1) { try { await _D.core().kvListUpdate('gc_office_tasks', l => { const t = l.find(y => y && y.id === TODO + leadId && !y.done); if (!t) return null; const a = Array.isArray(t.assignees) ? t.assignees : []; if (as.every(e => a.indexOf(e) >= 0)) return null;
    t.assignees = a.concat(as.filter(e => a.indexOf(e) < 0)); t.updatedAt = new Date(_D.now()).toISOString(); return { list: l, check: l2 => l2.some(y => y && y.id === TODO + leadId && as.every(e => (y.assignees || []).indexOf(e) >= 0)) }; }); } catch (e) {} }
  return r;
}

/* ── mark rated (anyone allowed: staff by text / the CRM button, the Marketing Manager) ── */
async function markRated(leadId, by){
  leadId = s(leadId).replace(/^LEADIN-/, 'LI-'); by = obj(by); const at = new Date(_D.now()).toISOString(), who = s(by.name) || s(by.email) || 'Staff';
  let found = false, already = '', item = null;
  await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v), x = l.find(y => y && s(y.id) === leadId); found = !!x; if (!x) return undefined; item = Object.assign({}, x);
    if (isRated(x)) { already = s(x.lsaRatedBy || x.lsaGoogleOkBy || x.lsaDisputedBy) || 'someone'; return undefined; }
    x.lsaRatedAt = at; x.lsaRatedBy = who; x.lsaRatedByEmail = low(by.email); x.rev = (x.rev || 1) + 1; x.updatedAt = at; item = Object.assign({}, x); return l; }).catch(() => {});
  if (!found) return { ok: false, code: 404, error: 'Lead not found.' };
  try { await _D.done([TODO + leadId], 'rated in Google by ' + who); } catch (e) {}
  try { await SA().escClose(leadId, 'good'); } catch (e) {}   /* the "mark it qualified in Google" reminders stop */
  return { ok: true, leadId, code: R().lsaCode(leadId), already: !!already, by: already || who, item };
}
async function byCode(code){ code = s(code).toUpperCase(); if (!/^[A-Z0-9]{4}$/.test(code)) return null; const t = _D.now();
  return (await SA()._D.inboxAll()).filter(x => x && !x.stub && R().isLsaLead(x, x) && t - (R().arrivedOf(x) || t) < 90 * 864e5).find(x => R().lsaCode(x.id) === code) || null; }
const RATED = /^\s*rated\b[\s:.,!-]*([A-Za-z0-9]{4})?\b/i;
/* a staff cell texted "RATED <code>" (smsalert staffInbound) */
async function staffText(ph, body, who){
  const m = RATED.exec(s(body)); if (!m) return null;
  const x = m[1] ? await byCode(m[1]) : null;
  if (!x) { try { await R().sendStaff(ph, 'GrayCo: which lead? Reply RATED <code> (the 4-letter code). Nothing saved.'); } catch (e) {} return { handled: true, staff: low(who.email), rated: 'which' }; }
  const r = await markRated(x.id, { name: s(who.name) || s(who.email), email: who.email });
  try { await R().sendStaff(ph, 'GrayCo: ' + r.code + (r.already ? ' was already rated in Google (' + r.by + ').' : ' marked ⭐ rated in Google — nobody else is reminded.')); } catch (e) {}
  return { handled: true, staff: low(who.email), lsa: x.id, rated: true, already: r.already };
}

/* ── the 24-hour turn (bid-alerts remind, every 10 minutes) ── */
async function openNow(t){   /* LSAWKND (owner 12/8): every day incl. weekends, 7 AM–6 PM Central — never at night */
  let h; try { h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t))); } catch (e) { h = new Date(t - 6 * 3600e3).getUTCHours(); }
  return h >= 7 && h < 18;
}
async function state(fn){ let out = null; await SA()._D.kvCas(KEY, v => { const st = obj(v); st.turns = obj(st.turns); const t = _D.now();
  Object.keys(st.turns).forEach(k => { if (t - Date.parse(s(st.turns[k].at) || 0) > 30 * 864e5) delete st.turns[k]; }); const r = fn(st); out = st; return r === undefined ? undefined : st; }).catch(() => {}); return out || { turns: {} }; }
async function tick(){
  const t = _D.now(), out = { checked: 0, due: 0, sent: [] };
  if (s(process.env.SMS_ALERTS_OFF) === '1') return Object.assign(out, { off: true });
  const items = (await SA()._D.inboxAll()).filter(x => x && !x.stub && R().isLsaLead(x, x));
  out.checked = items.length;
  const due = items.filter(x => { const a = R().arrivedOf(x); return a && t - a >= TURN_MS && t - a < LATE_MS && !isRated(x) && !closedLead(x) && !obj(x.lsaRateTurn).at; });
  out.due = due.length; if (!due.length) return out;
  if (!(await openNow(t))) return Object.assign(out, { waits: 'daytime hours (night → 7 AM Central, weekends included)' });
  const pp = await SA()._D.people(), mgrs = await managers(pp), c = await cfg(), to = mgrs.length ? 'mm' : 'admins';
  const want = {}; due.forEach(x => { want[s(x.id)] = 1; }); const mine = [];
  await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v); mine.length = 0; l.forEach(x => { if (!x || !want[s(x.id)] || obj(x.lsaRateTurn).at || isRated(x)) return; x.lsaRateTurn = { at: new Date(t).toISOString(), to }; mine.push(Object.assign({}, x)); }); return mine.length ? l : undefined; }).catch(() => {});
  for (const x of mine) {
    const r = { id: s(x.id), code: R().lsaCode(x.id), to };
    if (to === 'admins') {   /* no Marketing Manager: the admins have it (the only time admins get the rating step) */
      const text = turnText(x, { fullPhone: true }, 'admins');
      try { r.res = await SA().notify({ type: 'lead', text, body: () => text, link: R().site() + '/#leads', only: SA().lsaAdmins(), thread: 'lsa:' + s(x.id) + ':rate', leadId: s(x.id), hold: true, sqOnly: true }); } catch (e) { r.error = s(e && e.message); }
    } else {
      const text = turnText(x, c, 'mm');
      r.mm = [];
      for (const m of mgrs) { r.mm.push(await deliver(m, text, x, c)); }
      await state(st => { mgrs.forEach(m => { if (m.cell) st.turns[s(x.id)] = { at: new Date(t).toISOString(), code: r.code, ph: m.cell, email: m.email }; }); if (!mgrs.some(m => m.cell)) st.turns[s(x.id)] = { at: new Date(t).toISOString(), code: r.code, email: mgrs[0].email }; return true; });
    }
    out.sent.push(r);
  }
  return out;
}
async function deliver(m, text, x, c){
  const r = { via: '', ok: false };
  if (!c.turns) return Object.assign(r, { skipped: 'off (Admin → 📱 Text alerts: "Marketing Manager gets LSA rating turns")' });
  let opt = {}; try { opt = obj(await SA()._D.optouts()); } catch (e) {}
  if (m.cell && !opt[m.cell]) {
    let a = null; try { a = await SA()._D.send(m.cell, text, s(process.env.TWILIO_FROM_ALERTS) || s(process.env.TWILIO_FROM), 'staff'); } catch (e) { a = { ok: false }; }
    try { await SA()._D.textLog({ id: 'TR' + _D.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date(_D.now()).toISOString(), dir: 'out', phone: m.cell, text, kind: 'staff', who: 'Marketing Manager', leadId: s(x.id), code: R().lsaCode(x.id), type: 'lsa_rate' }); } catch (e) {}
    if (a && a.ok !== false && !a.error) return Object.assign(r, { via: 'text', ok: true });
  }
  const html = '<p>' + text.replace(/^GrayCo: /, '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])) + '</p><p>Mark it rated in the CRM (📞 Google calls → ⭐ Rated in Google ✓) or reply to a GrayCo text with RATED ' + R().lsaCode(x.id) + '.</p>';
  let mr = null; try { mr = await _D.mail([m.email], '⭐ Rate Google LSA lead ' + R().lsaCode(x.id) + ' in the Google LSA app', html); } catch (e) { mr = { ok: false }; }
  return Object.assign(r, { via: 'email', ok: !!(mr && mr.ok) });
}

/* ── a text from the Marketing Manager's cell (smsalert staffInbound, first) → null when it is not about an LSA lead ── */
const NOPE = /^\s*(bad|b|junk|spam|no|na|n\/a|no\s*answer|noanswer|vm|voice\s*mail|dispute[sd]?|delete|remove|dismiss|close|👎)\b/i;
async function mmInbound(ph, body, claim){
  ph = d10(ph); if (ph.length !== 10) return null;
  const mgrs = await managers(); const m = mgrs.find(x => x.cell === ph); if (!m) return null;
  const txt = s(body), st = await state(() => undefined), mine = Object.keys(st.turns).filter(k => st.turns[k].ph === ph || low(st.turns[k].email) === m.email).map(k => Object.assign({ leadId: k }, st.turns[k]));
  const codeIn = (/\b([A-Za-z0-9]{4})\b/.exec(txt.replace(/^\s*(rated|good|assign|send|bad|junk|g|b)\b[\s:.,!-]*/i, '')) || [])[1];
  const known = codeIn ? mine.find(x => x.code === codeIn.toUpperCase()) : null;
  const say = async t => { try { await R().sendStaff(ph, t); } catch (e) {} };
  const who = { name: 'Marketing Manager', email: m.email, marketing: true };
  const base = { handled: true, staff: m.email, marketing: true };
  const once = async () => (typeof claim === 'function' ? await claim() : true);   /* Twilio retries: one answer per message */
  if (RATED.test(txt)) {
    if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
    const mm = RATED.exec(txt), code = s(mm[1]).toUpperCase(), rec = code ? (mine.find(x => x.code === code) || (await byCode(code) ? { leadId: s((await byCode(code)).id), code } : null)) : (mine.length === 1 ? mine[0] : null);
    if (!rec) { await say('GrayCo: which lead? Reply RATED <code> (the 4-letter code). Nothing saved.'); return Object.assign(base, { rated: 'which' }); }
    const r = await markRated(rec.leadId, who);
    await say('GrayCo: ' + r.code + (r.already ? ' was already rated in Google.' : ' marked ⭐ rated in Google — thank you.'));
    return Object.assign(base, { lsa: rec.leadId, rated: true, already: !!r.already });
  }
  if (NOPE.test(txt)) {
    if (!known && !(mine.length && txt.split(/\s+/).length <= 4)) return null;   /* "no problem, see you then" to an admin's message is not about a lead */
    if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
    await say('GrayCo: read-only — nothing changed. The Marketing Manager can mark a lead RATED <code> or assign an unassigned lead (<code> <first name>); good / bad / disputes are for the PM, the office and the owners.');
    return Object.assign(base, { refused: true, readOnly: true });
  }
  if (!known) return null;   /* not about his LSA leads: the normal path goes on */
  if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
  const rest = txt.replace(/^\s*(good|g|assign|send)\b[\s:.,!-]*/i, '').replace(new RegExp('\\b' + known.code + '\\b[\\s:.,!-]*', 'i'), '').trim().replace(/^(to\s+)/i, '');
  const x = obj(await SA()._D.inboxLead(known.leadId));
  if (s(x.pm) || s(x.estimator)) { await say('GrayCo: ' + known.code + ' already has a PM — nothing changed. Rate it in Google LSA, then reply RATED ' + known.code + '.'); return Object.assign(base, { lsa: known.leadId, refused: true, why: 'already assigned' }); }
  const w = rest.split(/\s+/).filter(Boolean); let pm = null, notes = '';
  for (let k = Math.min(3, w.length); k >= 1 && !pm; k--) { const hit = await R().pmByName(w.slice(0, k).join(' ').replace(/[,.;:!-]+$/, '')); if (hit) { pm = hit; notes = w.slice(k).join(' '); } }
  if (!pm) { await say('GrayCo: who should get ' + known.code + '? Reply ' + known.code + ' <first name>. Nothing changed.'); return Object.assign(base, { lsa: known.leadId, assign: 'no person found' }); }
  const r = await SA().lsaAssign({ leadId: known.leadId, pmEmail: pm.email, notes }, who);
  await say(r && r.ok ? 'GrayCo: ' + known.code + ' assigned to ' + pm.name.split(' ')[0] + ' (logged as assigned by the Marketing Manager). Rate it in Google LSA, then reply RATED ' + known.code + '.' : 'GrayCo: could not assign ' + known.code + ' (' + s(r && r.error) + '). Nothing changed.');
  return Object.assign(base, { lsa: known.leadId, assigned: !!(r && r.ok), pm: r && r.ok ? pm.name : '' });
}

/* the 📞 Google calls list row for the Marketing Manager (texts.js ?lsaleads): no customer name, e-mail, address, recording or transcript;
   the phone as its last 4 (the full number only with the admin setting); the reason / notes scrubbed */
function redactRow(x, c){
  x = obj(x); const ph = d10(x.phone), i = obj(x.info), who = { contact: { name: x.name }, name: x.name };
  const out = { id: s(x.id), code: s(x.code), title: clip(noNames(x.title, who), 80), name: '', phone: c && c.fullPhone && ph.length === 10 ? ph : '', last4: ph.length === 10 ? ph.slice(-4) : '', at: s(x.at), status: s(x.status), check: s(x.check),
    reason: clip(noNames(x.reason, who), 160), reasonBy: s(x.reasonBy), reasonAt: s(x.reasonAt), decidedBy: s(x.decidedBy), disputed: s(x.disputed), disputedBy: s(x.disputedBy), rated: s(x.rated), ratedBy: s(x.ratedBy), rateTurn: s(x.rateTurn),
    pm: s(x.pm), pmEmail: s(x.pmEmail), call: !!x.call, emergency: !!x.emergency, link: s(x.link), repeats: +x.repeats || 0, merged: s(x.merged), dismissed: !!x.dismissed, redacted: true,
    info: { id: s(i.id), lsa: !!i.lsa, callAt: s(i.callAt), callAtLabel: s(i.callAtLabel), durSec: +i.durSec || 0, dur: s(i.dur), job: s(i.job), leadType: s(i.leadType), status: s(i.status), outcome: s(i.outcome), recs: [], texts: [], google: null, transcript: null },
    intake: x.intake ? { rating: s(obj(x.intake).rating), by: s(obj(x.intake).by), at: s(obj(x.intake).at), action: s(obj(x.intake).action), pm: s(obj(x.intake).pm) } : null };
  return out;
}
module.exports = { redactRow, _isAdmin: isAdminEmail, _D, KEY, TURN_MS, managers, cfg, cfgOf, isRated, todo, markRated, staffText, tick, mmInbound, turnText, leadBits, noNames, cityOf };
