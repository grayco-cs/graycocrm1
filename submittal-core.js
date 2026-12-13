/* submittal-core.js — patch SUBMITTALS: the SUBMITTAL LOG's rules, one file for the CRM page (index.html loads /submittal-core.js →
   window.GCSubmittals) and the server (netlify/functions/_lib/submittals.js requires '../../../submittal-core.js'). Pure functions only:
   nothing here touches the network or storage.

   Built on the RFI pattern (_lib/gcp.js rfis: numbered per job, a status, who answers, a due date, files, a log):
     number      spec section based, per job: "09 29 00-01", "09 29 00-02" … (the number is never reused, archived ones count);
                 a resubmission keeps the number and adds a revision ("09 29 00-01 Rev 1")
     type        product data · shop drawing · sample · closeout
     status      Open → Submitted → Under review → Approved / Approved as noted / Revise & resubmit / Rejected
     ball        who has to act now: the sub, GrayCo, the reviewer, or nobody (closed)
     requiredBy  the date it must be approved by; when the submittal is linked to a schedule entry the date comes from that entry
     reviewDue   (optional) when the reviewer owes the answer
     pin         { sheetId, sheetLabel, x, y, elementId, room } — x / y are 0..1 of the sheet (left / top), so the same pin works on the
                 plan sheet viewer on main today and on PlanBuilder 3D later (elementId = a PlanBuilder element / room id, optional).
                 sheetId: 'bp:<plan set id>:p<page>' (📐 Plan sets — big files) or 'doc:<job document id>:p<page>' (a job PDF / picture).
   What a sub sees (subView) is a strict whitelist: their own submittal, their own files and the files GrayCo returned to them, the
   reviewer's comments to them. Never staff notes, the reviewer's name, staff e-mails, other subs, prices. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCSubmittals = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function clip(v, n){ var t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n) : t; }
function ymd(v){ var t = s(v); if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return ''; var d = new Date(t.slice(0, 10) + 'T12:00:00Z'); return isNaN(d) || d.toISOString().slice(0, 10) !== t.slice(0, 10) ? '' : t.slice(0, 10); }
function addDays(d, n){ var t = new Date(ymd(d) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function centralToday(ms){ return new Date(ms == null ? Date.now() : ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }

var TYPES = [['product', 'Product data'], ['shop', 'Shop drawing'], ['sample', 'Sample'], ['closeout', 'Closeout']];
var TYPE_LABEL = {}; TYPES.forEach(function(t){ TYPE_LABEL[t[0]] = t[1]; });
var STATUSES = [
  ['open', 'Open', '#64748b'], ['submitted', 'Submitted', '#2563eb'], ['review', 'Under review', '#d97706'],
  ['approved', 'Approved', '#16a34a'], ['approved_noted', 'Approved as noted', '#0d9488'],
  ['revise', 'Revise & resubmit', '#ea580c'], ['rejected', 'Rejected', '#dc2626']
];
var STATUS_LABEL = {}, STATUS_COLOR = {}; STATUSES.forEach(function(x){ STATUS_LABEL[x[0]] = x[1]; STATUS_COLOR[x[0]] = x[2]; });
var CLOSED = { approved: 1, approved_noted: 1 };
var RESULTS = { approved: 1, approved_noted: 1, revise: 1, rejected: 1 };
/* where staff may move a submittal from each status (a sub only ever moves open / revise / rejected → submitted) */
var NEXT = {
  open: ['submitted'],
  submitted: ['review', 'approved', 'approved_noted', 'revise', 'rejected', 'open'],
  review: ['approved', 'approved_noted', 'revise', 'rejected', 'submitted'],
  revise: ['submitted'],
  rejected: ['submitted'],
  approved: ['review'],
  approved_noted: ['review']
};
function okStatus(v){ return !!STATUS_LABEL[s(v)]; }
function okType(v){ return !!TYPE_LABEL[s(v)]; }
function canMove(from, to){ return arr(NEXT[s(from) || 'open']).indexOf(s(to)) >= 0; }
function isClosed(x){ return !!CLOSED[s(x && x.status)]; }

/* "092900", "09 29 00", "09-29-00", "9 29 00", "0929", "09 29 00.13" → "09 29 00" / "09 29 00.13"; '' when it is not a section */
function normSpec(v){
  var t = s(v).replace(/^(section|spec|sec\.?)\s*/i, '');
  var m = /^(\d{1,2})[\s.\-_]*(\d{2})[\s.\-_]*(\d{2})?(?:\s*[.](\d{1,2}))?\b/.exec(t);
  if (!m) return '';
  var a = ('0' + m[1]).slice(-2), b = m[2], c = m[3] || '00';
  if (+a > 49) return '';
  return a + ' ' + b + ' ' + c + (m[4] ? '.' + ('0' + m[4]).slice(-2) : '');
}
function pad2(n){ n = Math.max(1, Math.floor(+n || 1)); return n < 10 ? '0' + n : String(n); }
/* the next number for this spec section on this job (archived ones count, so a number is never used twice) */
function nextSeq(items, spec){
  var max = 0; arr(items).forEach(function(x){ if (s(x.spec) === s(spec)) max = Math.max(max, +x.seq || 0); });
  return max + 1;
}
function numberOf(spec, seq){ return s(spec) + '-' + pad2(seq); }
function label(x){ return s(x && x.number) + (x && +x.rev > 0 ? ' Rev ' + (+x.rev) : ''); }

/* who has to act now */
function ball(x){
  var st = s(x && x.status) || 'open', hasSub = !!s(x && x.subId);
  if (CLOSED[st]) return '';
  if (st === 'submitted') return 'gc';
  if (st === 'review') return 'reviewer';
  return hasSub ? 'sub' : 'gc';
}
var BALL_LABEL = { sub: 'Sub', gc: 'GrayCo', reviewer: 'Reviewer', '': '—' };
/* overdue: still open and past the required-by date, or under review and past the review due date */
function overdue(x, today){
  if (!x || x.archived || isClosed(x)) return false;
  var t = ymd(today) || centralToday();
  var rb = ymd(x.requiredBy), rd = ymd(x.reviewDue);
  if (rb && rb < t) return true;
  if (s(x.status) === 'review' && rd && rd < t) return true;
  return false;
}
function dueSoon(x, today, days){
  if (!x || x.archived || isClosed(x) || overdue(x, today)) return false;
  var t = ymd(today) || centralToday(), rb = ymd(x.requiredBy);
  return !!rb && rb <= addDays(t, days == null ? 7 : days);
}
function daysLate(x, today){ var t = ymd(today) || centralToday(), rb = ymd(x && x.requiredBy); if (!rb || rb >= t) return 0; return Math.round((Date.parse(t + 'T12:00:00Z') - Date.parse(rb + 'T12:00:00Z')) / 864e5); }

/* a pin: sheet + x / y (0..1) + optional PlanBuilder element / room; null when it is not a usable pin */
var SHEET_RE = /^(bp|doc|pb):[A-Za-z0-9_.:\-]{1,160}$/;
function cleanPin(p){
  if (!p || typeof p !== 'object') return null;
  var id = s(p.sheetId), x = +p.x, y = +p.y;
  if (!SHEET_RE.test(id) || !isFinite(x) || !isFinite(y)) return null;
  var c = function(n){ return Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000; };
  var out = { sheetId: id, sheetLabel: clip(p.sheetLabel, 120), x: c(x), y: c(y) };
  var el = s(p.elementId); if (el && /^[A-Za-z0-9_.:\-]{1,120}$/.test(el)) out.elementId = el;
  var room = clip(p.room, 80); if (room) out.room = room;
  return out;
}
function sheetOf(id){ var m = /^(bp|doc|pb):(.+?)(?::p(\d{1,4}))?$/.exec(s(id)); return m ? { src: m[1], file: m[2], page: m[3] ? +m[3] : 1 } : null; }
function sheetId(src, file, page){ return src + ':' + s(file) + ':p' + Math.max(1, Math.floor(+page || 1)); }

/* the sub's view: a strict whitelist (their own submittal only — the caller checks subId) */
function subFile(f){ return { id: s(f.id), name: clip(f.name, 160), type: clip(f.type, 80), at: s(f.at), rev: +f.rev || 0, mine: s(f.src) === 'sub' }; }
function subView(x, jobName){
  return {
    id: s(x.id), pid: s(x.pid), job: clip(jobName, 120), number: s(x.number), label: label(x), title: clip(x.title, 160), spec: s(x.spec),
    type: s(x.type), typeLabel: TYPE_LABEL[s(x.type)] || '', status: s(x.status) || 'open', statusLabel: STATUS_LABEL[s(x.status) || 'open'],
    color: STATUS_COLOR[s(x.status) || 'open'], rev: +x.rev || 0, requiredBy: ymd(x.requiredBy), ball: ball(x),
    canSubmit: !x.archived && ['open', 'revise', 'rejected'].indexOf(s(x.status) || 'open') >= 0,
    files: arr(x.files).filter(function(f){ return !f.removed && (s(f.src) === 'sub' || f.shareSub === true); }).map(subFile),
    revisions: arr(x.revisions).map(function(r){ return { rev: +r.rev || 0, submittedAt: s(r.submittedAt), result: s(r.result), resultLabel: STATUS_LABEL[s(r.result)] || '', reviewedAt: s(r.reviewedAt), comments: clip(r.comments, 3000) }; })
  };
}
/* what one row of the PM list / the index holds */
function indexRow(x){
  return { pid: s(x.pid), id: s(x.id), number: s(x.number), label: label(x), title: clip(x.title, 160), type: s(x.type), status: s(x.status) || 'open', rev: +x.rev || 0,
    subId: s(x.subId), subName: clip(x.subName, 120), reviewer: clip(x.reviewer, 120), requiredBy: ymd(x.requiredBy), reviewDue: ymd(x.reviewDue),
    archived: !!x.archived, pinned: !!(x.pin && x.pin.sheetId), updatedAt: s(x.updatedAt) };
}
/* the PM list: open, not archived; groups overdue / waiting on GrayCo or the reviewer / waiting on a sub / due within 7 days */
function pmGroups(rows, today){
  var t = ymd(today) || centralToday();
  var live = arr(rows).filter(function(r){ return r && !r.archived && !CLOSED[s(r.status)]; });
  var by = function(a, b){ return (s(a.requiredBy) || '9999') < (s(b.requiredBy) || '9999') ? -1 : (s(a.requiredBy) || '9999') > (s(b.requiredBy) || '9999') ? 1 : s(a.label) < s(b.label) ? -1 : 1; };
  var out = { overdue: [], gc: [], reviewer: [], sub: [], soon: [], open: live.length };
  live.forEach(function(r){
    var o = Object.assign({}, r, { ball: ball(r), overdue: overdue(r, t), late: daysLate(r, t), color: STATUS_COLOR[s(r.status) || 'open'], statusLabel: STATUS_LABEL[s(r.status) || 'open'] });
    if (o.overdue) out.overdue.push(o);
    if (o.ball === 'gc') out.gc.push(o); else if (o.ball === 'reviewer') out.reviewer.push(o); else if (o.ball === 'sub') out.sub.push(o);
    if (dueSoon(r, t)) out.soon.push(o);
  });
  ['overdue', 'gc', 'reviewer', 'sub', 'soon'].forEach(function(k){ out[k].sort(by); });
  return out;
}
/* a sub's uploaded file path in the portal bucket must be their own: u/<their profile id>/<16 hex>-<name> */
function ownPath(path, profileId){
  var p = s(path), id = s(profileId);
  if (!id || /\.\./.test(p)) return false;
  return p.indexOf('u/' + id + '/') === 0 && /^u\/[A-Za-z0-9_.:\-]+\/[0-9a-f]{16}-[^/]{1,200}$/.test(p);
}

return { TYPES: TYPES, TYPE_LABEL: TYPE_LABEL, STATUSES: STATUSES, STATUS_LABEL: STATUS_LABEL, STATUS_COLOR: STATUS_COLOR, CLOSED: CLOSED, RESULTS: RESULTS, NEXT: NEXT,
  BALL_LABEL: BALL_LABEL, okStatus: okStatus, okType: okType, canMove: canMove, isClosed: isClosed, normSpec: normSpec, nextSeq: nextSeq, numberOf: numberOf, label: label,
  ball: ball, overdue: overdue, dueSoon: dueSoon, daysLate: daysLate, cleanPin: cleanPin, sheetOf: sheetOf, sheetId: sheetId, subView: subView, indexRow: indexRow,
  pmGroups: pmGroups, ownPath: ownPath, ymd: ymd, addDays: addDays, centralToday: centralToday, clip: clip };
});
