/* __GC_PATCH_ESTPASTE__ patch ESTPASTE, part 2: "Bring in from Claude" (owner 12/28: "When we get the info from Claude estimate made there … we
   need a spot in CRM to enter it in here so we don't miss exclusions etc … then the [output] needs to be our proposal format").
   (tools/estpaste.js — word for word in index.html; the reader itself is tools/estpaste_core.js)
   1. A paste or a file (PDF, Word, Excel with all its tabs, CSV, a picture) → every part on ONE page to check: job, scope, lines, inclusions,
      exclusions, notes, alternates, allowances, terms — each with its count — and "Not placed yet": what landed nowhere.
   2. The person says once: "Our cost" (our margin goes on) or "Already our price" (nothing goes on). The builder's own math makes the total
      that is shown beside the text's own total before saving.
   3. Saved into the estimate builder (new, added to the open one, or in place of its lines) and out as our own proposal.
   The original stays on the estimate (est.bring, staff only: INTERNAL drops it from every customer copy).
   API: window._gcEstBring = { open({leadId, pid, estId, file, here}), ms, onSave, original, state } */
(function(){
'use strict';
var W = window, D = document; if (W._gcEstBring) return;
var FN = '/.netlify/functions/estimate-read', C = W._gcEstRead, S = null, later = W.setTimeout.bind(W);
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(a){ return Array.isArray(a) ? a : []; }
function warn(e){ try { console.warn('[GC EstBring]', e); } catch (x) {} }
function esc(v){ return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function $(id){ return D.getElementById(id); }
function money(n){ n = +n || 0; return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function r8(n){ return Math.round(n * 1e8) / 1e8; }
function cents(n){ return Math.round(n * 100 + (n < 0 ? -1e-7 : 1e-7)); }
function plural(n, one, many){ return n + ' ' + (n === 1 ? one : (many || one + 's')); }
function crm(){ return W._crm || {}; }
function role(){ try { return s(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) { return ''; } }
function isAdm(){ try { return !!(W.__gcExec && W.__gcExec.me().admin); } catch (e) { return false; } }
function can(){ return isAdm() || /estimat|admin|office|owner|project\s*manager|\bapm\b|assistant\s*p/i.test(role()); }   /* the same people as the quick form and the server reader */
function meName(){ try { return s(W._gcMeNow && W._gcMeNow.name) || s(W._gcDefEstName && W._gcDefEstName()); } catch (e) { return ''; } }
function toast(t, bad){ try { if (W._gcToast) { W._gcToast(t, bad); return; } } catch (e) {} if (S && S.ov) { S.msg = t; } }
/* the builder's own state (classic scripts share these names) */
/* eslint-disable no-undef */
function slot(){ try { return openSlots[activeSlot] || null; } catch (e) { return null; } }
function slotIx(id){ try { return openSlots.findIndex(function(x){ return x && x.slotId === id; }); } catch (e) { return -1; } }
function bl(){ try { return arr(lines); } catch (e) { return []; } }
function rec(){ try { var sl = slot(), id = sl && sl._savedEstId; return id ? arr(estimates).filter(function(e){ return e && e.id === id; })[0] || null : null; } catch (e) { return null; } }
function msOn(){ try { return settings.jobState === 'MS' && !settings.msTaxWaived ? 1 + (settings.msContractorTax || 3.5) / 100 : 1; } catch (e) { return 1; } }
function taxX(){ try { return 1 + (parseFloat(settings.tax) || 0) / 100; } catch (e) { return 1; } }
function val(id){ var e = $(id); return e ? s(e.value) : ''; }

/* ── files → words (tables keep their columns as tabs) ── */
function inflate(b){ if (typeof DecompressionStream !== 'function') return Promise.resolve(null); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function(x){ return new Uint8Array(x); }, function(){ return null; }); }
function unzip(buf, want){   /* by the zip's own list of files, so streamed files with no sizes read too */
  var b = new Uint8Array(buf), v = new DataView(buf), e = b.length - 22, out = {}, jobs = []; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) return Promise.resolve(out);
  var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true), td = new TextDecoder('utf-8');
  for (var i = 0; i < n && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
    var m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), nm = td.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!want.test(nm)) continue; var st = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), data = b.slice(st, st + cs);
    (function(nm, data, m){ jobs.push((m === 0 ? Promise.resolve(data) : inflate(data)).then(function(x){ if (x) out[nm] = td.decode(x); })); })(nm, data, m); }
  return Promise.all(jobs).then(function(){ return out; });
}
function xml(t){ return new DOMParser().parseFromString(String(t || '').replace(/<(\/?)[a-z0-9]+:/gi, '<$1').replace(/\s[a-z0-9]+:([a-z]+=)/gi, ' $1'), 'text/xml'); }
function kids(n, tag){ return Array.prototype.filter.call(n ? n.childNodes : [], function(x){ return x.nodeName === tag; }); }
function xlsx(buf){
  return unzip(buf, /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/).then(function(p){
    var ss = Array.prototype.map.call(xml(p['xl/sharedStrings.xml']).getElementsByTagName('si'), function(si){ return Array.prototype.map.call(si.getElementsByTagName('t'), function(t){ return t.textContent; }).join(''); });
    var rel = {}; Array.prototype.forEach.call(xml(p['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship'), function(r){ rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(?:xl\/)?/, 'xl/'); });
    var tabs = Array.prototype.map.call(xml(p['xl/workbook.xml']).getElementsByTagName('sheet'), function(x){ return { name: s(x.getAttribute('name')), hid: /hidden/i.test(s(x.getAttribute('state'))), path: rel[x.getAttribute('id')] }; }).filter(function(x){ return x.path && p[x.path]; });
    if (!tabs.length) tabs = Object.keys(p).filter(function(k){ return /worksheets\//.test(k); }).sort().map(function(k){ return { name: '', path: k }; });
    var hid = tabs.filter(function(t){ return t.hid; }).map(function(t){ return t.name; });
    return { text: tabs.filter(function(t){ return !t.hid; }).map(function(t){
      var rows = Array.prototype.map.call(xml(p[t.path]).getElementsByTagName('row'), function(r){ var out = []; kids(r, 'c').forEach(function(c){
        var m = /^([A-Z]+)/.exec(s(c.getAttribute('r'))), ix = out.length, ty = s(c.getAttribute('t')), v = kids(c, 'v')[0], x = v ? v.textContent : ''; if (m) { ix = 0; for (var k = 0; k < m[1].length; k++) ix = ix * 26 + m[1].charCodeAt(k) - 64; ix--; }
        if (ty === 's') x = ss[+x] || ''; else if (ty === 'inlineStr') x = c.textContent; else if (ty !== 'str' && x && /^-?\d*\.?\d+(?:e-?\d+)?$/i.test(x)) x = String(r8(parseFloat(x)));   /* 1234.5600000001 out of a formula is 1234.56 */
        out[ix] = s(x).replace(/\s*[\r\n\t]+\s*/g, ' '); }); for (var q = 0; q < out.length; q++) if (out[q] == null) out[q] = ''; return out.join('\t'); });
      return (tabs.length > 1 && t.name && !/^sheet\s*\d*$/i.test(t.name) ? '\n## ' + t.name + '\n' : '\n') + rows.join('\n'); }).join('\n'), note: hid.length ? 'Hidden tabs were not read: ' + hid.join(', ') : '' };
  });
}
function docx(buf){
  return unzip(buf, /^word\/(document|numbering)\.xml$/).then(function(p){
    var body = xml(p['word/document.xml']).getElementsByTagName('body')[0], out = [];
    function words(n){ var t = ''; Array.prototype.forEach.call(n.childNodes, function(x){ if (x.nodeName === 't') t += x.textContent; else if (x.nodeName === 'tab') t += '\t'; else if (x.nodeName === 'br') t += '\n'; else if (x.nodeName !== 'del' && x.nodeName !== 'pPr') t += words(x); }); return t; }
    (function walk(n){ Array.prototype.forEach.call(n ? n.childNodes : [], function(x){
      if (x.nodeName === 'p') { var pr = kids(x, 'pPr')[0], st = pr ? s((kids(pr, 'pStyle')[0] || { getAttribute: function(){ return ''; } }).getAttribute('val')) : '', t = words(x); out.push(/^(?:heading|title)/i.test(st) && s(t) ? '## ' + s(t) : pr && kids(pr, 'numPr').length && s(t) ? '- ' + s(t) : t); }
      else if (x.nodeName === 'tbl') { out.push(''); kids(x, 'tr').forEach(function(r){ out.push('| ' + kids(r, 'tc').map(function(c){ return s(words(c)).replace(/\s+/g, ' ').replace(/\|/g, '/'); }).join(' | ') + ' |'); }); out.push(''); }
      else if (x.nodeName === 'sdt' || x.nodeName === 'sdtContent' || x.nodeName === 'body') walk(x); }); })(body);
    return { text: out.join('\n'), note: '' };
  });
}
function pdf(file){   /* columns keep their gaps: a wide gap between two words is a tab */
  var L = W.pdfjsLib; if (!L || L.__gcLocal || !L.getDocument) return Promise.reject(new Error('no pdf reader'));
  return file.arrayBuffer().then(function(b){ return L.getDocument({ data: new Uint8Array(b) }).promise; }).then(function(doc){
    var N = Math.min(doc.numPages, 60), out = [], q = Promise.resolve();
    for (var i = 1; i <= N; i++) (function(i){ q = q.then(function(){ return doc.getPage(i); }).then(function(pg){ return pg.getTextContent(); }).then(function(tc){
      var rows = []; tc.items.forEach(function(t){ if (!s(t.str)) return; var x = t.transform[4], y = t.transform[5], h = Math.abs(t.transform[3]) || t.height || 10, r = rows.filter(function(z){ return Math.abs(z.y - y) < h * 0.45; })[0]; if (!r) rows.push(r = { y: y, c: [] }); r.c.push({ x: x, w: t.width, h: h, t: t.str }); });
      rows.sort(function(a, z){ return z.y - a.y; }); var last = null; rows.forEach(function(r){ r.c.sort(function(a, z){ return a.x - z.x; }); var line = '', end = null; r.c.forEach(function(c){ if (end != null) line += c.x - end > c.h * 1.1 ? '\t' : (c.x - end > c.h * 0.12 && !/\s$/.test(line) ? ' ' : ''); line += c.t; end = c.x + c.w; }); if (last != null && last - r.y > (r.c[0].h || 10) * 2.2) out.push(''); out.push(line); last = r.y; }); out.push(''); }); })(i);
    return q.then(function(){ return { text: out.join('\n'), note: doc.numPages > N ? 'Only the first ' + N + ' of ' + doc.numPages + ' pages were read.' : '' }; });
  });
}
/* a slow signal: the reader gets its time, then the page goes on without it (what it would have placed is listed for the person) */
function inTime(p, ms){ return new Promise(function(res, rej){ later(function(){ rej(new Error('the signal is slow')); }, ms); p.then(res, rej); }); }
function ask(body){ return inTime(W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json(); }).then(function(j){ if (j && j.ok && j.read && !/^(nokey|err)$/.test(s(j.read.state))) return j.read; throw new Error(s(j && (j.error || (j.read && j.read.why))) || 'The reader did not answer.'); }), body.what === 'place' ? 9000 : 75000); }
function b64(f){ return f.arrayBuffer().then(function(b){ var u = new Uint8Array(b), t = ''; for (var i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); }); }
function seen(o, what){ return ask(Object.assign({ what: 'copy' }, o)).then(function(r){ if (!s(r.text)) throw new Error('no words'); return { text: r.text, note: what + ' was read by the reader: check the numbers.' + (arr(r.unreadable).length ? ' It could not read: ' + r.unreadable.join('; ') : ''), seen: true }; }, function(e){ return { text: '', note: what + ' could not be read now (' + s(e && e.message) + '). The file is kept on the estimate; paste its words above.' }; }); }
function fileWords(f){
  var n = s(f.name), ext = (/\.([a-z0-9]+)$/i.exec(n) || [])[1] || '', t = s(f.type), A = W._gcEstAny; ext = ext.toLowerCase();
  if (/^image\//.test(t) || /^(png|jpe?g|webp|gif|heic|heif|bmp)$/.test(ext)) return Promise.resolve(A && A.shrink ? A.shrink(f) : f).catch(function(){ return f; }).then(function(x){ if (x && x.data) return seen({ image: { media: x.media || 'image/jpeg', data: x.data }, name: n }, 'The picture'); if (!x) x = f; return b64(x).then(function(d){ return seen({ image: { media: x.type || 'image/jpeg', data: d }, name: n }, 'The picture'); }); });
  if (/^xls[xm]$/.test(ext)) return f.arrayBuffer().then(xlsx); if (ext === 'docx') return f.arrayBuffer().then(docx);
  if (/^(csv|tsv|txt|md|text)$/.test(ext) || /^text\//.test(t)) return f.text().then(function(x){ return { text: ext === 'csv' || /csv/.test(t) ? C.csv(x) : x, note: '' }; });
  if (ext === 'pdf' || /pdf/.test(t)) { var EI = W._gcEstin && W._gcEstin._t;
    return pdf(f).catch(function(){ return EI && EI.fileText ? Promise.resolve(EI.fileText(f)).then(function(x){ return { text: typeof x === 'string' ? x : s(x && x.text), note: '' }; }) : { text: '', note: '' }; })
      .then(function(r){ return s(r.text).replace(/\s/g, '').length >= 40 ? r : b64(f).then(function(d){ return seen({ pdf: { data: d }, name: n }, 'The scan'); }); }); }
  return Promise.resolve({ text: '', note: 'A ' + (ext ? '.' + ext : '') + ' file cannot be read here (PDF, Word .docx, Excel .xlsx, CSV or a picture works). It is kept on the estimate.' });
}

/* ── opening ── */
function lead(id){ id = s(id); return id ? arr(crm().leads).filter(function(l){ return l && s(l.id) === id; })[0] || null : null; }
function open(ctx){
  if (!can()) return false; if (S && S.ov) close(true);
  ctx = Object.assign({}, ctx || {}); S = { ctx: ctx, step: 'in', text: s(ctx.text), files: ctx.file ? [ctx.file] : [], ui: {} };
  if (ctx.here) { var r = rec(), n = bl().length; S.has = n; S.hereName = (r && s(r.name)) || val('ej-name'); }
  else if (ctx.estId) { var q = arr(crm().estimates).concat(function(){ try { return arr(estimates); } catch (e) { return []; } }()).filter(function(e){ return e && s(e.id) === s(ctx.estId); })[0]; S.has = q ? arr(q.lines).length : 0; S.hereName = s(q && q.name); if (q && W._gcEstSigned && W._gcEstSigned.is(q)) S.signed = true; }
  if (ctx.here && rec() && W._gcEstSigned && W._gcEstSigned.is(rec())) S.signed = true;
  css(); var o = D.createElement('div'); o.id = 'gc-epb'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Add a PDF or text'); D.body.appendChild(o); S.ov = o;
  o.addEventListener('click', onClick); o.addEventListener('input', onInput); o.addEventListener('change', onChange); o.addEventListener('dragover', function(e){ e.preventDefault(); }); o.addEventListener('drop', function(e){ e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); });
  o.addEventListener('paste', function(e){ var f = e.clipboardData && e.clipboardData.files; if (f && f.length && !s(e.clipboardData.getData('text'))) { e.preventDefault(); addFiles(f); } }); o.addEventListener('keydown', function(e){ e.stopPropagation(); });
  paint(); if (ctx.file) go(); return true;
}
function addFiles(L){ if (!S || S.step !== 'in') return; Array.prototype.forEach.call(L || [], function(f){ S.files.push(f); }); S.msg = ''; paint(); }
function close(quiet){ if (!S) return; var x = S; if (x.ov) x.ov.remove(); var gone = x.made && x.step !== 'done', E3 = W._gcEST3, end = function(){ try { if (E3 && E3.drop) E3.drop(); } catch (e) { warn(e); } }; if (gone) { end(); dropSlot(x.made, x.before); end(); } S = null; if (!quiet && gone) try { E3.toList(); } catch (e) { warn(e); } }   /* end(): the editing session was the dropped estimate's; the list must not save the one before it (or give it this lead) */
function dropSlot(id, back){   /* nothing was saved: the tab made for it goes away */
  try { var i = slotIx(id); if (i < 0) return; var sl = openSlots[i]; if (sl._savedEstId) return; if (sl._draftId) { estimates = estimates.filter(function(e){ return e.id !== sl._draftId; }); }
    if (openSlots.length > 1) { activeSlot = i; W.closeSlot(i, { stopPropagation: function(){} }); var b = slotIx(back); if (b >= 0 && b !== activeSlot) W.switchSlot(b); } else { ['ej-name', 'ej-gc', 'ej-address'].forEach(function(k){ if ($(k)) $(k).value = ''; }); W.clearAll && W.clearAll(); } } catch (e) { warn(e); }
}
function go(){
  if (!S || S.busy) return; var ta = $('gc-epb-t'); if (ta) S.text = ta.value; if (!s(S.text) && !S.files.length) { S.msg = 'Paste the answer or add a file first.'; paint(); return; }
  if (S.has && !S.ctx.how && !S.how) { S.msg = 'First choose: add to the lines that are there, or replace them.'; paint(); return; }
  var sig = [S.text, S.how || S.ctx.how || ''].concat(S.files.map(function(f){ return f.name + '|' + f.size + '|' + f.lastModified; })).join('\n'); if (S.R && S.sig === sig && (!S.made || slotIx(S.slot) >= 0)) { S.step = 'review'; S.msg = ''; S.sure = false; paint(); return; }   /* back to the text and forward again: what was typed on the check page is still there */
  if (S.R && S.made) [['job', 'ej-name'], ['customer', 'ej-gc']].forEach(function(x){ var e = $(x[1]); if (e && s(e.value) && s(e.value) === s(S.R.fields[x[0]])) e.value = ''; });
  S.busy = 'Reading…'; S.msg = ''; S.sure = false; S.readerOff = false; var run = S.run = (S.run || 0) + 1, me = S, notes = [], on = function(){ return S === me && me.run === run && !!me.busy; }; paint();
  Promise.all(S.files.map(function(f){ return fileWords(f).catch(function(e){ warn(e); return { text: '', note: s(f.name) + ' could not be read. It is kept on the estimate.' }; }); })).then(function(W0){
    if (!on()) return; var isCsv = C.looksCsv(S.text);
    var txt = [isCsv ? C.csv(S.text) : S.text].concat(W0.map(function(x){ if (x.note) notes.push(x.note); return x.text; })).filter(s).join('\n\n'); S.words = txt; S.notes = notes;
    if (!s(txt)) { S.busy = ''; S.msg = notes.join(' ') || 'There are no words in it.'; paint(); return; }
    var R = C.read(txt), L = R.left.filter(function(x){ return !x.net && !C.chatter(x.t) && x.t.split(' ').length > 2; });
    var more = R.how === 'layout' || !L.length || W.navigator.onLine === false ? Promise.resolve() : ask({ what: 'place', text: L.slice(0, 80).map(function(x){ return x.t.replace(/\s+/g, ' ').slice(0, 400); }).join('\n') }).then(function(r){ placeAll(R, L, r); }, function(e){ warn(e); if (on()) S.readerOff = true; });
    return more.then(function(){ if (!on()) return; return ensureSlot().then(function(){ if (!on()) return; me.sig = sig; review(R); }); });
  }).catch(function(e){ warn(e); if (on()) { S.busy = ''; S.msg = 'It could not be read: ' + s(e && e.message) + '. Nothing was changed.'; paint(); } });
}
function placeAll(R, L, r){   /* the server's reader said where the leftovers go; its numbers were checked against the same line */
  var n = 0, map = { exclusion: 'exc', inclusion: 'inc', note: 'notes', scope: 'scope', payment: 'pay', duration: 'dur' };
  arr(r && r.places).forEach(function(p){ var x = L[p.n]; if (!x) return; if (map[p.part]) C.addTo(R[map[p.part]], x.t); else if (p.part === 'line') R.lines.push(C.done({ sec: '', area: '', desc: p.desc || x.t, qty: p.qty, unit: p.unit, price: p.unitPrice, total: p.total, type: '', note: '' }, x.t)); else if (p.part === 'alternate' || p.part === 'allowance') R.alts.push({ kind: p.part === 'allowance' ? 'allow' : 'alt', t: p.desc || x.t, amt: p.total, add: false, src: x.t }); else return; R.left = R.left.filter(function(y){ return y !== x; }); n++; });
  R.placed = n;
}
function wait(ok, ms){ return new Promise(function(res, rej){ var t0 = Date.now(); (function f(){ var x = false; try { x = ok(); } catch (e) {} if (x) return res(x); if (Date.now() - t0 > ms) return rej(new Error('the estimate builder did not open')); later(f, 60); })(); }); }
function ensureSlot(){
  var me = S, c = S.ctx, E3 = W._gcEST3; if (S.made && slotIx(S.made) >= 0) { if ((slot() || {}).slotId !== S.made) W.switchSlot(slotIx(S.made)); S.slot = S.made; return Promise.resolve(); } if (c.here) { S.slot = (slot() || {}).slotId; return Promise.resolve(); }
  if (c.estId) { E3.open(c.estId, { full: true }); return wait(function(){ var x = slot(); return x && s(x._savedEstId) === s(c.estId) && $('ej-name'); }, 20000).then(function(){ me.slot = slot().slotId; }); }
  var had = {}; try { openSlots.forEach(function(x){ had[x.slotId] = 1; }); S.before = (slot() || {}).slotId || ''; } catch (e) { S.before = ''; }
  var l = lead(c.leadId) || {}; E3.newEst(s(c.pid), { full: true, leadId: s(c.leadId), name: s(c.name) || s(l.name), client: s(c.client) || s(l.dueToCompany) || s(l.client) || s(l.contactName) || s(l.contact), address: s(c.address) || s(l.address), phone: s(c.phone) || s(l.phone), due: s(c.due) || s(l.bidDue).slice(0, 10) });
  return wait(function(){ var x = slot(); return x && x._gcNew && !had[x.slotId] && $('ej-name'); }, 20000).then(function(){ me.slot = me.made = slot().slotId; if (S !== me) dropSlot(me.made, me.before); });   /* closed while it was opening: no empty tab stays */
}

/* ── the page to check ── */
var FL = [['job', 'Job name', 'ej-name'], ['customer', 'Customer / GC', 'ej-gc'], ['contact', 'Contact', 'ej-subto-contact'], ['phone', 'Phone', 'ej-cphone'], ['email', 'E-mail', 'ej-subto-email'], ['address', 'Job address', 'ej-address'], ['due', 'Due date', 'ej-due']];
var LI = [['inc', 'Inclusions', 'inclusion'], ['exc', 'Exclusions', 'exclusion'], ['notes', 'Notes and clarifications', 'note']];
function review(R){
  S.busy = ''; S.step = 'review'; S.R = R; S.price = R.prices || ''; S.pick = null; S.tax = R.taxIn; S.f = {}; S.said = {}; if (S.has && !S.how) S.how = S.ctx.how;
  FL.forEach(function(x){ var now = val(x[2]), t = s(R.fields[x[0]]); if (!now && x[0] === 'contact') now = val('ej-cphone') && ''; S.f[x[0]] = now || t; if (now && t && C.flat(now) !== C.flat(t)) S.said[x[0]] = t; });
  if (S.made) { [['job', 'ej-name'], ['customer', 'ej-gc']].forEach(function(x){ if ($(x[1]) && !val(x[1]) && S.f[x[0]]) $(x[1]).value = S.f[x[0]]; }); try { renderSummary(); if (W._gcEstTypes) W._gcEstTypes.autoMargin(); } catch (e) { warn(e); } var me = S; later(function(){ if (S === me && S.step === 'review') paint(); }, 60); }   /* the job or lead of that name says the kind of job (its margin) */
  S.rows = R.lines.map(function(l, i){ return Object.assign({}, l, { k: 'r' + i }); }); S.nk = S.rows.length;
  S.adders = R.adders.filter(function(a){ return a.v; }).map(function(a){ return Object.assign({ use: '' }, a); });
  S.t = { scope: R.scope.join('\n'), pay: R.pay.join('\n'), dur: R.dur.join('\n'), addn: R.addn.join('\n'), staff: R.staff.join('\n') }; LI.forEach(function(x){ S.t[x[0]] = R[x[0]].join('\n'); });
  S.alts = R.alts.map(function(a){ return Object.assign({ print: true }, a); }); S.left = R.left.map(function(x){ return x.t; }); S.std = {}; S.type = val('ej-type'); if (S.f.address && S.f.address !== val('ej-address')) setAddr();
  if (S.price) pickKind();
  if (S.has && S.how === 'add') { var have = {}, bare = function(d){ return s(d).replace(/\s*[(@–-]*\s*\$\s?[\d.,]+k?(?:\s*\/\s*\w+)?\)?/gi, ''); }; bl().forEach(function(l){ have[keyOf(l)] = 1; }); S.rows.forEach(function(r){ if (have[keyOf(r)] || have[keyOf(Object.assign({}, r, { desc: bare(r.desc) }))]) { r.dup = true; r.skip = true; } }); }
  paint(); var o = S.ov.querySelector('.bd'); if (o) o.scrollTop = 0;
}
function keyOf(l){ return C.flat(l.desc).replace(/ (?:material|labor|equipment)$/, '') + '|' + (+l.qty || (l.total != null && l.qty == null ? 1 : 0)); }
/* a text with two prices per line: the person's pick fills the totals; a cost and a price column go with "Our cost" / "Already our price" */
function pickCol(i){ S.pick = i; S.rows.forEach(function(r){ if (!r.ch) return; r.total = r.ch[i] == null ? null : r.ch[i]; r.lump = r.qty != null; r.price = r.total != null && r.qty ? r8(r.total / r.qty) : null; r.noPrice = r.total == null; r.parts = null; delete r.off; }); }
function pickKind(){ var X = S.R.choice; if (!X) return; X.cols.forEach(function(c, i){ if (c.kind && c.kind === S.price) pickCol(i); }); }
function setAddr(){ try { var a = $('ej-address'); if (a) { a.value = S.f.address; if (W.detectJobState) W.detectJobState(S.f.address); } } catch (e) { warn(e); } }
function list(t){ return String(t || '').split('\n').map(function(x){ return s(x).replace(/^[-•*]\s+/, ''); }).filter(Boolean); }
function live(){ return S.rows.filter(function(r){ return !r.skip; }); }
function rowAmt(r){ return r.incl || r.total == null || r.noQty ? 0 : r.total; }
function sumRows(){ return r8(live().reduce(function(a, r){ return a + rowAmt(r); }, 0) + S.alts.reduce(function(a, x){ return a + (x.add && x.amt != null ? x.amt : 0); }, 0)); }
function spread(){ return S.price !== 'sell' ? 0 : S.adders.reduce(function(a, x){ return a + (x.use === 'in' ? x.v : 0); }, 0); }
/* the lines as the builder takes them. Sell: the price itself, nothing on top. Cost: our margin (and the taxes) by the builder. */
function build(){
  var sell = S.price === 'sell', out = [], base = sumRows(), sp = spread(), k = base ? (base + sp) / base : 1, ms = msOn(), tx = taxX(), run = 0; S.chk = 0; var L = live().map(function(r){ return { r: r, a: rowAmt(r) }; });
  S.alts.forEach(function(x){ if (x.add && x.amt != null) L.push({ r: { desc: x.t, sec: x.kind === 'allow' ? 'Allowances' : 'Alternates', qty: 1, unit: 'LS', total: x.amt, price: x.amt, type: '', note: x.note || '', alt: true }, a: x.amt }); });
  var last = -1; L.forEach(function(z, i){ if (z.a) last = i; });
  L.forEach(function(z, i){
    var r = z.r, amt = z.a, q = r.qty != null && +r.qty !== 0 ? +r.qty : 1; if (sp && amt) { amt = i === last ? (cents(base + sp) - run) / 100 : cents(amt * k) / 100; run += cents(amt); }
    var note = [s(r.note), r.off != null ? 'the text writes ' + money(r.total) + ' for this line; ' + r.qty + ' × ' + r.price + ' is ' + money(r.off) : ''].filter(Boolean).join(' · '), one = function(part, a){
      var ty = sell ? 'sub' : (part || (r.type === 'other' ? '' : r.type) || 'sub'), uc = a / q; if (!sp && r.price != null && !part && r.off == null && !r.lump && Math.abs(q * r.price - a) < 0.011) uc = r.price; if (r.noQty) uc = r.price; else S.chk += uc * q;   /* a unit price is used only when it makes the line's amount */
      var o = { id: uidx(), desc: desc(r) + (part && r.parts ? ' – ' + part : ''), qty: r.noQty ? 0 : q, unit: s(r.unit), cat: cat(r), type: ty, mult: sell ? '1' : 'type', calcNote: note, supplier: '', src: 'bring' };
      if (r.noQty) o.noQty = true; if (r.incl) { o.incl = true; o.cost = 0; o.calcNote = [note, 'included, no price'].filter(Boolean).join(' · '); return o; } if (r.noPrice || (r.total == null && !r.noQty)) { o.unpriced = true; o.cost = 0; return o; }
      if (sell) { o.bringPrice = uc; o.kind0 = r.type || ''; o.cost = r8(uc / ms); o.bringCost = o.cost; } else o.cost = ty === 'material' && S.tax === true ? r8(uc / tx) : r8(uc); return o; };
    if (!sell && r.parts && !sp) Object.keys(r.parts).forEach(function(p){ out.push(one(p, r.parts[p])); }); else out.push(one('', amt));
  });
  return out;
}
function uidx(){ try { return uid(); } catch (e) { return 'b' + Math.random().toString(36).slice(2, 10); } }
var CATS = ['General', 'Framing', 'Drywall', 'Flooring', 'Tile & Bath', 'Ceilings', 'Insulation', 'Roofing', 'Paint', 'Concrete', 'Masonry', 'Windows & Doors', 'Electrical', 'Plumbing', 'HVAC', 'Demolition', 'Gutters', 'Landscaping', 'Cabinets', 'Siding'];
function cat(r){ var c = s(r.sec).replace(/^(?:division|div\.?|csi)?\s*[\d. ]{1,9}\s*[-–—:.)]*\s*(?=[a-z])/i, '').replace(/\s*:$/, '').slice(0, 60); if (!c || C.staffOnly(c)) return 'General'; if (c === c.toUpperCase() && c.length > 4) c = c.charAt(0) + c.slice(1).toLowerCase(); return CATS.filter(function(x){ return C.flat(x) === C.flat(c); })[0] || c; }
function desc(r){ var d = s(r.desc).replace(/\s+/g, ' '); if (S.price !== 'sell') d = d.replace(/\s*[(@–-]*\s*\$\s?[\d.,]+k?(?:\s*\/\s*\w+)?\)?/gi, '').trim() || d.replace(/\$\s?[\d.,]+k?/gi, '').trim(); return d.replace(/\s*[(\[–-]?\s*\b(?:claude|chat ?gpt)\b[^)\]]*[)\]]?/gi, '').trim() || 'Work item'; }
/* what the builder will make of them, worked out by the builder's own math on a copy (nothing is drawn or kept) */
function preview(){
  var P = { lines: lines, jobMult: jobMult }, sl = slot(), out = { total: 0, cost: 0, m: 0 };
  try {
    var B = build(); lines = (S.how === 'add' ? P.lines : []).concat(B); if (sl && !sl._savedEstId && !sl._priceByHand && !sl._pinned && !useOvr) { var ty = val('ej-type'); if (ty === 'Commercial') jobMult = _gcComMult(); else if (W._gcEstTypes) jobMult = W._gcEstTypes.multFor(ty); }
    var add = function(L, f){ return L.reduce(function(a, l){ return a + f(l); }, 0); }; out.total = add(lines, lineCharge); out.mine = add(B, lineCharge); out.cost = add(B, lineBaseCost); out.raw = add(B, function(l){ return l.cost * l.qty; }); out.n = B.length; out.exact = Math.abs(S.chk - sumRows() - spread()) < 0.02; out.m = out.mine ? 1 - out.cost / out.mine : 0;
  } catch (e) { warn(e); } finally { lines = P.lines; jobMult = P.jobMult; }
  return out;
}
/* what stays with the staff although it was in a printed part: words that name our costs, margin or the chat; and, when the prices are our cost, any amount */
function clip(part, t){   /* our cost: the words print, the amount in them does not */
  if (S.price === 'sell' || !C.money(t).length) return t; var u = s(t.replace(/\s*\([^()]*\$[^()]*\)/g, '')); if (C.money(u).length) { if (part !== 'exc' && part !== 'inc') return ''; u = u.split(/[,;:]\s+|\s+[–—-]\s+/).filter(function(x){ return !C.money(x).length; }).join(', '); } u = s(u.replace(/[\s,;:–—-]+$/, '')); return u.replace(/[^a-z]/gi, '').length > 2 && !C.money(u).length ? u : '';
}
function held(part){ return list(S.t[part]).filter(function(t){ return C.secret(t) || !clip(part, t); }); }
function clipped(part){ return list(S.t[part]).filter(function(t){ var c = clip(part, t); return !C.secret(t) && c && c !== t; }); }
function printed(part){ return list(S.t[part]).filter(function(t){ return !C.secret(t); }).map(function(t){ return clip(part, t); }).filter(Boolean); }
/* what reads like "we do not do this" but stands somewhere else: the page asks, one tap moves it */
function suspects(){
  var out = [], X = list(S.t.exc).map(C.flat), has = function(t){ var k = C.flat(t); return X.some(function(x){ return x.indexOf(k) >= 0 || k.indexOf(x) >= 0 || x.indexOf(': ') > 0; }); };
  live().forEach(function(r){ var bit = s(r.desc).split(/[;(),]\s*|\s+[–—-]\s+/).filter(C.exLike), al = bit.length && bit.every(function(b){ var k = C.flat(b).replace(/^(?:excludes|excluding|excluded|excl) /, ''); return X.some(function(x){ return x.indexOf(k) >= 0; }); }); if (C.exLike(r.desc) && !al && !has(r.desc)) out.push({ w: 'row', k: r.k, t: s(r.desc), priced: r.total != null }); });
  [['scope', 'the scope'], ['staff', 'the staff notes'], ['inc', 'the inclusions']].forEach(function(z){ list(S.t[z[0]]).forEach(function(t){ if (C.exLike(t) && !has(t) && !/\d\s*%|\btax\b|\bverify\b/i.test(t)) out.push({ w: z[0], t: t, where: z[1] }); }); });
  return out.filter(function(z){ return !(S.fine || {})[z.w + z.t]; });
}
function altText(a){ var k = a.kind === 'allow' ? (a.add || a.within ? 'Allowance in this price' : 'Allowance, not in this price') : (a.add ? 'Alternate in this price' : 'Alternate, not in this price'), t = desc({ desc: s(a.t).replace(/^\(?(?:(?:add|deduct(?:ive)?|additive|voluntary|bid)\s+)?alt(?:ernate|\.)?(?![a-z])\s*(?:#|no\.?)?\s*\d*\s*[:–—-]?\s*/i, '') || a.t }); return k + ': ' + t + (S.price === 'sell' && a.amt != null ? ' – ' + (a.amt < 0 ? 'deduct ' : a.add ? '' : 'add ') + money(Math.abs(a.amt)) : a.add ? '' : ' – price on request'); }
function stdList(){ try { var T = W._gcPropTerms, e = rec() || { id: 'builder', name: S.f.job, jobType: val('ej-type'), lines: [], proposalTemplate: val('ej-ptpl'), address: S.f.address }; return arr(T.state(Object.assign({}, e, { propTerms: null }), '').items).filter(function(x){ return x.sect === 'excl' && (x.on || x.fits !== false) && !x.added; }); } catch (e) { warn(e); return []; } }

/* ── drawing ── */
function css(){
  if ($('gc-epb-css')) return; var o = '#gc-epb', st = D.createElement('style'); st.id = 'gc-epb-css';
  st.textContent = o + '{position:fixed;inset:0;z-index:2147482000;background:#f4f5f7;color:#111827;font:14px Inter,-apple-system,Arial,sans-serif;display:flex;flex-direction:column}' + o + ' *{box-sizing:border-box}' +
    o + ' .hd{display:flex;align-items:center;gap:10px;padding:10px 18px;background:#fff;border-bottom:1px solid #e5e7eb}' + o + ' .hd h2{margin:0;font-size:18px;color:#111827;flex:1;min-width:0}' + o + ' .bd{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}' + o + ' .in{max-width:1240px;margin:0 auto;padding:16px 18px 30px}' +
    o + ' .ft{background:#fff;border-top:1px solid #e5e7eb;padding:10px 18px;padding-bottom:calc(10px + env(safe-area-inset-bottom))}' + o + ' .ft>div{max-width:1240px;margin:0 auto;display:flex;gap:8px 18px;align-items:center;flex-wrap:wrap}' +
    o + ' .cd{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin:0 0 12px}' + o + ' .cd h3{margin:0 0 8px;font-size:15px;color:#111827}' + o + ' .cd h3 small,' + o + ' .mu{font-weight:500;font-size:12.5px;color:#4b5563}' + o + ' .bad{color:#b42318}' + o + ' .wn{background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:8px;padding:8px 10px;margin:8px 0;font-size:13px}' + o + ' .ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;border-radius:8px;padding:8px 10px;margin:8px 0;font-size:13px}' +
    o + ' button{min-height:40px;padding:7px 14px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#111827;font:600 14px Inter,Arial,sans-serif;cursor:pointer}' + o + ' button.go{background:#15803d;border-color:#15803d;color:#fff;min-height:46px;font-size:15px}' + o + ' button:disabled{opacity:.5;cursor:default}' + o + ' button.sm{min-height:34px;padding:4px 10px;font-size:13px}' + o + ' button.x{border:0;background:none;color:#6b7280;padding:4px 8px}' +
    o + ' input,' + o + ' select,' + o + ' textarea{width:100%;min-height:38px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#111827;font:14px Inter,Arial,sans-serif}' + o + ' textarea{resize:vertical;line-height:1.5}' + o + ' input[type=checkbox],' + o + ' input[type=radio]{width:20px;height:20px;min-height:0;flex:0 0 auto;margin:0}' + o + ' label{display:block;font-size:12.5px;color:#374151;font-weight:600}' +
    o + ' .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}' + o + ' .pk{display:flex;gap:10px;align-items:flex-start;border:1px solid #cbd5e1;border-radius:10px;padding:11px 12px;font-size:14px;font-weight:600;cursor:pointer;color:#111827}' + o + ' .pk small{display:block;font-weight:500;color:#4b5563;font-size:12.5px;margin-top:2px}' + o + ' .pk.on{border-color:#166534;background:#f0fdf4}' +
    o + ' .ch{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}' + o + ' .ch button{min-height:34px;padding:4px 11px;border-radius:99px;font-size:13px}' + o + ' .ch .no{color:#b42318;border-color:#fecaca;background:#fff}' +
    o + ' .ln{display:grid;grid-template-columns:minmax(90px,.9fr) minmax(200px,3fr) 92px 78px 118px 124px 104px 36px;gap:6px;align-items:start;padding:6px 0;border-top:1px solid #f1f5f9}' + o + ' .ln.h{border:0;padding:0;font-size:12px;color:#4b5563;font-weight:600}' + o + ' .ln .n{grid-column:2/-1;font-size:12.5px;color:#92400e;margin-top:-2px}' + o + ' .ln input[data-c=qty],' + o + ' .ln input[data-c=price],' + o + ' .ln input[data-c=total]{text-align:right}' + o + ' .ln.sk{opacity:.5}' + o + ' .ln .lb{display:none}' +
    o + ' .lf{border-top:1px solid #f1f5f9;padding:9px 0}' + o + ' .lf p{margin:0 0 6px;line-height:1.45;overflow-wrap:anywhere}' + o + ' .lf div{display:flex;flex-wrap:wrap;gap:6px}' + o + ' .tt b{font-size:17px}' + o + ' .tt{line-height:1.35}' + o + ' .dz{border:2px dashed #cbd5e1;border-radius:12px;padding:16px;text-align:center;background:#fff;margin-top:10px}' + o + ' .fl{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0}' + o + ' pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:10px;font:12.5px ui-monospace,Menlo,monospace;max-height:55vh;overflow:auto}' +
    'html:has(#gc-epb) #_gcHelpWelcome{display:none!important}@media(max-width:760px){' + o + ' .in{padding:12px 12px 24px}' + o + ' .hd,' + o + ' .ft{padding-left:12px;padding-right:12px}' + o + ' input,' + o + ' select,' + o + ' textarea{font-size:16px}' + o + ' .ln{grid-template-columns:1fr 1fr;padding:10px 0}' + o + ' .ln.h{display:none}' + o + ' .ln .lb{display:block;font-size:11.5px;color:#4b5563;font-weight:600}' + o + ' .ln .w{grid-column:1/-1}' + o + ' .ln .n{grid-column:1/-1}' + o + ' .ft .go{flex:1 1 100%}' + o + ' .tt b{font-size:15px}' + o + ' .ft .tt{flex:1 1 44%}' + o + ' .ft>div{gap:4px 12px}}';
  (D.head || D.documentElement).appendChild(st);
}
function paint(){
  if (!S || !S.ov) return; try { S.at = { st: history.state, url: location.href }; } catch (e) {} var b = S.ov.querySelector('.bd'), top = b && S.shown === S.step ? b.scrollTop : 0, h = S.step === 'in' ? inHtml() : S.step === 'review' ? revHtml() : S.step === 'done' ? doneHtml() : S.step === 'orig' ? origHtml() : '';
  S.ov.innerHTML = '<div class="hd"><h2>' + (S.step === 'orig' ? 'The original' : S.step === 'done' ? 'Saved' : 'Add a PDF or text') + (S.hereName && S.step === 'in' ? ' <span class="mu">to ' + esc(S.hereName) + '</span>' : '') + '</h2>' + (S.step === 'review' ? '<button type="button" data-b="back" style="margin-right:8px">Back to the text</button>' : '') + '<button type="button" data-b="x">' + (S.step === 'review' ? 'Cancel' : 'Close') + '</button></div><div class="bd"><div class="in">' + h + '</div></div>' + (S.step === 'review' ? '<div class="ft"><div id="gc-epb-sum"></div></div>' : '');
  b = S.ov.querySelector('.bd'); if (b) b.scrollTop = top; S.shown = S.step; if (S.step === 'review') sum();
}
function inHtml(){
  if (S.signed) return '<div class="cd"><h3>This estimate is signed</h3>A signed estimate is not changed. Make a change order for new work.<div style="margin-top:12px"><button type="button" class="go" data-b="co">Make a change order</button></div></div>';
  var hw = S.how || S.ctx.how;
  return (S.has ? '<div class="cd"><h3>This estimate has ' + plural(S.has, 'line') + ' already</h3><div class="g"><label class="pk' + (hw === 'add' ? ' on' : '') + '"><input type="radio" name="epb-how" value="add"' + (hw === 'add' ? ' checked' : '') + '><span>Add to them<small>The same line twice is left out.</small></span></label><label class="pk' + (hw === 'replace' ? ' on' : '') + '"><input type="radio" name="epb-how" value="replace"' + (hw === 'replace' ? ' checked' : '') + '><span>Replace the lines<small>The old version stays under Versions.</small></span></label></div></div>' : '') +
    '<div class="cd"><h3>Paste the text</h3><div class="mu" style="margin-bottom:8px">Any order is fine. Nothing is saved until you check it on the next page.</div><textarea id="gc-epb-t" rows="11" placeholder="Paste here" aria-label="Paste the text">' + esc(S.text) + '</textarea>' +
    '<div class="dz"><button type="button" data-b="file">Add a PDF</button><input type="file" id="gc-epb-f" multiple hidden accept=".pdf,.docx,.xlsx,.xlsm,.csv,.tsv,.txt,.md,image/*">' + S.files.map(function(f, i){ return '<div class="fl"><span>' + esc(f.name) + '</span><button type="button" class="sm" data-b="nofile" data-i="' + i + '">Remove</button></div>'; }).join('') + '<div class="mu" style="margin-top:6px">or drop it here</div></div>' +
    (S.msg ? '<div class="wn" role="alert">' + esc(S.msg) + '</div>' : '') + '<div style="margin-top:12px"><button type="button" class="go" data-b="read"' + (S.busy ? ' disabled' : '') + '>' + (S.busy || 'Read it') + '</button></div></div>';
}
function rowHtml(r){
  var inp = function(c, v, a){ return '<input data-c="' + c + '" value="' + esc(v == null ? '' : v) + '" ' + (a || '') + '>'; }, n = [];
  if (r.dup) n.push('This line is on the estimate already. <button type="button" class="sm" data-b="dup">' + (r.skip ? 'Add it anyway' : 'Leave it out') + '</button>');
  if (r.parts) n.push('<span style="color:#4b5563">' + Object.keys(r.parts).map(function(k){ return (k === 'sub' ? 'Sub' : k.charAt(0).toUpperCase() + k.slice(1)) + ' ' + money(r.parts[k]); }).join(' · ') + '</span>');
  if (r.incl) n.push('Included, no price of its own'); else if (r.noQty) n.push('<b class="bad">Quantity needed</b>: the text gives a unit price only'); else if (r.total == null) n.push(r.ch && S.pick == null ? '<b class="bad">Pick the price above</b>' : '<b class="bad">Price needed</b>');
  if (r.off != null) n.push('The text writes ' + money(r.total) + '; ' + esc(r.qty) + ' × ' + esc(r.price) + ' is ' + money(r.off) + '. The written amount is used. <button type="button" class="sm" data-b="useoff">Use ' + money(r.off) + '</button>'); if (r.ask) n.push(esc(r.ask) + ' <button type="button" class="sm" data-b="asunit">It is the unit price</button>'); if (r.waste) n.push('Waste is in this quantity already: it is not raised again.'); if (s(r.note)) n.push('<span style="color:#4b5563">Staff note: ' + esc(r.note) + '</span>'); if (r.staffWord) n.push('<b>Check the words</b>: the customer reads this line.');
  return '<div class="ln' + (r.skip ? ' sk' : '') + '" data-k="' + r.k + '"><div class="w"><span class="lb">Trade</span>' + inp('sec', r.sec, 'aria-label="Trade"') + '</div><div class="w"><span class="lb">Description</span><textarea data-c="desc" rows="' + Math.min(4, Math.ceil(s(r.desc).length / 46) || 1) + '" aria-label="Description">' + esc(r.desc) + '</textarea></div><div><span class="lb">Quantity</span>' + inp('qty', r.qty, 'inputmode="decimal" aria-label="Quantity"') + '</div><div><span class="lb">Unit</span>' + inp('unit', r.unit, 'aria-label="Unit"') + '</div><div><span class="lb">Unit price</span>' + inp('price', r.price, 'inputmode="decimal" aria-label="Unit price"') + '</div><div><span class="lb">Total</span>' + inp('total', r.incl ? '' : r.total, 'inputmode="decimal" aria-label="Line total"') + '</div><div><span class="lb">Kind</span><select data-c="type" aria-label="Kind">' + [['', '?'], ['material', 'Material'], ['labor', 'Labor'], ['sub', 'Sub'], ['equipment', 'Equipment']].map(function(t){ return '<option value="' + t[0] + '"' + (t[0] === (r.type || '') ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div><div><button type="button" class="x" data-b="delrow" aria-label="Remove this line">✕</button></div>' + (n.length ? '<div class="n">' + n.join('<br>') + '</div>' : '') + '</div>';
}
function altHtml(a, i){ return '<div class="lf" data-a="' + i + '"><div class="g" style="grid-template-columns:minmax(0,3fr) minmax(110px,1fr);width:100%;margin-bottom:6px"><input data-ac="t" value="' + esc(a.t) + '" aria-label="' + (a.kind === 'allow' ? 'Allowance' : 'Alternate') + '"><input data-ac="amt" inputmode="decimal" value="' + (a.amt == null ? '' : a.amt) + '" placeholder="no amount" aria-label="Amount"></div><div><label class="fl" style="gap:8px"><input type="checkbox" data-ac="add"' + (a.add ? ' checked' : '') + (a.amt == null ? ' disabled' : '') + '> Add it into the total</label><label class="fl" style="gap:8px"><input type="checkbox" data-ac="print"' + (a.print ? ' checked' : '') + '> Print it</label><span class="mu" style="align-self:center">' + (a.inTotal ? 'The text\'s own total has it in. ' : a.within ? 'The text has it inside its price already. ' : '') + (a.print ? 'Prints: ' + esc(altText(a)) : '') + '</span></div>' + (a.note ? '<span class="mu">Staff note: ' + esc(a.note) + '</span>' : '') + '</div>'; }
function cnt(k){ return list(S.t[k]).length; }
function listNote(k){ var h = held(k), c = clipped(k); return (c.length ? '<div class="wn">Printed without the amount (it is our cost; the staff keep it): ' + c.map(function(x){ return '“' + esc(clip(k, x)) + '”'; }).join(' · ') + '</div>' : '') + (h.length ? '<div class="wn">' + plural(h.length, 'line') + ' not printed, kept for the staff (our cost, margin or an amount in it): ' + h.map(function(x){ return '“' + esc(x) + '”'; }).join(' · ') + '</div>' : ''); }
function revHtml(){
  var R = S.R, L = live(), need = L.filter(function(r){ return !r.incl && (r.total == null || r.noQty); }).length, box = function(k, lab, rows, hint){ return '<label>' + lab + '<textarea data-t="' + k + '" rows="' + rows + '">' + esc(S.t[k]) + '</textarea></label>' + (hint ? '<div class="mu">' + hint + '</div>' : ''); }, SX = stdList(), onN = SX.filter(function(x){ return x.on; }).length;
  var chips = [['lines', plural(L.length, 'line'), L.length], ['exc', plural(cnt('exc'), 'exclusion'), cnt('exc')], ['inc', plural(cnt('inc'), 'inclusion'), cnt('inc')], ['notes', plural(cnt('notes'), 'note'), cnt('notes')], ['alts', plural(S.alts.filter(function(a){ return a.kind === 'alt'; }).length, 'alternate') + ', ' + plural(S.alts.filter(function(a){ return a.kind === 'allow'; }).length, 'allowance'), 1], ['scope', cnt('scope') ? 'Scope of work' : 'No scope of work', cnt('scope')], ['left', S.left.length ? plural(S.left.length, 'thing') + ' not placed yet' : 'Everything placed', !S.left.length]];
  var miss = FL.filter(function(x){ return !s(S.f[x[0]]); }).map(function(x){ return x[1].toLowerCase(); }); if (!cnt('pay')) miss.push('payment terms'); if (!cnt('dur')) miss.push('duration'); if (!cnt('addn')) miss.push('addenda');
  var badSub = R.subs.filter(function(x){ return !x.ok && x.sum != null; }), SU = suspects();
  return '<div class="ch">' + chips.map(function(c){ return '<button type="button" data-b="to" data-to="' + c[0] + '"' + (c[2] ? '' : ' class="no"') + '>' + c[1] + '</button>'; }).join('') + '</div>' +
    (S.notes.length ? '<div class="wn">' + S.notes.map(esc).join('<br>') + '</div>' : '') + (R.how === 'layout' ? '<div class="ok">Read from our own layout: every part went to its place exactly as written.</div>' : '') + (R.placed ? '<div class="wn">The reader placed ' + plural(R.placed, 'loose sentence') + '. Check them below.</div>' : '') +
    '<div class="cd" id="epb-price"><h3>What are these prices?</h3>' + (!S.price && R.hint ? '<div class="mu" style="margin-bottom:8px">The text reads like ' + (R.hint === 'cost' ? 'our cost' : 'a price to the customer') + '. You decide.</div>' : '') + '<div class="g"><label class="pk' + (S.price === 'cost' ? ' on' : '') + '"><input type="radio" name="epb-price" value="cost"' + (S.price === 'cost' ? ' checked' : '') + '><span>Our cost<small>Our margin and the taxes go on.</small></span></label><label class="pk' + (S.price === 'sell' ? ' on' : '') + '"><input type="radio" name="epb-price" value="sell"' + (S.price === 'sell' ? ' checked' : '') + '><span>Already our price to the customer<small>Nothing goes on.</small></span></label></div>' + ($('ej-type') ? '<label style="max-width:340px;margin-top:10px">Kind of job (sets our margin and the usual terms)<select id="epb-type">' + Array.prototype.map.call($('ej-type').options, function(o){ return '<option value="' + esc(o.value) + '"' + (o.value === $('ej-type').value ? ' selected' : '') + '>' + esc(o.text) + '</option>'; }).join('') + '</select></label>' : '') +
    (R.choice ? '<div class="wn" id="epb-pick"><b>The text has ' + R.choice.cols.length + ' prices for each line.</b> ' + (R.choice.cols.some(function(c){ return c.kind; }) ? (S.pick == null ? 'Pick above what you want to use.' : 'The “' + esc(R.choice.cols[S.pick].name) + '” column is used.') : 'Pick the one to use:') + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + R.choice.cols.map(function(c, i){ return c.kind ? '<span>' + esc(c.name) + ' ' + money(c.sum) + '</span>' : '<button type="button" class="sm" data-b="pickcol" data-i="' + i + '"' + (S.pick === i ? ' disabled' : '') + '>' + esc(c.name) + ' ' + money(c.sum) + (S.pick === i ? ' (used)' : '') + '</button>'; }).join('') + '</div></div>' : '') +
    (S.price === 'cost' && L.some(function(r){ return r.type === 'material' || (r.parts && r.parts.material); }) ? '<div class="fl" style="justify-content:flex-start;margin-top:8px"><input type="checkbox" id="epb-tax"' + (S.tax ? ' checked' : '') + '><label for="epb-tax">Sales tax is in the material prices already (it is not put on again)</label></div>' : '') +
    S.adders.map(function(a, i){ return '<div class="lf"><p><b>' + esc(a.label) + ': ' + money(a.v) + '</b> is written below the lines.</p><div>' + (S.price === 'sell' ? '<button type="button" class="sm" data-b="adin" data-i="' + i + '"' + (a.use === 'in' ? ' disabled' : '') + '>Put it into the line prices</button><button type="button" class="sm" data-b="adout" data-i="' + i + '"' + (a.use === 'out' ? ' disabled' : '') + '>Leave it out</button>' + (a.use === 'in' ? '<span class="mu" style="align-self:center">In the line prices</span>' : a.use === 'out' ? '<span class="mu" style="align-self:center">Left out</span>' : '<b class="bad" style="align-self:center">Pick one</b>') : '<span class="mu">' + (S.price === 'cost' ? 'Left out: the builder puts our own ' + (a.kind === 'tax' ? 'tax' : 'margin') + ' on, once.' : 'Pick the kind of prices first.') + '</span>') + '</div></div>'; }).join('') + '</div>' +
    '<div class="cd"><h3>Job</h3><div class="g">' + FL.map(function(x){ return '<label>' + x[1] + '<input data-f="' + x[0] + '"' + (x[0] === 'due' ? ' type="date"' : '') + ' value="' + esc(S.f[x[0]]) + '">' + (S.said[x[0]] ? '<span class="mu">The text says: ' + esc(S.said[x[0]]) + ' <button type="button" class="sm" data-b="said" data-k="' + x[0] + '">Use it</button></span>' : '') + '</label>'; }).join('') + '</div>' + (miss.length ? '<div class="mu" style="margin-top:8px">Not in the text: ' + esc(miss.join(', ')) + '.</div>' : '') + '</div>' +
    '<div class="cd" id="epb-lines"><h3>Lines <small>' + L.length + (need ? ' · <span class="bad">' + need + ' without a price or quantity</span>' : '') + '</small></h3>' + (R.lumpOnly ? '<div class="wn">The text has one price for everything and no lines. That price is one line.</div>' : '') + R.warns.map(function(w){ return '<div class="wn">' + esc(w) + '</div>'; }).join('') + (R.twice.length ? '<div class="wn">A summary in the text repeats these amounts, so they are not counted twice: ' + esc(R.twice.join(' · ')) + '</div>' : '') + badSub.map(function(x){ return '<div class="wn">The text writes ' + money(x.v) + ' for “' + esc(x.label) + '”, its lines add to ' + money(x.sum) + ': ' + money(Math.abs(x.v - x.sum)) + ' apart.</div>'; }).join('') +
      (S.rows.length ? '<div class="ln h"><span>Trade</span><span>Description</span><span>Quantity</span><span>Unit</span><span>Unit price</span><span>Total</span><span>Kind</span><span></span></div>' : '<div class="wn">No lines were found.</div>') + S.rows.map(rowHtml).join('') + '<div style="margin-top:8px"><button type="button" data-b="addrow">Add a line</button></div></div>' +
    '<div class="cd" id="epb-exc"><h3>Exclusions <small>' + cnt('exc') + ' · print right under the amount · one per line</small></h3>' + (cnt('exc') ? '' : '<div class="wn"><b>No exclusions found in the text.</b> Pick from our usual ones below, or type them.</div>') + '<textarea data-t="exc" rows="' + Math.max(3, Math.min(16, cnt('exc') + 1)) + '" aria-label="Exclusions">' + esc(S.t.exc) + '</textarea>' + listNote('exc') + (SU.length ? '<div class="wn" data-epb-su><b>' + (SU.length === 1 ? 'This reads like an exclusion' : 'These read like exclusions') + ' but stands somewhere else:</b>' + SU.slice(0, 30).map(function(z, i){ return '<div class="lf"><p>' + esc(z.t) + ' <span class="mu">(' + (z.w === 'row' ? (z.priced ? 'a line with a price' : 'a line of work') : 'in ' + z.where) + ')</span></p><div><button type="button" class="sm" data-b="toexc" data-i="' + i + '">' + (z.priced ? 'Say it under Exclusions too' : 'Make it an exclusion') + '</button><button type="button" class="sm" data-b="fine" data-i="' + i + '">It is right there</button></div></div>'; }).join('') + '</div>' : '') + (onN ? '<div class="mu" style="margin-top:6px">Our proposal prints ' + plural(onN, 'usual exclusion') + ' of ours for this kind of job by itself.</div>' : '') +
      (SX.some(function(x){ return !x.on; }) ? '<div style="margin-top:8px"><button type="button" class="sm" data-b="std">' + (S.ui.std || !cnt('exc') ? 'Our other usual exclusions' : 'Show our other usual exclusions') + '</button></div>' + (S.ui.std || !cnt('exc') ? SX.filter(function(x){ return !x.on; }).slice(0, 30).map(function(x){ return '<div class="fl" style="justify-content:flex-start"><input type="checkbox" id="epb-s-' + esc(x.id) + '" data-std="' + esc(x.id) + '"' + (S.std[x.id] ? ' checked' : '') + '><label for="epb-s-' + esc(x.id) + '" style="font-weight:500">' + esc(x.text) + '</label></div>'; }).join('') : '') : '') + '</div>' +
    '<div class="cd" id="epb-inc"><h3>Inclusions <small>' + cnt('inc') + '</small></h3><textarea data-t="inc" rows="' + Math.max(2, Math.min(12, cnt('inc') + 1)) + '" aria-label="Inclusions">' + esc(S.t.inc) + '</textarea>' + listNote('inc') + '</div>' +
    '<div class="cd" id="epb-scope"><h3>Scope of work</h3><textarea data-t="scope" rows="' + Math.max(3, Math.min(14, cnt('scope') + 1)) + '" aria-label="Scope of work">' + esc(S.t.scope) + '</textarea>' + listNote('scope') + '</div>' +
    '<div class="cd" id="epb-notes"><h3>Notes, assumptions and clarifications <small>' + cnt('notes') + ' · print under Notes</small></h3><textarea data-t="notes" rows="' + Math.max(2, Math.min(12, cnt('notes') + 1)) + '" aria-label="Notes">' + esc(S.t.notes) + '</textarea>' + listNote('notes') + '</div>' +
    '<div class="cd" id="epb-alts"><h3>Alternates and allowances <small>not in the total unless you tick it</small></h3>' + (S.alts.length ? S.alts.map(altHtml).join('') : '<div class="mu">None in the text.</div>') + '</div>' +
    '<div class="cd"><h3>Terms and time</h3><div class="g"><div>' + box('pay', 'Payment terms', 2, payWord()) + '</div><div>' + box('dur', 'Duration', 2, 'Prints as a note.') + '</div><div>' + box('addn', 'Addenda seen', 2, 'Prints as a note.') + '</div></div></div>' +
    '<div class="cd"><h3>For the staff only <small>never printed</small></h3><textarea data-t="staff" rows="' + Math.max(2, Math.min(8, cnt('staff') + 1)) + '" aria-label="Staff notes">' + esc(S.t.staff) + '</textarea></div>' +
    '<div class="cd" id="epb-left"><h3>Not placed yet <small>' + S.left.length + '</small></h3>' + (S.readerOff && S.left.length ? '<div class="mu" style="margin-bottom:6px">The reader is not answering now, so these are for you.</div>' : '') + (S.left.length ? '<div class="mu">Put each one where it belongs, or leave it out. What you do not touch is kept in the staff notes.</div>' + S.left.map(function(t, i){ return '<div class="lf" data-l="' + i + '"><p>' + esc(t) + '</p><div>' + [['exc', 'Exclusion'], ['notes', 'Note'], ['scope', 'Scope'], ['inc', 'Inclusion'], ['line', 'A line'], ['staff', 'Staff only'], ['out', 'Leave it out']].map(function(b){ return '<button type="button" class="sm" data-b="put" data-w="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div></div>'; }).join('') : '<div class="ok">Every sentence and number of the text is on this page.</div>') + '</div>';
}
function payKey(){ var t = list(S.t.pay).join(' '), m = /\bnet\s*-?\s*(\d{1,3})\b/i.exec(t); if (/%/.test(t)) return null; if (m) return { key: { 10: 'net10', 15: 'net15', 30: 'net30', 45: 'net45' }[m[1]] || 'custom', days: +m[1] }; if (/\b(?:on|upon) receipt\b/i.test(t)) return { key: 'receipt', days: 0 }; return null; }
function payWord(){ if (!cnt('pay')) return 'Our usual terms print.'; var k = payKey(); return k ? 'Sets the terms of our proposal to ' + (k.days ? 'Net ' + k.days : 'due on receipt') + '.' : 'Kept for the staff. Our proposal prints our own payment schedule: change it under “Terms on this proposal”.'; }
function sum(){
  var box = $('gc-epb-sum'); if (!box) return; var R = S.R, base = sumRows(), sp = spread(), T = C.target(R, S.price || 'cost', S.pick), P = S.price ? preview() : null, h = '', other = R.totals.filter(function(t){ return t !== T && (!T || Math.abs(t.v - T.v) > 0.01); }), us = r8(base + sp), openA = S.price === 'sell' && S.adders.some(function(a){ return !a.use; });
  var adT = S.price === 'cost' ? S.adders.reduce(function(a, x){ return a + x.v; }, 0) : 0;
  h += '<div class="tt"><span class="mu">Lines add to</span><br><b data-epb-sum>' + money(us) + '</b></div>';
  if (T) { var dup = S.how === 'add' ? S.rows.reduce(function(a, r){ return a + (r.dup && r.skip ? rowAmt(r) : 0); }, 0) : 0, us0 = us; if (dup && Math.abs(us + dup - T.v) < 0.011) us = r8(us + dup); var d = r8(us + (adT && Math.abs(us + adT - T.v) < 0.011 ? adT : 0) - T.v), ok = Math.abs(d) < 0.011; h += '<div class="tt"><span class="mu">The text says</span><br><b>' + money(T.v) + '</b></div><div class="tt"><span class="mu">Difference</span><br><b data-epb-diff class="' + (ok ? '' : 'bad') + '">' + (ok ? (adT && Math.abs(us - T.v) > 0.011 ? 'none, with its tax and markup rows' : us !== us0 ? 'none, with the lines that are here already' : 'none') : money(Math.abs(d)) + (d < 0 ? ' less than the text' : ' more than the text')) + '</b></div>'; us = us0; }
  else h += '<div class="tt"><span class="mu">The text says</span><br><b>' + (other.length ? 'pick the price' : 'no total') + '</b></div>';
  h += '<div class="tt"><span class="mu">Our price to the customer' + (P && S.how === 'add' ? ', these lines' : '') + '</span><br><b data-epb-price>' + (P ? money(P.mine) : 'pick cost or price') + '</b>' + (P && S.price === 'cost' ? ' <span class="mu">' + (Math.round(P.m * 1000) / 10) + '% margin' + (msOn() > 1 ? ', MS tax in it' : '') + '</span>' : P && S.price === 'sell' && Math.abs(P.mine - us) > 0.01 ? ' <span class="bad">not the lines\' sum</span>' : '') + (P && S.how === 'add' ? '<br><span class="mu">whole estimate ' + money(P.total) + '</span>' : '') + '</div>';
  if (other.length) h += '<div class="mu" style="flex:1 1 100%">Also written in the text: ' + other.map(function(t){ return esc(t.label) + ' ' + money(t.v); }).join(' · ') + '</div>';
  var why = !S.price ? 'Pick what the prices are' : R.choice && S.pick == null ? 'Pick which of the prices' : P && !P.exact ? 'The lines do not save to this sum: check their quantities' : openA ? 'Pick what happens with the rows below the lines' : !live().length && !cnt('scope') && !cnt('exc') ? 'There is nothing to save' : '';
  h += '<span style="flex:1"></span>' + (S.msg ? '<b class="bad">' + esc(S.msg) + '</b>' : '') + (why ? '<button type="button" class="sm" data-b="to" data-to="price">' + why + '</button>' : '') + '<button type="button" class="go" data-b="save"' + (why || S.saving ? ' disabled' : '') + '>' + (S.saving || 'Save to the estimate') + '</button>'; box.innerHTML = h;
}

/* ── the person's taps ── */
function num(v){ v = s(v).replace(/[$,\s]/g, ''); if (!v) return null; var a = C.amount(v); return a.v != null ? a.v : null; }
function onInput(ev){
  var t = ev.target; if (!S || !t.getAttribute) return; if (t.id === 'gc-epb-t') { S.text = t.value; return; } S.msg = '';
  var k = t.getAttribute('data-f'); if (k) { S.f[k] = s(t.value); return; } k = t.getAttribute('data-t'); if (k) { S.t[k] = t.value; return; }
  var row = t.closest('.ln[data-k]'); if (row) { var r = S.rows.filter(function(x){ return x.k === row.getAttribute('data-k'); })[0], c = t.getAttribute('data-c'); if (!r || !c) return;
    if (c === 'qty' || c === 'price' || c === 'total') { r[c] = num(t.value); delete r.off; delete r.ask; r.incl = false; r.noQty = false; r.parts = null; if (c === 'total') { r.price = null; r.lump = r.qty != null; r.lump1 = r.qty == null; if (r.total != null && r.qty) r.price = r8(r.total / r.qty); } else { r.lump = false; r.lump1 = false; if (r.qty != null && r.price != null) r.total = r8(r.qty * r.price); else if (r.price != null && r.qty == null) { r.noQty = true; r.total = null; } else if (r.price == null) { r.total = null; } }
      ['price', 'total'].forEach(function(z){ if (z !== c) { var i = row.querySelector('[data-c=' + z + ']'); if (i) i.value = r[z] == null ? '' : r[z]; } }); r.noPrice = r.total == null && !r.noQty; } else r[c] = t.value; sum(); return; }
  var al = t.closest('.lf[data-a]'); if (al && t.getAttribute('data-ac')) { var a = S.alts[+al.getAttribute('data-a')], q = t.getAttribute('data-ac'); if (q === 't') a.t = t.value; else if (q === 'amt') { a.amt = num(t.value); sum(); } }
}
function onChange(ev){
  var t = ev.target; if (!S) return; if (t.id === 'gc-epb-f') { addFiles(t.files); return; } if (t.name === 'epb-how') { S.how = t.value; S.msg = ''; keepText(); paint(); return; } if (t.name === 'epb-price') { S.price = t.value; pickKind(); if (t.value === 'sell') autoAdd(); paint(); return; }
  if (t.id === 'epb-tax') { S.tax = t.checked; sum(); return; } if (t.id === 'epb-type') { if (W._gcSetJobType) W._gcSetJobType(t.value, true); var e = $('ej-type'); e.value = t.value; e.dispatchEvent(new Event('change', { bubbles: true })); paint(); return; }
  if (t.hasAttribute('data-std')) { S.std[t.getAttribute('data-std')] = t.checked; return; } if (t.getAttribute('data-f') === 'address') { setAddr(); sum(); return; }
  if (/^(add|print)$/.test(t.getAttribute('data-ac') || '')) { S.alts[+t.closest('.lf').getAttribute('data-a')][t.getAttribute('data-ac')] = t.checked; paint(); return; } if (t.hasAttribute('data-t') || t.getAttribute('data-ac') || t.hasAttribute('data-c')) paint();
}
function autoAdd(){ var T = C.target(S.R, 'sell', S.pick), b = sumRows(), all = S.adders.reduce(function(a, x){ return a + x.v; }, 0); if (T && S.adders.length && S.adders.every(function(a){ return !a.use; })) { if (Math.abs(b + all - T.v) < 0.011) S.adders.forEach(function(a){ a.use = 'in'; }); else if (Math.abs(b - T.v) < 0.011) S.adders.forEach(function(a){ a.use = 'out'; }); } }   /* the text's own total says which it is */
function toText(){ if (!S || S.saving) return; S.step = 'in'; S.msg = ''; S.sure = false; paint(); }
/* the browser's or the phone's Back: one step back in here (check → text → closed), never the page underneath, never a half-saved estimate */
function onBack(){   /* asked by patch NAV first (listeners on the window run in the order they were added); true = it was ours */
  if (!S || !S.ov || !S.ov.isConnected) return false; var tp = D.elementFromPoint(Math.round(W.innerWidth / 2), Math.round(W.innerHeight / 2)); if (tp && !S.ov.contains(tp) && tp !== D.body && tp !== D.documentElement) return false;   /* our proposal is open over it: Back closes that */
  try { history.pushState(Object.assign({}, S.at && S.at.st || {}, { gcNav: 1 }), '', S.at && S.at.url || location.href); } catch (e) { warn(e); }
  if (S.saving) return true; if (S.busy) { S.busy = ''; keepText(); S.msg = 'Stopped. Nothing was changed; your text is still here.'; paint(); return true; } if (S.step === 'review') { toText(); return true; }
  if (S.step === 'in') { keepText(); if ((s(S.text) || S.files.length) && !S.sure) { var me = S; S.sure = true; S.msg = 'Nothing is saved. Press Back again to leave.'; paint(); later(function(){ if (S === me) S.sure = false; }, 6000); return true; } }
  close(); return true;
}
function keepText(){ var ta = $('gc-epb-t'); if (ta) S.text = ta.value; }
function onClick(ev){
  var b = ev.target.closest && ev.target.closest('[data-b]'); if (!b || !S) return; var a = b.getAttribute('data-b'), i = +b.getAttribute('data-i'); ev.stopPropagation();
  var row = b.closest('.ln[data-k]'), r = row && S.rows.filter(function(x){ return x.k === row.getAttribute('data-k'); })[0];
  if (a === 'back') { toText(); return; }
  if (a === 'x') { if ((S.step === 'review' || (S.step === 'in' && S.R)) && !S.sure) { S.sure = true; b.textContent = 'Nothing is saved. Leave?'; later(function(){ if (S) { S.sure = false; if (b.isConnected) b.textContent = S.step === 'review' ? 'Cancel' : 'Close'; } }, 3500); return; } close(); }
  else if (a === 'co') { var id = S.ctx.estId || (rec() || {}).id; close(true); try { W._gcEstSigned.changeOrder(id); } catch (e) { warn(e); } }
  else if (a === 'file') $('gc-epb-f').click(); else if (a === 'nofile') { keepText(); S.files.splice(i, 1); paint(); } else if (a === 'read') go();
  else if (a === 'copy') { var me = S, t = C.layoutText(), done = function(ok){ if (S !== me) return; keepText(); S.copied = ok ? 'Copied. Paste it into the chat.' : 'Select and copy them here'; if (!ok) S.ui.copy = true; paint(); }; try { W.navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(old(t)); }); } catch (e) { done(old(t)); } }
  else if (a === 'showcopy') { keepText(); S.ui.copy = !S.ui.copy; paint(); } else if (a === 'to') { var c = $('epb-' + b.getAttribute('data-to')); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  else if (a === 'delrow') { S.rows.splice(S.rows.indexOf(r), 1); if (s(r.src || r.desc)) S.left.push(s(r.src || r.desc)); paint(); } else if (a === 'dup') { r.skip = !r.skip; paint(); } else if (a === 'useoff') { r.total = r.off; delete r.off; paint(); } else if (a === 'asunit') { r.price = r.total; r.total = r8(r.price * r.qty); r.lump = false; delete r.ask; paint(); }
  else if (a === 'addrow') { S.rows.push({ k: 'r' + (S.nk++), sec: '', desc: '', qty: 1, unit: '', price: null, total: null, type: '', note: '' }); paint(); var z = S.ov.querySelector('.ln[data-k="r' + (S.nk - 1) + '"] textarea'); if (z) z.focus(); }
  else if (a === 'adin' || a === 'adout') { S.adders[i].use = a === 'adin' ? 'in' : 'out'; paint(); } else if (a === 'said') { var k = b.getAttribute('data-k'); S.f[k] = S.said[k]; delete S.said[k]; if (k === 'address') setAddr(); paint(); ev.preventDefault(); } else if (a === 'std') { S.ui.std = !S.ui.std; paint(); }
  else if (a === 'put') { var n = +b.closest('.lf').getAttribute('data-l'), tx = S.left[n], w = b.getAttribute('data-w'); S.left.splice(n, 1); if (w === 'line') { var it = C.parseItem(tx, true); it = it && !it.many ? it : { desc: tx }; S.rows.push(Object.assign(C.done({ sec: '', area: '', desc: it.desc, qty: it.qty, unit: it.unit, price: it.price, total: it.total, type: '', note: it.note || '' }, tx), { k: 'r' + (S.nk++) })); } else if (w !== 'out') S.t[w] = list(S.t[w]).concat([tx]).join('\n'); paint(); }
  else if (a === 'pickcol') { pickCol(i); if (S.price === 'sell') autoAdd(); paint(); }
  else if (a === 'fine') { var z0 = suspects()[i]; S.fine = S.fine || {}; if (z0) S.fine[z0.w + z0.t] = 1; paint(); }
  else if (a === 'toexc') { var z1 = suspects()[i]; if (z1) { if (z1.w === 'row') { var rr = S.rows.filter(function(x){ return x.k === z1.k; })[0]; if (rr && !z1.priced) S.rows.splice(S.rows.indexOf(rr), 1); var c1 = z1.priced ? s(z1.t).split(/[;(),]\s*|\s+[–—-]\s+/).filter(C.exLike) : [z1.t]; S.t.exc = list(S.t.exc).concat(c1.length ? c1 : [z1.t]).join('\n'); } else { S.t[z1.w] = list(S.t[z1.w]).filter(function(x){ return x !== z1.t; }).join('\n'); S.t.exc = list(S.t.exc).concat(C.exclOf(z1.t)).join('\n'); } S.fine = S.fine || {}; S.fine[z1.w + z1.t] = 1; } paint(); }
  else if (a === 'save') save(); else if (a === 'paper') paper(); else if (a === 'goest') { close(true); } else if (a === 'list') { close(true); try { W._gcEST3.toList(); } catch (e) { warn(e); } } else if (a === 'dl') openFile(i);
}
function old(t){ try { var x = D.createElement('textarea'); x.value = t; S.ov.appendChild(x); x.select(); var ok = D.execCommand('copy'); x.remove(); return ok; } catch (e) { return false; } }

/* ── saving ── */
function join(now, add){ var L = list(now); add.forEach(function(t){ C.addTo(L, t); }); return L.join('\n'); }
function save(){
  if (S.saving || !S.price) return; var me = S, sl = slot(), ix = slotIx(S.slot); if (ix < 0) { S.msg = 'The estimate was closed. Read it again.'; sum(); return; } if (!sl || sl.slotId !== S.slot) W.switchSlot(ix); sl = slot(); S.saving = 'Saving…'; S.msg = ''; sum();
  var keep = S.files[0] || new File([S.words], 'pasted-text-' + (new Date(Date.now() - new Date().getTimezoneOffset() * 6e4)).toISOString().slice(0, 10) + '.txt', { type: 'text/plain' }), st = W._gcStoreFile ? Promise.all((S.files.length ? S.files.concat(s(S.text) ? [new File([S.text], 'pasted.txt', { type: 'text/plain' })] : []) : [keep]).map(function(f){ return W._gcStoreFile(f, { kind: 'doc', pid: s(S.ctx.pid), name: f.name }).catch(function(e){ warn(e); return null; }); })) : Promise.resolve([]);
  st.then(function(M){ if (S !== me) return; apply(sl, arr(M).filter(Boolean)); }).catch(function(e){ warn(e); if (S === me) { S.saving = ''; S.msg = 'Not saved: ' + s(e && e.message); sum(); } });
}
function apply(sl, files){
  var now = new Date().toISOString(), base = rec(), PT = W._gcPropTerms, pay = payKey(), T = C.target(S.R, S.price, S.pick), linesSum = r8(sumRows() + spread());
  /* 1. the job's boxes: what the person sees on this page */
  FL.forEach(function(x){ var e = $(x[2]); if (e && s(S.f[x[0]]) && e.value !== S.f[x[0]]) { e.value = S.f[x[0]]; if (x[0] === 'phone' || x[0] === 'address') e.dispatchEvent(new Event('input', { bubbles: true })); } });
  if (!val('ej-name')) $('ej-name').value = S.f.customer || S.f.address || 'Estimate ' + now.slice(0, 10); setAddr(); try { if (!val('ej-est') && meName()) { if (W._gcSetEstPick) W._gcSetEstPick($('ej-est'), meName()); else $('ej-est').value = meName(); } } catch (e) { warn(e); }
  /* 2. the lines */
  var want = preview().total, B = build(), add = S.how === 'add'; lines = (add ? bl().slice() : []).concat(B); sl.lines = lines.slice();
  /* 3. scope, inclusions, exclusions: joined, no doubles */
  var std = stdList().filter(function(x){ return S.std[x.id]; }), staff = list(S.t.staff), o = {};
  o.text = join(scope.text, printed('scope')); o.inc = join(scope.inc, printed('inc')); o.exc = join(scope.exc, printed('exc')); ['scope', 'inc', 'exc', 'notes'].forEach(function(k){ staff = staff.concat(held(k), clipped(k)); });
  scope = Object.assign({}, scope, o); sl.scope = Object.assign({}, scope); [['scope-text', 'text'], ['scope-inc', 'inc'], ['scope-exc', 'exc']].forEach(function(z){ if ($(z[0])) $(z[0]).value = scope[z[1]] || ''; });
  /* 4. notes, terms */
  try { if (PT) { PT.paint(); var pt = sl.__pt; if (pt) { var has = {}; pt.add.forEach(function(a){ has[C.flat(a.text)] = 1; }); var put = function(sect, t){ var k = C.flat(t); if (!k || has[k]) return; has[k] = 1; for (var i = 0; i < t.length; i += 600) { var id = 'a_' + uidx() + i; pt.add.push({ id: id, sect: sect, text: t.slice(i, i + 600), by: meName(), at: now }); pt._fe[id] = true; } };
    printed('notes').forEach(function(t){ put('note', t); }); list(S.t.dur).forEach(function(t){ put('note', /duration|day|week|month|complet|schedul/i.test(t) && /[a-z]{4,}.*[a-z]{4,}/i.test(t) && t.split(' ').length > 4 ? t : 'Duration: ' + t); }); list(S.t.addn).forEach(function(t){ put('note', /addend/i.test(t) ? t : 'Addenda seen: ' + t); });
    S.alts.forEach(function(a){ if (a.print && !a.add) put('note', altText(a)); }); std.forEach(function(x){ pt._fe[x.id] = true; });
    if (pay) { pt.pay = { key: pay.key, days: pay.days, final: '', _fe: true, by: 'person', at: now }; pt.payPicked = true; } } } } catch (e) { warn(e); }
  if (cnt('pay') && (!pay || !/^(?:payment(?: terms)?:?\s*)?(?:net\s*-?\s*\d+(?: days)?|due (?:on|upon) receipt)\.?$/i.test(list(S.t.pay).join(' ')))) staff.push('Payment terms in the text: ' + list(S.t.pay).join(' ')); if (S.price !== 'sell') S.alts.forEach(function(a){ if (a.amt != null) staff.push((a.kind === 'allow' ? 'Allowance' : 'Alternate') + ', our cost: ' + a.t + ' ' + money(a.amt)); }); S.alts.forEach(function(a){ if (a.note) staff.push((a.kind === 'allow' ? 'Allowance' : 'Alternate') + ' ' + a.t + ': ' + a.note); }); if (S.R.choice) S.R.choice.cols.forEach(function(c, i){ staff.push('Prices in the text, ' + c.name + ': ' + money(c.sum) + (i === S.pick ? ' (used)' : '')); }); S.left.forEach(function(t){ staff.push('Not placed: ' + t); }); S.adders.forEach(function(a){ staff.push('In the text: ' + a.label + ' ' + money(a.v) + (a.use === 'in' ? ' (put into the line prices)' : ' (left out)')); });
  /* 5. the original stays with the estimate, staff only */
  var old = add && base && base.bring || {}; sl.bring = { v: 1, at: now, by: meName(), mode: S.price, theirTotal: T ? T.v : null, linesTotal: linesSum, ref: s(files[0] && files[0].ref), name: s(files[0] && files[0].name), files: files.map(function(f){ return { ref: f.ref, name: f.name }; }).concat(arr(old.files)).slice(0, 20), staff: arr(old.staff).concat(staff).filter(function(t, i, A){ return A.indexOf(t) === i; }).slice(0, 300) }; if (!files.length) sl.bring.text = String(S.words).slice(0, 60000);
  try { renderLines(); renderSummary(); saveSlotState(); if (PT) PT.paint(); } catch (e) { warn(e); }
  var ok = W._gcEST3.save('bring'), r = rec(); if (!ok || !r) { S.saving = ''; S.msg = 'Not saved. The lines are in the builder; give it a name there.'; sum(); return; }
  S.saving = ''; S.step = 'done'; S.saved = r.id; S.total = r.totalCharge; S.want = want; S.T = T; paint();
}
function doneHtml(){
  var r = rec() || {}, n = arr(r.lines), need = n.filter(function(l){ return l.unpriced || l.noQty; }).length, sell = S.price === 'sell', d = S.T && sell && S.how !== 'add' ? r8(Math.round(S.total * 100) / 100 - S.T.v) : 0;
  return '<div class="cd"><h3>' + esc(r.name) + '</h3><p style="font-size:26px;font-weight:700;margin:4px 0" data-epb-saved>' + money(S.total) + '</p><div class="mu">' + plural(n.length, 'line') + ' · ' + plural(list(r.scope && r.scope.exc).length, 'exclusion') + ' · ' + plural(list(r.scope && r.scope.inc).length, 'inclusion') + ' · ' + plural(arr(r.propTerms && r.propTerms.add).length, 'note') + '</div>' + (sell && S.T && S.how !== 'add' ? (Math.abs(d) < 0.011 ? '<div class="ok">The same as the text\'s total.</div>' : '<div class="wn">' + money(Math.abs(d)) + (d < 0 ? ' less' : ' more') + ' than the text\'s total of ' + money(S.T.v) + '.</div>') : '') + (Math.abs((+S.total || 0) - S.want) > 0.5 ? '<div class="wn"><b>Check the price:</b> the page before showed ' + money(S.want) + '. Open the estimate and look at the lines and the margin.</div>' : '') + (need ? '<div class="wn">' + plural(need, 'line still needs', 'lines still need') + ' a price or a quantity before it goes out.</div>' : '') +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button type="button" class="go" data-b="paper">See our proposal</button><button type="button" data-b="goest">Go to the estimate</button><button type="button" data-b="list">All estimates</button></div></div>';
}
function paper(){ var r = rec(); if (!r) return; close(true); try { W._gcEstPdfOpen(r, { current: true }); } catch (e) { warn(e); } }

/* ── on the estimate afterwards ── */
/* the price stays the price: when the job turns out to be in Mississippi (or not), the unit cost behind a brought-in price follows, the price does not */
function ms(){ var x = msOn(); bl().forEach(function(l){ if (!l || l.src !== 'bring') return; if (l.unpriced && +l.cost) delete l.unpriced; if (l.noQty && +l.qty) delete l.noQty; if (l.bringPrice == null) return; if (Math.abs((+l.cost || 0) - l.bringCost) > 1e-6 || l.type !== 'sub' || !(parseFloat(l.mult) === 1)) { delete l.bringPrice; delete l.bringCost; return; } l.cost = l.bringCost = r8(l.bringPrice / x); }); }
function onSave(est){
  var sl = slot(); if (!est) return; if (sl && sl.bring) { est.bring = sl.bring; delete sl.bring; } if (!est.bring) return;   /* from here the record carries it (doSave's list) */
  var L = arr(est.lines).filter(Boolean), run = 0, big = null; L.forEach(function(l){ l.charge = Math.round(lineCharge(l) * 100) / 100; run += cents(l.charge); if (!big || l.charge > big.charge) big = l; if (l.unitPrice != null) delete l.unitPrice; });   /* the paper prints prices, never costs */
  var gap = cents(+est.totalCharge || 0) - run; if (big && gap && Math.abs(gap) <= L.length) big.charge = (cents(big.charge) + gap) / 100;   /* whole cents that add up to the total on the same paper */
}
/* eslint-enable no-undef */
function original(id){
  if (!can()) return false; var e = id ? arr(crm().estimates).filter(function(x){ return x && s(x.id) === s(id); })[0] : rec(); if (!e || !e.bring) e = rec(); if (!e || !e.bring) return false;
  if (S) close(true); css(); var o = D.createElement('div'); o.id = 'gc-epb'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gc-pu-own', '1'); D.body.appendChild(o); S = { ov: o, step: 'orig', ctx: {}, ui: {}, b: e.bring, files: [] }; o.addEventListener('click', onClick); paint();
  var f = arr(e.bring.files).filter(function(x){ return /\.(txt|csv|md)$/i.test(s(x.name)); })[0], me = S; if (e.bring.text) { S.txt = e.bring.text; paint(); } else if (f && W._gcFileBlob) Promise.resolve(W._gcFileBlob(f.ref)).then(function(b){ return b && b.text ? b.text() : ''; }).then(function(t){ if (S === me) { S.txt = t || 'The file is still on its way from the computer that brought it in.'; paint(); } }, function(x){ warn(x); if (S === me) { S.txt = 'The file is not on this device yet.'; paint(); } });
  return true;
}
function origHtml(){ var b = S.b; return '<div class="cd"><h3>' + esc(b.by) + ' brought this in on ' + esc(new Date(b.at).toLocaleDateString('en-US')) + '</h3><div class="mu">' + (b.mode === 'sell' ? 'Prices to the customer' : 'Our cost') + ' · its lines add to ' + money(b.linesTotal) + (b.theirTotal != null ? ' · it says ' + money(b.theirTotal) : '') + ' · staff only, never on the proposal or the portal</div>' + arr(b.files).map(function(f, i){ return '<div class="fl"><span>' + esc(f.name) + '</span><button type="button" class="sm" data-b="dl" data-i="' + i + '">Open</button></div>'; }).join('') + (S.txt ? '<pre>' + esc(S.txt) + '</pre>' : '') + '</div>' + (arr(b.staff).length ? '<div class="cd"><h3>Staff notes from it</h3>' + b.staff.map(function(t){ return '<div class="lf">' + esc(t) + '</div>'; }).join('') + '</div>' : ''); }
function openFile(i){ var f = arr(S.b && S.b.files)[i]; if (!f || !W._gcFileBlob) return; Promise.resolve(W._gcFileBlob(f.ref)).then(function(x){ if (!x) return; var a = D.createElement('a'); a.href = URL.createObjectURL(x); a.target = '_blank'; a.rel = 'noopener'; if (!/pdf|image|text/.test(s(x.type))) a.download = f.name; D.body.appendChild(a); a.click(); a.remove(); later(function(){ URL.revokeObjectURL(a.href); }, 60000); }, warn); }
/* the three ways to start an estimate */
function ways(q){ q = q || {}; return [['Line by line', function(){ W._gcEST3.newEst(s(q.pid), q.leadId ? { leadId: s(q.leadId) } : undefined); }, 'type the lines, or fill them from notes'], ['From a template', function(){ if (W.gcEstSubtabs) W.gcEstSubtabs.show('templates'); else if (W._setView) W._setView('templates'); }, 'start with our usual lines'], ['Add a PDF or text', function(){ open(q); }, 'it is read into our estimate']]; }
/* the quick form's box: one more button, with the form's own job or lead */
function wrapTop(){ var A = W._gcEstAny; if (!A || !A.top || A.top.__epb) return; var f = A.top; A.top = function(st){ var h = f.apply(this, arguments); return st && can() && !st.id ? h + '<button type="button" class="lnk" data-epb-quick>Add a PDF or text</button>' : h; }; A.top.__epb = true; }
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-epb-quick]') : null; if (!b) return; ev.preventDefault(); ev.stopPropagation(); var st = null; try { st = W._gcQuickEst.cur(); } catch (e) { warn(e); } st = st || {}; try { W._gcQuickEst.close(); } catch (e) { warn(e); } open({ pid: s(st.pid), leadId: s(st.leadId) }); }, true);
wrapTop(); later(wrapTop, 0);
W._gcEstBring = { open: open, close: close, back: onBack, ms: ms, onSave: onSave, original: original, ways: ways, can: can, has: function(){ var sl = slot(), r = rec(); return !!((sl && sl.bring) || (r && r.bring)); }, state: function(){ return S; }, _t: { build: build, preview: preview, fileWords: fileWords } };
try { console.log('[GC] Add a PDF or text (patch ESTPASTE) — _gcEstBring'); } catch (e) {}
})();
