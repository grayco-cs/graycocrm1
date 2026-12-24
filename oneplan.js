/* ============================================================================
   GrayCo — ONE SET OF PLANS (patch ONEPLAN, owner 12/23: "I enter info one time and it's everywhere").   /oneplan.js
   Loaded at the end of index.html (tools/patch_ONEPLAN.py). The rules are on the server (netlify/functions/_lib/oneplan.js, bid-hub op
   "planset"); this file only shows the list and says when files changed here.
     · project → Files & Docs → Documents → Plans/Drawings, project → Plans & Bidding, and the lead's 📐 Plans & files show the SAME set:
       the bid job's files, the lead's, the project's and what is inside a ZIP — by folder, each once, opened from the one stored file;
     · a chip says "On the bid portal" or "Staff only"; one tap "Put on the bid portal" for a file the rules were not sure of (or that was
       taken off); "Hide here" / "Put back" for this project or lead only. Nothing is ever deleted here.
   It asks the server when one of those places is drawn and its files changed, or five minutes passed — never on a timer.
   Console: _gcOnePlan.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcOnePlan) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function allDocs(){ var a = W._gcProjectDocs; return Array.isArray(a) && a.length ? a : crm().projectDocs; }   /* the page's own list is the current one */
function warn(e){ try { console.warn('[GC ONEPLAN]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (typeof W.showToast === 'function') W.showToast(m, bad ? 'error' : undefined); } catch (e) {} }
function role(){ try { return W._gcRP && W._gcRP.role ? low(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function outsider(){ return /^(sub|subcontractor|customer|client|vendor)/.test(role()); }
function crew(m){ return !!m && m.may === false; }   /* reads the plans; what goes to subs is decided by the office, an estimator, a PM (the server says) */
function api(path, body){ var F = W._gcSys && W._gcSys.fn; return typeof F === 'function' ? F(path, body) : Promise.reject(new Error('Sign in first.')); }
var REF = /^sb:crm-files\/([0-9a-f]{64})/i, FIELDS = ['id', 'name', 'fileName', 'type', 'size', 'cat', 'category', 'kind', 'label', 'folder', 'fromZip', 'deleted', 'archived', 'internal', 'vis', 'subId', 'subInvId', 'invId', 'estimateId', 'editOf', 'unsorted', 'hash', 'fromLead'];
var MEM = {}, ASKED = 0;

/* whose plans: a project (with its lead) or a lead (with its project) */
function ofProject(j){ var pid = s(j && (j.id || j)), p = arr(crm().projects).filter(function(x){ return s(x.id) === pid; })[0] || {}, l = arr(crm().leads).filter(function(x){ return !x.deleted && (s(x.pid) === pid || (s(p.leadId) && s(x.id) === s(p.leadId))); })[0]; return pid ? { at: 'p', pid: pid, leadId: s(l && l.id) || s(p.leadId), l: l } : null; }
function ofLead(x){ var id = s(x && (x.id || x)), l = arr(crm().leads).filter(function(y){ return s(y.id) === id; })[0] || (x && x.id ? x : null); return id ? { at: 'l', leadId: id, pid: s(l && l.pid), l: l } : null; }
function keyOf(c){ return c.pid ? 'p:' + c.pid : 'l:' + c.leadId; }
function slim(d, at){
  var ref = REF.test(s(d.ref)) ? s(d.ref) : typeof d.data === 'string' && REF.test(d.data.slice(0, 90)) ? s(d.data) : '';
  var o = { at: at, ref: ref }; FIELDS.forEach(function(k){ if (d[k] !== undefined && d[k] !== '' && d[k] !== null) o[k] = typeof d[k] === 'string' ? d[k].slice(0, 300) : d[k]; });
  o.day = s(d.createdAt || d.addedAt || d.at || d.uploaded || d.date || d.uploadedAt).slice(0, 40);
  if (!ref) o.wait = typeof d.data === 'string' && /^data:/.test(d.data.slice(0, 5));   /* still on this computer: goes up first */
  return o;
}
var LAST = { list: null, by: null };
function docsOf(c){
  var all = allDocs(); if (LAST.list !== all) { LAST = { list: all, by: {} }; arr(all).forEach(function(d){ var k = s(d.pid); if (k) (LAST.by[k] = LAST.by[k] || []).push(d); }); }
  return (c.pid ? LAST.by[c.pid] || [] : []).map(function(d){ return slim(d, 'p'); }).concat(arr(c.l && c.l.docs).concat(arr(c.l && c.l.files)).map(function(d){ return slim(d, 'l'); }));
}
function sigOf(docs){ return docs.map(function(d){ return (d.ref || (d.wait ? 'w' : '')) + '~' + s(d.name) + '~' + s(d.cat || d.kind) + (d.deleted ? 'x' : ''); }).join('|'); }

/* ask the server (one call at a time per job; it answers in turns when a big ZIP is still being unpacked) */
function run(c, extra){
  var k = keyOf(c), m = MEM[k] = MEM[k] || { files: [], jobs: [] };
  if (m.busy) { m.again = m.again || !extra; return m.busy.then(function(){ return extra ? run(c, extra) : m; }); }
  var docs = docsOf(c), wait = docs.some(function(d){ return d.wait && !d.deleted; });
  m.sig = sigOf(docs); m.at = Date.now(); m.err = ''; var turns = 0, pushed = 0;
  function turn(x){
    ASKED++; var body = Object.assign({ op: 'planset', pid: c.pid || '', leadId: c.leadId || '', inboxId: s(c.l && c.l.inboxId), loaded: arr(allDocs()).length > 0, docs: docs.filter(function(d){ return d.ref; }) }, x || {});
    return api('bid-hub', body).then(function(r){ m.files = arr(r.files); m.jobs = arr(r.jobs); m.live = r.live || 0; m.may = r.may; m.big = arr(r.big); m.at = Date.now(); pushed += r.pushed || 0;
      if (r.wait && !r.more && turns < 3) { turns++; return new Promise(function(z){ later(z, 2500); }).then(function(){ return turn(); }); }   /* a file still on its way up */
      if (r.more && turns++ < 8) { m.note = 'Unpacking the ZIP…'; paint(); return turn(); } m.note = ''; });
  }
  m.busy = (wait && typeof W._gcFilesUploadNow === 'function' ? Promise.resolve().then(function(){ return W._gcFilesUploadNow(); }).catch(function(){}).then(function(){ c = c.at === 'p' ? ofProject(c.pid) : ofLead(c.leadId); return refs(c); }).then(function(x){ docs = x; }) : Promise.resolve())
    .then(function(){ return turn(extra); })
    .catch(function(e){ m.err = s(e && e.message) || 'could not be read'; warn(e); })
    .then(function(){ m.busy = null; m.put = pushed; if (pushed) toast('📐 ' + pushed + ' plan file' + (pushed === 1 ? '' : 's') + ' also put on the bid portal'); paint(); if (m.again) { m.again = false; look(c); } return m; });
  paint(); return m.busy;
}
/* a small file is kept inside its record (no ref): its stored copy is made / found once, the record is not touched */
var SMALL = {};
function refs(c){
  var raw = (c.pid ? LAST.by && LAST.by[c.pid] || [] : []).concat(arr(c.l && c.l.docs), arr(c.l && c.l.files)), docs = docsOf(c);
  return docs.reduce(function(p, d, i){ return p.then(function(){
    var r = raw[i], k = r && s(r.id) + '|' + s(r.name) + '|' + (r.data || '').length; if (!d.wait || d.deleted || !r || typeof W._gcStoreFile !== 'function' || r.data.length > 70 * 1048576) return;
    if (SMALL[k]) { d.ref = SMALL[k]; return; } return Promise.resolve(W._gcStoreFile(r.data, { kind: 'doc', name: s(r.name) })).then(function(m){ if (m && REF.test(s(m.ref))) SMALL[k] = d.ref = s(m.ref); }, function(){});
  }); }, Promise.resolve()).then(function(){ return Object.keys(SMALL).length && typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : null; }).then(function(){ return docs; });
}
var SOON = {};
function look(c){   /* a place was drawn, or files were added */
  if (!c || outsider() || !(c.pid || c.leadId)) return; var k = keyOf(c); if (SOON[k]) return;
  SOON[k] = 1; later(function(){ SOON[k] = 0; var c2 = c.at === 'p' ? ofProject(c.pid) : ofLead(c.leadId), m = MEM[k]; if (!c2) return;   /* a moment later: the page's list has the new file by then */
    if (m && m.sig === sigOf(docsOf(c2)) && (m.busy || Date.now() - m.at < 300000)) return; run(c2); }, 900);
}

/* ── what is shown ── */
var CSS = '.gcop{font:13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;margin:2px 0 8px}.gcop .fo{font-weight:700;font-size:12px;color:#4b5563;margin:8px 0 2px}'
  + '.gcop .ro{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid #eef0f3}.gcop .nm{flex:1 1 180px;min-width:0;text-align:left;background:none;border:0;padding:4px 0;font:600 13px system-ui,sans-serif;color:#0b5563;text-decoration:underline;text-decoration-color:#cbd5e1;cursor:pointer;overflow-wrap:anywhere}'
  + '.gcop .ch{border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;white-space:nowrap}.gcop .on{background:#dcfce7;color:#166534}.gcop .st{background:#f3f4f6;color:#374151}'
  + '.gcop .bt{min-height:32px;border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:4px 10px;font:600 12px system-ui,sans-serif;color:#1f2937;cursor:pointer}.gcop .go{border-color:#0b5563;color:#0b5563}.gcop .no{color:#6b7280;font-size:12px;padding:4px 0}@media(max-width:760px){.gcop .bt{min-height:40px;font-size:13px}.gcop .nm{padding:8px 0;flex:1 1 100%}}';
function css(){ if (D.getElementById('gcop-css') || !D.head) return; var e = D.createElement('style'); e.id = 'gcop-css'; e.setAttribute('data-gc-keep', '1'); e.textContent = CSS; D.head.appendChild(e); }
function offHere(c, f){ return !!(f.off && f.off[c.at === 'p' ? 'p' : 'l']); }
/* the files this place does not list itself */
function extra(c){ var m = MEM[keyOf(c)]; return m ? m.files.filter(function(f){ return f.own[c.at] !== 'file' && !offHere(c, f); }) : []; }
function chips(c, m, f){
  var on = f.bid.length > 0;
  return (on ? '<span class="ch on">On the bid portal</span>' : m.live ? '<span class="ch st">Staff only</span>' : '')
    + (f.staffOnly ? '<span class="ch st">🔒 Staff only there</span>' : '')
    + (!on && m.live && f.ref && f.cls !== 'no' && !crew(m) ? '<button type="button" class="bt go" data-op="put" data-k="' + esc(f.key) + '">Put on the bid portal</button>' : '');
}
function rowHtml(c, m, f, own){
  return '<div class="ro" data-op-row="' + esc(f.name) + '"><button type="button" class="nm" data-op="open" data-k="' + esc(f.key) + '">📄 ' + esc(f.name) + '</button>' + chips(c, m, f) + (own || crew(m) ? '' : '<button type="button" class="bt" data-op="hide" data-k="' + esc(f.key) + '" title="Hides it here only. The file stays where it was added.">Hide here</button>') + (W._gcPlanMark && f.bid[0] && !crew(m) ? W._gcPlanMark.btn(f.bid[0].jobId, { name: f.name, fileRef: f.bid[0].fileRef, type: '' }, 'bt') : '') + '</div>';
}
function html(c){
  var m = MEM[keyOf(c)]; if (!m) return '<div class="no">Looking for plans…</div>';
  var ex = extra(c), hid = m.files.filter(function(f){ return offHere(c, f) && f.own[c.at] !== 'file'; }), mine = m.live ? m.files.filter(function(f){ return f.own[c.at] === 'file' && !f.bid.length; }) : [], by = {}, order = [], h = '';
  ex.forEach(function(f){ var k = f.folder || 'Plans'; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(f); });
  if (ex.length) h += '<div class="no">📐 The job\'s plans from ' + (c.at === 'p' ? 'the bid portal, the lead and ZIP files' : 'the bid portal, the job and ZIP files') + ' — added once, shown in each place.</div>';
  order.sort(function(a, b){ return low(a) < low(b) ? -1 : 1; }).forEach(function(k){ h += '<div class="fo">📁 ' + esc(k) + ' (' + by[k].length + ')</div>' + by[k].map(function(f){ return rowHtml(c, m, f); }).join(''); });
  if (mine.length) h += '<div class="fo">Not on the bid portal (' + mine.length + ')</div>' + mine.map(function(f){ return rowHtml(c, m, f, true); }).join('');
  arr(m.big).forEach(function(z, i){ h += '<div class="ro"><span style="flex:1 1 180px">🗜 ' + esc(z.name) + ' is a big ZIP.</span><button type="button" class="bt go" data-op="unzip" data-i="' + i + '">Unpack it</button></div>'; });
  if (hid.length) h += m.showHid ? '<div class="fo">Hidden here (' + hid.length + ')</div>' + hid.map(function(f){ return '<div class="ro"><span style="flex:1 1 180px;color:#6b7280">' + esc(f.name) + '</span><button type="button" class="bt" data-op="show" data-k="' + esc(f.key) + '">Put back</button></div>'; }).join('') : '<button type="button" class="bt" data-op="hidden">' + hid.length + ' hidden here · show</button>';
  if (m.note || m.busy && !m.files.length) h += '<div class="no">' + esc(m.note || 'Looking for plans…') + '</div>';
  if (m.err && !m.files.length) h += '<div class="no">The shared plans could not be read. <button type="button" class="bt" data-op="again">Try again</button></div>';
  return h;
}
function fill(el, c){
  css(); var h = html(c); if (el.__opHtml === h) return; el.__opHtml = h; if (!/(^| )gcop( |$)/.test(el.className)) el.className = (el.className + ' gcop').trim(); el.innerHTML = h;
  if (extra(c).length) { var box = el.parentElement; if (box) box.querySelectorAll('.note,.mini').forEach(function(x){ if (/^No plan(s| files on this job) yet\.$/.test(s(x.textContent))) x.style.display = 'none'; }); }
  el.onclick = function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-op]') : null; if (!b) return; ev.stopPropagation(); ev.preventDefault(); tap(c, b.getAttribute('data-op'), b); };
}
function ctxOf(el){ var p = el.getAttribute('data-op-p'), l = el.getAttribute('data-op-l'); return p ? ofProject(p) : l ? ofLead(l) : null; }
function paint(){ later(function(){ try { D.querySelectorAll('[data-op-box]').forEach(function(el){ var c = ctxOf(el); if (c) fill(el, c); }); counts(); } catch (e) { warn(e); } }, 0); }
/* the Plans/Drawings folder: its number is drawn by the job page before the list is read → corrected in place */
function counts(){
  D.querySelectorAll('[data-gcdc-folder="Plans/Drawings"]').forEach(function(f){ var j = W._gcOpenProject, c = j && ofProject(j), n = c ? extra(c).length : 0, b = f.querySelector('[data-op-n]'); if (!n) { if (b) b.remove(); return; }
    var t = '+ ' + n + ' shared'; if (b) { if (b.textContent !== t) b.textContent = t; return; } b = D.createElement('span'); b.setAttribute('data-op-n', '1'); b.textContent = t; b.style.cssText = 'background:#dcfce7;color:#166534;border-radius:8px;padding:1px 7px;font-size:10px;font-weight:700'; (f.firstElementChild || f).appendChild(b); });
}
/* a place in a page drawn as text: <div data-op-box> — filled right after it is on the page */
function slot(o){ var c = o.lead ? ofLead(o.lead) : ofProject(o.project); if (!c || outsider()) return ''; later(function(){ paint(); look(c); }, 30); return '<div class="gcop" data-op-box="1" ' + (o.lead ? 'data-op-l="' + esc(c.leadId) + '"' : 'data-op-p="' + esc(c.pid) + '"') + '></div>'; }

/* ── taps ── */
function fileOf(c, k){ var m = MEM[keyOf(c)]; return m && m.files.filter(function(f){ return f.key === k; })[0]; }
function open(f){
  if (f.ref && typeof W._gcOpenRef === 'function') { W._gcOpenRef(f.ref, f.name); return; }
  var b = f.bid[0]; if (!b) return; var w = null; try { w = W.open('', '_blank'); } catch (e) {}
  api('subportal', { action: 'file-url', jobId: b.jobId, fileRef: b.fileRef }).then(function(r){ var u = s(r && r.file && r.file.url); if (!u) throw new Error('No file'); if (w) { try { w.opener = null; } catch (e) {} w.location.href = u; } else W.location.assign(u); }).catch(function(e){ try { if (w) w.close(); } catch (x) {} toast('This plan could not be opened. ' + s(e && e.message), true); });
}
function tap(c, a, b){
  var m = MEM[keyOf(c)] || {}, f = fileOf(c, b.getAttribute('data-k'));
  if (a === 'again') { m.at = 0; run(c); return; }
  if (a === 'hidden') { m.showHid = true; paint(); return; }
  if (a === 'unzip') { unpackBig(c, arr(m.big)[+b.getAttribute('data-i')], b); return; }
  if (!f) return; if (a === 'open') { open(f); return; }
  b.disabled = true; b.textContent = a === 'put' ? 'Putting it on…' : '…';
  run(c, { 'do': a, key: f.key, name: f.name, at: a === 'put' && f.own[c.at] === '' ? (c.at === 'p' ? 'l' : 'p') : c.at }).then(function(m2){ if (m2.err) { toast(m2.err, true); b.disabled = false; } later(function(){ try { D.querySelectorAll('[data-op-box],[data-os-folder]').forEach(function(x){ x.__opHtml = null; }); } catch (e) {} paint(); }, 0); });
}
/* a ZIP too big for the server: unpacked on this computer, its files saved next to it */
function unpackBig(c, z, b){
  if (!z || !W.GCPlanSplit || typeof W._gcFileBlob !== 'function') { toast('This ZIP can\'t be unpacked on this computer.', true); return; }
  b.disabled = true; b.textContent = 'Unpacking…';
  Promise.resolve(W._gcFileBlob(z.ref)).then(function(bl){ return W.GCPlanSplit.unzip(new File([bl], z.name, { type: 'application/zip' }), function(t){ b.textContent = t; }); }).then(function(fs){ return keep(c, fs); })
    .then(function(n){ toast('📐 ' + n + ' file' + (n === 1 ? '' : 's') + ' unpacked'); }, function(e){ b.disabled = false; b.textContent = 'Unpack it'; toast('This ZIP could not be unpacked. ' + s(e && e.message), true); });
}
function keep(c, files){ var LI = W._gcLeadInbox || {}; return c.at === 'p' && LI.dropOnJob ? LI.dropOnJob(c.pid, files) : LI.dropOnLead ? LI.dropOnLead(c.leadId, files) : Promise.reject(new Error('Try again in a moment.')); }
/* the files of one drop on a lead / project: a ZIP over 45 MB (more than the server unpacks) is unpacked here first, folders kept */
function ready(files){
  var list = Array.prototype.slice.call(files || []), out = [];
  return list.reduce(function(p, f){ return p.then(function(){
    if (!/\.zip$/i.test(s(f && f.name)) || !(f.size > 45 * 1048576) || !W.GCPlanSplit) { out.push(f); return; }
    return W.GCPlanSplit.unzip(f, function(t){ toast(t); }).then(function(x){ out.push.apply(out, x); }, function(){ out.push(f); });
  }); }, Promise.resolve()).then(function(){ return out; });
}
function meta(f){ var o = {}; if (f && f.gcFolder) o.folder = f.gcFolder; if (f && f.gcZip) o.fromZip = f.gcZip; return o; }
/* the documents list + one more, unless the very same file is in that folder already */
function sha(blob){ if (!(W.crypto && W.crypto.subtle)) return typeof W._gcStoreFile === 'function' ? Promise.resolve(W._gcStoreFile(blob, { kind: 'doc' })).then(function(m){ return s(m && m.hash); }, function(){ return ''; }) : Promise.resolve(''); try { return blob.arrayBuffer().then(function(b){ return W.crypto.subtle.digest('SHA-256', b); }).then(function(d){ return Array.prototype.map.call(new Uint8Array(d), function(x){ return ('0' + x.toString(16)).slice(-2); }).join(''); }).catch(function(){ return ''; }); } catch (e) { return Promise.resolve(''); } }
function join(list, row, h){
  var hit = (list || []).some(function(d){ if (!d || d.deleted || s(d.pid) !== s(row.pid) || s(d.cat) !== s(row.cat)) return false; var m = REF.exec(s(d.ref)) || (typeof d.data === 'string' && REF.exec(d.data.slice(0, 90))); return h && ((m && low(m[1]) === h) || s(d.hash) === h) || (typeof d.data === 'string' && d.data.length > 200 && d.data === row.data); });
  return hit ? list : [].concat(list || [], [h ? Object.assign({ hash: h }, row) : row]);
}

/* Files & Docs → 📎 Upload Files: the picked files (name, data) that are not on the job yet — the very same bytes under the same name */
function newOnly(j, rows){
  var p = arr(crm().projects).filter(function(x){ return s(x.id) === s(j && j.id); })[0] || j || {}, have = arr(p.files), docs = arr(allDocs()).filter(function(d){ return s(d.pid) === s(p.id) && !d.deleted; }), out = [];
  function same(d, r, h){ if (low(d.name) !== low(r.name)) return false; var m = REF.exec(s(d.ref)) || (typeof d.data === 'string' && REF.exec(d.data.slice(0, 90))); return m ? !!h && low(m[1]) === h : typeof d.data === 'string' && d.data === r.data; }
  return rows.reduce(function(q, r){ return q.then(function(){ return typeof r.data === 'string' && /^data:/.test(r.data.slice(0, 5)) ? W.fetch(r.data).then(function(x){ return x.blob(); }).then(sha, function(){ return ''; }) : ''; }).then(function(h){
    if (have.some(function(d){ return same(d, r, h); }) && docs.some(function(d){ return same(d, r, h); })) return; out.push(r); }); }, Promise.resolve()).then(function(){ return out; }, function(){ return rows; });
}
function mountEl(el, pid){ var c = ofProject(pid); if (!c || outsider()) return; fill(el, c); look(c); }
/* the job page's Plans/Drawings folder (onesource.js draws the CRM's papers into the same place) */
function wrap(){
  var O = W._gcOneSrc; if (!O || O.__oneplan) return; O.__oneplan = 1; var cn = O.count, mt = O.mount;
  O.count = function(j, cat){ var n = cn(j, cat); try { if (!outsider() && (!cat || cat === 'Plans/Drawings')) { var c = ofProject(j); if (!cat) { look(c); paint(); } } } catch (e) { warn(e); } return n; };
  O.mount = function(el, j, cat){
    if (!el) return; if (cat !== 'Plans/Drawings' || outsider()) return mt(el, j, cat);
    var a = el.querySelector('[data-op-crm]'), b = el.querySelector('[data-op-box]');
    if (!a) { el.textContent = ''; a = D.createElement('div'); a.setAttribute('data-op-crm', '1'); b = D.createElement('div'); b.setAttribute('data-op-box', '1'); el.appendChild(a); el.appendChild(b); }
    mt(a, j, cat); var c = ofProject(j); if (!c) return; b.setAttribute('data-op-p', c.pid); fill(b, c); look(c);
  };
}
/* 📂 Manage of a bid job opened: its lead's / project's new plans first (→ how many were put on it) */
function forJob(j){ var c = j && (s(j.crmProjectId) ? ofProject(j.crmProjectId) : s(j.crmLeadId) ? ofLead(j.crmLeadId) : null); if (!c || outsider()) return Promise.resolve(0); var m = MEM[keyOf(c)]; if (m && !m.busy && !m.err && m.sig === sigOf(docsOf(c)) && Date.now() - m.at < 300000) return Promise.resolve(0); return run(c).then(function(x){ return x.put || 0; }); }
W._gcOnePlan = { slot: slot, forJob: forJob, fresh: function(o){ var c = o && o.lead ? ofLead(o.lead) : ofProject(o && o.project || o), m = c && MEM[keyOf(c)]; if (m) m.sig = ''; look(c); }, look: function(o){ look(o && o.lead ? ofLead(o.lead) : ofProject(o && o.project || o)); }, ready: ready, meta: meta, sha: sha, join: join, newOnly: newOnly, mountEl: mountEl, docs: docsOf, state: function(){ return { asked: ASKED, mem: MEM }; } };
wrap(); later(wrap, 1500);
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
