/* __GC_PATCH_TERMINATE__ — ⚙ Admin → 📥 To assign (tools/patch_TERMINATE.py; server: netlify/functions/_lib/terminate.js, exec-admin.js).
   Owner (12/8): "If [an Owner] says to terminate employee in the GrayCo text it means to archive their account; all jobs and stuff they
   are working on gets sent directly to admin for them to assign, and the employee is locked out of his accounts immediately."
   An Owner texts TERMINATE <name> to the GrayCo number: the person is locked out and archived at once, and every open job / lead /
   to-do / estimate / approval / scheduled item of theirs waits here for an Owner to pick the new person (one tap per item).
   The phone shows only the Owner To-Do that points here. Owners only (the server refuses anyone else). */
(function(W){
'use strict';
if (W.__GC_PATCH_TERMINATE__) return; W.__GC_PATCH_TERMINATE__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var FN = '/.netlify/functions/exec-admin';
var KIND = { job: '🏗 Job', lead: '📇 Lead', inbox: '📥 Lead', todo: '✅ To-do', estimate: '🧮 Estimate', approval: '🟢 Approval', schedule: '📅 Schedule' };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function api(q, body){
  return W.fetch(FN + (q || ''), { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    .then(function(r){ return r.json().then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; return j; }, function(){ return { ok: false, error: 'The server answered ' + r.status }; }); },
          function(e){ return { ok: false, error: 'Could not reach the server (' + s(e && e.message) + ').' }; });
}
function when(v){ var t = Date.parse(s(v)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(v).slice(0, 16); } }
function css(){
  if (D.getElementById('gc-term-css')) return;
  var st = D.createElement('style'); st.id = 'gc-term-css';
  st.textContent = '.gct{font:14px Inter,Arial,sans-serif;color:#0f172a}.gct h4{margin:14px 0 6px;font-size:15px}.gct .n{color:#475569;font-size:12.5px}'
    + '.gct-card{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff;box-sizing:border-box;max-width:100%}'
    + '.gct-it{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:7px 0;border-top:1px solid #f1f5f9}.gct-it:first-of-type{border-top:0}'
    + '.gct-it .l{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.gct-k{display:inline-block;border-radius:999px;padding:0 8px;font:700 11.5px Inter,Arial,sans-serif;line-height:20px;background:#eef2ff;color:#3730a3;margin-right:6px}'
    + '.gct select{min-height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px;font:14px Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box}'
    + '.gct-b{min-height:38px;padding:0 12px;border-radius:9px;border:1px solid #2563eb;background:#2563eb;color:#fff;font:700 13px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gct-msg{margin:6px 0;font-size:13px}';
  (D.head || D.documentElement).appendChild(st);
}
var UI = { j: null, msg: '', err: false };
function paint(box){
  css(); var j = UI.j || {}, out = '<div class="gct">';
  if (UI.msg) out += '<div class="gct-msg" role="status" style="color:' + (UI.err ? '#b91c1c' : '#166534') + '">' + esc(UI.msg) + '</div>';
  if (j.error) { box.innerHTML = out + '<div style="color:#b91c1c">' + esc(j.error) + '</div></div>'; return; }
  out += '<div class="n">When an Owner texts <b>TERMINATE &lt;name&gt;</b> to the GrayCo number, that person is locked out and archived at once, and everything open that was theirs waits here. Pick who takes each one. (Text <b>UNDO &lt;code&gt;</b> within 24 h to reverse.)</div>';
  var open = arr(j.open), people = arr(j.people), groups = {}, order = [];
  open.forEach(function(x){ if (!groups[x.code]) { groups[x.code] = []; order.push(x.code); } groups[x.code].push(x); });
  out += '<h4>📥 To assign (' + open.length + ')</h4>';
  if (!open.length) out += '<div class="n">Nothing waiting.</div>';
  var opts = '<option value="">Pick a person…</option>' + people.map(function(p){ return '<option value="' + esc(p.email) + '">' + esc(p.name) + (p.title ? ' · ' + esc(p.title) : '') + '</option>'; }).join('');
  order.forEach(function(code){
    var g = groups[code], f = g[0];
    out += '<div class="gct-card"><b>' + esc(f.wasTitle) + ' ' + esc(f.wasFirst) + '</b> <span class="n">terminated ' + esc(when(f.at)) + ' · ' + g.length + ' waiting · UNDO ' + esc(code) + '</span>'
      + g.map(function(x){ return '<div class="gct-it" data-q="' + esc(x.id) + '"><div class="l"><span class="gct-k">' + esc(KIND[x.kind] || x.kind) + '</span>' + esc(x.label || x.recId) + (arr(x.roles).length ? ' <span class="n">— was ' + esc(arr(x.roles).join(', ')) + '</span>' : '') + '</div>'
        + '<select aria-label="Who takes it">' + opts + '</select><button type="button" class="gct-b" data-a="assign">Assign</button></div>'; }).join('') + '</div>';
  });
  var tr = arr(j.terminations).slice().reverse();
  if (tr.length) out += '<h4>Recent terminations</h4>' + tr.slice(0, 8).map(function(t){ return '<div class="n">' + esc(when(t.at)) + ' — ' + esc(t.title) + ' ' + esc(t.first) + ' (' + esc(t.code) + ', ' + esc(t.n) + ' items' + (t.status === 'undone' ? ', undone' : '') + ')' + (arr(t.notDone).length ? ' · not done: ' + esc(arr(t.notDone).join('; ')) : '') + '</div>'; }).join('');
  box.innerHTML = out + '</div>';
}
function load(box){ return api('?action=toassign').then(function(j){ UI.j = j; paint(box); }); }
function render(box){
  css(); box.innerHTML = '<div class="gct n">Loading…</div>';
  if (!box.__gct) { box.__gct = true; box.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-a="assign"]') : null; if (!b || !box.contains(b)) return;
    e.preventDefault(); var row = b.closest('[data-q]'), sel = row && row.querySelector('select'), who = s(sel && sel.value);
    if (!who) { UI.err = true; UI.msg = 'Pick the person first.'; return paint(box); }
    b.disabled = true;
    api('', { action: 'term-assign', id: row.getAttribute('data-q'), email: who }).then(function(j){
      UI.err = !(j && j.ok); UI.msg = j && j.ok ? 'Assigned to ' + s(j.assignedTo) + '.' : s(j && j.error) || 'Did not work — try again.';
      return load(box);
    });
  }); }
  load(box);
}
var tries = 0, added = false;
function install(){
  if (!added && typeof W._gcAdmAddSection === 'function') {
    added = true;
    W._gcAdmAddSection({ id: 'termassign', after: 'execs', ic: '📥', t: 'To assign', d: 'Owners: the open work of someone terminated by text — pick who takes each item', render: render });
  }
  if (!added && ++tries < 12) ST.call(W, install, tries < 4 ? 1500 : 5000);
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ ST.call(W, install, 0); }); else ST.call(W, install, 0);
W._gcTermUI = { render: render, reload: load };
try { console.log('[GC] 📥 To assign (patch TERMINATE) — _gcTermUI'); } catch (e) {}
})(window);
