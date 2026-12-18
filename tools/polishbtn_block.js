/* __GC_PATCH_POLISHBTN__ — patch POLISHBTN (owner 12/18: "all the buttons need to be uniform ... don't take its look away, just shape it up a little
   better"). ONE button family for the staff CRM's main screens (Home / My day, Leads + the lead drawer, Jobs + the job page, Estimates + the Estimate Builder, Schedule,
   To-Do, Settings, Payroll / Time, Invoices). It KEEPS every button's own colors, gradients, shine and shadows; it only makes the SHAPE uniform
   per tier (height, corner radius, side padding, font size and weight) and lines buttons up in their row. Nothing moves, merges or hides;
   every button keeps its place and its click.
     The family is the data-gcbtn attribute (tokens), not a class: the page's own plain-pill style is ":not([class])", and a class on those
     buttons would change their colors.
     tiers (data-gcbtn="gcbtn <tier> <kind>"; on the phone app, html._fieldmode, every tier takes the app's one 46 px · radius 12 · 15 px shape):
                                    act    action buttons            36 px (44 px on a phone) · radius 8 · 13 px / 700
                                    sm     small row buttons (EDIT)  26 px (32 px on a phone) · radius 6 · 11 px / 600
                                    chip   pill filters / chips      32 px (36 px on a phone) · pill   · 12.5 px / 700
                                    icon   icon-only buttons         32 px square (40 px on a phone) · radius 8 · 15 px / 600
     kind (meaning only, no new colors): pri (the first solid-colored action in its row) · sec · quiet (no fill, no border) · danger
   Left alone: the left menu, the top bar, tab strips (square tabs), big tiles (over 52 px tall and built of blocks, e.g. the field Clock
   in/out tiles, stat cards), inputs,
   the simple phone app's own 44 px buttons (FIELDSIMPLE .gcfp-shell), the compact list-row icons (.gc-rowicons), anything marked data-gcb-skip. No timers, no cloud calls, no pop-ups;
   a MutationObserver tags new buttons once (one animation frame). */
(function(){
  'use strict';
  var W = window, D = document;
  if (W.__gcPolishBtn) return; W.__gcPolishBtn = true;
  /* where the family applies: the main screens and their overlays (My day, the lead drawer, the job page, the Estimate Builder) */
  var SCOPE = '#root main, #gc-md, #gcl-drawer, #_gcJobDash, #gc-leads-hub, #gc-est-wrap';
  var SKIP = 'nav, aside, #gc-topbar, [role=tablist], [data-gcb-skip], .gcfp-shell, .gcfp-grid, .gc-rowicons';
  var TIERS = ['act', 'sm', 'chip', 'icon'];
  var BTN = 'button,[role=button],label.gc-bp-topbtn';   /* + the job page's ⬆ Upload plan set (a file-picker label dressed as a button) */
  /* an id in the selector: the family's shape wins over older per-screen button rules (it never sets a color) */
  var IN = ':is(#root,#gc-md,#gcl-drawer,#_gcJobDash,#gc-leads-hub,#gc-est-wrap) ';
  function sel(t, pre){ return (pre || '') + IN + '[data-gcbtn][data-gcbtn][data-gcbtn~="' + t + '"]'; }   /* id + 3 attributes: above per-screen rules like 'html.x #y .z > .w' */
  function pad(h){ return 'padding-top:calc((' + h + 'px - 1.2em) / 2 - 1px)!important;padding-bottom:calc((' + h + 'px - 1.2em) / 2 - 1px)!important;'; }
  var FM = 'html._fieldmode ';
  var CSS = ''
    /* the height comes from the padding (the text sits in the middle whatever the button's own display is); min-height is the floor */
    + sel('gcbtn') + '{box-sizing:border-box!important;height:auto!important;line-height:1.2!important;vertical-align:middle}\n'
    + sel('act') + '{min-height:36px!important;border-radius:8px!important;' + pad(36) + 'padding-left:12px!important;padding-right:12px!important;font-size:13px!important;font-weight:700!important}\n'
    + sel('sm') + '{min-height:26px!important;border-radius:6px!important;' + pad(26) + 'padding-left:8px!important;padding-right:8px!important;font-size:11px!important;font-weight:600!important}\n'
    + sel('chip') + '{min-height:32px!important;border-radius:999px!important;' + pad(32) + 'padding-left:13px!important;padding-right:13px!important;font-size:12.5px!important;font-weight:700!important}\n'
    + sel('icon') + '{min-height:32px!important;min-width:32px!important;border-radius:8px!important;' + pad(32) + 'padding-left:4px!important;padding-right:4px!important;font-size:15px!important;font-weight:600!important;text-align:center}\n'
    + sel('nw') + '{white-space:nowrap!important}\n'
    + '[data-gcbtn-row]{align-items:center!important}\n'
    + '[data-gcbtn-new]{transition:none!important}\n'   /* the new shape snaps in at once (a button with "transition: all" would grow); hover effects work after */
    + '[data-gcbtn]:focus-visible{outline:2px solid #ea580c!important;outline-offset:2px}\n'
    + '@media (max-width:640px),(pointer:coarse){'
    + sel('act') + '{min-height:44px!important;' + pad(44) + 'padding-left:14px!important;padding-right:14px!important}'
    + sel('sm') + '{min-height:32px!important;' + pad(32) + 'padding-left:10px!important;padding-right:10px!important}'
    + sel('chip') + '{min-height:36px!important;' + pad(36) + '}'
    + sel('icon') + '{min-height:40px!important;min-width:40px!important;' + pad(40) + 'padding-left:6px!important;padding-right:6px!important}}\n'
    /* the phone app (html._fieldmode) already makes every button in <main> 46 px · radius 12 · 15 px: the family uses that same shape there,
       on the overlays too (the lead drawer, My day), so a phone screen has ONE button shape */
    + sel('gcbtn', FM) + '{min-height:46px!important;border-radius:12px!important;font-size:15px!important;' + pad(46) + '}\n'
    + sel('icon', FM) + '{min-width:46px!important;font-weight:600!important}\n'
    + sel('sm', FM) + '{font-weight:600!important}\n'
    + sel('act', FM) + ',' + sel('chip', FM) + '{font-weight:700!important}\n';
  function addCss(){
    if (D.getElementById('gc-polishbtn-css')) return;
    var st = D.createElement('style'); st.id = 'gc-polishbtn-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st);   /* in <head>: before the page's own styles, the ids in the selectors carry it */
  }
  var ICON = { '🗑': 'Delete', '↻': 'Refresh', '⟳': 'Refresh', '‹': 'Previous', '›': 'Next', '←': 'Back', '→': 'Next', '✕': 'Close', '×': 'Close', '✖': 'Close', '✏': 'Edit', '✎': 'Edit', '⋯': 'More', '…': 'More', '⚙': 'Settings', '📞': 'Call', '💬': 'Text', '✉': 'E-mail', '📋': 'Copy', '🔍': 'Search', '+': 'Add', '＋': 'Add', '−': 'Remove', '▲': 'Move up', '▼': 'Move down', '↑': 'Move up', '↓': 'Move down', '⬇': 'Download', '🖨': 'Print', '📎': 'Attach', '📷': 'Photo', '🎤': 'Speak' };
  function txt(b){ return String(b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim(); }
  function rgb(c){ var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c || ''); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] } : null; }
  function solid(cs){
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
    var c = rgb(cs.backgroundColor); if (!c || c.a < 0.6) return false;
    var mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b), l = (mx + mn) / 2;
    return l < 200 && (mx - mn) > 40;   /* a real color, not white / grey / a light tint */
  }
  function iconOnly(t){ return !!t && t.length <= 3 && !/[a-z0-9]/i.test(t); }
  function isTab(b, cs){
    if (b.getAttribute('role') === 'tab') return true;
    var r = parseFloat(cs.borderTopLeftRadius) || 0;
    return r === 0 && (parseFloat(cs.borderBottomWidth) >= 2 && parseFloat(cs.borderTopWidth) === 0 || (cs.backgroundColor === 'rgba(0, 0, 0, 0)' && parseFloat(cs.borderTopWidth) === 0 && parseFloat(cs.borderBottomWidth) > 0));
  }
  function tierOf(b){
    var cs = getComputedStyle(b), t = txt(b);
    var rc = b.getBoundingClientRect(), h = rc.height;
    var fsz = parseFloat(cs.fontSize) || 13;
    if (!h) { h = parseFloat(cs.height); if (!isFinite(h)) h = fsz * 1.25 + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0); }
    if (isTab(b, cs)) return null;
    /* a big tile (a stat card, a Settings hub card, the field Clock in/out tiles) keeps its size: tall AND built of blocks. A short label
       that happens to wrap while the page is still laying out is NOT a tile (the height alone is not trusted) */
    if (h > 52 && (b.querySelector('div,p,br,small,ul,table,h1,h2,h3,h4') || /\n/.test(String(b.innerText || '').trim()))) return null;
    var rad = parseFloat(cs.borderTopLeftRadius) || 0;
    var tier = iconOnly(t) ? 'icon' : (h < 24 || fsz <= 10.5) ? 'sm' : (rad >= 14 && rad >= h / 2 - 1) ? 'chip' : h < 26 ? 'sm' : 'act';   /* a tiny pill in a table cell is a small button, not a 32 px chip */
    var kind = 'sec';
    var col = rgb(cs.color), bgc = rgb(cs.backgroundColor);
    var reddish = function(c){ return c && c.r > 150 && c.g < 90 && c.b < 90; };
    if (/🗑|\b(delete|remove)\b/i.test(t) && (reddish(col) || reddish(bgc) || /🗑/.test(t))) kind = 'danger';
    else if ((!bgc || bgc.a < 0.05) && (!cs.backgroundImage || cs.backgroundImage === 'none') && !(parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none')) kind = 'quiet';
    else if (tier === 'act' && solid(cs)) kind = 'pri';
    return { tier: tier, kind: kind, nw: t.length <= 24 && !b.querySelector('br,div,p') ? 'nw' : '' };   /* a short label stays on one line */
  }
  function tag(b){
    if (b.hasAttribute('data-gcbtn') || b.hasAttribute('data-gcbtn-no')) return false;
    if (!b.closest(SCOPE) || b.closest(SKIP)) return false;
    if (b.tagName === 'INPUT' || b.isContentEditable) return false;
    var o; try { o = tierOf(b); } catch (e) { o = null; }
    if (!o) { b.setAttribute('data-gcbtn-no', '1'); return false; }
    b.setAttribute('data-gcbtn', ['gcbtn', o.tier, o.kind, o.nw].filter(Boolean).join(' '));
    if (!b.getAttribute('aria-label') && iconOnly(txt(b))) { var nm = b.title || ICON[txt(b).replace(/\uFE0F/g, '')]; if (nm) b.setAttribute('aria-label', nm); }   /* icon-only: a spoken name */
    return true;
  }
  function has(b, t){ return (' ' + (b.getAttribute('data-gcbtn') || '') + ' ').indexOf(' ' + t + ' ') > -1; }
  /* at most ONE primary per row (a meaning tag only — the colors stay exactly as they are); a flex row lines its buttons up */
  function rows(list){
    var seen = [];
    list.forEach(function(b){ var p = b.parentElement; if (p && seen.indexOf(p) < 0) seen.push(p); });
    seen.forEach(function(p){
      var kids = [].filter.call(p.children, function(c){ return c.hasAttribute && c.hasAttribute('data-gcbtn'); });
      if (kids.length < 2) return;
      try { if (/flex/.test(getComputedStyle(p).display)) p.setAttribute('data-gcbtn-row', '1'); } catch (e) {}
      kids.filter(function(c){ return has(c, 'pri'); }).slice(1).forEach(function(c){ c.setAttribute('data-gcbtn', c.getAttribute('data-gcbtn').replace(/\bpri\b/, 'sec')); });
    });
  }
  var Q = [], queued = false;
  function run(){
    queued = false; var roots = Q.splice(0), done = [];
    roots.forEach(function(r){
      if (!r || !r.isConnected) return;
      var list = (r.matches && r.matches(BTN)) ? [r] : [];
      list = list.concat([].slice.call(r.querySelectorAll ? r.querySelectorAll(BTN) : []));
      list.forEach(function(b){ if (tag(b)) done.push(b); });
    });
    if (done.length) {
      rows(done);
      done.forEach(function(b){ b.setAttribute('data-gcbtn-new', '1'); });
      var off = function(){ done.forEach(function(b){ b.removeAttribute('data-gcbtn-new'); }); };
      try { void D.documentElement.offsetHeight; } catch (e) {}   /* the new shape is applied (no animation) before the flag goes */
      if (W.requestAnimationFrame) W.requestAnimationFrame(function(){ W.requestAnimationFrame(off); }); else off();
    }
  }
  function want(n){ Q.push(n); if (!queued) { queued = true; (W.requestAnimationFrame || function(f){ return f(); })(run); } }
  W._gcPolishBtn = { css: CSS, tiers: TIERS, scope: SCOPE, skip: SKIP, sel: BTN, attr: 'data-gcbtn', scan: function(root){ want(root || D.documentElement); run(); }, tierOf: tierOf };
  /* it sits early in <head> (the page is large and the screens draw long before its end is read): the style goes in now and the
     observer watches the whole document, so every button is tagged the moment it is drawn */
  function start(){
    addCss();
    want(D.documentElement);
    try {
      new MutationObserver(function(ms){
        for (var i = 0; i < ms.length; i++) { var a = ms[i].addedNodes; for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) want(a[j]); }
      }).observe(D.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }
  start();
})();
