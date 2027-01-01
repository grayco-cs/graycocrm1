/* bidinbox-core.js — patch BIDINBOX (owner 12/28: "all messages for jobs in bid portal i want a button up top so i can answer them, be able to
   click the project when we are reading message too so i can see what they are asking about easier too").
   ONE file for the server (netlify/functions/_lib/bidinbox.js requires it) and the bid site (subportal-app imports it → window._gcBidInbox):
     entries(o)   everything subs and suppliers wrote on the bid jobs, one list: a question, a sub's messages on a job (one line per job + sub),
                  a plan request — with what came before between that sub and GrayCo on that job, and the answer when there is one
                  o = { jobs, questions, messages, planreqs, users, box: { off: [{ k, by, at }], crm: { 'job|sub': { at, by, text } }, jobs } }
     thread(l)    one sub's messages on one job → { asked: [what still waits], answer, more: [what GrayCo wrote after that], last }   (a notice
                  GrayCo's site wrote is not an answer; nor is a note about a question or plan request: m.re — it shows on that one, e.more)
     pagesFor(t, sheets, plans)   the pages of a plan set that carry the very sheet a text names (what the plan reader read, only files still there)
     sheets(t)    the sheet numbers a text names ("A-101", "M1.02")   · plansFor(t, plans)  the plan files with that very number in their name
     scopesFor(job, trades, same)   the job's scope lines for that sub's trades
     waitText(at, now) · dueText(job, now)
   Read only: nothing is stored, nobody is told. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function byAt(a, b){ return s(a.at).localeCompare(s(b.at)); }

function notice(m){ return s(m.kind) === 'update' || !!s(m.postId); }   /* 📣 updates, "Plans are now posted": the site wrote it, no person answered */
function aside(m){ return notice(m) || !!s(m.re); }
function wrote(m){ return { id: s(m.id), text: s(m.body), by: s(m.senderName) || 'GrayCo', at: s(m.at) }; }
function threadOf(m){ return s(m.senderRole === 'sub' ? m.senderId : m.recipientSubId); }
function reqOpen(q){ return !!q && s(q.status) !== 'closed' && !s(q.closedAt) && !s(q.notifiedAt); }

function thread(list, crm){
  var l = arr(list).slice().sort(byAt), subs = l.filter(function(m){ return m.senderRole === 'sub'; }), last = subs[subs.length - 1];
  if (!last) return null;
  var after = l.filter(function(m){ return m.senderRole !== 'sub' && !aside(m) && s(m.at) >= s(last.at); }).map(wrote), a = after[0] || null;
  if (a) after = after.slice(1);
  else if (crm && s(crm.at) >= s(last.at)) a = { text: s(crm.text), by: s(crm.by) || 'GrayCo', at: s(crm.at), crm: true };
  var prev = l.filter(function(m){ return m.senderRole !== 'sub' && !aside(m) && s(m.at) < s(last.at); }).pop();
  var asked = subs.filter(function(m){ return !prev || s(m.at) > s(prev.at); });
  return { asked: asked.length ? asked : [last], answer: a, more: after, last: last };
}

function entries(o){
  o = o || {};
  var about = {}, box = o.box || {}, only = Array.isArray(box.jobs) ? box.jobs : null, jobs = {}, users = {}, off = {}, crm = box.crm || {}, out = [], by = {};
  arr(o.jobs).forEach(function(j){ if (j.id && (!only || only.indexOf(j.id) > -1)) jobs[j.id] = j; });
  arr(o.users).forEach(function(u){ users[u.id] = u; });
  arr(box.off).forEach(function(x){ off[s(x.k)] = x; });
  arr(o.messages).slice().sort(byAt).forEach(function(m){ if (m.senderRole !== 'sub' && s(m.re) && s(m.replyTo)) (about[s(m.re) + ':' + s(m.replyTo)] = about[s(m.re) + ':' + s(m.replyTo)] || []).push(wrote(m)); });
  function hist(jobId, sub){ var k = jobId + '|' + sub; return by[k] || (by[k] = []); }   /* everything between this sub and GrayCo on this job */
  function who(sub, company, person){ var u = users[sub] || {}; return { company: s(u.company) || s(company) || s(u.name) || s(person) || 'Sub', person: s(u.name) || s(person), supplier: s(u.role) === 'supplier' }; }
  function add(e){ e.more = e.more || about[e.kind + ':' + e.id] || []; e.off = off[e.offKey] || null; e.waiting = !e.answer && !e.off; out.push(e); }

  arr(o.questions).forEach(function(q){
    var sub = s(q.userId); if (!q.id || !jobs[q.jobId]) return;
    hist(q.jobId, sub).push({ id: q.id, at: s(q.at), text: s(q.body), files: arr(q.attachments) });
    if (s(q.answer)) hist(q.jobId, sub).push({ id: q.id, at: s(q.answeredAt) || s(q.at), text: s(q.answer), us: true, by: s(q.answeredBy) });
    add(Object.assign({ key: 'q:' + q.id, offKey: 'q:' + q.id, kind: 'question', id: q.id, ids: [q.id], jobId: q.jobId, subId: sub, at: s(q.at), text: s(q.body), files: arr(q.attachments), num: q.num || 0, notice: s(q.noticeStatus),
      answer: s(q.answer) ? { text: s(q.answer), by: s(q.answeredBy) || 'GrayCo', at: s(q.answeredAt), all: q.visibility === 'public' } : null }, who(sub, q.userCompany, q.userName)));
  });
  arr(o.planreqs).forEach(function(q){
    var sub = s(q.userId); if (!q.id || !jobs[q.jobId]) return;
    var open = reqOpen(q), how = s(q.closedHow), at = s(q.closedAt) || s(q.notifiedAt);
    hist(q.jobId, sub).push({ id: q.id, at: s(q.at), text: s(q.note), needs: arr(q.needs), req: true });
    if (s(q.reply)) hist(q.jobId, sub).push({ id: q.id, at: s(q.repliedAt) || at, text: s(q.reply), us: true, by: s(q.repliedByName) });
    add(Object.assign({ key: 'p:' + q.id, offKey: 'p:' + q.id, kind: 'planreq', id: q.id, ids: [q.id], jobId: q.jobId, subId: sub, at: s(q.at), text: s(q.note), files: [], needs: arr(q.needs).length ? arr(q.needs) : ['plans'],
      answer: open ? null : { text: s(q.reply) || s(q.sentNote), by: s(q.repliedByName) || s(q.sentByName) || '', at: at, how: how === 'answered' || how === 'sent' ? how : 'plans' } }, who(sub, q.company, q.name)));
  });
  var T = {};
  arr(o.messages).forEach(function(m){ var sub = threadOf(m); if (!m.id || !sub || !jobs[m.jobId]) return; var k = m.jobId + '|' + sub; (T[k] = T[k] || []).push(m);
    if (!notice(m) || m.senderRole === 'sub') hist(m.jobId, sub).push({ id: m.id, at: s(m.at), text: s(m.body), files: arr(m.attachments), us: m.senderRole !== 'sub', by: s(m.senderName) }); });
  Object.keys(T).forEach(function(k){
    var t = thread(T[k], crm[k]); if (!t) return;
    var m = t.last, sub = threadOf(m), w = m.threadWho || {};
    add(Object.assign({ key: 'm:' + k, offKey: 'm:' + s(m.id), kind: 'message', id: s(m.id), ids: t.asked.map(function(x){ return s(x.id); }), jobId: m.jobId, subId: sub, at: s(m.at), since: s(t.asked[0].at), text: t.asked.map(function(x){ return s(x.body); }).join('\n\n'),
      files: t.asked.reduce(function(a, x){ return a.concat(arr(x.attachments)); }, []), answer: t.answer, more: t.more }, who(sub, s(w.label) || m.senderCompany, m.senderName)));
  });
  out.forEach(function(e){ e.since = e.since || e.at; e.earlier = hist(e.jobId, e.subId).filter(function(h){ return e.ids.indexOf(h.id) < 0 && h.at < e.since; }).sort(byAt); });
  return out.sort(function(a, b){ return b.at.localeCompare(a.at) || a.key.localeCompare(b.key); });
}
function waiting(l){ return arr(l).filter(function(e){ return e.waiting; }); }

/* a sheet number: 1-3 letters and a number right after them (A101, A-101, M1.02, FP-2.1); with a space only when it can be nothing else (A 101) */
function sheets(t){
  var out = [], rx = /(^|[^A-Za-z0-9])([A-Za-z]{1,3})(?:-|–)?(\d{1,3}(?:[.\-]\d{1,3})?[A-Za-z]?)(?![A-Za-z0-9])|(^|[^A-Za-z0-9])([A-Za-z]{1,2}) (\d{3})(?![A-Za-z0-9])/g, m;
  t = s(t).replace(/_/g, ' ');
  while ((m = rx.exec(t))) { var k = (m[2] || m[5]).toUpperCase() + (m[3] || m[6]).toUpperCase().replace('-', '.'); if (out.indexOf(k) < 0) out.push(k); rx.lastIndex = m.index + m[0].length; }
  return out;
}
function plansFor(t, plans){
  var want = sheets(t); if (!want.length) return [];
  return arr(plans).filter(function(p){ var have = sheets(s(p.name).replace(/\.[a-z0-9]{2,5}$/i, '')); return want.some(function(w){ return have.indexOf(w) > -1; }); });
}
/* sheets: [{ no, title, file, page }] as the plan reader kept them */
function pagesFor(t, list, plans){
  var want = sheets(t), has = {}; if (!want.length) return []; arr(plans).forEach(function(p){ if (s(p.fileRef)) has[low(p.name)] = p; });
  return arr(list).filter(function(x){ return s(x.no) && x.page > 0 && has[low(x.file)] && sheets(x.no).some(function(k){ return want.indexOf(k) > -1; }); }).slice(0, 6)
    .map(function(x){ return { no: s(x.no), title: s(x.title), page: Number(x.page), fileRef: s(has[low(x.file)].fileRef), name: s(has[low(x.file)].name) }; });
}
function scopesFor(job, trades, same){
  var mine = arr(trades).map(s).filter(Boolean);
  function is(t){ return mine.some(function(m){ if (low(m) === low(t)) return true; try { return !!(same && same([t], [m])); } catch (e) { return false; } }); }
  return arr(job && job.tradeScopes).filter(function(x){ return s(x.scope) && is(x.trade); }).map(function(x){ return { trade: s(x.trade), text: s(x.scope) }; });
}
function waitText(at, now){
  var m = Math.floor(((now || Date.now()) - Date.parse(at)) / 6e4); if (!(m >= 0)) return '';
  if (m < 60) return m < 2 ? 'just now' : m + ' minutes';
  var h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? ' hour' : ' hours');
  var d = Math.floor(h / 24); return d + (d === 1 ? ' day' : ' days');
}
var API = { entries: entries, waiting: waiting, thread: thread, sheets: sheets, plansFor: plansFor, pagesFor: pagesFor, scopesFor: scopesFor, waitText: waitText, notice: notice, reqOpen: reqOpen };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcBidInbox = API;
})(typeof window !== 'undefined' ? window : null);
