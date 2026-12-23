/* ── GrayCo — 🎨 CUSTOMER CHOICES BY CATEGORY, the server side (patch PORTALCHOICES, owner 12/15) ───────────────────────
   Called from netlify/functions/selections.js (the same link-code / session check, rate limits, preview refusal and
   "turned off for this job" rule as "Your selections"), and from portal.js when a ✅ "Customer submitted choices" card is
   approved. The rules are portalchoices-core.js (shared with the CRM page and the portal page).

   PUBLIC (the customer's own job only):
     pc-view                                   → the PUBLISHED choices of THIS job: options with name / code / swatch / photo /
                                                 link, "upgrade" flags — never a price, a cost, a staff note or anything of a sub
     pc-submit {picks:[{choiceId, optionId, note}], name?}
                                               → their picks (changeable until locked) in gc_kv selectionResponses (kind pc_pick);
                                                 a ✅ Approvals card "🎨 Customer submitted choices" for the job's PM (no PM → the
                                                 office / admin; never sent anywhere, never approved by itself) + an office To-Do.
                                                 Nothing is e-mailed or texted to the customer.
     pc-change {choiceId, optionId?, text?, name?}
                                               → a LOCKED choice: a change-order request through portal-req (the "➕ Request a
                                                 change" path: its own card, its own 10-a-day limit, "My requests")
   STAFF (CRM sign-in; admin, office, estimator, the job's PM / APM — by role):
     pc-state {projectId}                      → every choice with its state + the selected items for the estimate / PO
     pc-lock / pc-unlock {projectId, choiceIds}
   APPROVALS: approving the card locks the submitted choices it lists (kind pchoice_submit, channel crm — nothing is sent).
   ──────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
'use strict';
const crypto = require('crypto');
const PC = require('../../../portalchoices-core.js');
const RESP_KEY = 'selectionResponses', CH_KEY = 'selectionChoices', KIND = 'pchoice_submit';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function SEL(){ return require('../selections.js')._sel; }
function core(){ return require('../portal.js')._core; }
function PR(){ return require('./portalreq.js'); }
const ID_RE = /^[A-Za-z0-9_.:-]{1,90}$/;

/* the job's choice records: the shared list ∪ the job's copy, by id — the newer save wins, a removal sticks */
function recordsOf(data, p){
  const pid = s(p.id), by = {};
  arr(data[CH_KEY]).filter(function(c){ return s(c.pid) === pid; }).concat(arr(p.portalChoices)).forEach(function(r){
    if (!r || !r.id || !PC.isPc(r)) return; const o = by[r.id];
    if (!o) { by[r.id] = r; return; }
    const newer = s(r.updatedAt) > s(o.updatedAt) ? r : o, older = newer === r ? o : r, m = Object.assign({}, older, newer);
    if (r.removed || o.removed) m.removed = true; by[r.id] = m;
  });
  return Object.keys(by).map(function(k){ return by[k]; }).filter(function(c){ return !c.removed; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; });
}
async function loadJob(pid){
  const S = SEL();
  const JA = require('./job-auto.js');
  const data = await S.kvRead(['projects', 'gc_deleted_projects', 'users', CH_KEY, RESP_KEY, 'gc_senior_pm', JA.KV_KEY]);
  const p = S.findProject(data, pid);
  if (!p) return null;
  return { data: data, p: p, recs: recordsOf(data, p), resps: arr(data[RESP_KEY]).filter(function(r){ return s(r.pid) === s(pid); }) };
}

/* ── PUBLIC ── */
async function view(J){
  const S = SEL(), words = S.carrierWords(J.p), T = function(v){ return S.scrubText(v, words); };
  const signed = await S.signRefs(PC.imageRefs(J.recs));
  const v = PC.customerView(J.recs, J.resps, signed);
  v.items.forEach(function(x){ x.title = T(x.title); x.note = T(x.note); x.area = T(x.area); });
  const u3d = /^https:\/\//i.test(s(J.p.portal3dUrl)) ? s(J.p.portal3dUrl) : '';   /* extension point: the plan builder's customer 3D link, when a job has one */
  return { ok: true, job: { name: T(J.p.name) }, items: v.items, counts: v.counts, in3d: u3d };
}
function cleanName(v){ try { return SEL().cleanName(v) || ''; } catch (e) { return ''; } }
async function submit(event, J, body){
  const chk = PC.checkSubmit(J.recs, J.resps, body.picks);
  if (!chk.ok) return { status: chk.code || 400, out: { ok: false, error: chk.error } };
  const name = cleanName(body.name) || clip(s(J.p.client || J.p.clientName) || 'Customer', 80);
  if (!chk.picks.length) return { status: 200, out: Object.assign({ unchanged: true }, await view(J)) };
  const S = SEL(), at = new Date(Date.now()).toISOString(), sid = 'pcs_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const recs = chk.picks.map(function(w, i){ return { id: sid + '_' + i, sid: sid, kind: 'pc_pick', pid: s(J.p.id), choiceId: s(w.c.id), optionId: s(w.o.id), label: clip(w.o.label, 120), note: w.note,
    name: name, at: at, ip: clip(S.ipOf(event), 60), ua: clip(S.gcHeader(event, 'user-agent'), 160), title: clip(w.c.title, 80), area: clip(w.c.area, 60) }; });
  const C = core();
  const res = await C.kvListUpdate(RESP_KEY, function(l){
    const mine = l.filter(function(r){ return s(r.pid) === s(J.p.id); });
    if (chk.picks.some(function(w){ return PC.stateOf(w.c, mine).status === 'locked'; })) return { list: null, result: 'locked' };
    return { list: l.concat(recs), check: function(l2){ return recs.every(function(r){ return l2.some(function(x){ return s(x.id) === r.id; }); }); }, result: 'ok' };
  });
  if (!res.ok && res.result !== 'locked') return { status: 503, out: { ok: false, error: 'We could not save it just now. Please try again in a minute, or call GrayCo ' + S.OFFICE_PHONE + '.' } };
  if (res.result === 'locked') return { status: 409, out: { ok: false, error: 'A choice was just locked — reload the page.' } };
  J.resps = J.resps.concat(recs);
  await tellStaff(J, sid, name, at);
  { const said = recs.filter(function(r){ return s(r.note); }).map(function(r){ return r.title + (r.area ? ' (' + r.area + ')' : '') + ', ' + r.label + ': ' + s(r.note); });   /* patch PORTALREPLY: a note on a choice is a message to the PM */
    if (said.length) { try { await require('./portalsaid.js').said(J.p, '🎨 My choices. ' + said.join(' · '), { by: name }); } catch (e) {} } }
  return { status: 200, out: Object.assign({ saved: recs.length }, await view(J)) };
}
/* the ✅ Approvals card (one per job: a newer submission replaces a waiting one) + the office To-Do — staff only, never sent */
async function tellStaff(J, sid, name, at){
  const C = core(), S = SEL(), p = J.p, words = S.carrierWords(p), jobName = S.scrubText(p.name, words) || 'the job';
  const sub = J.recs.filter(PC.published).map(function(c){ return { c: c, st: PC.stateOf(c, J.resps) }; }).filter(function(x){ return x.st.status === 'submitted'; });
  if (!sub.length) return;
  const lines = sub.map(function(x){ const o = arr(x.c.options).find(function(y){ return s(y.id) === x.st.pick.optionId; }) || {};
    return { t: x.c.title + (x.c.area ? ' — ' + x.c.area : ''), v: x.st.pick.label + (o.code ? ' #' + o.code : '') + (o.upgrade ? ' (UPGRADE — confirm the cost with the customer before ordering)' : ''), n: x.st.pick.note }; });
  const html = '<p><b>' + esc(name) + '</b> submitted their choices in the customer portal (' + esc(S.central(at)) + '):</p><ul>' +
    lines.map(function(l){ return '<li>' + esc(l.t) + ': <b>' + esc(l.v) + '</b>' + (l.n ? '<br><i>Note: ' + esc(l.n) + '</i>' : '') + '</li>'; }).join('') + '</ul>' +
    '<p>✅ Approve = lock these choices (the customer can no longer change them in the portal; a later change becomes a change-order request). Nothing is sent to the customer.</p>';
  let pm = null; try { pm = C.pmOf(J.data, p); } catch (e) { pm = null; }
  const id = 'appr_pcs_' + s(p.id) + '_' + sid;
  try {
    await C.queueApproval({ id: id, kind: KIND, title: '🎨 Customer submitted choices — ' + clip(jobName, 70), pid: s(p.id), jobName: jobName, pm: pm, to: '', channel: 'crm',
      subject: 'Customer submitted choices: ' + clip(jobName, 90), html: html, attachments: [], madeBy: { kind: 'automation', name: 'Customer portal — choices', auto: KIND },
      meta: { pcs: sid, choices: sub.map(function(x){ return s(x.c.id); }), neverAuto: true, by: '' } });
  } catch (e) {}
  /* a waiting card from an earlier submission is closed (the newest one lists every submitted choice) */
  try {
    await C.kvListUpdate(C.AQ_KEY, function(l){
      let n = 0; l.forEach(function(y){ if (y && y.kind === KIND && s(y.jobId) === s(p.id) && s(y.id) !== id && (y.status === 'waiting' || y.status === 'sending')) { y.status = 'sent'; y.sentAt = at; y.sentBy = 'Customer portal'; y.note = 'Replaced by a newer submission'; y.updatedAt = at; n++; } });
      return n ? { list: l, check: function(){ return true; } } : null;
    });
  } catch (e) {}
  try { await C.officeTodo('portal_pcs_' + sid, '🎨 Customer submitted choices — ' + jobName, lines.map(function(l){ return l.t + ': ' + l.v; }).join('; ') + '. Approve the ✅ card to lock them.' + (pm && pm.name ? ' PM: ' + pm.name : ''), { jobId: s(p.id) }); } catch (e) {}
}
async function change(event, J, body){
  const cid = s(body.choiceId), oid = s(body.optionId);
  if (!ID_RE.test(cid) || (oid && !ID_RE.test(oid))) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const c = J.recs.filter(PC.published).find(function(x){ return s(x.id) === cid; });
  if (!c) return { status: 404, out: { ok: false, error: 'That choice is not on your job.' } };
  const st = PC.stateOf(c, J.resps);
  if (st.status !== 'locked') return { status: 409, out: { ok: false, error: 'This choice is not locked — just pick again and submit.' } };
  const o = oid ? arr(c.options).find(function(y){ return s(y.id) === oid; }) : null;
  if (oid && !o) return { status: 400, out: { ok: false, error: 'That option is not one you can pick.' } };
  const note = clip(s(body.text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''), 1000);
  if (!o && note.length < 3) return { status: 400, out: { ok: false, error: 'Tell us what you would like instead.' } };
  const what = c.title + (c.area ? ' (' + c.area + ')' : '');
  const text = 'Change my choice — ' + what + ': now "' + st.pick.label + '"' + (o ? '; I would like "' + o.label + (o.code ? ' #' + o.code : '') + '"' : '') + (note ? '. ' + note : '') + '.';
  const r = await PR().portal(event, { action: 'change', projectId: s(J.p.id), text: text, where: clip(c.area || c.title, 160), urgency: 'normal', contact: 'portal', name: cleanName(body.name) || undefined });
  if (!r || r.code !== 200 || !r.body || !r.body.ok) return { status: (r && r.code) || 503, out: { ok: false, error: (r && r.body && r.body.error) || 'We could not send it just now — please call GrayCo 901-585-0944.' } };
  const S = SEL(), at = new Date(Date.now()).toISOString(), reqId = s(r.body.request && r.body.request.id);
  const rec = { id: 'pcc_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), kind: 'pc_change', pid: s(J.p.id), choiceId: cid, optionId: o ? s(o.id) : '', label: o ? clip(o.label, 120) : '', note: note, reqId: reqId, at: at, ip: clip(S.ipOf(event), 60) };
  await core().kvListUpdate(RESP_KEY, function(l){ return { list: l.concat([rec]), check: function(l2){ return l2.some(function(x){ return s(x.id) === rec.id; }); } }; });
  J.resps = J.resps.concat([rec]);
  return { status: 200, out: Object.assign({ requested: true, ref: reqId }, await view(J)) };
}

/* ── STAFF ── */
function staffUser(J, who){ const u = arr(J.data.users).find(function(x){ return low(x.email) === low(who.email); }) || {}; return { role: s(who.role) + ' ' + s(u.role), name: s(u.name || who.name), email: s(who.email) }; }
function staffState(J){
  return { ok: true, items: J.recs.map(function(c){ const st = PC.stateOf(c, J.resps); return { id: s(c.id), group: s(c.group), title: s(c.title), area: s(c.area), published: PC.published(c), status: st.status,
    pick: st.pick || null, lockedAt: st.lock ? s(st.lock.at) : '', lockedBy: st.lock ? s(st.lock.by) : '', change: st.change ? { at: s(st.change.at), ref: s(st.change.reqId), label: s(st.change.label), note: s(st.change.note) } : null }; }),
    selected: PC.selectedItems(J.recs, J.resps) };
}
async function lockSome(J, ids, by, via){
  const at = new Date(Date.now()).toISOString(), recs = [];
  J.recs.filter(PC.published).forEach(function(c){
    if (ids.indexOf(s(c.id)) < 0) return; const st = PC.stateOf(c, J.resps);
    if (st.status !== 'submitted') return;
    recs.push({ id: 'pcl_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + recs.length, kind: 'pc_lock', pid: s(J.p.id), choiceId: s(c.id), optionId: st.pick.optionId, label: st.pick.label, note: st.pick.note, pickAt: st.pick.at, at: at, by: clip(by, 80), via: via });
  });
  if (!recs.length) return { ok: true, locked: 0 };
  const r = await core().kvListUpdate(RESP_KEY, function(l){ return { list: l.concat(recs), check: function(l2){ return recs.every(function(x){ return l2.some(function(y){ return s(y.id) === x.id; }); }); } }; });
  if (!r.ok) return { ok: false, error: 'Could not save the lock just now — try again.' };
  J.resps = J.resps.concat(recs);
  return { ok: true, locked: recs.length };
}
async function staff(body, who){
  const pid = s(body.projectId);
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  const J = await loadJob(pid);
  if (!J) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
  const me = staffUser(J, who);
  if (!PC.canEdit(me, J.p)) return { status: 403, out: { ok: false, error: 'Customer choices are set by an admin, the office, an estimator or the job\'s PM / APM.' } };
  const act = s(body.action);
  if (act === 'pc-state') return { status: 200, out: staffState(J) };
  const ids = (Array.isArray(body.choiceIds) ? body.choiceIds : []).map(s).filter(function(x){ return ID_RE.test(x); }).slice(0, 80);
  if (!ids.length) return { status: 400, out: { ok: false, error: 'Pick the choices.' } };
  if (act === 'pc-lock') { const r = await lockSome(J, ids, me.name || me.email, 'staff'); return { status: r.ok ? 200 : 503, out: Object.assign(staffState(J), r) }; }
  if (act === 'pc-unlock') {
    const at = new Date(Date.now()).toISOString(), recs = J.recs.filter(function(c){ return ids.indexOf(s(c.id)) > -1 && PC.stateOf(c, J.resps).status === 'locked'; })
      .map(function(c, i){ return { id: 'pcu_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + i, kind: 'pc_unlock', pid: pid, choiceId: s(c.id), at: at, by: clip(me.name || me.email, 80) }; });
    if (recs.length) { const r = await core().kvListUpdate(RESP_KEY, function(l){ return { list: l.concat(recs), check: function(){ return true; } }; }); if (!r.ok) return { status: 503, out: { ok: false, error: 'Could not save it just now.' } }; J.resps = J.resps.concat(recs); }
    return { status: 200, out: Object.assign(staffState(J), { unlocked: recs.length }) };
  }
  return { status: 400, out: { ok: false, error: 'Bad request' } };
}

/* ── ✅ Approvals: approving "Customer submitted choices" locks them (nothing is sent) ── */
async function onApproved(item){
  if (item && item.autoApproved) return { ok: false, error: 'Customer choices wait for a person — never approved by itself.' };
  const m = (item && item.meta) || {}, a = arr(item && item.approvals).slice(-1)[0] || {};
  const J = await loadJob(s(item && item.jobId));
  if (!J) return { ok: false, error: 'The job is not in the cloud.' };
  const r = await lockSome(J, arr([]).concat(Array.isArray(m.choices) ? m.choices.map(s) : []), s(a.by) || 'Approvals', 'approval');
  return r.ok ? { ok: true, locked: r.locked, posted: false } : { ok: false, error: r.error };
}

module.exports = { KIND, RESP_KEY, recordsOf, loadJob, view, submit, change, staff, staffState, lockSome, onApproved };
