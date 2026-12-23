/* patch ONEPRICE: type on the proposal itself. Each piece of the paper that a person may change points at the piece of the estimate it came
   from; what is typed goes there, the estimate is saved, and the paper is drawn again (same place on the page). The legal words stay as they are. */
function pvTxt(el){ return String(el.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }
function pvPt(){ var st = S.cur; if (!st.pt) st.pt = { _fe: {}, add: [] }; return st.pt; }
function pvWire(o, fr){
  var d = fr.contentDocument, st = S.cur; if (!d || !d.body || !st) return;
  var css = d.createElement('style'); css.id = 'gc-pv-css';
  css.textContent = '@media screen{[data-pv-e]{border-radius:3px;cursor:text;outline:1px dashed transparent;outline-offset:2px;min-width:14px}[data-pv-e]:hover{outline-color:#b45309;background:#fffbeb}[data-pv-e]:focus{outline:2px solid #b45309;background:#fff}span[data-pv-e]:empty{display:inline-block}span[data-pv-e]:empty::before{content:attr(data-pv-ph);color:#9ca3af;font-weight:400}}';
  d.head.appendChild(css);
  var mk = function(el, set, o2){
    if (!el) return; el.setAttribute('data-pv-e', ''); el.setAttribute('contenteditable', 'plaintext-only'); if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true'); el.spellcheck = true;
    var was = pvTxt(el); el.__set = function(){ var v = pvTxt(el); if (v === was) return false; was = v; set(v, el); st.dirty = true; st.unrem = true; st.typed = true; o.__pvDirty = true; return true; }; el.__add = o2 && o2.add; if (o2 && o2.ph) el.setAttribute('data-pv-ph', o2.ph);
  };
  var wrapText = function(node, ph){ var sp = d.createElement('span'); if (node && node.nodeType === 3) { sp.textContent = node.nodeValue.trim(); node.parentNode.insertBefore(d.createTextNode(' '), node); node.parentNode.replaceChild(sp, node); return sp; } return null; };
  /* the project */
  Array.prototype.forEach.call(d.querySelectorAll('.proj > div > b'), function(b){ var k = { 'project:': 'project', 'location:': 'location', 'submitted to:': 'to', 'scope:': 'scope' }[low(pvTxt(b))]; if (!k) return;
    mk(wrapText(b.nextSibling), function(v){ st.overview[k] = v; if (k === 'scope') st.overview._scEdited = true; if (k === 'to') st.overview._toAuto = false; if (k === 'location') st.overview._loAuto = false; }); });
  /* the trades, their lines and prices */
  var secs = st.sections;
  Array.prototype.forEach.call(d.querySelectorAll('ol.scope[data-gc-qe] > li.trade'), function(li, i){
    var sec = secs[i], th = li.querySelector('.th > span'); if (!sec || !th) return;
    var p = priceOf(sec); th.textContent = ''; var a = d.createElement('span'), b = d.createElement('span'), dash = d.createElement('span'); a.textContent = s(sec.trade) || 'Scope of work'; dash.textContent = p == null ? ' ' : ' - '; b.textContent = p == null ? '' : '$' + fmt(p); th.appendChild(a); th.appendChild(dash); th.appendChild(b);
    mk(a, function(v){ sec.trade = v || 'Scope of work'; autoScope(); }); mk(b, function(v){ sec.price = v.replace(/[$\s]/g, ''); sec.own = sec.price !== ''; }, { ph: '+ price' });
    var vis = sec.lines.filter(function(l){ return s(l.t) && !l.h && lineText(l); });
    var lineOf = function(el, l){ mk(el, function(v){ if (!v) { var x = sec.lines.indexOf(l); if (x >= 0) sec.lines.splice(x, 1); return; } l.t = v.replace(/_{2,}/g, BL); l.v = []; }, { add: function(after){ var nl = { t: '', v: [] }; sec.lines.splice(sec.lines.indexOf(l) + 1, 0, nl); var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); lineOf(ne, nl); return ne; } }); };
    Array.prototype.forEach.call(li.querySelectorAll('ul.items > li'), function(el, j){ if (vis[j]) lineOf(el, vis[j]); });
  });
  /* the total: typed here unless it is the trades' own prices added up */
  var tr = d.querySelector('.total[data-gc-totals] .trow'), m = tr && /^(.*?Proposal is:)\s*(.*)$/.exec(pvTxt(tr));
  if (m && !(secs.length && secs.every(function(x){ return priceOf(x) != null; }))) { tr.textContent = m[1] + ' '; var ts = d.createElement('span'); ts.textContent = lumpOf(st) ? m[2] : ''; tr.appendChild(ts); mk(ts, function(v){ st.total = v.replace(/[$\s]/g, ''); }, { ph: '$ type the total' }); }
  /* notes and exclusions */
  var e = S.pvEst || {}, adds = arr(e.propTerms && e.propTerms.add);
  var ptItem = function(el, id, sect){ mk(el, function(v){ var P = pvPt(), own = adds.concat(P.add).filter(function(x){ return s(x.id) === id; }).pop();
      if (!v) { P._fe[id] = false; return; }
      if (own) { P.add = P.add.filter(function(x){ return s(x.id) !== id; }).concat([Object.assign({}, own, { text: v.slice(0, 600) })]); P._fe[id] = true; }
      else { if (id) P._fe[id] = false; id = 'pv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); P.add.push({ id: id, sect: sect, text: v.slice(0, 600), by: meName(), at: nowIso() }); P._fe[id] = true; } },
    { add: function(after){ var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); ptItem(ne, '', sect); return ne; } }); };
  var exL = s(st.exc).split('\n').map(s).filter(Boolean).map(function(t){ return { t: t }; }), exSave = function(){ st.exc = exL.map(function(x){ return s(x.t); }).filter(Boolean).join('\n'); };
  var exItem = function(el, x){ mk(el, function(v){ x.t = v; exSave(); }, { add: function(after){ var nx = { t: '' }; exL.splice(exL.indexOf(x) + 1, 0, nx); var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); exItem(ne, nx); return ne; } }); };
  Array.prototype.forEach.call(d.querySelectorAll('ul[data-gc-pt-excl], ul[data-gc-pt-notes]'), function(ul){ var ex = ul.hasAttribute('data-gc-pt-excl'), own = Array.prototype.filter.call(ul.children, function(x){ return !x.hasAttribute('data-pt-item'); });
    if (ex && own.length === exL.length) own.forEach(function(el, i){ exItem(el, exL[i]); });
    Array.prototype.forEach.call(ul.querySelectorAll('li[data-pt-item]'), function(el){ ptItem(el, s(el.getAttribute('data-pt-item')), ex ? 'excl' : 'note'); }); });
  var isE = function(t){ return t && t.closest ? t.closest('[data-pv-e]') : null; };
  d.addEventListener('keydown', function(ev){ var t = isE(ev.target); if (!t || ev.key !== 'Enter' || ev.isComposing) return; ev.preventDefault(); if (t.__add && pvTxt(t)) { t.__set(); var ne = t.__add(t); ne.focus(); } else t.blur(); });
  d.addEventListener('paste', function(ev){ var t = isE(ev.target); if (!t || t.contentEditable === 'plaintext-only') return; ev.preventDefault(); d.execCommand('insertText', false, s(ev.clipboardData && ev.clipboardData.getData('text/plain')).replace(/\s+/g, ' ')); });
  d.addEventListener('input', function(ev){ if (isE(ev.target)) o.__pvDirty = true; });
  d.addEventListener('focusout', function(ev){ var t = isE(ev.target); if (!t) return; t.__set(); later(function(){ if (!o.__pvDirty || o.__pvBusy) return; if (d.hasFocus() && isE(d.activeElement)) return; pvRedraw(o, fr); }, 60); });
}
/* everything typed → the estimate → saved → the paper again */
function pvRedraw(o, fr){
  var d = fr.contentDocument, st = S.cur; if (!st) return Promise.resolve(); if (o.__pvBusy) return o.__pvBusy;
  Array.prototype.forEach.call(d.querySelectorAll('[data-pv-e]'), function(el){ if (el.__set) el.__set(); });
  o.__pvDirty = false; autoPrice(st); var y = fr.contentWindow.scrollY, msg = o.querySelector('[data-pv-msg]'), why = ready(), e = build('draft'), h = html(e);
  if (!why) { put(e); st.id = e.id; st.dirty = false; }
  if (msg) msg.textContent = why ? 'Not saved yet: ' + why : 'Saved ✓';
  S.lastHtml = h; S.pvEst = e;
  o.__pvBusy = new Promise(function(res){ fr.onload = function(){ try { fr.contentWindow.scrollTo(0, y); pvWire(o, fr); } catch (x) { warn(x); } o.__pvBusy = null; res(); }; fr.srcdoc = h; });
  return o.__pvBusy;
}
