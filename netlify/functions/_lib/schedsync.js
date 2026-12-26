/* ============================================================================
   GrayCo — ONE SCHEDULE (patch SCHEDSYNC).   netlify/functions/_lib/schedsync.js

   Owner (12/03): "If I'm entering schedules, key dates etc. — and even entering new schedules — it should be editing schedules
   in the real CRM schedule area, and in customer portals and sub portals. When they change dates or say they won't be there
   etc., it goes to the PM to approve the change in schedule. They get a notification as soon as there's a scheduling issue
   with a sub, so they can act on it." (+ the owner's rules of 12/03 on key dates, sub dates, Strict / Relaxed, 2 weeks out.)

   The CRM's schedule list (gc_kv "schedule") is the ONE schedule. Every portal reads it:
     · the customer — custTimeline(): the job's customer-visible rows (custVisible), today … +14 days, plus anything in progress
       today, a neutral title (no sub / crew / vendor names), "Tentative" only on a Relaxed job, one "Estimated completion" line;
     · a sub — subView(): their own rows (assigned to them) + the job's key dates (marked job milestones), one timeline; never
       another sub's name or work rows; the job's mode banner (📌 Strict / 〰 Relaxed).
   Who may see what (custVisible):
     · customerVisible true (a PM tapped 👁 Show) → shown · customerVisible false → never;
     · a row that came FROM a sub (their own entries, their proposal, a sub's schedule PDF) → hidden until shown;
     · a sub-assigned row that is not a key date → hidden until shown (the PM's one tap / the PDF import's bulk "Show");
     · everything else GrayCo made (key dates, milestones, inspections, deliveries, start / completion, GrayCo work rows) → shown.
   Sub-initiated changes never change the schedule: p-sched-req files a pending request (server-only store gc_sched_req) for the
   job's PM — a To-Do (gc_office_tasks, the flag "⚠ <Sub> can't make Tue 12/8 — proposes Thu 12/10"; urgent on a Strict job) and
   a phone push at once (staff notices about a sub issue go any day). The PM: ✅ Approve (the schedule row moves — the portals
   follow on their next load), 📅 Pick another date, or ✖ Decline with a note. The sub is told in their portal thread (no
   e-mail / text to a sub on a weekend). History: every decision is a gc_sched_history entry (who, when, old → new, why).
   Conflicts (double-booked sub, a dependency that slipped, a confirmed day with no check-in by noon) → one To-Do per issue.
   ========================================================================== */
'use strict';
const KEY = 'gc_sched_req';
const KEEP_DAYS = 400;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n) : t; }
function ymd(v){ const t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function okDay(v){ if (!/^\d{4}-\d{2}-\d{2}$/.test(s(v))) return false; const d = new Date(s(v) + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s(v); }
function addDays(d, n){ const t = new Date(s(d) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function span(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function md(d){ if (!okDay(d)) return s(d); const x = new Date(d + 'T12:00:00Z'); return DOW[x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); }
function hash(t){ let h = 5381; t = String(t); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

/* ── the job's color (stable from its id; readable on white, ≥ 4.5:1; no navy) — the chip with the job's name always shows ── */
const PALETTE = ['#0f766e', '#7e22ce', '#b45309', '#be185d', '#15803d', '#b91c1c', '#0e7490', '#4d7c0f', '#a21caf', '#9a3412'];
function jobColor(pid){ let h = 0; const t = s(pid); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; }

/* ── rows ── */
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId))); }
function startOf(r){ return ymd(r && (r.date || r.start)); }
function endOf(r){ const d = startOf(r), e = ymd(r && (r.endDateSch || r.endDate || r.end)); return e && e > d ? e : d; }
function live(r){ return !!r && r.deleted !== true && r.archived !== true && r._deleted !== true && r.draft !== true && !/^(personal|private)$/i.test(s(r.scope)) && r.private !== true; }
function isTent(r){ return !!r && (r.tentative === true || s(r.scope) === 'tentative'); }
const KEY_TYPE = /^(milestone|inspection|delivery|keydate|key ?date)$/i;
const KEY_TITLE = /\b(project start|job start|start date|start of (work|construction)|kick.?off|mobiliz\w*|substantial(ly)? complet\w*|final complet\w*|completion|complete by|project (end|finish|complete)|finish date|end date|final walk.?through|walk.?through|move.?in|turn.?over|hand.?over|close.?out|inspection|inspect\w*|deliver(y|ies|ed)?|milestone|permit)\b/i;
function fromSub(r){ return !!r && (!!s(r.subEntryId) || r.fromSub === true || /sub.?(portal|pdf|proposal|schedule)/i.test(s(r.source)) || s(r.origin) === 'sub'); }
function subAssigned(r){ return !!r && (fromSub(r) || !!s(r.subId) || !!s(r.vendorId) || !!s(r.vendor) || !!s(r.sub) || !!s(r.subName)); }
/* a key date: start, inspections, deliveries, completion, milestones, the job's key-dates (the portal editor's milestones) */
function isKey(r){
  if (!r) return false;
  if (r.keyDate === true || r.milestone === true || s(r.portalMilestoneId) || s(r.insId) || KEY_TYPE.test(s(r.type)) || r._autoBookend) return true;
  if (r.keyDate === false) return false;
  if (subAssigned(r)) return false;   /* a sub's "Start drywall" is their work day, not the job's key date */
  return KEY_TITLE.test(s(r.title || r.name || r.task));
}
function custVisible(r){
  if (!r) return false;
  if (r.customerVisible === true) return true;
  if (r.customerVisible === false || r.hideCustomer === true || r.portal === false || r.internal === true || r.staffOnly === true) return false;
  if (fromSub(r)) return false;
  if (subAssigned(r) && !isKey(r)) return false;
  return true;
}
/* the customer-visible default for a NEW row (the CRM, the PDF import, a template) */
function defaultCustVisible(r){ return fromSub(r) ? false : (subAssigned(r) && !isKey(r) ? false : true); }

/* ── the job's schedule mode: 📌 Strict (hold these days) / 〰 Relaxed (target dates) ── */
const GO_ST = /^(active|in[ _-]?progress)$/i;   /* "active" — an Approved job is not active yet */
function jobActive(p){ return GO_ST.test(s(p && p.status)); }
function modeOf(p){ const m = low(p && p.schedMode); if (m === 'strict' || m === 'relaxed') return m; return jobActive(p) ? 'strict' : 'relaxed'; }

/* ── the customer's 📅 Your job schedule: today … +14 days (+ in progress), neutral titles, one "Estimated completion" line ── */
const DONE_T = /\b(substantial(ly)? complet\w*|final complet\w*|completion|project (end|finish|complete)|finish date|end date|job (end|complete))\b/i;
function windowOf(today){ return { from: today, to: addDays(today, 14) }; }
function inWindow(x, w){ const d = ymd(x.date), e = ymd(x.end) || d; return !!d && e >= w.from && d <= w.to; }
/* steps: [{ name, date, end, done?, tent?, key? }] (already only what the customer may see) → the 2-week list + estDone */
function custWindow(steps, today, opt){
  opt = opt || {};
  const w = windowOf(today), seen = {};
  let est = '';
  arr(steps).forEach(function(x){ const e = ymd(x.end) || ymd(x.date); if (x.completion && e && (!est || e > est)) est = e; });
  if (!est) arr(steps).forEach(function(x){ const e = ymd(x.end) || ymd(x.date); if (e && (!est || e > est)) est = e; });   /* no completion entry: the last day on the schedule */
  const l = arr(steps).filter(function(x){ return inWindow(x, w); }).filter(function(x){ const k = low(x.name) + '|' + ymd(x.date); if (seen[k]) return false; seen[k] = 1; return true; })
    .map(function(x){ const o = { name: x.name, date: ymd(x.date), end: ymd(x.end) && ymd(x.end) > ymd(x.date) ? ymd(x.end) : '', done: false }; if (x.tent && opt.relaxed) o.tent = true; return o; })
    .sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  const i = l.findIndex(function(x){ return !x.done; }); if (i >= 0) l[i].now = true;
  return { steps: l, estDone: est && est > w.to ? est : '' };
}
function isCompletion(r){ return DONE_T.test(s(r && (r.title || r.name))) || r && r._autoBookend === 'finish'; }

/* ── the sub's 📅 Your schedule on <job>: their rows + the job's key dates (one timeline) ── */
function rowIsMine(r, sub, isSubFn){ if (s(r.subId)) return s(r.subId) === s(sub.id); return typeof isSubFn === 'function' ? isSubFn({ name: r.vendor || r.sub || r.assignee }, sub) : false; }
function neutral(t, names){
  t = s(t);
  (Array.isArray(names) ? names : []).forEach(function(n){ n = s(n); if (n.length < 3) return; t = t.replace(new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s)?\\b", 'gi'), ' '); });
  return t.replace(/^[\s🔨⚠]+/, '').replace(/\s*([—–\-:|,]\s*)+$/g, '').replace(/^\s*[—–\-:|,]+\s*/, '').replace(/\s+/g, ' ').trim();
}
function otherNames(p, data, sub){
  const out = [];
  arr(p && p.subs).forEach(function(x){ [x.name, x.company, x.sub, x.vendor].forEach(function(v){ v = s(v); if (v && low(v) !== low(sub && sub.name) && low(v) !== low(sub && sub.company)) out.push(v); }); });
  arr(data && data.vendors).concat(arr(data && data.subs)).forEach(function(v){ if (v && s(v.id) !== s(sub && sub.id)) [v.name, v.company].forEach(function(n){ n = s(n); if (n.length >= 4) out.push(n); }); });
  return out.sort(function(a, b){ return b.length - a.length; });
}
function reqOut(q){ return q ? { id: q.id, kind: q.kind, status: q.status, to: q.to || null, reason: s(q.reason), note: s(q.note), at: q.at, decidedAt: s(q.decidedAt) } : null; }
function subView(data, p, sub, reqList, today, isSubFn){
  const pid = s(p.id), names = otherNames(p, data, sub), reqs = arr(reqList).filter(function(q){ return s(q.pid) === pid && s(q.subId) === s(sub.id); });
  const latest = {}; reqs.forEach(function(q){ const k = s(q.rowId); if (!latest[k] || s(q.at) > s(latest[k].at)) latest[k] = q; });
  const confirmed = {}; reqs.forEach(function(q){ if (q.kind === 'confirm' && q.status === 'confirmed') confirmed[s(q.rowId)] = q; });
  const rows = [];
  arr(data.schedule).forEach(function(r){
    if (!live(r) || pidOf(r) !== pid || !startOf(r)) return;
    const mine = rowIsMine(r, sub, isSubFn), key = isKey(r) && !subAssigned(r);
    if (!mine && !key) return;
    if (mine && fromSub(r) && s(r.subEntryId)) return;   /* their own SUBSCHED entries are on "My schedule for this job" */
    const q = latest[s(r.id)];
    rows.push({ id: clip(r.id, 90), date: startOf(r), end: endOf(r) !== startOf(r) ? endOf(r) : '', time: mine ? clip(r.time, 10) : '', title: clip(mine ? neutral(r.title, names) : neutral(r.title, names.concat([s(sub.name), s(sub.company)])), 160) || 'Job milestone',
      mine: mine, key: !mine && key, tent: isTent(r), canAct: mine && endOf(r) >= today,
      req: q && q.status === 'pending' ? reqOut(q) : (q && q.kind !== 'confirm' && q.status !== 'pending' && s(q.decidedAt) >= addDays(today, -14) ? reqOut(q) : null),
      confirmed: !!confirmed[s(r.id)] });
  });
  rows.sort(function(a, b){ return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
  return { job: s(p.name), color: jobColor(pid), mode: modeOf(p), today: today, rows: rows };
}

/* ── requests (server-only store gc_sched_req: { v:1, list:{ id: req } }) ── */
function listOf(v){ return v && typeof v === 'object' && v.list && typeof v.list === 'object' && !Array.isArray(v.list) ? v.list : {}; }
function newId(){ return 'SQ' + Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex'); }
/* "⚠ Zedd Drywall can't make Tue 12/8 — proposes Thu 12/10" */
function flagText(q){
  const who = s(q.who) || 'Sub', from = md(q.from && q.from.date), to = q.to && q.to.date ? md(q.to.date) + (q.to.end && q.to.end !== q.to.date ? '–' + md(q.to.end) : '') : '';
  if (q.kind === 'cant') return '⚠ ' + who + ' can\'t make ' + from + (to ? ' — proposes ' + to : '');
  if (q.kind === 'propose') return '⚠ ' + who + ' proposes ' + to + ' instead of ' + from;
  if (q.kind === 'cust') return '⚠ ' + who + ' (customer) asks to move ' + from + (to ? ' to ' + to : '');
  return '⚠ ' + who + ' — ' + from;
}
const MSG = {
  en: { day: 'Pick a date (today or later).', end: 'The last day must be on or after the first day.', why: 'Type the reason (a few words).', gone: 'That day is not on your schedule any more — reload the job.',
    mine: 'That day is not one of yours.', past: 'That day has passed — message your PM.', dup: 'You already sent a change for this day — your PM has it.', busy: 'GrayCo\'s schedule was busy — try again.' },
  es: { day: 'Escoja una fecha (hoy o después).', end: 'El último día debe ser igual o después del primero.', why: 'Escriba la razón (unas palabras).', gone: 'Ese día ya no está en su calendario — vuelva a abrir el trabajo.',
    mine: 'Ese día no es suyo.', past: 'Ese día ya pasó — mándele un mensaje a su PM.', dup: 'Ya mandó un cambio para este día — su PM lo tiene.', busy: 'El calendario de GrayCo estaba ocupado — intente otra vez.' }
};
function msg(L, k){ return (MSG[L === 'es' ? 'es' : 'en'][k]) || MSG.en[k] || k; }
/* patch SUBQUIET: when the work starts (a { date, time? } slot → ISO, Central ~7 AM when no time) — for the sub-notice gate's 72-hour rule */
function workAtOf(slot){ const d = s(slot && slot.date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''; return d + 'T13:00:00Z'; }
function isWeekend(today){ const w = new Date(s(today) + 'T12:00:00Z').getUTCDay(); return w === 0 || w === 6; }

/* the To-Do for the PM (one per request; urgent on a Strict job's "can't be there") */
function todoFor(q, pm, at){
  const urgent = q.urgent === true;
  return { id: 'schedreq_' + q.id, kind: 'sched_req', label: clip(q.flag + (q.job ? ' — ' + q.job : ''), 240),
    note: [q.title ? 'Entry: ' + q.title + ' (' + md(q.from && q.from.date) + ')' : '', q.reason ? 'Why: ' + q.reason : '', q.mode === 'strict' ? '📌 Strict dates on this job.' : '〰 Relaxed dates on this job.',
      q.key ? 'This moves a key date the customer sees.' : '', 'Job page → 📅 Schedule changes: ✅ Approve · 📅 Pick another date · ✖ Decline.'].filter(Boolean).join('\n'),
    assignees: pm && pm.email && /@/.test(pm.email) ? [low(pm.email)] : [], urgency: urgent ? 'urgent' : 'normal', priority: urgent ? 'high' : 'normal',
    pid: s(q.pid), subId: s(q.subId), schedReqId: q.id, addedBy: q.by === 'customer' ? 'Customer portal' : 'Sub portal', addedAt: at, createdAt: at, updatedAt: at, done: false };
}
/* true = a new To-Do was written · 'have' = it was there already (once per id) · false = could not write */
async function todoPut(core, t){
  const r = await core.kvListUpdate('gc_office_tasks', function(l){ const i = l.findIndex(function(x){ return x && s(x.id) === t.id; });
    if (i > -1) return { list: null, result: 'have' }; l.push(t); return { list: l, result: 'new', check: function(a){ return a.some(function(x){ return x && s(x.id) === t.id; }); } }; });
  return r.ok ? (r.result === 'have' ? 'have' : true) : false;
}
async function todoDone(core, id, by){
  try { await core.kvListUpdate('gc_office_tasks', function(l){ const i = l.findIndex(function(x){ return x && s(x.id) === id; }); if (i < 0 || l[i].done === true) return null;
    l[i] = Object.assign({}, l[i], { done: true, doneBy: by, doneAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); return { list: l }; }); } catch (e) {}
}
async function tellPm(deps, q, p, texted){
  const at = new Date().toISOString(), out = {};
  let pm = null; try { pm = deps.pmOf(p); } catch (x) {}
  const t = todoFor(q, pm, at);
  try { out.todo = !!(await todoPut(deps.core(), t)); } catch (x) { out.todo = false; }
  if (!texted && pm && pm.email && /@/.test(pm.email)) { try { out.push = await deps.core().pushTo([low(pm.email)], { title: t.label.slice(0, 120), body: (q.reason || t.note.split('\n')[0]).slice(0, 160), tag: t.id }); } catch (x) {} }
  return out;
}

/* ── conflicts: double-booked sub · a dependency that slipped · (missedRun) a confirmed day with no check-in by noon ── */
function issuesOf(sched, today, opt){
  opt = opt || {};
  const rows = arr(sched).filter(function(r){ return live(r) && !isTent(r) && startOf(r) && endOf(r) >= today; });
  const out = [], bySubDay = {};
  rows.forEach(function(r){
    const sid = s(r.subId); if (!sid) return;
    for (let d = startOf(r), i = 0; d <= endOf(r) && i < 92; d = addDays(d, 1), i++) { const k = sid + '|' + d; (bySubDay[k] = bySubDay[k] || []).push(r); }
  });
  Object.keys(bySubDay).forEach(function(k){
    const l = bySubDay[k], pids = Array.from(new Set(l.map(pidOf))).sort(); if (pids.length < 2) return;
    const [sid, d] = k.split('|');
    out.push({ kind: 'double', key: 'double|' + sid + '|' + d + '|' + pids.join(','), subId: sid, date: d, pids: pids, rowIds: l.map(function(r){ return s(r.id); }),
      who: s(l[0].vendor || l[0].subName || l[0].sub) || 'A sub', text: '⚠ ' + (s(l[0].vendor || l[0].subName || l[0].sub) || 'A sub') + ' is double-booked ' + md(d) + ' (' + pids.length + ' jobs)' });
  });
  const byId = {}; arr(sched).forEach(function(r){ if (r && r.id) byId[s(r.id)] = r; });
  rows.forEach(function(r){
    const dep = s(r.dependsOn || r.after || r.predecessor); if (!dep || !byId[dep] || !live(byId[dep])) return;
    const pe = endOf(byId[dep]); if (pe && pe >= startOf(r)) out.push({ kind: 'dep', key: 'dep|' + s(r.id) + '|' + pe, pid: pidOf(r), rowIds: [s(r.id), dep], date: startOf(r),
      text: '⚠ ' + clip(s(byId[dep].title), 60) + ' now ends ' + md(pe) + ' — "' + clip(s(r.title), 60) + '" starts ' + md(startOf(r)) });
  });
  return out.filter(function(x){ return !opt.subId || x.subId === opt.subId; });
}
async function noticeIssues(deps, data, issues){
  const core = deps.core(), at = new Date().toISOString(), made = [];
  for (const x of arr(issues)) {
    const pid = s(x.pid || (x.pids && x.pids[0])), p = arr(data.projects).find(function(j){ return s(j.id) === pid; }) || {};
    let pm = null; try { pm = deps.pmOf(p); } catch (e) {}
    const strict = modeOf(p) === 'strict' && x.kind !== 'dep';
    const t = { id: 'schedissue_' + hash(x.key), kind: 'sched_issue', label: clip(x.text + (p.name ? ' — ' + p.name : ''), 240), note: 'Job page → 📅 Schedule changes. ' + (x.kind === 'double' ? 'The same sub is on more than one job that day.' : x.kind === 'missed' ? 'No check-in or daily log by noon on a confirmed day.' : 'A dependency slipped.'),
      assignees: pm && pm.email && /@/.test(pm.email) ? [low(pm.email)] : [], urgency: strict ? 'urgent' : 'normal', priority: strict ? 'high' : 'normal', pid: pid, subId: s(x.subId), schedIssue: x.key, addedBy: 'Schedule check', addedAt: at, createdAt: at, updatedAt: at, done: false };
    let ok = false; try { ok = await todoPut(core, t); } catch (e) {}
    const isNew = ok === true;
    if (isNew && pm && pm.email && /@/.test(pm.email)) { try { await core.pushTo([low(pm.email)], { title: t.label.slice(0, 120), body: t.note.slice(0, 160), tag: t.id }); } catch (e) {} }
    if (isNew) made.push(t.id);
  }
  return made;
}

/* patch SCHEDREVIEW (owner 12/13, decision 2): a sub's change request is also ONE card on the Approvals inbox (the job's PM). With a
   proposed date, Approve there moves the row (the same staff 'approve' below, handler _lib/schedreview.js); without one, the card opens
   the job (📅 Pick another date / ✖ Decline there). Deciding in the job closes the card. */
async function reqCard(deps, q, p){
  let pm = null; try { pm = deps.pmOf(p); } catch (x) {}
  const pmEmail = pm && /@/.test(s(pm.email)) ? low(pm.email) : '';
  return require('./apprinbox.js').addCard({ key: 'schedreq:' + q.id, kind: 'sub_sched_change', title: clip(q.flag.replace(/^⚠ /, '📅 '), 160), sub: clip((q.job || '') + (q.reason ? ' · ' + q.reason : ''), 120), jobId: s(q.pid),
    roles: pmEmail ? ['pm'] : ['pm', 'admin'], pmEmail: pmEmail, link: '#job=' + encodeURIComponent(s(q.pid)), where: 'Job → 📅 Schedule changes',
    onApprove: q.to ? 'Moves the entry to ' + md(q.to.date) + ' on the company schedule and tells the sub in their portal' : 'No date proposed — open the job → 📅 Schedule changes to pick a date or decline',
    handler: q.to ? 'schedreview.js' : '', meta: { what: 'schedreq', reqId: q.id } });
}

/* ── the sub: p-sched-req { projectId, rowId, kind: propose | cant | confirm, date?, end?, reason?, lang } ── */
async function partner(ctx, body, deps){
  body = body || {};
  const p = deps.jobOf(ctx, body.projectId), sub = ctx.sub, today = deps.today(), L = body.lang === 'es' ? 'es' : 'en';
  const op = s(body.op) || (s(body.kind) ? 'send' : 'list');
  const data = ctx.data;
  if (op === 'list') return { ok: true, view: subView(data, p, sub, Object.values(listOf(await deps.kv.kvGet(KEY))), today, deps.rowIsSub) };
  const kind = s(body.kind); if (!/^(propose|cant|confirm)$/.test(kind)) throw deps.Fail(400, 'Bad request');
  const row = arr(data.schedule).find(function(r){ return r && s(r.id) === s(body.rowId) && pidOf(r) === s(p.id); });
  if (!row || !live(row)) throw deps.Fail(404, msg(L, 'gone'));
  if (!rowIsMine(row, sub, deps.rowIsSub)) throw deps.Fail(403, msg(L, 'mine'));
  if (endOf(row) < today) throw deps.Fail(409, msg(L, 'past'));
  const reason = clip(String(body.reason == null ? '' : body.reason).replace(/\s+/g, ' '), 500);
  let to = null;
  if (kind === 'propose' || (kind === 'cant' && s(body.date))) {
    const d = s(body.date); if (!okDay(d) || d < today) throw deps.Fail(400, msg(L, 'day'));
    let e = s(body.end); if (e && (!okDay(e) || e < d)) throw deps.Fail(400, msg(L, 'end')); if (!e) e = addDays(d, span(startOf(row), endOf(row)));
    to = { date: d, end: e };
  }
  if (kind !== 'confirm' && reason.length < 3) throw deps.Fail(400, msg(L, 'why'));
  const mode = modeOf(p), now = new Date().toISOString();
  const q = { id: newId(), pid: s(p.id), job: clip(p.name, 120), rowId: s(row.id), title: clip(neutral(row.title, []), 160), subId: s(sub.id), who: s(sub.company || sub.name), by: 'sub', kind: kind,
    from: { date: startOf(row), end: endOf(row) }, to: to, reason: reason, mode: mode, key: isKey(row), custVisible: custVisible(row), lang: L, at: now, urgent: kind === 'cant' && mode === 'strict',
    status: kind === 'confirm' ? 'confirmed' : 'pending' };
  q.flag = flagText(q);
  let dup = false, err = null;
  try {
    await deps.kv.kvCas(KEY, function(v){
      v = v && typeof v === 'object' && !Array.isArray(v) ? v : { v: 1, list: {} }; const l = listOf(v); v.list = l; dup = false;
      const cut = addDays(today, -KEEP_DAYS);
      Object.keys(l).forEach(function(k){ const x = l[k]; if (x && s(x.at).slice(0, 10) < cut) { x.archived = true; } });   /* archive, never purge */
      const open = Object.values(l).find(function(x){ return x && x.rowId === q.rowId && x.subId === q.subId && x.status === 'pending' && !x.archived; });
      if (open && kind !== 'confirm') { dup = true; return undefined; }
      if (kind === 'confirm' && Object.values(l).some(function(x){ return x && x.rowId === q.rowId && x.subId === q.subId && x.kind === 'confirm' && x.from && x.from.date === q.from.date; })) { dup = true; return undefined; }
      l[q.id] = q; return v;
    });
  } catch (x) { err = x; }
  if (err) throw deps.Fail(503, msg(L, 'busy'));
  if (dup && kind !== 'confirm') throw deps.Fail(409, msg(L, 'dup'));
  if (!dup) {
    try { await deps.addEvent('schedreq', sub, s(p.id), { reqId: q.id, kind: kind, rowId: q.rowId, from: q.from, to: q.to, reason: reason, flag: q.flag }); } catch (x) {}
    if (kind !== 'confirm') {
      try { await tellPm(deps, q, p); } catch (x) {}
      try { await reqCard(deps, q, p); } catch (x) {}   /* patch SCHEDREVIEW: the PM's Approvals card */
      try { await deps.msgInsert(p.id, 's:' + sub.id, 'them', s(sub.contact || sub.name), (L === 'es' ? '📅 Cambio pedido: ' : '📅 Change asked: ') + q.flag.replace(/^⚠ /, '') + (reason ? ' — ' + reason : ''), [], { notify: false }); } catch (x) {}
    }
  }
  try { const iss = issuesOf(data.schedule, today, { subId: s(sub.id) }); if (iss.length) await noticeIssues(deps, data, iss); } catch (x) {}
  const v2 = Object.values(listOf(await deps.kv.kvGet(KEY)));
  return { ok: true, req: reqOut(q), view: subView(data, p, sub, v2, today, deps.rowIsSub) };
}

/* ── the customer: c-sched-req { projectId, rowName, date, reason } — a pending request to the PM, never a direct edit ── */
async function customer(p, body, deps){
  body = body || {};
  const today = deps.today(), d = s(body.date), reason = clip(body.reason, 500);
  if (!okDay(d) || d < today) throw deps.Fail(400, 'Pick a date (today or later).');
  if (reason.length < 3) throw deps.Fail(400, 'Type the reason (a few words).');
  const nm = low(body.rowName), row = arr(deps.data.schedule).find(function(r){ return live(r) && pidOf(r) === s(p.id) && custVisible(r) && (s(r.id) === s(body.rowId) || (nm && low(neutral(r.title, [])).indexOf(nm) > -1)); });
  if (!row) throw deps.Fail(404, 'That date is not on your schedule any more.');
  const q = { id: newId(), pid: s(p.id), job: clip(p.name, 120), rowId: s(row.id), title: clip(neutral(row.title, []), 160), subId: '', who: s(p.client).split(/\s+/)[0] || 'Customer', by: 'customer', kind: 'cust',
    from: { date: startOf(row), end: endOf(row) }, to: { date: d, end: addDays(d, span(startOf(row), endOf(row))) }, reason: reason, mode: modeOf(p), key: isKey(row), custVisible: true, at: new Date().toISOString(), status: 'pending' };
  q.flag = flagText(q);
  await deps.kv.kvCas(KEY, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : { v: 1, list: {} }; v.list = listOf(v); v.list[q.id] = q; return v; });
  /* patch PORTALREPLY: in the job's portal thread and on the PM's phone (his decision posts there too); the To-Do as before */
  let told = null; try { told = await require('./portalsaid.js').said(p, '📅 Can we move "' + q.title + '" from ' + md(q.from.date) + ' to ' + md(d) + '? ' + reason, {}); } catch (x) {}
  try { await tellPm(deps, q, p, !!(told && told.pmTold)); } catch (x) {}
  return { ok: true, req: reqOut(q) };
}

/* ── staff: s-sched-req { op: list | approve | pick | decline | issues, id, date, end, note, pid } ── */
function moveRow(r, to, who, why, at){
  const len = span(startOf(r), endOf(r)), d = to.date, e = to.end && to.end >= d ? to.end : addDays(d, len);
  const n = Object.assign({}, r, { date: d, updatedAt: at, movedBy: who, movedAt: at, moveWhy: clip(why, 300) });
  if (r.endDateSch != null || e !== d) n.endDateSch = e !== d ? e : '';
  if (r.endDate != null) n.endDate = e;
  if (r.days != null) n.days = span(d, e) + 1;
  delete n.schedReq;
  return n;
}
async function staff(body, who, me, deps){
  body = body || {};
  const op = s(body.op) || 'list', today = deps.today(), core = deps.core();
  if (op === 'list') {
    const l = Object.values(listOf(await deps.kv.kvGet(KEY))).filter(function(q){ return q && !q.archived && (!s(body.pid) || s(q.pid) === s(body.pid)) && (q.status === 'pending' || s(q.decidedAt || q.at) >= addDays(today, -30)); })
      .sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 200);
    return { ok: true, today: today, reqs: l };
  }
  if (op === 'issues') {   /* the CRM found these when its schedule changed — one To-Do per issue (the server keeps "once") */
    const data = await deps.crmData(); const iss = issuesOf(data.schedule, today);
    return { ok: true, issues: iss, made: await noticeIssues(deps, data, iss) };
  }
  if (op === 'notice') {   /* the CRM's one in-app notice to the job's PM (e.g. "Brinkley schedule is now firm — 14 entries from …") — once per id */
    const data = await deps.crmData(), p = arr(data.projects).find(function(j){ return s(j.id) === s(body.pid); });
    if (!p || !/^[a-z0-9_-]{4,80}$/i.test(s(body.id))) throw deps.Fail(400, 'Bad request');
    let pm = null; try { pm = deps.pmOf(p); } catch (e) {}
    const at = new Date().toISOString(), t = { id: 'schednote_' + s(body.id), kind: 'sched_notice', label: clip(body.label, 240), note: clip(body.note, 1000), assignees: pm && pm.email && /@/.test(pm.email) ? [low(pm.email)] : [],
      urgency: 'normal', priority: 'normal', pid: s(p.id), addedBy: me || 'Schedule', addedAt: at, createdAt: at, updatedAt: at, done: false };
    return { ok: true, made: (await todoPut(core, t)) === true };
  }
  if (!/^(approve|pick|decline)$/.test(op)) throw deps.Fail(400, 'Bad request');
  const id = s(body.id); if (!/^SQ[a-z0-9]{6,40}$/.test(id)) throw deps.Fail(400, 'Bad request');
  const cur = listOf(await deps.kv.kvGet(KEY))[id];
  if (!cur) throw deps.Fail(404, 'That schedule change is gone.');
  if (cur.status !== 'pending') throw deps.Fail(409, 'That change was already ' + cur.status + (cur.decidedBy ? ' by ' + cur.decidedBy : '') + '.');
  const note = clip(body.note, 500);
  let to = cur.to;
  if (op === 'pick') { const d = s(body.date); if (!okDay(d)) throw deps.Fail(400, 'Pick the date.'); const e = s(body.end); to = { date: d, end: okDay(e) && e >= d ? e : addDays(d, span(cur.from.date, cur.from.end || cur.from.date)) }; }
  if (op === 'approve' && !to) throw deps.Fail(400, 'They did not propose a date — 📅 Pick another date instead.');
  if (op !== 'decline' && cur.subId && deps.holdCheck) await deps.holdCheck(cur.subId);   /* patch SUBREVIEW: an expired COI on an active job → no new date for that sub */
  if (op === 'decline' && note.length < 3) throw deps.Fail(400, 'Type a short note for them (it goes to their portal thread).');
  const at = new Date().toISOString();
  let moved = null, old = null, onHold = false;
  if (op !== 'decline') {
    const why = (cur.kind === 'cust' ? 'Customer asked' : (cur.who || 'Sub') + (cur.kind === 'cant' ? ' can\'t make it' : ' proposed')) + (cur.reason ? ': ' + cur.reason : '') + (note ? ' — ' + note : '');
    const w = await core.kvListUpdate('schedule', function(l){ const i = l.findIndex(function(r){ return r && s(r.id) === s(cur.rowId); }); if (i < 0) return null;
      if (require('./schedvis.js').isHeld(l[i])) { onHold = true; return null; }   /* SCHEDHOLD: nobody is told a new day for a job on hold */
      old = l[i]; l[i] = moveRow(l[i], to, me, why, at); moved = l[i]; return { list: l, check: function(a){ return a.some(function(r){ return r && s(r.id) === s(cur.rowId) && s(r.date) === to.date; }); } }; });
    if (onHold) throw deps.Fail(409, 'This job is on hold, so its schedule is too. Set the job back to Active first.');
    if (!w.ok || !moved) throw deps.Fail(w.ok ? 404 : 503, w.ok ? 'That schedule entry is gone from the schedule.' : 'The schedule was busy — try again.');
    try {
      const changes = [{ f: 'date', from: startOf(old), to: startOf(moved) }]; if (endOf(old) !== endOf(moved)) changes.push({ f: 'endDate', from: endOf(old), to: endOf(moved) });
      const h = { id: 'SH' + hash(cur.id + '|' + op), pid: s(cur.pid), at: at, kind: 'changed', how: 'approval', by: me, byEmail: low(who && who.email), title: s(old.title), rowIds: [s(old.id)], changes: changes, why: why,
        text: s(old.title) + ': ' + md(startOf(old)) + ' → ' + md(startOf(moved)) + ' (' + why + ')', reqId: cur.id };
      await core.kvListUpdate(HIST, function(l){ if (l.some(function(x){ return x && x.id === h.id; })) return null; return { list: l.concat([h]) }; });
    } catch (e) {}
    try { await histArchive(core); } catch (e) {}   /* patch FOLLOWFIX: the live history stays small — old entries move to the archive */
  }
  let done = null;
  await deps.kv.kvCas(KEY, function(v){ const q = listOf(v)[id]; if (!q || q.status !== 'pending') { done = null; return undefined; }
    q.status = op === 'decline' ? 'declined' : 'approved'; q.decidedBy = me; q.decidedAt = at; q.note = note; if (op !== 'decline') q.final = to; q.how = op; done = Object.assign({}, q); return v; });
  if (!done) throw deps.Fail(409, 'That change was already decided.');
  await todoDone(core, 'schedreq_' + id, me);
  if (!body.fromCard) { try { await require('./apprinbox.js').resolveCard('schedreq:' + id, op === 'decline' ? 'rejected' : 'approved', 'decided in 📅 Schedule changes', me); } catch (e) {} }   /* patch SCHEDREVIEW */
  /* the sub / customer is told in their portal thread (no e-mail or text to a sub on a weekend — the thread only) */
  const es = cur.lang === 'es', dd = to ? md(to.date) + (to.end && to.end !== to.date ? '–' + md(to.end) : '') : '';
  const words = op === 'decline' ? (es ? '📅 GrayCo no aprobó el cambio de "' : '📅 GrayCo did not approve the change to "') + cur.title + '" (' + md(cur.from.date) + (es ? '): ' : '): ') + note + (es ? ' — el día se queda igual.' : ' — the day stays as it was.')
    : (es ? '📅 GrayCo aprobó: "' : '📅 GrayCo approved: "') + cur.title + '" ' + (es ? 'ahora es ' : 'is now ') + dd + '.' + (note ? ' ' + note : '');
  try { if (cur.by === 'customer') await deps.msgInsert(cur.pid, 'c', 'gc', me, words, []); else if (cur.subId) await deps.msgInsert(cur.pid, 's:' + cur.subId, 'gc', me, words, [], { notify: !isWeekend(today), kind: 'schedule_change', ctx: { workAt: workAtOf(op === 'decline' || !to || s(cur.from && cur.from.date) < s(to.date) ? cur.from : to) } }); } catch (e) {}   /* patch SUBQUIET: urgent only for work within 72 h */
  /* a customer-visible date moved → the PM gets a one-tap "Tell the customer" draft (never sent by itself) */
  let names = []; try { const dp = deps.data || {}, pj = arr(dp.projects).find(function(j){ return s(j.id) === s(cur.pid); }) || {}; names = otherNames(pj, dp, {}); } catch (e) {}
  const custDraft = op !== 'decline' && cur.by !== 'customer' && moved && custVisible(moved) ? 'Schedule update: ' + neutral(moved.title, names) + ' is now ' + dd + '.' : '';   /* never a sub's name */
  return { ok: true, req: done, row: moved ? { id: moved.id, date: moved.date, endDateSch: moved.endDateSch || '', title: moved.title } : null, custDraft: custDraft };
}

/* ── patch FOLLOWFIX: the schedule change history is archived, never purged ──────────────────────────────────────────
   gc_sched_history (every schedule change: who, when, old → new, why — written here and by the CRM page, patch VOICESCHED)
   grew without bound. It keeps the entries of the last HIST_LIVE_DAYS days (the newest HIST_LIVE_MAX at most) live; older
   ones MOVE to gc_sched_history_archive_<year of the entry> (one copy per id). The archive is written and read back first;
   only the entries confirmed there leave the live list, so a failed or busy write moves nothing and loses nothing. */
const HIST = 'gc_sched_history', HIST_ARCH = 'gc_sched_history_archive_', HIST_LIVE_DAYS = 365, HIST_LIVE_MAX = 3000;
function histYear(h){ const y = s(h && h.at).slice(0, 4); return /^\d{4}$/.test(y) ? y : 'undated'; }
function histOld(list, nowMs){
  const cut = new Date((nowMs || Date.now()) - HIST_LIVE_DAYS * 864e5).toISOString();
  const ok = list.filter(function(h){ return h && typeof h === 'object' && s(h.id); });
  const byNew = ok.slice().sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
  const keep = {}; byNew.slice(0, HIST_LIVE_MAX).forEach(function(h){ if (s(h.at) >= cut) keep[s(h.id)] = 1; });
  return ok.filter(function(h){ return !keep[s(h.id)]; });
}
async function histArchive(core, nowMs){
  const cur = await core.kvListRead(HIST); if (!cur) return { ok: false, error: 'unreadable' };
  const old = histOld(cur.list, nowMs); if (!old.length) return { ok: true, moved: 0, live: cur.list.length };
  const byYear = {}; old.forEach(function(h){ (byYear[histYear(h)] = byYear[histYear(h)] || []).push(h); });
  const safe = {};
  for (const y of Object.keys(byYear).sort()) {
    const items = byYear[y], key = HIST_ARCH + y;
    const has = function(l){ const ids = {}; l.forEach(function(x){ if (x && x.id) ids[s(x.id)] = 1; }); return items.every(function(h){ return ids[s(h.id)]; }); };
    const w = await core.kvListUpdate(key, function(l){
      const ids = {}; l.forEach(function(x){ if (x && x.id) ids[s(x.id)] = 1; });
      const add = items.filter(function(h){ return !ids[s(h.id)]; });
      return add.length ? { list: l.concat(add).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }), check: has } : null;
    });
    if (!w || !w.ok || !has(w.list || [])) continue;   /* not confirmed in the archive: these stay live */
    items.forEach(function(h){ safe[s(h.id)] = 1; });
  }
  if (!Object.keys(safe).length) return { ok: false, moved: 0, error: 'archive busy' };
  const r = await core.kvListUpdate(HIST, function(l){
    const next = l.filter(function(h){ return !(h && safe[s(h.id)]); });
    return next.length === l.length ? null : { list: next, check: function(l2){ return !l2.some(function(h){ return h && safe[s(h.id)]; }); } };
  });
  return { ok: !!(r && r.ok), moved: r && r.ok && !r.unchanged ? Object.keys(safe).length : 0, live: r && r.list ? r.list.length : cur.list.length };
}

/* ── the 15-minute clock (sub-texts-scheduled.js): a CONFIRMED day with no check-in / daily log by noon (Central) → once ── */
async function missedRun(deps){
  const now = deps.wall(Date.now()); if (now.hour < 12) return { skipped: 'before noon' };
  const today = now.day, data = await deps.crmData();
  const conf = Object.values(listOf(await deps.kv.kvGet(KEY))).filter(function(q){ return q && q.kind === 'confirm' && q.status === 'confirmed' && !q.archived; });
  const issues = [];
  for (const q of conf) {
    const r = arr(data.schedule).find(function(x){ return x && s(x.id) === s(q.rowId); }); if (!r || !live(r) || startOf(r) > today || endOf(r) < today) continue;
    let ev = []; try { ev = await deps.dbGet('gc_sub_event', 'select=id,kind,created_at&sub_id=eq.' + encodeURIComponent(q.subId) + '&project_id=eq.' + encodeURIComponent(q.pid) + '&kind=in.(checkin,progress,photos)&created_at=gt.' + encodeURIComponent(today + 'T00:00:00')); } catch (e) { continue; }
    if (arr(ev).length) continue;
    issues.push({ kind: 'missed', key: 'missed|' + q.subId + '|' + q.pid + '|' + today, pid: q.pid, subId: q.subId, date: today, rowIds: [s(r.id)], text: '⚠ ' + (q.who || 'Sub') + ' has not checked in on a confirmed day (' + md(today) + ')' });
  }
  return { made: issues.length ? await noticeIssues(deps, data, issues) : [], n: issues.length };
}

module.exports = { KEY, PALETTE, jobColor, isKey, fromSub, subAssigned, custVisible, defaultCustVisible, modeOf, jobActive, isTent, live, custWindow, isCompletion, subView, flagText, issuesOf, noticeIssues,
  partner, customer, staff, missedRun, reqCard, otherNames, moveRow, neutral, md, addDays, todoFor, histArchive, histOld, HIST, HIST_ARCH, HIST_LIVE_DAYS, HIST_LIVE_MAX };
