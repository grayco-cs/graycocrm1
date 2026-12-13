/* ── GrayCo — THE SUBMITTAL LOG (patch SUBMITTALS) ──────────────────────────────────────────────────────────────────────
   Per job: spec-section numbers (09 29 00-01), title, type (product data / shop drawing / sample / closeout), the responsible sub,
   required-by date (from the job's schedule when linked), status (Open → Submitted → Under review → Approved / Approved as noted /
   Revise & resubmit / Rejected), revisions, reviewer, files, history, a pin on a plan sheet (and later a PlanBuilder element / room).
   The rules are in /submittal-core.js (shared with the CRM page). Built on the RFI pattern of _lib/gcp.js.

   Stores (service-only: the Lead Inbox's table gc_lead_inbox_kv through bid-inbox kvCas — never synced to a browser):
     gc_submittals__<pid>   { items: [ submittal ], log: [ { at, who, what } ] }        one row per job
     gc_submittals_index    { v: 1, rows: { '<pid>|<id>': core.indexRow(item) } }       the PM list + the sub's list read this
   Nothing is ever deleted: 🗄 Archive / ♻ Restore.

   Who may do what (by role and job assignment, never a name):
     · every active CRM staff member (not the Marketing profile) sees the log;
     · adding / changing / reviewing: an admin, the office, a staff role that is a PM / APM / superintendent / estimator, or the
       person assigned to that job as PM / APM / super;
     · a subcontractor (the bid / sub portal sign-in linked to a CRM sub record): ONLY the submittals where they are the responsible
       sub — list, upload their files, submit / resubmit. Never another sub's submittal, never staff notes, the reviewer, prices.
   Notifications: a sub's submission → the job's PM / APM: a bell (silent) and a phone push that goes through _lib/staffpush.js, so
   quiet hours hold it (employees 6 PM – 7 AM, Owners until 9 PM). Nothing is ever sent to a customer. Nothing is e-mailed.
   ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
'use strict';
const crypto = require('crypto');
const C = require('../../../submittal-core.js');
const K_IDX = 'gc_submittals_index';
const PID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
function K_JOB(pid){ return 'gc_submittals__' + s(pid); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const clip = C.clip, ymd = C.ymd;
function uid(p){ return p + '_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }
function E(code, error){ return { code: code, ok: false, error: error }; }

/* ── the real dependencies (tests pass their own) ── */
function realDeps(){
  const L = function(){ return require('../bid-inbox.js')._lib; };
  const P = function(){ return require('../portal.js')._core; };
  return {
    now: function(){ return Date.now(); },
    kvGet: function(k){ return L().kvGet(k); },
    kvCas: function(k, f){ return L().kvCas(k, f); },
    crmData: function(){ return P().crmData(true); },
    schedule: async function(){ try { return arr((await P().kvRead(['schedule'])).schedule); } catch (e) { return []; } },
    subs: async function(){ try { const v = await P().kvRead(['subs', 'vendors']); return arr(v.subs).concat(arr(v.vendors).filter(function(r){ return r && r.isSub === true; })); } catch (e) { return []; } },
    signRefs: function(refs){ return P().signRefs(refs); },
    signSub: async function(path){
      const url = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      const r = await fetch(url + '/storage/v1/object/sign/subportal-files/' + s(path).split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) });
      if (!r.ok) return ''; const j = await r.json().catch(function(){ return {}; }); return j && j.signedURL ? url + '/storage/v1' + j.signedURL : '';
    },
    push: function(emails, payload){ return require('./staffpush.js').send(emails, payload); },   /* quiet hours: staffpush holds it (staffquiet) */
    bell: function(emails, o){ return require('./stafftext.js').bell(emails, o); },
    isAdmin: function(who){ return require('./staff-role.js').isAdmin(who); },
    isOffice: function(who){ return require('./staff-role.js').isOfficeOrAdmin(who); },
    owners: function(data){ try { return require('./owners.js').admins(data && data.users, null).map(function(x){ return low(x.email); }).filter(Boolean); } catch (e) { return []; } }
  };
}

/* ── the job and its people ── */
function findProject(data, pid){
  const gone = arr(data && data.gc_deleted_projects).map(String);
  if (gone.indexOf(String(pid)) >= 0) return null;
  return arr(data && data.projects).find(function(p){ return p && s(p.id) === s(pid); }) || null;
}
function userByName(data, name){ const n = low(name); return n ? arr(data && data.users).find(function(u){ return u && low(u.name) === n && u.active !== false; }) || null : null; }
/* the job's PM / APM / super: { email, name, role } — by the job's own assignment fields */
function crewOf(data, p){
  const out = [];
  [['pm', p.pm || p.projectManager, p.pmEmail], ['apm', p.apm || p.assistantPm || p.apmName, p.apmEmail], ['super', p.super || p.superintendent, p.superEmail]].forEach(function(r){
    const u = userByName(data, r[1]); const e = low(r[2]) || low(u && u.email);
    if (e || s(r[1])) out.push({ role: r[0], name: s(r[1]) || s(u && u.name), email: e });
  });
  return out;
}
function onJob(who, data, p){ const me = low(who && who.email), nm = low(who && who.name); return crewOf(data, p).some(function(c){ return (me && c.email === me) || (nm && low(c.name) === nm); }); }
function marketing(who){ return low(who && who.role) === 'marketing' || low(who && who.profile) === 'marketing' || (who && who.marketing === true); }
function canSee(D, who){ return !!who && who.ok !== false && !marketing(who); }
function canEdit(D, who, data, p){
  if (!canSee(D, who)) return false;
  if (D.isAdmin(who) || D.isOffice(who)) return true;
  if (/project|\bpm\b|\bapm\b|super|estimat/i.test(s(who.role) + ' ' + s(who.profile))) return true;
  const u = arr(data && data.users).find(function(x){ return x && low(x.email) === low(who.email); });
  if (u && /project|\bpm\b|\bapm\b|super|estimat/i.test(s(u.role))) return true;
  return !!p && onJob(who, data, p);
}
function whoName(who){ return clip(s(who && who.name) || s(who && who.email), 80); }

/* ── storage ── */
async function jobGet(D, pid){ const v = obj(await D.kvGet(K_JOB(pid))); return { items: arr(v.items), log: arr(v.log) }; }
async function indexPut(D, items){
  const rows = {}; arr(items).forEach(function(x){ rows[s(x.pid) + '|' + s(x.id)] = C.indexRow(x); });
  await D.kvCas(K_IDX, function(v){
    const cur = obj(v); cur.v = 1; cur.rows = obj(cur.rows);
    let n = 0; Object.keys(rows).forEach(function(k){ if (JSON.stringify(cur.rows[k]) !== JSON.stringify(rows[k])) { cur.rows[k] = rows[k]; n++; } });
    return n ? cur : undefined;
  });
}
/* change one job's log: fn(state) returns a result (or an { error }); written back; the index follows */
async function mutate(D, pid, fn){
  let out, touched = [];
  await D.kvCas(K_JOB(pid), function(v){
    const st = obj(v); st.items = arr(st.items); st.log = arr(st.log);
    out = fn(st);
    if (out === undefined || (out && out.error)) return undefined;
    touched = arr(out && out.touched);
    st.log = st.log.slice(-400);
    return st;
  });
  if (out && !out.error && touched.length) { try { await indexPut(D, touched); } catch (e) {} }
  return out;
}
function hist(x, who, what, at){ x.history = arr(x.history).concat([{ at: at, who: clip(who, 80), what: clip(what, 300) }]).slice(-200); }
function logLine(st, who, what, at){ st.log = arr(st.log).concat([{ at: at, who: clip(who, 80), what: clip(what, 300) }]); }

/* the schedule date of a linked entry (the job's own rows, not deleted) */
function schedRows(rows, pid){
  return arr(rows).filter(function(x){ return x && s(x.pid || x.projectId || x.jobId) === s(pid) && x.deleted !== true && !x.archived && ymd(x.date || x.start); })
    .map(function(x){ return { id: s(x.id), title: clip(x.title || x.name || x.task, 90), date: ymd(x.date || x.start) }; })
    .sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}
function fromSchedule(items, rows){
  const by = {}; arr(rows).forEach(function(r){ by[r.id] = r; });
  let changed = [];
  arr(items).forEach(function(x){ if (!s(x.scheduleId)) return; const r = by[s(x.scheduleId)]; if (r && r.date && r.date !== ymd(x.requiredBy)) { x.requiredBy = r.date; x.scheduleTitle = r.title; changed.push(x); } });
  return changed;
}
function subName(subs, id){ const r = arr(subs).find(function(x){ return x && s(x.id) === s(id); }); return r ? clip(s(r.company) || s(r.name), 120) : ''; }
/* the subs to pick from: the job's own sub rows first, then every CRM sub */
function subChoices(p, subs){
  const seen = {}, out = [];
  arr(p && p.subs).forEach(function(x){ const id = s(x.vendorId || x.subId); if (!id || seen[id] || /^removed/i.test(s(x.status)) || s(x.removedAt)) return; seen[id] = 1; out.push({ id: id, name: clip(x.name || subName(subs, id), 120), trade: clip(x.trade, 60), onJob: true }); });
  arr(subs).forEach(function(r){ const id = s(r && r.id); if (!id || seen[id] || r.archived === true) return; seen[id] = 1; out.push({ id: id, name: clip(s(r.company) || s(r.name), 120), trade: clip(r.trade || r.cat, 60), onJob: false }); });
  return out.slice(0, 600);
}
/* what staff get for one submittal (everything but the storage paths) */
function staffOut(x){
  const o = JSON.parse(JSON.stringify(x));
  o.label = C.label(x); o.ball = C.ball(x); o.overdue = C.overdue(x); o.statusLabel = C.STATUS_LABEL[s(x.status) || 'open']; o.color = C.STATUS_COLOR[s(x.status) || 'open']; o.typeLabel = C.TYPE_LABEL[s(x.type)] || '';
  o.files = arr(x.files).map(function(f){ return { id: s(f.id), name: s(f.name), type: s(f.type), src: s(f.src), by: s(f.by), at: s(f.at), rev: +f.rev || 0, shareSub: f.shareSub === true, removed: !!f.removed }; });
  return o;
}
function fields(x, b, subs, rows, D){
  if (b.title !== undefined) x.title = clip(b.title, 160);
  if (b.type !== undefined) x.type = C.okType(b.type) ? s(b.type) : '';
  if (b.subId !== undefined) { x.subId = clip(b.subId, 80); x.subName = x.subId ? (subName(subs, x.subId) || clip(b.subName, 120)) : ''; }
  if (b.reviewer !== undefined) x.reviewer = clip(b.reviewer, 120);
  if (b.reviewDue !== undefined) x.reviewDue = ymd(b.reviewDue);
  if (b.notes !== undefined) x.notes = clip(b.notes, 4000);
  if (b.scheduleId !== undefined) { x.scheduleId = clip(b.scheduleId, 120); if (!x.scheduleId) x.scheduleTitle = ''; }
  if (b.requiredBy !== undefined && !s(x.scheduleId)) x.requiredBy = ymd(b.requiredBy);
  if (s(x.scheduleId)) { const r = arr(rows).find(function(y){ return y.id === s(x.scheduleId); }); if (r) { x.requiredBy = r.date; x.scheduleTitle = r.title; } }
}

/* ══ STAFF (CRM sign-in) ══ */
async function staffAct(D, who, b){
  b = b || {};
  const op = s(b.op);
  if (!canSee(D, who)) return E(403, 'The submittal log is for GrayCo staff.');
  const data = await D.crmData();
  const t = D.now(), at = new Date(t).toISOString(), today = C.centralToday(t), by = whoName(who);
  if (op === 'mine') {   /* the PM list: overdue / ball-in-court, my jobs (admins and the office: every job unless they ask for theirs) */
    const idx = obj(await D.kvGet(K_IDX)), rows = Object.keys(obj(idx.rows)).map(function(k){ return idx.rows[k]; });
    const all = (D.isAdmin(who) || D.isOffice(who)) && b.scope !== 'mine';
    const jobs = {}; const keep = rows.filter(function(r){
      const p = findProject(data, r.pid); if (!p) return false;
      if (!all && !onJob(who, data, p)) return false;
      jobs[r.pid] = { id: s(p.id), name: clip(p.name || p.client, 120), pm: clip(p.pm || p.projectManager, 80) }; return true; });
    const g = C.pmGroups(keep, today);
    ['overdue', 'gc', 'reviewer', 'sub', 'soon'].forEach(function(k){ g[k].forEach(function(r){ r.job = (jobs[r.pid] || {}).name || ''; }); });
    return { code: 200, ok: true, scope: all ? 'all' : 'mine', canAll: D.isAdmin(who) || D.isOffice(who), today: today, groups: g, jobs: jobs };
  }
  const pid = s(b.projectId);
  if (!PID_RE.test(pid)) return E(400, 'Open a job first.');
  const p = findProject(data, pid);
  if (!p) return E(404, 'That job is not in the cloud yet — wait a minute and try again.');
  const edit = canEdit(D, who, data, p);
  const rows = schedRows(await D.schedule(), pid);
  if (op === 'list' || op === 'pins') {
    let st = await jobGet(D, pid);
    const moved = fromSchedule(st.items, rows);
    if (moved.length) { await mutate(D, pid, function(s2){ const m = fromSchedule(s2.items, rows); return m.length ? { touched: m } : undefined; }); st = await jobGet(D, pid); }
    if (op === 'pins') return { code: 200, ok: true, pins: st.items.filter(function(x){ return !x.archived && x.pin && x.pin.sheetId; }).map(function(x){ return { id: s(x.id), label: C.label(x), title: s(x.title), status: s(x.status) || 'open', color: C.STATUS_COLOR[s(x.status) || 'open'], pin: x.pin }; }) };
    const subs = await D.subs();
    return { code: 200, ok: true, canEdit: edit, today: today, items: st.items.map(staffOut), log: st.log.slice(-60), schedule: rows.slice(0, 300), subs: subChoices(p, subs),
      types: C.TYPES, statuses: C.STATUSES, job: { id: s(p.id), name: clip(p.name, 120) } };
  }
  if (!edit) return E(403, 'Only the office, an admin, or the job\'s PM / APM / super can change submittals.');
  const subs = await D.subs();
  if (op === 'save') {   /* new (no id) or change fields */
    const id = s(b.id);
    if (!id) {
      const spec = C.normSpec(b.spec); if (!spec) return E(400, 'Enter the spec section, like 09 29 00.');
      if (!s(b.title)) return E(400, 'Give the submittal a title.');
      const r = await mutate(D, pid, function(st){
        const seq = C.nextSeq(st.items, spec);
        const x = { id: uid('SBM'), pid: pid, spec: spec, seq: seq, number: C.numberOf(spec, seq), status: 'open', rev: 0, revisions: [], files: [], history: [], pin: null, archived: false, createdAt: at, createdBy: by, updatedAt: at };
        fields(x, b, subs, rows, D); if (!x.type) x.type = 'product';
        hist(x, by, 'Created ' + x.number + ' — ' + x.title, at); logLine(st, by, x.number + ' created', at);
        st.items.push(x); return { item: x, touched: [x] };
      });
      return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(409, 'The log was busy — try again.');
    }
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'nf' };
      const before = JSON.stringify([x.title, x.type, x.subId, x.reviewer, x.requiredBy, x.reviewDue, x.scheduleId]);
      fields(x, b, subs, rows, D); x.updatedAt = at;
      if (before !== JSON.stringify([x.title, x.type, x.subId, x.reviewer, x.requiredBy, x.reviewDue, x.scheduleId])) hist(x, by, 'Details changed', at);
      return { item: x, touched: [x] };
    });
    return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(404, 'No such submittal.');
  }
  const id = s(b.id);
  if (op === 'status') {
    const to = s(b.status);
    if (!C.okStatus(to)) return E(400, 'Pick a status.');
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'No such submittal.' };
      if (x.archived) return { error: 'Restore it first.' };
      const from = s(x.status) || 'open';
      if (!C.canMove(from, to)) return { error: 'From ' + C.STATUS_LABEL[from] + ' it can go to: ' + C.NEXT[from].map(function(k){ return C.STATUS_LABEL[k]; }).join(', ') + '.' };
      const revs = x.revisions = arr(x.revisions);
      if (to === 'submitted') {   /* logged by GrayCo (paper / e-mail from the sub): a new revision when it comes back after a result */
        if (from === 'revise' || from === 'rejected') x.rev = (+x.rev || 0) + 1;
        if (!revs.some(function(r){ return +r.rev === +x.rev; })) revs.push({ rev: +x.rev || 0, submittedAt: at, submittedBy: by, via: 'crm', note: clip(b.note, 2000) });
      }
      if (C.RESULTS[to]) { const cur = revs.filter(function(r){ return +r.rev === (+x.rev || 0); })[0]; if (cur) { cur.result = to; cur.reviewedAt = at; cur.reviewedBy = by; cur.comments = clip(b.comments, 3000); } }
      x.status = to; x.updatedAt = at; if (to === 'review' && b.reviewDue !== undefined) x.reviewDue = ymd(b.reviewDue);
      hist(x, by, C.STATUS_LABEL[from] + ' → ' + C.STATUS_LABEL[to] + (s(b.comments) ? ': ' + clip(b.comments, 200) : ''), at); logLine(st, by, C.label(x) + ': ' + C.STATUS_LABEL[to], at);
      return { item: x, touched: [x] };
    });
    if (!r || r.error) return E(400, (r && r.error) || 'The log was busy — try again.');
    return { code: 200, ok: true, item: staffOut(r.item) };
  }
  if (op === 'attach') {   /* files already in the company file storage (W._gcStoreFile → sb: refs) */
    const files = arr(b.files).filter(function(f){ return f && /^sb:[A-Za-z0-9_.\-]+\/[A-Za-z0-9_.\-]+$/.test(s(f.ref)); }).slice(0, 20);
    if (!files.length) return E(400, 'No file to add.');
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'nf' };
      files.forEach(function(f){ x.files = arr(x.files).concat([{ id: uid('F'), ref: s(f.ref), name: clip(f.name, 160) || 'file', type: clip(f.type, 80), src: 'crm', by: by, at: at, rev: +x.rev || 0, shareSub: b.shareSub === true }]); });
      x.updatedAt = at; hist(x, by, 'Added ' + files.length + ' file(s)' + (b.shareSub === true ? ' (returned to the sub)' : ''), at);
      return { item: x, touched: [x] };
    });
    return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(404, 'No such submittal.');
  }
  if (op === 'file-flags') {   /* return a GrayCo file to the sub (or take it back) / remove one (kept, marked removed) */
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'nf' };
      const f = arr(x.files).find(function(y){ return y.id === s(b.fileId); }); if (!f) return { error: 'nf' };
      if (b.shareSub !== undefined && s(f.src) === 'crm') { f.shareSub = b.shareSub === true; hist(x, by, (f.shareSub ? 'Returned to the sub: ' : 'No longer shown to the sub: ') + f.name, at); }
      if (b.removed !== undefined) { f.removed = b.removed === true; hist(x, by, (f.removed ? 'Removed (kept): ' : 'Put back: ') + f.name, at); }
      x.updatedAt = at; return { item: x, touched: [x] };
    });
    return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(404, 'No such file.');
  }
  if (op === 'pin') {
    const pin = b.pin === null ? null : C.cleanPin(b.pin);
    if (b.pin !== null && !pin) return E(400, 'That pin has no sheet or place.');
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'nf' };
      x.pin = pin; x.updatedAt = at; hist(x, by, pin ? 'Pinned on ' + (pin.sheetLabel || pin.sheetId) + (pin.room ? ' · ' + pin.room : '') : 'Pin removed', at);
      return { item: x, touched: [x] };
    });
    return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(404, 'No such submittal.');
  }
  if (op === 'archive' || op === 'restore') {
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; }); if (!x) return { error: 'nf' };
      x.archived = op === 'archive'; if (x.archived) { x.archivedAt = at; x.archivedBy = by; } x.updatedAt = at;
      hist(x, by, x.archived ? 'Archived' : 'Restored', at); logLine(st, by, C.label(x) + (x.archived ? ' archived' : ' restored'), at);
      return { item: x, touched: [x] };
    });
    return r && r.item ? { code: 200, ok: true, item: staffOut(r.item) } : E(404, 'No such submittal.');
  }
  if (op === 'file') {
    const st = await jobGet(D, pid), x = st.items.find(function(y){ return y.id === id; });
    const f = x && arr(x.files).find(function(y){ return y.id === s(b.fileId); });
    if (!f) return E(404, 'No such file.');
    return fileLink(D, f);
  }
  return E(400, 'Unknown request.');
}
async function fileLink(D, f){
  let url = '';
  if (s(f.ref)) { const m = await D.signRefs([s(f.ref)]); url = s(m && m[s(f.ref)]); }
  else if (s(f.path)) url = await D.signSub(s(f.path));
  if (!/^https:\/\//.test(url)) return E(404, 'That file could not be opened right now.');
  return { code: 200, ok: true, url: url, name: s(f.name) };
}

/* ══ SUB (bid / sub portal sign-in; subportal.js passes who after its own approved-sub checks) ══ */
async function subAct(D, who, b){
  b = b || {};
  const profile = who && who.profile, crmId = s(profile && profile.crmSubId);
  if (!who || who.isAdmin || !who.isSub || who.isSupplier) return E(403, 'Subcontractors only.');
  if (!who.approved) return E(403, 'Your account is waiting for GrayCo to approve it.');
  if (!crmId) return { code: 200, ok: true, linked: false, items: [] };
  const op = s(b.op) || 'list';
  const data = await D.crmData();
  const t = D.now(), at = new Date(t).toISOString();
  const mine = function(x){ return x && !x.archived && s(x.subId) === crmId; };
  if (op === 'list') {
    const idx = obj(await D.kvGet(K_IDX));
    const pids = {}; Object.keys(obj(idx.rows)).forEach(function(k){ const r = idx.rows[k]; if (r && !r.archived && s(r.subId) === crmId) pids[s(r.pid)] = 1; });
    const out = [];
    for (const pid of Object.keys(pids)) {
      const p = findProject(data, pid); if (!p) continue;
      (await jobGet(D, pid)).items.filter(mine).forEach(function(x){ out.push(C.subView(x, p.name)); });
    }
    out.sort(function(a, b2){ return (a.requiredBy || '9999') < (b2.requiredBy || '9999') ? -1 : 1; });
    return { code: 200, ok: true, linked: true, items: out };
  }
  const pid = s(b.projectId), id = s(b.id);
  if (!PID_RE.test(pid) || !findProject(data, pid)) return E(404, 'No such submittal.');
  if (op === 'file') {
    const x = (await jobGet(D, pid)).items.find(function(y){ return y.id === id; });
    if (!mine(x)) return E(404, 'No such submittal.');
    const f = arr(x.files).find(function(y){ return y.id === s(b.fileId) && !y.removed && (s(y.src) === 'sub' || y.shareSub === true); });
    if (!f) return E(404, 'No such file.');
    return fileLink(D, f);
  }
  if (op === 'submit') {
    const paths = arr(b.files).filter(function(f){ return f && C.ownPath(f.path, profile.id); }).slice(0, 20);
    if (arr(b.files).length !== paths.length) return E(403, 'That file is not yours.');
    if (!paths.length) return E(400, 'Attach your submittal (PDF, drawings or photos).');
    const company = clip(s(profile.company) || s(profile.name), 120);
    const r = await mutate(D, pid, function(st){
      const x = st.items.find(function(y){ return y.id === id; });
      if (!mine(x)) return { error: 'No such submittal.' };
      const from = s(x.status) || 'open';
      if (['open', 'revise', 'rejected'].indexOf(from) < 0) return { error: 'This one is ' + C.STATUS_LABEL[from] + ' — GrayCo has it now.' };
      if (from === 'revise' || from === 'rejected') x.rev = (+x.rev || 0) + 1;
      paths.forEach(function(f){ x.files = arr(x.files).concat([{ id: uid('F'), path: s(f.path), name: clip(f.name, 160) || 'file', type: clip(f.type, 80), src: 'sub', by: company, at: at, rev: +x.rev || 0 }]); });
      x.revisions = arr(x.revisions).filter(function(r2){ return +r2.rev !== (+x.rev || 0); }).concat([{ rev: +x.rev || 0, submittedAt: at, submittedBy: company, via: 'portal', note: clip(b.note, 2000) }]);
      x.status = 'submitted'; x.updatedAt = at;
      hist(x, company + ' (sub portal)', 'Submitted' + (x.rev ? ' Rev ' + x.rev : '') + ' with ' + paths.length + ' file(s)', at); logLine(st, company, C.label(x) + ' submitted from the sub portal', at);
      return { item: x, touched: [x] };
    });
    if (!r || r.error) return E(400, (r && r.error) || 'Busy — try again.');
    const p = findProject(data, pid);
    try { await notifySubmitted(D, data, p, r.item, company); } catch (e) {}
    return { code: 200, ok: true, item: C.subView(r.item, p && p.name) };
  }
  return E(400, 'Unknown request.');
}
/* the job's PM / APM hear about it: a bell + a phone push (staffpush holds it in quiet hours); no PM → the Owners' bell only */
async function notifySubmitted(D, data, p, x, company){
  let to = crewOf(data, p).filter(function(c){ return c.role !== 'super' && c.email; }).map(function(c){ return c.email; });
  to = to.filter(function(e, i){ return to.indexOf(e) === i; });
  const title = '📑 Submittal ' + C.label(x) + ' in from ' + company;
  const body = s(x.title) + ' — ' + s(p && p.name);
  const link = '/#submittals=' + encodeURIComponent(s(p && p.id)) + ':' + encodeURIComponent(s(x.id));
  if (!to.length) { const ow = D.owners(data); if (ow.length) await D.bell(ow, { kind: 'submittal', key: 'submittal|' + x.id + '|' + x.rev, title: title, body: body, link: link }); return { to: [], bell: ow }; }
  await D.bell(to, { kind: 'submittal', key: 'submittal|' + x.id + '|' + x.rev, title: title, body: body, link: link });
  await D.push(to, { title: title, body: body, url: link, tag: 'gc-submittal' });
  return { to: to };
}

module.exports = { K_IDX, K_JOB, realDeps, staffAct, subAct, crewOf, canEdit, schedRows, fromSchedule, subChoices, staffOut, notifySubmitted };
