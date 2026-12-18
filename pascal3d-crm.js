/* patch PASCAL3D (CRM page): the "🧊 3D model" button on a lead's / job's 📐 PlanBuilder. It opens the 3D editor for that lead / job
   (/pascal3d/?id=<lead or job id>, built from pascal3d-app/) in a full-screen sheet over the CRM. Shown to PMs, APMs, estimators
   ("Can estimate" too), the office and admins; the server (netlify/functions/pascal3d.js) checks the same rule again, so a hidden
   button is a courtesy, not the lock. Nothing of the 3D editor is loaded on the CRM page itself: only this small file.
   window._gcP3D: btn(pid) → the button's HTML ('' when not allowed / no job), open(pid), close(), allowed() */
(function(){
  'use strict';
  var W = window, D = document;
  if (W._gcP3D) return;
  function s(v){ return v == null ? '' : String(v).trim(); }
  function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me(){ try { return typeof W._gcMeUser2 === 'function' ? W._gcMeUser2() : null; } catch (e) { return null; } }
  function allowed(){
    try { if (W.__GC_AUTH__ && typeof W.__GC_AUTH__.isAdmin === 'function' && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
    try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
    var u = me(); if (!u || u.active === false) return false;
    if (/^office/i.test(s(u.role))) return true;
    try { return !!(W._gcPickRoles && W._gcPickRoles.canEstimate(u)); } catch (e) { return false; }
  }
  function nameOf(pid){
    var c = W._crm || {}, l = [].concat(c.projects || [], c.leads || []);
    for (var i = 0; i < l.length; i++) { var x = l[i]; if (x && s(x.id) === s(pid)) return s(x.name || x.title || x.client || x.po); }
    return '';
  }
  var sheet = null, back = null;
  function close(){ if (sheet) { sheet.remove(); sheet = null; } try { if (back && back.focus) back.focus(); } catch (e) {} back = null; }
  function open(pid){
    pid = s(pid); if (!pid) return null;
    close(); back = D.activeElement;
    sheet = D.createElement('div'); sheet.id = 'gc-p3d-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', '3D model');
    sheet.setAttribute('data-gc-keep', '1'); sheet.setAttribute('data-gcnav-ignore', '1');   /* the CRM's overlay tidy-ups leave it alone */
    sheet.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#fafaf9;display:flex;flex-direction:column';
    var url = '/pascal3d/?id=' + encodeURIComponent(pid) + '&name=' + encodeURIComponent(nameOf(pid));
    sheet.innerHTML = '<iframe data-gc-keep="1" data-gcnav-ignore="1" src="' + esc(url) + '" title="3D model" allow="fullscreen; clipboard-write" style="flex:1;border:0;width:100%;height:100%;display:block"></iframe>';
    D.body.appendChild(sheet);
    return sheet;
  }
  W._gcP3D = {
    allowed: allowed, open: open, close: close,
    btn: function(pid){ pid = s(pid); if (!pid || !allowed()) return ''; return '<button type="button" class="mws-btn" data-p3d-open="' + esc(pid) + '" title="Open this job\'s editable 3D model">🧊 3D model</button>'; }
  };
  D.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p3d-open]') : null; if (!b) return;
    ev.preventDefault(); open(b.getAttribute('data-p3d-open'));
  });
  W.addEventListener('message', function(ev){ if (ev.origin === location.origin && ev.data && ev.data.gcPascal3d === 'close') close(); });
  D.addEventListener('keydown', function(ev){ if (sheet && ev.key === 'Escape') close(); });
})();
