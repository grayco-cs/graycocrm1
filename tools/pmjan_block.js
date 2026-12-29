/* patch PMJAN (owner 12/16: "We are hiring 2 new project managers start of the year this has to be working order for them to use").
   Gate by ROLE, never by name. Nothing here starts a timer that calls the cloud. */
(function(){
'use strict';
if (window.__GC_PMJAN__) return; window.__GC_PMJAN__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' ? v : {}; }
function low(v){ return s(v).trim().toLowerCase(); }
function nowIso(){ return new Date().toISOString(); }

/* ═══ SHEET: the page's own question sheet (window.prompt / confirm / alert are blocking pop-ups — CLAUDE.md "no prompt()") ═══════
   window._gcSheet({ title, text, input: { value, placeholder, lines }, choices: [{ label, value, primary, danger }], cancel }) → Promise:
   the chosen choice's value (with an input: the typed text for the primary choice), or null for Cancel / a tap outside. */
function sheet(o){
  o = obj(o);
  return new Promise(function(res){
    var old = D.getElementById('gc-sheet'); if (old) { try { old.__res && old.__res(null); } catch (e) {} old.remove(); }
    var ov = D.createElement('div'); ov.id = 'gc-sheet'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
    var bx = D.createElement('div'); bx.style.cssText = 'background:#fff;color:#111827;width:100%;max-width:520px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:88vh;overflow:auto';
    var done = false; function fin(v){ if (done) return; done = true; ov.remove(); res(v); } ov.__res = fin;
    if (o.title) { var h = D.createElement('div'); h.style.cssText = 'font:800 16px Inter,Arial,sans-serif;margin:0 0 6px'; h.textContent = o.title; bx.appendChild(h); }
    if (o.text) { var tx = D.createElement('div'); tx.style.cssText = 'white-space:pre-line;font-size:14.5px;line-height:1.4;margin:0 0 12px;color:#374151'; tx.textContent = o.text; bx.appendChild(tx); }
    var inp = null;
    if (o.body && o.body.nodeType && !o.inputFirst) bx.appendChild(o.body);
    if (o.input) { var I = obj(o.input); inp = D.createElement(I.lines > 1 ? 'textarea' : 'input'); if (I.lines > 1) inp.rows = I.lines; inp.value = s(I.value); inp.placeholder = s(I.placeholder); inp.setAttribute('data-gc-sheet-input', '1');
      inp.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:11px 12px;border:1px solid #d1d5db;border-radius:10px;font:15px Inter,Arial,sans-serif';
      inp.addEventListener('keydown', function(e){ if (e.key === 'Enter' && !(I.lines > 1)) { e.preventDefault(); var p = arr(o.choices).filter(function(c){ return c.primary; })[0] || arr(o.choices)[0]; fin(p && p.value !== undefined && p.value !== true ? p.value : inp.value); } if (e.key === 'Escape') fin(null); });
      bx.appendChild(inp); }
    if (o.body && o.body.nodeType && o.inputFirst) bx.appendChild(o.body);
    var ch = arr(o.choices).length ? o.choices : [{ label: 'OK', value: true, primary: true }];
    ch.forEach(function(c){
      var b = D.createElement('button'); b.type = 'button'; b.textContent = s(c.label); b.setAttribute('data-gc-sheet', s(c.key || c.label));
      b.style.cssText = 'display:block;width:100%;margin:0 0 8px;padding:13px;border-radius:12px;font:800 15px Inter,Arial,sans-serif;cursor:pointer;' + (c.primary ? 'border:0;background:#16a34a;color:#fff' : c.danger ? 'border:0;background:#dc2626;color:#fff' : 'border:1px solid #d1d5db;background:#fff;color:#111827');
      b.addEventListener('click', function(e){ e.stopPropagation(); fin(inp && (c.value === undefined || c.value === true) ? inp.value : (c.value === undefined ? true : c.value)); }); bx.appendChild(b);
    });
    if (o.cancel !== false) { var cb = D.createElement('button'); cb.type = 'button'; cb.textContent = s(o.cancel) || 'Cancel'; cb.setAttribute('data-gc-sheet', 'cancel');
      cb.style.cssText = 'display:block;width:100%;margin:0;padding:12px;border-radius:12px;border:1px solid #e5e7eb;background:#f9fafb;color:#374151;font:700 15px Inter,Arial,sans-serif;cursor:pointer';
      cb.addEventListener('click', function(e){ e.stopPropagation(); fin(null); }); bx.appendChild(cb); }
    ov.appendChild(bx); ov.addEventListener('click', function(e){ if (e.target === ov) fin(null); });
    (D.body || D.documentElement).appendChild(ov);
    if (inp) { try { inp.focus(); if (inp.select) inp.select(); } catch (e) {} }
  });
}
W._gcSheet = sheet;
/* patch OKSHEET: window._gcOk(msg) — confirm(msg) for a click handler, asked on the page (see tools/patch_OKSHEET.py) */
var OKD = null, OKN = Date.now, OKC = null;   /* OKC: the last press (a handler that waits for something before it asks has no event any more) */
try { W.addEventListener('click', function(e){ OKC = { el: e.target, at: OKN() }; }, true); } catch (e) {}
/* patch REPRESS: press the button again; a list drawn again / a closed menu took it off the page → its twin, else itself from a hidden holder */
function same(a, b){ var f = function(e){ return Array.prototype.filter.call(e.attributes, function(x){ return !/^(style|class|aria-|disabled|title)/.test(x.name); }).map(function(x){ return x.name + '=' + x.value; }).sort().join('|') + '#' + s(e.textContent).trim(); }; return f(a) === f(b); }
function press(el){
  if (el.isConnected) return el.click();
  var b = (el.closest && el.closest('button,a,label,[role=button],[data-a]')) || el, root = b, t = null;
  if (b.attributes.length > 1) t = Array.prototype.filter.call(D.getElementsByTagName(b.tagName), function(x){ return same(x, b); });
  if (t && t.length === 1) return t[0].click();
  while (root.parentNode && root.parentNode.nodeType === 1) root = root.parentNode;
  var h = D.createElement('div'); h.style.display = 'none'; h.setAttribute('data-gc-keep', '1'); h.appendChild(root); D.body.appendChild(h);
  try { el.click(); } finally { h.remove(); }
}
W._gcOk = function(msg){
  var ev = W.event, el = ev && ev.type === 'click' ? ev.target : OKC && OKN() - OKC.at < 4000 ? OKC.el : null; msg = s(msg);
  if (OKD && OKD.msg === msg && OKD.text == null && OKN() - OKD.at < 8000) { OKD = null; return true; }
  if (!el || !D.body) return W.confirm(msg);
  var i = msg.search(/\n|\? /), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i, title = msg.slice(0, cut).trim(), rest = msg.slice(cut).trim();
  var m = /^(delete|remove|merge|dismiss|deny|sign out|send|hide|show|archive|record|mark)\b/i.exec(title), word = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : 'Yes', bad = /^(delete|remove|deny)/i.test(word);
  sheet({ title: title, text: rest, choices: [{ label: word, value: 'yes', primary: !bad, danger: bad }] }).then(function(v){
    if (v !== 'yes') return; OKD = { msg: msg, at: OKN() };
    try { press(el); } catch (e) {} });
  var o = D.getElementById('gc-sheet'); if (o) o.style.zIndex = '2147483647';
  return false;
};
W._gcIn = function(msg, val){   /* patch ASKTEXT: prompt(msg, val) for a click handler, asked on the page */
  var ev = W.event, el = ev && ev.type === 'click' ? ev.target : OKC && OKN() - OKC.at < 4000 ? OKC.el : null; msg = s(msg);
  if (OKD && OKD.msg === msg && OKD.text != null && OKN() - OKD.at < 8000) { var t = OKD.text; OKD = null; return t; }
  if (!el || !D.body) return W.prompt(msg, val);
  var i = msg.search(/\n|\? | \(/), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  sheet({ title: msg.slice(0, cut).trim().replace(/:$/, ''), text: msg.slice(cut).trim().replace(/:$/, ''), input: { value: val }, choices: [{ label: /^add a note/i.test(msg) ? 'Approve' : /denying/i.test(msg) ? 'Deny' : 'Save', value: true, primary: true }] }).then(function(v){
    if (v == null) return; OKD = { msg: msg, text: s(v), at: OKN() };
    try { press(el); } catch (e) {} });
  var o = D.getElementById('gc-sheet'); if (o) o.style.zIndex = '2147483647';
  return null;
};
/* patch PAGEASK: the same two questions for code that can wait: _gcAskOne → the text or null, _gcSure → true / false */
W._gcAskOne = function(msg, val){ msg = s(msg); var i = msg.search(/\n|\? | \(/), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  return sheet({ title: msg.slice(0, cut).trim().replace(/:$/, ''), text: msg.slice(cut).trim().replace(/:$/, ''), input: { value: s(val) }, choices: [{ label: 'Save', value: true, primary: true }] }).then(function(v){ return v == null ? null : s(v); }); };
W._gcSure = function(msg){ msg = s(msg); var i = msg.search(/\n|\? /), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  return sheet({ title: msg.slice(0, cut).trim(), text: msg.slice(cut).trim(), choices: [{ label: 'Yes', value: 'yes', primary: true }] }).then(function(v){ return v === 'yes'; }); };
/* two boxes on one sheet (a task and its detail …) → Promise<{ a, b } | null> */
W._gcAsk2 = function(title, l1, l2){
  var box = D.createElement('div'), fs = 'display:block;width:100%;box-sizing:border-box;margin:4px 0 10px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font:15px Inter,Arial,sans-serif';
  box.innerHTML = '<label style="font-size:13px;font-weight:700"><span data-l1></span><input type="text" data-a2="a" style="' + fs + '"></label><label style="font-size:13px;font-weight:700"><span data-l2></span><textarea rows="2" data-a2="b" style="' + fs + '"></textarea></label>';
  box.querySelector('[data-l1]').textContent = s(l1); box.querySelector('[data-l2]').textContent = s(l2);
  setTimeout(function(){ try { box.querySelector('[data-a2="a"]').focus(); } catch (e) {} }, 30);
  return sheet({ title: title, body: box, choices: [{ label: 'Save', value: 'save', primary: true }] }).then(function(r){
    if (r !== 'save') return null; var a = s(box.querySelector('[data-a2="a"]').value).trim(); return a ? { a: a, b: s(box.querySelector('[data-a2="b"]').value).trim() } : null; });
};
/* the role of the person signed in (admin / office / everyone else on the staff) — by ROLE, never by name */
function kindNow(){ try { if (W.GCLeadOriginUI && W.GCLeadOriginUI.actor) return W.GCLeadOriginUI.actor().kind; } catch (e) {} try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {} return ''; }
/* a PM / APM / estimator / superintendent never gets a blocking alert() box: the message shows on the sheet (nothing waits on an alert) */
(function alertNet(){
  var o = W.alert; if (typeof o !== 'function' || o.__pmjan) return;
  var w = function(msg){
    var k = ''; try { k = kindNow(); } catch (e) {}
    if ((k === 'pm' || k === 'estimator') && D.body) { try { sheet({ text: s(msg), choices: [{ label: 'OK', value: true, primary: true }], cancel: false }); return; } catch (e) {} }
    return o.apply(this, arguments);
  };
  w.__pmjan = true; try { Object.keys(o).forEach(function(p){ if (!(p in w)) w[p] = o[p]; }); } catch (e) {}
  W.alert = w;
})();

/* the lead an estimate belongs to (📐 Start estimate on a lead): the estimate's own link, else the builder's open estimate's */
W._gcEstLeadOf = function(est){
  est = obj(est); var id = s(est.leadId || est._gcLeadId || est.fromLead);
  if (!id) { try { var e2 = arr(W._crm && W._crm.estimates).filter(function(x){ return x && est.id && (x.id === est.id || x.estBuilderId === est.id); })[0]; id = s(e2 && (e2.leadId || e2._gcLeadId)); } catch (e) {} }
  if (!id) { try { /* the builder's open slot (top-level "let" in the builder script) */ var sl = (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined') ? openSlots[activeSlot] : null; id = s(sl && sl._gcLeadId); } catch (e) {} }
  if (!id) return '';
  var l = arr(W._crm && W._crm.leads).filter(function(x){ return x && s(x.id) === id; })[0];
  return l && !l.convertedTo && !l.projectId ? id : '';
};

/* ═══ DOCASK: 📎 Upload Files on a job asks on the page (was window.prompt "What is this document?") — what it is, and 👁 Show to customer
   (default by the document-visibility rules for that kind of paper — the same lists as the customer portal, netlify/functions/portal.js
   CUSTOMER_DOC / INTERNAL_DOC: a proposal / contract / change order / invoice / warranty / lien waiver … yes; a sub agreement / COI / W-9 /
   bid / cost / budget / payroll … never; anything else: staff only until someone says so). A paper marked for the customer still goes
   through ✅ Approvals before it shows (PORTALGATE) — the sheet says so. → Promise<{ label, show } | null> */
var CUST_DOC = /proposal|contract|change.?order|\binvoice|warrant|welcome|faq|completion|certificate of (substantial )?completion|final inspection|sign.?off|lien|waiver|work auth|customer portal|closeout|receipt/i;
var INT_DOC = /\bsub(contract(or)?)?\b|subcontract|sub.?agreement|job sheet|w-?9|\bcoi\b|certificate of insurance|onboarding|\bbid|vendor|supplier|\bcost|budget|payroll|commission|internal|operations manual|takeoff|purchase order|timesheet|tax return/i;
function custDefault(t){ t = s(t); return !INT_DOC.test(t) && CUST_DOC.test(t); }
W._gcDocCustDefault = custDefault;
W._gcDocAsk = function(name, guess, job){
  var show = custDefault(s(guess) + ' | ' + s(name)), touched = false;
  var body = D.createElement('div');
  body.innerHTML = '<div style="font:700 13px Inter,Arial,sans-serif;color:#374151;margin:0 0 6px">Who can see it?</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 6px">'
    + '<button type="button" data-gc-docsee="1" style="flex:1;min-width:150px;min-height:44px;border-radius:10px;font:700 14px Inter,Arial,sans-serif;cursor:pointer">👁 Show to customer</button>'
    + '<button type="button" data-gc-docsee="0" style="flex:1;min-width:150px;min-height:44px;border-radius:10px;font:700 14px Inter,Arial,sans-serif;cursor:pointer">🔒 Staff only</button></div>'
    + '<div data-gc-docsee-note style="font-size:12.5px;color:#55626F;margin:0 0 12px"></div>';
  function paint(){
    Array.prototype.forEach.call(body.querySelectorAll('[data-gc-docsee]'), function(b){ var on = (b.getAttribute('data-gc-docsee') === '1') === show; b.style.border = on ? '2px solid #16a34a' : '1px solid #d1d5db'; b.style.background = on ? '#f0fdf4' : '#fff'; b.style.color = '#111827'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var n = body.querySelector('[data-gc-docsee-note]'); if (n) n.textContent = show ? 'It goes on the customer portal once it is approved on ✅ Approvals.' : 'Only GrayCo staff see it (you can share it later from the job\'s documents).';
  }
  body.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-gc-docsee]'); if (!b) return; e.stopPropagation(); show = b.getAttribute('data-gc-docsee') === '1'; touched = true; paint(); });
  paint();
  var p = sheet({ title: '📎 ' + s(name), text: 'What is this document? (optional — e.g. Signed Contract, Plans, Colors)', input: { value: s(guess), placeholder: 'e.g. Plans' }, body: body, inputFirst: true, choices: [{ label: 'Upload', primary: true }], cancel: 'Cancel' });
  var i = D.querySelector('#gc-sheet [data-gc-sheet-input]');
  if (i) i.addEventListener('input', function(){ if (!touched) { show = custDefault(s(i.value) + ' | ' + s(name)); paint(); } });   /* the label typed changes the default until a person picks */
  return p.then(function(v){ return v === null ? null : { label: s(v).trim(), show: show }; });
};

/* a paper marked for the customer: kept by reference (sb:crm-files/…) — the portal serves papers by reference only; the file pipeline
   already does this for anything over ~4 KB, a smaller one stayed inline and never reached the customer */
W._gcDocShareRef = function(pid, name, data){
  if (typeof data !== 'string' || data.slice(0, 5) !== 'data:' || typeof W._gcStoreFile !== 'function' || typeof W._setProjectDocs !== 'function') return Promise.resolve(false);
  return W._gcStoreFile(data, { name: s(name) }).then(function(m){
    if (!m || !m.ref) return false; var n = 0;
    W._setProjectDocs(function(prev){ return arr(prev).map(function(d){ if (!d || s(d.pid) !== s(pid) || s(d.name) !== s(name) || d.data !== data || d.ref) return d; n++; var o = Object.assign({}, d, { ref: m.ref, hash: m.hash || d.hash, size: m.size || d.size, type: m.type || d.type, updatedAt: nowIso() }); delete o.data; return o; }); });
    return true;
  }, function(){ return false; });
};

/* ═══ NOTEMERGE: two people adding a note to the same job / lead at once — both notes are kept ═══════════════════════════════
   A job's notes are one text field, stamped per field (_fe) — the newest whole value won, the other person's added line was gone.
   A lead's note went into its activity + its notes text, and the whole lead record went newest-wins.
   Here a note ADDED to a job is also kept as an append-only entry { id, by, at, t } in job.noteAdds (unioned by id in every
   merge — the job-sync block's sub-list union), and every merge of two copies (window._gcUnionMerge → _gcxFieldMerge) puts back
   the added lines the merged copy is missing: a job's from noteAdds; a lead's from the note entries (activity, type "note") whose
   text was in the other copy's notes. Only a record the merge actually changes is touched; no stamp is renewed. */
function noteTxt(v){ return s(v).replace(/\r/g, '').trim(); }
function lines(v){ return noteTxt(v).split('\n').map(function(x){ return x.trim(); }).filter(Boolean); }
function has(notes, t){ var L = lines(t); if (!L.length) return true; var N = {}; lines(notes).forEach(function(x){ N[x] = 1; }); return L.every(function(x){ return N[x]; }); }   /* whole lines, never a part of a longer line */
/* patch NOTETAIL: the lines of was in notes, replaced by t (null: they are not there) */
function swapLines(notes, was, t){ var N = s(notes).split('\n'), W1 = lines(was), i, j; if (!W1.length) return null; for (i = 0; i + W1.length <= N.length; i++) { for (j = 0; j < W1.length && N[i + j].replace(/\r/g, '').trim() === W1[j]; j++); if (j === W1.length) { N.splice(i, j, noteTxt(t)); return N.join('\n'); } } return null; }
/* a job's notes changed from prev to next by a person (the job writer, the disk's edit stamp): the added text is an entry; an entry
   whose line a person took out is marked removed (never put back) */
function onJobNoteEdit(rec, prev, next, at, by){
  try {
    if (!rec || typeof rec !== 'object') return;
    prev = s(prev); next = s(next); if (prev === next) return;
    var list = arr(rec.noteAdds).slice(), ch = false, was = '', tail = next.slice(prev.length);
    if (prev && next.indexOf(prev) === 0 && noteTxt(tail) && !/\n\s*$/.test(prev) && !/^[ \t\r]*\n/.test(tail)) {   /* patch NOTETAIL: typed on at the end of the last line */
      var i0 = prev.lastIndexOf('\n') + 1; was = noteTxt(prev.slice(i0)); var full = noteTxt(next.slice(i0)), own = false;
      if (was) { list = list.map(function(e){ if (own || !e || e.removed || !e.t || s(e.by) !== s(by) || lines(e.t).pop() !== was || !(Date.parse(at) - Date.parse(s(e.editedAt || e.at)) < 90000)) return e; own = ch = true;   /* still typing: the same entry */ return Object.assign({}, e, { t: (lines(e.t).slice(0, -1).concat([full]).join('\n')).slice(0, 4000), was: arr(e.was).concat([e.t]).slice(-6), editedAt: at }); });
        if (own) was = ''; tail = own ? '' : full; }
    }
    list = list.map(function(e){ if (e && !e.removed && e.t && !has(next, e.t)) { ch = true; return Object.assign({}, e, { removed: true, removedAt: at, removedBy: by }); } return e; });
    var add = next.indexOf(prev) === 0 ? noteTxt(tail) : '';
    if (add && !list.some(function(e){ return e && !e.removed && noteTxt(e.t) === add; })) {
      var ne = { id: 'NA_' + Date.parse(at).toString(36) + Math.random().toString(36).slice(2, 7), t: add.slice(0, 4000), at: at, by: s(by) }; if (was) { ne.was = [was]; list.forEach(function(e){ if (e && e.removedAt === at && e.t && lines(e.t).pop() === was) ne.was = arr(e.was).concat(ne.was).slice(-6); }); } list.push(ne); ch = true;
    }
    if (ch) rec.noteAdds = list.slice(-120);
  } catch (e) {}
}
/* patch STAYSENT: the entries whose line was just taken out on this page (the screen's edit stamp wrote them down) */
function takenOut(id, l){ var E = ((W._gcxFieldEdits && W._gcxFieldEdits(id)) || {}).notes, O = E && E.out; return O && O.length ? l.map(function(e){ return e && !e.removed && O.indexOf(s(e.id)) >= 0 ? Object.assign({}, e, { removed: true, removedAt: E.at, removedBy: E.by }) : e; }) : l; }
W._gcNoteAdds = { gone: function(r, was){ return arr(r && r.noteAdds).filter(function(e){ return e && !e.removed && e.t && has(was, e.t) && !has(r.notes, e.t); }).map(function(e){ return s(e.id); }); }, onEdit: onJobNoteEdit, fill: function(l){   /* patch STAYSENT: added lines a copy is without, but never one that a person took out (the newest edit of the notes had it before and has it no more) */
  var o = null; if (!Array.isArray(l)) return l; l.forEach(function(r, i){ if (!r || !Array.isArray(r.noteAdds) || !r.noteAdds.length) return; var E = [r._fe && r._fe.notes, ((W._gcxFieldEdits && W._gcxFieldEdits(idOf(r))) || {}).notes].filter(Boolean);
    var all = takenOut(idOf(r), r.noteAdds), mk = all.some(function(e, j){ return e !== r.noteAdds[j]; }), ents = all.filter(function(e){ return e && !e.removed && e.t && !has(r.notes, e.t) && !E.some(function(f){ return !has(f.v, e.t) && arr(f.was).some(function(w){ return has(w, e.t); }); }); }); var F = ((W._gcxFieldEdits && W._gcxFieldEdits(idOf(r))) || {}).notes, back = F ? all.filter(function(e){ return e && e.removed && e.t && e.removedAt === F.at && has(r.notes, e.t) && !has(F.v, e.t); }) : [];   /* taken out by the newest edit, and a join on the way had put the line back */
    if (back.length) { var t2 = back.reduce(function(n, e){ var w = swapLines(n, e.t, ''); return w === null ? n : w.split('\n').filter(function(x, j, L){ return x.trim() || (j && j < L.length - 1 && L[j - 1].trim()); }).join('\n'); }, s(r.notes)); r = Object.assign({}, r, { notes: t2 }); mk = true; }
    if (!ents.length && !mk) return;
    var n = ents.length ? fillJobs([Object.assign({}, r, { noteAdds: ents })], [], [])[0] : r; if (mk || n.notes !== r.notes) { (o = o || l.slice())[i] = Object.assign({}, r, { notes: n.notes, noteAdds: all }); } }); return o || l; } };
function idOf(r){ return r && typeof r === 'object' && r.id != null && r.id !== '' ? String(r.id) : ''; }
/* the one union rule for note lists: localsafe-core.js (window.GCLocalSafeCore.notesUnion); before it has loaded, only new ids are added */
function nUnion(a, b){
  try { var C = W.GCLocalSafeCore; if (C && typeof C.notesUnion === 'function') return C.notesUnion(a, b); } catch (e) {}
  var have = {}; arr(a).forEach(function(x){ if (x && x.id != null) have[s(x.id)] = 1; });
  return arr(a).concat(arr(b).filter(function(x){ return x && x.id != null && !have[s(x.id)]; }));
}
function byIdMap(l){ var m = {}; arr(l).forEach(function(r){ var id = idOf(r); if (id) (m[id] = m[id] || []).push(r); }); return m; }
function fillJobs(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = byIdMap(a), B = byIdMap(b), res = null;
  for (var i = 0; i < out.length; i++) {
    var r = out[i], id = idOf(r); if (!id) continue;
    var cps = [r].concat(A[id] || [], B[id] || []), ents = [];
    cps.forEach(function(c){ ents = nUnion(ents, arr(c && c.noteAdds).filter(function(e){ return e && e.id != null; })); });   /* LOCALSAFE's one rule: by id, the newer entry (a removal is newer) */
    if (!ents.length) continue; ents = takenOut(id, ents);   /* patch STAYSENT */
    var miss = ents.filter(function(e){ return !e.removed && e.t && !has(r.notes, e.t); });
    var mine = arr(r.noteAdds), nextList = nUnion(mine, ents), needList = JSON.stringify(nextList) !== JSON.stringify(mine);
    if (!miss.length && !needList) continue;
    var o = Object.assign({}, r);
    if (needList) o.noteAdds = nextList.slice(-120);
    if (miss.length) { miss.sort(function(x, y){ return s(x.at) < s(y.at) ? -1 : s(x.at) > s(y.at) ? 1 : (s(x.id) < s(y.id) ? -1 : 1); }); o.notes = miss.reduce(function(n, e){ for (var w = arr(e.was).length - 1; w >= 0; w--) { var sw = swapLines(n, e.was[w], e.t); if (sw !== null) return sw; } return (noteTxt(n) ? s(n).replace(/\s+$/, '') + '\n' : '') + noteTxt(e.t); }, s(r.notes)); }
    (res = res || out.slice())[i] = o; NM.jobs++;
  }
  return res || out;
}
/* ══ ESTKEEP (MULTIPM: idle CRMs kept uploading projects): two CRMs that applied the same estimate at the same moment each had
   their own stamp (time, name) on job.estimateFrom, and a copy that never had the stamp could bring back a job without it — the copies
   were traded back and forth. In every merge: the same estimate + amount → one stamp (the earliest); a copy without the field
   (never had it — not one where it was taken off: null) gets it from the copy that has it. Robots apply an estimate only when the stamp
   differs (tools/patch_ESTSTAMP.py). ══ */
function efKey(ef){ return ef && typeof ef === 'object' && s(ef.estId || ef.docId) ? s(ef.estId || ef.docId) + '|' + Math.round((parseFloat(ef.amount) || 0) * 100) : ''; }
function keepEst(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = byIdMap(a), B = byIdMap(b), res = null;
  for (var i = 0; i < out.length; i++) {
    var r = out[i], id = idOf(r); if (!id || !r || typeof r !== 'object') continue;
    var all = [].concat(A[id] || [], B[id] || []).filter(function(c){ return c && c !== r && typeof c === 'object'; }); if (!all.length) continue;
    var cps = all.filter(function(c){ return efKey(c.estimateFrom); }), o = null, ef = r.estimateFrom;
    if (cps.length && !Object.prototype.hasOwnProperty.call(r, 'estimateFrom')) {
      var best = cps.reduce(function(m, c){ return !m || s(c.estimateFrom.estAt || c.estimateFrom.at) > s(m.estimateFrom.estAt || m.estimateFrom.at) ? c : m; }, null);
      o = Object.assign({}, r, { estimateFrom: best.estimateFrom }); if ((r.estValue == null || r.estValue === '') && best.estValue != null) o.estValue = best.estValue;
    } else if (cps.length && efKey(ef)) {
      var k = efKey(ef), pick = cps.filter(function(c){ return efKey(c.estimateFrom) === k; }).map(function(c){ return c.estimateFrom; }).concat([ef])
        .reduce(function(m, x){ return !m || s(x.at) < s(m.at) || (s(x.at) === s(m.at) && JSON.stringify(x) < JSON.stringify(m)) ? x : m; }, null);
      if (JSON.stringify(pick) !== JSON.stringify(ef)) o = Object.assign({}, r, { estimateFrom: pick });
    }
    /* the same robot steps written by two CRMs (bidding → estimating "an estimate was started"; the estimate's contract-log line):
       the two logs tell the same story with other times / names / ids → one of them (the earliest) in every copy */
    LOGF.forEach(function(f){
      var cur = o || r, mine = cur[f]; if (!Array.isArray(mine) || !mine.length) return;
      var sig = logSig(f, mine), bestL = mine;
      all.forEach(function(c){ var l = c[f]; if (Array.isArray(l) && l !== bestL && l.length === mine.length && logAt(l) < logAt(bestL) && logSig(f, l) === sig) bestL = l; });
      if (bestL !== mine) { o = o || Object.assign({}, r); o[f] = bestL; }
    });
    if (o) { (res = res || out.slice())[i] = o; NM.est++; }
  }
  return res || out;
}
var LOGF = ['statusLog', 'contractLog'];
function logSig(f, l){ return JSON.stringify(l.map(function(x){ x = x || {}; if (f === 'statusLog') return [s(x.from), s(x.to), s(x.why)];
  var sr = x.src || {}; return [s(x.how), s(sr.kind), s(sr.estId || sr.docId), sr.amount == null ? '' : +sr.amount, JSON.stringify(x.now || null)]; })); }
function logAt(l){ return l.map(function(x){ return s(x && x.at) + '|' + s(x && x.id) + '|' + s(x && x.by); }).join(','); }
function actKey(x){ try { if (W._gcActKey) { var k = W._gcActKey(x); if (k) return k; } } catch (e) {} return s(x.id) || [s(x.type), s(x.at), s(x.by), s(x.text)].join('|'); }
function fillLeads(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = byIdMap(a), B = byIdMap(b), res = null;
  for (var i = 0; i < out.length; i++) {
    var r = out[i], id = idOf(r); if (!id) continue;
    var others = [].concat(A[id] || [], B[id] || []).filter(function(c){ return c && c !== r; }); if (!others.length) continue;
    var have = {}; arr(r.activity).forEach(function(x){ if (x) have[actKey(x)] = 1; });
    var addAct = [], addTxt = [];
    others.forEach(function(c){ arr(c.activity).forEach(function(x){
      if (!x || x.type !== 'note' || !noteTxt(x.text)) return;
      var k = actKey(x); if (have[k]) return;
      var inNotes = has(c.notes, x.text) && !has(r.notes, x.text);
      /* only a person's note the other copy carries in its notes, or any note entry missing from the merged trail */
      have[k] = 1; addAct.push(x); if (inNotes && !addTxt.some(function(e){ return e.t === noteTxt(x.text); })) addTxt.push({ t: noteTxt(x.text), at: s(x.at) });
    }); });
    /* the lead's trail (assignments — the refused one of two at once too —, own-lead claims, intake): every line from either copy */
    var tk = function(x){ return s(x.ref) || [s(x.k), s(x.at), s(x.by), s(x.text)].join('|'); }, haveT = {}, addTr = [];
    arr(r.trail).forEach(function(x){ if (x) haveT[tk(x)] = 1; });
    others.forEach(function(c){ arr(c.trail).forEach(function(x){ if (!x || typeof x !== 'object') return; var k = tk(x); if (haveT[k]) return; haveT[k] = 1; addTr.push(x); }); });
    if (!addAct.length && !addTr.length) continue;
    var o = Object.assign({}, r);
    if (addTr.length) o.trail = arr(r.trail).concat(addTr).sort(function(x, y){ return s(x && x.at) < s(y && y.at) ? -1 : s(x && x.at) > s(y && y.at) ? 1 : 0; }).slice(-200);
    if (addAct.length) o.activity = nUnion(arr(r.activity), addAct.filter(function(x){ return x.id != null; })).concat(addAct.filter(function(x){ return x.id == null; })).sort(function(x, y){ return s(x && x.at) < s(y && y.at) ? -1 : s(x && x.at) > s(y && y.at) ? 1 : 0; }).slice(-200);
    if (addTxt.length) { addTxt.sort(function(x, y){ return x.at < y.at ? -1 : x.at > y.at ? 1 : 0; }); o.notes = addTxt.reduce(function(n, e){ return (noteTxt(n) ? s(n).replace(/\s+$/, '') + '\n' : '') + e.t; }, s(r.notes)); }
    (res = res || out.slice())[i] = o; NM.leads++;
  }
  return res || out;
}
/* ══ LAUNCHLINK: 🚀 Launch Job made from a lead links the two (job.leadId; the lead → Won, converted to that job) ══ */
W._gcLaunchLink = function(job, sure){   /* patch NOLAUNCH: sure = the New project form was opened from this very lead */
  try {
    var lid = s(W.__gcX12LaunchLead); if (!job || !lid) return false;
    W.__gcX12LaunchLead = '';   /* used once: the next project is not tied to this lead */
    var L = arr(W._crm && W._crm.leads).concat(arr(W._gcLeadsList)), l = null;
    try { if (sure && W._gcLeadsHubKit && W._gcLeadsHubKit.all) L = arr(W._gcLeadsHubKit.all()).concat(L); } catch (e) {}
    for (var i = 0; i < L.length; i++) if (L[i] && s(L[i].id) === lid) { l = L[i]; break; }
    if (!l || l.deleted === true) return false;
    if (!sure && s(l.convertedTo || l.projectId) && s(l.convertedTo || l.projectId) !== s(job.id)) return false;   /* already a job */
    /* the same lead (name, address or client) — not a Launch Job that was later changed to another job */
    var same = function(a, b){ a = low(a).replace(/[^a-z0-9]/g, ''); b = low(b).replace(/[^a-z0-9]/g, ''); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); };
    if (!sure && !(same(job.name, l.name || l.title) || same(s(job.address).split(',')[0], s(l.address).split(',')[0]) || same(job.client, l.client || l.contactName))) return false;
    job.leadId = lid; job.fromLeadId = lid;
    var at = nowIso(), by = '';
    try { by = s((W._gcMe && W._gcMe().name) || (W._crm && W._crm.user && W._crm.user.name)); } catch (e) {}
    var fn = function(x){
      var from = s(x.stage) || 'New Lead';
      x.converted = true; x.convertedTo = job.id; x.projectId = job.id; x.convertedAt = at; x.status = 'converted';
      if (from !== 'Won') { x.stage = 'Won'; x.stageChangedAt = at; x.wonAt = x.wonAt || at; var h = arr(x.stageHistory).slice(); h.push({ from: from, to: 'Won', at: at, by: by }); x.stageHistory = h.slice(-60); }
      var a = arr(x.activity).slice(); a.push({ id: 'LJ_' + s(job.id), type: 'convert', text: '🚀 Job launched — ' + s(job.name) + (job.autoPO ? ' (PO ' + s(job.autoPO) + ')' : ''), at: at, by: by }); x.activity = a.slice(-200);
    };
    var H = W._gcLeadsHub;
    if (H && typeof H.patchLead === 'function') H.patchLead(lid, fn);
    else if (typeof W._setLeads === 'function') W._setLeads(function(prev){ return arr(prev).map(function(x){ if (!x || s(x.id) !== lid) return x; var o = Object.assign({}, x); fn(o); o.updatedAt = at; return o; }); });
    return true;
  } catch (e) { return false; }
};
/* ══ WELCOME + PM TOUR: a new person's first sign-in on this computer gets a one-time welcome (it does not need the ❓ Help button,
   which is hidden on many screens); a PM / APM / estimator / superintendent's 🎓 tour is about their own work (6–8 cards).
   By ROLE, never by name. Only local timers (no cloud calls). ══ */
var WEL0 = ''; try { WEL0 = s(localStorage.getItem('gc_help_welcomed')); var wat = +localStorage.getItem('gc_help_welcomed_at') || 0; if (WEL0 === '1' && wat && Date.now() - wat < 30 * 60e3) WEL0 = ''; } catch (e) {}   /* the old nudge's mark from THIS first visit (the last 30 min) is not "seen before" */
function meRec(){ var m = [], U = arr(W._crm && W._crm.users);   /* the sign-in's e-mail first, then the remembered user */
  try { var A = W.__GC_AUTH__, e = A && A.email && A.email(); if (e) m.push(low(e)); } catch (e) {}
  try { var g = low(localStorage.getItem('grayco_user')); if (g) m.push(g); } catch (e) {}
  for (var i = 0; i < m.length; i++) { var u = U.filter(function(x){ return x && (low(x.email) === m[i] || low(x.name) === m[i]); })[0]; if (u) return u; }
  return null; }
/* 'office' (admin / office: the bookkeeping tour) or 'pm' (PM / APM / estimator / superintendent: the PM tour) */
function tourKind(){ var k = kindNow(); if (k === 'admin' || k === 'office') return 'office'; var u = meRec(); if (!u) return ''; return 'pm'; }
var GREEN = '#16a34a', INK = '#111827', SUB = '#4b5563';
var PMSTEPS = [
  { icon: '☀️', title: 'My day', body: 'Your home page (▣ Dashboard) is your day: 📅 My schedule (appointments and job visits), your To-Do, and the leads waiting on you. Start every morning here.' },
  { icon: '◈', title: 'Leads — call, text, set the appointment', body: 'Open ◈ Leads and tap a lead. 📞 Call or 💬 Text from the lead (it is logged with your name and the lead turns ✅ Contacted), then 📅 Set appointment — it goes on your schedule with the address filled in. 📝 Log a call / note keeps the history.' },
  { icon: '📐', title: 'Estimate', body: 'From the lead, 📐 Start estimate. The estimate stays on the lead while you price it and send it — no job is made until it is won.' },
  { icon: '🚀', title: 'Make it a project', body: 'Won it? On the lead, press ＋ Make it a project: the New project form opens filled in from the lead. Check it and save. The project and the lead stay linked, and the lead moves to Won.' },
  { icon: '◫', title: 'The job page', body: 'Projects → the job. The tabs: Overview, Schedule, Files & Docs (📎 Upload Files asks 👁 Show to customer or 🔒 Staff only), Estimates, Photos, Subs / Vendors, Change Orders and Logs.' },
  { icon: '📋', title: 'Approvals', body: 'Things that need your OK — change orders, sub bills, time — wait in 📋 Approvals and on your To-Do. Nothing is paid or sent to the customer until it is approved.' },
  { icon: '💬', title: 'Messages', body: '💬 Messages holds the team chat and customer texts. Texts to a customer come from the GrayCo number, so the office sees the whole conversation.' },
  { icon: '📱', title: 'The phone app', body: 'On your phone open the CRM in Safari / Chrome and Add to Home Screen. Same sign-in, same data: leads, your schedule, the job page, photos — all in your pocket.' }
];
/* patch ROLEGUIDE: a superintendent / APM (no customer money) is shown his own work, not leads, estimates and approvals of money */
function noMon(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
function steps(){ if (!noMon()) return PMSTEPS;
  return PMSTEPS.filter(function(x){ return /^(My day|Messages)/.test(x.title); }).concat([
    { icon: '◫', title: 'The job page', body: 'Projects → the job: the schedule, plans, photos, papers, subs and daily logs.' },
    { icon: '📱', title: 'The phone app', body: 'On your phone open the CRM in Safari / Chrome and Add to Home Screen. Same sign-in: your schedule, the job page and photos.' }
  ]).map(function(x){ return x.title === 'My day' ? { icon: x.icon, title: x.title, body: 'Your home page is your day: your schedule, your jobs and your To-Do. 📋 My day has today\'s log for each job. Start every morning here.' } : x; }); }
function pmTour(){
  var PMSTEPS = steps(), idx = 0, old = D.getElementById('gc-tour-bg'); if (old) old.remove();
  var bg = D.createElement('div'); bg.id = 'gc-tour-bg'; bg.setAttribute('data-gc-keep', '1'); bg.setAttribute('data-gc-tour', 'pm'); bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
  bg.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:Inter,-apple-system,Arial,sans-serif';
  var card = D.createElement('div'); card.style.cssText = 'background:#fff;border-radius:16px;max-width:460px;width:100%;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)';
  bg.appendChild(card); D.body.appendChild(bg);
  function fin(){ try { localStorage.setItem('gc_tour_done', '1'); } catch (e) {} bg.remove(); }
  function render(){
    var st = PMSTEPS[idx], pct = Math.round((idx + 1) / PMSTEPS.length * 100), last = idx === PMSTEPS.length - 1;
    card.innerHTML = '<div style="height:5px;background:#e5e7eb"><div style="height:5px;width:' + pct + '%;background:' + GREEN + '"></div></div>'
      + '<div style="padding:24px 22px 18px"><div style="font-size:38px;text-align:center;margin-bottom:8px" aria-hidden="true">' + st.icon + '</div>'
      + '<h2 style="margin:0 0 8px;font:800 19px Inter,Arial,sans-serif;color:' + INK + ';text-align:center">' + st.title + '</h2>'
      + '<p style="margin:0 0 20px;font-size:14.5px;line-height:1.55;color:' + SUB + ';text-align:center">' + st.body + '</p>'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button type="button" id="_tourSkip" style="background:none;border:0;color:' + SUB + ';font:600 13px Inter,Arial,sans-serif;cursor:pointer;padding:8px 4px">Skip tour</button>'
      + '<div style="display:flex;gap:8px">' + (idx > 0 ? '<button type="button" id="_tourBack" style="background:#f3f4f6;color:' + INK + ';border:0;border-radius:10px;padding:10px 14px;font:700 14px Inter,Arial,sans-serif;cursor:pointer">← Back</button>' : '')
      + '<button type="button" id="_tourNext" style="background:' + GREEN + ';color:#fff;border:0;border-radius:10px;padding:10px 18px;font:800 14px Inter,Arial,sans-serif;cursor:pointer">' + (last ? 'Finish ✓' : 'Next →') + '</button></div></div>'
      + '<div style="text-align:center;margin-top:12px;font-size:12px;color:' + SUB + '">' + (idx + 1) + ' of ' + PMSTEPS.length + '</div></div>';
    card.querySelector('#_tourNext').onclick = function(){ if (last) fin(); else { idx++; render(); } };
    var bk = card.querySelector('#_tourBack'); if (bk) bk.onclick = function(){ idx--; render(); };
    card.querySelector('#_tourSkip').onclick = fin;
  }
  render();
}
W._gcPmTour = pmTour; W._gcPmTourSteps = function(){ return steps().map(function(x){ return x.title; }); };
(function wrapTour(){
  var o = W.gcGuidedTour; if (o && o.__pmjan) return;
  var w = function(){ if (tourKind() === 'pm') return pmTour(); if (typeof o === 'function') return o.apply(this, arguments); };
  w.__pmjan = true; W.gcGuidedTour = w;
})();
/* ══ MYAUTO (owner 12/17: "when new hires set up their profiles they click their own automation settings for everything first day of
   hire"): ONE first-day step on the welcome — ⚙ My automations: the person's customer-message defaults for their jobs (the main five
   + the optional ones; job > PM default > company), 🤝 Trust (the per-action panel when it is on the page) and whether the office /
   admins may act for them, auto-invoicing (🔒 until Feb 1) and notifications / quiet hours. Every choice starts at the company default,
   so "Looks good ✅" is one tap. Skippable, never brought up again; always under 👤 My Profile → ⚙ My
   automations (and 💎 → ⚙ My automations). By ROLE, never by name: PM / APM / estimator / superintendent get every part, a new office
   hire the Trust + notification parts, an admin no first-day step. Saved as the person's own gc_kv row gc_myauto_<e-mail>; read when
   the step or the panel opens (no timer reaches the cloud). No alert / confirm / prompt. Console: _gcMyAuto.state() ══ */
var MA = { row: null, read: false, reading: null, saves: 0, opens: 0, rows: {}, cm: null, moved: 0 };
var MA_MAIN = [['customer_welcome', 'Welcome text + e-mail', 'portal link, you as their PM'], ['appt_confirmations', 'Appointment confirmation + reminder', 'the day before'],
  ['estimate_followups', 'Estimate follow-up', '3 and 7 days after it was sent'], ['final_invoice_reminders', 'Final invoice + reminders', 'every 15 days while unpaid'], ['thank_you_queue', 'Thank-you + Google review', 'when the job is paid']];
var MA_OPT = [['weekly_update', 'Friday weekly update', 'in the portal'], ['portal_docs_notice', 'New papers in the portal', 'a short notice'], ['we_need_reminders', 'Insurance paperwork reminders', 'claim papers only'],
  ['one_year_note', 'One-year note', 'a year after completion'], ['ar_reminders', 'Past-due reminders', 'unpaid invoices']];
var MA_NOTIF = { push: true, text: true, email6am: false, quietFrom: '18:00', quietTo: '07:00' };
var MA_CB = 'width:20px;height:20px;min-width:20px;margin:1px 0 0;accent-color:' + '#16a34a' + ';flex:none;-webkit-appearance:checkbox;appearance:auto;opacity:1;position:static;display:inline-block;visibility:visible';
var MA_INV_OPEN = Date.parse('2027-02-01T06:00:00Z');   /* Feb 1, Central */
/* patch TODOEXTRAS (owner 12/22: "I can as admin edit all special things for each employee from their profile"): MA.as = the employee an admin opened */
function maWho(){ return MA.as || meRec(); }
function maAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function maEmail(){ if (MA.as) return low(MA.as.email); var u = meRec(); var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return e || low(u && u.email); }
function maKey(e){ return 'gc_myauto_' + low(e || maEmail()).replace(/[^a-z0-9]/g, '_'); }
function maKind(){ if (MA.as) return /office|admin|book|market|account/i.test(s(MA.as.role)) ? 'office' : 'pm'; var k = kindNow(); return k || (meRec() ? 'pm' : ''); }
function maJobs(){ var k = maKind(); return k === 'pm' || k === 'estimator'; }   /* people who run jobs: PM / APM / estimator / superintendent */
function maComp(k){ try { if (typeof W._gcAutoOn === 'function') return !!W._gcAutoOn(k); } catch (e) {} try { var B = W._gcAutoReg && W._gcAutoReg.BY; if (B && B[k]) return !!B[k].defaultOn; } catch (e) {} return false; }
function maHas(k){ try { var B = W._gcAutoReg && W._gcAutoReg.BY; return !B || !!B[k]; } catch (e) { return true; } }
function maLs(k, v){ try { if (v === undefined) return s(localStorage.getItem(k)); localStorage.setItem(k, v); } catch (e) {} return ''; }
function maDone(){ return !!(MA.row && MA.row.done) || !!maLs('gc_myauto_done:' + maEmail()); }
function maSb(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: k }; }
function maGet(key){ var c = maSb(); if (!c.k) return Promise.resolve(undefined);
  return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ return rows === undefined ? undefined : Array.isArray(rows) && rows[0] ? rows[0] : null; }, function(){ return undefined; }); }   /* undefined = could not read (asked again when the panel opens) */
function maPut(key, value){ var c = maSb(); if (!c.k) return Promise.resolve(false);
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; }); }
function maParse(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' ? v : null; }
/* ONE store for a PM's customer-message defaults: the messages custmsg-core.js knows (window.GCCustMsg) are read and written through
   netlify/functions/cust-msg.js (gc_kv "gc_custmsg": job > PM > company, read by the senders on the server). gc_myauto_<e-mail> keeps
   only what that store does not cover; values saved there before are moved over once (row.cmMoved). */
var MA_CM_MAP = { customer_welcome: 'welcome', appt_confirmations: 'appt_confirm', thank_you_queue: 'thank_you_queue' }, MA_CMFN = '/.netlify/functions/cust-msg';
function maCmOn(){ try { return !!(W.GCCustMsg && W.GCCustMsg.BY); } catch (e) { return false; } }
function maApi(url, body){
  var o = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' };
  return W.fetch(url, o).then(function(r){ return r.json().catch(function(){ return { ok: false }; }).then(function(j){ j = j || {}; if (!r.ok) j.ok = false; return j; }); }, function(){ return { ok: false, error: 'Could not reach the server — check the connection.' }; });
}
function maCmLoad(){
  if (!maCmOn() || !maEmail()) return Promise.resolve(null);
  return maApi(MA_CMFN + (MA.as ? '?pm=' + encodeURIComponent(maEmail()) : '')).then(function(r){ MA.cm = r && r.ok && Array.isArray(r.kinds) ? r : { ok: false, error: (r && r.error) || 'Could not load your customer-message defaults.' }; return MA.cm; });
}
function maCmSet(kind, value){ return maApi(MA_CMFN, { scope: 'pm', email: maEmail(), kind: kind, value: value }).then(function(r){ if (r && r.ok && Array.isArray(r.kinds)) MA.cm = Object.assign({}, MA.cm, { ok: true, kinds: r.kinds }); return r; }); }
/* once: a default saved in gc_myauto before → the custmsg store (unless the person already set that kind there), then off the row */
function maCmMigrate(){
  var r = MA.row, c = r && obj(r.cust), cm = MA.cm;
  if (!r || r.cmMoved || !cm || !cm.ok || cm.canEdit === false) return Promise.resolve(false);
  var mv = Object.keys(MA_CM_MAP).filter(function(k){ return typeof c[k] === 'boolean'; });
  if (!mv.length) return Promise.resolve(false);
  var byK = {}; cm.kinds.forEach(function(x){ if (x) byK[x.k] = x; });
  var chain = Promise.resolve(true);
  mv.forEach(function(k){ var kind = MA_CM_MAP[k], cur = byK[kind]; if (!cur || typeof cur.pmDefault === 'boolean') return;
    chain = chain.then(function(ok){ return ok && maCmSet(kind, c[k]).then(function(x){ return !!(x && x.ok); }); }); });
  return chain.then(function(ok){
    if (!ok) return false;
    var nc = {}; Object.keys(c).forEach(function(k){ if (!MA_CM_MAP[k]) nc[k] = c[k]; });
    var v = Object.assign({}, r, { cust: nc, cmMoved: nowIso() });
    return maPut(maKey(), v).then(function(w){ if (w !== false) { MA.row = v; MA.rows[maEmail()] = v; MA.moved++; } return w !== false; });
  });
}
function maLoad(){
  if (MA.read) return Promise.resolve(MA.row); if (MA.reading) return MA.reading;
  var k = maKey(); if (!maEmail()) return Promise.resolve(null);
  MA.reading = maGet(k).then(function(r){ MA.reading = null; if (r === undefined) return MA.row; MA.read = true; var v = maParse(r && r.value); if (v) { MA.row = v; MA.rows[maEmail()] = v; if (v.done) maLs('gc_myauto_done:' + maEmail(), s(v.at) || nowIso()); } return MA.row; },
    function(){ MA.reading = null; return null; });
  return MA.reading;
}
/* job > PM default > company (undefined / null = not set at that level) */
function maResolve(job, pm, comp){ return typeof job === 'boolean' ? job : typeof pm === 'boolean' ? pm : !!comp; }
function maPmRow(job){
  var u = meRec(), j = obj(job), who = low(j.pm || j.projectManager || j.assignedTo);
  if (u && who && (who === low(u.name) || who === low(u.email))) return MA.row;
  return MA.rows[who] || null;
}
function maCustOn(job, key){ var j = obj(job), r = maPmRow(j);
  if (MA_CM_MAP[key] && maCmOn()) {   /* the custmsg store decides (job > PM > company); here the PM level known to this page */
    var kind = MA_CM_MAP[key], pk = {}; if (r === MA.row && MA.cm && MA.cm.ok) MA.cm.kinds.forEach(function(x){ if (x && typeof x.pmDefault === 'boolean') pk[x.k] = x.pmDefault; });
    var jk = {}, jv = obj(j.custMsgs); if (typeof jv[key] === 'boolean') jk[kind] = jv[key]; else if (typeof jv[kind] === 'boolean') jk[kind] = jv[kind];
    try { return !!W.GCCustMsg.decide(kind, { job: { kinds: jk }, pm: { kinds: pk }, autoOn: function(a){ return maComp(a); } }).on; } catch (e) {}
  }
  return maResolve(obj(j.custMsgs)[key], r && obj(r.cust)[key], maComp(key)); }
function maFirstDay(){ var k = maKind(); return !!meRec() && (k === 'pm' || k === 'estimator' || k === 'office'); }
function maEsc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function maRowH(attr, k, label, sub, on, comp){
  return '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 2px;border-bottom:1px solid #f1f5f9;cursor:pointer"><input type="checkbox" ' + attr + '="' + k + '"' + (on ? ' checked' : '') + ' style="' + MA_CB + '">'
    + '<span style="flex:1;font-size:14px;line-height:1.35"><b>' + maEsc(label) + '</b>' + (sub ? ' <span style="color:' + SUB + '">— ' + maEsc(sub) + '</span>' : '')
    + (comp === false ? '<br><span style="font-size:12px;color:#92400e">Company switch is off — nothing goes until an admin turns it on</span>' : '') + '</span></label>';
}
function maSecH(id, title, note, inner){ return '<section data-ma-sec="' + id + '" style="margin:0 0 14px"><h3 style="margin:0 0 2px;font:800 15px Inter,Arial,sans-serif;color:' + INK + '">' + title + '</h3>' + (note ? '<div style="font-size:12.5px;color:' + SUB + ';margin:0 0 6px;line-height:1.4">' + note + '</div>' : '') + inner + '</section>'; }
function maPanel(){
  MA.opens++;
  var old = D.getElementById('gc-myauto'); if (old) old.remove();
  var r = obj(MA.row), rc = obj(r.cust), rn = Object.assign({}, MA_NOTIF, obj(r.notif)), phone = (W.innerWidth || 1024) < 700, jobs = maJobs();
  var ov = D.createElement('div'); ov.id = 'gc-myauto'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'My automations'); ov.setAttribute('data-gc-pu-own', '1');   /* PHONEUI: our own sheet, not restyled as one of its pages */
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483050;background:rgba(17,24,39,.5);display:flex;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif;' + (phone ? 'align-items:flex-end' : 'align-items:center;padding:16px;box-sizing:border-box');
  var h = '<div data-ma-box style="background:#fff;color:' + INK + ';box-sizing:border-box;width:100%;overflow:auto;border-top:5px solid ' + GREEN + ';' + (phone ? 'max-height:92vh;border-radius:16px 16px 0 0;padding:16px 16px 0' : 'max-width:600px;max-height:88vh;border-radius:14px;padding:20px 22px 0') + '">'
    + '<div style="font:800 18px Inter,Arial,sans-serif;margin:0 0 4px">' + (MA.as ? '⚙ ' + maEsc(MA.as.name) + '’s automations' : '⚙ My automations') + '</div>'
    + '<div style="font-size:13.5px;color:' + SUB + ';line-height:1.45;margin:0 0 14px">What the CRM does by itself for you. Everything starts at the company’s setting — if it looks right, one tap and you are done. You can change it any time under 👤 My Profile → ⚙ My automations, or just skip this.</div>';
  if (W._gcTodoExtras) h += W._gcTodoExtras.html(MA.as ? r.todo || {} : null);   /* patch TODOEXTRAS */
  if (jobs) {
    var cmOn = maCmOn(), main = MA_MAIN.filter(function(a){ return maHas(a[0]) && !(cmOn && MA_CM_MAP[a[0]]); }), opt = MA_OPT.filter(function(a){ return maHas(a[0]); });
    var cr = function(a){ var c = maComp(a[0]); return maRowH('data-ma-cust', a[0], a[1], a[2], typeof rc[a[0]] === 'boolean' ? rc[a[0]] : c, c); };
    var gh = function(t){ return '<div style="font:700 12px Inter,Arial,sans-serif;color:#166534;text-transform:uppercase;letter-spacing:.3px;margin:10px 0 0">' + maEsc(t) + '</div>'; };
    if (cmOn) {   /* the custmsg store: the same switches as 👤 My Profile → 💬 My jobs' customer messages */
      var cm = MA.cm, G = (W.GCCustMsg && W.GCCustMsg.GROUPS) || [['main', 'The main five'], ['appt', 'Appointment notices'], ['optional', 'Optional']], inner = '';
      if (cm && cm.ok) G.forEach(function(g){ var L = cm.kinds.filter(function(x){ return x && x.group === g[0]; }); if (!L.length) return;
        inner += gh(g[1]) + L.map(function(x){ var on = typeof x.pmDefault === 'boolean' ? x.pmDefault : !!x.company;
          return maRowH('data-ma-cm', x.k, x.label, '', on, null).replace('data-ma-cm="' + x.k + '"', 'data-ma-cm="' + maEsc(x.k) + '" data-ma-was="' + (on ? 1 : 0) + '" data-ma-comp="' + (x.company ? 1 : 0) + '"' + (cm.canEdit === false ? ' disabled' : '')); }).join(''); });
      else inner = '<div data-ma-cmerr style="font-size:13px;color:#b91c1c;padding:6px 0">' + maEsc((cm && cm.error) || 'Could not load your customer-message defaults.') + ' The rest of this page still saves.</div>';
      inner += gh('Other automatic messages') + main.concat(opt).map(cr).join('');
      h += maSecH('cust', '💬 Customer messages on my jobs', 'Your default for the jobs you run — the same list as 👤 My Profile → 💬 My jobs’ customer messages. A job can still be set on its own (the job wins), and anything you leave alone follows the company.', inner);
    } else
    h += maSecH('cust', '💬 Customer messages on my jobs', 'Your default for your jobs. A job can still be set on its own (the job wins), and anything you leave alone follows the company.',
      '<div style="font:700 12px Inter,Arial,sans-serif;color:#166534;text-transform:uppercase;letter-spacing:.3px;margin:4px 0 0">The main five</div>' + main.map(cr).join('')
      + '<div style="font:700 12px Inter,Arial,sans-serif;color:#166534;text-transform:uppercase;letter-spacing:.3px;margin:10px 0 0">Optional</div>' + opt.map(cr).join(''));
  }
  var trustOn = !!(W._gcApprTrust && typeof W._gcApprTrust.openMine === 'function');
  h += maSecH('trust', '🤝 Trust — Ask or Automatic', trustOn ? 'Pick, per action, whether it asks you each time or runs by itself.' : 'While we are in testing mode every customer action asks first (“Ask each time”). Your per-action 🤝 Trust choices show here once that panel is turned on.',
    (trustOn ? '<button type="button" data-ma="trust" style="margin:2px 0 6px;padding:9px 12px;border-radius:10px;border:1px solid ' + GREEN + ';background:#f0fdf4;color:#166534;font:700 14px Inter,Arial,sans-serif;cursor:pointer">🤝 Open my approvals (Ask / Automatic)</button>' : '')
    + maRowH('data-ma-key', 'actForMe', 'The office / admins may approve or send for me', 'when I am out or it waits too long', typeof r.actForMe === 'boolean' ? r.actForMe : true));
  if (jobs) {
    var invOpen = Date.now() >= MA_INV_OPEN;
    h += maSecH('inv', '🧾 Auto-invoicing', invOpen ? 'Off: every invoice waits for your OK on ✅ Approvals. On: a client draft waiting 24 h goes by itself.' : '🔒 Locked until Feb 1 — until then every invoice waits for a person’s OK on ✅ Approvals.',
      '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 2px;' + (invOpen ? 'cursor:pointer' : 'opacity:.6') + '"><input type="checkbox" data-ma-key="autoInvoice"' + (invOpen && r.autoInvoice === true ? ' checked' : '') + (invOpen ? '' : ' disabled') + ' style="' + MA_CB + '"><span style="font-size:14px"><b>Send my invoices by themselves</b>' + (invOpen ? '' : ' <span style="color:' + SUB + '">— 🔒 from Feb 1</span>') + '</span></label>');
  }
  var ti = 'padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font:15px Inter,Arial,sans-serif;min-height:40px';
  h += maSecH('notif', '🔔 Notifications', 'How the CRM reaches you. Nothing reaches you in your quiet hours except emergencies.',
    maRowH('data-ma-key', 'push', 'Push to my phone', 'approvals and leads waiting on me', rn.push !== false)
    + maRowH('data-ma-key', 'text', 'Staff text alerts', 'new lead, emergency, missed call', rn.text !== false)
    + maRowH('data-ma-key', 'email6am', '6 AM “Today’s plan” e-mail', '', rn.email6am === true)
    + '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 2px;font-size:14px"><b>🌙 Quiet hours</b> from <input type="time" data-ma-key="quietFrom" value="' + maEsc(rn.quietFrom) + '" style="' + ti + '"> to <input type="time" data-ma-key="quietTo" value="' + maEsc(rn.quietTo) + '" style="' + ti + '"></div>');
  h += '<div style="position:sticky;bottom:0;background:#fff;display:flex;gap:8px;padding:12px 0 calc(14px + env(safe-area-inset-bottom,0px));border-top:1px solid #e5e7eb">'
    + '<button type="button" data-ma="ok" style="flex:1;padding:13px;border-radius:12px;border:0;background:' + GREEN + ';color:#fff;font:800 15px Inter,Arial,sans-serif;cursor:pointer">Looks good ✅</button>'
    + '<button type="button" data-ma="skip" style="padding:13px 14px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:' + INK + ';font:700 14px Inter,Arial,sans-serif;cursor:pointer">' + (maDone() ? 'Close' : 'Skip for now') + '</button></div>'
    + '<div data-ma-msg style="font-size:13px;color:#b91c1c;padding:0 0 10px"></div></div>';
  ov.innerHTML = h;
  if (W._gcTodoExtras) W._gcTodoExtras.wire(ov.querySelector('[data-ma-sec="todo"]'), MA.as ? r.todo || {} : null);   /* patch TODOEXTRAS */
  var snap = function(){ var r0 = maRead(ov); return JSON.stringify([r0, r0.cm || null]); }, first = snap();
  ov.addEventListener('change', function(){ var b = ov.querySelector('[data-ma="ok"]'); if (b) b.textContent = snap() === first ? 'Looks good ✅' : 'Save ✅'; });
  ov.addEventListener('click', function(e){
    var t = e.target && e.target.closest && e.target.closest('[data-ma]'); if (!t) { if (e.target === ov) maSkip(ov); return; }
    var a = t.getAttribute('data-ma');
    if (a === 'trust') { try { W._gcApprTrust.openMine(); } catch (x) {} }
    else if (a === 'skip') maSkip(ov);
    else if (a === 'ok') maSave(ov, t);
  });
  (D.body || D.documentElement).appendChild(ov);
  return ov;
}
function maRead(ov){
  var o = { cust: {}, notif: {} }, cm = {};
  if (W._gcTodoExtras) o.todo = W._gcTodoExtras.read(ov);   /* patch TODOEXTRAS */
  ov.querySelectorAll('input[data-ma-cm]').forEach(function(i){ cm[i.getAttribute('data-ma-cm')] = i.checked; });
  if (Object.keys(cm).length) Object.defineProperty(o, 'cm', { value: cm, enumerable: false });   /* the custmsg store's switches: not part of the gc_myauto row */
  ov.querySelectorAll('input[data-ma-cust]').forEach(function(i){ var k = i.getAttribute('data-ma-cust'); if (i.checked !== maComp(k)) o.cust[k] = i.checked; });   /* only what differs from the company: the rest follows it */
  ov.querySelectorAll('[data-ma-key]').forEach(function(i){ var k = i.getAttribute('data-ma-key'), v = i.type === 'checkbox' ? i.checked : s(i.value);
    if (k === 'actForMe') o.actForMe = v; else if (k === 'autoInvoice') o.autoInvoice = Date.now() >= MA_INV_OPEN ? v : false; else o.notif[k] = v; });
  return o;
}
function maSkip(ov){ if (MA.as) { try { ov.remove(); } catch (e) {} maBack(); return; } if (!maDone()) maLs('gc_myauto_skip:' + maEmail(), nowIso()); try { ov.remove(); } catch (e) {} maRemind(); }
function maSave(ov, btn){
  var e = maEmail(), u = maWho(), as = MA.as; if (!e) { var m = ov.querySelector('[data-ma-msg]'); if (m) m.textContent = 'Not signed in — try again in a moment.'; return; }
  var v = Object.assign({ v: 1, email: e, name: s(u && u.name), setBy: as ? low(W.__GC_AUTH__.email()) : e, kind: maKind(), done: true, at: nowIso(), firstAt: s(obj(MA.row).firstAt) || nowIso() }, maRead(ov));
  if (MA.row && MA.row.cmMoved) v.cmMoved = MA.row.cmMoved; else if (maCmOn()) v.cmMoved = nowIso();   /* nothing left to move */
  var cmCh = []; ov.querySelectorAll('input[data-ma-cm]').forEach(function(i){ var was = i.getAttribute('data-ma-was') === '1'; if (i.checked !== was) cmCh.push([i.getAttribute('data-ma-cm'), i.checked === (i.getAttribute('data-ma-comp') === '1') ? null : i.checked]); });   /* back to the company's value = "Company default" */
  btn.disabled = true; btn.textContent = 'Saving…';
  cmCh.reduce(function(pr, c){ return pr.then(function(){ return maCmSet(c[0], c[1]).then(function(r){ if (!r || !r.ok) throw new Error((r && r.error) || 'not saved'); }); }); }, Promise.resolve())
  .then(function(){ return maPut(maKey(e), v); }).then(function(okW){
    if (okW === false) throw new Error('not saved');
    MA.row = v; MA.rows[e] = v; MA.read = true; MA.saves++; if (!as && W._gcTodoExtras) W._gcTodoExtras.setMine(v.todo); maLs('gc_myauto_done:' + e, v.at);
    try { ov.remove(); } catch (x) {} maBack();
    try { if (W.GC && W.GC.toast) W.GC.toast(as ? '⚙ Saved for ' + s(as.name) : '⚙ Your automations are saved'); } catch (x) {}
    if (as) return;
    var w = D.querySelector('#_gcHelpWelcome [data-ma="open"]'); if (w) { w.textContent = '✅ My automations are set'; w.style.background = '#f0fdf4'; w.style.color = '#166534'; }
    maRemind();
  }).catch(function(){ btn.disabled = false; btn.textContent = 'Save ✅'; var m = ov.querySelector('[data-ma-msg]'); if (m) m.textContent = 'Could not save — check the connection and tap again.'; });
}
/* an admin opens an employee's: the admin's own row is put aside and comes back when the panel closes */
function maBack(){ if (!MA.as) return; var k = MA.kept || {}; MA.as = null; MA.kept = null; MA.row = k.row || null; MA.read = !!k.read; MA.cm = k.cm || null; MA.reading = null; }
function maOpenFor(email){
  email = low(email); if (!maAdmin() || !email) return Promise.resolve(false);
  var u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.email) === email; })[0]; if (!u) return Promise.resolve(false);
  var old = D.getElementById('gc-myauto'); if (old) old.remove(); maBack();
  if (email === maEmail()) return maOpen();
  MA.kept = { row: MA.row, read: MA.read, cm: MA.cm }; MA.as = u; MA.row = null; MA.read = false; MA.reading = null; MA.cm = null;
  return maLoad().then(function(){ if (!MA.as || MA.as !== u) return false; if (!MA.read) { maBack(); try { if (W.GC && W.GC.toast) W.GC.toast('Could not load ' + s(u.name) + '’s settings. Try again.'); } catch (x) {} return false; } return (maJobs() ? maCmLoad() : Promise.resolve()).then(function(){ if (MA.as === u) maPanel(); return true; }); });
}
D.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-ma-for]'); if (b) maOpenFor(b.getAttribute('data-ma-for')); });
function maOpen(){ if (MA.as) maBack(); var go = function(){ return maPanel(); }; return maLoad().then(function(){ return maJobs() ? maCmLoad().then(maCmMigrate).catch(function(){}) : null; }).then(go, go); }
/* the welcome's first-day step */
function maStepHtml(){ var d = maDone();
  return '<button type="button" data-ma="open" style="display:block;width:100%;margin:0 0 8px;padding:12px;border-radius:10px;font:800 14px Inter,Arial,sans-serif;cursor:pointer;text-align:left;' + (d ? 'border:1px solid #bbf7d0;background:#f0fdf4;color:#166534">✅ My automations are set' : 'border:1px solid ' + GREEN + ';background:#fff;color:#166534">⚙ First step: My automations <span style="font-weight:600;color:' + SUB + '">— 2 min, one tap if the company’s settings suit you</span>') + '</button>'; }
function maStepWire(t){
  maLs('gc_myauto_offered:' + maEmail(), nowIso());
  var b = t.querySelector('[data-ma="open"]'); if (!b) return;
  b.addEventListener('click', function(){ maOpen(); });
  maLoad().then(function(){ if (maDone() && b.isConnected) { b.textContent = '✅ My automations are set'; b.style.background = '#f0fdf4'; b.style.borderColor = '#bbf7d0'; } });
}
/* 📋 My day's reminder line: off (patch TODOEXTRAS) */
function maRemindDue(){ return false; }   /* patch TODOEXTRAS (owner 12/22: "which they can ignore … only the first sign in"): skipping it is an answer */
function maRemind(){
  var box = D.getElementById('gc-ai-day'); if (!box) return;
  var have = box.querySelectorAll('[data-ma-remind]');
  if (!maRemindDue()) { Array.prototype.forEach.call(have, function(x){ x.remove(); }); return; }
  if (have.length) return;
  var hd = box.querySelector('.hd'), el = D.createElement('div'); el.setAttribute('data-ma-remind', '1');
  el.style.cssText = 'margin:8px 0 2px;padding:9px 10px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:10px;display:flex;gap:8px;align-items:center;font-size:14px;color:#166534';
  el.innerHTML = '<span style="flex:1">⚙ Finish your automations — 2 min, one tap</span><button type="button" style="border:0;background:' + GREEN + ';color:#fff;border-radius:8px;padding:8px 12px;font:800 13px Inter,Arial,sans-serif;cursor:pointer">Open</button>';
  el.addEventListener('click', function(ev){ ev.stopPropagation(); maOpen(); });
  if (hd && hd.nextSibling) box.insertBefore(el, hd.nextSibling); else box.appendChild(el);
}
(function watchMyDay(){   /* local only: a card drawn later (or redrawn) gets the line */
  function hook(box){ if (!box || box.__gcma) return; box.__gcma = true; maRemind(); try { new MutationObserver(function(){ maRemind(); }).observe(box, { childList: true }); } catch (e) {} }
  function start(){ if (!D.body) return setTimeout(start, 500);
    hook(D.getElementById('gc-ai-day'));
    try { new MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n && n.id === 'gc-ai-day') hook(n); } }).observe(D.body, { childList: true }); } catch (e) {} }
  start();
})();
/* 👤 My Profile → ⚙ My automations (and 💎 → ⚙ My automations) */
function maProfileBtn(){
  var root = D.querySelector('#root main') || D.getElementById('root'); if (!root || root.querySelector('[data-ma-profile]')) return !!(root && root.querySelector('[data-ma-profile]'));
  var hs = root.querySelectorAll('h1,h2,h3,div'), hd = null;
  for (var i = 0; i < hs.length && i < 4000; i++) { var x = hs[i]; if (!x.children.length && s(x.textContent).trim() === 'My Profile') { hd = x; break; } }
  if (!hd) return false;
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-ma-profile', '1'); b.textContent = '⚙ My automations';
  b.style.cssText = 'margin:0 0 12px;padding:9px 14px;border-radius:10px;border:1px solid ' + GREEN + ';background:#f0fdf4;color:#166534;font:700 14px Inter,Arial,sans-serif;cursor:pointer';
  b.addEventListener('click', function(){ maOpen(); });
  hd.parentNode.insertBefore(b, hd.nextSibling); return true;
}
(function profileBtn(){   /* the page's own view memory (localStorage grayco_view) says 👤 My Profile: the button goes in (no wrapper around _setView) */
  (function pv(){   /* local only: the page's own view memory says 👤 My Profile and the button is not there yet */
    try { if (s(localStorage.getItem('grayco_view')) === 'myprofile' && !D.querySelector('[data-ma-profile]')) maProfileBtn(); } catch (e) {}
    setTimeout(pv, 1500); })();
})();
D.addEventListener('gc-hub-open', function(e){ try {
  var p = (e && e.detail && e.detail.panel) || D.querySelector('.gc-hub-panel'); if (!p || p.querySelector('#gc-ma-hub') || !meRec()) return;
  var el = D.createElement('div'); el.id = 'gc-ma-hub'; el.className = 'gc-hub-item'; el.setAttribute('data-label', 'My automations');
  el.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">⚙</span><span>My automations</span>';
  el.addEventListener('click', function(){ try { if (typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (x) {} maOpen(); });
  p.appendChild(el);
} catch (x) {} });
W._gcMyAuto = { open: maOpen, openFor: maOpenFor, load: maLoad, resolve: maResolve, custOn: maCustOn, firstDay: maFirstDay, done: maDone, stepHtml: maStepHtml, stepWire: maStepWire, remind: maRemind,
  main: function(){ return MA_MAIN.map(function(a){ return a[0]; }); }, optional: function(){ return MA_OPT.map(function(a){ return a[0]; }); },
  cmMap: function(){ return Object.assign({}, MA_CM_MAP); },
  state: function(){ return { row: MA.row, read: MA.read, saves: MA.saves, opens: MA.opens, cm: !!(MA.cm && MA.cm.ok), moved: MA.moved, kind: maKind(), firstDay: maFirstDay(), done: maDone(), remindDue: maRemindDue() }; } };
function welcome(force){
  var tk = tourKind(), u = meRec(); if (!tk || !u) return false;
  var key = 'gc_pmj_welcomed:' + low(u.email || u.name);
  var reopen = false; try { reopen = s(sessionStorage.getItem('gc_pmj_welcome_open')) === key; } catch (e) {}   /* patch OLDTESTS: still open when the page reloaded (an update) → back */
  if (!force && !reopen) { var seen = ''; try { seen = s(localStorage.getItem(key)); } catch (e) {} if (seen || WEL0 === '1') return false; }
  if (!force && !reopen && W._gcRdStart && !W._gcRdStart.auto(u)) return false;   /* patch ROLEDAY2: by itself only for staff in their first 14 days (role + start date); any time from ❓ Help */
  var markSeen = function(){ try { localStorage.setItem(key, nowIso()); localStorage.setItem('gc_help_welcomed', '1'); } catch (e) {} };   /* patch ROLEDAY2: seen when he taps the tour, Later or a screen button — not the moment it is drawn */
  var old = D.getElementById('_gcHelpWelcome'); if (old) { try { if (old.__close) old.__close(); } catch (e) {} old.remove(); }
  var first = s(u.name).trim().split(/\s+/)[0], phone = (W.innerWidth || 1024) < 700;
  var t = D.createElement('div'); t.id = '_gcHelpWelcome'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Welcome');
  t.style.cssText = 'position:fixed;z-index:2147482900;background:#fff;color:' + INK + ';font-family:Inter,-apple-system,Arial,sans-serif;box-shadow:0 16px 50px rgba(0,0,0,.3);box-sizing:border-box;border-top:5px solid ' + GREEN + ';'
    + (phone ? 'left:0;right:0;bottom:0;border-radius:16px 16px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto' : 'right:24px;bottom:24px;width:380px;max-width:calc(100vw - 32px);border-radius:14px;padding:18px');
  var pm = tk === 'pm';
  var rows = pm && noMon() ? [['☀️', 'My day', 'your schedule, your jobs and To-Do'], ['📒', 'Daily log', 'what was done today, on each job'], ['📸', 'Photos', 'on the job, from your phone'], ['📅', 'Schedule', 'crews, subs and visits'], ['💬', 'Messages', 'the team and your jobs']]
    : pm ? [['☀️', 'My day', 'your schedule and To-Do on ▣ Dashboard'], ['◈', 'Leads', 'call, text and set the appointment'], ['📐', 'Estimates', 'price it on the lead'], ['◫', 'Projects', 'a won lead → ＋ Make it a project'], ['📋', 'Approvals', 'and 💬 Messages']]
    : [['▣', 'Dashboard', 'what needs you today'], ['📋', 'Approvals', 'waiting on the office'], ['💬', 'Messages', 'the team and customers']];
  t.innerHTML = '<div style="font:800 17px Inter,Arial,sans-serif;margin:0 0 4px">👋 Welcome' + (first ? ', ' + first.replace(/[<>&"]/g, '') : '') + '!</div>'
    + '<div style="font-size:14px;color:' + SUB + ';line-height:1.45;margin:0 0 10px">Here is where your work lives. The tour takes about a minute.</div>'
    + '<div style="display:grid;gap:6px;margin:0 0 14px">' + rows.map(function(r){ return '<div style="display:flex;gap:8px;align-items:baseline;font-size:14px"><span aria-hidden="true" style="width:22px;text-align:center">' + r[0] + '</span><span><b>' + r[1] + '</b> <span style="color:' + SUB + '">— ' + r[2] + '</span></span></div>'; }).join('') + '</div>'
    + (W._gcMyAuto && W._gcMyAuto.firstDay() ? W._gcMyAuto.stepHtml() : '')
    + (pm && W._gcRdStart ? W._gcRdStart.html(u) : '')   /* patch ROLEDAY2: your first days */
    + '<div style="display:flex;gap:8px"><button type="button" id="_hwTour" style="flex:1;padding:12px;border-radius:10px;border:0;background:' + GREEN + ';color:#fff;font:800 14px Inter,Arial,sans-serif;cursor:pointer">▶ Take the tour</button>'
    + '<button type="button" id="_hwDismiss" style="padding:12px 16px;border-radius:10px;border:1px solid #d1d5db;background:#fff;color:' + INK + ';font:700 14px Inter,Arial,sans-serif;cursor:pointer">Later</button></div>';
  D.body.appendChild(t); if (!force) markSeen();   /* patch TAPAWAY (owner 12/23): a new hire sees it once, never again by itself; a tap anywhere closes it */
  var lift0 = function(){ if (!t.parentNode || t.hasAttribute('data-gc-welcome-folded')) return; try {   /* sit above a full-width bar fixed at the bottom (the Connect Google bar …), never under it (again once, 2.5 s in: such a bar can come later) */
    if (phone) {   /* patch HEALTH2: on a phone the sheet sits ABOVE the bottom tab bar (#gc-fh-tabs) — it never covers 🏠 Home or any other tab */
      var bar = D.getElementById('gc-fh-tabs'), up = 0, vh0 = W.innerHeight || 800;
      if (bar && bar.getClientRects().length) { var bs = getComputedStyle(bar), br = bar.getBoundingClientRect(); if (bs.display !== 'none' && bs.visibility !== 'hidden' && br.height > 0 && br.top < vh0 && br.bottom >= vh0 - 4) up = Math.max(0, Math.round(vh0 - br.top)); }
      t.style.bottom = up + 'px'; t.style.maxHeight = Math.round(Math.min(vh0 * 0.85, vh0 - up - 16)) + 'px'; if (up) t.style.paddingBottom = '16px';
      return;
    }
    var lift = 0, vw = W.innerWidth || 1024, vh = W.innerHeight || 800;
    Array.prototype.forEach.call(D.body.children, function(el){ if (el === t) return; var cs = getComputedStyle(el); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
      var r = el.getBoundingClientRect(); if (r.width > vw * 0.5 && r.height > 0 && r.height < vh * 0.4 && Math.abs(r.bottom - vh) < 4) lift = Math.max(lift, r.height); });
    t.style.bottom = Math.round((lift ? lift + 16 : 24)) + 'px';
  } catch (e) {} };
  lift0(); setTimeout(lift0, 2500);
  var shut = false;   /* the phone app's first draw can take the card away: on a phone it is put back (checked twice, 3 s and 8 s in — no observer) until the person closes it */
  if (phone) [3000, 8000, 20000, 45000].forEach(function(ms){ setTimeout(function(){ try { var busy = atWork();   /* patch WELCOMEWAIT-3 */
    if (!shut && !busy && !t.isConnected && D.body && !D.getElementById('_gcHelpWelcome')) D.body.appendChild(t); if (!shut && busy && t.isConnected) fold(true); if (!shut) lift0(); } catch (e) {} }, ms); });   /* patch HEALTH2: + above the tab bar (it can be drawn after the card) */
  if (phone) W.addEventListener('resize', function(){ if (!shut) lift0(); });   /* patch HEALTH2: turned / resized → still above the tab bar */
  try { sessionStorage.setItem('gc_pmj_welcome_open', key); } catch (e) {}   /* patch OLDTESTS */
  var close = function(){ shut = true; t.remove(); try { sessionStorage.removeItem('gc_pmj_welcome_open'); } catch (e) {} };
  var close0 = close; close = function(){ markSeen(); close0(); };   /* patch ROLEDAY2: closing it (tour / Later / a screen button) is what marks it seen */
  /* untouched for 30 s it folds into a small "👋 Start here" tab (it never sits over the page's own buttons for long); a tap opens it again */
  var touched = false, full = t.style.cssText, html = null;
  t.addEventListener('pointerdown', function(){ touched = true; }, true);
  var fold = function(any){ try {   /* patch WELCOMEWAIT-2 */
    if (shut || (touched && any !== true) || !t.isConnected || t.hasAttribute('data-gc-welcome-folded')) return;
    html = t.innerHTML; t.setAttribute('data-gc-welcome-folded', '1');
    t.style.cssText = 'position:fixed;z-index:2147482900;' + (phone ? 'top:78px;right:10px' : 'right:24px;bottom:' + (s(t.style.bottom) || '24px')) + ';background:#fff;color:' + GREEN + ';border:2px solid ' + GREEN + ';border-radius:999px;padding:8px 14px;font:800 13px Inter,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer';
    t.innerHTML = '👋 Start here';
    t.onclick = function(){ if (!html) return; t.onclick = null; t.removeAttribute('data-gc-welcome-folded'); t.style.cssText = full; t.innerHTML = html; html = null; touched = true; lift0(); wire(); };   /* patch HEALTH2: lift0 — opened again: above the tab bar */
  } catch (e) {} };
  setTimeout(fold, 30000);
  D.addEventListener('click', function off(e){ if (shut) return D.removeEventListener('click', off, true); if (e.target && !t.contains(e.target) && t.isConnected) fold(true); }, true);   /* working on something else: out of the way */
  t.__close = close;
  function wire(){
    t.querySelector('#_hwTour').onclick = function(){ close(); W.gcGuidedTour(); };
    t.querySelector('#_hwDismiss').onclick = function(){ close(); };
    if (W._gcRdStart) W._gcRdStart.wire(t);   /* patch ROLEDAY2 */
    if (W._gcMyAuto && W._gcMyAuto.firstDay()) W._gcMyAuto.stepWire(t);
  }
  wire(); if (!force) fold(true);   /* patch WELCOMEFOLD: never opens by itself (owner 12/23) */
  return true;
}
W._gcPmWelcome = function(){ return welcome(true); };
function atWork(){   /* patch WELCOMEWAIT */
  try { if (W.__GC_IS_TYPING__ === true || W.__GC_FORM_OPEN__ === true) return true;
    return [].some.call(D.querySelectorAll('[role="dialog"],[aria-modal="true"],._gcSheetOv,#_gcJobMsgOv,#gcl-drawer'), function(e){ if (e.id === '_gcHelpWelcome' || !e.getClientRects().length) return false; var r = e.getBoundingClientRect(); return r.width > 200 && r.height > 200; });
  } catch (e) { return false; }
}
(function waitWelcome(n){   /* local only: waits for the sign-in and the team list, then once */
  var ok = false; try { ok = !!(D.body && meRec() && (D.querySelector('#root main') || n >= 8)); } catch (e) {}   /* the phone app has no #root main: signed in + the team list, a few seconds in */
  if (ok && n < 600 && atWork()) { setTimeout(function(){ waitWelcome(n + 1); }, 2000); return; }   /* patch WELCOMEWAIT */
  if (ok) { try { welcome(false); } catch (e) {} return; }
  if (n < 600) setTimeout(function(){ waitWelcome(n + 1); }, n < 60 ? 1000 : 3000);   /* a slow phone / first load: keep waiting (local only, up to ~30 min) */
})(0);

/* ══ 📅 Set appointment on the desktop lead window (the same code as the PM's lead page: _gcSendPm.appt → the schedule + the lead) ══ */
function ymdAdd(d){ var x = new Date(Date.now() + d * 864e5); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
var APPT1 = { id: '', t: 0 };
W._gcPmjanApptBtn = function(l){
  if (!l || !l.id || !(W._gcSendPm && W._gcSendPm.appt)) return '';
  if (/^(won|lost)$/i.test(s(l.stage)) || s(l.convertedTo || l.projectId)) return '';
  var now = Date.now(); if (APPT1.id === s(l.id) && now - APPT1.t < 80) return ''; APPT1 = { id: s(l.id), t: now };   /* one button per drawer: the drawer draws its action row and its notes row in one go */
  return '<button type="button" class="b" data-gc-pmappt="' + s(l.id).replace(/[^A-Za-z0-9_.:-]/g, '') + '">📅 Set appointment</button>';
};
/* patch APPTWHO: who goes. The lead's own person first; asked only when that is somebody else, or for the office and Admins */
function apptWho(id){
  var l = arr(W._crm && W._crm.leads).filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!l) { try { W._setLeads(function(p){ l = arr(p).filter(function(x){ return x && s(x.id) === s(id); })[0]; return p; }); } catch (e) {} } l = l || {};
  var me = meRec(), U = arr(W._crm && W._crm.users).filter(function(u){ return u && s(u.name) && u.active !== false; }), nm = function(v){ return low(v && typeof v === 'object' ? v.name || v.email : v); };
  var by = function(v){ v = nm(v); return v ? U.filter(function(u){ return low(u.name) === v || low(u.email) === v; })[0] : null; }, own = by(l.assignedTo) || by(l.pm) || by(l.estimator);
  if (!me) return []; var same = function(a, b){ return low(a.email) && low(a.email) === low(b.email) || low(a.name) === low(b.name); }, k = kindNow(), wide = k === 'admin' || k === 'office';
  if (own ? same(own, me) && !wide : !wide) return [];
  var P = W._gcPickRoles, L = (own ? [own] : []).concat([me], U.filter(function(u){ return !P || P.canPm(u) || P.canEstimate(u); }));
  return L.filter(function(u, i){ for (var j = 0; j < i; j++) if (same(L[j], u)) return false; return true; }).map(function(u){ return { name: s(u.name), email: s(u.email), me: same(u, me) }; });
}
function apptAsk(id){
  var ppl = []; try { ppl = apptWho(id); } catch (e) {}
  var box = D.createElement('div'), fs = 'display:block;width:100%;box-sizing:border-box;margin:4px 0 10px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font:15px Inter,Arial,sans-serif';
  box.innerHTML = (ppl.length ? '<label style="font-size:13px;font-weight:700">Who goes<select data-pa="who" style="' + fs + '">' + ppl.map(function(u, i){ return '<option value="' + i + '">' + maEsc(u.name) + (u.me ? ' (me)' : '') + '</option>'; }).join('') + '</select></label>' : '')
    + '<label style="font-size:13px;font-weight:700">Day<input type="date" data-pa="date" style="' + fs + '" value="' + ymdAdd(1) + '"></label>'
    + '<label style="font-size:13px;font-weight:700">Time<input type="time" data-pa="time" style="' + fs + '" value="10:00"></label>'
    + '<label style="font-size:13px;font-weight:700">What<select data-pa="kind" style="' + fs + '"><option value="estimate">💲 Estimate</option><option value="site visit">🏠 Site visit</option></select></label>'
    + '<label style="font-size:13px;font-weight:700">Note (optional)<input type="text" data-pa="notes" style="' + fs + '" placeholder="Gate code, what to look at…"></label>';
  var v = function(k){ var e = box.querySelector('[data-pa="' + k + '"]'); return e ? s(e.value) : ''; };
  return sheet({ title: '📅 Set appointment', text: ppl.length ? 'It goes on the schedule of the person who goes, with the lead\'s address, and on the lead.' : 'It goes on your schedule with the lead\'s address, and on the lead.', body: box, choices: [{ label: 'Save the appointment', value: 'save', primary: true }] }).then(function(r){
    if (r !== 'save') return null;
    var go = ppl[+v('who')] || null;
    return W._gcSendPm.appt(id, { date: v('date'), time: v('time'), kind: v('kind'), notes: v('notes'), who: go }).then(function(j){
      try { if (W.GC && W.GC.toast) W.GC.toast(j && j.appt ? '📅 Appointment saved — it is on ' + (go && !go.me ? go.name + '\'s' : 'your') + ' schedule' : s(j && j.error) || 'Could not save — try again', j && j.appt ? '' : 'warn'); } catch (e) {}
      try { if (W._gcLeadsHub && W._gcLeadsHub.open) W._gcLeadsHub.open(id); } catch (e) {}
      return j;
    });
  });
}
W._gcPmjanAppt = apptAsk;
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-gc-pmappt]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); apptAsk(b.getAttribute('data-gc-pmappt')); }, true);
/* ══ UPHASH: an idle CRM does not send a list (or a document row) the cloud already has. Before a row goes up to gc_kv, its content
   hash (key order does not matter: the database may store keys in its own order) is compared with the last content this computer
   knows the cloud holds for that key — the last upload that went through, or the last time it read that row. Same → not sent (the
   caller gets an ordinary "saved" answer). No timers; nothing extra is fetched. ══ */
var KNOWN = {}, UH = { skipped: 0, sent: 0, learned: 0, bytesSaved: 0, docKnown: 0 };
var NOSKIP = /presence|heartbeat|alive|ping|lock|lease|claim|_cas\b|session/i;
function hashOf(v){
  var h1 = 0x811c9dc5 | 0, h2 = 0x01000193 | 0, n = 0;
  function feed(str){ for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); } n += str.length; }
  function walk(x){
    if (x === null || x === undefined) { feed('n'); return; }
    var t = typeof x;
    if (t === 'string') { feed('"'); feed(x); feed('"'); return; }
    if (t === 'number') { feed(isFinite(x) ? String(x) : 'n'); return; }
    if (t === 'boolean') { feed(x ? 't' : 'f'); return; }
    if (Array.isArray(x)) { feed('['); for (var i = 0; i < x.length; i++) { var e = x[i]; walk(typeof e === 'function' ? null : e); feed(','); } feed(']'); return; }
    if (t === 'object') { if (typeof x.toJSON === 'function') { walk(x.toJSON()); return; } var ks = Object.keys(x).sort(); feed('{'); for (var j = 0; j < ks.length; j++) { var v = x[ks[j]]; if (v === undefined || typeof v === 'function') continue; feed(ks[j]); feed(':'); walk(v); feed(','); } feed('}'); return; }
  }
  walk(v); return (h1 >>> 0).toString(36) + '.' + (h2 >>> 0).toString(36) + '.' + n;
}
/* the documents the cloud's job-documents list holds (projectDocs, learned when it is read): a document that came down from the cloud,
   unchanged, is the cloud's copy — this computer does not send it back up as its own doc:<id> row */
var CLOUDDOC = {};
function docSig(d){ return [d.id, d.name || '', d.size || 0, d.uploaded || '', d.type || '', d.pid || '', d.cat || '', typeof d.data === 'string' ? d.data.length : 0, s(d.ref)].join('|'); }
function learnDocs(list){ arr(list).forEach(function(d){ if (d && d.id) CLOUDDOC[s(d.id)] = docSig(d); }); }
W._gcDocCloudSame = function(d){ var ok = !!(d && d.id && CLOUDDOC[s(d.id)] && CLOUDDOC[s(d.id)] === docSig(d)); if (ok) UH.docKnown++; return ok; };
function unwrapList(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : null; }
function skChanged(key){ try { if (W._gcXactIn && W._gcXactIn.changed) W._gcXactIn.changed(key); } catch (e) {} }   /* patch XACTSKETCH: a file in the Files that may be an estimate or a sketch */
function learn(key, value){ skChanged(key);
  if (!key || NOSKIP.test(key)) return;
  try { KNOWN[key] = hashOf(value); UH.learned++; } catch (e) {}
  if (/^projectDocs(__chunk\d+)?$/.test(key)) { try { learnDocs(unwrapList(value)); } catch (e) {} }
  else if (/^doc:/.test(key) && value && typeof value === 'object' && value.id) { try { CLOUDDOC[s(value.id)] = docSig(value); } catch (e) {} }
}
W._gcUpHash = { stats: function(){ return Object.assign({ known: Object.keys(KNOWN).length }, UH); }, hash: hashOf, forget: function(k){ if (k) delete KNOWN[k]; else KNOWN = {}; } };
(function wrapFetch(){
  var below = W.fetch; if (typeof below !== 'function' || below.__pmjanUp) return;
  var isKv = function(u){ return typeof u === 'string' && u.indexOf('/rest/v1/gc_kv') >= 0; };
  var w = function(input, init){
    var u = ''; try { u = typeof input === 'string' ? input : input && input.url ? input.url : String(input || ''); } catch (e) {}
    if (!isKv(u)) return below.apply(this, arguments);
    var m = s((init && init.method) || (input && input.method) || 'GET').toUpperCase(), self = this;
    if (m === 'POST' && init && typeof init.body === 'string') {
      var pref = ''; try { var hd = init.headers || {}; pref = s(typeof hd.get === 'function' ? hd.get('Prefer') : (hd.Prefer || hd.prefer)); } catch (e) {}
      if (/return=representation/i.test(pref)) return below.apply(this, arguments);
      var body, rows; try { body = JSON.parse(init.body); } catch (e) { return below.apply(this, arguments); }
      rows = Array.isArray(body) ? body : [body];
      var send = [], hs = [];
      var set = rows.some(function(r){ return r && /__manifest$/.test(s(r.key)); });   /* patch PIECESEND: the pieces of one set go together */
      rows.forEach(function(r){
        if (set || !r || typeof r !== 'object' || !r.key || !('value' in r) || NOSKIP.test(s(r.key))) { send.push(r); hs.push(null); return; }
        var h = ''; try { h = hashOf(r.value); } catch (e) { h = ''; }
        if (h && KNOWN[s(r.key)] === h) { UH.skipped++; try { UH.bytesSaved += JSON.stringify(r.value).length; } catch (e) {} return; }
        send.push(r); hs.push(h);
      });
      if (!send.length) return Promise.resolve(new Response(null, { status: 201, statusText: 'Created' }));   /* nothing new: the cloud already has it */
      var init2 = send.length === rows.length ? init : Object.assign({}, init, { body: JSON.stringify(Array.isArray(body) ? send : send[0]) });
      UH.sent += send.length;
      return below.call(self, input, init2).then(function(res){
        /* learned only from the database's own answer (a page-made "ok" — a held or blocked upload — teaches nothing); documents are learned from reads only */
        try { if (res && res.ok && res.type !== 'default') send.forEach(function(r, i){ if (r && r.key) skChanged(r.key); if (hs[i] && r && r.key) KNOWN[s(r.key)] = hs[i]; }); else send.forEach(function(r){ if (r && r.key) delete KNOWN[s(r.key)]; }); } catch (e) {}
        return res;
      }, function(e){ send.forEach(function(r){ if (r && r.key) delete KNOWN[s(r.key)]; }); throw e; });
    }
    if (m === 'GET' && /[?&]select=[^&]*value/.test(u)) {
      return below.apply(this, arguments).then(function(res){
        try {
          if (!res || !res.ok || typeof res.clone !== 'function') return res;
          var len = +(res.headers && res.headers.get && res.headers.get('content-length')) || 0; if (len > 12e6) return res;
          var one = (u.match(/[?&]key=eq\.([^&]+)/) || [])[1]; one = one ? decodeURIComponent(one) : '';
          res.clone().json().then(function(rows){ arr(rows).forEach(function(r){ if (!r || !('value' in r)) return; var k = s(r.key) || one; if (k) learn(k, r.value); }); }, function(){});
        } catch (e) {}
        return res;
      });
    }
    return below.apply(this, arguments);
  };
  w.__pmjanUp = true; W.fetch = w;
})();
var NM = { jobs: 0, leads: 0, est: 0 };
W._gcNoteMergeStats = function(){ return Object.assign({}, NM); };
(function wrapFieldMerge(){
  var f = W._gcxFieldMerge;
  var w = function(key, out, a, b){
    if (typeof f === 'function') { try { out = f.apply(this, arguments); } catch (e) {} }
    try { if (key === 'projects') out = keepEst(fillJobs(out, a, b), a, b); else if (key === 'leads') out = fillLeads(out, a, b); } catch (e) {}
    return out;
  };
  w.__pmjan = true; W._gcxFieldMerge = w;
})();

})();
