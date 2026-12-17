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
/* a job's notes changed from prev to next by a person (the job writer, the disk's edit stamp): the added text is an entry; an entry
   whose line a person took out is marked removed (never put back) */
function onJobNoteEdit(rec, prev, next, at, by){
  try {
    if (!rec || typeof rec !== 'object') return;
    prev = s(prev); next = s(next); if (prev === next) return;
    var list = arr(rec.noteAdds).slice(), ch = false;
    list = list.map(function(e){ if (e && !e.removed && e.t && !has(next, e.t)) { ch = true; return Object.assign({}, e, { removed: true, removedAt: at, removedBy: by }); } return e; });
    var add = next.indexOf(prev) === 0 ? noteTxt(next.slice(prev.length)) : '';
    if (add && !list.some(function(e){ return e && !e.removed && noteTxt(e.t) === add; })) {
      list.push({ id: 'NA_' + Date.parse(at).toString(36) + Math.random().toString(36).slice(2, 7), t: add.slice(0, 4000), at: at, by: s(by) }); ch = true;
    }
    if (ch) rec.noteAdds = list.slice(-120);
  } catch (e) {}
}
W._gcNoteAdds = { onEdit: onJobNoteEdit };
function idOf(r){ return r && typeof r === 'object' && r.id != null && r.id !== '' ? String(r.id) : ''; }
function byIdMap(l){ var m = {}; arr(l).forEach(function(r){ var id = idOf(r); if (id) (m[id] = m[id] || []).push(r); }); return m; }
function fillJobs(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = byIdMap(a), B = byIdMap(b), res = null;
  for (var i = 0; i < out.length; i++) {
    var r = out[i], id = idOf(r); if (!id) continue;
    var cps = [r].concat(A[id] || [], B[id] || []), seen = {}, ents = [];
    cps.forEach(function(c){ arr(c && c.noteAdds).forEach(function(e){ if (!e || e.id == null) return; var k = s(e.id); if (k in seen) { var j = seen[k]; if (e.removed && !ents[j].removed) ents[j] = e; return; } seen[k] = ents.length; ents.push(e); }); });
    if (!ents.length) continue;
    var miss = ents.filter(function(e){ return !e.removed && e.t && !has(r.notes, e.t); });
    var rm = {}; ents.forEach(function(e){ if (e.removed) rm[s(e.id)] = e; });
    var mine = arr(r.noteAdds), needList = ents.length !== mine.length || mine.some(function(e){ return e && rm[s(e.id)] && !e.removed; });
    if (!miss.length && !needList) continue;
    var o = Object.assign({}, r);
    if (needList) o.noteAdds = mine.map(function(e){ return e && rm[s(e.id)] ? rm[s(e.id)] : e; }).concat(ents.filter(function(e){ return !mine.some(function(m){ return m && s(m.id) === s(e.id); }); })).slice(-120);
    if (miss.length) { miss.sort(function(x, y){ return s(x.at) < s(y.at) ? -1 : s(x.at) > s(y.at) ? 1 : (s(x.id) < s(y.id) ? -1 : 1); }); o.notes = miss.reduce(function(n, e){ return (noteTxt(n) ? s(n).replace(/\s+$/, '') + '\n' : '') + noteTxt(e.t); }, s(r.notes)); }
    (res = res || out.slice())[i] = o; NM.jobs++;
  }
  return res || out;
}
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
    if (addAct.length) o.activity = arr(r.activity).concat(addAct).sort(function(x, y){ return s(x && x.at) < s(y && y.at) ? -1 : s(x && x.at) > s(y && y.at) ? 1 : 0; }).slice(-200);
    if (addTxt.length) { addTxt.sort(function(x, y){ return x.at < y.at ? -1 : x.at > y.at ? 1 : 0; }); o.notes = addTxt.reduce(function(n, e){ return (noteTxt(n) ? s(n).replace(/\s+$/, '') + '\n' : '') + e.t; }, s(r.notes)); }
    (res = res || out.slice())[i] = o; NM.leads++;
  }
  return res || out;
}
/* ══ LAUNCHLINK: 🚀 Launch Job made from a lead links the two (job.leadId; the lead → Won, converted to that job) ══ */
W._gcLaunchLink = function(job){
  try {
    var lid = s(W.__gcX12LaunchLead); if (!job || !lid) return false;
    W.__gcX12LaunchLead = '';   /* used once: the next Launch Job is not tied to this lead */
    var L = arr(W._crm && W._crm.leads).concat(arr(W._gcLeadsList)), l = null;
    for (var i = 0; i < L.length; i++) if (L[i] && s(L[i].id) === lid) { l = L[i]; break; }
    if (!l || l.deleted === true) return false;
    if (s(l.convertedTo || l.projectId) && s(l.convertedTo || l.projectId) !== s(job.id)) return false;   /* already a job */
    /* the same lead (name, address or client) — not a Launch Job that was later changed to another job */
    var same = function(a, b){ a = low(a).replace(/[^a-z0-9]/g, ''); b = low(b).replace(/[^a-z0-9]/g, ''); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); };
    if (!(same(job.name, l.name || l.title) || same(s(job.address).split(',')[0], s(l.address).split(',')[0]) || same(job.client, l.client || l.contactName))) return false;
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
var WEL0 = ''; try { WEL0 = s(localStorage.getItem('gc_help_welcomed')); } catch (e) {}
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
  { icon: '🚀', title: 'Launch the job', body: 'Won it? On the lead, 🚀 Convert to job opens Launch Job filled in from the lead. Check it, then 🚀 Launch Job — Create Everything. The job and the lead stay linked, and the lead moves to Won.' },
  { icon: '◫', title: 'The job page', body: 'Projects → the job. The tabs: Overview, Schedule, Files & Docs (📎 Upload Files asks 👁 Show to customer or 🔒 Staff only), Estimates, Photos, Subs / Vendors, Change Orders and Logs.' },
  { icon: '📋', title: 'Approvals', body: 'Things that need your OK — change orders, sub bills, time — wait in 📋 Approvals and on your To-Do. Nothing is paid or sent to the customer until it is approved.' },
  { icon: '💬', title: 'Messages', body: '💬 Messages holds the team chat and customer texts. Texts to a customer come from the GrayCo number, so the office sees the whole conversation.' },
  { icon: '📱', title: 'The phone app', body: 'On your phone open the CRM in Safari / Chrome and Add to Home Screen. Same sign-in, same data: leads, your schedule, the job page, photos — all in your pocket.' }
];
function pmTour(){
  var idx = 0, old = D.getElementById('gc-tour-bg'); if (old) old.remove();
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
W._gcPmTour = pmTour; W._gcPmTourSteps = function(){ return PMSTEPS.map(function(x){ return x.title; }); };
(function wrapTour(){
  var o = W.gcGuidedTour; if (o && o.__pmjan) return;
  var w = function(){ if (tourKind() === 'pm') return pmTour(); if (typeof o === 'function') return o.apply(this, arguments); };
  w.__pmjan = true; W.gcGuidedTour = w;
})();
function welcome(force){
  var tk = tourKind(), u = meRec(); if (!tk || !u) return false;
  var key = 'gc_pmj_welcomed:' + low(u.email || u.name);
  if (!force) { var seen = ''; try { seen = s(localStorage.getItem(key)); } catch (e) {} if (seen || WEL0 === '1') return false; }
  try { localStorage.setItem(key, nowIso()); localStorage.setItem('gc_help_welcomed', '1'); } catch (e) {}
  var old = D.getElementById('_gcHelpWelcome'); if (old) old.remove();
  var first = s(u.name).trim().split(/\s+/)[0], phone = (W.innerWidth || 1024) < 700;
  var t = D.createElement('div'); t.id = '_gcHelpWelcome'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Welcome');
  t.style.cssText = 'position:fixed;z-index:2147482900;background:#fff;color:' + INK + ';font-family:Inter,-apple-system,Arial,sans-serif;box-shadow:0 16px 50px rgba(0,0,0,.3);box-sizing:border-box;border-top:5px solid ' + GREEN + ';'
    + (phone ? 'left:0;right:0;bottom:0;border-radius:16px 16px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto' : 'right:24px;bottom:24px;width:380px;max-width:calc(100vw - 32px);border-radius:14px;padding:18px');
  var pm = tk === 'pm';
  var rows = pm ? [['☀️', 'My day', 'your schedule and To-Do on ▣ Dashboard'], ['◈', 'Leads', 'call, text and set the appointment'], ['📐', 'Estimates', 'price it on the lead'], ['🚀', 'Launch Job', 'when it is won'], ['📋', 'Approvals', 'and 💬 Messages']]
    : [['▣', 'Dashboard', 'what needs you today'], ['📋', 'Approvals', 'waiting on the office'], ['💬', 'Messages', 'the team and customers']];
  t.innerHTML = '<div style="font:800 17px Inter,Arial,sans-serif;margin:0 0 4px">👋 Welcome' + (first ? ', ' + first.replace(/[<>&"]/g, '') : '') + '!</div>'
    + '<div style="font-size:14px;color:' + SUB + ';line-height:1.45;margin:0 0 10px">Here is where your work lives. The tour takes about a minute.</div>'
    + '<div style="display:grid;gap:6px;margin:0 0 14px">' + rows.map(function(r){ return '<div style="display:flex;gap:8px;align-items:baseline;font-size:14px"><span aria-hidden="true" style="width:22px;text-align:center">' + r[0] + '</span><span><b>' + r[1] + '</b> <span style="color:' + SUB + '">— ' + r[2] + '</span></span></div>'; }).join('') + '</div>'
    + '<div style="display:flex;gap:8px"><button type="button" id="_hwTour" style="flex:1;padding:12px;border-radius:10px;border:0;background:' + GREEN + ';color:#fff;font:800 14px Inter,Arial,sans-serif;cursor:pointer">▶ Take the tour</button>'
    + '<button type="button" id="_hwDismiss" style="padding:12px 16px;border-radius:10px;border:1px solid #d1d5db;background:#fff;color:' + INK + ';font:700 14px Inter,Arial,sans-serif;cursor:pointer">Later</button></div>';
  D.body.appendChild(t);
  var lift0 = function(){ if (phone || !t.parentNode) return; try {   /* sit above a full-width bar fixed at the bottom (the Connect Google bar …), never under it (again once, 2.5 s in: such a bar can come later) */
    var lift = 0, vw = W.innerWidth || 1024, vh = W.innerHeight || 800;
    Array.prototype.forEach.call(D.body.children, function(el){ if (el === t) return; var cs = getComputedStyle(el); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
      var r = el.getBoundingClientRect(); if (r.width > vw * 0.5 && r.height > 0 && r.height < vh * 0.4 && Math.abs(r.bottom - vh) < 4) lift = Math.max(lift, r.height); });
    t.style.bottom = Math.round((lift ? lift + 16 : 24)) + 'px';
  } catch (e) {} };
  lift0(); setTimeout(lift0, 2500);
  t.querySelector('#_hwTour').onclick = function(){ t.remove(); W.gcGuidedTour(); };
  t.querySelector('#_hwDismiss').onclick = function(){ t.remove(); };
  return true;
}
W._gcPmWelcome = function(){ return welcome(true); };
(function waitWelcome(n){   /* local only: waits for the sign-in and the team list, then once */
  var ok = false; try { ok = !!(D.body && meRec() && (D.querySelector('#root main') || n >= 8)); } catch (e) {}   /* the phone app has no #root main: signed in + the team list, a few seconds in */
  if (ok) { try { welcome(false); } catch (e) {} return; }
  if (n < 60) setTimeout(function(){ waitWelcome(n + 1); }, 1000);
})(0);

/* ══ 📅 Set appointment on the desktop lead window (the same code as the PM's lead page: _gcSendPm.appt → the schedule + the lead) ══ */
function ymdAdd(d){ var x = new Date(Date.now() + d * 864e5); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
W._gcPmjanApptBtn = function(l){
  if (!l || !l.id || !(W._gcSendPm && W._gcSendPm.appt)) return '';
  if (/^(won|lost)$/i.test(s(l.stage)) || s(l.convertedTo || l.projectId)) return '';
  return '<button type="button" class="b" data-gc-pmappt="' + s(l.id).replace(/[^A-Za-z0-9_.:-]/g, '') + '">📅 Set appointment</button>';
};
function apptAsk(id){
  var box = D.createElement('div'), fs = 'display:block;width:100%;box-sizing:border-box;margin:4px 0 10px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font:15px Inter,Arial,sans-serif';
  box.innerHTML = '<label style="font-size:13px;font-weight:700">Day<input type="date" data-pa="date" style="' + fs + '" value="' + ymdAdd(1) + '"></label>'
    + '<label style="font-size:13px;font-weight:700">Time<input type="time" data-pa="time" style="' + fs + '" value="10:00"></label>'
    + '<label style="font-size:13px;font-weight:700">What<select data-pa="kind" style="' + fs + '"><option value="estimate">💲 Estimate</option><option value="site visit">🏠 Site visit</option></select></label>'
    + '<label style="font-size:13px;font-weight:700">Note (optional)<input type="text" data-pa="notes" style="' + fs + '" placeholder="Gate code, what to look at…"></label>';
  var v = function(k){ var e = box.querySelector('[data-pa="' + k + '"]'); return e ? s(e.value) : ''; };
  return sheet({ title: '📅 Set appointment', text: 'It goes on your schedule with the lead\'s address, and on the lead.', body: box, choices: [{ label: 'Save the appointment', value: 'save', primary: true }] }).then(function(r){
    if (r !== 'save') return null;
    return W._gcSendPm.appt(id, { date: v('date'), time: v('time'), kind: v('kind'), notes: v('notes') }).then(function(j){
      try { if (W.GC && W.GC.toast) W.GC.toast(j && j.appt ? '📅 Appointment saved — it is on your schedule' : s(j && j.error) || 'Could not save — try again', j && j.appt ? '' : 'warn'); } catch (e) {}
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
function learn(key, value){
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
      rows.forEach(function(r){
        if (!r || typeof r !== 'object' || !r.key || !('value' in r) || NOSKIP.test(s(r.key))) { send.push(r); hs.push(null); return; }
        var h = ''; try { h = hashOf(r.value); } catch (e) { h = ''; }
        if (h && KNOWN[s(r.key)] === h) { UH.skipped++; try { UH.bytesSaved += JSON.stringify(r.value).length; } catch (e) {} return; }
        send.push(r); hs.push(h);
      });
      if (!send.length) return Promise.resolve(new Response(null, { status: 201, statusText: 'Created' }));   /* nothing new: the cloud already has it */
      var init2 = send.length === rows.length ? init : Object.assign({}, init, { body: JSON.stringify(Array.isArray(body) ? send : send[0]) });
      UH.sent += send.length;
      return below.call(self, input, init2).then(function(res){
        /* learned only from the database's own answer (a page-made "ok" — a held or blocked upload — teaches nothing); documents are learned from reads only */
        try { if (res && res.ok && res.type !== 'default') send.forEach(function(r, i){ if (hs[i] && r && r.key) KNOWN[s(r.key)] = hs[i]; }); else send.forEach(function(r){ if (r && r.key) delete KNOWN[s(r.key)]; }); } catch (e) {}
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
var NM = { jobs: 0, leads: 0 };
W._gcNoteMergeStats = function(){ return Object.assign({}, NM); };
(function wrapFieldMerge(){
  var f = W._gcxFieldMerge;
  var w = function(key, out, a, b){
    if (typeof f === 'function') { try { out = f.apply(this, arguments); } catch (e) {} }
    try { if (key === 'projects') out = fillJobs(out, a, b); else if (key === 'leads') out = fillLeads(out, a, b); } catch (e) {}
    return out;
  };
  w.__pmjan = true; W._gcxFieldMerge = w;
})();

})();
