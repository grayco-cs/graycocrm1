/* patch SENTBACK (owner 12/11: "need to be able to be used easier im confused and im not trying to send old stuff again"):
   ↩ Sent back — not sent yet. Each card says ⛔ Not sent and how long ago it was stopped; ✏️ Fix & resend as before, and
   🗄 Don't send — archive (kept with who + when on the approval record in the cloud queue, never deleted, never sent; ↩ Undo
   for a few seconds). Older than 14 days fold into "Older (N)" with 🗄 Archive all older (an in-page confirm row).
   🗄 Archived (N) lists the archived ones with ↩ Restore. Same people as the list (the job's PM, who sent it back, office, admin).
   Nothing here ever sends anything to a customer: archive / restore only flag the record (op archive / unarchive). */
var SB = { open: {}, msg: {}, busy: {}, old: false, arch: false, conf: false, gone: {}, back: {} };
var SB_OLD = 14 * 864e5;
function sbAgo(t){
  var ms = Date.now() - t; if (!(t > 0) || ms < -60000) return ''; if (ms < 0) ms = 0;
  var d = Math.floor(ms / 864e5);
  if (d < 1) { var h = Math.floor(ms / H); return h < 1 ? 'just now' : h + (h === 1 ? ' hour' : ' hours') + ' ago'; }
  if (d === 1) return 'yesterday'; if (d < 14) return d + ' days ago';
  if (d < 63) return Math.floor(d / 7) + ' weeks ago';
  var m = Math.floor(d / 30.4); return m < 24 ? m + ' months ago' : Math.floor(d / 365) + ' years ago';
}
function sbAt(o){ return Date.parse(s(o.x.rejectedAt) || s(o.d.at)) || 0; }
function sbCan(x){ return realAdmin() || isOfficePerson() || samePerson(x.pm, myName()) || (!!s(x.pmEmail) && low(x.pmEmail) === myEmail()) || (!!s(x.rejectedEmail) && low(x.rejectedEmail) === myEmail()); }
function sbRows(){
  var c = denyTodos(), seen = {}, live = [], arch = [];
  var add = function(d){ if (!d || d.src !== 'queue' || seen[d.id]) return; var x = queue().filter(function(y){ return s(y.id) === s(d.id); })[0];
    if (!x || x.status !== 'rejected' || x.noResubmit || x.spam) return;
    if (!(realAdmin() || isOfficePerson() || samePerson(d.to, myName()) || samePerson(x.pm, myName()))) return; seen[d.id] = 1;
    var id = s(x.id); if (SB.gone[id] && x.archived) delete SB.gone[id]; if (SB.back[id] && !x.archived) delete SB.back[id];   /* the cloud copy caught up */
    var isA = SB.back[id] ? false : (!!x.archived || !!SB.gone[id]);
    (isA ? arch : live).push({ d: d, x: x }); };
  Object.keys(c.open).forEach(function(k){ add(c.open[k]); });
  Object.keys(c.done).forEach(function(k){ arr(c.done[k]).forEach(add); });
  var by = function(a, b){ return sbAt(b) - sbAt(a); };
  live.sort(by); arch.sort(function(a, b){ return (Date.parse(s(b.x.archived && b.x.archived.at)) || 0) - (Date.parse(s(a.x.archived && a.x.archived.at)) || 0); });
  var now = Date.now(), recent = [], older = [];
  live.forEach(function(o){ var t = sbAt(o); (t && now - t > SB_OLD ? older : recent).push(o); });
  return { recent: recent, older: older, arch: arch };
}
function sbCard(o){
  var x = o.x, id = s(x.id), m = SB.msg[id], t = sbAt(o), ag = sbAgo(t);
  var h = '<div class="apx-rr apx-sb" data-apx-sb="' + esc(id) + '"><div><b>↩ ' + esc(s(x.title) || s(x.subject) || kindLabel(x.kind)) + '</b>' + (x.jobName ? ' <span class="apx-j2">· ' + esc(x.jobName) + '</span>' : '') + '</div>'
    + '<div class="apx-sbm"><span class="apx-sbns" data-apx-sb-ns="1">⛔ Not sent</span>' + (ag ? '<span class="apx-sbag" data-apx-sb-age="' + esc(id) + '">' + esc(ag) + '</span>' : '') + (x.to ? '<span class="apx-ch">to ' + esc(s(x.to)) + '</span>' : '') + '</div>'
    + '<div class="apx-ch">Stopped by ' + esc(s(x.rejectedBy) || s(o.d.by)) + ' ' + esc(when(x.rejectedAt || o.d.at)) + ': “' + esc(s(x.reason || o.d.reason).slice(0, 160)) + '”</div>';
  h += SB.open[id] ? '<div class="apx-sbf"><label>Subject<input type="text" data-apx-sb-subj="' + esc(id) + '" value="' + esc(x.subject) + '"></label><label>Message<textarea rows="6" data-apx-sb-text="' + esc(id) + '">' + esc(x.text) + '</textarea></label>'
      + '<div class="apx-bs"><button type="button" class="apx-b go" data-apx-sb-go="' + esc(id) + '">' + (SB.busy[id] ? 'Working…' : '↩ Resend with my edits') + '</button><button type="button" class="apx-b op" data-apx-sb-x="' + esc(id) + '">Cancel</button></div></div>'
    : '<div class="apx-bs"><button type="button" class="apx-b ed" data-apx-sb-open="' + esc(id) + '">✏️ Fix &amp; resend</button>'
      + (sbCan(x) ? '<button type="button" class="apx-b apx-sbar" data-apx-sb-arch1="' + esc(id) + '">🗄 Don\'t send — archive</button>' : '') + '</div>';
  if (m) h += '<div class="apx-okmsg' + (m.bad ? ' bad' : '') + '" data-apx-sb-msg="' + esc(id) + '">' + esc(m.t) + '</div>';
  return h + '</div>';
}
function sbArchCard(o){
  var x = o.x, id = s(x.id), a = x.archived || {}, m = SB.msg[id];
  var h = '<div class="apx-rr apx-sb apx-sba" data-apx-sb-a="' + esc(id) + '"><div><b>🗄 ' + esc(s(x.title) || s(x.subject) || kindLabel(x.kind)) + '</b>' + (x.jobName ? ' <span class="apx-j2">· ' + esc(x.jobName) + '</span>' : '') + '</div>'
    + '<div class="apx-sbm"><span class="apx-sbns">⛔ Not sent</span><span class="apx-ch">' + (a.at ? 'Archived by ' + esc(s(a.by)) + ' ' + esc(when(a.at)) : 'Archiving…') + '</span></div>';
  if (sbCan(x) && a.at) h += '<div class="apx-bs"><button type="button" class="apx-b" data-apx-sb-restore="' + esc(id) + '">↩ Restore to Sent back</button></div>';
  if (m) h += '<div class="apx-okmsg' + (m.bad ? ' bad' : '') + '">' + esc(m.t) + '</div>';
  return h + '</div>';
}
function sentBackHtml(sc){
  if (!sc || sc.preview || sc.kind === 'none') return '';
  var R = sbRows(), n = R.recent.length + R.older.length;
  if (!n && !R.arch.length) return '';
  var h = '<div class="apx-rh" data-apx-sb-h="1">↩ Sent back — not sent yet' + (n ? ' <span>(' + n + ')</span>' : '') + '</div>'
    + '<div class="apx-sbhint" data-apx-sb-hint="1">These were stopped before sending. Fix one to send it, or archive it if you don\'t need it.</div>';
  if (!n) h += '<div class="apx-ch" style="margin:0 0 6px">Nothing waiting here.</div>';
  h += R.recent.map(sbCard).join('');
  if (R.older.length) {
    var canAll = R.older.filter(function(o){ return sbCan(o.x); }).length;
    h += '<div class="apx-sbold" data-apx-sb-oldbox="1"><div class="apx-sboh"><button type="button" class="apx-sbtg" data-apx-sb-older="1" aria-expanded="' + (SB.old ? 'true' : 'false') + '">' + (SB.old ? '▾' : '▸') + ' Older (' + R.older.length + ')</button>'
      + '<span class="apx-ch">over 2 weeks old</span>' + (canAll ? '<button type="button" class="apx-b apx-sbar" data-apx-sb-allold="1">🗄 Archive all older</button>' : '') + '</div>';
    if (SB.conf && canAll) h += '<div class="apx-conf" data-apx-sb-conf="1">Archive ' + canAll + ' older item' + (canAll === 1 ? '' : 's') + '? ' + (canAll === 1 ? 'It' : 'They') + ' will not be sent. You can restore any of them later.'
      + '<button type="button" class="apx-b apx-sbar" data-apx-sb-allgo="1">🗄 Yes, archive ' + canAll + '</button><button type="button" class="apx-b" data-apx-sb-allno="1">Cancel</button></div>';
    if (SB.old) h += R.older.map(sbCard).join('');
    h += '</div>';
  }
  if (R.arch.length) {
    h += '<div class="apx-sbal"><button type="button" class="apx-lnk" data-apx-sb-archlist="1" aria-expanded="' + (SB.arch ? 'true' : 'false') + '">🗄 Archived (' + R.arch.length + ')</button></div>';
    if (SB.arch) h += '<div class="apx-sbaw" data-apx-sb-archbox="1">' + R.arch.map(sbArchCard).join('') + '</div>';
  }
  return h;
}
function sbTick(id){   /* the "↩ Fix and resend" To-Do of this item: ticked done; the ids ticked come back (an archive's ↩ Undo opens them again) */
  var got = [];
  try { var ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'), at = new Date().toISOString();
    arr(ot).forEach(function(t){ if (t && t._deny && s(t._deny.id) === id && !t.done && !t.completed) { t.done = true; t.completedAt = at; t.completedBy = myName() || myEmail(); got.push(t.id); } });
    if (got.length) { localStorage.setItem('gc_office_tasks', JSON.stringify(ot)); try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); } catch (e) {} DENYC.at = 0; } } catch (e) { warn(e); }
  return got;
}
function sbUntick(ids){
  if (!ids || !ids.length) return;
  try { var ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'), ch = 0;
    arr(ot).forEach(function(t){ if (t && ids.indexOf(t.id) >= 0 && t.done) { t.done = false; delete t.completedAt; delete t.completedBy; ch++; } });
    if (ch) { localStorage.setItem('gc_office_tasks', JSON.stringify(ot)); try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); } catch (e) {} DENYC.at = 0; } } catch (e) { warn(e); }
}
/* archive / restore: one call to the portal function (op archive / unarchive, ids) — it only flags the approval records */
function sbAct(op, ids){
  if (typeof W._gcApprovalAct !== 'function') return Promise.resolve({ ok: false, error: 'Not connected — try again.' });
  return Promise.resolve(W._gcApprovalAct('SENTBACK-' + op + '-' + ids.join(',').slice(0, 40), op, { ids: ids })).then(function(j){
    try { if (typeof W._gcApprovalsRefresh === 'function') W._gcApprovalsRefresh(); } catch (e) {}
    return j || { ok: false };
  }, function(){ return { ok: false, error: 'No connection.' }; });
}
function sbToast(text, ids, ticks){
  try {
    var t = D.createElement('div'); t.setAttribute('data-apx-sb-toast', '1');
    t.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#1f2937;color:#fff;padding:8px 12px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:94vw';
    t.innerHTML = '<span>' + esc(text) + '</span><button type="button" data-apx-sb-undo="1" style="border:0;border-radius:7px;padding:6px 10px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;background:#e5e7eb;color:#111827">↩ Undo</button>';
    t.__ids = ids; t.__ticks = ticks; denyHost().appendChild(t);
    later(function(){ try { t.remove(); } catch (e) {} }, 7000);
  } catch (e) { warn(e); }
}
function sbArchive(ids){
  ids = ids.filter(function(id){ return !SB.gone[id]; }); if (!ids.length) return;
  var ticks = [];
  ids.forEach(function(id){ SB.gone[id] = 1; delete SB.back[id]; delete SB.open[id]; delete SB.msg[id]; });
  SB.conf = false; fresh(); paintBox();
  sbAct('archive', ids).then(function(j){
    if (j && j.ok) {
      ids.forEach(function(id){ ticks = ticks.concat(sbTick(id)); });
      fresh(); paintBox();
      sbToast('🗄 Archived ' + (ids.length === 1 ? '— it will not be sent.' : ids.length + ' items — none will be sent.'), ids, ticks);
    } else {
      ids.forEach(function(id){ delete SB.gone[id]; });
      SB.msg[ids[0]] = { t: (s(j && j.error) || 'Not archived') + ' — try again.', bad: true };
      fresh(); paintBox();
    }
  });
}
function sbRestore(ids, ticks){
  ids.forEach(function(id){ SB.back[id] = 1; delete SB.gone[id]; });
  fresh(); paintBox();
  sbAct('unarchive', ids).then(function(j){
    if (j && j.ok) { sbUntick(ticks || []); toast('↩ Back in Sent back — still not sent.'); }
    else { ids.forEach(function(id){ delete SB.back[id]; }); SB.msg[ids[0]] = { t: (s(j && j.error) || 'Not restored') + ' — try again.', bad: true }; }
    fresh(); paintBox();
  });
}
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return; var b;
  if ((b = t.closest('[data-apx-sb-arch1]'))) { ev.preventDefault(); sbArchive([b.getAttribute('data-apx-sb-arch1')]); return; }
  if ((b = t.closest('[data-apx-sb-older]'))) { SB.old = !SB.old; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-allold]'))) { SB.conf = true; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-allno]'))) { SB.conf = false; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-allgo]'))) { var R = sbRows(); sbArchive(R.older.filter(function(o){ return sbCan(o.x); }).map(function(o){ return s(o.x.id); })); return; }
  if ((b = t.closest('[data-apx-sb-archlist]'))) { SB.arch = !SB.arch; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-restore]'))) { sbRestore([b.getAttribute('data-apx-sb-restore')], []); return; }
  if ((b = t.closest('[data-apx-sb-undo]'))) { ev.preventDefault(); ev.stopPropagation(); var bx = b.closest('[data-apx-sb-toast]'); if (bx && bx.__ids) { var ids = bx.__ids; bx.__ids = null; bx.remove(); sbRestore(ids, bx.__ticks); } return; }
}, true);
