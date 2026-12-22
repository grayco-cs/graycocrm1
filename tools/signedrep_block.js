/* patch SIGNEDREP (owner 12/16): "When I send in documents that are now signed that replaces the ones that aren't in portals and our
   documents and deleted the ones that are not signed because there is a signed to take its place. Don't delete the unsigned documents that
   don't have a signed replacement." + (12/16) "So when I get signatures on documents in portal they always supersede non signed documents
   keep unsigned paperwork in portals and in system. Delete unsigned paperwork if returned a different way and doubled up the document but
   it has a signed twin keep that one".
   The rule is /signedrep-core.js (window.GCSignedRep); the portals hide a replaced paper through /docver-core.js.
   · Uploading files on a job (📎 Upload Files / a Docs folder's 📎 Upload / any file picker on the job page): a small card "✍ Signed
     copies?" lists each file with a "✍ This is the signed copy" box — ticked by itself when the name says signed / executed /
     countersigned. A ticked file replaces its ONE unsigned twin (archived: kept on the job, off the customer + sub portals, "Replaced by
     signed copy on <date>"); ↩ Restore on the card. Two or more candidates → "Which unsigned copy does this replace?" + None.
   · A paper signed in the portal (customer or sub) always supersedes the unsigned original — archived the same way.
   · The job's Files & Docs / Docs tab: "✍ Replaced by signed copies" (recent, with ↩ Restore) and the questions waiting.
   · Unsigned papers with no signed twin are never touched. Nothing is sent to anyone. Admins, the office and PMs (by role).
   No new timer: the 📦 import script's 3-second local watch calls tick() (local data only; a save only when something changed). */
(function(){
'use strict';
if (window.__GC_PATCH_SIGNEDREP__) return; window.__GC_PATCH_SIGNEDREP__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC signed copies]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function C(){ return W.GCSignedRep || null; }
/* patch SIGNEDREPDRAW: the card is drawn from its state, one way, every time — through Element.prototype's own setter, so no
   per-element hold (the typing guard) can freeze an old drawing on screen */
var IH = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
function draw(el, html){ if (IH && IH.set) IH.set.call(el, html); else el.innerHTML = html; }

/* ── who (by role: admins, the office, PMs / APMs) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function canUse(){
  if (!myEmail()) return false;
  var st = null; try { st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) {}
  var RX = /^(office|admin)|project manager|^pm$|^apm$|assistant\s*(pm|project)/i;
  if (st && st.admin && st.viewAs) return RX.test(s(st.viewAs));
  var r = role(), u = meU();
  if (r) return RX.test(r);
  if (realAdmin()) return true;
  return !!(u && (RX.test(s(u.role)) || low(u.payType) === 'owner'));
}

/* ── the job's documents (projectDocs) ── */
function docsLocal(){ return arr(crm().projectDocs || W._gcProjectDocs); }
/* what the boxes show: the list of the last run / action (saved), with any newer record the page has since */
function docsView(){
  var live = docsLocal(); if (!ST.docs) return live;
  var m = {}, out = []; ST.docs.forEach(function(d){ if (d && d.id) { m[d.id] = out.length; out.push(d); } });
  live.forEach(function(d){ if (!d || !d.id) return; if (m[d.id] == null) out.push(d); else if (s(d.updatedAt) > s(out[m[d.id]].updatedAt)) out[m[d.id]] = d; });
  return out;
}
function docsNow(){
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){
    var loc = docsLocal();
    if (!Array.isArray(all)) return loc;
    var have = {}; all.forEach(function(d){ if (d && d.id) have[d.id] = 1; });   /* a record the page has that the disk does not yet (just uploaded) */
    return all.concat(loc.filter(function(d){ return d && d.id && !have[d.id]; }));
  });
}
function personWrote(keys){ try { var fg = W.__gcFG; if (fg && fg.dirty) keys.forEach(function(k){ fg.dirty[k] = Date.now(); }); } catch (e) {} }
function save(next, ids){
  if (!Object.keys(ids || {}).length) return Promise.resolve(0);
  var disk = Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', next) : null).catch(function(){});
  return Promise.race([disk, new Promise(function(r){ setTimeout(r, 3000); })]).then(function(){   /* a slow disk never holds the next step up */
    var by = {}; next.forEach(function(d){ if (d && ids[d.id]) by[d.id] = d; });
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; var seen = {}; var out = prev.map(function(d){ if (d && by[d.id]) { seen[d.id] = 1; return by[d.id]; } return d; }); Object.keys(by).forEach(function(k){ if (!seen[k]) out.push(by[k]); }); return out; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    personWrote(['projectDocs']);
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
    return Object.keys(by).length;
  });
}
function reqsNow(){ return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('gc_sign_requests') : null).catch(function(){ return null; }).then(function(l){ return arr(l); }); }
function openPid(){ var j = W._gcOpenProject; return j && j.id != null ? String(j.id) : ''; }
function subtab(){ try { return sessionStorage.getItem('grayco_subtab') || ''; } catch (e) { return ''; } }

/* ── state ── */
var ST = { cardN: 0, jobN: 0, log: [], pend: [], ask: [], docs: null, queued: null, again: false, sig: '', last: null, cardSig: '', jobSig: '', runs: 0, saved: 0 };
function toast(m){ try { var t = D.createElement('div'); t.textContent = m; t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-sr-toast', ''); t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;color:#1f2937;border:1px solid #d6dbe3;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:10px 18px;border-radius:10px;z-index:100071;font:600 14px Inter,Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); setTimeout(function(){ t.remove(); }, 4200); } catch (e) {} }

/* a file picked on a job page: remember it (name, size, the ✍ box) until its record lands */
function onPick(ev){
  try {
    var inp = ev.target; if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file' || !inp.files || !inp.files.length) return;
    if (inp.closest && (inp.closest('#gczi-ov') || inp.closest('#gcsr-up') || inp.hasAttribute('data-bp-pick'))) return;   /* the 📦 import has its own versions step; a plan set is not a signed paper */
    var pid = openPid(); if (!pid || !canUse() || !C()) return;
    var known = {}; docsLocal().forEach(function(d){ if (d && d.id) known[d.id] = 1; });
    var files = [].slice.call(inp.files).filter(function(f){ return !/^image\//.test(s(f.type)); }).map(function(f){ return { name: s(f.name), size: +f.size || 0, tick: C().looksSigned(f.name), docId: '', blob: f }; });   /* patch OPENPDF: the picked file opens before it is saved */
    if (!files.length) return;
    ST.pend.push({ pid: pid, at: Date.now(), known: known, files: files }); note('picked ' + files.length + ' on ' + pid);
    ST.pend = ST.pend.slice(-6);
    paintCard(); setTimeout(function(){ tick(true); }, 1200);
  } catch (e) { warn(e); }
}

/* ── the run: pending uploads → their records; then the sweep (portal signatures, ticked / signed uploads) ── */
/* every read-change-save runs one at a time (two quick ticks of the box never overwrite each other) */
var Q = Promise.resolve();
function serial(fn){ var p = Q.then(fn, fn); Q = p.then(function(){}, function(){}); return p; }
function tick(force){
  if (!C() || D.hidden || !canUse()) { try { paintJob(); } catch (e) {} return Promise.resolve(null); }
  if (!force && sigNow() === ST.sig && !ST.queued) { paintJob(); paintCard(); return Promise.resolve(null); }
  if (ST.queued) { ST.again = true; return ST.queued; }
  ST.queued = serial(run).then(function(r){ ST.queued = null; if (ST.again) { ST.again = false; return tick(true); } return r; }, function(e){ ST.queued = null; warn(e); return null; });
  return ST.queued;
}
function run(){
  ST.runs++;
  var at = nowIso(), by = myName();
  return Promise.all([docsNow(), reqsNow()]).then(function(v){
    var list = v[0], reqs = v[1], ids = {}, SR = C();
    /* 1. a picked file whose record is here now: the ✍ box goes on the record */
    ST.pend.forEach(function(p){
      p.files.forEach(function(f){
        if (f.docId) {   /* the box is the person's word: put it back if an older copy of the record came over it */
          var cur = list.filter(function(x){ return x && x.id === f.docId; })[0], rr = null;
          if (cur && f.tick && cur.signedCopy !== true) rr = SR.mark(list, f.docId, { at: at, by: by });
          else if (cur && !f.tick && cur.signedCopy === true) rr = SR.unmark(list, f.docId, { at: at, by: by });
          if (rr) { list = rr.list; Object.assign(ids, rr.changed); }
          return;
        }
        var d = list.filter(function(x){ return x && !p.known[x.id] && String(x.pid || x.projectId) === p.pid && s(x.name) === f.name && x.deleted !== true; }).pop();
        if (!d) { if (Date.now() - p.at > 10 * 60e3) f.lost = true; return; }
        f.docId = d.id;
        var r = f.tick ? SR.mark(list, d.id, { at: at, by: by }) : (SR.isSigned(d) && !/^portal-signature/.test(s(d.source)) ? SR.unmark(list, d.id, { at: at, by: by }) : null);
        if (r) { list = r.list; Object.assign(ids, r.changed); }
      });
    });
    /* 2. every signed copy not handled yet */
    var sw = SR.sweep(list, { reqs: reqs, at: at, by: by });
    list = sw.list; Object.assign(ids, sw.changed);
    ST.ask = sw.ask; ST.last = { at: at, replaced: sw.replaced.map(function(x){ return { signed: x.signed.id, targets: x.targets.map(function(t){ return t.id; }), linked: !!x.linked }; }), ask: sw.ask.length };
    var mine = {}; ST.pend.forEach(function(p){ p.files.forEach(function(f){ if (f.docId) mine[f.docId] = 1; }); });
    sw.replaced.forEach(function(x){ if (!mine[x.signed.id] && String(x.signed.pid) === openPid()) toast('✍ Signed copy in — the unsigned “' + s(x.targets[0].name) + '” is archived (off the portals). ↩ Restore is on the job’s documents.'); });
    ST.docs = list; paintCard(); paintJob();
    return save(list, ids).then(function(n){ ST.saved += n || 0; if (n && W._gcEstSigned) W._gcEstSigned.sync(); });   /* patch ESTSIGNED: the estimate that copy signs */
  }).then(function(){ ST.sig = sigNow(); paintCard(); paintJob(); return ST.last; });
}
function sigNow(){ var loc = docsLocal(), mx = ''; loc.forEach(function(d){ var u = s(d.updatedAt || d.savedAt || d.uploadedAt); if (u > mx) mx = u; }); return loc.length + '|' + mx + '|' + ST.pend.map(function(p){ return p.files.map(function(f){ return f.docId + ':' + f.tick; }).join(','); }).join(';'); }

/* ── actions (no confirm: every one can be undone) ── */
function act(fn){
  if (!C() || !canUse()) return Promise.resolve(0);
  return serial(function(){ return docsNow().then(function(list){ var r = fn(list, { at: nowIso(), by: myName() }); ST.docs = r.list; return save(r.list, r.changed); }); }).then(function(n){ ST.sig = ''; return tick(true).then(function(){ return n; }); });
}
function restore(id){ return act(function(list, o){ return C().restore(list, id, o); }).then(function(n){ if (n) toast('↩ Restored — the unsigned copy is a current paper again (back on the portal if it was shared).'); return n; }); }
function pick(sgId, choice){ return act(function(list, o){ return C().pick(list, sgId, choice, o); }); }
function note(t){ ST.log.push(new Date().toISOString().slice(11, 19) + ' ' + t); ST.log = ST.log.slice(-30); }
function setTick(fi, on){
  var f = fileAt(fi); note('box ' + fi + ' ' + (on ? 'on' : 'off') + (f ? '' : ' (gone)')); if (!f) return Promise.resolve(0);
  f.tick = !!on; ST.cardSig = ''; paintCard();
  if (!f.docId) return Promise.resolve(0);
  return act(function(list, o){ return on ? C().mark(list, f.docId, o) : C().unmark(list, f.docId, o); });
}
function fileAt(fi){ var p = fi.split(':'), q = ST.pend[+p[0]]; return q ? q.files[+p[1]] : null; }

/* ── the card after a pick ── */
function css(){
  if (D.getElementById('gcsr-css')) return;
  var cs = D.createElement('style'); cs.id = 'gcsr-css';
  cs.textContent = '#gcsr-up{position:fixed;right:16px;bottom:16px;z-index:100060;width:380px;max-width:calc(100vw - 32px);max-height:70vh;overflow:auto;background:#fff;color:#1f2937;border:1px solid #d6dbe3;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.18);font:13.5px Inter,Arial,sans-serif;padding:10px 12px;box-sizing:border-box}' +
    '#gcsr-up .h{display:flex;align-items:center;gap:8px;font-weight:800;margin-bottom:4px}#gcsr-up .h span{flex:1}#gcsr-up .x{border:1px solid #cbd5e1;background:#fff;border-radius:8px;min-width:36px;min-height:36px;cursor:pointer;font-size:16px;color:#334155}' +
    '#gcsr-up .f,#gcsr-job .f{border-top:1px solid #e2e8f0;padding:8px 0}#gcsr-up .n,#gcsr-job .n{font-weight:700;overflow-wrap:anywhere}#gcsr-up label{display:flex;gap:8px;align-items:center;min-height:36px;cursor:pointer;font-weight:600}#gcsr-up input[type=checkbox]{width:20px;height:20px;min-width:20px;min-height:0;flex:0 0 20px;margin:0;padding:0;-webkit-appearance:checkbox;appearance:auto;accent-color:#15803d}' +
    '.gcsr-st{display:block;color:#64748b;font-size:12.5px;margin-top:2px;overflow-wrap:anywhere}.gcsr-st.ok{color:#166534}.gcsr-st.q{color:#92400e}' +
    '.gcsr-b{border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:6px 10px;min-height:36px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;margin:4px 6px 0 0;max-width:100%;text-align:left;overflow-wrap:anywhere}.gcsr-b.g{background:#dcfce7;border-color:#86efac;color:#166534}' +
    '.gcsr-o{display:inline-block;margin:4px 8px 0 0;font:700 13px Inter,Arial,sans-serif;vertical-align:middle}' +
    '.gcsr-q{background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;margin-top:6px}.gcsr-q b{display:block;margin-bottom:2px}' +
    '#gcsr-job{margin:0 0 10px;font:13px Inter,Arial,sans-serif;color:#1f2937;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px}#gcsr-job .t{font-weight:800}#gcsr-job .mut{color:#64748b}';
  D.head.appendChild(cs);
}
/* patch OPENPDF (owner 12/17: "be able to click open those signed copies"): every file name here opens (window.GCOpen — the job file path) */
function nl(rec, name, cls){ var G = W.GCOpen; return G && rec ? G.link(rec, name, cls) : esc(name); }
function byIdMap(){ var m = {}; docsView().forEach(function(d){ if (d && d.id) m[d.id] = d; }); return m; }
function replacedOf(sgId){ return docsView().filter(function(d){ return d && d.docArchived === true && d.deleted !== true && s(d.signedReplacedBy) === s(sgId); }); }
function askOf(sgId){ return ST.ask.filter(function(a){ return s(a.signed.id) === s(sgId); })[0] || null; }
function choicesHtml(sg, a){
  var h = '<div class="gcsr-q" data-sr-ask="' + esc(sg.id) + '"><b>Which unsigned copy does this replace?</b><span class="mut">“' + nl(sg, sg.name) + '” — more than one unsigned copy looks the same.</span><div>';
  a.choices.forEach(function(d){ var dt = C().fmt(C().postedAt(d)); h += '<button type="button" class="gcsr-b" data-sr-pick="' + esc(sg.id) + '" data-sr-to="' + esc(d.id) + '">' + esc(d.name) + (dt ? ' · ' + esc(dt) : '') + '</button>' + nl(d, '📄 Open', 'gcsr-o'); });
  return h + '<button type="button" class="gcsr-b" data-sr-pick="' + esc(sg.id) + '" data-sr-to="none">None — keep them all</button></div></div>';
}
function repHtml(sg, L){ return L.map(function(d){ return '<span class="gcsr-st ok" data-sr-rep="' + esc(d.id) + '">✅ Replaced the unsigned “' + nl(d, d.name) + '” — archived (kept on the job, off the customer and sub portals) <button type="button" class="gcsr-b" data-sr-restore="' + esc(d.id) + '">↩ Restore</button></span>'; }).join(''); }
function paintCard(){
  try {
    var host = D.getElementById('gcsr-up');
    if (!ST.pend.length || !canUse()) { if (host) host.remove(); return; }
    var by = byIdMap(), h = '<div class="h"><span>✍ Signed copies?</span><button type="button" class="x" data-sr-close aria-label="Close">×</button></div><div class="gcsr-st">Tick each file that is the signed copy — it replaces its unsigned twin on this job and on the portals. Unsigned papers with no signed copy stay.</div>';
    ST.pend.forEach(function(p, pi){
      p.files.forEach(function(f, fi){
        var k = pi + ':' + fi, d = f.docId ? by[f.docId] : null, st = '';
        if (!f.docId) st = f.lost ? '<span class="gcsr-st">The file was not saved on this job.</span>' : '<span class="gcsr-st">Saving…</span>';
        else if (!f.tick) st = '<span class="gcsr-st">Not the signed copy — nothing replaced.</span>';
        else {
          var L = replacedOf(f.docId), a = askOf(f.docId);
          st = L.length ? repHtml(d, L) : a && d ? choicesHtml(d, a) : '<span class="gcsr-st">No unsigned copy to replace — added as the signed copy.</span>';
        }
        h += '<div class="f" data-sr-file="' + k + '"><div class="n">' + nl(d || (f.blob ? { name: f.name, blob: f.blob } : null), f.name) + '</div><label><input type="checkbox" data-sr-tick="' + k + '"' + (f.tick ? ' checked' : '') + (f.lost ? ' disabled' : '') + '> ✍ This is the signed copy</label>' + st + '</div>';
      });
    });
    if (h === ST.cardSig && host && host.querySelector('[data-sr-n="' + ST.cardN + '"]')) return;   /* drawn and still as drawn */
    ST.cardSig = h; css();
    if (!host) {
      host = D.createElement('div'); host.id = 'gcsr-up'; host.setAttribute('data-gc-keep', '1'); host.setAttribute('role', 'region');   /* not a dialog: it never blocks the page (and the page's dialog helpers leave it alone) */ host.setAttribute('aria-label', 'Signed copies'); host.setAttribute('data-gc-selfdraw', '1');
      host.addEventListener('click', click); host.addEventListener('change', function(e){ var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-sr-tick')) setTick(t.getAttribute('data-sr-tick'), t.checked); });
      D.body.appendChild(host);
    }
    ST.cardN++; draw(host, '<i hidden data-sr-n="' + ST.cardN + '"></i>' + h);
  } catch (e) { warn(e); }
}
function click(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b;
  if (t.closest('[data-sr-close]')) { ST.pend = []; ST.cardSig = ''; paintCard(); return; }
  if ((b = t.closest('[data-sr-restore]'))) { b.disabled = true; restore(b.getAttribute('data-sr-restore')); return; }
  if ((b = t.closest('[data-sr-pick]'))) { b.disabled = true; pick(b.getAttribute('data-sr-pick'), b.getAttribute('data-sr-to')); return; }
}

/* ── the job's Files & Docs / Docs tab: recent replacements + the questions waiting ── */
function paintJob(){
  try {
    var host = D.getElementById('gcsr-job'), pid = openPid(), tab = subtab();
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^(Files & Docs|Docs) \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    if (!st || !pid || (tab !== 'projfiles' && tab !== 'docs') || D.hidden || !canUse() || !C()) { if (host) host.remove(); return; }
    var weekAgo = new Date(Date.now() - 14 * 864e5).toISOString(), by = byIdMap();
    var rep = docsView().filter(function(d){ return d && String(d.pid || d.projectId) === pid && d.docArchived === true && d.deleted !== true && s(d.signedReplacedBy) && s(d.signedReplacedAt || d.archivedAt) >= weekAgo; });
    var ask = ST.ask.filter(function(a){ return String(a.signed.pid || a.signed.projectId) === pid; });
    if (!rep.length && !ask.length) { if (host) host.remove(); return; }
    var h = '<div class="t">✍ Signed copies</div>';
    ask.forEach(function(a){ h += choicesHtml(a.signed, a); });
    if (rep.length) h += '<div class="mut">Replaced by signed copies (last 14 days) — the unsigned copies are archived: kept on the job (🗄 Show archived), off the customer and sub portals, never deleted.</div>';
    rep.forEach(function(d){ var sg = by[s(d.signedReplacedBy)]; h += '<div class="f" data-sr-jrep="' + esc(d.id) + '"><div class="n">' + nl(d, d.name) + '</div><span class="gcsr-st ok">' + esc(C().line(d)) + (sg ? ' — “' + nl(sg, sg.name) + '”' : '') + '</span><button type="button" class="gcsr-b" data-sr-restore="' + esc(d.id) + '">↩ Restore</button></div>'; });
    if (host && h === ST.jobSig && host.parentElement && host.querySelector('[data-sr-n="j' + ST.jobN + '"]')) return;
    ST.jobSig = h; css();
    if (!host) { host = D.createElement('div'); host.id = 'gcsr-job'; host.setAttribute('data-gc-keep', '1'); host.setAttribute('data-gc-selfdraw', '1'); host.addEventListener('click', click); }
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    ST.jobN++; draw(host, '<i hidden data-sr-n="j' + ST.jobN + '"></i>' + h);
  } catch (e) { warn(e); }
}

D.addEventListener('change', onPick, true);
W._gcSignedRep = { tick: tick, restore: restore, pick: pick, setTick: setTick, paint: function(){ paintCard(); paintJob(); },
  state: function(){ return { pend: ST.pend.map(function(p){ return { pid: p.pid, files: p.files.map(function(f){ return { name: f.name, tick: f.tick, docId: f.docId, lost: !!f.lost }; }) }; }), ask: ST.ask.map(function(a){ return { signed: a.signed.id, choices: a.choices.map(function(d){ return d.id; }) }; }), last: ST.last, runs: ST.runs, saved: ST.saved, canUse: canUse(), log: ST.log.slice() }; } };
try { console.log('[GC] ✍ signed copies replace their unsigned twins (patch SIGNEDREP) — _gcSignedRep'); } catch (e) {}
})();
