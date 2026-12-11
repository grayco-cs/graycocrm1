/*DOCSHARE*/
/* ── patch DOCSHARE: who sees each file — 🔒 CRM only / 👁 Show on portal / 📣 Portal + let the customer know (window._gcDocShare).
   A file the rules allow starts 👁 (the owner: "most will be on portal"); a blocked one is 🔒 only, with the reason; a file that reads
   as sub / internal paperwork starts 🔒 (a person may still pick 👁 — the old "⚠ you turned it on"). Never 📣 by default.
   📣: on Import, for each job ONE message listing its files (✉️ / 📱 as picked at the foot) goes to ✅ Approvals. ── */
function DSH(){ return W._gcDocShare || null; }
function dshRow(r){
  var X = DSH(); r.shareWhy = X ? X.block({ name: r.name, path: r.path, cat: r.cat, portalRule: r.portalRule, subMoney: r.subMoney }) : '';
  r.share = r.shareWhy || (r.portalWhy && !r.certPay) ? 'crm' : 'portal';
  r.portal = r.share !== 'crm';
}
function dshTw(r){ var X = DSH(); return X ? X.tellWhy(r.pid) : 'not ready'; }
function dshPick(r){ var X = DSH(); if (!X) return 'Show in the customer’s portal'; if (!r.share) r.share = r.portal ? 'portal' : 'crm'; if (r.share !== 'crm' && !r.portal) r.share = 'crm'; if (r.share === 'crm' && r.portal) r.share = 'portal'; if (r.share === 'tell' && dshTw(r)) r.share = 'portal'; return X.pickHtml(r.id, r.share, r.shareWhy || '', dshTw(r), !!(r.portalWhy || r.subMoney || r.portalNote)); }   /* the dialog's own reason line already says why */
function dshTellPids(){ var o = {}; S.rows.forEach(function(r){ if (r.share === 'tell' && r.portal && r.pid && !/^__/.test(r.pid)) o[r.pid] = 1; }); return Object.keys(o); }
function dshAllHtml(){ var X = DSH(); if (!X) return ''; if (S.dshAll == null) S.dshAll = X.lastAll(); return X.allHtml(S.dshAll); }
function dshSetAll(v){
  S.dshAll = v; var X = DSH(); if (X) X.remember(v);
  S.rows.forEach(function(r){ if (r.status === 'big' || r.pid === '__co' || r.pid === '__skip') return; if (r.shareWhy) { r.share = 'crm'; r.portal = false; return; } r.share = v === 'tell' && dshTw(r) ? 'portal' : v; r.portal = r.share !== 'crm'; });
}
function dshFoot(F){
  var X = DSH(), pids = dshTellPids(), foot = F.querySelector('.foot'); if (!X || !foot || !pids.length) return;
  if (!S.dshHow) S.dshHow = X.howDefault(pids);
  var n = S.rows.filter(function(r){ return r.share === 'tell' && r.portal && r.pid && !/^__/.test(r.pid); }).length;
  var w = D.createElement('div'); w.style.cssText = 'flex:1 1 100%'; w.innerHTML = X.howHtml(S.dshHow, pids).replace('<b>📣 Let the customer know by:</b>', '<b>📣 ' + n + ' file' + (n === 1 ? '' : 's') + ' — let the customer know by:</b>');
  foot.insertBefore(w, foot.firstChild);
  w.addEventListener('change', function(e){ if (e.target.matches && e.target.matches('[data-gcsh-hw]')) { S.dshHow = X.readHow(w, S.dshHow); X.rememberHow(S.dshHow); } });
}
function dshWire(L){
  if (L.__dsh) return; L.__dsh = true;
  L.addEventListener('click', function(e){
    if (!S || S.busy) return;
    var a = e.target.closest && e.target.closest('[data-gcsh-allv]'); if (a) { dshSetAll(a.getAttribute('data-gcsh-allv')); paint(); return; }
    var b = e.target.closest && e.target.closest('[data-gcsh-v]'); if (!b || b.disabled) return;
    var pk = b.closest('[data-gcsh-pick]'), r = pk && rowById(pk.getAttribute('data-gcsh-pick')); if (!r) return;
    e.preventDefault();
    r.share = b.getAttribute('data-gcsh-v'); r.portal = r.share !== 'crm'; paint();
  });
}
var DSH_T = null;
function dshStamp(rec, r, by){
  rec.docShare = rec.portalShare === true ? (r.share === 'tell' ? 'tell' : 'portal') : 'crm'; rec.docShareAt = rec.uploadedAt; rec.docShareBy = by;
  if (rec.docShare === 'tell') { DSH_T = DSH_T || {}; (DSH_T[rec.pid] = DSH_T[rec.pid] || []).push(rec.id); }
}
async function dshSend(bid, prog){
  var X = DSH(), T = DSH_T, out = []; DSH_T = null; if (!X || !T) return out;
  var all = await docsNow(), by = {}; all.forEach(function(d){ if (d && d.id) by[d.id] = d; });
  for (var pid in T) {
    var files = T[pid].map(function(id){ return by[id]; }).filter(function(d){ return d && d.portalShare === true && d.docArchived !== true; }).map(function(d){ return { id: d.id, name: d.name }; });
    if (!files.length) continue;
    var h = X.howFor(pid, S.dshHow || X.lastHow());
    if (!h.email && !h.text) { out.push({ pid: pid, n: files.length, r: { ok: false, error: (S.dshHow && S.dshHow.text && !S.dshHow.email ? 'no cell on file' : S.dshHow && S.dshHow.email && !S.dshHow.text ? 'no e-mail on file' : 'no e-mail or cell picked / on file') + '.' } }); continue; }
    if (prog) prog.textContent = '📣 Asking ✅ Approvals to tell the customer of ' + (proj(pid) ? s(proj(pid).name) : 'the job') + '…';
    var r = await X.notify(pid, files, h, bid + '_' + String(pid).replace(/[^A-Za-z0-9]/g, '').slice(0, 14));
    out.push({ pid: pid, n: files.length, r: r });
  }
  return out;
}
function dshDone(out){ var X = DSH(); if (!X || !out || !out.length) return ''; return '<div class="sum" data-gcsh-done>' + out.map(function(o){ return esc(X.sayResult(o.pid, o.r, o.n)); }).join('<br>') + '</div>'; }
/* the job's Files & Docs "📎 Upload Files": this dialog, on that job, the file picker open */
function dshOpenFor(pid, pick){
  open(); if (!S) return;
  var sel = D.querySelector('#gczi-ov [data-zi="mode"]');
  if (sel && proj(pid)) { sel.value = String(pid); S.mode = String(pid); applyMode(); }
  if (pick) { var inp = D.querySelector('#gczi-ov [data-zi-in="files"]'); if (inp) { try { inp.click(); } catch (e) {} } }
}
/*DOCSHARE-END*/
