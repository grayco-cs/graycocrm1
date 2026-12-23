/* __GC_PATCH_JOBNOTESTAB__ — 📝 Notes on the computer's job page (owner 12/23: "Steven says he put notes in but there's no notes section at
   all"). The notes were under ⋯ More → Customer Notes, and that page never showed the notes posted from a phone, by text, or typed on the
   lead. Now: a 📝 Notes tab next to Overview and the same list on Overview — every note on the job in one place, newest first, with a box
   to add one. Same data and same save as the phone's "Updates & notes" (tools/jobupdates.js); nothing is moved or rewritten.
   API: window._gcJobNotesTab = { paint(el, pid, 'tab' | 'card', go), label(job), list(pid) } */
(function(W){
'use strict';
if (W._gcJobNotesTab) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function css(){ if (D.getElementById('gcnt-css')) return; var st = D.createElement('style'); st.id = 'gcnt-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gcnt{font:14px/1.45 Inter,-apple-system,Arial,sans-serif;color:#1f2937}.gcnt .hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.gcnt .hd b{font-size:15px}.gcnt .add{display:flex;gap:8px;align-items:flex-end;margin-bottom:10px}'
    + '.gcnt textarea{flex:1 1 auto;min-height:44px;height:44px;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#111827;font:15px/1.4 Inter,-apple-system,Arial,sans-serif;resize:vertical}.gcnt.tab textarea{height:76px}'
    + '.gcnt .b{flex:0 0 auto;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#166534;color:#fff;font:700 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer}.gcnt .l{min-height:36px;padding:0 12px;border:1px solid #d5dbe5;border-radius:8px;background:#fff;color:#1e293b;font:600 13px Inter,-apple-system,Arial,sans-serif;cursor:pointer}'
    + '.gcnt .it{padding:8px 0;border-top:1px solid #e5e7eb}.gcnt .it .m{font-size:12.5px;color:#64748b}.gcnt .it .m b{color:#1f2937}.gcnt .it .t{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px}.gcnt .no{color:#64748b;padding:6px 0}.gcnt .say{font-size:13px;color:#b91c1c}.gcnt .say:empty{display:none}';
  (D.head || D.documentElement).appendChild(st); }
/* what a person wrote (the automations' own lines stay on the phone's full list) */
function mine(l){ return (l || []).filter(function(x){ return x && !x.auto && !/^(system|auto|automatic|automations?|crm)$/i.test(s(x.by)) && s(x.text) && (x.kind === 'note' || x.kind === 'update'); }); }
function list(pid){ var U = W._gcJobUpdates; try { return U ? mine(U.items(pid, true)) : []; } catch (e) { return []; } }
var SRC = { leadNotes: 'from the lead', customerNotes: 'about the customer', gcPMScope: 'field note' };
function row(x){ return '<div class="it"><div class="m">' + (x.by ? '<b>' + esc(x.by) + '</b> · ' : '') + esc(x.t ? new Date(x.t).toLocaleString('en-US', Object.assign({ month: 'short', day: 'numeric', year: 'numeric' }, x.day ? {} : { hour: 'numeric', minute: '2-digit' })) : 'no date') + (SRC[x.src] ? ' · ' + SRC[x.src] : '') + '</div><div class="t">' + esc(x.text) + '</div></div>'; }
function fill(el, l){
  var tab = el.__tab, h = l.length ? (tab ? l : l.slice(0, 6)).map(row).join('') : '<div class="no">No notes yet.</div>';
  if (el.__h !== h) { el.__h = h; el.querySelector('[data-nt-list]').innerHTML = h; }
  var n = el.querySelector('[data-nt-n]'); if (n) n.textContent = l.length ? ' (' + l.length + ')' : '';
  var a = el.querySelector('[data-nt-all]'); if (a) a.hidden = l.length <= 6;
}
function paint(el, pid, kind, go){
  pid = s(pid); if (!el || !pid) return; css();
  if (el.__pid !== pid) { el.__pid = pid; el.__h = ''; el.__tab = kind === 'tab'; el.className = 'gcnt' + (el.__tab ? ' tab' : '');
    el.innerHTML = '<div class="hd"><b>📝 Notes<span data-nt-n></span></b>' + (el.__tab ? '' : '<button type="button" class="l" data-nt-all hidden>See all</button>') + '</div>'
      + '<div class="add"><textarea aria-label="Add a note" placeholder="Add a note (staff only)" data-gc-draft="off"></textarea><button type="button" class="b" data-nt-add>Add note</button></div><div class="say" role="status"></div><div data-nt-list></div>';
    el.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('button') : null; if (!b || !el.contains(b)) return; ev.stopPropagation();
      if (b.hasAttribute('data-nt-all')) { if (el.__go) el.__go(); return; }
      var ta = el.querySelector('textarea'), say = el.querySelector('.say'), t = s(ta.value); say.textContent = '';
      if (!t) { ta.focus(); return; }
      var u = W._gcJobUpdates && W._gcJobUpdates.post(el.__pid, t); if (!u) { say.textContent = 'The job is still loading. Your note is still in the box; press Add note again in a moment.'; return; }
      ta.value = ''; el.__new = u; var l = list(el.__pid); fill(el, l.some(function(x){ return x.text === t; }) ? l : [{ text: t, by: me(), t: Date.parse(u.at), src: 'updates' }].concat(l));
    }); }
  el.__go = go; fill(el, list(pid));
  if (el.__tab && W._gcJobUpdates) W._gcJobUpdates.items(pid).then(function(l){ if (el.isConnected && el.__pid === pid) fill(el, mine(l)); }, function(){});   /* + the PM checklist's field notes */
}
function me(){ var u = null; try { u = JSON.parse(W.localStorage.getItem('grayco_user') || 'null'); } catch (e) {} return s(u && u.name); }
function label(j){ var n = j ? list(j.id).length : 0; return '📝 Notes' + (n ? ' (' + n + ')' : ''); }
W._gcJobNotesTab = { paint: paint, label: label, list: list };
})(window);
