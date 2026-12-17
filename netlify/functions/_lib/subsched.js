/* ============================================================================
   GrayCo — "📅 MY SCHEDULE FOR THIS JOB" (patch SUBSCHED).   netlify/functions/_lib/subsched.js

   Owner (11/12): "on the sub portal have where the subs can click the schedule they will do for the job when they get the
   job and that schedule will update our company schedule automatically whenever a sub enters his schedule in there with
   address, PO and task if they want."

   A sub on a job (the job's sub row, or a scope sent to them — the portal's own rule, partnerCtx) adds one or more
   entries on the job page: start date, end date (or number of days), Saturday / Sunday or not, start time (optional),
   the task (prefilled with their trade / scope), crew size and notes (optional). The job's address and PO go with it
   (read-only, from the job). They edit / cancel an entry until its first day starts (Central time).

   Where it lives: gc_kv-style key 'gc_sub_sched' in the server-only store (bid-inbox _lib kvCas — the same store as the
   sub's busy days, gc_x10_subavail): { v: 1, list: { <entry id>: entry } }. The sub's entry is the truth:
     · every save / cancel files a gc_sub_event 'sched' (the job's activity line in the CRM, and the CRM looks again at once);
     · the CRM (index.html patch SUBSCHED) asks for the entries (staff action s-sched op list) every minute and keeps ONE
       schedule item per entry day ("🔨 <Sub company> — <task>", the job, address, PO, time, source "Sub portal", the sub's
       id) — an edit moves / changes those same items, a cancel removes them; a staff edit of one is put back (staff use
       ✅ Confirm or 📨 Ask to move, which writes to the sub through the portal messages);
     · the job's PM gets a To-Do (gc_office_tasks, one per entry, replaced on each change) and a phone push.
   Nothing here touches the CRM's own lists. Pure helpers + the two action handlers (deps injected by portal-access.js).

   patch SCHEDREVIEW (owner 12/13, decision 2): EVERY sub pick and EVERY sub change waits for the PM's approval. Nothing a sub enters
   goes on the company schedule until the PM approves:
     · a new entry is saved with appr 'pending' — the staff list gives it status 'pending' (the CRM page's SUBSCHED module only files
       status 'active' entries, so it is NOT on the schedule) and the sub sees "⏳ Waiting for your PM";
     · a change / cancel of an APPROVED entry is kept as entry.prop (the approved days stay on the schedule as they are) until decided;
     · each pick / change is ONE card on the Approvals inbox (_lib/apprinbox.js addCard, kind sub_sched_pick, the job's PM; handler
       _lib/schedreview.js) — Approve there, or in Schedule → 📅 Sub schedules: ✅ Approve · 📅 Move (approve on other days) · ✖ Decline;
     · entries saved before this build (no appr) count as approved (they were already on the schedule).
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_sched';
const MAX_DAYS = 60, MAX_SPAN = 92, MAX_PER_JOB = 20, MAX_PER_SUB = 200, KEEP_DAYS = 120;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n) : t; }
function okDay(v){ if (!/^\d{4}-\d{2}-\d{2}$/.test(s(v))) return false; const d = new Date(s(v) + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s(v); }
function addDays(d, n){ const t = new Date(s(d) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function wd(d){ return new Date(s(d) + 'T12:00:00Z').getUTCDay(); }
function spanOf(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }

/* the work days of an entry: start … end; Saturday / Sunday in between only when "weekends" is on (the start and end
   days are always theirs — they picked them) */
function daysOf(start, end, weekends){
  if (!okDay(start)) return [];
  if (!okDay(end) || end < start) end = start;
  const out = [];
  for (let d = start, i = 0; d <= end && i <= MAX_SPAN; d = addDays(d, 1), i++) {
    const w = wd(d);
    if (!weekends && (w === 0 || w === 6) && d !== start && d !== end) continue;
    out.push(d);
  }
  return out.slice(0, MAX_DAYS);
}
/* "number of days" → the end date (work days; weekends counted only when on) */
function endFromCount(start, n, weekends){
  n = Math.max(1, Math.min(MAX_DAYS, Math.round(Number(n) || 1)));
  let d = start, c = 1;
  while (c < n) { d = addDays(d, 1); const w = wd(d); if (weekends || (w !== 0 && w !== 6)) c++; if (spanOf(start, d) > MAX_SPAN) break; }
  return d;
}

const MSG = {
  en: { start: 'Pick the first day (today or later).', end: 'The last day must be on or after the first day.', span: 'One entry can cover at most ' + MAX_DAYS + ' work days — add another entry for more.',
    time: 'Enter the start time like 7:30 AM, or leave it blank.', task: 'Type the task (what you will do).', crew: 'Crew size is a number from 1 to 99 (or leave it blank).',
    gone: 'That entry is not here any more. Reload the job.', started: 'This one has started — message your PM to change it.', tooMany: 'That is a lot of entries on one job — message your PM.',
    busy: 'GrayCo\'s schedule was busy — try again.', estEnd: 'Pick the estimated finish (on or after the start).' },
  es: { start: 'Escoja el primer día (hoy o después).', end: 'El último día debe ser igual o después del primer día.', span: 'Una entrada puede tener como máximo ' + MAX_DAYS + ' días de trabajo — agregue otra entrada para más.',
    time: 'Escriba la hora de inicio, como 7:30 AM, o déjela en blanco.', task: 'Escriba la tarea (lo que va a hacer).', crew: 'El tamaño del equipo es un número de 1 a 99 (o déjelo en blanco).',
    gone: 'Esa entrada ya no está. Vuelva a abrir el trabajo.', started: 'Esta ya empezó — mándele un mensaje a su PM para cambiarla.', tooMany: 'Son muchas entradas en un trabajo — mándele un mensaje a su PM.',
    busy: 'El calendario de GrayCo estaba ocupado — intente otra vez.', estEnd: 'Escoja el fin estimado (igual o después del inicio).' }
};
function msg(lang, k){ return (MSG[lang === 'es' ? 'es' : 'en'][k]) || MSG.en[k] || k; }
function hhmm(v){ const t = s(v); if (!t) return ''; const m = /^(\d{1,2}):(\d{2})$/.exec(t); if (!m) return null; const h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return null; return String(h).padStart(2, '0') + ':' + m[2]; }
function time12(v){ const m = /^(\d{2}):(\d{2})$/.exec(s(v)); if (!m) return ''; let h = +m[1]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; }

/* the sub's form → the entry's fields, or { error } */
function clean(body, o){
  body = body || {}; o = o || {};
  const L = o.lang, today = s(o.today);
  const start = s(body.start);
  if (!okDay(start) || start < today) return { error: msg(L, 'start') };
  const est = body.est === true || body.mode === 'range';   /* patch SUBEST (owner 12/17): "Estimated start → Estimated finish" for a sub who does not plan day by day */
  const weekends = est ? false : body.weekends === true;
  let end = s(body.end);
  if (est && (!okDay(end) || end < start)) return { error: msg(L, 'estEnd') };
  if (!end && body.days != null && s(body.days) !== '') end = endFromCount(start, body.days, weekends);
  if (!end) end = start;
  if (!okDay(end) || end < start) return { error: msg(L, 'end') };
  if (spanOf(start, end) > MAX_SPAN) return { error: msg(L, 'span') };
  const days = daysOf(start, end, weekends);
  if (!days.length || days[days.length - 1] !== end) return { error: msg(L, 'span') };
  const time = hhmm(body.time); if (time === null) return { error: msg(L, 'time') };
  const task = clip(String(body.task == null ? '' : body.task).replace(/\s+/g, ' '), 120); if (task.length < 2) return { error: msg(L, 'task') };
  let crew = '';
  if (body.crew != null && s(body.crew) !== '') { const n = Number(s(body.crew)); if (!(n >= 1 && n <= 99) || Math.round(n) !== n) return { error: msg(L, 'crew') }; crew = n; }
  return { start, end, weekends, days, time, task, crew, notes: clip(body.notes, 500), est: est };
}
/* an entry can be changed / cancelled until its first day starts (Central) */
function editable(e, today){ return !!e && e.status === 'active' && s(e.start) > s(today); }
/* patch SCHEDREVIEW: the approval state — 'approved' (on the schedule) · 'pending' (waits for the PM, not on it) · 'declined' */
function apprOf(e){ return e && (e.appr === 'pending' || e.appr === 'declined') ? e.appr : 'approved'; }
const PROP_F = ['start', 'end', 'weekends', 'days', 'time', 'task', 'crew', 'notes', 'est'];
function sameAs(e, f){ return PROP_F.every(function(k){ return JSON.stringify(e[k] == null ? '' : e[k]) === JSON.stringify(f[k] == null ? '' : f[k]); }); }
function cardKey(e){ return 'subsched:' + s(e.id) + ':' + (Number(e.v) || 1); }
function datesLine(e){
  const f = function(d){ const x = new Date(d + 'T12:00:00Z'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); };
  if (e.est) return 'est. ' + f(e.start) + ' → ' + f(e.end || e.start) + (e.time ? ' from ' + time12(e.time) : '');   /* patch SUBEST */
  return f(e.start) + (e.end && e.end !== e.start ? '–' + f(e.end) : '') + ' (' + (e.days || []).length + ' day' + ((e.days || []).length === 1 ? '' : 's') + ')' + (e.time ? ' from ' + time12(e.time) : '');
}
/* what the sub sees of an entry (the same fields back; GrayCo's confirmation / move request in plain words) */
function out(e, today){
  return { id: e.id, pid: e.pid, start: e.start, end: e.end, days: (e.days || []).slice(), weekends: !!e.weekends, time: e.time || '', task: e.task, crew: e.crew === '' || e.crew == null ? '' : e.crew,
    notes: e.notes || '', address: e.address || '', po: e.po || '', status: e.status, editable: editable(e, today), updatedAt: e.updatedAt,
    confirmed: e.confirmed ? { by: s(e.confirmed.by), at: s(e.confirmed.at) } : null, moveAsk: e.moveAsk ? { by: s(e.moveAsk.by), at: s(e.moveAsk.at), text: clip(e.moveAsk.text, 600) } : null,
    est: !!e.est, appr: apprOf(e), prop: propOut(e.prop), declined: e.declined ? { by: s(e.declined.by), at: s(e.declined.at), note: clip(e.declined.note, 500) } : null };   /* patch SCHEDREVIEW */
}
function propOut(p){ if (!p || typeof p !== 'object') return null; if (p.cancel) return { cancel: true, at: s(p.at) }; return { start: s(p.start), end: s(p.end), days: (p.days || []).slice(), weekends: !!p.weekends, time: s(p.time), task: s(p.task), crew: p.crew === '' || p.crew == null ? '' : p.crew, notes: s(p.notes), est: !!p.est, at: s(p.at) }; }
/* patch SCHEDREVIEW: what the CRM page files on the company schedule — only APPROVED days (a pending pick is status 'pending', so the
   page's SUBSCHED module files nothing for it; an approved entry with a change waiting keeps its approved days) */
function staffOut(e, today){
  const o = Object.assign(out(e, today), { subId: s(e.subId), subName: s(e.subName), contact: s(e.contact), job: s(e.job), v: Number(e.v) || 1, dayV: e.dayV || {}, companyId: s(e.companyId), cancelledAt: s(e.cancelledAt), cardKey: s(e.cardKey) });
  if (o.status === 'active' && o.appr !== 'approved') o.status = o.appr;   /* 'pending' / 'declined' — not on the schedule */
  o.waiting = o.appr === 'pending' || !!o.prop;
  return o;
}
function listOf(v){ return v && typeof v === 'object' && v.list && typeof v.list === 'object' && !Array.isArray(v.list) ? v.list : {}; }
function prune(list, today){ const cut = addDays(today, -KEEP_DAYS); Object.keys(list).forEach(function(k){ const e = list[k]; if (!e || s(e.end || e.start) < cut) delete list[k]; }); return list; }
function newId(){ return 'SS' + Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex'); }

/* patch SUBSCHED2: another trade on the same job on one of these days ("Demo Paint Co Mon 12/21") — '' when none */
function conflictOf(e, schedule){
  const days = (e.prop && !e.prop.cancel ? e.prop.days : e.days) || [], hit = {};
  (Array.isArray(schedule) ? schedule : []).forEach(function(x){
    if (!x || x.deleted === true || x.scope === 'personal' || s(x.pid) !== s(e.pid) || days.indexOf(s(x.date).slice(0, 10)) < 0) return;
    if (s(x.subEntryId) === s(e.id) || (s(x.subId) && s(x.subId) === s(e.subId))) return;
    const who = s(x.vendor || x.sub); if (!who || low(who) === low(e.subName)) return;
    hit[who] = 1;
  });
  return Object.keys(hit).slice(0, 3).join(', ');
}
/* the PM's To-Do — one per entry, replaced on every change (the same id) */
function todoFor(e, op, pm, at){
  const who = s(e.subName) || 'Sub';
  const P = e.prop && !e.prop.cancel ? e.prop : null, shown = P ? Object.assign({}, e, P) : e;
  const label = '📅 ' + who + (op === 'cancel' ? ' asks to cancel ' : op === 'update' ? ' asks to move ' : ' picked ') + e.task + ' ' + datesLine(shown) + (e.job ? ' — ' + e.job : '') + ' — waits for your approval';
  const note = [op === 'cancel' ? 'Asked in the sub portal to cancel these days — they stay on the schedule until you approve.' : 'Entered in the sub portal — NOT on the company schedule until you approve it (✅ Approvals, or Schedule → 📅 Sub schedules).',
    e.address ? 'Address: ' + e.address : '', e.po ? 'PO: ' + e.po : '', e.crew ? 'Crew: ' + e.crew : '', e.notes ? 'Notes: ' + e.notes : '',
    'Approvals: ✅ Approve · Schedule → 📅 Sub schedules: ✅ Approve · 📅 Move · ✖ Decline.'].filter(Boolean).join('\n');
  return { id: 'subsched_' + e.id, kind: 'sub_sched', label: clip(label, 240), note: note, assignees: pm && pm.email ? [low(pm.email)] : [], urgency: 'normal', priority: 'normal',
    pid: s(e.pid), subId: s(e.subId), addedBy: 'Sub portal', addedAt: at, createdAt: at, updatedAt: at, done: false };
}
async function tellPm(deps, e, op, p){
  const at = new Date().toISOString(), out = {};
  let pm = null; try { pm = deps.pmOf(p); } catch (x) {}
  const t = todoFor(e, op, pm, at);
  try { const C = deps.core(); out.todo = (await C.kvListUpdate('gc_office_tasks', function(l){ const i = l.findIndex(function(x){ return x && s(x.id) === t.id; });
    if (i > -1) { if (l[i].label === t.label && l[i].done !== true) return null; l[i] = Object.assign({}, l[i], t); } else l.push(t);
    return { list: l, check: function(a){ return a.some(function(x){ return x && s(x.id) === t.id && x.label === t.label; }); } }; })).ok; } catch (x) { out.todo = false; }
  /* patch SUBSCHED2 (owner 12/17): the job's PM / APM / super get a 🔔 in the CRM (never a text) — "📅 Sub scheduled — <Sub company>", with
     any other trade booked on the same day flagged */
  if (deps.bell && deps.crew) { try { const cf = conflictOf(e, deps.schedule ? deps.schedule() : []); out.bell = await deps.bell(deps.crew(p), { kind: 'sub_sched', key: 'subsched:' + e.id + ':' + (Number(e.v) || 1),
    title: clip('📅 Sub scheduled — ' + (s(e.subName) || 'Sub') + ((e.prop && !e.prop.cancel ? e.prop.est : e.est) ? ' (est.)' : '') + ' — ' + (e.job || '') + ' — ' + datesLine(e.prop && !e.prop.cancel ? Object.assign({}, e, e.prop) : e) + (op === 'cancel' ? ' (asks to cancel)' : ''), 140),
    body: clip((cf ? '⚠ Same day as ' + cf + '. ' : '') + 'Waits for the PM: ✅ Approvals, or Schedule → 📅 Sub schedules.', 240), link: '#job=' + encodeURIComponent(s(e.pid)) }); } catch (x) {} }
  if (pm && pm.email && /@/.test(pm.email)) { try { out.push = await deps.core().pushTo([low(pm.email)], { title: t.label.slice(0, 120), body: t.note.split('\n')[0], tag: t.id }); } catch (x) {} }
  return out;
}

/* ── patch SCHEDREVIEW: ONE Approvals card per pick / change (the job's PM; Owner / Admin see it under "all") ── */
function IB(){ return require('./apprinbox.js'); }
async function cardSync(deps, e, how, p, oldKey){
  if (oldKey && oldKey !== s(e.cardKey)) { try { await IB().resolveCard(oldKey, 'done', 'changed again by the sub'); } catch (x) {} }
  if (!e.cardKey) return null;
  let pm = null; try { pm = deps.pmOf(p); } catch (x) {}
  const pmEmail = pm && /@/.test(s(pm.email)) ? low(pm.email) : '';
  const P = e.prop && !e.prop.cancel ? e.prop : null, who = s(e.subName) || 'Sub';
  const title = e.prop && e.prop.cancel ? '📅 ' + who + ' asks to cancel ' + e.task + ' (' + datesLine(e) + ')'
    : P ? '📅 ' + who + ' asks to move ' + e.task + ': ' + datesLine(e) + ' → ' + datesLine(Object.assign({}, e, P))
    : '📅 ' + who + ' picked ' + e.task + ' — ' + datesLine(e);
  return IB().addCard({ key: e.cardKey, kind: 'sub_sched_pick', title: clip(title, 160), sub: clip((function(){ let cf = ''; try { cf = conflictOf(e, deps.schedule ? deps.schedule() : []); } catch (x) {} return (cf ? '⚠ same day as ' + cf + ' · ' : ''); })() + (e.job || s(p && p.name)) + (e.crew ? ' · crew ' + e.crew : ''), 120), jobId: s(e.pid),
    roles: pmEmail ? ['pm'] : ['pm', 'admin'], pmEmail: pmEmail, link: '#job=' + encodeURIComponent(s(e.pid)), where: 'Schedule → 📅 Sub schedules',
    onApprove: e.prop && e.prop.cancel ? 'Takes these days off the company schedule and tells the sub in their portal'
      : P ? 'Moves the sub\'s days on the company schedule and tells the sub in their portal' : 'Puts these days on the company schedule and tells the sub in their portal (Move or Decline: Schedule → 📅 Sub schedules)',
    handler: 'schedreview.js', meta: { what: 'subsched', entryId: s(e.id), v: Number(e.v) || 1 } });
}
/* ── patch SCHEDREVIEW: the PM decides — approve (optionally on other days = "move") · decline (with a note) ── */
async function decide(body, me, deps){
  const op = s(body.op), id = s(body.id), today = deps.today(), now = new Date().toISOString();
  if (!/^SS[a-z0-9]{6,40}$/.test(id)) throw deps.Fail(400, 'Bad request');
  let mv = null;
  if (op === 'approve' && s(body.start)) {
    mv = clean({ start: body.start, end: body.end, weekends: body.weekends === true, time: body.time, task: 'move', crew: '' }, { today: today, lang: 'en' });   /* only the dates are used */
    if (mv.error) throw deps.Fail(400, mv.error);
  }
  const note = clip(body.note, 500);
  if (op === 'decline' && note.length < 3) throw deps.Fail(400, 'Type a short note for the sub (it goes to their portal thread).');
  let hit = null, err = null, was = null;
  await deps.kv.kvCas(KEY, function(v){
    const list = listOf(v), e = list[id]; err = null; hit = null;
    if (!e || e.status !== 'active') { err = deps.Fail(404, 'That sub schedule entry is gone (cancelled by the sub?).'); return undefined; }
    if (!(apprOf(e) === 'pending' || e.prop)) { err = deps.Fail(409, 'Nothing is waiting on this entry any more.'); return undefined; }
    was = Object.assign({}, e, { prop: e.prop ? Object.assign({}, e.prop) : null });
    const nv = (Number(e.v) || 0) + 1;
    if (op === 'decline') {
      if (apprOf(e) === 'pending') { e.appr = 'declined'; e.declined = { by: me, at: now, note: note }; }
      else e.prop = null;   /* the change is declined: the approved days stay */
    } else if (e.prop && e.prop.cancel && !mv) { e.status = 'cancelled'; e.cancelledAt = now; e.prop = null; }
    else {
      const f = mv ? Object.assign({}, e.prop && !e.prop.cancel ? e.prop : e, { start: mv.start, end: mv.end, days: mv.days, weekends: mv.weekends, time: mv.time || (e.prop && e.prop.time) || e.time || '' })
        : (e.prop && !e.prop.cancel ? e.prop : null);
      if (f) { const dv = {}; f.days.forEach(function(d){ dv[d] = (e.dayV && e.dayV[d] && apprOf(e) === 'approved' && (e.days || []).indexOf(d) > -1) ? e.dayV[d] : nv; }); e.dayV = dv; PROP_F.forEach(function(k){ if (f[k] !== undefined) e[k] = f[k]; }); }
      e.appr = 'approved'; e.prop = null; e.declined = null; e.confirmed = { by: me, at: now }; e.moveAsk = null;
    }
    e.v = nv; e.cardKey = ''; e.staffAt = now; e.decidedBy = me; e.decidedAt = now; v.list[id] = e; hit = Object.assign({}, e); return v;
  });
  if (err) throw err;
  if (!hit) throw deps.Fail(503, 'GrayCo\'s schedule was busy — try again.');
  if (was && was.cardKey && !body.fromCard) { try { await IB().resolveCard(was.cardKey, op === 'decline' ? 'rejected' : 'approved', (op === 'decline' ? 'declined' : 'approved') + ' in 📅 Sub schedules', me); } catch (x) {} }
  try { const C = deps.core(); await C.kvListUpdate('gc_office_tasks', function(l){ const i = l.findIndex(function(x){ return x && s(x.id) === 'subsched_' + id; }); if (i < 0 || l[i].done === true) return null;
    l[i] = Object.assign({}, l[i], { done: true, doneBy: me, doneAt: now, updatedAt: now }); return { list: l }; }); } catch (x) {}
  const es = hit.lang === 'es';
  const words = op === 'decline'
    ? (es ? '📅 GrayCo no aprobó "' : '📅 GrayCo did not approve "') + hit.task + '" (' + datesLine(was.prop && !was.prop.cancel ? Object.assign({}, was, was.prop) : was) + '): ' + note + (apprOf(was) === 'approved' ? (es ? ' — sus días aprobados se quedan igual.' : ' — your approved days stay as they were.') : '')
    : hit.status === 'cancelled' ? (es ? '📅 GrayCo aprobó cancelar "' : '📅 GrayCo approved cancelling "') + hit.task + '" (' + datesLine(was) + ').'
    : (es ? '📅 GrayCo aprobó "' : '📅 GrayCo approved "') + hit.task + '" (' + datesLine(hit) + ')' + (mv ? (es ? ' — en otros días que su PM escogió.' : ' — on the days your PM picked.') : '.') + (note ? ' ' + note : '');
  try { await deps.msgInsert(hit.pid, 's:' + hit.subId, 'gc', me, words, [], { kind: 'schedule_change', ctx: { workAt: /^\d{4}-\d{2}-\d{2}/.test(s(hit.start)) ? s(hit.start) + 'T13:00:00Z' : '' } }); } catch (x) {}
  return { ok: true, entry: staffOut(hit, today) };
}

/* ── the sub: p-sched { projectId, op: list | save | cancel, id?, … } ── */
async function partner(ctx, body, deps){
  body = body || {};
  const p = deps.jobOf(ctx, body.projectId);   /* 404 "That job is not one of yours." — only jobs this sub is on */
  const sub = ctx.sub, today = deps.today(), L = body.lang === 'es' ? 'es' : 'en', op = s(body.op) || 'list';
  const pid = s(p.id), sid = s(sub.id);
  const mine = function(list){ return Object.keys(list).map(function(k){ return list[k]; }).filter(function(e){ return e && s(e.subId) === sid && s(e.pid) === pid && e.status === 'active'; })
    .sort(function(a, b){ return (a.start + a.time).localeCompare(b.start + b.time); }); };
  const r = deps.rowFor(p, sub) || {};
  const job = { address: s(p.address || p.jobAddress), po: deps.poOf(p), task: clip(s(r.trade) || s(r.scopeTitle) || s(sub.trade || sub.cat), 120) };
  if (op === 'list') { const v = await deps.kv.kvGet(KEY); return { ok: true, today: today, job: job, entries: mine(listOf(v)).map(function(e){ return out(e, today); }) }; }
  if (op !== 'save' && op !== 'cancel') throw deps.Fail(400, 'Bad request');
  let f = null;
  if (op === 'save') { f = clean(body, { today: today, lang: L }); if (f.error) throw deps.Fail(400, f.error); }
  const now = new Date().toISOString();
  let saved = null, how = op === 'cancel' ? 'cancel' : 'add', err = null, oldKey = '';
  try {
    await deps.kv.kvCas(KEY, function(v){
      v = v && typeof v === 'object' && !Array.isArray(v) ? v : { v: 1, list: {} }; v.list = prune(listOf(v), today); err = null;
      let e = null;
      if (body.id) {
        e = v.list[s(body.id)];
        if (!e || s(e.subId) !== sid || s(e.pid) !== pid || e.status !== 'active') { err = deps.Fail(404, msg(L, 'gone')); return undefined; }
        if (!editable(e, today)) { err = deps.Fail(409, msg(L, 'started')); return undefined; }
        e = Object.assign({}, e);
      } else {
        if (op === 'cancel') { err = deps.Fail(404, msg(L, 'gone')); return undefined; }
        const all = Object.keys(v.list).map(function(k){ return v.list[k]; }).filter(function(x){ return x && s(x.subId) === sid && x.status === 'active'; });
        if (all.filter(function(x){ return s(x.pid) === pid; }).length >= MAX_PER_JOB || all.length >= MAX_PER_SUB) { err = deps.Fail(429, msg(L, 'tooMany')); return undefined; }
        e = { id: newId(), subId: sid, pid: pid, status: 'active', v: 0, createdAt: now, dayV: {} };
      }
      const nv = (Number(e.v) || 0) + 1, ap = body.id ? apprOf(e) : 'pending';
      /* patch SCHEDREVIEW: nothing the sub enters changes the company schedule — an approved entry keeps its days and the change waits
         (e.prop); a pending / declined one is simply re-entered and waits again */
      if (op === 'cancel') {
        if (ap === 'approved') e.prop = { cancel: true, at: now };
        else { e.status = 'cancelled'; e.cancelledAt = now; e.prop = null; }
      } else {
        if (body.id) how = 'update';
        if (ap === 'approved') e.prop = sameAs(e, f) ? null : Object.assign({}, f, { days: f.days.slice(), at: now });
        else {
          const dv = {}; f.days.forEach(function(d){ dv[d] = nv; }); e.dayV = dv;
          Object.assign(e, f); e.appr = 'pending'; e.declined = null; e.confirmed = null; e.moveAsk = null; e.prop = null;
        }
      }
      oldKey = s(e.cardKey);
      e.cardKey = e.status === 'active' && (apprOf(e) === 'pending' || e.prop) ? cardKey({ id: e.id, v: nv }) : '';
      e.v = nv; e.updatedAt = now; e.subName = s(sub.company || sub.name); e.contact = s(sub.contact || sub.name); e.lang = L;
      e.job = clip(p.name, 120); e.address = job.address; e.po = job.po; e.companyId = s(p.companyId) || '';
      v.list[e.id] = e; saved = e; return v;
    });
  } catch (x) { throw deps.Fail(503, msg(L, 'busy')); }
  if (err) throw err;
  if (!saved) throw deps.Fail(503, msg(L, 'busy'));
  try { await deps.addEvent('sched', sub, pid, { op: how, entryId: saved.id, v: saved.v, task: saved.task, start: saved.start, end: saved.end, days: saved.days.length, time: saved.time, line: datesLine(saved) }); } catch (x) {}
  if (saved.cardKey) { try { await tellPm(deps, saved, how, p); } catch (x) {} }
  try { await cardSync(deps, saved, how, p, oldKey); } catch (x) {}   /* patch SCHEDREVIEW: the PM's Approvals card */
  const v2 = await deps.kv.kvGet(KEY);
  return { ok: true, today: today, job: job, entry: out(saved, today), op: how, entries: mine(listOf(v2)).map(function(e){ return out(e, today); }) };
}

/* ── staff: s-sched { op: list | confirm | move, id, text } ── */
async function staff(body, who, me, deps){
  body = body || {};
  const op = s(body.op) || 'list', today = deps.today();
  if (op === 'list') {
    const cut = addDays(today, -14), list = listOf(await deps.kv.kvGet(KEY));
    const entries = Object.keys(list).map(function(k){ return list[k]; }).filter(function(e){ return e && (s(e.end) >= cut || s(e.updatedAt).slice(0, 10) >= cut); })
      .map(function(e){ return staffOut(e, today); });   /* patch SCHEDREVIEW: a pending pick is status 'pending' (not filed on the schedule) */
    return { ok: true, today: today, entries: entries };
  }
  if (op === 'approve' || op === 'decline') return decide(body, me, deps);   /* patch SCHEDREVIEW */
  if (op !== 'confirm' && op !== 'move' && op !== 'unconfirm') throw deps.Fail(400, 'Bad request');
  const id = s(body.id); if (!/^SS[a-z0-9]{6,40}$/.test(id)) throw deps.Fail(400, 'Bad request');
  const text = clip(body.text, 600);
  if (op === 'move' && text.length < 3) throw deps.Fail(400, 'Type what day / time works for GrayCo (it goes to the sub in their portal messages).');
  const now = new Date().toISOString(); let hit = null;
  if (op === 'confirm') { const e0 = listOf(await deps.kv.kvGet(KEY))[id]; if (e0 && apprOf(e0) !== 'approved') throw deps.Fail(409, 'Approve it first (✅ Approve) — it is not on the schedule yet.'); }   /* patch SCHEDREVIEW */
  await deps.kv.kvCas(KEY, function(v){
    const list = listOf(v), e = list[id]; if (!e || e.status !== 'active') { hit = null; return undefined; }
    if (op === 'confirm') e.confirmed = { by: me, at: now };
    if (op === 'unconfirm') e.confirmed = null;
    if (op === 'move') { e.moveAsk = { by: me, at: now, text: text }; e.confirmed = null; }
    e.staffAt = now; hit = Object.assign({}, e); return v;
  });
  if (!hit) throw deps.Fail(404, 'That sub schedule entry is gone (cancelled by the sub?).');
  if (op === 'confirm') {   /* patch SUBTHREAD: ✅ confirmed → a line in the sub's thread on the job */
    const es = hit.lang === 'es';
    try { await deps.msgInsert(hit.pid, 's:' + hit.subId, 'gc', me, (es ? '📅 GrayCo confirmó su horario: "' : '📅 GrayCo confirmed your schedule: "') + hit.task + '" (' + datesLine(hit) + ').', []); } catch (e) {}
  }
  if (op === 'move') {
    const es = hit.lang === 'es';
    const words = (es ? '📅 GrayCo le pide mover "' : '📅 GrayCo asks you to move "') + hit.task + '" (' + datesLine(hit) + '): ' + text + (es ? ' — cámbielo en Mi horario para este trabajo.' : ' — change it under "My schedule for this job".');
    await deps.msgInsert(hit.pid, 's:' + hit.subId, 'gc', me, words, [], { kind: 'schedule_change', ctx: { workAt: /^\d{4}-\d{2}-\d{2}/.test(String(hit.start || hit.date || '')) ? String(hit.start || hit.date).slice(0, 10) + 'T13:00:00Z' : '' } });   /* patch SUBQUIET: a move asked for work within 72 h is urgent */
  }
  return { ok: true, entry: staffOut(hit, today) };
}

module.exports = { conflictOf, KEY, MAX_DAYS, daysOf, endFromCount, clean, editable, datesLine, out, todoFor, partner, staff, hhmm, time12, msg, apprOf, staffOut, decide, cardKey, cardSync };
