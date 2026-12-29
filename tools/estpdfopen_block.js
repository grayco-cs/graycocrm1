/* __GC_PATCH_ESTPDFOPEN__ — 📄 PDF ALWAYS OPENS, OR SAYS WHY NOT (owner 12/28: "Some of these don't open the pdf some do").
   What did not open before: an estimate with no lines yet (an empty paper), a copy kept as a Google Drive link (Drive refuses to be shown inside
   another page: a blank frame), a copy or a signed / sent PDF whose file cannot be read (a dead end), an uploaded PDF estimate (an empty paper in
   place of the PDF), the "not measured yet" question behind an open job window, an estimate this computer had not read yet (nothing at all).
   Now every 📄 PDF press goes through one door: the page comes up at once with "Opening", then it is the paper, or one plain sentence with the
   button that goes on, in the same place. Order: signed copy → the PDF that was sent → the copies on file → the uploaded PDF → the estimate as it
   is now. Print and "PDF from a template" (⋯ More) use the same page in place of a pop-up window.
   No timers that call the cloud, no pop-up dialogs, nothing is saved or sent from here. API: window._gcEstPdfDoor */
(function(){
'use strict';
var W = window, D = document; if (W._gcEstPdfDoor) return;
var ID = 'gc-est-pdfview', SEQ = 0, LAST = { id: '', at: 0 }, SIG = W._gcEstSigned || {}, sigOpen = SIG.open;
function later(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC ESTPDFOPEN]', e && e.message || e); } catch (x) {} }
function day(v){ var t = s(v), d = new Date(t.length === 10 ? t + 'T12:00:00' : t); return isNaN(d) ? t.slice(0, 10) : (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); }
function wait(p, ms, or){ return new Promise(function(res){ var on = true; later(function(){ if (on) { on = false; res(or); } }, ms); Promise.resolve(p).then(function(v){ if (on) { on = false; res(v); } }, function(){ if (on) { on = false; res(or); } }); }); }
function idb(k){ var v = null; try { v = W.idbGet ? W.idbGet(k) : null; } catch (e) {} return wait(v, 4000, null).then(function(x){ if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { x = null; } } return arr(x); }); }
function stamp(e){ var a = s(e.updatedAt), b = s(e.savedAt); return a > b ? a : b; }
function mine(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }
function newest(id, lists){ var o = null; lists.forEach(function(L){ arr(L).forEach(function(e){ if (s(e.id) === id && (!o || stamp(e) > stamp(o))) o = e; }); }); return o; }
function find(id){ return newest(s(id), [W._gcEstimatesState, (W._crm || {}).estimates, mine()]); }
function real(e){ var to = s(e && (e._promotedTo || e._supersededBy)); return to && !arr(e.lines).length && find(to) || e; }   /* a marker left by a moved draft: the estimate it became */
function titleOf(e){ return (s(e && e.name) || 'Estimate') + (e && s(e.num) ? ' · #' + s(e.num) : ''); }
function can(){ try { return !!(SIG.can && SIG.can()); } catch (e) { return false; } }

/* ── the page ── */
var B = 'background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:10px;min-height:44px;box-sizing:border-box;padding:8px 14px;font:700 14px Arial,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center';
function close(){ var o = D.getElementById(ID); if (o) o.remove(); }
function page(title, sub, more){
  close(); var ov = D.createElement('div'); ov.id = ID; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-estpdf', '1'); ov.setAttribute('data-gc-pu-own', '1');   /* PHONEUI: its own full-screen page (its own ← Back) */
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title);
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#eef1f5;display:flex;flex-direction:column;font-family:Arial,sans-serif;color:#111827';
  ov.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;background:#fff;border-bottom:1px solid #e5e7eb;flex-wrap:wrap"><button type="button" id="gc-est-pdf-back" style="' + B + '">← Back</button>' +
    '<div style="flex:1;min-width:150px"><div style="font-weight:800;font-size:14px;overflow-wrap:anywhere">' + esc(title) + '</div><div style="font-size:12px;color:#4b5563">' + esc(sub || '') + '</div></div>' + (more || '') +
    '<button type="button" id="gc-est-pdf-x" style="' + B + '">Close</button></div><div data-body role="status" style="flex:1;min-height:0;display:flex;flex-direction:column;position:relative"><div data-op style="margin:40px auto;font-size:17px;font-weight:700;color:#374151">Opening…</div></div>';
  D.body.appendChild(ov); ov.querySelector('#gc-est-pdf-back').onclick = ov.querySelector('#gc-est-pdf-x').onclick = close; return ov;
}
/* one plain sentence and the button that goes on (and at most one quiet second way) */
function say(title, words, go, other){
  var ov = page(title, ''), b = ov.querySelector('[data-body]');
  var one = function(x, main){ var st = main ? B + ';background:#2563eb;border-color:#2563eb;color:#fff' : 'border:0;background:none;color:#1d4ed8;font:600 14px Arial,sans-serif;min-height:44px;text-decoration:underline;cursor:pointer;display:inline-flex;align-items:center'; return x.href ? '<a data-go="' + (main ? 1 : 2) + '" href="' + esc(x.href) + '" target="_blank" rel="noopener" style="' + st + '">' + esc(x.t) + '</a>' : '<button type="button" data-go="' + (main ? 1 : 2) + '" style="' + st + '">' + esc(x.t) + '</button>'; };
  b.innerHTML = '<div data-say style="margin:48px auto;max-width:480px;width:calc(100% - 32px);box-sizing:border-box;background:#fff;border:1px solid #d8dee6;border-radius:12px;padding:22px"><p style="margin:0 0 16px;font-size:16px;line-height:1.45;font-weight:600">' + esc(words) + '</p><div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">' + one(go, true) + (other ? one(other) : '') + '</div></div>';
  [go, other].forEach(function(x, i){ if (x && !x.href) b.querySelector('[data-go="' + (i + 1) + '"]').onclick = function(){ close(); try { x.f && x.f(); } catch (e) { warn(e); } }; });
  try { b.querySelector('[data-go="1"]').focus(); } catch (e) {} return ov;
}
/* the CRM's file viewer opened from here: its own page on a phone too (its Back stays, its bar is not stretched) */
function own(r){ var v = D.getElementById('gc-viewer'); if (v) v.setAttribute('data-gc-pu-own', '1'); return r; }
function openEst(e, o){ return { t: 'Open estimate', f: function(){ if (o && o.current) return; try { var j = D.getElementById('_gcJobEstClose'); if (j) j.click(); } catch (x) { warn(x); }   /* the window with a job's estimates stood in front of it */ try { if (SIG.edit && SIG.edit(e.id) !== false) return; } catch (x) { warn(x); } if (W._gcEST3 && W._gcEST3.open) W._gcEST3.open(s(e.id)); } }; }
function noLines(e, o){ return say(titleOf(e), 'This estimate has no lines yet, so there is no PDF to show.', can() ? openEst(e, o) : { t: 'Close' }); }
function plain(h){ var m = /^data:text\/html[^,]*,/i.exec(s(h)); if (!m) return s(h); var b = s(h).slice(m[0].length); try { return /;base64/i.test(m[0]) ? new TextDecoder().decode(Uint8Array.from(atob(b), function(c){ return c.charCodeAt(0); })) : decodeURIComponent(b); } catch (e) { return ''; } }
function wordsIn(h){ return s(h).replace(/<(style|script|title)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }
function printFrame(){   /* a paper still loading prints as an empty page: it prints once it is there (at the latest after 5 seconds) */
  var f = D.getElementById('gc-est-pdf-frame'), on = true, d = null; if (!f) return;
  var go = function(){ if (!on || !f.isConnected) return; on = false; try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { warn(e); } };
  try { d = f.contentDocument; } catch (e) {} if (d && d.URL !== 'about:blank' && d.readyState === 'complete') return go();
  f.addEventListener('load', go); later(go, 5000);
}
function paper(e, sub, html, note, o){
  html = plain(html); if (wordsIn(html).length < 40) return say(titleOf(e), 'This paper is empty, there is nothing to show.', can() ? openEst(e, o) : { t: 'Close' });
  try { if (W._gcBrandPrintHtml) html = W._gcBrandPrintHtml(html); } catch (x) { warn(x); }
  var url = ''; try { url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); } catch (x) {}
  var edit = ''; try { if (e.id && SIG.viewerBtn && !(o && o.current)) edit = SIG.viewerBtn(e.id); } catch (x) {}
  var ov = page(titleOf(e), sub, edit + (/window\.print/.test(html) ? '' : '<button type="button" data-print style="' + B + '">🖨 Save as PDF / Print</button>') + (url ? '<a id="gc-est-pdf-tab" href="' + esc(url) + '" target="_blank" rel="noopener" style="' + B + '">Open in new tab</a>' : ''));
  var b = ov.querySelector('[data-body]'), op = b.querySelector('[data-op]'), f = D.createElement('iframe'); f.id = 'gc-est-pdf-frame'; f.title = titleOf(e); f.style.cssText = 'flex:1;width:100%;border:none;background:#fff;min-height:0';
  if (note) { var n = D.createElement('div'); n.id = 'gc-est-pdf-warn'; n.style.cssText = 'background:#fef3c7;color:#92400e;font-weight:800;font-size:13px;padding:8px 12px'; n.textContent = note; b.insertBefore(n, op); }
  op.style.cssText += ';position:absolute;left:0;right:0;top:60px;margin:0;text-align:center;pointer-events:none'; b.appendChild(f); f.srcdoc = html;
  var gone = function(){ if (op) { op.remove(); op = null; } }, t0 = Date.now(); f.addEventListener('load', gone);   /* "Opening" stays over the white page until the words are there (a slow picture in it does not hold them back) */
  (function look(){ if (!op || !ov.isConnected) return; var ok = false; try { ok = f.contentDocument.URL !== 'about:blank' && f.contentDocument.body.innerText.trim().length > 40; } catch (x) {} if (ok || Date.now() - t0 > 6000) gone(); else later(look, 60); })();
  var p = ov.querySelector('[data-print]'); if (p) p.onclick = printFrame; return ov;
}

/* ── a file (signed, sent, a copy, an upload): read first, then shown; not readable → said, with the way on ── */
function isRef(v){ try { return W._gcIsRef ? !!W._gcIsRef(v) : /^sb:/.test(s(v)); } catch (e) { return /^sb:/.test(s(v)); } }
function blobOf(v){
  v = s(v); if (!v) return Promise.reject(new Error('empty')); if (isRef(v)) return W._gcFileBlob ? Promise.resolve(W._gcFileBlob(v)) : Promise.reject(new Error('no file helper'));
  if (/^data:/.test(v)) return new Promise(function(res){ var m = /^data:([^;,]*)([^,]*),([\s\S]*)$/.exec(v), r = /;base64/i.test(m[2]) ? atob(m[3]) : decodeURIComponent(m[3]), u = new Uint8Array(r.length), i; for (i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); res(new Blob([u], { type: m[1] })); });
  return Promise.resolve(W.fetch(v)).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
}
function whyNot(e){ var t = s(e && e.message || e); return /not in the file storage|fingerprint|404|400|empty|damaged/i.test(t) ? 'the file is not in the CRM’s file storage' : /slow/.test(t) ? 'it is taking too long on this signal' : 'there is no connection to the file storage'; }
function file(e, what, sub, src, name, tk, o, show){
  var ov = page(titleOf(e), sub || what), slow = {};
  later(function(){ var p = ov.isConnected && ov.querySelector('[data-op]'); if (p) p.textContent = 'Opening… the signal is slow.'; }, 6000);
  var get; try { get = blobOf(src); } catch (x) { get = Promise.reject(x); }
  return wait(Promise.resolve(get).then(function(b){ if (!b || !b.size) throw new Error('empty'); return !/pdf/i.test(b.type + ' ' + name) ? b : b.slice(0, 1024).text().then(function(t){ if (t.indexOf('%PDF') < 0) throw new Error('damaged'); return b; }); }).then(function(b){ return { b: b }; }, function(x){ return { x: x }; }), 40000, { x: new Error('slow') }).then(function(r){
    if (tk !== SEQ || !ov.isConnected) return null;   /* closed, or another one was pressed */
    if (r.b) { close(); if (show) return own(show()); if (/html/i.test(r.b.type)) return r.b.text().then(function(t){ return paper(e, sub, t, '', o); }); return own(W._gcViewer.open({ blob: r.b, name: name, type: r.b.type || 'application/pdf' })); }
    warn(r.x); var again = { t: 'Try again', f: function(){ file(e, what, sub, src, name, ++SEQ, o, show); } }, cur = { t: 'Open the estimate as it is now', f: function(){ now(e, Object.assign({}, o, { noFile: true }), ++SEQ); } };
    if (/^https?:/i.test(s(src)) && !/^HTTP (404|410)|empty|damaged/.test(s(r.x && r.x.message)) && W.navigator.onLine !== false) return say(titleOf(e), what + ' is kept at another web address and cannot be shown here.', { t: 'Open it there', href: s(src) }, empty(e) ? null : cur);   /* a site that does not let the CRM read it: its own page still opens */
    return say(titleOf(e), what + ' cannot be opened right now: ' + whyNot(r.x) + '.', empty(e) ? again : cur, empty(e) ? null : again);
  });
}

/* ── as it is now ── */
function txt(v){ if (typeof v === 'string') return v.trim(); return v && typeof v === 'object' ? Object.keys(v).map(function(k){ return typeof v[k] === 'string' ? v[k].trim() : ''; }).join('') : ''; }
function empty(e){
  if (arr(e.lines).some(function(l){ return s(l.desc || l.name) || num(l.qty) && num(l.cost); }) || arr(e.mats).length || arr(e.labor).length) return false;
  return !(num(e.totalCharge) || num(e.total) || num(e.amount) || num(e.sellPrice)) && txt(e.scope).length < 20 && s(e.scopeSummary).length < 20;
}
function current(e){
  var h = ''; try { h = W._gcProposalPaper(e); } catch (x) { warn(x); }
  if (wordsIn(h).length < 40) { try { h = W._gcEstimateDocument(e).html; } catch (x) { warn(x); } }
  if (wordsIn(h).length < 40) { try { h = W._gcProposalPaper(Object.assign({}, e, { lines: arr(e.lines).map(function(l){ return Object.assign({}, l, { desc: s(l.desc || l.name) || 'Item', cat: s(l.cat) || 'General', qty: num(l.qty), cost: num(l.cost) }); }), scope: typeof e.scope === 'object' && e.scope || { text: s(e.scope) }, settings: e.settings || {}, totalCharge: num(e.totalCharge) })); } catch (x) { warn(x); } }
  return h;
}
function now(e, o, tk){
  o = o || {}; var nm = s(e.sourceName) || (s(e.name) || 'Estimate') + '.pdf';
  if (!o.noFile && s(e.sourceRef) && !arr(e.lines).length) return file(e, 'The uploaded PDF', 'The PDF this estimate came from', e.sourceRef, nm, tk, o);
  var go = function(){
    if (tk !== SEQ) return null; if (empty(e)) return noLines(e, o);
    if (o.paper) { close(); var r = null; try { r = own(o.paper()); } catch (x) { warn(x); } if (r || D.getElementById('gc-viewer')) return r; }   /* the phone's own paper view; none: the one below */
    var h = current(e); if (!h) return say(titleOf(e), 'The PDF of this estimate could not be made.', can() ? openEst(e, o) : { t: 'Close' });
    return paper(e, (o.current ? 'As it is now · ' : 'Made ') + day(new Date().toISOString()), h, o.note || (o.current ? '' : 'Not the sent copy — made from the current estimate'), o);
  };
  if (!W._gcEstWait || o.asked) return go();
  /* "lines not measured yet": the question takes the page's place; a slow disk holds "Opening" up to 5 seconds, then it goes on */
  var st = 'wait', t0 = Date.now(), asked = false;
  var on = function(){ if (st === 'late' || st === 'gone') return; if (st === 'wait' && !D.getElementById(ID)) return; st = 'gone'; tk = ++SEQ; page(titleOf(e), ''); go(); };
  try { asked = W._gcEstWait.gate(e, on, 'Open anyway'); } catch (x) { warn(x); }
  if (!asked) return go();
  (function look(){
    if (st !== 'wait' || tk !== SEQ) return; if (D.getElementById('gc-estwait')) { st = 'asked'; close(); return; }
    if (Date.now() - t0 < 5000) { later(look, 60); return; }
    st = 'late'; if (D.getElementById(ID)) now(e, o, tk);   /* the plans are marked as looked up now: asked from what is known */
  })();
  return null;
}

/* ── the copies on file ── */
function copyOf(d){
  var c = { id: d.id, name: s(d.name) || 'Estimate', at: s(d.sentAt || d.savedAt || d.uploaded || d.uploadedAt || d.created || d.date), to: s(d.sentTo), kind: '', body: '' }, L = [d.data, d.dataUrl, d.content, d.html, d.ref, d.url, d.link].map(s).filter(Boolean); if (!L.length) return null;
  L.some(function(b){
    if (/^data:text\/html/i.test(b)) { if (wordsIn(plain(b)).length > 40) { c.kind = 'html'; c.body = b; } } else if (/^data:/.test(b)) { if (b.length - b.indexOf(',') > 40) { c.kind = 'file'; c.body = b; } }
    else if (isRef(b)) { c.kind = 'file'; c.body = b; } else if (/^https?:\/\/(drive|docs)\.google\.com\//i.test(b)) { c.kind = 'drive'; c.body = b; } else if (/^https?:/i.test(b)) { c.kind = 'web'; c.body = b; } else if (/</.test(b) && wordsIn(b).length > 40) { c.kind = 'html'; c.body = b; }
    return !!c.kind;
  });
  if (!c.kind) { c.kind = 'file'; c.body = ''; } return c;
}
function copies(e){
  var ids = {}; [e.id, e.estBuilderId, e._promotedFrom].forEach(function(x){ if (s(x)) ids[s(x)] = 1; });
  return idb('projectDocs').then(function(l){
    if (!l.length) { l = arr((W._crm || {}).projectDocs); if (!l.length) l = arr(W._gcProjectDocs); } var out = [];
    l.forEach(function(d){ if ((ids[s(d.estId)] || ids[s(d.estimateId)] || ids[s(d.estBuilderId)]) && (!W._gcEstPaper || W._gcEstPaper(d))) { var c = copyOf(d); if (c) out.push(c); } });
    if (s(e.proposalHtml).length > 200) out.push({ id: 'kept', name: 'Kept with the estimate when it was saved', at: s(e.proposalAt || e.savedAt), to: '', kind: 'html', body: e.proposalHtml });
    return out.sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  });
}
function copyLine(c){ return c.to ? 'Sent ' + day(c.at) + ' to ' + c.to : 'Saved ' + day(c.at); }
function openCopy(e, c, o, tk){
  var sub = copyLine(c) + ' · the copy on file', cur = { t: 'Open the estimate as it is now', f: function(){ now(e, Object.assign({}, o, { noFile: true }), ++SEQ); } };
  if (c.kind === 'html') return paper(e, sub, c.body, '', o);
  if (c.kind === 'drive') return say(titleOf(e), 'The copy of this estimate is kept on Google Drive.', { t: 'Open it on Google Drive', href: c.body }, empty(e) ? null : cur);
  return file(e, 'The copy on file', sub, c.body || 'data:,', c.name, tk, o);
}
function pick(e, L, o){
  var ov = page(titleOf(e), L.length + ' copies on file'), b = ov.querySelector('[data-body]'), st = 'display:block;width:100%;text-align:left;border:1px solid #d8dee6;border-radius:10px;padding:12px;margin:0 0 8px;cursor:pointer;font:14px Arial,sans-serif;color:#111827;';
  b.innerHTML = '<div style="overflow:auto;padding:20px 16px"><div style="max-width:520px;margin:0 auto">' + L.map(function(c, i){ return '<button type="button" data-copy="' + i + '" style="' + st + 'background:#fff"><b>' + esc(copyLine(c)) + '</b><div style="font-size:12px;color:#4b5563;margin-top:2px;overflow-wrap:anywhere">' + esc(c.name) + '</div></button>'; }).join('') + (empty(e) ? '' : '<button type="button" data-current="1" style="' + st + 'background:#fffbeb;border-color:#fde68a">Make one from the current estimate instead</button>') + '</div></div>';
  b.onclick = function(ev){ var t = ev.target.closest('[data-copy],[data-current]'); if (!t) return; if (t.hasAttribute('data-current')) now(e, o, ++SEQ); else openCopy(e, L[+t.getAttribute('data-copy')], o, ++SEQ); }; return ov;
}

/* ── the door ── */
function signedDoc(e, g, tk, o){ return file(e, 'The signed copy', SIG.line ? SIG.line(g) : 'Signed', s(g.doc.ref) || s(g.doc.dataUrl || g.doc.url), s(g.doc.name) || 'Signed estimate.pdf', tk, o || {}); }
function open(est, o){
  o = Object.assign({}, o); if (!est) return say('Estimate', 'This estimate is not on this computer yet.', { t: 'Close' });
  var e = real(est), id = s(e.id), pg = D.getElementById(ID); if (id && LAST.id === id && Date.now() - LAST.at < 1500 && pg && pg.hasAttribute('data-gc-estpdf')) return pg;   /* the same button pressed twice */
  LAST = { id: id, at: Date.now() }; var tk = ++SEQ; page(titleOf(e), '');
  try {
    if (SIG.cur) SIG.cur(id); var g = id && SIG.info ? SIG.info(e) : null; if (o.doc && !(g && g.doc)) g = Object.assign({ at: s(o.doc.signedAt), by: s(o.doc.signedBy) }, g, { doc: o.doc });   /* the phone found the signed paper by the job's Files */
    if (g && g.doc && (s(g.doc.ref) || s(g.doc.dataUrl || g.doc.url))) return signedDoc(e, g, tk, o);
    if (g) o.note = 'Marked signed, but the signed paper is not on file. This is the estimate as it is now.';
    var P = W._gcEstPdf, v = id && P && P.current ? P.current(e) : null;
    if (v && P.view) return file(e, 'The PDF that was sent', 'The PDF that was sent', v.ref, s(v.name) || 'Estimate.pdf', tk, o, function(){ return P.view(id); });
    if (o.current || o.paper) return now(e, o, tk);
    return copies(e).then(function(L){ if (tk !== SEQ || !D.getElementById(ID)) return null; return !L.length ? now(e, o, tk) : L.length === 1 ? openCopy(e, L[0], o, tk) : pick(e, L, o); }).catch(function(x){ return stop(e, x, o); });
  } catch (x) { return stop(e, x, o); }
}
function stop(e, x, o){ warn(x); return say(titleOf(e), 'The PDF could not be opened.', { t: 'Try again', f: function(){ LAST.id = ''; open(e, o); } }, can() ? openEst(e, o) : null); }
function openId(id, o){
  var e = find(id); if (e) return open(e, o);
  var tk = ++SEQ; page('Estimate', '');   /* the lists are still being read (the page was just opened) */
  return idb('estimates').then(function(L){ if (tk !== SEQ || !D.getElementById(ID)) return null; var x = newest(s(id), [L]) || find(id); return x ? open(x, o) : say('Estimate', 'This estimate is not on this computer yet.', { t: 'Try again', f: function(){ openId(id, o); } }); });
}
/* the builder before its first save: what is on the screen */
function builder(){
  var f = function(i){ var x = D.getElementById(i); return x ? s(x.value) : ''; }, L = []; try { L = Array.isArray(lines) ? lines : []; } catch (e) {}
  var e = { id: '', name: f('ej-name') || 'New estimate', num: f('ej-num'), client: f('ej-gc'), gc: f('ej-gc'), address: f('ej-address'), estimator: f('ej-est'), date: f('ej-date'), notes: f('ej-notes'), lines: L.slice() };
  try { e.scope = Object.assign({}, scope); } catch (x) {} try { e.settings = Object.assign({}, settings); } catch (x) {} try { e.totalCharge = L.reduce(function(a, l){ return a + lineCharge(l); }, 0); } catch (x) {}
  return e;
}
W._gcEstPdfOpen = function(est, o){ return Promise.resolve(open(est, o)); }; W._gcEstPdfOpen.__gcEstPdf = true;
W._gcEstPdfOpenId = function(id, o){ return Promise.resolve(openId(id, o)); };
if (sigOpen) SIG.open = function(id){ var e = id && typeof id === 'object' ? id : find(id), g = SIG.info(id); if (!g || !g.doc || !(s(g.doc.ref) || s(g.doc.dataUrl || g.doc.url))) return sigOpen.apply(SIG, arguments); LAST.id = ''; signedDoc(e || { id: s(id), name: 'Estimate' }, g, ++SEQ); return true; };

/* ── 🖨 Print, 📄 PDF from a template, 📃 GrayCo proposal (⋯ More): no lines → said; the page in the CRM, never a pop-up window a browser can block ── */
function has(){ var e = builder(); if (!empty(e)) return true; noLines(e, { current: true }); return false; }
function inPage(name){
  var f = W[name]; if (typeof f !== 'function' || f.__pdfdoor) return;
  W[name] = function(){
    var o = W.open, h = '', w = { closed: false, opener: W, focus: function(){}, close: function(){}, print: printFrame, document: { open: function(){ h = ''; }, write: function(){ h += [].join.call(arguments, ''); }, close: function(){ ++SEQ; paper(builder(), 'As it is now · ' + day(new Date().toISOString()), h, '', { current: true }); } } };
    W.open = function(){ return w; }; try { return f.apply(this, arguments); } finally { W.open = o; }
  };
  W[name].__pdfdoor = true;
}
inPage('printEst'); inPage('_estPrintablePDF');
['printEst', 'saveEstPDF', 'gcMakeProposal'].forEach(function(n){ var f = W[n]; if (typeof f !== 'function') return; W[n] = function(){ if (!W._gcEstWait || !W._gcEstWait.of || !arr((W._gcEstWait.open() || {}).pbWait).length) { if (!has()) return; } return f.apply(this, arguments); }; W[n].__pdfdoor = true; });

W._gcEstPdfDoor = { open: open, openId: openId, newOne: function(){ return open(builder(), { current: true }); }, upload: function(e){ return file(e, 'The uploaded PDF', 'The PDF this estimate came from', e.sourceRef, s(e.sourceName) || (s(e.name) || 'Estimate') + '.pdf', ++SEQ, {}); }, empty: empty, close: close };
})();
