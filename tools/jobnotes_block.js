/* patch TEXTJOB (owner 12/23: "it should flow into the CRM so when we make the estimate in the job we can also see the notes we made and
   descriptions"): 📝 Notes on this job — read only, on the estimate (the simple builder on a computer and a phone, and the full builder):
   the job's own notes (texted notes, links and who / when included), its description, the lead's notes, and its texted-in photos.
   Staff only; nothing here goes on the proposal. It draws what the CRM already has; opening a job's estimate asks GrayCo Photos once for
   photos that are newer than this computer's list (the list is not read while the photos page is closed). No timers. */
(function(W){
'use strict';
if (W._gcJobNotes) return;
var D = W.document, SHUT = false;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function link(v){ return s(v).split(/(https?:\/\/[^\s<>"']+)/g).map(function(x, i){ if (i % 2 === 0) return esc(x); var tail = (/[.,;:!?)\]]+$/.exec(x) || [''])[0], u = tail ? x.slice(0, -tail.length) : x; return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(u) + '</a>' + esc(tail); }).join(' '); }
function crm(k){ return arr(W._crm && W._crm[k]); }
function find(k, id){ id = s(id); return id ? crm(k).filter(function(x){ return x && s(x.id) === id; })[0] || null : null; }
/* { lines: [text], photos: [{ ref, name }] } for a job and / or its lead; the same words once */
function of(pid, leadId){
  var p = find('projects', pid) || (W._gcCurrentJob && s(W._gcCurrentJob.id) === s(pid) && s(pid) ? W._gcCurrentJob : null), l = find('leads', leadId || (p && (p.leadId || p.fromLeadId))), have = {}, all = '', lines = [];
  var key = function(x){ return s(x).toLowerCase().replace(/^\[[^\]]*\]\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
  var add = function(v, tag){ s(typeof v === 'string' ? v : arr(v).map(function(n){ return typeof n === 'string' ? n : s(n && (n.text || n.note)); }).join('\n')).split(/\r?\n+/).forEach(function(x){ var k = key(x); if (!k || have[k] || (k.length > 12 && all.indexOf(k) >= 0)) return; have[k] = 1; all += ' ' + k + ' |'; lines.push((tag ? tag + ' ' : '') + s(x)); }); };
  var said = function(v){ return arr(v).filter(function(u){ return u && !u.id && !u.plan && s(u.text); }); };   /* patch JOBNOTESTAB: what people posted on the job (an automation's line has an id) */
  if (p) { add(p.notes); add(said(p.updates)); add(p.customerNotes); add(p.scope || p.description, 'Description:'); }
  if (l) { add(l.notes); add(arr(l.activity).filter(function(x){ return x && s(x.type) === 'note'; })); add(l.scope, 'Description:'); }
  var ph = [], seen = {}, put = function(ref, name){ ref = s(ref); if (ref && !seen[ref]) { seen[ref] = 1; ph.push({ ref: ref, name: s(name) || 'Photo' }); } };
  try { if (p && W._gcPhotos && typeof W._gcPhotos.records === 'function') arr(W._gcPhotos.records()).forEach(function(r){ if (r && !r.deleted && s(r.source) === 'text' && s(r.jobId) === s(p.id)) put(r.ref, r.fileName || r.note); }); } catch (e) {}
  if (l) arr(l.docs).forEach(function(d){ if (d && d.via === 'text') put(d.ref, d.name); });
  return { lines: lines, photos: ph };
}
function css(){
  if (D.getElementById('gc-jn-css')) return; var st = D.createElement('style'); st.id = 'gc-jn-css';
  st.textContent = '.gcjn{border:1px solid #e5e7eb;border-radius:12px;background:#fffbeb;color:#1f2937;margin:12px 0;font:14px/1.45 Inter,-apple-system,Arial,sans-serif}.desk .pa .gcjn{margin:0}.gcjn>summary{min-height:44px;display:flex;align-items:center;gap:8px;padding:8px 12px;font-weight:700;cursor:pointer;list-style:none}.gcjn>summary::-webkit-details-marker{display:none}.gcjn>summary::after{content:"▾";margin-left:auto;color:#92400e}.gcjn:not([open])>summary::after{content:"▸"}' +
    '.gcjn .bd{padding:0 12px 12px;max-height:220px;overflow-y:auto;overflow-wrap:anywhere}.gcjn p{margin:0 0 6px}.gcjn a{color:#92400e;font-weight:600}.gcjn .ph{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.gcjn .ph button{min-height:44px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#1f2937;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;max-width:100%}' +
    /* the full builder resets every padding / margin inside it */
    '#gc-est-wrap .gcjn>summary{padding:8px 12px!important}#gc-est-wrap .gcjn .bd{padding:0 12px 12px!important}#gc-est-wrap .gcjn p{margin:0 0 6px!important}#gc-est-wrap .gcjn .ph button{padding:6px 12px!important}';
  D.head.appendChild(st);
}
function inner(pid, leadId){
  var o = of(pid, leadId), n = o.lines.length + o.photos.length; if (!n) return ''; css();
  return '<details class="gcjn" data-gcjn' + (SHUT ? '' : ' open') + '><summary>📝 Notes on this ' + (s(pid) ? 'job' : 'lead') + ' <span style="font-weight:500;color:#6b7280">' + n + ' · staff only</span></summary><div class="bd">' + o.lines.map(function(x){ return '<p>' + link(x) + '</p>'; }).join('') +
    (o.photos.length ? '<div class="ph">' + o.photos.slice(0, 12).map(function(x, i){ return '<button type="button" data-gcjn-ref="' + esc(x.ref) + '" data-gcjn-name="' + esc(x.name) + '">📷 Texted photo ' + (i + 1) + '</button>'; }).join('') + '</div>' : '') + '</div></details>';
}
/* the box stays on the page even when it is empty (hidden), so a texted photo that arrives a moment later has its place */
function html(pid, leadId){ var h = inner(pid, leadId); fresh(pid); return s(pid) || s(leadId) ? '<div data-gcjnbox data-p="' + esc(pid) + '" data-l="' + esc(leadId) + '"' + (h ? '' : ' hidden') + '>' + h + '</div>' : ''; }
var ASKED = {};
function fresh(pid){
  pid = s(pid); var P = W._gcPhotos; if (!pid || ASKED[pid] || !P || typeof P.pullPhotos !== 'function') return; ASKED[pid] = 1;
  P.pullPhotos().then(function(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gcjnbox]'), function(b){
    if (b.getAttribute('data-p') !== pid) return; var h = inner(pid, b.getAttribute('data-l')); if (b.querySelectorAll('[data-gcjn-ref]').length !== h.split('data-gcjn-ref=').length - 1) { b.innerHTML = h; b.hidden = !h; } }); }, function(){});
}
/* the full builder: on top of its page, under the bar */
function paintBuilder(rec){
  var w = D.getElementById('gc-est-wrap'); if (!w) return;
  var h = rec ? html(rec.pid, rec.leadId) : '', b = D.getElementById('gc-jn-full');
  if (!h) { if (b) b.remove(); return; }
  if (!b) { b = D.createElement('div'); b.id = 'gc-jn-full'; b.setAttribute('data-gc-keep', '1'); b.style.cssText = 'max-width:1120px;margin:0 auto;padding:0 14px'; }
  if (b.parentNode !== w) w.insertBefore(b, w.firstChild);
  if (b.__h !== h) { b.__h = h; b.innerHTML = h; }
}
D.addEventListener('toggle', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-gcjn')) SHUT = !t.open; }, true);
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcjn-ref]') : null; if (!b) return; ev.preventDefault(); ev.stopPropagation(); try { W._gcOpenRef(b.getAttribute('data-gcjn-ref'), b.getAttribute('data-gcjn-name')); } catch (e) {} }, true);
W._gcJobNotes = { of: of, html: html, paintBuilder: paintBuilder };
})(window);
