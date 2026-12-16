/* bidalts-ui.js — patch BIDALTS (owner 12/16: "when people are putting in bids on bid site, they can put in their base bid and have a section
   for alternates for people needing different, so I can see base bids as the price on my bids but I need to click their bid and see
   alternates too and all the PDFs").
   Where: 🏗 Bid portal → a job → 📊 Bids (📊 All bids, W._gcBidEst draw → W._gcBidAlts.wire). Staff only — the data comes only from
   bid-hub ?subbids= (GrayCo staff); a sub or a customer never reaches this page.
     · the Amount column keeps the BASE BID only, plus a small "+2 alts" chip when the bid has alternates
     · clicking a bid (the company name, "🔍 Bid details" or the chip) opens its detail: the base bid; the alternates (name, add / deduct,
       amount, note, base ± each); every PDF / file on the bid with 📄 Open and ⬇ Download; the sub's scope, notes, inclusions and
       exclusions; when it came in and its revisions
     · "Include chosen alternates in totals" (only when a bid has alternates): tick alternates in a bid's detail → its Amount cell also
       shows "with alts $X" (the base stays the price, the ranking stays on the base). The picks are this viewer's (browser storage).
   Console: window._gcBidAlts.open(bidKey)  _gcBidAlts.state()   No timers, no polling, no pop-up dialogs. */
(function(W){
'use strict';
if (W._gcBidAlts) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC BIDALTS]', e && e.message || e); } catch (x) {} }
function num(v){ if (v == null || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
function money(n){ return n == null || !isFinite(n) ? '—' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function when(t){ if (!t) return ''; try { var d = new Date(t); if (isNaN(d)) return s(t); return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(t); } }
function keyDef(b){ return s(b && b.source) + ':' + s(b && b.id); }

var UI = { bids: [], jobId: '', keyOf: keyDef, open: '' };
var PK = 'gc_bidalts_pick_v1';
function picks(){ try { var v = JSON.parse(W.localStorage.getItem(PK) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function savePicks(p){ try { W.localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {} }
var MEM = null;   /* browser storage blocked → this page's memory only */
function P(){ if (MEM) return MEM; var p = picks(); try { W.localStorage.setItem(PK + '_t', '1'); W.localStorage.removeItem(PK + '_t'); } catch (e) { MEM = p; } return p; }
function putP(p){ if (MEM) { MEM = p; return; } savePicks(p); }
function jobP(){ var p = P(); return p[UI.jobId] || { on: false, bids: {} }; }
function setJobP(j){ var p = P(); p[UI.jobId] = j; putP(p); }

function alts(b){ return arr(b && b.alternates).filter(function(a){ return a && s(a.name) && num(a.amount) != null; }); }
function base(b){ var v = b && b.bidAmount != null ? num(b.bidAmount) : num(b && b.amount); return v; }
function altTotal(b, a){ var bs = base(b); if (bs == null) return null; var n = num(a.amount) || 0; return Math.round((bs + (a.sign === 'deduct' ? -n : n)) * 100) / 100; }
function chosenTotal(b, key){ var j = jobP(), l = arr(j.bids[key]), A = alts(b), bs = base(b); if (bs == null || !l.length) return null; var t = bs; l.forEach(function(i){ var a = A[i]; if (a) t += a.sign === 'deduct' ? -(num(a.amount) || 0) : (num(a.amount) || 0); }); return Math.round(t * 100) / 100; }

function css(){
  if (D.getElementById('gc-bidalts-css')) return;
  var st = D.createElement('style'); st.id = 'gc-bidalts-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = ''
    + '.ba-chip{display:inline-block;margin:3px 0 0;border:1px solid #c7d2fe;background:#eef2ff;color:#3730a3;border-radius:999px;padding:1px 8px;font:700 11.5px Inter,system-ui,Arial,sans-serif;cursor:pointer;white-space:nowrap}'
    + '.ba-chip:hover{background:#e0e7ff}.ba-det{display:block;margin-top:4px;border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:3px 8px;font:600 12px Inter,system-ui,Arial,sans-serif;cursor:pointer}'
    + '.ba-co{cursor:pointer;text-decoration:underline dotted}.ba-with{font-size:11.5px;color:#3730a3;font-weight:700;margin-top:2px}'
    + '.ba-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border:1px solid #e0e7ff;background:#f5f7ff;border-radius:10px;padding:6px 10px;margin:6px 0;font-size:13px}'
    + '.ba-bar label{display:flex;gap:6px;align-items:center;cursor:pointer;font-weight:600}'
    + '#gc-bidalts{position:fixed;inset:0;z-index:2147483100;background:rgba(17,24,39,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}'
    + '#gc-bidalts *{box-sizing:border-box}#gc-bidalts .ba-in{background:#fff;color:#1f2937;width:100%;max-width:900px;border-radius:14px;padding:16px 18px 22px;font:14px/1.45 Inter,system-ui,Arial,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.25)}'
    + '#gc-bidalts h2{margin:0 40px 2px 0;font-size:19px;line-height:1.25}#gc-bidalts h3{margin:16px 0 6px;font-size:15px}#gc-bidalts .mut{color:#6b7280;font-size:12.5px}'
    + '#gc-bidalts .x{float:right;border:1px solid #d1d5db;background:#fff;border-radius:8px;min-width:36px;min-height:36px;font-weight:800;cursor:pointer}'
    + '#gc-bidalts .base{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:baseline;border:1px solid #e5e7eb;background:#f9fafb;border-radius:10px;padding:10px 12px;margin-top:10px}'
    + '#gc-bidalts .base .v{font-size:24px;font-weight:800}#gc-bidalts .wrap{overflow-x:auto;border:1px solid #e5e7eb;border-radius:10px}'
    + '#gc-bidalts table{border-collapse:collapse;width:100%}#gc-bidalts th,#gc-bidalts td{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top;font-size:13px}'
    + '#gc-bidalts th{background:#f9fafb;font-size:12px;color:#4b5563}#gc-bidalts td.n{text-align:right;white-space:nowrap}#gc-bidalts .add{color:#166534;font-weight:700}#gc-bidalts .ded{color:#b91c1c;font-weight:700}'
    + '#gc-bidalts .files{display:flex;flex-direction:column;gap:6px}#gc-bidalts .file{display:flex;flex-wrap:wrap;gap:6px;align-items:center;border:1px solid #e5e7eb;border-radius:10px;padding:6px 8px}'
    + '#gc-bidalts .file .nm{flex:1 1 200px;font-weight:600;overflow-wrap:anywhere}#gc-bidalts .file a,#gc-bidalts .file button{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:6px 10px;font:600 12.5px Inter,system-ui,Arial,sans-serif;cursor:pointer;text-decoration:none;min-height:34px;display:inline-flex;align-items:center}'
    + '#gc-bidalts .txt{white-space:pre-wrap;border:1px solid #e5e7eb;background:#f9fafb;border-radius:10px;padding:8px 10px;margin:4px 0}'
    + '#gc-bidalts .rev li{margin:2px 0}'
    + '@media (max-width:640px){#gc-bidalts{padding:0}#gc-bidalts .ba-in{border-radius:0;min-height:100%;padding:12px 14px 40px}#gc-bidalts thead{display:none}'
    + '#gc-bidalts tr{display:block;border-bottom:1px solid #e5e7eb;padding:6px 4px}#gc-bidalts td{display:block;border:0;padding:1px 4px}#gc-bidalts td.n{text-align:left}'
    + '#gc-bidalts td[data-l]:before{content:attr(data-l) ": ";color:#6b7280;font-size:11.5px;font-weight:600}#gc-bidalts td[data-l]:empty{display:none}}';
  D.head.appendChild(st);
}

/* ── 📊 All bids: the chip, "🔍 Bid details", the totals toggle ── */
function wire(box, bids, jobId, keyOf){
  if (!box) return;
  css();
  UI.box = box; UI.bids = arr(bids); UI.jobId = s(jobId); UI.keyOf = typeof keyOf === 'function' ? keyOf : keyDef;
  var any = UI.bids.some(function(b){ return alts(b).length; }), jp = jobP();
  UI.bids.forEach(function(b){
    var k = UI.keyOf(b), tr = box.querySelector('tr[data-be-bid="' + cssq(k) + '"]'); if (!tr) return;
    var tds = tr.children; if (!tds.length) return;
    var co = tds[0].querySelector('b'); if (co && !co.hasAttribute('data-ba-open')) { co.setAttribute('data-ba-open', k); co.className = (co.className ? co.className + ' ' : '') + 'ba-co'; co.title = 'Open this bid: alternates, files, notes'; }
    if (!tds[0].querySelector('.ba-det')) tds[0].insertAdjacentHTML('beforeend', '<button type="button" class="ba-det" data-ba-open="' + esc(k) + '">🔍 Bid details</button>');
    var A = alts(b), cell = tds[1];
    if (A.length && cell && !cell.querySelector('[data-ba-chip]')) {
      cell.insertAdjacentHTML('beforeend', '<div><button type="button" class="ba-chip" data-ba-chip="' + esc(k) + '" data-ba-open="' + esc(k) + '" title="' + esc(A.length + ' alternate' + (A.length === 1 ? '' : 's') + ' — click to see them (the base bid stays the price)') + '">+' + A.length + ' alt' + (A.length === 1 ? '' : 's') + '</button></div>');
    }
    var oldW = cell && cell.querySelector('[data-ba-with]'); if (oldW) oldW.remove();
    var ct = A.length && jp.on ? chosenTotal(b, k) : null;
    if (ct != null && cell) cell.insertAdjacentHTML('beforeend', '<div class="ba-with" data-ba-with="' + esc(k) + '">with alts ' + money(ct) + '</div>');
  });
  var old = box.querySelector('[data-ba-bar]'); if (old) old.remove();
  if (any) {
    var at = box.querySelector('[data-be-gaps]') || box.querySelector('[data-be-proj]');
    var n = Object.keys(jp.bids || {}).reduce(function(t, k){ return t + arr(jp.bids[k]).length; }, 0);
    var bar = '<div class="ba-bar" data-ba-bar="1"><label><input type="checkbox" data-ba-toggle="1"' + (jp.on ? ' checked' : '') + '> Include chosen alternates in totals</label><span class="mut">' + (n ? n + ' alternate' + (n === 1 ? '' : 's') + ' chosen' : 'Choose alternates in a bid\'s 🔍 Bid details') + ' · the base bid stays the price and the order</span></div>';
    if (at) at.insertAdjacentHTML('afterend', bar);
  }
  if (!box.__baWired) {
    box.__baWired = true;
    box.addEventListener('click', function(ev){
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-ba-open]') : null;
      if (t && box.contains(t)) { ev.preventDefault(); ev.stopPropagation(); open(t.getAttribute('data-ba-open')); }
    });
    box.addEventListener('change', function(ev){
      var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-ba-toggle')) return;
      var j = jobP(); j.on = !!t.checked; setJobP(j); redraw();
    });
  }
}
function cssq(v){ return s(v).replace(/["\\]/g, '\\$&'); }
function redraw(){ try { if (W._gcBidEst && W._gcBidEst.redraw && W._gcBidEst.redraw()) return; } catch (e) { warn(e); } try { if (UI.box && D.body.contains(UI.box)) wire(UI.box, UI.bids, UI.jobId, UI.keyOf); } catch (e) { warn(e); } }   /* the list could not redraw (busy) → only our marks */

/* ── one bid's detail ── */
function bidOf(key){ return UI.bids.filter(function(b){ return UI.keyOf(b) === key; })[0] || null; }
function dlUrl(url, name){ if (!/^https:\/\//i.test(url)) return url; if (/\/storage\/v1\/object\/sign\//.test(url)) return url + (url.indexOf('?') > -1 ? '&' : '?') + 'download=' + encodeURIComponent(name || 'file'); return url; }
function fileRow(f, i){
  var nm = s(f && f.name) || 'file', url = s(f && f.url), ref = s(f && f.ref);
  var openB = url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" data-ba-fopen="' + i + '">📄 Open</a>' : ref ? '<button type="button" data-ba-fopen="' + i + '" data-ba-ref="' + esc(ref) + '" data-ba-name="' + esc(nm) + '">📄 Open</button>' : '';
  var dlB = url ? '<a href="' + esc(dlUrl(url, nm)) + '" download="' + esc(nm) + '" target="_blank" rel="noopener" data-ba-fdl="' + i + '">⬇ Download</a>' : ref ? '<button type="button" data-ba-fdl="' + i + '" data-ba-ref="' + esc(ref) + '" data-ba-name="' + esc(nm) + '">⬇ Download</button>' : '';
  return '<div class="file" data-ba-file="' + i + '"><span class="nm">' + (/\.pdf$/i.test(nm) ? '📕 ' : '📄 ') + esc(nm) + '</span>' + (openB || dlB ? openB + dlB : '<span class="mut">no link on file — ask the sub</span>') + '</div>';
}
function txt(label, v, attr){ v = s(v); return v ? '<h3>' + label + '</h3><div class="txt" data-ba-txt="' + attr + '">' + esc(v) + '</div>' : ''; }
function open(key){
  var b = bidOf(key); if (!b) return false;
  css(); close(); UI.open = key;
  var A = alts(b), bs = base(b), jp = jobP(), mine = arr(jp.bids[key]);
  var h = '<div class="ba-in" role="dialog" aria-label="Bid details" data-ba-sheet="' + esc(key) + '"><button type="button" class="x" data-ba-close="1" aria-label="Close">✕</button>'
    + '<h2>' + esc(b.company || b.sub || b.email || 'Sub') + '</h2>'
    + '<div class="mut">' + [s(b.sub), s(b.email), s(b.phone), s(b.trade) ? 'Trade: ' + s(b.trade) : ''].filter(Boolean).map(esc).join(' · ') + '</div>'
    + '<div class="base" data-ba-base="' + (bs == null ? '' : bs) + '"><div><div class="mut">Base bid</div><div class="v">' + money(bs) + '</div></div>'
    + (b.partial ? '<div><div class="mut">Accepted part</div><div>' + money(num(b.amount)) + '</div></div>' : '')
    + '<div><div class="mut">Submitted</div><div data-ba-at="1">' + esc(when(b.submittedAt || b.at) || '—') + '</div></div>'
    + (b.updatedAt && b.updatedAt !== b.submittedAt ? '<div><div class="mut">Last changed</div><div>' + esc(when(b.updatedAt)) + '</div></div>' : '')
    + (b.late ? '<div style="color:#b45309;font-weight:800">⏰ Late bid</div>' : '') + '</div>';
  h += '<h3>Alternates' + (A.length ? ' (' + A.length + ')' : '') + '</h3>';
  if (!A.length) h += '<div class="mut" data-ba-noalts="1">No alternates on this bid — the base bid is the whole price.</div>';
  else h += '<div class="wrap"><table data-ba-alts="1"><thead><tr><th>#</th><th>Alternate</th><th>Add / deduct</th><th class="n">Amount</th><th>Note</th><th class="n">Base ± alternate</th><th>In totals</th></tr></thead><tbody>'
    + A.map(function(a, i){ var ded = a.sign === 'deduct';
      return '<tr data-ba-alt="' + (i + 1) + '"><td data-l="#">' + (i + 1) + '</td><td data-l="Alternate"><b>' + esc(a.name) + '</b></td><td data-l="Add / deduct" class="' + (ded ? 'ded' : 'add') + '" data-ba-sign="' + (ded ? 'deduct' : 'add') + '">' + (ded ? '− Deduct' : '+ Add') + '</td>'
        + '<td data-l="Amount" class="n ' + (ded ? 'ded' : 'add') + '" data-ba-amt="' + num(a.amount) + '">' + (ded ? '−' : '+') + money(num(a.amount)) + '</td><td data-l="Note">' + esc(a.note) + '</td>'
        + '<td data-l="Base ± alternate" class="n" data-ba-total="' + (altTotal(b, a) == null ? '' : altTotal(b, a)) + '"><b>' + money(altTotal(b, a)) + '</b></td>'
        + '<td data-l="In totals"><label style="display:flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" data-ba-pick="' + i + '"' + (mine.indexOf(i) > -1 ? ' checked' : '') + '> choose</label></td></tr>'; }).join('')
    + '</tbody></table></div><div class="mut" style="margin-top:4px" data-ba-chosen="1">' + chosenLine(b, key) + '</div>';
  var F = arr(b.files);
  h += '<h3>Files (' + F.length + ')</h3>' + (F.length ? '<div class="files">' + F.map(fileRow).join('') + '</div>' : '<div class="mut">No files on this bid.</div>');
  h += txt('Scope included', b.scope, 'scope') + txt('Inclusions', b.inclusions, 'inclusions') + txt('Exclusions', b.exclusions, 'exclusions') + txt('Notes', b.notes, 'notes');
  var R = arr(b.revisions);
  h += '<h3>Revisions</h3>' + (R.length ? '<ul class="rev" data-ba-revs="' + R.length + '">' + R.slice().reverse().map(function(r){ return '<li>' + esc(when(r.replacedAt) || 'earlier') + ' — replaced the bid from ' + esc(when(r.at) || '—') + (r.amount != null ? ' (base was ' + money(num(r.amount)) + ')' : '') + (r.alts != null ? ', ' + r.alts + ' alternate' + (r.alts === 1 ? '' : 's') : '') + '</li>'; }).join('') + '</ul>' : '<div class="mut" data-ba-revs="0">Not revised since it came in.</div>');
  h += '</div>';
  var m = D.createElement('div'); m.id = 'gc-bidalts'; m.setAttribute('data-gc-keep', '1'); m.innerHTML = h;
  m.addEventListener('click', function(ev){
    if (ev.target === m || (ev.target.closest && ev.target.closest('[data-ba-close]'))) { close(); return; }
    var t = ev.target.closest ? ev.target.closest('button[data-ba-ref]') : null; if (!t) return;
    var ref = t.getAttribute('data-ba-ref'), nm = t.getAttribute('data-ba-name');
    try { if (t.hasAttribute('data-ba-fdl')) { if (W._gcDownloadRef) W._gcDownloadRef(ref, nm); } else if (W._gcOpenRef) W._gcOpenRef(ref, nm); } catch (e) { warn(e); }
  });
  m.addEventListener('change', function(ev){
    var t = ev.target; if (!t || !t.hasAttribute('data-ba-pick')) return;
    var j = jobP(), l = arr(j.bids[key]).slice(), i = +t.getAttribute('data-ba-pick');
    if (t.checked) { if (l.indexOf(i) < 0) l.push(i); } else l = l.filter(function(x){ return x !== i; });
    j.bids = Object.assign({}, j.bids || {}); if (l.length) j.bids[key] = l.sort(); else delete j.bids[key]; setJobP(j);
    var c = m.querySelector('[data-ba-chosen]'); if (c) c.innerHTML = chosenLine(b, key);
    redraw();
  });
  D.addEventListener('keydown', onKey, true);
  D.body.appendChild(m);
  return true;
}
function chosenLine(b, key){ var t = chosenTotal(b, key), n = arr(jobP().bids[key]).length; return n ? 'Base + ' + n + ' chosen alternate' + (n === 1 ? '' : 's') + ': <b data-ba-chosen-total="' + t + '">' + money(t) + '</b>' + (jobP().on ? '' : ' — tick "Include chosen alternates in totals" on the bids list to show it there') : 'Tick "choose" to add an alternate to this bid\'s total on the bids list.'; }
function onKey(ev){ if (ev.key === 'Escape' && D.getElementById('gc-bidalts')) { ev.stopPropagation(); close(); } }
function close(){ var m = D.getElementById('gc-bidalts'); if (m) m.remove(); UI.open = ''; D.removeEventListener('keydown', onKey, true); }

W._gcBidAlts = { wire: wire, open: open, close: close, alts: alts, state: function(){ return { jobId: UI.jobId, bids: UI.bids.length, open: UI.open, picks: jobP() }; } };
try { console.log('[GC] patch BIDALTS: 📊 All bids — the base bid stays the price, "+N alts" chip, 🔍 Bid details (alternates, base ± each, every file with Open / Download, notes, revisions)'); } catch (e) {}
})(window);
