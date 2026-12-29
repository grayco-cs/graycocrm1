/* aiwork-core.js — patch AIWORK (owner 12/28): the plain rules behind "Add takeoff / AI work" and "Bring in my past chats". No page, no cloud.
   • readExport(file, opts): a person's own data export (zip or conversations.json) from Claude or ChatGPT, read a piece at a time ON THIS DEVICE.
     It gives titles, days and message counts only; the words of a chat are read again only for a chat the person chose to attach (readText).
     The file is untrusted text: it is only ever parsed as JSON and handed back as plain, cleaned strings.
   • match(title, records): which lead / job a chat title is about. A suggestion; the person confirms it.
   • creditAt(lead, job, day, opts): WHO THE WORK COUNTS FOR = the estimator the CRM had assigned on that day, never who uploaded it.
   • report(items, ctx): the small stable records the performance report reads.
   Used by aiwork.js (the page), netlify/functions/_lib/aiwork.js (the server) and tools/tests/test_AIWORK_fn.mjs. */
(function(root, make){ var X = make(); if (typeof module === 'object' && module.exports) module.exports = X; else root.GCAiWork = X; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var KINDS = { takeoff: 'Takeoff', estimate: 'Estimate', scope: 'Scope', letter: 'Letter or e-mail', other: 'Other' };
var TOOLS = { claude: 'Claude', chatgpt: 'ChatGPT', other: 'Other' };
var SOURCES = { file: 'File', pasted: 'Pasted', chat: 'Past chat', link: 'Private link' };
/* plain text for one line: no control or direction-changing characters */
function clean(v, n){ if (v != null && typeof v === 'object') v = ''; return s(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 160); }

/* ── days, always Central ── */
var FMT = null;
function dayOf(v){
  if (v == null || v === '') return '';
  var t = typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : Date.parse(v); if (!isFinite(t) || Math.abs(t) > 8e15) return '';
  try { if (!FMT) FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }); return FMT.format(new Date(t)); } catch (e) { return new Date(t).toISOString().slice(0, 10); }
}
function isDay(v){ v = s(v); if (!/^20\d\d-\d\d-\d\d$/.test(v)) return false; var t = Date.parse(v + 'T12:00:00Z'); return isFinite(t) && new Date(t).toISOString().slice(0, 10) === v; }
function tms(v){ if (v == null || v === '') return 0; var t = typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : Date.parse(v); return isFinite(t) && t > 0 && t < 8e15 ? t : 0; }

/* ── a short, always-the-same id from a text ── */
function hash(t){
  var a = 0xdeadbeef, b = 0x41c6ce57, c = 0x9e3779b9, d = 0x12345678, i, k; t = String(t);
  for (i = 0; i < t.length; i++) { k = t.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); c = Math.imul(c ^ k, 3266489909); d = Math.imul(d ^ k, 668265263); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(c ^ (c >>> 13), 3266489909);
  c = Math.imul(c ^ (c >>> 16), 2246822507) ^ Math.imul(d ^ (d >>> 13), 3266489909); d = Math.imul(d ^ (d >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b, c, d].map(function(x){ return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
}

/* ══════════ 1. the export file ══════════ */
var MAXONE = 80e6, MAXALL = 3e9, PIECE = 1048576;
var NOTKNOWN = 'This is not a chat export from Claude or ChatGPT. Use the zip or the conversations.json file you got from them.';
function fail(m){ var e = new Error(m); e.plain = true; return e; }

/* the pieces of a file, as text */
function pieces(blob){   /* → next(): Promise<Uint8Array|null> */
  var at = 0; return function(){ if (at >= blob.size) return Promise.resolve(null); var b = blob.slice(at, at + PIECE); at += PIECE; return b.arrayBuffer().then(function(x){ return new Uint8Array(x); }); };
}
function u16(b, i){ return b[i] | (b[i + 1] << 8); }
function u32(b, i){ return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
/* a zip: its list of files (at the end of it), then only the conversations file(s) are opened */
function zipParts(blob){
  var tail = Math.min(blob.size, 66000);
  return blob.slice(blob.size - tail).arrayBuffer().then(function(x){
    var b = new Uint8Array(x), i = b.length - 22; while (i >= 0 && !(b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6)) i--;
    if (i < 0) throw fail('This zip is damaged or not finished downloading. Download it again.');
    var size = u32(b, i + 12), off = u32(b, i + 16);
    if (off === 0xffffffff || off + size > blob.size || size > 64e6) throw fail('This zip cannot be read here. Unzip it and add the conversations.json file.');
    return blob.slice(off, off + size).arrayBuffer();
  }).then(function(x){
    var b = new Uint8Array(x), i = 0, out = [], T = new TextDecoder();
    while (i + 46 <= b.length && u32(b, i) === 0x02014b50) {
      var nl = u16(b, i + 28), el = u16(b, i + 30), cl = u16(b, i + 32), name = T.decode(b.subarray(i + 46, i + 46 + nl));
      if (/(^|\/)conversations[^\/]*\.json$/i.test(name)) out.push({ name: name, how: u16(b, i + 10), flag: u16(b, i + 8), csize: u32(b, i + 20), size: u32(b, i + 24), off: u32(b, i + 42) });
      i += 46 + nl + el + cl;
    }
    if (!out.length) throw fail('There is no conversations.json in this zip. ' + NOTKNOWN);
    out.sort(function(p, q){ return p.name < q.name ? -1 : 1; });
    return out.slice(0, 200).map(function(e){ return { size: e.size, open: function(){
      if (e.flag & 1) return Promise.reject(fail('This zip has a password. Unzip it and add the conversations.json file.'));
      return blob.slice(e.off, e.off + 30).arrayBuffer().then(function(h){
        h = new Uint8Array(h); if (h.length < 30 || u32(h, 0) !== 0x04034b50) throw fail('This zip is damaged or not finished downloading. Download it again.');
        var st = e.off + 30 + u16(h, 26) + u16(h, 28), body = blob.slice(st, st + e.csize);
        if (e.how === 0) return pieces(body);
        if (e.how !== 8 || typeof DecompressionStream !== 'function') throw fail('This browser cannot open the zip. Unzip it and add the conversations.json file.');
        var rd; try { rd = body.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); } catch (x) { throw fail('This browser cannot open the zip. Unzip it and add the conversations.json file.'); }
        return function(){ return rd.read().then(function(r){ return r.done ? null : r.value; }, function(){ throw fail('This zip is damaged or not finished downloading. Download it again.'); }); };
      });
    } }; });
  });
}
function parts(blob){
  if (!blob || !(blob.size > 0)) return Promise.reject(fail('This file is empty.'));
  return blob.slice(0, 4).arrayBuffer().then(function(x){ var b = new Uint8Array(x);
    if (b[0] === 0x50 && b[1] === 0x4b) return zipParts(blob);
    return [{ size: blob.size, open: function(){ return Promise.resolve(pieces(blob)); } }];
  });
}
/* a real pause after every piece: the page draws and answers taps while a large file is read */
var RT = typeof self !== 'undefined' ? self : globalThis;
function breath(){ return new Promise(function(r){ (RT.__GC_NATIVE_SETTIMEOUT__ || RT.setTimeout).call(RT, r, 0); }); }
/* walks one JSON list and hands out its items one by one; never holds more than one item. each(text) → false stops */
function walk(next, each, tick){
  var T = new TextDecoder('utf-8'), st = { started: false, head: '', depth: 0, inStr: false, esc: false, base: 0, buf: [], len: 0, big: false, done: false, items: 0, skipped: 0, stop: false, cut: false, total: 0 };
  function feed(t){
    var i = 0, n = t.length, from = st.depth > st.base ? 0 : -1, c;
    if (!st.started) {   /* the list itself, or the list inside { "conversations": [ … ] } */
      st.head += t; var h = st.head, k = 0; while (k < h.length && (h.charCodeAt(k) <= 32 || h.charCodeAt(k) === 0xfeff)) k++;
      if (k >= h.length) { st.head = ''; return; }
      if (h[k] === '[') { t = h.slice(k + 1); }
      else if (h[k] === '{') { var m = /"(?:conversations|chats|data|items)"\s*:\s*\[/.exec(h.slice(k, k + 65536)); if (!m) { if (h.length > 65536) throw fail(NOTKNOWN); return; } t = h.slice(k + m.index + m[0].length); }
      else throw fail(NOTKNOWN);
      st.started = true; st.head = ''; n = t.length; st.base = 0; st.depth = 0; from = -1;
    }
    for (; i < n; i++) {
      c = t.charCodeAt(i);
      if (st.inStr) { if (st.esc) st.esc = false; else if (c === 92) st.esc = true; else if (c === 34) st.inStr = false; continue; }
      if (c === 34) { st.inStr = true; continue; }
      if (c === 123 || c === 91) { if (st.depth === 0) { from = i; st.buf = []; st.len = 0; st.big = false; } st.depth++; continue; }
      if (c === 125 || c === 93) {
        if (st.depth === 0) { st.done = true; return; }
        st.depth--;
        if (st.depth === 0) { var piece = t.slice(from, i + 1), whole = st.big || st.len + piece.length > MAXONE ? null : st.buf.join('') + piece; st.buf = []; st.len = 0; from = -1; st.items++;
          if (whole == null) st.skipped++; else if (each(whole) === false) { st.stop = true; return; } }
      }
    }
    if (st.depth > 0 && !st.big) { var rest = t.slice(from < 0 ? 0 : from); st.len += rest.length; if (st.len > MAXONE) { st.big = true; st.buf = []; } else st.buf.push(rest); }
  }
  function step(){
    return next().then(function(u){
      if (!u) { feed(T.decode()); if (!st.done && !st.stop) { if (!st.started) throw fail(NOTKNOWN); st.cut = true; } return st; }
      st.total += u.length; if (st.total > MAXALL) throw fail('This file is too large to read here.');
      feed(T.decode(u, { stream: true })); if (tick) tick(u.length);
      return st.done || st.stop ? st : breath().then(step);
    });
  }
  return step();
}
/* one chat, whichever of the two it is. null = not a chat */
function chatOf(o){
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  var ms, first = 0, last = 0, n = 0, tool, id, title, c0, c1;
  var see = function(t){ t = tms(t); if (!t) return; if (!first || t < first) first = t; if (t > last) last = t; };
  if (Array.isArray(o.chat_messages)) {
    tool = 'claude'; title = o.name; id = o.uuid; c0 = o.created_at; c1 = o.updated_at;
    ms = o.chat_messages; for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (!m || typeof m !== 'object') continue; n++; see(m.created_at); }
  } else if (o.mapping && typeof o.mapping === 'object' && !Array.isArray(o.mapping)) {
    tool = 'chatgpt'; title = o.title; id = o.conversation_id || o.id; c0 = o.create_time; c1 = o.update_time;
    Object.keys(o.mapping).forEach(function(k){ var x = o.mapping[k], g = x && x.message; if (!said(g)) return; n++; see(g.create_time); });
  } else return null;
  if (!first) first = tms(c0) || tms(c1); if (!last) last = tms(c1) || first;
  title = clean(title) || 'Untitled chat'; id = typeof id === 'string' || typeof id === 'number' ? clean(id, 120) : '';
  return { id: 'c' + hash(tool + '|' + (id || title + '|' + tms(c0))).slice(0, 30), tool: tool, title: title, first: dayOf(first), last: dayOf(last), messages: n };
}
function said(g){ if (!g || typeof g !== 'object' || !g.author || !/^(user|assistant)$/.test(g.author.role) || (g.metadata && g.metadata.is_visually_hidden_from_conversation)) return false;
  var c = g.content; return !!c && (arr(c.parts).some(function(p){ return typeof p === 'string' ? p.trim() !== '' : !!p; }) || (typeof c.text === 'string' && c.text.trim() !== '')); }
function textOf(o){
  var out = [], who = { human: 'Me', user: 'Me', assistant: 'Answer' }, w;
  if (Array.isArray(o.chat_messages)) o.chat_messages.forEach(function(m){ if (!m) return; w = typeof m.text === 'string' && m.text.trim() ? m.text : arr(m.content).map(function(c){ return c && typeof c.text === 'string' ? c.text : ''; }).filter(Boolean).join('\n'); if (w) out.push((who[m.sender] || 'Me') + ':\n' + w); });
  else Object.keys(o.mapping || {}).map(function(k){ return o.mapping[k] && o.mapping[k].message; }).filter(said).map(function(g, i){ return { g: g, i: i, t: tms(g.create_time) }; }).sort(function(a, b){ return a.t - b.t || a.i - b.i; })
    .forEach(function(x){ w = arr(x.g.content.parts).filter(function(p){ return typeof p === 'string'; }).join('\n') || s(x.g.content.text); if (w) out.push((who[x.g.author.role]) + ':\n' + w); });
  return out.join('\n\n').slice(0, 4e6);
}
/* opts: { from, to: days; progress(0..1) } → { chats: [{ id, tool, title, first, last, messages }], all, bad, skipped, cut } — newest first, one line per chat */
function readExport(blob, opts){
  opts = opts || {}; var by = {}, R = { chats: [], all: 0, bad: 0, skipped: 0, cut: false }, total = 0, done = 0, list;
  return parts(blob).then(function(L){
    list = L; total = L.reduce(function(a, p){ return a + p.size; }, 0) || 1;
    return L.reduce(function(P, p){ return P.then(function(){ return p.open(); }).then(function(next){
      return walk(next, function(t){
        var o = null, c = null; try { o = JSON.parse(t); } catch (e) { R.bad++; return; }
        c = chatOf(o); if (!c) { R.bad++; return; }
        R.all++; if (opts.from && c.last && c.last < opts.from) return; if (opts.to && c.first && c.first > opts.to) return;
        var h = by[c.id]; if (!h || c.messages > h.messages) by[c.id] = c;
      }, function(n){ done += n; if (opts.progress) try { opts.progress(Math.min(1, done / total)); } catch (e) {} });
    }).then(function(st){ R.skipped += st.skipped; if (st.cut) R.cut = true; }); }, Promise.resolve());
  }).then(function(){
    if (!R.all) throw fail(R.cut || R.bad || R.skipped ? NOTKNOWN : 'There are no chats in this file.');
    R.chats = Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return a.last < b.last ? 1 : a.last > b.last ? -1 : a.title < b.title ? -1 : 1; });
    return R;
  });
}
/* the words of the chats a person chose to attach, and only those: → { <id>: text } */
function readText(blob, ids){
  var want = {}, out = {}, left = 0; arr(ids).forEach(function(i){ if (!want[i]) { want[i] = 1; left++; } }); if (!left) return Promise.resolve(out);
  return parts(blob).then(function(L){ return L.reduce(function(P, p){ return P.then(function(){ return left > 0 ? p.open() : null; }).then(function(next){ return next && walk(next, function(t){
    var o; try { o = JSON.parse(t); } catch (e) { return; } var c = chatOf(o); if (!c || !want[c.id]) return; var x = textOf(o); if (out[c.id] === undefined) left--; if (out[c.id] === undefined || x.length > out[c.id].length) out[c.id] = x; }); }); }, Promise.resolve()); }).then(function(){ return out; });
}

/* ══════════ 2. which lead or job a title is about ══════════ */
var WORK = /\b(take[\s-]?offs?|bids?|bidding|estimat\w*|scopes?|proposals?|quotes?|rfp|rfq|itb|quantit\w*|addend\w*|sov|material list|sq(uare)? ?f(oo|ee)?t(age)?)\b/i;
function workish(t){ return WORK.test(s(t)); }
function kindOf(t){ t = s(t); return /take[\s-]?off|quantit|material list/i.test(t) ? 'takeoff' : /estimat|bid|quote|pricing|proposal|sov/i.test(t) ? 'estimate' : /scope/i.test(t) ? 'scope' : /letter|e-?mail|reply|message/i.test(t) ? 'letter' : 'takeoff'; }
var DULL = {}; ('the and for with from new old job jobs lead project projects takeoff takeoffs take off bid bids bidding estimate estimates estimating scope scopes proposal quote quantity quantities plan plans review reviews pricing price prices list lists material materials addendum rev version draft final help question questions summary ' +
  'inc llc co corp company companies group services service construction contractor contractors contracting commercial residential building buildings center centre suite unit phase school office offices store church renovation renovations remodel remodeling repair repairs replacement addition improvements improvement tenant upgrade upgrades install work interior exterior ' +
  'street avenue road drive lane boulevard court circle cove place highway parkway st ave rd dr ln blvd ct cir cv pl hwy pkwy north south east west memphis tennessee mississippi arkansas city county of tn ms ar roof roofing painting paint drywall flooring floor kitchen bath bathroom water fire').split(' ').forEach(function(w){ DULL[w] = 1; });
function words(t){ return low(t).replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean); }
/* records: [{ id, name, company, address, … }] → an index used for every title of one file */
function index(records){
  var df = {}, L = arr(records).map(function(r){
    var nw = uniq(words(r.name)), key = nw.filter(function(w){ return !DULL[w] && (w.length > 2 || /\d/.test(w)) && !/^\d{1,2}$/.test(w); }), a = /^\s*(\d{2,6})\s+(?:[nsew]\.?\s+)?([a-z0-9]{3,})/i.exec(s(r.address)), co = uniq(words(r.company)).filter(function(w){ return !DULL[w] && w.length > 3; });
    key.forEach(function(w){ df[w] = (df[w] || 0) + 1; });
    return { r: r, all: nw, key: key, no: a ? a[1] : '', st: a ? low(a[2]) : '', co: co };
  });
  return { L: L, df: df };
}
function uniq(a){ var h = {}; return a.filter(function(w){ return h[w] ? false : (h[w] = 1); }); }
/* → { best: record|null, same: [other records that fit just as well] } */
function match(title, ix){
  if (!ix || !ix.L) ix = index(ix); var T = {}, tw = words(title), top = 0, hit = []; tw.forEach(function(w){ T[w] = 1; });
  var full = []; ix.L.forEach(function(x){
    var sc = 0, got = x.key.filter(function(w){ return T[w]; });
    if (x.no && T[x.no] && T[x.st]) sc = 10;                                                             /* the street number and name */
    if (x.key.length && got.length === x.key.length && (got.length > 1 || (got[0].length > 4 && ix.df[got[0]] < 4) || (x.all.length > 1 && x.all.every(function(w){ return T[w]; })))) sc = Math.max(sc, 8 + Math.min(3, got.length) * 0.5);   /* every word of the name that says something */
    else if (got.length > 1 && got.length / x.key.length >= 0.6) sc = Math.max(sc, 6);
    if (sc && x.co.length && x.co.some(function(w){ return T[w]; })) sc += 0.4; if (sc && x.all.length) sc += 0.9 * x.all.filter(function(w){ return T[w]; }).length / x.all.length * (x.key.length ? 1 : 0);
    if (sc >= 8) full.push(x); if (sc > top + 0.01) { top = sc; hit = [x.r]; } else if (sc && Math.abs(sc - top) <= 0.01) hit.push(x.r);
  });
  /* a title that names two leads ("Harbor Dental and Maple Clinic"): the other one is a choice too, never dropped without a word */
  var b = ix.L.filter(function(x){ return x.r === hit[0]; })[0]; full.forEach(function(x){ if (hit.indexOf(x.r) < 0 && x.key.some(function(w){ return T[w] && b.key.indexOf(w) < 0; })) hit.push(x.r); });
  return { best: hit[0] || null, same: hit.slice(1) };
}

/* ══════════ 3. who the work counts for ══════════ */
var AUTO_NAME = /^(nobody|none|unassigned|—|-)$/i;
function pmOnly(l, name, o){ return low(l && l.pm) === low(name) && low(l && l.estimator) !== low(name) && !(o && o.isEst && o.isEst(name, l)); }
/* the estimator assignments the CRM kept with a date, oldest first */
function timeline(l, o){
  var out = [], wonAt = 0; if (!l) return out; function put(name, at, was){ out.push({ name: AUTO_NAME.test(s(name)) ? '' : s(name), at: at, was: s(was) }); }
  /* once it is won, "Assigned to X" is the PM of the job, not a new estimator (it stays so when that PM changes later) */
  wonAt = tms(l.wonAt) || 0; arr(l.stageHistory).forEach(function(h){ if (h && /^won/i.test(s(h.to)) && tms(h.at) && (!wonAt || tms(h.at) < wonAt)) wonAt = tms(h.at); });
  function pmLine(name, at){ return pmOnly(l, name, o) || (wonAt && at >= wonAt - 1000 && low(name) !== low(l.estimator)); }
  arr(l.activity).forEach(function(x){
    if (!x || x.type !== 'assign' || !tms(x.at)) return; var t = s(x.text), at = tms(x.at), m;
    if ((m = /^\W*Estimator:\s*(.+?)(?:\s+—\s.*)?$/.exec(t)) || (m = /^📤 Sent to (.+?) \(estimator\) by /.exec(t)) || (m = /^Auto-assigned to the .*?Estimator (.+)$/i.exec(t))) put(m[1], at);
    else if ((m = /^Assigned to (.+?)(?: with the claim)?$/.exec(t)) || (m = /^Approved the suggestion: (.+)$/.exec(t)) || (m = /^Auto-assigned to (?!the )(.+?)(?: — .*)?$/.exec(t))) { if (!pmLine(m[1], at)) put(m[1], at); }
  });
  if (tms(l.assignedToAt) && s(l.assignedTo) && l.assignManual === true && !pmLine(l.assignedTo, tms(l.assignedToAt))) put(l.assignedTo, tms(l.assignedToAt));
  /* the CRM's own mark on the estimator field: who it was changed to, when, and who was there; also when somebody was taken off */
  var fe = l._fe && l._fe.estimator, W = fe && arr(fe.was); if (fe && tms(fe.at) && low(fe.v) === low(l.estimator)) put(fe.v, tms(fe.at), W.length === 1 ? W[0] : '');
  if (tms(l.assignedAt) && s(l.estimator) && !(l.assignManual === true && s(l.assignedTo) && low(l.assignedTo) !== low(l.estimator)) && !out.some(function(x){ return x.at >= tms(l.assignedAt) - 2000; })) put(l.estimator, tms(l.assignedAt));
  out.sort(function(a, b){ return a.at - b.at; }); return out.filter(function(x, i){ return x.name || x.was || i; });
}
function jobEst(p, o){ if (!p) return ''; if (s(p.estimator) || s(p.estimatorName)) return s(p.estimator) || s(p.estimatorName); return o && o.nameOf ? s(o.nameOf(p.estimatorEmail || p.estimatorId)) : ''; }
/* today's estimator (o.today(lead) = the page's own answer, else read from the lead) */
function estToday(l, p, o){
  if (l) { if (o && o.today) return s(o.today(l)); if (l.assignManual === true && s(l.assignedTo) && !pmOnly(l, l.assignedTo, o)) return s(l.assignedTo); return s(l.estimator) || (s(l.pm) && o && o.isEst && o.isEst(l.pm, l) ? s(l.pm) : ''); }
  return jobEst(p, o);
}
/* → { name, how: 'that day' | 'today' | 'first' | '' }. The lead decides; a job without a lead has only today's estimator. kept = what was true when it was
   added ({ name, at }), used only when it was added on the day of the work and the CRM kept no date of its own.
   Today always has today's answer (what the CRM shows). A day before the first dated assignment: the person who was there before it when the CRM kept that name,
   else the first one it knows ('first'), never a later one who took the lead over. */
function creditAt(l, p, day, o, kept){
  var T = timeline(l, o), hit = null, now = dayOf(o && o.now || Date.now()), n = estToday(l, p, o); T.forEach(function(x){ if (dayOf(x.at) <= day) hit = x; });
  if (day >= now && (l || p)) return n ? { name: n, how: hit && low(hit.name) === low(n) ? 'that day' : 'today' } : { name: '', how: '' };
  if (hit) return hit.name ? { name: hit.name, how: 'that day' } : { name: '', how: '' };
  if (kept && s(kept.name) && dayOf(kept.at) === day) return { name: s(kept.name), how: 'that day' };
  if (T.length) { if (T[0].was) return { name: T[0].was, how: 'that day' }; var f = T.filter(function(x){ return x.name; })[0]; if (f) return { name: f.name, how: low(f.name) === low(n) ? 'today' : 'first' }; }
  if (n) return { name: n, how: 'today' };
  return !l && !p && kept && s(kept.name) ? { name: s(kept.name), how: 'that day' } : { name: '', how: '' };
}

/* ══════════ 4. versions and the records of the report ══════════ */
/* item id → its version number: the first is 1; archived ones keep their number */
function versions(items){
  var g = {}, out = {}; arr(items).forEach(function(x){ if (!x || !x.id) return; var k = s(x.of) || x.id; (g[k] = g[k] || []).push(x); });
  Object.keys(g).forEach(function(k){ g[k].sort(function(a, b){ return (a.id === k ? -1 : b.id === k ? 1 : 0) || (s(a.addedAt) < s(b.addedAt) ? -1 : s(a.addedAt) > s(b.addedAt) ? 1 : a.id < b.id ? -1 : 1); }).forEach(function(x, i){ out[x.id] = i + 1; }); });
  return out;
}
/* ctx: { person, from, to, lead(id), job(id), opts, isBid(lead) }. person: a name (records credited to that person); '' = everybody's, also what counts for nobody */
function report(items, ctx){
  ctx = ctx || {}; var V = versions(items), out = [];
  arr(items).forEach(function(x){
    if (!x || x.archivedAt || !isDay(x.day)) return; if (ctx.from && x.day < ctx.from) return; if (ctx.to && x.day > ctx.to) return;
    var p = x.pid && ctx.job ? ctx.job(x.pid) : null, lid = s(x.leadId) || s(p && (p.leadId || p.fromLeadId)), l = lid && ctx.lead ? ctx.lead(lid) : null, c = creditAt(l, p, x.day, ctx.opts, x.credit);
    if (s(ctx.person) && low(c.name) !== low(ctx.person)) return;
    out.push({ id: x.id, person: c.name, how: c.how, addedBy: s(x.by && x.by.name), addedFor: s(x.person && x.person.name), day: x.day, addedDay: dayOf(x.savedAt || x.addedAt), late: !!x.late, kind: x.kind, tool: x.tool, leadId: lid, pid: s(x.pid), leadName: s(l && l.name) || s(p && p.name) || s(x.leadName),
      commercial: l && ctx.isBid ? !!ctx.isBid(l) : null, group: s(x.of) || x.id, version: V[x.id] || 1, source: x.source, title: s(x.title), files: arr(x.files).length, chat: x.chat ? { first: x.chat.first, last: x.chat.last, messages: x.chat.messages } : null });
  });
  return out.sort(function(a, b){ return a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? -1 : 1; });
}
return { KINDS: KINDS, TOOLS: TOOLS, SOURCES: SOURCES, clean: clean, dayOf: dayOf, isDay: isDay, hash: hash, readExport: readExport, readText: readText, chatOf: chatOf, workish: workish, kindOf: kindOf, index: index, match: match,
  timeline: timeline, estToday: estToday, creditAt: creditAt, versions: versions, report: report, NOTKNOWN: NOTKNOWN };
});
