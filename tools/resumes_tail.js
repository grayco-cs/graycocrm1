<script id="gc-patch-hirecv">/*__GC_PATCH_RESUMES__ (owner: "when i get resumes in my email i need those to go in my crm too automatically in hiring")
   The server (_lib/resumemail.js, inside the 15-minute "🌐 All GrayCo e-mail" sync) finds job applications / résumés in the GrayCo
   mailboxes it reads and puts them on the same waiting list as the website's careers form:
     sure  → patch WEB's import (an admin's CRM, the import it already runs) puts the candidate on the Hiring board at Applied —
             here: the source (Indeed / ZipRecruiter / LinkedIn / Facebook / E-mail), the position (only an exact match), the
             résumé as a CRM file reference (already in the file store — not downloaded again), "📄 from e-mail <date>" and the
             link back to the e-mail in Notes. The same e-mail or phone already on the board → not added twice.
     maybe → Admin → Hiring: "📄 Maybe résumés — review" (Add · Not a resume). Not a resume = archived on the server, never deleted.
   Admins only (the Hiring board is admin-only; the server checks too). Nothing here e-mails or texts anyone.
   API: window._gcResumes = { load, paint, mount, decide, rows, state } */
(function(){
'use strict';
if (window.__GC_PATCH_RESUMES__) return; window.__GC_PATCH_RESUMES__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
var FN = '/.netlify/functions/website-intake';
var S = { rows: [], at: 0, busy: false, msg: {}, err: '', log: [] };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function digits10(p){ var d = s(p).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function log(x){ S.log.push(Object.assign({ at: new Date().toISOString() }, x)); if (S.log.length > 40) S.log.shift(); }
function call(url, body){
  return W.fetch(url, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t || '{}'); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } j._ok = r.ok; return j; }); },
      function(){ return { _ok: false, error: 'Could not reach the server — check the internet connection.' }; });
}
function day(v){ var d = new Date(v); if (isNaN(d)) return ''; try { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s(v).slice(0, 10); } }

/* ── 1. an e-mailed application → its candidate (patch WEB's import calls this for every application it files) ── */
W._gcResumeCand = function(a, c, list){
  if (!a || a.via !== 'email' || !c) return c;
  var e = low(a.email), p = digits10(a.phone);
  if ((e || p) && arr(list).some(function(x){ return x && !x.deleted && ((e && low(x.email) === e) || (p && digits10(x.phone) === p)); })) { log({ dup: a.id }); return null; }   /* already on the board */
  var r = a.resume || null, d = s(a.at).slice(0, 10);
  c.source = s(a.source) || 'E-mail';
  c.position = s(a.position);
  c.resume = r && r.ref ? r.ref : '';
  c.resumeName = r ? s(r.name) + (r.ref ? '' : ' (not kept: ' + (s(r.why) || 'open the e-mail') + ')') : '';
  if (r && r.ref) c._files = { resume: { ref: r.ref, name: s(r.name), type: s(r.type), size: r.size || 0, hash: s(r.hash), uploadedAt: s(a.at), by: 'Résumés from e-mail' } };
  c.notes = ['📄 from e-mail ' + day(a.at) + (a.mailbox ? ' (to ' + a.mailbox + ')' : ''), a.subject ? 'Subject: ' + a.subject : '', a.gmail ? 'E-mail: ' + a.gmail : ''].filter(Boolean).join('\n');
  c.emailLink = s(a.gmail); c.emailMid = s(a.mid); c.emailAppId = s(a.id); c.fromEmail = true;
  if (d) c.appliedDate = d;
  return c;
};

/* the same-person check needs the Hiring list as the cloud has it: e-mailed applications wait (not imported, not marked) until a
   pull has got through (FIELDFAST's __gcPulledOkAt) and the screen has had a moment to take it */
var firstOk = 0;
W._gcResumeHold = function(a){ if (!a || a.via !== 'email') return false; if (!firstOk) firstOk = +W.__gcPulledOkAt || 0; return !(firstOk && Date.now() - firstOk > 3000); };

/* ── 2. Admin → Hiring: "📄 Maybe résumés — review" ── */
var CSS = '#gc-res-maybe{margin:0 0 12px;border:1px solid #fcd34d;border-radius:10px;background:#fffbeb;color:#422006;padding:10px 12px;font:13px Inter,Arial,sans-serif}'
  + '#gc-res-maybe .hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#gc-res-maybe .hd b{font-size:13px;color:#78350f}#gc-res-maybe .hd small{color:#92400e}#gc-res-maybe .sp{flex:1}'
  + '#gc-res-maybe .row{background:#fff;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;margin-top:8px;display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}'
  + '#gc-res-maybe .who{flex:1 1 260px;min-width:0;overflow-wrap:anywhere}#gc-res-maybe .who b{color:#1f2937}#gc-res-maybe .meta{color:#6b7280;font-size:12px;margin-top:2px}'
  + '#gc-res-maybe .acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#gc-res-maybe button,#gc-res-maybe a.lnk{font:700 12px Inter,Arial,sans-serif;border-radius:7px;padding:6px 10px;cursor:pointer;text-decoration:none;border:1px solid #d1d5db;background:#fff;color:#374151}'
  + '#gc-res-maybe button.add{background:#16a34a;border-color:#16a34a;color:#fff}#gc-res-maybe button:disabled{opacity:.6;cursor:default}#gc-res-maybe .msg{flex-basis:100%;font-size:12px;color:#166534}#gc-res-maybe .msg.bad{color:#b91c1c}'
  + '@media (max-width:560px){#gc-res-maybe .acts{width:100%}#gc-res-maybe .acts>*{flex:1 1 auto;text-align:center}}';
function css(){ if (D.getElementById('gc-res-css')) return; var st = D.createElement('style'); st.id = 'gc-res-css'; st.textContent = CSS; D.head.appendChild(st); }
function rowHtml(r){
  var m = S.msg[r.id];
  return '<div class="row" data-id="' + esc(r.id) + '"><div class="who"><b>' + (r.name ? esc(r.name) : '<i>name not found</i>') + '</b>'
    + (r.position ? ' · ' + esc(r.position) : '') + ' · ' + esc(r.source || 'E-mail') + ' · ' + esc(day(r.at))
    + '<div class="meta">' + (r.subject ? '“' + esc(r.subject) + '”' : '') + (r.mailbox ? ' · to ' + esc(r.mailbox) : '') + (r.why ? ' · ' + esc(r.why) : '') + '</div></div>'
    + '<div class="acts"><button type="button" class="add" data-res="add"' + (m && m.busy ? ' disabled' : '') + '>Add to Hiring</button><button type="button" data-res="no"' + (m && m.busy ? ' disabled' : '') + '>Not a resume</button>'
    + (r.resume && r.resume.ref ? '<a class="lnk" href="' + esc(r.resume.ref) + '" data-name="' + esc(r.resume.name) + '">📄 Résumé</a>' : '')
    + (r.gmail ? '<a class="lnk" href="' + esc(r.gmail) + '" target="_blank" rel="noopener">✉ E-mail</a>' : '') + '</div>'
    + (m && m.text ? '<div class="msg' + (m.bad ? ' bad' : '') + '" role="status">' + esc(m.text) + '</div>' : '') + '</div>';
}
function paint(){
  var el = D.getElementById('gc-res-maybe'); if (!el) return;
  var rows = S.rows, h = '';
  if (rows.length || S.err) {
    h = '<div class="hd"><b>📄 Maybe résumés — review (' + rows.length + ')</b><small>e-mails that might be job applications — Add puts them on the board at Applied</small><span class="sp"></span><button type="button" data-res="reload">↻</button></div>'
      + (S.err ? '<div class="msg bad">' + esc(S.err) + '</div>' : '') + rows.map(rowHtml).join('');
  }
  el.style.display = h ? '' : 'none';
  if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
}
function load(force){
  if (!isAdmin() || S.busy) return Promise.resolve(S.rows);
  if (!force && Date.now() - S.at < 60000) { paint(); return Promise.resolve(S.rows); }
  S.busy = true; S.at = Date.now();
  return call(FN + '?resumes=maybe').then(function(j){
    S.busy = false;
    if (!j._ok) { S.err = j.error || 'Could not load the maybe résumés.'; paint(); return S.rows; }
    S.err = ''; S.rows = arr(j.rows); paint(); return S.rows;
  });
}
/* the import may be running already (patch WEB's own look): wait for it and ask again, a few times */
function importNow(n){
  if (!(W._gcWEB && W._gcWEB.importApps)) return Promise.resolve({});
  return Promise.resolve(W._gcWEB.importApps(true)).then(function(x){
    if (x && x.skipped && n < 10) return new Promise(function(res){ ST.call(W, function(){ res(importNow(n + 1)); }, 1500); });
    return x || {};
  });
}
function decide(id, act){
  var m = S.msg[id] = { busy: true, text: act === 'add' ? 'Adding…' : 'Moving to the archive…' }; paint();
  return call(FN + '?act=resume', { id: id, do: act }).then(function(j){
    if (!j._ok || !j.ok) { S.msg[id] = { text: j.error || 'Could not save — try again.', bad: true }; paint(); return j; }
    if (act === 'no') { S.rows = S.rows.filter(function(r){ return r.id !== id; }); delete S.msg[id]; paint(); log({ archived: id }); return j; }
    var imp = importNow(0);
    return Promise.resolve(imp).then(function(x){
      S.rows = S.rows.filter(function(r){ return r.id !== id; }); delete S.msg[id];
      var on = arr(W._crm && W._crm.candidates).some(function(c){ return c && c.emailAppId === id; });
      toast(on ? '✓ Added to Hiring (Applied).' : (x && (x.skipped || x.error)) || W._gcResumeHold({ via: 'email' }) ? '✓ Marked as a résumé — it goes on the Hiring board in a moment.' : 'Already on the Hiring board (same e-mail or phone) — not added twice.');
      paint(); log({ added: id, n: x && x.added }); return j;
    });
  });
}
function toast(msg){ var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = msg; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#14532d;color:#fff;padding:10px 16px;border-radius:10px;z-index:100090;font:14px Inter,Arial,sans-serif;max-width:90vw'; D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, 4500); }
function header(){
  var b0 = [].filter.call(D.querySelectorAll('main b'), function(x){ return s(x.textContent) === 'Hiring Pipeline'; })[0];
  return b0 && b0.parentElement && b0.parentElement.parentElement;
}
function mount(){
  try {
    var cur = D.getElementById('gc-res-maybe');
    if (!isAdmin()) { if (cur) cur.remove(); return; }
    var row = header();
    if (!row) { if (cur) cur.remove(); return; }
    if (cur && cur.previousElementSibling === row) return;
    css();
    if (!cur) {
      cur = D.createElement('div'); cur.id = 'gc-res-maybe'; cur.setAttribute('data-gc-keep', '1'); cur.style.display = 'none';
      cur.addEventListener('click', function(e){
        var b = e.target.closest && e.target.closest('button[data-res]'); if (!b) return;
        var a = b.getAttribute('data-res');
        if (a === 'reload') { load(true); return; }
        var r = b.closest('.row'); if (r) decide(r.getAttribute('data-id'), a);
      });
    }
    row.parentElement.insertBefore(cur, row.nextSibling);
    paint(); load(false);   /* the Hiring board just opened: one look (at most once a minute) — no timer asks the server */
  } catch (e) {}
}
SI.call(W, mount, 1500);   /* looks at the page only */

W._gcResumes = { load: load, paint: paint, mount: mount, decide: decide, rows: function(){ return S.rows.slice(); }, state: function(){ return { rows: S.rows.length, err: S.err, log: S.log.slice() }; } };
try { console.log('[GC] 📄 Résumés from e-mail → Hiring, with "Maybe résumés — review" (patch RESUMES) — _gcResumes.state()'); } catch (e) {}
})();
</script>
