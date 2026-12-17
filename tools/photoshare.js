<script id="gc-patch-photoshare">
/* ═══ patch PHOTOSHARE (owner 12/17) ═══════════════════════════════════════════════════════════════════════════════════════
   "I want to be able to share the photos and any notes visible for the sub, no prices. When we send it or share it to a sub, the text we
   share is just a link to text them. But also be able to put it in that sub's portal as we awarded them the job. We can take the job away
   whenever we want from the photos, if that's how we awarded it. There's a couple ways we can link a job to a sub; this is one."
   "The text link we make is for people that are bidding on it, or when we don't have a sub locked in. We're just sending pics to a sub,
   customer, etc."
   A job's 📷 Photos page (GrayCo Photos), next to ⬇ Download all / ☑ Select / 👁 Show all to customer — the selected photos, or all of them:
   · 📱 Share link — NO sub is picked. Tick the notes that are safe to share (the server cleans them: never a price or money words, never the
     customer's name / e-mail, never the carrier), make ONE view-only link (runs out in 30 days) → 📋 Copy / 💬 Text link (opens this
     phone's own texting app with the link — a person sends it; nothing goes out by itself). Each link is listed on the page with its date
     and "Turn off link" (archived, never deleted). Server: netlify/functions/photo-share.js.
   · 🏗 Award to a sub — the only action that picks a sub (the approved subs: the same list every staff picker uses, window._gcSubsOk):
     the job goes in that sub's portal (bids.grayco-cs.com → 🧰 My jobs) with the chosen photos and notes — through the SAME award record as
     the bid portal's 🏆 Award (window._gcAwardSub.putOnJob: project.subs row, status Awarded, award.from 'photos', awardVia 'photos').
     A licensed trade with no license on file is refused (patch TRADELIC).
   · ↩ Take back from <sub> — on the same page, for every sub awarded on the job however it was awarded (it says how): the row is archived
     (status Removed, removedAt / removedBy, photoShare.revokedAt / revokedBy — never purged), so the job leaves their portal. A bid-portal
     award is taken off the bid portal's way (bid-hub award off + _gcAwardSub.unaward) first.
   Admins, the office, PMs / APMs only (by role, _gcSubJobs.canStaff — the server checks again). No alert / confirm / prompt, no timers.
   Console: window._gcPhotoShare.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var W = window, D = document;
if (W._gcPhotoShare) return;
var MARK = '__GC_PATCH_PHOTOSHARE__';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function day(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function warn(e){ try { console.warn('[GC PHOTOSHARE]', e && e.message || e); } catch (x) {} }
function G(){ return W._gcPhotos || null; }
function SJ(){ return W._gcSubJobs || null; }
function AS(){ return W._gcAwardSub || null; }
function HB(){ return W._gcSubHub || null; }
function root(){ return D.getElementById('gcuOv'); }
function crm(){ return W._crm || {}; }
function proj(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function jobId(){ var g = G(); try { return s(g && g.state && g.state.jobId); } catch (e) { return ''; } }
function me(){ try { var h = HB(); if (h && h.me) return s(h.me()); } catch (e) {} try { return s(W.__GC_AUTH__.email()); } catch (e) { return 'GrayCo'; } }
function canUse(){ var j = SJ(); try { return !!(j && j.canStaff && j.canStaff()); } catch (e) { return false; } }
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 80) LOG.shift(); }
function toast(m, bad){
  var r = root(); if (!r) { try { if (W._gcToast) W._gcToast(m); } catch (e) {} return; }
  Array.prototype.forEach.call(r.querySelectorAll('.gcu-toast'), function(x){ x.remove(); });
  var t = D.createElement('div'); t.className = 'gcu-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-ps-toast', '1'); t.textContent = m; if (bad) t.style.background = '#991b1b';
  r.appendChild(t); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 3600);
}
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function fn(body){
  return W.fetch('/.netlify/functions/photo-share', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.ok === false) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}

/* ── the photos: the selection, else every photo of the job (GrayCo + CompanyCam) ── */
function jobList(pid){ var g = G(); try { return arr(g && g.psJobPhotos ? g.psJobPhotos(pid) : []); } catch (e) { return []; } }
function chosen(pid){
  var g = G(), st = (g && g.state) || {}, sel = st.dsel || {};
  var all = jobList(pid).filter(function(r){ return r && r.hideSubs !== true; }), picked = st.dlm ? all.filter(function(r){ return sel[r.id]; }) : [];
  return { list: picked.length ? picked : all, selected: picked.length > 0 };
}
function thumbOf(id){ var r = root(); if (!r) return ''; var i = r.querySelector('[data-id="' + String(id).replace(/["\\]/g, '') + '"] img'); var u = i && (i.currentSrc || i.getAttribute('src')); return u && /^(blob:|data:|https:)/.test(u) ? u : ''; }

/* ── the sheet (GrayCo Photos' own bottom sheet) ── */
var UI = { mode: '', pid: '', ids: [], notes: null, nerr: '', q: '', sub: null, link: null, busy: false, take: null, days: 30, trade: '', custom: '', on: {} };
function close(){ var r = root(), l = r && r.querySelector('#gcu-layer'); if (l) l.remove(); UI.mode = ''; UI.take = null; }
function sheet(html){
  var r = root(); if (!r) return null;
  var l = r.querySelector('#gcu-layer');
  if (!l || !l.__ps) { if (l) l.remove(); l = D.createElement('div'); l.className = 'gcu-layer'; l.id = 'gcu-layer'; l.__ps = true; l.setAttribute('data-ps-layer', '1');
    l.addEventListener('click', function(ev){ if (ev.target === l) close(); }); r.appendChild(l); }
  l.innerHTML = '<style data-gc-keep="1">' + CSS + '</style><div class="gcu-shb ps-sh" role="dialog" aria-modal="true" aria-label="Share photos">' + html + '</div>';
  return l;
}
var CSS = '.ps-sh>*{flex-shrink:0}.ps-sh h3{margin:0;font:800 18px Inter,Arial,sans-serif;color:#171A2B}.ps-sh .ps-mut{color:#5B5F75;font-size:13px;line-height:1.4}'
  + '.ps-sh .ps-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ps-sh .ps-b{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #D1D5DB;background:#fff;color:#171A2B;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
  + '.ps-sh .ps-b.pri{background:#F2A51A;border-color:#E09612;color:#171A2B}.ps-sh .ps-b.red{border-color:#FCA5A5;color:#991B1B}.ps-sh .ps-b[disabled]{opacity:.5;cursor:default}'
  + '.ps-sh .ps-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}.ps-sh .ps-ph{position:relative;aspect-ratio:1/1;border-radius:8px;overflow:hidden;background:#EEF0F4;border:2px solid #E5E7EB;padding:0;cursor:pointer;font:600 10px Inter,Arial,sans-serif;color:#5B5F75}'
  + '.ps-sh .ps-ph img{width:100%;height:100%;object-fit:cover;display:block}.ps-sh .ps-ph.on{border-color:#1F9D55}.ps-sh .ps-ph.off{opacity:.35}.ps-sh .ps-ph i{position:absolute;right:3px;top:3px;font-style:normal;background:#1F9D55;color:#fff;border-radius:999px;width:18px;height:18px;line-height:18px;text-align:center;font-size:11px}'
  + '.ps-sh label.ps-n{display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid #E5E7EB;border-radius:10px;font-size:14px;color:#171A2B;cursor:pointer}.ps-sh label.ps-n input{width:20px!important;height:20px!important;margin-top:1px;flex:none;-webkit-appearance:checkbox!important;appearance:auto!important;opacity:1!important;position:static!important;display:inline-block!important;visibility:visible!important;accent-color:#1F9D55}'
  + '.ps-sh .ps-n b{display:block;font-size:12px;color:#5B5F75}.ps-sh .ps-n span{white-space:pre-wrap;overflow-wrap:anywhere}.ps-sh .ps-n.no{opacity:.6;cursor:default}'
  + '.ps-sh input[type=search],.ps-sh input[type=text],.ps-sh textarea,.ps-sh select{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #D1D5DB;border-radius:10px;padding:8px 12px;font:15px Inter,Arial,sans-serif;color:#171A2B;background:#fff}'
  + '.ps-sh .ps-subs{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto}.ps-sh .ps-sub{display:flex;justify-content:space-between;gap:8px;align-items:center;min-height:44px;padding:6px 12px;border:1px solid #E5E7EB;border-radius:10px;background:#fff;cursor:pointer;text-align:left;font:14px Inter,Arial,sans-serif;color:#171A2B}'
  + '.ps-sh .ps-sub.on{border-color:#1F9D55;background:#F0FDF4}.ps-sh .ps-link{font:14px ui-monospace,Menlo,monospace}.ps-sh .ps-ok{background:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;padding:10px;color:#14532D;font-size:14px}'
  + '.ps-strip{display:flex;flex-direction:column;gap:6px;margin:8px 0 2px;width:100%}.ps-strip .ps-it{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between;border:1px solid #E5E7EB;border-radius:10px;padding:8px 10px;background:#fff;font:13px Inter,Arial,sans-serif;color:#171A2B}'
  + '.ps-strip .ps-it.mut{color:#5B5F75;background:#F9FAFB}.ps-strip .ps-it button{min-height:36px;padding:0 12px;border-radius:9px;border:1px solid #D1D5DB;background:#fff;font:700 13px Inter,Arial,sans-serif;color:#171A2B;cursor:pointer}'
  + '@media(max-width:520px){.ps-sh .ps-row .ps-b{flex:1 1 auto}}';
function css(){ if (D.getElementById('gc-ps-css')) return; var st = D.createElement('style'); st.id = 'gc-ps-css'; st.setAttribute('data-gc-keep', '1'); st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }

function photoGrid(){
  var all = UI.all || [];
  return '<div class="ps-th" data-ps-photos="1">' + all.map(function(r){ var on = UI.ids.indexOf(r.id) > -1, u = thumbOf(r.id);
    return '<button type="button" class="ps-ph ' + (on ? 'on' : 'off') + '" data-ps-ph="' + esc(r.id) + '" aria-pressed="' + on + '" title="' + esc([r.tag, day(r.at)].filter(Boolean).join(' · ')) + '">' + (u ? '<img alt="" src="' + esc(u) + '">' : esc(r.tag || 'Photo')) + (on ? '<i>✓</i>' : '') + '</button>'; }).join('') + '</div>';
}
function notesHtml(){
  if (UI.nerr) return '<div class="ps-mut" style="color:#991B1B">' + esc(UI.nerr) + '</div>';
  if (!UI.notes) return '<div class="ps-mut">Loading the notes…</div>';
  var ok = UI.notes.filter(function(n){ return n.ok; }), no = UI.notes.filter(function(n){ return !n.ok; });
  return (ok.length ? ok.map(function(n){ return '<label class="ps-n"><input type="checkbox" data-ps-note="' + esc(n.id) + '"' + (UI.on[n.id] ? ' checked' : '') + '><div><b>' + esc(n.label) + ' · OK for sub</b><span>' + esc(n.text.length > 600 ? n.text.slice(0, 599) + '…' : n.text) + '</span></div></label>'; }).join('') : '<div class="ps-mut">No job or photo notes to share.</div>')
    + no.map(function(n){ return '<label class="ps-n no"><input type="checkbox" disabled><div><b>' + esc(n.label) + '</b><span>🔒 ' + esc(n.why) + '</span></div></label>'; }).join('')
    + '<textarea data-ps-custom="1" rows="2" placeholder="Add a note for them (optional — no prices)">' + esc(UI.custom) + '</textarea>';
}
function subsList(){
  var j = SJ(), L = []; try { L = j && j.subs ? j.subs() : []; } catch (e) {}
  try { if (typeof W._gcSubsOk === 'function') L = W._gcSubsOk(L); } catch (e) {}
  var seen = {}; return arr(L).filter(function(x){ if (!x || !x.id || seen[x.id]) return false; seen[x.id] = 1; return true; }).sort(function(a, b){ return s(a.company || a.name).localeCompare(s(b.company || b.name)); });
}
function subName(x){ return s(x && (x.company || x.name)) || 'Sub'; }
function subsHtml(){
  var q = low(UI.q), L = subsList().filter(function(x){ return !q || low([x.name, x.company, x.trade, arr(x.trades).join(' ')].join(' ')).indexOf(q) > -1; }).slice(0, 40);
  return '<input type="search" data-ps-q="1" placeholder="Search approved subs (name or trade)" value="' + esc(UI.q) + '" autocomplete="off">'
    + '<div class="ps-subs" data-ps-subs="1">' + (L.length ? L.map(function(x){ var on = UI.sub && s(UI.sub.id) === s(x.id); return '<button type="button" class="ps-sub' + (on ? ' on' : '') + '" data-ps-sub="' + esc(x.id) + '" aria-pressed="' + on + '"><span><b>' + esc(subName(x)) + '</b></span><span class="ps-mut">' + esc(x.trade || arr(x.trades)[0] || '') + (on ? ' ✓' : '') + '</span></button>'; }).join('') : '<div class="ps-mut">No approved sub matches.</div>') + '</div>';
}
function draw(){
  css();
  if (UI.take) return drawTake();
  var p = proj(UI.pid), n = UI.ids.length, award = UI.mode === 'award';
  if (UI.link) {
    var body = 'Job photos from GrayCo: ' + UI.link.url;
    return sheet('<h3>📱 Share link ready</h3><div class="ps-ok" data-ps-made="1">One view-only link with ' + UI.link.photos + ' photo' + (UI.link.photos === 1 ? '' : 's') + (UI.link.notes ? ' and ' + UI.link.notes + ' note' + (UI.link.notes === 1 ? '' : 's') : '') + '. It runs out on ' + esc(day(UI.link.expiresAt)) + '. No prices, no customer name or e-mail.</div>'
      + '<input type="text" class="ps-link" data-ps-url="1" readonly value="' + esc(UI.link.url) + '">'
      + '<div class="ps-row"><button type="button" class="ps-b pri" data-ps-do="copy">📋 Copy link</button><a class="ps-b" style="display:inline-flex;align-items:center;text-decoration:none" data-ps-sms="1" href="sms:?&body=' + encodeURIComponent(body) + '">💬 Text link</a><button type="button" class="ps-b" data-ps-do="close">Done</button></div>'
      + '<div class="ps-mut">💬 Text link opens your own texting app with the link filled in — you pick who gets it and press send. Turn it off any time on the Photos page.</div>');
  }
  var h = '<h3>' + (award ? '🏗 Award to a sub' : '📱 Share link') + '</h3>'
    + '<div class="ps-mut">' + esc(s(p && p.name) || 'This job') + ' · ' + n + ' photo' + (n === 1 ? '' : 's') + (UI.sel ? ' (your selection)' : ' (all — tap to leave some out)') + '</div>'
    + (award ? '<div class="ps-mut">The job goes in this sub\'s portal (🧰 My jobs) as their awarded job, with these photos and the notes you tick. ↩ Take back any time from this page.</div>'
      : '<div class="ps-mut">For subs who are bidding, a sub not locked in yet, the customer — anyone you text. View only; nothing is awarded.</div>')
    + photoGrid()
    + (award ? '<b style="font-size:14px">Sub</b>' + subsHtml() + (UI.sub ? '<input type="text" data-ps-trade="1" placeholder="Trade" value="' + esc(UI.trade) + '">' : '') : '')
    + '<b style="font-size:14px">Notes to include</b>' + notesHtml()
    + (award ? '' : '<label class="ps-mut">Link runs out after <select data-ps-days="1">' + [7, 30, 90].map(function(d){ return '<option value="' + d + '"' + (UI.days === d ? ' selected' : '') + '>' + d + ' days</option>'; }).join('') + '</select></label>')
    + '<div class="ps-row"><button type="button" class="ps-b pri" data-ps-do="' + (award ? 'award' : 'make') + '"' + (UI.busy || !n || (award && !UI.sub) ? ' disabled' : '') + '>' + (UI.busy ? 'Working…' : award ? '🏗 Award to ' + esc(UI.sub ? subName(UI.sub) : 'the sub') : '🔗 Make link') + '</button><button type="button" class="ps-b" data-ps-do="close">Cancel</button></div>';
  var l = sheet(h);
  var q = l && l.querySelector('[data-ps-q]'); if (q && UI.focusQ) { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch (e) {} UI.focusQ = false; }
  return l;
}
function loadNotes(){
  var pid = UI.pid, ids = UI.ids.slice(); UI.notes = null; UI.nerr = '';
  return fn({ action: 'notes', jobId: pid, photoIds: ids }).then(function(j){ if (UI.pid !== pid) return; UI.notes = arr(j.notes); draw(); }, function(e){ if (UI.pid !== pid) return; UI.nerr = 'Notes could not be loaded (' + e.message + ') — you can still share the photos.'; UI.notes = []; draw(); });
}
function open(mode){
  if (!canUse()) return toast('Sharing job photos is for PMs, APMs, the office and admins.', true);
  var pid = jobId(); if (!pid) return;
  var c = chosen(pid);
  if (!c.list.length) return toast('No photos on this job yet.', true);
  UI = { mode: mode, pid: pid, all: c.list, ids: c.list.map(function(r){ return r.id; }), sel: c.selected, notes: null, nerr: '', q: '', sub: null, link: null, busy: false, take: null, days: 30, trade: '', custom: '', on: {} };
  draw(); loadNotes(); log('open', { mode: mode, pid: pid, n: UI.ids.length });
}
function pickedNotes(){
  var out = [];
  arr(UI.notes).forEach(function(n){ if (n.ok && UI.on[n.id]) out.push({ id: n.id, label: n.label, text: n.text }); });
  if (s(UI.custom)) out.push({ id: 'custom', label: 'Note', text: s(UI.custom) });
  return out;
}
function make(){
  if (UI.busy) return; UI.busy = true; draw();
  fn({ action: 'create', jobId: UI.pid, photoIds: UI.ids, notes: pickedNotes().map(function(n){ return n.id === 'custom' ? n : { id: n.id }; }), days: UI.days }).then(function(j){
    UI.busy = false; UI.link = j; delete LINKS[UI.pid]; draw(); repaint(); log('link', { pid: UI.pid, id: j.id });
    if (j.refused && j.refused.length) toast('A note had prices or money words and was left out.', true);
  }, function(e){ UI.busy = false; draw(); toast('Could not make the link: ' + e.message, true); });
}
function copy(){
  var u = UI.link && UI.link.url; if (!u) return;
  var done = function(){ toast('📋 Link copied'); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(u).then(done, fallback); } catch (e) {}
  fallback();
  function fallback(){ var i = root() && root().querySelector('[data-ps-url]'); if (i) { i.focus(); i.select(); try { D.execCommand('copy'); done(); } catch (e) { toast('Press and hold the link to copy it.'); } } }
}
/* the award: the same record as the bid portal's 🏆 Award */
function licMissing(sb, trade){ try { var T = W._gcTrades; if (!T || !T.licMissing) return []; return arr(T.licMissing(T.split([s(trade) || s(sb.trade)].concat(s(trade) ? [] : arr(sb.trades))), sb, undefined, W._gcTradesVocab)); } catch (e) { return []; } }
function award(){
  if (UI.busy || !UI.sub) return;
  var A = AS(), sb = UI.sub, pid = UI.pid, trade = s(UI.trade) || s(sb.trade);
  if (!A || !A.putOnJob) return toast('Not ready yet — try again in a moment.', true);
  var lic = licMissing(sb, trade);
  if (lic.length) { var T = W._gcTrades, nm = ''; try { nm = T.licLabel(lic, 'en', W._gcTradesVocab); } catch (e) { nm = lic.join(', '); } return toast('⚠ ' + subName(sb) + ' has no license on file for ' + nm + ' — add it before awarding.', true); }
  var p = proj(pid), j = SJ(), prev = null;
  try { prev = arr(p && p.subs).filter(function(r){ return j.rowIs(r, sb) && !j.isRemoved(r); })[0] || null; } catch (e) {}
  var at = nowIso(), id = 'PA' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var extra = { photoShare: { id: id, photoIds: UI.ids.slice(0, 200), notes: pickedNotes().slice(0, 12), at: at, by: me() } };
  if (prev && prev.award && s(prev.award.from) && s(prev.award.from) !== 'photos') { extra.award = prev.award; }   /* awarded another way first: that award stays as it was */
  else extra.awardVia = 'photos';
  UI.busy = true; draw();
  A.putOnJob(pid, sb, { trade: trade, amount: null, key: 'photos:' + id, jobId: '', from: 'photos', auto: false, via: 'awarded from 📷 Photos', extra: extra }).then(function(x){
    UI.busy = false;
    if (!x) { draw(); return toast('Could not award — try again.', true); }
    log('award', { pid: pid, subId: sb.id, res: x.res, rowId: x.rowId });
    close(); repaint(); toast('🏗 Awarded to ' + subName(sb) + ' — it is in their portal with ' + extra.photoShare.photoIds.length + ' photo' + (extra.photoShare.photoIds.length === 1 ? '' : 's'));
  }, function(e){ UI.busy = false; draw(); toast('Could not award: ' + (e && e.message || e), true); });
}

/* ── on the page: the links and the awarded subs, with Turn off / ↩ Take back ── */
var LINKS = {}, LOADING = {};
function loadLinks(pid){
  if (LOADING[pid]) return; LOADING[pid] = 1;
  fn({ action: 'list', jobId: pid }).then(function(j){ LINKS[pid] = arr(j.links); }, function(e){ LINKS[pid] = []; warn(e); }).then(function(){ delete LOADING[pid]; repaint(); });
}
function repaint(){ try { var g = G(); if (g && g.render) g.render(); } catch (e) {} }
function liveRows(p){ var j = SJ(); return arr(p && p.subs).filter(function(r){ try { return j ? j.isLive(r) : !/^removed/i.test(s(r.status)); } catch (e) { return false; } }).filter(function(r){ return /award|progress|schedul|complete/i.test(s(r.status)) || r.photoShare; }); }
function howAwarded(r){
  var f = s(r.award && r.award.from);
  if (r.awardVia === 'photos' || f === 'photos') return 'awarded from 📷 Photos' + (r.photoShare ? ' (' + arr(r.photoShare.photoIds).length + ' photos)' : '');
  if (f === 'bid') return 'awarded on the 🏗 bid portal' + (r.award.auto ? ' (job won)' : '');
  if (f === 'estimate') return 'awarded from the estimate';
  return 'added on the job' + (s(r.addedVia) ? ' (' + s(r.addedVia) + ')' : '');
}
function stripHtml(pid){
  if (!pid || !canUse()) return '';
  css();
  var p = proj(pid), rows = liveRows(p), L = LINKS[pid];
  if (L === undefined) loadLinks(pid);
  var h = rows.map(function(r){ return '<div class="ps-it" data-ps-award="' + esc(r.id) + '"><span>🏗 <b>' + esc(r.name || 'Sub') + '</b>' + (r.trade ? ' · ' + esc(r.trade) : '') + ' — ' + esc(howAwarded(r)) + '</span><button type="button" data-ps="take" data-ps-row="' + esc(r.id) + '">↩ Take back from ' + esc(r.name || 'sub') + '</button></div>'; }).join('');
  var on = arr(L).filter(function(x){ return x.state === 'on'; }), old = arr(L).filter(function(x){ return x.state !== 'on'; }).slice(0, 3);
  h += on.map(function(x){ return '<div class="ps-it" data-ps-linkrow="' + esc(x.id) + '"><span>📱 Link made ' + esc(day(x.createdAt)) + (x.createdBy ? ' by ' + esc(x.createdBy) : '') + ' · ' + x.photos + ' photo' + (x.photos === 1 ? '' : 's') + (x.notes ? ', ' + x.notes + ' note' + (x.notes === 1 ? '' : 's') : '') + ' · runs out ' + esc(day(x.expiresAt)) + '</span><button type="button" data-ps="off" data-ps-id="' + esc(x.id) + '">Turn off link</button></div>'; }).join('');
  h += old.map(function(x){ return '<div class="ps-it mut" data-ps-linkrow="' + esc(x.id) + '"><span>📱 Link made ' + esc(day(x.createdAt)) + ' — ' + (x.state === 'off' ? 'turned off ' + esc(day(x.offAt)) : 'ran out') + '</span></div>'; }).join('');
  return h ? '<div class="ps-strip" data-ps-strip="' + esc(pid) + '"><style data-gc-keep="1">' + CSS + '</style>' + h + '</div>' : '';   /* the rules travel with it (a phone page may drop styles in <head>) */
}
function barHtml(n){
  if (!canUse()) return '';
  css();
  return '<button class="dl-b" data-ps="link" title="One view-only link with these photos and the notes you pick — text it to anyone (no prices)">📱 Share link' + (n ? ' (' + n + ')' : '') + '</button>'
    + '<button class="dl-b" data-ps="award" title="Put this job in a sub\'s portal as their awarded job, with these photos and notes">🏗 Award to a sub' + (n ? ' (' + n + ')' : '') + '</button>';
}
function linkOff(id){
  var pid = jobId();
  fn({ action: 'off', id: id }).then(function(){ toast('Link turned off — it no longer opens.'); delete LINKS[pid]; repaint(); }, function(e){ toast('Could not turn it off: ' + e.message, true); });
}
function drawTake(){
  var t = UI.take, p = proj(t.pid), r = arr(p && p.subs).filter(function(x){ return s(x.id) === t.rowId; })[0];
  if (!r) { close(); return null; }
  return sheet('<h3>↩ Take back from ' + esc(r.name || 'the sub') + '?</h3><div class="ps-mut">' + esc(s(p.name)) + ' — ' + esc(howAwarded(r)) + '.</div>'
    + '<div class="ps-mut">The job leaves their portal. The award is archived on the job (kept in the records, with who and when) — nothing is deleted. Nothing is sent to them.</div>'
    + '<div class="ps-row"><button type="button" class="ps-b red" data-ps-do="takeyes"' + (UI.busy ? ' disabled' : '') + '>' + (UI.busy ? 'Working…' : '↩ Take back') + '</button><button type="button" class="ps-b" data-ps-do="close">Cancel</button></div>');
}
function hubFn(body){ var S = W._gcSys; if (S && S.fn) return S.fn('bid-hub', body); return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body) }).then(function(r){ if (!r.ok) throw new Error('bid-hub ' + r.status); return r.json(); }); }
function takeBack(){
  var t = UI.take, pid = t.pid, rowId = t.rowId, p = proj(pid), r = arr(p && p.subs).filter(function(x){ return s(x.id) === rowId; })[0];
  if (!r || UI.busy) return;
  var h = HB(), j = SJ(); if (!h || !h.saveProjects || !j) return toast('Not ready yet — try again in a moment.', true);
  UI.busy = true; drawTake();
  var by = me(), aw = r.award || {}, first = Promise.resolve();
  var k = s(aw.key).split(':');
  if (s(aw.from) === 'bid' && s(aw.jobId) && k.length >= 2 && AS() && AS().unaward) {   /* a bid-portal award: off the bid portal's way first (it would come back otherwise) */
    var src = k[0], bid = k.slice(1).join(':');
    first = hubFn({ op: 'award', jobId: s(aw.jobId), source: src, id: bid, on: false }).then(function(){ return AS().unaward(s(aw.jobId), { source: src, id: bid, applied: { pid: pid, rowId: rowId } }); }).catch(warn);
  }
  first.then(function(){
    var o = {}; o[pid] = function(q){ q.subs = arr(q.subs).map(function(x){ if (s(x.id) !== rowId) return x; var y = j.archive(x, by); y = Object.assign({}, y, { takenBackAt: nowIso(), takenBackBy: by, takenBackVia: 'photos' });
      if (y.photoShare) y.photoShare = Object.assign({}, y.photoShare, { revokedAt: y.photoShare.revokedAt || nowIso(), revokedBy: y.photoShare.revokedBy || by }); return y; }); };
    return h.saveProjects(o, { person: true });
  }).then(function(){ UI.busy = false; log('take', { pid: pid, rowId: rowId }); close(); repaint(); toast('↩ Taken back from ' + s(r.name || 'the sub') + ' — it is out of their portal (archived, kept in the records).'); },
    function(e){ UI.busy = false; drawTake(); toast('Could not take it back: ' + (e && e.message || e), true); });
}

/* ── clicks (inside GrayCo Photos only; its own data-a handler never sees these) ── */
D.addEventListener('click', function(ev){
  var r = root(); if (!r || !ev.target || !ev.target.closest) return;
  var b = ev.target.closest('[data-ps],[data-ps-do],[data-ps-ph],[data-ps-sub]'); if (!b || !r.contains(b)) return;
  if (b.hasAttribute('data-ps-sms')) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-ps'), d = b.getAttribute('data-ps-do');
  if (a === 'link' || a === 'award') return open(a);
  if (a === 'off') return linkOff(b.getAttribute('data-ps-id'));
  if (a === 'take') { if (!canUse()) return; UI = Object.assign({}, UI, { take: { pid: jobId(), rowId: b.getAttribute('data-ps-row') }, busy: false }); return draw(); }
  if (b.hasAttribute('data-ps-ph')) { var id = b.getAttribute('data-ps-ph'), i = UI.ids.indexOf(id); if (i > -1) UI.ids.splice(i, 1); else UI.ids.push(id); return draw(); }
  if (b.hasAttribute('data-ps-sub')) { var sid = b.getAttribute('data-ps-sub'); UI.sub = subsList().filter(function(x){ return s(x.id) === sid; })[0] || null; UI.trade = s(UI.sub && (UI.sub.trade || arr(UI.sub.trades)[0])); return draw(); }
  if (d === 'close') return close();
  if (d === 'make') return make();
  if (d === 'award') return award();
  if (d === 'copy') return copy();
  if (d === 'takeyes') return takeBack();
}, true);
D.addEventListener('input', function(ev){
  var t = ev.target, r = root(); if (!t || !r || !r.contains(t) || !t.closest || !t.closest('[data-ps-layer]')) return;
  if (t.hasAttribute('data-ps-q')) { UI.q = t.value; UI.focusQ = true; return draw(); }
  if (t.hasAttribute('data-ps-custom')) { UI.custom = t.value; return; }
  if (t.hasAttribute('data-ps-trade')) { UI.trade = t.value; return; }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target, r = root(); if (!t || !r || !r.contains(t) || !t.closest || !t.closest('[data-ps-layer]')) return;
  if (t.hasAttribute('data-ps-note')) { UI.on[t.getAttribute('data-ps-note')] = !!t.checked; return; }
  if (t.hasAttribute('data-ps-days')) { UI.days = parseInt(t.value, 10) || 30; return; }
}, true);

W._gcPhotoShare = { MARK: MARK, open: open, barHtml: barHtml, stripHtml: stripHtml, close: close, chosen: chosen, howAwarded: howAwarded,
  state: function(){ return { ui: { mode: UI.mode, pid: UI.pid, ids: UI.ids.slice(), sub: UI.sub && UI.sub.id, link: !!UI.link }, links: LINKS, log: LOG.slice(-30) }; } };
try { console.log('[GC] 📱 Photo share + 🏗 award from Photos (patch PHOTOSHARE) — _gcPhotoShare.state()'); } catch (e) {}
})();
</script>
